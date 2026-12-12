import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
// @ts-expect-error JavaScript helper without declarations
import { INTEGRATED_SOURCE_BLOBS, runPreflight, verifyRun } from "../../../scripts/release-artifact-preflight.mjs";
// @ts-expect-error JavaScript fixture without declarations
import { fixture } from "./helpers/releasePreflightFixture.mjs";
// @ts-expect-error JavaScript helper without declarations
import { candidateIdentity, contentDigest, inventory } from "../../../scripts/pages-artifact.mjs";

// @ts-expect-error JavaScript helper without declarations
import { PAGES_ARTIFACT_SPEC, RETRIEVAL_PAGES_BLOB, RETRIEVAL_SOURCE_BLOBS, SEEDED_NAVIGATION_SPEC, SPLIT_SEEDED_NAVIGATION_BLOB, assessCandidateMetadata } from "../../../scripts/release-candidate-eligibility.mjs";
// @ts-expect-error JavaScript helper without declarations
import { selectCandidate } from "../../../scripts/release-candidate.mjs";

type Fixture = ReturnType<typeof fixture>;
function execute(f: Fixture) {
  return runPreflight(f.args, { runCommand: f.command, tempRoot: f.root });
}
function assertNoSideEffects(f: Fixture) {
  expect(f.staging()).toEqual([]);
  expect(f.calls.filter(([bin]: string[]) => !["git", "gh", "python3"].includes(bin))).toEqual([]);
  const gitCalls = f.calls.filter(([bin]: string[]) => bin === "git").map((call: string[]) => call[1]);
  expect(gitCalls.every((command: string) => ["remote", "ls-remote", "rev-parse", "merge-base", "show"].includes(command))).toBe(true);
  const ghCalls = f.calls.filter(([bin]: string[]) => bin === "gh");
  expect(ghCalls.every((call: string[]) => (call[1] === "api" && (call.length === 3 || (call[2] === "--allow-escape-sequences" && call.length === 6))))).toBe(true);
}
function checkRejected(change: (f: Fixture) => void, message?: RegExp) {
  const f = fixture();
  try {
    change(f);
    expect(() => execute(f)).toThrow(message);
    assertNoSideEffects(f);
  } finally { f.cleanup(); }
}

