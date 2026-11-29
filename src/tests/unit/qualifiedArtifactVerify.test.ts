import { afterEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
// @ts-expect-error JavaScript implementation has no declarations
import { verifyQualifiedArtifact, listQualifiedArtifacts, REVIEWED_ISSUER_BLOBS } from "../../../scripts/qualified-artifact-verify.mjs";
// @ts-expect-error Existing JavaScript helper has no declarations
import { candidateIdentity, contentDigest, inventory } from "../../../scripts/pages-artifact.mjs";
const dirs: string[] = [];
const hash = (b: Buffer) => createHash("sha256").update(b).digest("hex");
function fixture() {
  const temp = mkdtempSync(join(tmpdir(), "qualified-test-")); dirs.push(temp);
  const repoRoot = join(temp, "repo"), root = join(temp, "retained"); mkdirSync(repoRoot); mkdirSync(root);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
  git("init", "-q"); git("config", "user.name", "Qualification Fixture"); git("config", "user.email", "fixture@example.invalid");
  for (const path of Object.keys(REVIEWED_ISSUER_BLOBS)) { const target = join(repoRoot, path); mkdirSync(dirname(target), { recursive: true }); cpSync(path, target); }
  git("add", "."); git("commit", "-qm", "source A and reviewed issuer");
  const sha = git("rev-parse", "HEAD"), tree = git("rev-parse", "HEAD^{tree}"), issuer = sha;
  const policyPath = join(repoRoot, "scripts/historical-evidence-manifest.json");
  const policy = JSON.parse(readFileSync(policyPath, "utf8")); policy.sharedQualificationPaths.push("scripts/later-unrelated-owner.mjs");
  writeFileSync(policyPath, JSON.stringify(policy)); git("add", "."); git("commit", "-qm", "source B adds an unrelated owner");
  const later = git("rev-parse", "HEAD");
  const candidate = join(root, "candidate"), payload = join(candidate, "payload"); mkdirSync(payload, { recursive: true });
  writeFileSync(join(payload, "index.html"), "website"); writeFileSync(join(payload, "404.html"), "website");
  const files = inventory(payload);
  const manifest = { schemaVersion: 1, repository: "chau-hm/view-camera-simulator", sourceCommit: sha, sourceTree: tree, buildConfiguration: "vite-pages-v1", basePath: "/view-camera-simulator/", mode: "production", nodeVersion: "v24.3.0", packageLockSha256: "d".repeat(64), buildCommand: "npm run build -- --base=<basePath>", files, contentDigest: contentDigest(files) };
  writeFileSync(join(candidate, "manifest.json"), JSON.stringify(manifest));
  const identity = candidateIdentity(candidate, { sourceCommit: sha, sourceTree: tree });
  writeFileSync(join(candidate, "validation.json"), JSON.stringify({ ...identity, status: "ARTIFACT_VALIDATED", qualification: "RELEASE_QUALIFICATION_PENDING", deployment: "NOT_DEPLOYED" }));
  const artifact = { id: "99", transportDigest: `sha256:${"e".repeat(64)}`, transportSize: 10 };
  const qualification = { status: "RELEASE_HISTORICALLY_QUALIFIED", historicalDecision: "QUALIFIED_WITH_LEGACY_ARCHIVAL", candidate: { source: sha, tree, identity, artifact, ci: { runId: "1", attempt: 1 }, producer: { runId: "1", attempt: 1 } } };
  const evidence = Buffer.from(JSON.stringify(qualification)); writeFileSync(join(root, "qualification.json"), evidence);
  const browser = Buffer.from(JSON.stringify({ source: sha, tree, reflectionLog: "passed", gatherLog: "passed" }));
  writeFileSync(join(root, "browser-evidence.json"), browser);
  const record = { schemaVersion: 1, status: "ARTIFACT_QUALIFIED", repository: "chau-hm/view-camera-simulator", source: sha, tree, identity, candidate: artifact, ci: { runId: "1", attempt: 1 }, producer: { runId: "1", attempt: 1 }, sourcePolicy: { "scripts/historical-evidence-manifest.json": sha, "scripts/historical-evidence-routing.mjs": sha, ".github/workflows/mirror-shift-qualification.yml": sha }, qualifiedAt: "2026-11-29T00:00:00Z", historicalDecision: qualification.historicalDecision, historicalEvidenceSha256: hash(evidence), browserEvidence: { source: sha, tree, status: "MIRROR_SHIFT_SUPPLEMENT_EXECUTED", reflection: "EXECUTED", sharedGather: "EXECUTED", detailsSha256: hash(browser) }, issuer: { workflow: ".github/workflows/qualified-artifact.yml", source: issuer, runId: "21", attempt: "1" }, deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED" };
  const recordBytes = Buffer.from(JSON.stringify(record)); writeFileSync(join(root, "qualified.json"), recordBytes);
  const zip = join(root, "archive.zip");
  execFileSync("python3", ["-c", "import os,sys,zipfile\nr,z=sys.argv[1:]\nwith zipfile.ZipFile(z,'w') as a:\n for base,dirs,files in os.walk(r):\n  for f in files:\n   p=os.path.join(base,f)\n   if p != z: a.write(p,os.path.relpath(p,r))", root, zip]);
  let archive = readFileSync(zip);
  const run = { id: 21, run_attempt: 1, path: ".github/workflows/qualified-artifact.yml", event: "workflow_dispatch", head_branch: "main", head_sha: issuer, status: "completed", conclusion: "success", repository: { full_name: "chau-hm/view-camera-simulator" }, head_repository: { full_name: "chau-hm/view-camera-simulator" } };
  const stepNames = ["Require canonical manual invocation", "Validate and normalize origin", "Qualify exact candidate", "Retain qualified candidate and evidence", "Clean qualification staging"];
  const jobs = { total_count: 1, jobs: [{ id: 23, name: "qualify", run_id: 21, run_attempt: 1, head_sha: issuer, status: "completed", conclusion: "success", steps: stepNames.map((name, index) => ({ name, number: index + 1, status: "completed", conclusion: "success" })) }] };
  const retained = { id: 22, name: "qualified-pages-21-1", expired: false, expires_at: "2099-01-01T00:00:00Z", digest: `sha256:${hash(archive)}`, size_in_bytes: archive.length, workflow_run: { id: 21, head_sha: issuer, head_branch: "main", repository_id: 1283640696, head_repository_id: 1283640696 } };
  const api = (path: string) => path.includes("/jobs?") ? jobs : path.includes("/artifacts/") ? retained : run;
  const options = { api, download: () => archive, readBlob: (commit: string, path: string) => git("rev-parse", `${commit}:${path}`), invalidations: { schemaVersion: 1, invalidations: [] as { recordSha256: string; reason: string }[] } };
  const repack = () => {
    rmSync(zip);
    execFileSync("python3", ["-c", "import os,sys,zipfile\nr,z=sys.argv[1:]\nwith zipfile.ZipFile(z,'w') as a:\n for base,dirs,files in os.walk(r):\n  for f in files:\n   p=os.path.join(base,f)\n   if p != z: a.write(p,os.path.relpath(p,r))", root, zip]);
    archive = readFileSync(zip); retained.digest = `sha256:${hash(archive)}`; retained.size_in_bytes = archive.length;
  };
  return { options, run, retained, archive, recordSha256: hash(recordBytes), source: sha, tree, later, root, repack };
}
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
describe("qualified artifact read-only verification", () => {
  const ids = { runId: "21", attempt: "1", artifactId: "22" };
  it("verifies exact artifact without querying later source policy", () => {
    const f = fixture(); const result = verifyQualifiedArtifact(ids, f.options);
    expect(result).toMatchObject({ status: "QUALIFIED_ARTIFACT_VERIFIED", source: f.source, tree: f.tree, deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED" });
    expect(f.later).not.toBe(f.source);
    // The repository has advanced to source B with an unrelated policy addition.
    // Verification reads the reviewed issuer from source A, not the new policy.
    expect(verifyQualifiedArtifact(ids, f.options).recordSha256).toBe(result.recordSha256);
  });
  it("rejects changed or missing payload even when the transport digest matches", () => {
    const f = fixture();
    writeFileSync(join(f.root, "candidate/payload/index.html"), "changed"); f.repack();
    expect(() => verifyQualifiedArtifact(ids, f.options)).toThrow();
    rmSync(join(f.root, "candidate/payload/index.html")); f.repack();
    expect(() => verifyQualifiedArtifact(ids, f.options)).toThrow();
  });
  it("verifies retained same-source browser-run provenance", () => {
    const f = fixture();
    const recordPath = join(f.root, "qualified.json"), browserPath = join(f.root, "browser-evidence.json");
    const record = JSON.parse(readFileSync(recordPath, "utf8"));
    const browser = JSON.parse(readFileSync(browserPath, "utf8")); browser.routeLog = "routing evidence";
    const bytes = Buffer.from(JSON.stringify(browser)); writeFileSync(browserPath, bytes);
    Object.assign(record.browserEvidence, { status: "MIRROR_SHIFT_SOURCE_RUN_VERIFIED", runId: "7", attempt: 1, jobId: "8", detailsSha256: hash(bytes) });
    writeFileSync(recordPath, JSON.stringify(record)); f.repack();
    expect(verifyQualifiedArtifact(ids, f.options).status).toBe("QUALIFIED_ARTIFACT_VERIFIED");
    record.browserEvidence.jobId = "invalid"; writeFileSync(recordPath, JSON.stringify(record)); f.repack();
    expect(() => verifyQualifiedArtifact(ids, f.options)).toThrow("browser-provenance");
  });
  it("fails closed for missing artifacts and missing invalidation policy", () => {
    const f = fixture();
    const missing = { ...f.options, api: (path: string) => { if (path.includes("/artifacts/")) throw new Error("not found"); return f.options.api(path); } };
    expect(() => verifyQualifiedArtifact(ids, missing)).toThrow("not found");
    expect(() => verifyQualifiedArtifact(ids, { ...f.options, invalidations: undefined })).toThrow("invalidation-policy");
  });
  it("rejects an explicitly invalidated record", () => {
    const f = fixture(); f.options.invalidations.invalidations.push({ recordSha256: f.recordSha256, reason: "incorrect issuance" });
    expect(() => verifyQualifiedArtifact(ids, f.options)).toThrow("invalidated");
  });
  it("rejects untrusted issuer, expired artifact, corrupted transport and unreviewed issuer code", () => {
    for (const kind of ["issuer", "expired", "transport", "code"]) {
      const f = fixture();
      if (kind === "issuer") f.run.head_branch = "feature";
      if (kind === "expired") f.retained.expired = true;
      if (kind === "transport") f.archive[0] ^= 1;
      if (kind === "code") f.options.readBlob = () => "0".repeat(40);
      expect(() => verifyQualifiedArtifact(ids, f.options)).toThrow();
    }
  });
});

describe("qualified-only selection", () => {
  it("orders verified results by source history and newest attempt", () => {
    const newer = "a".repeat(40), older = "b".repeat(40);
    const pages = [{ total_count: 3, artifacts: [
      { id: 4, name: "qualified-pages-8-1", expired: false },
      { id: 5, name: "qualified-pages-9-1", expired: false },
      { id: 6, name: "qualified-pages-9-2", expired: false },
    ] }];
    const verify = ({ runId, attempt, artifactId }: { runId: string; attempt: string; artifactId: string }) => ({ status: "QUALIFIED_ARTIFACT_VERIFIED", source: runId === "8" ? older : newer, issuerRun: runId, issuerAttempt: Number(attempt), artifactId });
    expect(listQualifiedArtifacts({ pages, history: [newer, older], verify }).map((item: { artifactId: string }) => item.artifactId)).toEqual(["6", "5", "4"]);
  });
  it("rejects duplicate inventory and never downgrades past unverified evidence", () => {
    const artifact = { id: 4, name: "qualified-pages-8-1", expired: false };
    expect(() => listQualifiedArtifacts({ pages: [{ total_count: 2, artifacts: [artifact, artifact] }], history: ["a".repeat(40)], verify: () => ({}) })).toThrow("inventory");
    expect(() => listQualifiedArtifacts({ pages: [{ total_count: 1, artifacts: [artifact] }], history: ["a".repeat(40)], verify: () => { throw new Error("unverified"); } })).toThrow("unverified");
  });
});

describe("qualification issuer sequencing", () => {
  it("keeps the hosted issuer manual, canonical, read-only and non-publishing", () => {
    const workflow = readFileSync(".github/workflows/qualified-artifact.yml", "utf8");
    expect(workflow).toMatch(/workflow_dispatch:/);
    expect(workflow).toMatch(/actions: read/);
    expect(workflow).toMatch(/contents: read/);
    expect(workflow).toMatch(/persist-credentials: false/);
    expect(workflow).toMatch(/include-hidden-files: true/);
    expect(workflow).not.toMatch(/pages:\s*write|id-token:\s*write|contents:\s*write|deploy-pages|environment:\s*github-pages|git push/);
    expect(workflow.indexOf("Require canonical manual invocation")).toBeLessThan(workflow.indexOf("actions/checkout@v4"));
    expect(workflow.indexOf("actions/checkout@v4")).toBeLessThan(workflow.indexOf("Validate and normalize origin"));
    expect(workflow.indexOf("Qualify exact candidate")).toBeLessThan(workflow.indexOf("Retain qualified candidate and evidence"));
    expect(workflow.indexOf("Retain qualified candidate and evidence")).toBeLessThan(workflow.indexOf("Clean qualification staging"));
  });
  it("pins the real candidate bytes and issues only after browser and historical evidence", async () => {
    // @ts-expect-error JavaScript issuer has no declarations
    const { issueQualifiedArtifact } = await import("../../../scripts/qualified-artifact-issuer.mjs");
    const source = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    const sourceTree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { encoding: "utf8" }).trim();
    const temp = mkdtempSync(join(tmpdir(), "qualified-issuer-test-")); dirs.push(temp);
    const original = join(temp, "original"), payload = join(original, "payload"); mkdirSync(payload, { recursive: true });
    writeFileSync(join(payload, "index.html"), "website"); writeFileSync(join(payload, "404.html"), "website");
    const files = inventory(payload);
    const manifest = { schemaVersion: 1, repository: "chau-hm/view-camera-simulator", sourceCommit: source, sourceTree, buildConfiguration: "vite-pages-v1", basePath: "/view-camera-simulator/", mode: "production", nodeVersion: "v24.3.0", packageLockSha256: "d".repeat(64), buildCommand: "npm run build -- --base=<basePath>", files, contentDigest: contentDigest(files) };
    writeFileSync(join(original, "manifest.json"), JSON.stringify(manifest));
    const identity = candidateIdentity(original, { sourceCommit: source, sourceTree });
    writeFileSync(join(original, "validation.json"), JSON.stringify({ ...identity, status: "ARTIFACT_VALIDATED", qualification: "RELEASE_QUALIFICATION_PENDING", deployment: "NOT_DEPLOYED" }));
    const zip = join(temp, "source.zip");
    execFileSync("python3", ["-c", "import os,sys,zipfile\nr,z=sys.argv[1:]\nwith zipfile.ZipFile(z,'w') as a:\n for b,d,fs in os.walk(r):\n  for f in fs:\n   p=os.path.join(b,f);a.write(p,os.path.relpath(p,r))", original, zip]);
    const bytes = readFileSync(zip);
    const candidate = { status: "RELEASE_PREFLIGHT_VERIFIED", source, tree: sourceTree, artifact: { id: "99", transportSize: bytes.length, transportDigest: `sha256:${hash(bytes)}` }, identity, ci: { runId: "1", attempt: 1 }, producer: { runId: "1", attempt: 1 } };
    const ids = [source, "1", "1", "1", "1", "99"];
    const browser = () => ({ status: "MIRROR_SHIFT_SUPPLEMENT_EXECUTED", source, tree: sourceTree, reflection: "EXECUTED", sharedGather: "EXECUTED", details: { source, tree: sourceTree, reflectionLog: "passed", gatherLog: "passed" } });
    let called = 0;
    const qualify = async (_ids: string[], options: { sourceEra: () => Promise<unknown> }) => {
      called++; expect(await options.sourceEra()).toMatchObject({ currentOnlyOwnerStatus: "SUPPLEMENT_EXECUTED" });
      return { status: "RELEASE_HISTORICALLY_QUALIFIED", deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED", historicalDecision: "QUALIFIED_WITH_LEGACY_ARCHIVAL", candidate };
    };
    const result = await issueQualifiedArtifact(ids, { preflight: async () => candidate, findBrowserEvidence: () => null, browser, qualify, download: () => bytes, tempRoot: temp });
    expect(called).toBe(1); expect(result.record).toMatchObject({ status: "ARTIFACT_QUALIFIED", source, tree: sourceTree, deploymentAuthorization: "NOT_GRANTED" });
    expect(readFileSync(join(result.stage, "browser-evidence.json"), "utf8")).toContain("passed");
    const reused = { status: "MIRROR_SHIFT_SOURCE_RUN_VERIFIED", source, tree: sourceTree, reflection: "EXECUTED", sharedGather: "EXECUTED", runId: "7", attempt: 1, jobId: "8", details: { source, tree: sourceTree, routeLog: "routing", reflectionLog: "passed", gatherLog: "passed" } };
    const reuseQualify = async (_ids: string[], options: { sourceEra: () => Promise<unknown> }) => {
      expect(await options.sourceEra()).toMatchObject({ currentOnlyOwnerStatus: "SOURCE_RUN_EXECUTED" });
      return { status: "RELEASE_HISTORICALLY_QUALIFIED", deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED", historicalDecision: "QUALIFIED_WITH_LEGACY_ARCHIVAL", candidate };
    };
    const reuseResult = await issueQualifiedArtifact(ids, { preflight: async () => candidate, findBrowserEvidence: () => reused, browser: () => { throw new Error("unexpected browser execution"); }, qualify: reuseQualify, download: () => bytes, tempRoot: temp });
    expect(reuseResult.record.browserEvidence.status).toBe("MIRROR_SHIFT_SOURCE_RUN_VERIFIED");
    const partial = { ...reused, sharedGather: "NOT_APPLICABLE_TO_PUSH", details: { ...reused.details, gatherLog: "" } };
    const partialBrowser = (_input: unknown, options: { lanes: { reflection: boolean; sharedGather: boolean } }) => {
      expect(options.lanes).toEqual({ reflection: false, sharedGather: true });
      return { status: "MIRROR_SHIFT_SUPPLEMENT_EXECUTED", source, tree: sourceTree, reflection: "NOT_RUN", sharedGather: "EXECUTED", details: { source, tree: sourceTree, reflectionLog: "", gatherLog: "gather passed" } };
    };
    const partialQualify = async (_ids: string[], options: { sourceEra: () => Promise<unknown> }) => {
      expect(await options.sourceEra()).toMatchObject({ currentOnlyOwnerStatus: "SOURCE_RUN_AND_SUPPLEMENT" });
      return { status: "RELEASE_HISTORICALLY_QUALIFIED", deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED", historicalDecision: "QUALIFIED_WITH_LEGACY_ARCHIVAL", candidate };
    };
    const partialResult = await issueQualifiedArtifact(ids, { preflight: async () => candidate, findBrowserEvidence: () => partial, browser: partialBrowser, qualify: partialQualify, download: () => bytes, tempRoot: temp });
    expect(partialResult.record.browserEvidence).toMatchObject({ status: "MIRROR_SHIFT_COMBINED_VERIFIED", reflection: "EXECUTED", sharedGather: "EXECUTED" });
    await expect(issueQualifiedArtifact(ids, { preflight: async () => candidate, findBrowserEvidence: () => null, browser: () => { throw new Error("browser failed"); }, qualify, download: () => bytes, tempRoot: temp })).rejects.toThrow("browser failed");
    expect(called).toBe(1);
  });
});
