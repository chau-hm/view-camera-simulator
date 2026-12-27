// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  A2_CURRENT_DEPENDENCY_PROFILE,
  classifyA2Candidate,
} from "../../../scripts/ground-glass-a2/current-dependency-profile.mjs";

const root = process.cwd();
const baseline = A2_CURRENT_DEPENDENCY_PROFILE.baselineSha;
const missingObject = "4141414141414141414141414141414141414141";
let fixture: string;

const git = (repositoryRoot: string, args: string[], input?: string) => execFileSync("git", [
  "--no-replace-objects", ...args,
], {
  cwd: repositoryRoot, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"],
}).trim();

beforeAll(() => {
  fixture = mkdtempSync(join(tmpdir(), "a2-current-dependencies-"));
  git(fixture, ["init", "-q"]);
  const canonicalObjects = git(root, ["rev-parse", "--path-format=absolute", "--git-path", "objects"]);
  const info = join(fixture, ".git", "objects", "info");
  mkdirSync(info, { recursive: true });
  writeFileSync(join(info, "alternates"), canonicalObjects + "\n");
});

afterAll(() => {
  if (fixture) rmSync(fixture, { recursive: true, force: true });
});

function changedCommit(path: string, { contents = "test-only tracked mutation\n", blob, mode = "100644" }: {
  contents?: string; blob?: string; mode?: string;
} = {}) {
  git(fixture, ["read-tree", baseline]);
  const object = blob ?? git(fixture, ["hash-object", "-w", "--stdin"], contents);
  git(fixture, ["update-index", "--add", "--cacheinfo", `${mode},${object},${path}`]);
  const tree = git(fixture, ["write-tree", "--missing-ok"]);
  const commit = git(fixture, [
    "-c", "user.name=A2 dependency test", "-c", "user.email=a2-test@invalid",
    "-c", "commit.gpgsign=false", "commit-tree", tree, "-p", baseline,
  ], "Controlled source change\n");
  return { tree, commit };
}

const classifyFixture = (candidateSha: string) => classifyA2Candidate({ repositoryRoot: fixture, candidateSha });