describe("complete release preflight orchestration", () => {
  it.each(["current", "older"]) ("accepts an eligible %s main candidate and cleans staging", (kind) => {
    const f = fixture();
    try {
      if (kind === "current") f.main = f.localMain = f.finalMain = f.source;
      const result = execute(f);
      expect(result).toMatchObject({ status: "RELEASE_PREFLIGHT_VERIFIED", qualification: "RELEASE_QUALIFICATION_PENDING", deployment: "NOT_DEPLOYED", source: f.source, tree: f.tree, main: f.main, identity: { contentDigest: f.pin.contentDigest } });
      expect(f.calls.some(([bin]: string[]) => bin === "python3")).toBe(true);
      expect(f.calls.some((call: string[]) => call.join(" ").includes("attempts/2/jobs"))).toBe(true);
      assertNoSideEffects(f);
    } finally { f.cleanup(); }
  });
  it("retrieves only the four numbered steps from the verified producer job", () => {
    const f = fixture();
    try {
      execute(f);
      const requests = f.calls.filter((call: string[]) => call[2] === "--allow-escape-sequences");
      expect(requests.map((call: string[]) => call.at(-1))).toEqual([3, 6, 7, 8].map((n) => `repos/chau-hm/view-camera-simulator/actions/jobs/999/steps/${n}/logs`));
    } finally { f.cleanup(); }
  });
  it.each(["missing", "duplicate", "retrieval"])('rejects %s step identity or logs before archive extraction', (mode) => {
    const f = fixture();
    try {
      if (mode === "missing") delete f.producerJobs[0].steps[2].number;
      if (mode === "duplicate") f.producerJobs[0].steps[2].number = f.producerJobs[0].steps[1].number;
      if (mode === "retrieval") { const command = f.command; f.command = (bin: string, args: string[], options: unknown) => { if (bin === "gh" && args[1] === "--allow-escape-sequences") throw new Error("not available"); return command(bin, args, options); }; }
      expect(() => execute(f)).toThrow(/step numbers|step log unavailable/i);
      expect(f.calls.some(([bin]: string[]) => bin === "python3")).toBe(false);
    } finally { f.cleanup(); }
  });
  it.each([
    ["feature-only source", (f: Fixture) => { f.ancestry = false; }, /not an ancestor/],
    ["unrelated source", (f: Fixture) => { f.ancestry = false; }, /not an ancestor/],
    ["missing source", (f: Fixture) => { f.sourceExists = false; }, /UNVERIFIED.*unavailable/],
    ["incomplete ancestry", (f: Fixture) => { f.ancestry = false; }, /not an ancestor/],
    ["stale local main", (f: Fixture) => { f.localMain = f.source; }, /stale/],
    ["wrong tree", (f: Fixture) => { f.selectedTree = f.main; }, /pin source or tree/],
    ["wrong remote", (f: Fixture) => { f.remote = "https://example.com/other.git"; }, /Unexpected repository/],
    ["workflow blob", (f: Fixture) => { f.blobs[".github/workflows/pages.yml"] = f.main; }, /unreviewed.*workflow/i],
    ["failed CI", (f: Fixture) => { f.ciRun.conclusion = "failure"; }, /Untrusted run/],
    ["pending CI", (f: Fixture) => { f.ciRun.status = "in_progress"; }, /UNVERIFIED/],
    ["canceled CI", (f: Fixture) => { f.ciRun.conclusion = "cancelled"; }, /Untrusted run/],
    ["pull request CI", (f: Fixture) => { f.ciRun.event = "pull_request"; }, /Untrusted run/],
    ["feature push CI", (f: Fixture) => { f.ciRun.head_branch = "feature"; }, /Untrusted run/],
    ["wrong CI workflow", (f: Fixture) => { f.ciRun.workflow_id = 1; }, /Untrusted run/],
    ["missing CI job", (f: Fixture) => { f.ciJobs.pop(); }, /Required job/],
    ["missing mandatory step", (f: Fixture) => { f.ciJobs[2].steps.shift(); }, /Required step/],
    ["incomplete attempt jobs", (f: Fixture) => { f.incompleteJobs = true; }, /Incomplete or mismatched/],
    ["skipped mandatory step", (f: Fixture) => { f.ciJobs[2].steps[0].conclusion = "skipped"; }, /Required step/],
    ["inherited wrong job attempt", (f: Fixture) => { f.ciJobs[2].run_attempt = 1; }, /mismatched attempt/],
    ["independently valid producer run for another source", (f: Fixture) => { f.producerRun.head_sha = f.main; verifyRun(f.producerRun, { id: "456", attempt: "1", source: f.main, path: ".github/workflows/pages-artifact-pilot.yml", event: "workflow_dispatch", workflowId: 432187587 }); }, /Untrusted run/],
    ["wrong producer attempt", (f: Fixture) => { f.producerRun.run_attempt = 2; }, /Untrusted run/],
    ["failed retained verification", (f: Fixture) => { f.producerJobs[0].steps.at(-1).conclusion = "failure"; }, /Required step/],
    ["artifact association", (f: Fixture) => { f.artifact.workflow_run.id = 777; }, /mismatched artifact/],
    ["missing artifact", (f: Fixture) => { f.missingArtifact = true; }, /not found/],
    ["expired artifact", (f: Fixture) => { f.artifact.expired = true; }, /expired/],
    ["transport digest", (f: Fixture) => { f.artifact.digest = `sha256:${"0".repeat(64)}`; }, /transport/],
    ["transport size", (f: Fixture) => { f.artifact.size_in_bytes += 1; }, /transport/],
    ["producer pin", (f: Fixture) => { f.log = f.log.replace(f.pin.sourceTree, f.main); }, /identity evidence/],
    ["unsafe zip", (f: Fixture) => { f.packUnsafe(); }, undefined],
    ["changed payload", (f: Fixture) => { writeFileSync(join(f.payload, ".nojekyll"), "changed"); f.pack(); }, /content mismatch/],
    ["changed manifest", (f: Fixture) => { f.manifest.nodeVersion = "v24.4.0"; f.saveManifest(); f.pack(); }, /Pinned identity mismatch/],
    ["changed payload and manifest", (f: Fixture) => { writeFileSync(join(f.payload, ".nojekyll"), "changed"); f.manifest.files = inventory(f.payload); f.manifest.contentDigest = contentDigest(f.manifest.files); f.saveManifest(); f.pack(); }, /Pinned identity mismatch/],
    ["missing validation", (f: Fixture) => { unlinkSync(join(f.candidate, "validation.json")); f.pack(); }, /candidate entries/],
    ["wrong lockfile", (f: Fixture) => { f.lock = Buffer.from("wrong lock"); }, /lockfile|provenance/],
    ["main moved", (f: Fixture) => { f.finalMain = f.source; }, /main changed/],
  ])("rejects %s and performs no publishing", (_label, change, message) => checkRejected(change as (f: Fixture) => void, message as RegExp | undefined));
});

