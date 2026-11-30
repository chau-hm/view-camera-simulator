import { afterEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
// @ts-expect-error JavaScript module has no declaration
import { inspectRetainedArchive, prepareQualifiedArchive } from "../../../scripts/retained-qualified-archive.mjs";
// @ts-expect-error JavaScript module has no declaration
import { verifyPreviousPagesOutcome, verifyPriorDeployment, verifyRetainedRelease } from "../../../scripts/retained-release.mjs";
// @ts-expect-error JavaScript module has no declaration
import { assertMatchingRetainedRelease, verifyPackage } from "../../../scripts/retained-release-workflow.mjs";
// @ts-expect-error Existing JavaScript helper has no declaration
import { candidateIdentity, contentDigest, inventory } from "../../../scripts/pages-artifact.mjs";

const dirs: string[] = [];
const hash = (value: Buffer) => createHash("sha256").update(value).digest("hex");
const invalidations = { schemaVersion: 1, invalidations: [] };
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "retained-archive-test-")); dirs.push(root);
  const candidate = join(root, "candidate"), payload = join(candidate, "payload"); mkdirSync(payload, { recursive: true });
  writeFileSync(join(payload, "index.html"), "site"); writeFileSync(join(payload, "404.html"), "site");
  writeFileSync(join(payload, ".nojekyll"), ""); mkdirSync(join(payload, ".well-known")); writeFileSync(join(payload, ".well-known", "proof"), "public");
  const source = "a".repeat(40), tree = "b".repeat(40), files = inventory(payload);
  writeFileSync(join(candidate, "manifest.json"), JSON.stringify({ schemaVersion: 1, repository: "chau-hm/view-camera-simulator", sourceCommit: source, sourceTree: tree, buildConfiguration: "vite-pages-v1", basePath: "/view-camera-simulator/", mode: "production", nodeVersion: "v24.3.0", packageLockSha256: "d".repeat(64), buildCommand: "npm run build -- --base=<basePath>", files, contentDigest: contentDigest(files) }));
  const identity = candidateIdentity(candidate, { sourceCommit: source, sourceTree: tree });
  writeFileSync(join(candidate, "validation.json"), JSON.stringify({ ...identity, status: "ARTIFACT_VALIDATED", qualification: "RELEASE_QUALIFICATION_PENDING", deployment: "NOT_DEPLOYED" }));
  const record = Buffer.from(JSON.stringify({ schemaVersion: 1, status: "ARTIFACT_QUALIFIED", repository: "chau-hm/view-camera-simulator", source, tree, identity, issuer: { runId: "21", attempt: "1" }, deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED" }));
  writeFileSync(join(root, "qualified.json"), record); writeFileSync(join(root, "qualification.json"), "{}"); writeFileSync(join(root, "browser-evidence.json"), "{}");
  const zip = join(tmpdir(), `retained-fixture-${process.pid}-${Math.random()}.zip`); dirs.push(zip);
  execFileSync("python3", ["-c", "import os,sys,zipfile\nr,z=sys.argv[1:]\nwith zipfile.ZipFile(z,'w') as a:\n for base,dirs,files in os.walk(r):\n  for f in files:\n   p=os.path.join(base,f);a.write(p,os.path.relpath(p,r))", root, zip]);
  const bytes = readFileSync(zip), recordSha256 = hash(record);
  const descriptor = { schemaVersion: 1, repository: "chau-hm/view-camera-simulator", source, tree, issuerRun: "21", issuerAttempt: "1", qualifiedArtifactId: "22", recordSha256, contentDigest: identity.contentDigest, archiveSha256: hash(bytes), archiveSize: bytes.length };
  return { bytes, descriptor, identity, root };
}
afterEach(() => { for (const path of dirs.splice(0)) rmSync(path, { recursive: true, force: true }); });
describe("retained qualified archive content", () => {
  it("checks unchanged bytes, payload identity and invalidation without external storage", () => {
    const f = fixture();
    expect(inspectRetainedArchive(f.bytes, f.descriptor, invalidations)).toMatchObject({ status: "RETAINED_CONTENT_VERIFIED", identity: f.identity, deployment: "NOT_DEPLOYED" });
    expect(() => inspectRetainedArchive(f.bytes, f.descriptor, { schemaVersion: 1, invalidations: [{ recordSha256: f.descriptor.recordSha256, reason: "revoked" }] })).toThrow("invalidated");
    const changed = Buffer.from(f.bytes); changed[0] ^= 1;
    expect(() => inspectRetainedArchive(changed, f.descriptor, invalidations)).toThrow("identity-mismatch");
    expect(() => inspectRetainedArchive(f.bytes, { ...f.descriptor, source: "c".repeat(40) }, invalidations)).toThrow("identity-mismatch");
    expect(() => inspectRetainedArchive(f.bytes, { ...f.descriptor, recordSha256: "e".repeat(64) }, invalidations)).toThrow("record-mismatch");
  });
  it("rejects a missing or unexpected payload file even if the transport is rehashed", () => {
    const f = fixture();
    const pack = () => {
      const zip = join(tmpdir(), `retained-mutated-${process.pid}-${Math.random()}.zip`); dirs.push(zip);
      execFileSync("python3", ["-c", "import os,sys,zipfile\nr,z=sys.argv[1:]\nwith zipfile.ZipFile(z,'w') as a:\n for base,dirs,files in os.walk(r):\n  for f in files:\n   p=os.path.join(base,f);a.write(p,os.path.relpath(p,r))", f.root, zip]);
      const bytes = readFileSync(zip); return { bytes, descriptor: { ...f.descriptor, archiveSha256: hash(bytes), archiveSize: bytes.length } };
    };
    rmSync(join(f.root, "candidate/payload/.nojekyll")); let changed = pack();
    expect(() => inspectRetainedArchive(changed.bytes, changed.descriptor, invalidations)).toThrow();
    writeFileSync(join(f.root, "candidate/payload/.nojekyll"), ""); writeFileSync(join(f.root, "candidate/payload/unexpected"), "extra"); changed = pack();
    expect(() => inspectRetainedArchive(changed.bytes, changed.descriptor, invalidations)).toThrow();
  });
  it("retains only the same bytes handed to successful qualification verification", () => {
    const f = fixture(); let calls = 0;
    const result = prepareQualifiedArchive({ runId: "21", attempt: "1", artifactId: "22" }, { invalidations, download: () => { calls++; return f.bytes; }, verify: (_ids: unknown, options: { download: (id: string) => Buffer }) => { options.download("22"); return { status: "QUALIFIED_ARTIFACT_VERIFIED", source: f.descriptor.source, tree: f.descriptor.tree, recordSha256: f.descriptor.recordSha256, contentDigest: f.descriptor.contentDigest }; } });
    expect(calls).toBe(1); expect(result.archive.equals(f.bytes)).toBe(true); expect(result.descriptor).toEqual(f.descriptor);
    expect(() => prepareQualifiedArchive({ runId: "21", attempt: "1", artifactId: "22" }, { invalidations, download: () => f.bytes, verify: () => ({ status: "UNTRUSTED" }) })).toThrow("not-verified");
  });
  it("authenticates retained release provenance without accessing the original Actions artifact", () => {
    const f = fixture(), issuerSource = "c".repeat(40), run = "81", tag = `vcs-${f.descriptor.source}`;
    const descriptor = { ...f.descriptor, retention: { workflow: ".github/workflows/retained-release.yml", source: issuerSource, runId: run, attempt: "1" } };
    const descriptorBytes = Buffer.from(JSON.stringify(descriptor));
    const asset = (id: number, name: string, bytes: Buffer) => ({ id, name, state: "uploaded", uploader: { login: "github-actions[bot]" }, size: bytes.length, digest: `sha256:${hash(bytes)}` });
    const release = { id: 1, tag_name: tag, draft: false, prerelease: false, author: { login: "github-actions[bot]" }, assets: [asset(11, "release.json", descriptorBytes), asset(12, "qualified-pages.zip", f.bytes)] };
    const workflow = { id: 3, path: ".github/workflows/retained-release.yml" };
    const workflowRun = { id: 81, run_attempt: 1, workflow_id: 3, path: workflow.path, event: "workflow_dispatch", head_branch: "main", head_sha: issuerSource, status: "completed", conclusion: "success", repository: { full_name: "chau-hm/view-camera-simulator" }, head_repository: { full_name: "chau-hm/view-camera-simulator" } };
    const jobs = { total_count: 1, jobs: [{ id: 4, name: "retain", run_id: 81, run_attempt: 1, head_sha: issuerSource, status: "completed", conclusion: "success", steps: ["Recheck verified archive", "Publish verified release"].map((name) => ({ name, status: "completed", conclusion: "success" })) }] };
    const tagObjectId = "f".repeat(40);
    const tagRef = { ref: `refs/tags/${tag}`, object: { type: "tag", sha: tagObjectId } };
    const tagObject = { sha: tagObjectId, tag, object: { type: "commit", sha: f.descriptor.source }, message: JSON.stringify({ schemaVersion: 1, descriptorSha256: hash(descriptorBytes), archiveSha256: f.descriptor.archiveSha256, recordSha256: f.descriptor.recordSha256, retentionRun: run, retentionAttempt: "1" }) };
    const requests: string[] = [];
    const readApi = (path: string) => { requests.push(path); if (path.startsWith("releases/tags/")) return release; if (path.includes("/jobs?")) return jobs; if (path.startsWith("actions/runs/")) return workflowRun; if (path.startsWith("actions/workflows/")) return workflow; if (path.startsWith("git/ref/")) return tagRef; if (path.startsWith("git/tags/")) return tagObject; throw Error("unexpected original Actions request: " + path); };
    const options = { readApi, download: (assetId: string) => assetId === "11" ? descriptorBytes : f.bytes, canonical: (source: string) => source === issuerSource, sourceTree: () => f.descriptor.tree, invalidations };
    const result = verifyRetainedRelease(tag, options);
    expect(verifyRetainedRelease(tag, { ...options, invalidations: { schemaVersion: 1, invalidations: [{ recordSha256: "e".repeat(64), reason: "unrelated" }] } }).status).toBe("RETAINED_RELEASE_VERIFIED");
    expect(result).toMatchObject({ status: "RETAINED_RELEASE_VERIFIED", archiveSha256: f.descriptor.archiveSha256, deployment: "NOT_DEPLOYED" });
    expect(requests.some((path) => path.startsWith("actions/artifacts/"))).toBe(false);
    expect(() => verifyRetainedRelease(tag, { ...options, canonical: () => false })).toThrow("run-untrusted");
    expect(() => verifyRetainedRelease(tag, { ...options, sourceTree: () => "e".repeat(40) })).toThrow("tree-mismatch");
    expect(() => verifyRetainedRelease(tag, { ...options, invalidations: { schemaVersion: 1, invalidations: [{ recordSha256: f.descriptor.recordSha256, reason: "revoked" }] } })).toThrow("invalidated");
    const originalTagBinding = tagObject.message; tagObject.message = JSON.stringify({ schemaVersion: 1, descriptorSha256: "f".repeat(64) });
    expect(() => verifyRetainedRelease(tag, options)).toThrow("tag-binding-invalid"); tagObject.message = originalTagBinding;
    release.draft = true; expect(() => verifyRetainedRelease(tag, options)).toThrow("release-untrusted"); release.draft = false;
    workflowRun.conclusion = "failure"; expect(() => verifyRetainedRelease(tag, options)).toThrow("run-untrusted"); workflowRun.conclusion = "success";
    jobs.jobs[0].steps[1].conclusion = "failure"; expect(() => verifyRetainedRelease(tag, options)).toThrow("step-untrusted"); jobs.jobs[0].steps[1].conclusion = "success";
    tagObject.object.sha = "e".repeat(40); expect(() => verifyRetainedRelease(tag, options)).toThrow("tag-mismatch"); tagObject.object.sha = f.descriptor.source;
    release.assets[1].digest = `sha256:${"f".repeat(64)}`;
    expect(() => verifyRetainedRelease(tag, options)).toThrow("asset-corrupt");
    release.assets.pop(); expect(() => verifyRetainedRelease(tag, options)).toThrow("assets-invalid");
  });

  it("accepts only a prior completed deployment of the exact release and payload", () => {
    const tag = `vcs-${"a".repeat(40)}`, payload = "b".repeat(64), source = "c".repeat(40);
    const path = ".github/workflows/retained-release.yml";
    const run = { id: 81, run_attempt: 1, workflow_id: 3, path, event: "workflow_dispatch", head_branch: "main", head_sha: source, status: "completed", conclusion: "success", repository: { full_name: "chau-hm/view-camera-simulator" }, head_repository: { full_name: "chau-hm/view-camera-simulator" } };
    const workflow = { id: 3, path };
    const job = { id: 4, name: `Publish ${tag} / ${payload}`, run_id: 81, run_attempt: 1, head_sha: source, status: "completed", conclusion: "success", steps: ["Deploy approved Pages package", "Verify public index bytes"].map((name) => ({ name, status: "completed", conclusion: "success" })) };
    const jobs = { total_count: 1, jobs: [job] };
    const readApi = (endpoint: string) => endpoint.includes("/jobs?") ? jobs : endpoint.startsWith("actions/workflows/") ? workflow : run;
    const options = { readApi, canonical: (commit: string) => commit === source };
    expect(verifyPriorDeployment("81", tag, payload, options).status).toBe("PRIOR_DEPLOYMENT_VERIFIED");
    expect(() => verifyPriorDeployment("81", tag, "d".repeat(64), options)).toThrow("not-successful");
    job.steps[0].conclusion = "failure"; expect(() => verifyPriorDeployment("81", tag, payload, options)).toThrow("not-verified");
    job.steps[0].conclusion = "skipped"; expect(() => verifyPriorDeployment("81", tag, payload, options)).toThrow("not-verified");
    run.status = "in_progress"; expect(() => verifyPriorDeployment("81", tag, payload, options)).toThrow("run-untrusted");
  });
  it("keeps default rehearsal and publication disabled with write permissions isolated", () => {
    const workflow = readFileSync(".github/workflows/retained-release.yml", "utf8");
    expect(workflow).toMatch(/workflow_dispatch:/); expect(workflow).not.toMatch(/\n\s*push:/);
    expect(workflow).toMatch(/default: rehearse/); expect(workflow).toMatch(/if: \${{ inputs\.operation == 'rehearse' && false }}/);
    const prepare = workflow.slice(workflow.indexOf("  prepare:"), workflow.indexOf("  retain:"));
    const retain = workflow.slice(workflow.indexOf("  retain:"), workflow.indexOf("  deploy:"));
    expect(prepare).not.toMatch(/contents:\s*write|pages:\s*write|id-token:\s*write|deploy-pages/);
    expect(retain).toMatch(/contents:\s*write/); expect(retain).not.toMatch(/pages:\s*write|id-token:\s*write|deploy-pages/);
    expect(workflow.indexOf("Recheck selected release before packaging")).toBeLessThan(workflow.indexOf("Upload actual Pages package"));
    expect(workflow.indexOf("Retrieve and verify actual Pages package")).toBeLessThan(workflow.indexOf("  deploy:"));
    expect(workflow.indexOf("Recheck approved release and current invalidation")).toBeLessThan(workflow.indexOf("Deploy approved Pages package"));
    expect(workflow).not.toMatch(/npm run build|evidence:qualify|promote:production/);
  });

  it("requires a resolved previous Pages outcome before another publication", () => {
    const deployments = [{ id: 9, environment: "github-pages" }, { id: 8, environment: "github-pages" }];
    const own = [{ state: "in_progress", created_at: "2026-11-30T00:00:01Z", log_url: "https://github.com/chau-hm/view-camera-simulator/actions/runs/81/job/1" }];
    const prior = [{ state: "success", created_at: "2026-11-29T00:00:01Z", log_url: "https://github.com/chau-hm/view-camera-simulator/actions/runs/80/job/1" }];
    const readApi = (path: string) => path.startsWith("deployments?") ? deployments : path.includes("/9/") ? own : prior;
    expect(verifyPreviousPagesOutcome("81", { readApi })).toEqual({ status: "PREVIOUS_DEPLOYMENT_CONFIRMED", deploymentId: "8" });
    prior[0].state = "failure"; expect(() => verifyPreviousPagesOutcome("81", { readApi })).toThrow("unresolved");
    prior[0].state = "in_progress"; expect(() => verifyPreviousPagesOutcome("81", { readApi })).toThrow("unresolved");
    prior.length = 0; expect(() => verifyPreviousPagesOutcome("81", { readApi })).toThrow("unavailable");
  });

  it("checks the exact Pages artifact and rejects a changed package identity", () => {
    const f = fixture(), stage = mkdtempSync(join(tmpdir(), "retained-pages-test-")); dirs.push(stage);
    cpSync(f.root, join(stage, "contents"), { recursive: true });
    const descriptorBytes = Buffer.from(JSON.stringify(f.descriptor));
    writeFileSync(join(stage, "release.json"), descriptorBytes); writeFileSync(join(stage, "qualified-pages.zip"), f.bytes);
    const tar = join(stage, "artifact.tar"), extracted = join(stage, "local-extract");
    execFileSync("python3", ["scripts/release-pages-package.py", join(stage, "contents/candidate/payload"), join(stage, "contents/candidate/manifest.json"), tar, extracted]);
    const packageZip = join(stage, "package.zip");
    execFileSync("python3", ["-c", "import sys,zipfile\nwith zipfile.ZipFile(sys.argv[2],'w') as z:z.write(sys.argv[1],'artifact.tar')", tar, packageZip]);
    const bytes = readFileSync(packageZip), source = "c".repeat(40);
    const metadata = { id: 31, name: "pages-retained-81-1", expired: false, expires_at: "2099-01-01T00:00:00Z", size_in_bytes: bytes.length, digest: `sha256:${hash(bytes)}`, workflow_run: { id: 81, head_sha: source, head_branch: "main", repository_id: 1283640696, head_repository_id: 1283640696 } };
    const before = { run: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT, sha: process.env.GITHUB_SHA, digest: process.env.EXPECTED_PACKAGE_DIGEST };
    try {
      process.env.GITHUB_RUN_ID = "81"; process.env.GITHUB_RUN_ATTEMPT = "1"; process.env.GITHUB_SHA = source;
      const result = verifyPackage(stage, hash(descriptorBytes), hash(f.bytes), "31", { readApi: () => metadata, download: () => bytes });
      expect(result.payload).toEqual({ fileCount: f.identity.fileCount, size: f.identity.size, contentDigest: f.identity.contentDigest });
      // A replacement artifact fails before any package extraction or publication.
      metadata.id = 32;
      expect(() => verifyPackage(stage, hash(descriptorBytes), hash(f.bytes), "31", { readApi: () => metadata, download: () => bytes })).toThrow("association-mismatch");
    } finally {
      for (const [key, value] of Object.entries({ GITHUB_RUN_ID: before.run, GITHUB_RUN_ATTEMPT: before.attempt, GITHUB_SHA: before.sha, EXPECTED_PACKAGE_DIGEST: before.digest })) {
        if (value === undefined) delete process.env[key]; else process.env[key] = value;
      }
    }
  });

  it("accepts only an identical already-retained release", () => {
    const archiveHash = "a".repeat(64), recordHash = "b".repeat(64);
    const retained = { status: "RETAINED_RELEASE_VERIFIED", archiveSha256: archiveHash, descriptor: { recordSha256: recordHash } };
    expect(() => assertMatchingRetainedRelease(retained, archiveHash, recordHash)).not.toThrow();
    expect(() => assertMatchingRetainedRelease(retained, "c".repeat(64), recordHash)).toThrow("conflict");
    expect(() => assertMatchingRetainedRelease(retained, archiveHash, "d".repeat(64))).toThrow("conflict");
    expect(() => assertMatchingRetainedRelease({ ...retained, status: "UNVERIFIED" }, archiveHash, recordHash)).toThrow("conflict");
  });

});