describe("A2 current dependency qualification", () => {
  it("allows a home-page-only picture change within the original qualification scope", () => {
    const path = "public/assets/landing/hero-1024.webp";
    const reviewed = classifyFixture(baseline);
    const unrelated = changedCommit(path);
    expect(reviewed).toMatchObject({
      decision: "A2_EXISTING_QUALIFICATION_REUSABLE",
      candidateSha: baseline,
      candidateTree: "32cb5792d0a51bb7da439b0bf42f5d7c2caba165",
      changedPaths: [],
      unknownPaths: [],
    });
    expect(reviewed.dependencyDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(classifyFixture(unrelated.commit)).toMatchObject({
      decision: "A2_EXISTING_QUALIFICATION_REUSABLE",
      candidateSha: unrelated.commit,
      candidateTree: unrelated.tree,
      candidateParents: [baseline],
      changedPaths: [],
      unknownPaths: [],
      unrelatedPaths: [path],
      dependencyDigest: reviewed.dependencyDigest,
    });
  });

  it.each([
    "src/render/GroundGlassRTT.tsx",
    "src/render/TeachingLighting.tsx",
    "src/render/sceneCapacityProfiling.ts",
    "src/scenes/sceneVariation.ts",
    "src/components/simulator/OpticalDebugPanel.tsx",
    "scripts/ground-glass-a2/capture-tilted.mjs",
    "scripts/ground-glass-a2/assess-reset.mjs",
    "playwright.rq3a.config.ts",
    ".github/workflows/mirror-shift-qualification.yml",
    "docs/architecture/environment-readiness/a2-tilted-response-spec.md",
    "scripts/retained-release.mjs",
    "src/tests/unit/releaseEvidenceTransport.test.ts",
    "src/tests/unit/releaseConsumerTransport.integration.test.ts",
    "src/tests/unit/fixtures/cancelled-c-qualified.zip",
    "src/render/newUnevaluatedRuntime.ts",
  ])("requires fresh qualification when %s is changed or added", (path) => {
    const changed = changedCommit(path);
    const result = classifyFixture(changed.commit);
    expect(result).toMatchObject({
      decision: "A2_CURRENT_QUALIFICATION_REQUIRED",
      candidateTree: changed.tree,
      changedPaths: [path],
      unknownPaths: [],
    });
    expect(result.dependencyDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(result.dependencyDigest).not.toBe(classifyFixture(baseline).dependencyDigest);
  });

  it("treats a mode-only change as a dependency change", () => {
    const path = "scripts/ground-glass-a2/capture.mjs";
    const blob = git(fixture, ["rev-parse", `${baseline}:${path}`]);
    const changed = changedCommit(path, { blob, mode: "100755" });
    expect(classifyFixture(changed.commit)).toMatchObject({
      decision: "A2_CURRENT_QUALIFICATION_REQUIRED", changedPaths: [path],
    });
  });

  it("blocks reuse for an unclassified runtime location or a symlink substitution", () => {
    const unexpected = "a2-candidate-bootstrap.mjs";
    const symlink = "public/assets/landing/hero-1024.webp";
    for (const [path, options] of [
      [unexpected, {}],
      [symlink, { mode: "120000", contents: "../another-input\n" }],
    ] as const) {
      const changed = changedCommit(path, options);
      expect(classifyFixture(changed.commit)).toMatchObject({
        decision: "A2_DEPENDENCY_CLOSURE_UNRESOLVED",
        candidateTree: changed.tree,
        unknownPaths: [path],
      });
    }
  });

  it("blocks when a required dependency object is absent despite its committed tree entry", () => {
    const path = "src/render/GroundGlassRTT.tsx";
    const changed = changedCommit(path, { blob: missingObject });
    expect(classifyFixture(changed.commit)).toMatchObject({
      decision: "A2_DEPENDENCY_CLOSURE_UNRESOLVED",
      candidateTree: changed.tree,
      changedPaths: [path],
      dependencyDigest: null,
      reason: "required-dependency-object-unavailable",
    });
  });

  it("rejects a missing candidate and disallows symbolic source names", () => {
    expect(classifyFixture(missingObject)).toMatchObject({
      decision: "A2_DEPENDENCY_CLOSURE_UNRESOLVED", candidateTree: null,
    });
    expect(classifyFixture("HEAD")).toMatchObject({
      decision: "A2_DEPENDENCY_CLOSURE_UNRESOLVED", reason: "candidate-identity-invalid",
    });
  });

  it("never uses Git replace refs or grafted parents as candidate evidence", () => {
    const path = "src/render/GroundGlassRTT.tsx";
    const changed = changedCommit(path);
    const grafts = join(fixture, ".git", "info", "grafts");
    try {
      git(fixture, ["replace", changed.commit, baseline]);
      expect(classifyFixture(changed.commit)).toMatchObject({
        decision: "A2_CURRENT_QUALIFICATION_REQUIRED",
        candidateTree: changed.tree,
        candidateParents: [baseline],
        changedPaths: [path],
      });
      writeFileSync(grafts, changed.commit + "\n");
      expect(classifyFixture(changed.commit)).toMatchObject({
        decision: "A2_DEPENDENCY_CLOSURE_UNRESOLVED", reason: "repository-grafts-unverified",
      });
    } finally {
      git(fixture, ["replace", "-d", changed.commit]);
      rmSync(grafts, { force: true });
    }
  });

});

// @ts-expect-error Plain JavaScript CI entry point.
import { compareA2Inputs, measuredA2Profile } from "../../../scripts/require-a2-qualification.mjs";
import { createHash } from "node:crypto";

describe("A2 exact-target whole inventory", () => {
  // CI may have acquired only the exact historical commit at depth one.
  // Give both operands available direct parents without assuming its ancestry.
  let measuredSource: string;
  beforeAll(() => {
    measuredSource = git(fixture, ["-c", "user.name=Controlled", "-c", "user.email=controlled@invalid",
      "-c", "commit.gpgsign=false", "commit-tree", git(fixture, ["rev-parse", baseline + "^{tree}"]),
      "-p", baseline, "-m", "Measured tree"]);
  });
  const compare = (source: string, measured = measuredSource) =>
    compareA2Inputs({ repositoryRoot: fixture, trusted: root, source, measured });

  it("keeps distinct commit identities and inventories even the legacy unrelated files", async () => {
    const tree = git(fixture, ["rev-parse", baseline + "^{tree}"]);
    const child = git(fixture, ["-c", "user.name=Controlled", "-c", "user.email=controlled@invalid",
      "-c", "commit.gpgsign=false", "commit-tree", tree, "-p", baseline, "-m", "Same tree"]);
    const { original, candidate, inputs } = await compare(child);
    expect(original.source).toBe(measuredSource);
    expect(candidate).toMatchObject({ source: child, tree, parents: [baseline] });
    expect(inputs.exceptions).toEqual([]);
    expect(inputs.inventory).toHaveLength(git(fixture, ["ls-tree", "-r", "--name-only", tree]).split("\n").length);
    for (const path of ["README.md", "package-lock.json", "public/assets/landing/hero-1024.webp"]) {
      expect(inputs.inventory).toContainEqual([path, "100644", git(fixture, ["rev-parse", tree + ":" + path])]);
    }
    expect(inputs.digest).toMatch(/^sha256:[a-f0-9]{64}$/);
  }, 30000);

  it.each([
    "README.md", "docs/AI_AGENT_WORKFLOW.md", "public/assets/landing/hero-1024.webp", "src/newDormantScene.ts",
    "scripts/ground-glass-a2/assess-tilted.mjs", "vite.config.ts", "package-lock.json",
  ])("requires fresh measurement on supported changes to %s", async path => {
    const { commit } = changedCommit(path);
    await expect(compare(commit)).rejects.toThrow("a2-fresh-qualification-required");
  }, 30000);

  it("requires fresh evidence for a disappearing input or changed executable bit", async () => {
    const { commit } = changedCommit("public/temporary-input");
    await expect(compare(measuredSource, commit)).rejects.toThrow("a2-fresh-qualification-required");
    const blob = git(fixture, ["rev-parse", baseline + ":README.md"]);
    await expect(compare(changedCommit("README.md", { mode: "100755", blob }).commit))
      .rejects.toThrow("a2-fresh-qualification-required");
  }, 30000);

  it.each([
    ["src/MAIN.tsx", {}, "tree-path-invalid"],
    ["src/Ma\u0301in.tsx", {}, "tree-entry-invalid"],
    ["README.md", { blob: missingObject }, "object-unverified"],
    ["public/link", { mode: "120000" }, "input-unverified"],
    ["src/module", { mode: "160000", blob: baseline }, "input-unverified"],
    [".env.production", {}, "input-unverified"],
    ["bootstrap.mjs", {}, "input-unverified"],
  ] as const)("blocks malformed or unclassified inputs at %s even for identical trees", async (path, options, error) => {
    const { commit } = changedCommit(path, options);
    await expect(compare(commit, commit)).rejects.toThrow(error);
  });

  it("rejects replacement objects even when the underlying tree is available", async () => {
    const { commit } = changedCommit("README.md");
    git(fixture, ["replace", commit, baseline]);
    try {
      await expect(compare(commit)).rejects.toThrow("a2-git-overlay");
    } finally {
      git(fixture, ["replace", "-d", commit]);
    }
  });
});

describe("A2 observed profile binding", () => {
  // Synthetic transport fields exercise the pin projection only. This data
  // cannot pass the enrolled verifier or establish an optical measurement.
  function profile() {
    const source = git(root, ["rev-parse", "HEAD"]);
    const digest = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
    const file = (path: string) => digest(execFileSync("git", ["--no-replace-objects", "show", source + ":" + path]));
    const assessor = "scripts/ground-glass-a2/candidate-assessment.mjs";
    const frame = {
      source, rendererSha256: file("src/render/GroundGlassRTT.tsx"), browser: "controlled-browser",
      adapter: "controlled-adapter", executionBackend: "controlled-backend", launchArgs: ["--controlled"],
    };
    const files = [{ path: "controlled.json", size: 2, sha256: digest("{}") }];
    return {
      trusted: root, candidate: { source },
      authority: { executionSha: source, workflowBlob: git(root, ["rev-parse", source + ":.github/workflows/a2-qualification.yml"]), profileId: "controlled" },
      jobs: [{ name: "controlled", labels: ["controlled-runner"], steps: [{ name: "capture", number: 1 }] }],
      report: {
        scope: "controlled", raw: [{ path: "controlled.json", bytes: 2, sha256: digest("{}") }],
        assessment: {
          candidate: { repositoryIdentity: "https://github.com/chau-hm/view-camera-simulator" },
          schema: "a2-current-candidate-evidence/v1",
          assessment: { revision: source, sourceFiles: { [assessor]: file(assessor) } },
          evidence: { fileCount: 1, files, manifestSha256: digest(JSON.stringify(files)), decisionsEmbeddedInInputIgnored: true },
          runtime: {
            browserVersions: [frame.browser], adapters: [frame.adapter], executionBackends: [frame.executionBackend],
            rendererSourceSha256: [frame.rendererSha256], resetFrameCount: 1, tiltedFrameCount: 1,
            transitionControls: { rejectedPreviousFrame: true, distinctResetRequestIds: true, canonicalStateRestored: true },
            resetFrames: [{ ...frame, tag: "reset" }], tiltedFrames: [{ ...frame, tag: "tilted" }],
          },
        },
      },
    };
  }

  it("binds the approved launch, browser, runner and step protocol and rejects inconsistent observations", () => {
    const fixture = profile();
    const { environmentDigest } = measuredA2Profile(fixture);
    const mutate = (change: (data: ReturnType<typeof profile>) => void) => {
      const edited = structuredClone(fixture);
      change(edited);
      return () => measuredA2Profile(edited);
    };
    expect(mutate(data => { data.jobs[0]!.labels = ["another-runner"]; })().environmentDigest).not.toBe(environmentDigest);
    expect(mutate(data => { data.jobs[0]!.steps[0]!.name = "another-step"; })().environmentDigest).not.toBe(environmentDigest);
    expect(mutate(({ report }) => {
      const runtime = report.assessment.runtime;
      for (const frame of [...runtime.resetFrames, ...runtime.tiltedFrames]) frame.launchArgs = ["--other"];
    })().environmentDigest).not.toBe(environmentDigest);
    expect(mutate(({ report }) => { report.assessment.runtime.resetFrames[0]!.source = missingObject; })).toThrow("observed-profile");
    expect(mutate(({ report }) => { report.assessment.runtime.tiltedFrames[0]!.browser = "other"; })).toThrow("observed-profile");
    expect(mutate(({ report }) => { report.assessment.runtime.adapters = ["other"]; })).toThrow("observed-profile");
    expect(mutate(({ report }) => { report.assessment.evidence.files[0]!.size++; })).toThrow("observed-profile");
    expect(mutate(({ report }) => { report.assessment.assessment.sourceFiles["scripts/ground-glass-a2/candidate-assessment.mjs"] = "bad"; })).toThrow("observed-profile");
  }, 30000);
});