function integratedFixture() {
  const f = fixture();
  f.blobs[".github/workflows/pages.yml"] = "1f2f97b115ec4baf1b18ab8f3777eabe6efaa81e";
  Object.assign(f.blobs, INTEGRATED_SOURCE_BLOBS);
  f.manifest.buildConfiguration = "vite-pages-after-typecheck-v1";
  f.manifest.buildCommand = "npm run build:production-preview:after-typecheck -- --base=<basePath>";
  f.manifest.workflow = "CI and Deploy to GitHub Pages"; f.manifest.runId = "123"; f.manifest.runAttempt = "2";
  f.saveManifest(); f.pin = candidateIdentity(f.candidate, { sourceCommit: f.source, sourceTree: f.tree });
  writeFileSync(join(f.candidate, "validation.json"), JSON.stringify({ status: "ARTIFACT_VALIDATED", qualification: "RELEASE_QUALIFICATION_PENDING", deployment: "NOT_DEPLOYED", ...f.pin }));
  f.artifact.name = "pages-candidate-123-2"; f.artifact.workflow_run.id = 123;
  f.args = [f.source, "123", "2", "123", "2", "789"];
  const names = ["Build and identify candidate", "Pin original identity outside the candidate", "Test prebuilt candidate", "Verify unchanged payload", "Retain candidate and identity", "Retrieve retained candidate into a fresh directory", "Verify retained candidate"];
  f.ciJobs[2].steps.push(...names.map((name: string, index: number) => ({ name, number: f.ciJobs[2].steps.length + index + 1, status: "completed", conclusion: "success" })));
  f.log = `ci\tPin original identity outside the candidate\t2026 ${JSON.stringify(f.pin)}\nci\tRetain candidate and identity\t2026 Artifact ID 789\nci\tRetrieve retained candidate into a fresh directory\t2026 (ID: 789, Size: 1)\nci\tVerify retained candidate\t2026 ${JSON.stringify(f.pin)}\n`;
  f.pack(); return f;
}

// Independent reviewed identities; these synthetic records exercise the actual
// discovery and preflight collectors, while the working-tree test hashes real bytes.
function rq1aFixture() {
  const f = integratedFixture();
  Object.assign(f.blobs, {
    ".github/workflows/pages.yml": "c0fad04adc0a77d29397c5c0d3a04f012d98a743",
    "scripts/retrieve-ci-artifact.mjs": "905c6894b1e499be54e9025001c0308073fedd45",
    "scripts/extract-pages-artifact.py": "716bdcc4e0f5ee7d74dbe68faf702672b9919914",
    "src/tests/scene-variation-e2e/architecture-rise-seeded-materials-subpath-production.spec.ts": "5cf5f9bc73340259cb599c49d178ed6e3603a854",
    "src/tests/scene-variation-e2e/pages-artifact.spec.ts": "f14aa0bcab77431e020ae2f72b6a667ee2487d3e",
    "package.json": "77fa4ffdc163dd2c66020b42350af128b1d90a61",
    "package-lock.json": "c2c2b080d313809454c394ca3f4c2271443cc988",
    "scripts/local-ci/owners.json": "08ef650b35b5fa63501a6151e10e8904cc50a889",
    "scripts/ci-local.mjs": "ce202075568c5ad01596810d5a2f5d0c6d52b5b4",
    "scripts/local-ci/reporting.mjs": "17f8e55ffab2ae1da58d9cae3cf3c3174c396936",
  });
  return f;
}

function discoverIntegrated(f: Fixture) {
  return selectCandidate({ main: f.source, history: [f.source], source: f.source,
    runs: [{ ...f.ciRun, jobs: f.ciJobs }], artifacts: [f.artifact],
    blobsBySource: { [f.source]: f.blobs }, assess: assessCandidateMetadata });
}

describe("RQ1-A release profile reconciliation", () => {
  it.each(["reviewed original Pages spec", "current reload-budget Pages spec"])("collects the complete RQ1-A inventory for %s", (variant) => {
    const f = rq1aFixture();
    try {
      if (variant.startsWith("current")) {
        const bytes = readFileSync(PAGES_ARTIFACT_SPEC);
        const blob = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
        expect(blob).toBe("5aeadf69264119bea346cc950b046b3e37bb367c");
        f.blobs[PAGES_ARTIFACT_SPEC] = blob;
      }
      expect(discoverIntegrated(f).candidate.policy).toBe("main-ci-integrated-v1");
      expect(execute(f).status).toBe("RELEASE_PREFLIGHT_VERIFIED");
      for (const path of ["package-lock.json", "scripts/local-ci/owners.json", "scripts/ci-local.mjs", "scripts/local-ci/reporting.mjs"]) {
        expect(f.calls.some((call: string[]) => call[0] === "git" && call[1] === "rev-parse" && call[2] === `${f.source}:${path}`)).toBe(true);
      }
    } finally { f.cleanup(); }
  });
  it.each([
    ["wrong Local CI tuple", (f: Fixture) => { f.blobs["scripts/local-ci/reporting.mjs"] = "0".repeat(40); }],
    ["wrong lockfile", (f: Fixture) => { f.blobs["package-lock.json"] = "0".repeat(40); }],
    ["unknown Pages spec", (f: Fixture) => { f.blobs[PAGES_ARTIFACT_SPEC] = "0".repeat(40); }],
    ["unknown seeded journey", (f: Fixture) => { f.blobs[SEEDED_NAVIGATION_SPEC] = "0".repeat(40); }],
    ["old seeded journey mixed with RQ1-A", (f: Fixture) => { f.blobs[SEEDED_NAVIGATION_SPEC] = INTEGRATED_SOURCE_BLOBS[SEEDED_NAVIGATION_SPEC]; }],
    ["wrong retrieval helper", (f: Fixture) => { f.blobs["scripts/retrieve-ci-artifact.mjs"] = "0".repeat(40); }],
    ["wrong workflow identity", (f: Fixture) => { f.blobs[".github/workflows/pages.yml"] = "0".repeat(40); }],
    ["RQ1-A package on the older integrated workflow", (f: Fixture) => { f.blobs[".github/workflows/pages.yml"] = "1f2f97b115ec4baf1b18ab8f3777eabe6efaa81e"; }],
    ["missing actual prebuilt execution", (f: Fixture) => { f.ciJobs[2].steps.find((step: {name: string}) => step.name === "Test prebuilt candidate").conclusion = "skipped"; }],
    ["modified artifact association", (f: Fixture) => { f.artifact.workflow_run.head_sha = f.main; }],
  ])("rejects %s through discovery and preflight", (_name, mutate) => {
    const f = rq1aFixture();
    try {
      (mutate as (fixture: Fixture) => void)(f);
      expect(() => discoverIntegrated(f)).toThrow("no-retained-candidate");
      expect(() => execute(f)).toThrow(/Metadata INELIGIBLE/);
    } finally { f.cleanup(); }
  });
  it("treats a missing required RQ1-A blob as unverified at both consumers", () => {
    const f = rq1aFixture();
    try {
      const path = "scripts/local-ci/owners.json";
      delete f.blobs[path];
      const command = f.command;
      f.command = (bin: string, args: string[], options: unknown) => {
        if (bin === "git" && args[0] === "rev-parse" && args[1] === `${f.source}:${path}`) throw new Error("missing Git blob");
        return command(bin, args, options);
      };
      expect(() => discoverIntegrated(f)).toThrow("candidate-evidence-unverified");
      expect(() => execute(f)).toThrow(/UNVERIFIED.*profile unavailable/);
    } finally { f.cleanup(); }
  });
});

describe("integrated main CI producer", () => {
  it.each([
    ["original integrated", true], ["original retrieval", true], ["split seeded", true], ["revised deep link", true],
    ["original seeded with revised deep link", false], ["older workflow with revised deep link", false],
    ["arbitrary deep-link budget", false], ["weakened renderer assertion", false],
    ["changed configuration", false], ["mismatched artifact source", false],
  ] as const)("agrees on %s in discovery and preflight", (variant, accepted) => {
    const f = integratedFixture();
    try {
      const olderWorkflow = variant === "original integrated" || variant === "older workflow with revised deep link";
      if (!olderWorkflow) {
        f.blobs[".github/workflows/pages.yml"] = RETRIEVAL_PAGES_BLOB;
        Object.assign(f.blobs, RETRIEVAL_SOURCE_BLOBS);
      }
      const originalPair = variant === "original integrated" || variant === "original retrieval";
      if (!originalPair && variant !== "original seeded with revised deep link") f.blobs[SEEDED_NAVIGATION_SPEC] = SPLIT_SEEDED_NAVIGATION_BLOB;
      if (!originalPair && variant !== "split seeded") {
        const current = readFileSync(PAGES_ARTIFACT_SPEC, "utf8");
        let spec = current;
        if (variant === "arbitrary deep-link budget") spec = current.replace("135_000", "150_000");
        if (variant === "weakened renderer assertion") spec = current.replace(/toHaveAttribute\([^\n]+?\);/, "toBeVisible();");
        if (variant === "arbitrary deep-link budget" || variant === "weakened renderer assertion") expect(spec).not.toBe(current);
        f.blobs[PAGES_ARTIFACT_SPEC] = createHash("sha1").update(`blob ${Buffer.byteLength(spec)}\0`).update(spec).digest("hex");
      }
      if (variant === "changed configuration") f.blobs["playwright.pages-artifact.config.ts"] = "0".repeat(40);
      if (variant === "mismatched artifact source") f.artifact.workflow_run.head_sha = f.main;
      const discover = () => selectCandidate({ main: f.source, history: [f.source], source: f.source, runs: [{ ...f.ciRun, jobs: f.ciJobs }], artifacts: [f.artifact], blobsBySource: { [f.source]: f.blobs }, assess: assessCandidateMetadata });
      if (accepted) {
        expect(discover().candidate).toMatchObject({ source: f.source, artifactId: "789", policy: "main-ci-integrated-v1" });
        expect(execute(f)).toMatchObject({ status: "RELEASE_PREFLIGHT_VERIFIED", source: f.source, policy: "main-ci-integrated-v1" });
      } else {
        expect(discover).toThrow("no-retained-candidate");
        expect(() => execute(f)).toThrow(/Metadata INELIGIBLE/);
      }
    } finally { f.cleanup(); }
  });
  it("verifies the exact same-run producer and retained artifact", () => {
    const f = integratedFixture(); try { expect(execute(f)).toMatchObject({ status: "RELEASE_PREFLIGHT_VERIFIED", policy: "main-ci-integrated-v1", source: f.source }); assertNoSideEffects(f); } finally { f.cleanup(); }
  });
  it.each(["wrong run", "wrong attempt", "missing typecheck", "failed retention", "wrong artifact", "wrong profile", "changed source build"])('rejects %s', (mode) => {
    const f = integratedFixture();
    try {
      if (mode === "wrong run") f.args[3] = "456";
      if (mode === "wrong attempt") f.args[4] = "1";
      if (mode === "missing typecheck") f.ciJobs[2].steps.find((s: {name: string}) => s.name === "Type-check").conclusion = "skipped";
      if (mode === "failed retention") f.ciJobs[2].steps.at(-1).conclusion = "failure";
      if (mode === "changed source build") f.blobs["vite.config.ts"] = f.main;
      if (mode === "wrong artifact") f.artifact.workflow_run.id = 456;
      if (mode === "wrong profile") { f.manifest.buildConfiguration = "vite-pages-v1"; f.saveManifest(); f.pack(); }
      expect(() => execute(f)).toThrow();
    } finally { f.cleanup(); }
  });
});
