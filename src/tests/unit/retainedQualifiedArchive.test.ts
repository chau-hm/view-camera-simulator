import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
// @ts-expect-error JavaScript module has no declaration
import { inspectRetainedArchive, prepareQualifiedArchive } from "../../../scripts/retained-qualified-archive.mjs";
// @ts-expect-error JavaScript module has no declaration
import { observeHistoricalRelease, verifyDeploymentAssociation, verifyPreviousPagesOutcome, verifyPriorDeployment, verifyRetainedRelease } from "../../../scripts/retained-release.mjs";
// @ts-expect-error JavaScript module has no declaration
import { assertMatchingRetainedRelease, createRetention, releasePin, verifyReleasePin, writeRetainedStage, verifyPackage, verifyPublicationEnvironment, verifyRecoveryPublicState } from "../../../scripts/retained-release-workflow.mjs";
// @ts-expect-error JavaScript module has no declaration
import { verifyPublishedPages } from "../../../scripts/verify-published-pages.mjs";
// @ts-expect-error Existing JavaScript helper has no declaration
import { candidateIdentity, contentDigest, inventory } from "../../../scripts/pages-artifact.mjs";

// @ts-expect-error Existing JavaScript release consumer
import { selectedRelease, reconcileSelection, verifyLiveAuthority } from "../../../scripts/release-single.mjs";

const dirs: string[] = [];
const hash = (value: Buffer) => createHash("sha256").update(value).digest("hex");
const invalidations = { schemaVersion: 1, invalidations: [] };
function fixture(source = "a".repeat(40)) {
  const root = mkdtempSync(join(tmpdir(), "retained-archive-test-")); dirs.push(root);
  const candidate = join(root, "candidate"), payload = join(candidate, "payload"); mkdirSync(payload, { recursive: true });
  writeFileSync(join(payload, "index.html"), "site"); writeFileSync(join(payload, "404.html"), "site");
  mkdirSync(join(payload, "assets")); writeFileSync(join(payload, "assets/main-abcdef.js"), "asset");
  writeFileSync(join(payload, ".nojekyll"), ""); mkdirSync(join(payload, ".well-known")); writeFileSync(join(payload, ".well-known", "proof"), "public");
  const tree = "b".repeat(40), files = inventory(payload);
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
  it("authenticates a retained archive in the single-workflow reader without candidate source policy", () => {
    const f = fixture();
    const output = execFileSync(process.execPath, ["--input-type=module", "-e", `
      import { registerHooks } from "node:module";
      import { readFileSync } from "node:fs";
      registerHooks({ load(url, ctx, next) {
        if (["rq1a-source-profile", "release-candidate-eligibility", "release-artifact-preflight",
          "qualified-artifact-issuer", "historical-source-execution", "require-a2-qualification", "release-artifact-qualify"].some(name => url.endsWith("/" + name + ".mjs")))
          throw Error("unexpected qualification dependency " + url);
        return next(url, ctx);
      } });
      await import("./scripts/release-single.mjs");
      const { inspectRetainedArchive } = await import("./scripts/retained-qualified-archive.mjs");
      const { archive, descriptor, invalidations } = JSON.parse(readFileSync(0, "utf8"));
      const result = inspectRetainedArchive(Buffer.from(archive, "base64"), descriptor, invalidations);
      console.log(JSON.stringify([result.status, result.identity.contentDigest]));
    `], { encoding: "utf8", input: JSON.stringify({ archive: f.bytes.toString("base64"), descriptor: f.descriptor, invalidations }) });
    expect(JSON.parse(output)).toEqual(["RETAINED_CONTENT_VERIFIED", f.identity.contentDigest]);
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
  const singleWorkflow = ".github/workflows/release-single.yml";
  function retainedFixture(workflowPath = ".github/workflows/retained-release.yml", attempt = "1", source?: string) {
    const f = fixture(source), issuerSource = workflowPath === singleWorkflow ? f.descriptor.source : "c".repeat(40), run = "81", tag = `vcs-${f.descriptor.source}`;
    const descriptor = { ...f.descriptor, retention: { workflow: workflowPath, source: issuerSource, runId: run, attempt } };
    const descriptorBytes = Buffer.from(JSON.stringify(descriptor));
    const asset = (id: number, name: string, bytes: Buffer) => ({ id, name, state: "uploaded", uploader: { login: "github-actions[bot]" }, size: bytes.length, digest: `sha256:${hash(bytes)}` });
    const release = { id: 1, tag_name: tag, draft: false, prerelease: false, author: { login: "github-actions[bot]" }, assets: [asset(11, "release.json", descriptorBytes), asset(12, "qualified-pages.zip", f.bytes)] };
    const workflow = { id: 3, path: workflowPath };
    const workflowRun = { id: 81, run_attempt: 1, workflow_id: 3, path: workflow.path, event: "workflow_dispatch", head_branch: "main", head_sha: issuerSource, status: "completed", conclusion: "success", repository: { full_name: "chau-hm/view-camera-simulator" }, head_repository: { full_name: "chau-hm/view-camera-simulator" } };
    const jobs = { total_count: 1, jobs: [{ id: 4, name: "retain", run_id: 81, run_attempt: 1, head_sha: issuerSource, status: "completed", conclusion: "success", steps: ["Recheck verified archive", "Publish verified release"].map((name) => ({ name, status: "completed", conclusion: "success" })) }] };
    const tagObjectId = "f".repeat(40);
    const tagRef = { ref: `refs/tags/${tag}`, object: { type: "tag", sha: tagObjectId } };
    const tagObject = { sha: tagObjectId, tag, object: { type: "commit", sha: f.descriptor.source }, message: JSON.stringify({ schemaVersion: 1, descriptorSha256: hash(descriptorBytes), archiveSha256: f.descriptor.archiveSha256, recordSha256: f.descriptor.recordSha256, retentionRun: run, retentionAttempt: attempt }) };
    const requests: string[] = [];
    const readApi = (path: string) => { requests.push(path); if (path.startsWith("releases/tags/")) return release; if (path.includes("/jobs?")) return jobs; if (path.startsWith("actions/runs/")) return workflowRun; if (path.startsWith("actions/workflows/")) return workflow; if (path.startsWith("git/ref/")) return tagRef; if (path.startsWith("git/tags/")) return tagObject; throw Error("unexpected original Actions request: " + path); };
    const options = { readApi, download: (assetId: string) => assetId === "11" ? descriptorBytes : f.bytes, canonical: (source: string) => source === issuerSource, sourceTree: () => f.descriptor.tree, invalidations };
    return { f, issuerSource, run, tag, release, workflowRun, workflow, jobs, tagObject, tagRef, requests, readApi, options };
  }

  it("authenticates a revoked predecessor at admission and protected revalidation while requiring an eligible selection", async () => {
    const a = retainedFixture();
    const b = retainedFixture(undefined, "1", "e".repeat(40));
    b.release.id = 2;
    const policy = { schemaVersion: 1, invalidations: [] as { recordSha256: string; reason: string }[] };
    const singleRun = { runId: "99", source: a.issuerSource };
    const repo = { full_name: "chau-hm/view-camera-simulator" }, environment = "github-pages";
    const previous = { id: 80, environment, sha: singleRun.source, ref: "main", created_at: "2026-12-09T00:00:00Z" };
    const own = { ...previous, id: 90, created_at: "2026-12-10T00:00:00Z" };
    const job = { id: 83, run_id: 82, run_attempt: 1, head_sha: previous.sha, status: "completed", conclusion: "success",
      name: `Publish ${a.tag} / ${a.f.descriptor.contentDigest}`, steps: ["Deploy approved Pages package", "Verify public index bytes", "Record verified deployment"]
        .map((name, i) => ({ name, number: i + 4, status: "completed", conclusion: "success" })) };
    const run = { id: 82, run_attempt: 1, workflow_id: 88, path: singleWorkflow, head_sha: previous.sha, head_branch: "main", event: "workflow_dispatch",
      repository: repo, head_repository: repo, status: "completed", conclusion: "success" };
    const record = { id: 72, state: "success", created_at: "2026-12-09T00:00:02Z", environment,
      log_url: `https://github.com/${repo.full_name}/actions/runs/82/job/83` };
    const binding = { ...record, id: 71, state: "in_progress", created_at: "2026-12-09T00:00:01Z", creator: { login: "github-actions[bot]" },
      description: `verified 1 ${hash(a.options.download("11"))} operation 84` };
    let protectedJob = false;
    const api = (path: string) => {
      switch (path) {
        case "deployments?environment=github-pages&per_page=100": return protectedJob ? [own, previous] : [previous];
        case "deployments/80": return previous;
        case "deployments/80/statuses?per_page=100": return [record, binding];
        case "deployments/90/statuses?per_page=100": return [{ ...record, state: "in_progress", log_url: `https://github.com/${repo.full_name}/actions/runs/99/job/93` }];
        case "actions/jobs/83": return job;
        case "actions/runs/82/attempts/1": return run;
        case "actions/workflows/88": return { id: 88, path: singleWorkflow };
        case "actions/runs/82/approvals": return [{ state: "approved", environments: [{ id: 5, name: environment }], user: { id: 84 } }];
        case "pages/deployments/operation": return { status: "succeed" };
        default: return a.readApi(path);
      }
    };
    const readLog = () => `Created deployment for ${previous.sha}, ID: operation`;
    // Exercise the real default historical reader. Only its binary asset transport and Git objects are fixtures.
    const bin = mkdtempSync(join(tmpdir(), "vcs-history-reader-"));
    dirs.push(bin);
    writeFileSync(join(bin, "11"), a.options.download("11"));
    writeFileSync(join(bin, "12"), a.f.bytes);
    writeFileSync(join(bin, "gh"), '#!/bin/sh\ncase "$*" in */assets/11) cat "$VCS_HISTORY_FIXTURE/11";; */assets/12) cat "$VCS_HISTORY_FIXTURE/12";; *) exit 1;; esac\n', { mode: 0o700 });
    writeFileSync(join(bin, "git"), `#!/bin/sh\ncase "$*" in "rev-list --first-parent refs/remotes/origin/main") echo ${previous.sha};; "rev-parse ${a.f.descriptor.source}^{tree}") echo ${a.f.descriptor.tree};; *) exit 1;; esac\n`, { mode: 0o700 });
    vi.stubEnv("PATH", bin + ":" + process.env.PATH);
    vi.stubEnv("VCS_HISTORY_FIXTURE", bin);
    const requestFor = (f: typeof a, mode = "retained") => ({
      mode, source: f.f.descriptor.source, previous: "80", release: String(f.release.id), proof: hash(f.options.download("11")),
    });
    const select = (f: typeof a, mode = "retained") => selectedRelease(requestFor(f, mode), singleRun, policy, undefined,
      (tag: string) => verifyRetainedRelease(tag, { ...f.options, invalidations: policy, singleRun }));
    const boundary = (selected: ReturnType<typeof select>) => reconcileSelection(requestFor(b), selected, singleRun, protectedJob ? "93" : undefined,
      { api, readLog, invalidations: policy });
    const audit = () => verifyDeploymentAssociation("80", { readApi: api, readLog, invalidations: policy });
    try {
      expect(a.f.descriptor.contentDigest).toBe(b.f.descriptor.contentDigest);
      const admitted = select(b), pin = releasePin(admitted);
      expect(audit()).toMatchObject({ source: a.f.descriptor.source, qualificationRevoked: false });
      await boundary(admitted);
      policy.invalidations.push({ recordSha256: a.f.descriptor.recordSha256, reason: "incident A" });
      expect(audit()).toMatchObject({ releaseId: "1", source: a.f.descriptor.source, qualificationRevoked: true });
      await boundary(select(b));
      protectedJob = true;
      const current = select(b);
      verifyReleasePin(pin, current);
      expect(await boundary(current)).toEqual({ deployment: "90" });
      expect(() => select(a)).toThrow("invalidated");
      expect(() => select(a, "rollback")).toThrow("invalidated");
      const observed = observeHistoricalRelease(a.tag, { ...a.options, invalidations: policy });
      expect(() => releasePin(observed)).toThrow("ineligible");
      expect(() => writeRetainedStage(observed)).toThrow("ineligible");
      const claimed = { currentTag: a.tag, currentReleaseId: "1", currentTagObject: observed.tagObjectId,
        currentArchive: observed.archiveSha256, currentRecord: observed.descriptor.recordSha256, currentDigest: observed.descriptor.contentDigest };
      // A failed recording after a successful Pages operation needs the original incident
      // and public-state proof, even when the content being replaced has been revoked.
      record.state = "failure";
      run.conclusion = job.conclusion = job.steps[2].conclusion = "failure";
      const req = { ...requestFor(b), recovery: { schemaVersion: 1, deploymentId: "80", statusId: "72", environmentState: "failure",
        runId: "82", attempt: "1", jobId: "83", pagesId: "operation", pagesStatus: "succeed", reason: "Replace the withdrawn release",
        selectedTag: b.tag, selectedDigest: b.f.descriptor.contentDigest, ...claimed } };
      const recovery = await reconcileSelection(req, current, singleRun, "93", { api, invalidations: policy, readLog,
        prove: (incident: object, options: object) => verifyRecoveryPublicState(incident, { ...options, tempRoot: tmpdir(),
          checkPublic: (manifest: object, opts: object) => verifyPublishedPages(manifest, { ...opts, attempts: 1,
            request: async (url: URL) => new Response(readFileSync(join(a.f.root, "candidate/payload", url.pathname.endsWith(".js") ? "assets/main-abcdef.js" : "index.html"), "utf8")) }) }) });
      expect(recovery).toMatchObject({ deployment: "90", incident: {
        status: "PREVIOUS_DEPLOYMENT_RECONCILED", publicState: a.tag, publicQualificationRevoked: true, bindingId: "71" } });
      record.state = run.conclusion = job.conclusion = job.steps[2].conclusion = "success";
      policy.invalidations.push({ recordSha256: b.f.descriptor.recordSha256, reason: "incident B" });
      expect(() => select(b)).toThrow("invalidated");
      binding.description = binding.description.replace(hash(a.options.download("11")), hash(b.options.download("11")));
      await expect(boundary(current)).rejects.toThrow("deployment-release-mismatch");
      binding.description = binding.description.replace(hash(b.options.download("11")), hash(a.options.download("11")));
      writeFileSync(join(bin, "12"), Buffer.from("corrupt"));
      await expect(boundary(current)).rejects.toThrow("asset-corrupt");
    } finally { vi.unstubAllEnvs(); }
  });

  it("trusts only successful retention and admission in the exact active single workflow or a completed prior run", () => {
    const { f, tag, issuerSource, run, workflowRun, workflow, jobs, options } = retainedFixture(singleWorkflow);
    const singleRun = { runId: run, source: issuerSource };
    const active = { ...options, singleRun };
    const later = { ...options, singleRun: { runId: "82", source: "d".repeat(40) } };
    Object.assign(workflowRun, { status: "in_progress", conclusion: null });
    expect(() => verifyRetainedRelease(tag, options)).toThrow("descriptor-invalid");
    expect(() => verifyRetainedRelease(tag, { ...active, freshRetention: singleRun })).toThrow("context-invalid");
    expect(() => verifyRetainedRelease(tag, active)).toThrow("admission-untrusted");
    const retain = jobs.jobs[0], admit = { ...retain, id: 5, name: "admit", steps: [] };
    jobs.total_count = jobs.jobs.push(admit);
    expect(verifyRetainedRelease(tag, active)).toMatchObject({ status: "RETAINED_RELEASE_VERIFIED", deploymentAuthorization: "NOT_GRANTED" });
    expect(() => observeHistoricalRelease(tag, active)).toThrow("run-untrusted");
    expect(() => verifyRetainedRelease(tag, later)).toThrow("run-untrusted");
    expect(() => verifyRetainedRelease(tag, { ...active, singleRun: { runId: run, source: "d".repeat(40) } })).toThrow("run-untrusted");
    expect(() => verifyRetainedRelease(tag, { ...active, canonical: () => false })).toThrow("run-untrusted");
    workflow.path = ".github/workflows/retained-release.yml";
    expect(() => verifyRetainedRelease(tag, active)).toThrow("workflow-untrusted");
    workflow.path = singleWorkflow;
    Object.assign(workflowRun, { status: "completed", conclusion: null });
    expect(() => verifyRetainedRelease(tag, later)).toThrow("run-untrusted");
    workflowRun.conclusion = "failure";
    expect(verifyRetainedRelease(tag, later).archive).toEqual(f.bytes);
    for (const predecessor of [admit, retain, retain.steps[1]]) {
      predecessor.conclusion = "skipped";
      expect(() => verifyRetainedRelease(tag, later)).toThrow("untrusted");
      predecessor.conclusion = "success";
    }
    jobs.total_count = jobs.jobs.push({ ...admit, id: 6 });
    expect(() => verifyRetainedRelease(tag, later)).toThrow("admission-untrusted");
    const retry = retainedFixture(singleWorkflow, "2");
    expect(() => verifyRetainedRelease(retry.tag, { ...retry.options, singleRun })).toThrow("descriptor-invalid");
    const legacy = retainedFixture();
    Object.assign(legacy.workflowRun, { status: "in_progress", conclusion: null });
    expect(() => verifyRetainedRelease(legacy.tag, { ...legacy.options, singleRun: { runId: run, source: legacy.issuerSource } })).toThrow("run-untrusted");
  });

  it("keeps a completed retention through approval cancellation and rejects unfinished or revoked bytes", () => {
    const { f, tag, release, workflowRun, jobs, options } = retainedFixture(singleWorkflow);
    const later = { ...options, singleRun: { runId: "82", source: "d".repeat(40) } };
    workflowRun.conclusion = "cancelled";
    const retain = Object.assign(jobs.jobs[0], { started_at: "2026-11-29T00:00:02Z", completed_at: "2026-11-29T00:00:30Z" });
    const admit = { ...retain, name: "admit", id: 5, steps: [], completed_at: "2026-11-29T00:00:01Z" };
    const publish = Object.assign(retain.steps[1], { completed_at: "2026-11-29T00:00:29Z" });
    const prepare = { ...retain, id: 6, name: "prepare", steps: [] };
    jobs.total_count = jobs.jobs.push(admit, prepare, { ...prepare, id: 7, name: `Publish ${tag} / ${f.descriptor.contentDigest}`, conclusion: "cancelled" });
    const verify = () => verifyRetainedRelease(tag, later);
    expect(verify()).toMatchObject({ archiveSha256: f.descriptor.archiveSha256, deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED" });
    prepare.conclusion = "cancelled";
    expect(verify().archive).toEqual(f.bytes);
    for (const interrupted of [admit, retain, publish]) {
      interrupted.conclusion = "cancelled";
      expect(verify).toThrow("untrusted");
      interrupted.conclusion = "success";
    }
    retain.completed_at = "2026-11-29T00:00:28Z";
    expect(verify).toThrow("cancelled-writer-completion-unverified");
    retain.completed_at = "2026-11-29T00:00:30Z";
    expect(() => verifyRetainedRelease(tag, { ...later, invalidations: { schemaVersion: 1, invalidations: [{ recordSha256: f.descriptor.recordSha256, reason: "revoked" }] } })).toThrow("invalidated");
    release.draft = true;
    expect(verify).toThrow("untrusted");
    release.draft = false;
    release.assets.pop();
    expect(verify).toThrow("assets-invalid");
  });

  it("authenticates retained release provenance without accessing the original Actions artifact", async () => {
    const { f, issuerSource, run, tag, release, workflowRun, workflow, jobs, tagObject, tagRef, requests, readApi, options } = retainedFixture();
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
    const step = jobs.jobs[0].steps[1];
    const pending = { ...step, status: "pending", conclusion: null };
    const pauses: number[] = [];
    const downloadIds: string[] = [];
    let time = 0;
    const fresh = { ...options, freshRetention: { runId: run, source: issuerSource }, now: () => time, pause: async (ms: number) => { pauses.push(ms); time += ms; }, log: () => {} };
    const pendingJobs = () => ({ ...jobs, jobs: [{ ...jobs.jobs[0], steps: [jobs.jobs[0].steps[0], pending] }] });
    const readPending = (path: string) => path.includes("/jobs?") ? pendingJobs() : readApi(path);
    expect(() => verifyRetainedRelease(tag, { ...options, readApi: readPending })).toThrow("step-untrusted");
    let jobReads = 0;
    await expect(verifyRetainedRelease(tag, { ...fresh, download: (id: string) => { downloadIds.push(id); return options.download(id); }, readApi: (path: string) => path.includes("/jobs?") && jobReads++ < 4 ? pendingJobs() : readApi(path) })).resolves.toMatchObject({ status: "RETAINED_RELEASE_VERIFIED" });
    expect(jobReads).toBe(6);
    expect(downloadIds).toEqual(["11", "12"]);
    expect(pauses.splice(0)).toEqual([2000, 5000, 10000, 15000]);
    await expect(verifyRetainedRelease(tag, { ...fresh, readApi: readPending })).rejects.toThrow("observations=13:elapsed_ms=239000:final_reason=required-step-pending:exhausted=attempts");
    pauses.splice(0);
    time = 0;
    let nearReads = 0;
    await expect(verifyRetainedRelease(tag, { ...fresh, readApi: (path: string) => path.includes("/jobs?") && nearReads++ < 12 ? pendingJobs() : readApi(path) })).resolves.toMatchObject({ releaseId: "1" });
    expect(time).toBe(239000);
    expect(nearReads).toBe(14);
    pauses.splice(0);
    time = 0;
    const deadline = { ...fresh, freshRetention: { ...fresh.freshRetention, deadline: 35000 } };
    await expect(verifyRetainedRelease(tag, { ...deadline, readApi: readPending })).rejects.toThrow("observations=2:elapsed_ms=2000:final_reason=required-step-pending:exhausted=deadline");
    pauses.splice(0);
    time = 0;
    await expect(verifyRetainedRelease(tag, { ...deadline, readApi: (path: string, timeout: number) => {
      if (path.includes("/jobs?")) { expect(timeout).toBe(5000); time += 5000; }
      return readApi(path);
    } })).rejects.toThrow("observations=1:elapsed_ms=5000:final_reason=observation-after-deadline:exhausted=deadline");
    const mutations: ReadonlyArray<readonly [string, unknown]> = [
      ["releases/tags/", { ...release, id: 2 }],
      ["git/ref/", { ...tagRef, object: { ...tagRef.object, sha: "e".repeat(40) } }],
      ...[0, 1].flatMap<readonly [string, unknown]>((index) => [
        ["releases/tags/", { ...release, assets: release.assets.map((asset, i) => i === index ? { ...asset, id: 55 } : asset) }],
        ["releases/tags/", { ...release, assets: release.assets.map((asset, i) => i === index ? { ...asset, digest: "sha256:" + "c".repeat(64) } : asset) }],
      ]),
      ["actions/workflows/", { ...workflow, id: 9 }],
      ["actions/runs/81/attempts/1", { ...workflowRun, head_sha: "b".repeat(40) }],
    ] as const;
    for (const [endpoint, replacement] of mutations) {
      let reads = 0;
      await expect(verifyRetainedRelease(tag, { ...fresh, readApi: (path: string) =>
        !path.includes("/jobs?") && path.startsWith(endpoint) && reads++ === 1 ? replacement : readApi(path),
      })).rejects.toThrow();
    }
    let changedJobReads = 0;
    await expect(verifyRetainedRelease(tag, { ...fresh, readApi: (path: string) => {
      if (!path.includes("/jobs?")) return readApi(path);
      if (changedJobReads++ === 0) return pendingJobs();
      return { ...jobs, jobs: [{ ...jobs.jobs[0], id: 55 }] };
    } })).rejects.toThrow("job-untrusted");
    let policyReads = 0;
    await expect(verifyRetainedRelease(tag, { ...fresh, invalidations: () => policyReads++ === 0 ? invalidations :
      { schemaVersion: 1, invalidations: [{ recordSha256: f.descriptor.recordSha256, reason: "revoked" }] },
    })).rejects.toThrow("invalidated");
    pauses.splice(0);
    for (const steps of [[pending, pending], [jobs.jobs[0].steps[0], { ...step, conclusion: "failure" }], [pending, { ...jobs.jobs[0].steps[0], conclusion: "failure" }], []]) {
      await expect(verifyRetainedRelease(tag, { ...fresh, readApi: (path: string) => path.includes("/jobs?") ? { ...jobs, jobs: [{ ...jobs.jobs[0], steps }] } : readApi(path) })).rejects.toThrow("step-untrusted");
    }
    expect(pauses).toEqual([]);
    expect(() => verifyRetainedRelease(tag, { ...fresh, freshRetention: { runId: "82", source: issuerSource } })).toThrow("retained-identity-mismatch");
    tagObject.object.sha = "e".repeat(40); expect(() => verifyRetainedRelease(tag, options)).toThrow("tag-mismatch"); tagObject.object.sha = f.descriptor.source;
    release.assets[1].digest = `sha256:${"f".repeat(64)}`;
    expect(() => verifyRetainedRelease(tag, options)).toThrow("asset-corrupt");
    release.assets.pop(); expect(() => verifyRetainedRelease(tag, options)).toThrow("assets-invalid");
  });

  it("reads uploaded draft bytes and tag before publication, then rechecks the published release", () => {
    const f = fixture(), tag = `vcs-${f.descriptor.source}`, tagId = "f".repeat(40);
    const descriptor = { ...f.descriptor, retention: { workflow: ".github/workflows/retained-release.yml", source: "c".repeat(40), runId: "81", attempt: "1" } };
    const descriptorBytes = Buffer.from(JSON.stringify(descriptor)), events: string[] = [];
    const asset = (id: number, name: string, bytes: Buffer) => ({ id, name, size: bytes.length, digest: `sha256:${hash(bytes)}`, state: "uploaded", uploader: { login: "github-actions[bot]" } });
    const release = { id: 42, tag_name: tag, draft: true, prerelease: false, author: { login: "github-actions[bot]" }, assets: [asset(11, "release.json", descriptorBytes), asset(12, "qualified-pages.zip", f.bytes)] };
    const ref = { ref: `refs/tags/${tag}`, object: { type: "tag", sha: tagId } };
    const object = { sha: tagId, tag, object: { type: "commit", sha: f.descriptor.source }, message: "" };
    let existing: typeof release | null = null, existingRef: typeof ref | null = null;
    let failPublish = false, failReadback = false, assetMismatch = false;
    const ops = {
      lookupRelease: () => existing, lookupTag: () => existingRef,
      verifyCompleted: () => ({ status: "RETAINED_RELEASE_VERIFIED", releaseId: "42", archiveSha256: hash(f.bytes), descriptor: { recordSha256: descriptor.recordSha256 } }),
      createTag: (_tag: string, _source: string, binding: string) => { events.push("tag"); object.message = binding; return object; },
      createRef: () => { events.push("ref"); }, createDraft: () => { events.push("draft"); return release; },
      uploadAssets: () => { events.push("upload"); },
      readRelease: () => { events.push(release.draft ? "read-draft" : "read-published"); if (!release.draft && failReadback) throw Error("unavailable"); return release; },
      readApi: (path: string) => path.startsWith("git/ref/") ? ref : object,
      download: (id: string) => { events.push(`download-${id}`); return id === "11" ? descriptorBytes : assetMismatch ? Buffer.from("wrong") : f.bytes; },
      publishDraft: () => { events.push("publish"); if (failPublish) throw Error("publish unavailable"); release.draft = false; },
    };
    const input = { descriptor, descriptorBytes, bytes: f.bytes, descriptorHash: hash(descriptorBytes), archiveHash: hash(f.bytes), invalidations };
    expect(createRetention(input, ops).status).toBe("RETENTION_PUBLISHED_PENDING_WORKFLOW");
    expect(events.indexOf("download-12")).toBeLessThan(events.indexOf("publish"));
    expect(events.indexOf("read-published")).toBeGreaterThan(events.indexOf("publish"));
    expect(events.filter((event) => event === "download-12")).toHaveLength(2);
    const reset = () => { events.length = 0; release.draft = true; failPublish = false; failReadback = false; assetMismatch = false; };
    // Trigger registry drift at each real checkpoint, including after the
    // publication call. Only the transport below stands in for GitHub.
    const authority = { profileId: "v7", source: descriptor.source, executionSha: descriptor.source };
    const registry = JSON.stringify({ activeSource: descriptor.source, profiles: [{ ...authority, status: "active" }] });
    const writes = ["tag", "ref", "draft", "upload", "publish"];
    for (let i = 0; i <= writes.length; i++) {
      reset();
      let reads = 0;
      expect(() => createRetention(input, { ...ops, recheck: () =>
        verifyLiveAuthority({ a2Qualification: { authority } }, registry, () =>
          ({ name: "A2_AUTHORITY_REGISTRY", value: reads++ === i ? "{}" : registry })) }))
        .toThrow(/RETENTION_OUTCOME_UNVERIFIED.*authority-registry-changed/);
      expect(events.filter(event => writes.includes(event))).toEqual(writes.slice(0, i));
      if (i === writes.length) expect(events).toContain("read-published");
    }
    reset(); assetMismatch = true; expect(() => createRetention(input, ops)).toThrow("asset-corrupt"); expect(events).not.toContain("publish");
    reset(); assetMismatch = true; const replacement = Buffer.from("wrong"); const originalAsset = release.assets[1]; release.assets[1] = asset(12, "qualified-pages.zip", replacement); expect(() => createRetention(input, ops)).toThrow("asset-corrupt"); expect(events).not.toContain("publish"); release.assets[1] = originalAsset;
    reset(); const changedAfter = { ...ops, publishDraft: () => { events.push("publish"); release.draft = false; release.assets[1].id = 13; } }; expect(() => createRetention(input, changedAfter)).toThrow("RETENTION_OUTCOME_UNVERIFIED"); release.assets[1].id = 12;
    reset(); release.assets.pop(); expect(() => createRetention(input, ops)).toThrow("assets-invalid"); expect(events).not.toContain("publish"); release.assets.push(asset(12, "qualified-pages.zip", f.bytes));
    reset(); release.assets[1].id = 11; expect(() => createRetention(input, ops)).toThrow("assets-invalid"); expect(events).not.toContain("publish"); release.assets[1].id = 12;
    reset(); release.assets.push(asset(13, "unexpected", Buffer.from("extra"))); expect(() => createRetention(input, ops)).toThrow("assets-invalid"); expect(events).not.toContain("publish"); release.assets.pop();
    reset(); const wrongSourceOps = { ...ops, readApi: (path: string) => path.startsWith("git/ref/") ? ref : { ...object, object: { ...object.object, sha: "e".repeat(40) } } }; expect(() => createRetention(input, wrongSourceOps)).toThrow("tag-mismatch"); expect(events).not.toContain("publish");
    reset(); const wrongOps = { ...ops, readApi: (path: string) => path.startsWith("git/ref/") ? ref : { ...object, message: "{}" } }; expect(() => createRetention(input, wrongOps)).toThrow("tag-binding-invalid"); expect(events).not.toContain("publish");
    reset(); const wrongDescriptorOps = { ...ops, download: (assetId: string) => assetId === "11" ? Buffer.from("wrong") : f.bytes }; expect(() => createRetention(input, wrongDescriptorOps)).toThrow("asset-corrupt"); expect(events).not.toContain("publish");
    reset(); release.assets[1].size++; expect(() => createRetention(input, ops)).toThrow("asset-corrupt"); expect(events).not.toContain("publish"); release.assets[1].size--;
    reset(); release.assets[1].digest = `sha256:${"a".repeat(64)}`; expect(() => createRetention(input, ops)).toThrow("asset-corrupt"); expect(events).not.toContain("publish"); release.assets[1].digest = `sha256:${hash(f.bytes)}`;
    reset(); expect(() => createRetention({ ...input, invalidations: { schemaVersion: 1, invalidations: [{ recordSha256: descriptor.recordSha256, reason: "revoked" }] } }, ops)).toThrow("invalidated"); expect(events).not.toContain("publish");
    reset(); failPublish = true; expect(() => createRetention(input, ops)).toThrow("RETENTION_OUTCOME_UNVERIFIED");
    reset(); failReadback = true; expect(() => createRetention(input, ops)).toThrow("RETENTION_OUTCOME_UNVERIFIED");
    reset(); existingRef = ref; expect(() => createRetention(input, ops)).toThrow(/RETENTION_INCOMPLETE.*tag exists/); expect(events).toEqual([]); existingRef = null;
    existing = release; expect(() => createRetention(input, ops)).toThrow("unpublished draft"); release.assets.pop(); expect(() => createRetention(input, ops)).toThrow("missing or unexpected"); release.assets.push(asset(12, "qualified-pages.zip", f.bytes));
    release.draft = false;
    expect(() => createRetention(input, { ...ops, verifyCompleted: () => { throw Error("failed workflow"); } })).toThrow(/RETENTION_OUTCOME_UNVERIFIED.*failed workflow/);
    expect(() => createRetention(input, { ...ops, lookupRelease: () => { throw Error("API unavailable"); } })).toThrow("metadata unavailable");
    expect(createRetention(input, ops).status).toBe("RETENTION_ALREADY_COMPLETE"); expect(events).toEqual([]);
    expect(() => createRetention({ ...input, archiveHash: "e".repeat(64) }, ops)).toThrow("RETENTION_CONFLICT");
  });

  it("accepts only a prior completed deployment of the exact release and payload", () => {
    const tag = `vcs-${"a".repeat(40)}`, payload = "b".repeat(64), source = "c".repeat(40);
    const path = ".github/workflows/retained-release.yml";
    const run = { id: 81, run_attempt: 1, workflow_id: 3, path, event: "workflow_dispatch", head_branch: "main", head_sha: source, status: "completed", conclusion: "success", repository: { full_name: "chau-hm/view-camera-simulator" }, head_repository: { full_name: "chau-hm/view-camera-simulator" } };
    const workflow = { id: 3, path };
    const job = { id: 4, name: `Publish ${tag} / ${payload}`, run_id: 81, run_attempt: 1, head_sha: source, status: "completed", conclusion: "success", steps: ["Deploy approved Pages package", "Verify public index bytes"].map((name) => ({ name, status: "completed", conclusion: "success" })) };
    const jobs = { total_count: 1, jobs: [job] };
    const readApi = (endpoint: string) => endpoint.includes("/jobs?") ? jobs : endpoint.startsWith("actions/workflows/") ? workflow : run;
    const options = { readApi, attempt: "1", canonical: (commit: string) => commit === source };
    expect(verifyPriorDeployment("81", tag, payload, options).status).toBe("PRIOR_DEPLOYMENT_VERIFIED");
    const nativePath = ".github/workflows/deploy-production.yml";
    const nativeRead = (endpoint: string) => endpoint.includes("/jobs?") ? jobs
      : endpoint.startsWith("actions/workflows/") ? { ...workflow, path: nativePath } : { ...run, path: nativePath };
    expect(verifyPriorDeployment("81", tag, payload, { ...options, readApi: nativeRead }).status).toBe("PRIOR_DEPLOYMENT_VERIFIED");
    expect(() => verifyPriorDeployment("81", tag, payload, { ...options,
      readApi: (endpoint: string) => endpoint.startsWith("actions/workflows/") ? workflow : nativeRead(endpoint),
    })).toThrow("workflow-untrusted");
    const singleRun = { runId: "82", source };
    const singleRead = (endpoint: string) => endpoint.includes("/jobs?") ? jobs
      : endpoint.startsWith("actions/workflows/") ? { ...workflow, path: singleWorkflow } : { ...run, path: singleWorkflow };
    const single = { ...options, readApi: singleRead, singleRun };
    expect(() => verifyPriorDeployment("81", tag, payload, single)).toThrow("not-verified");
    const record = { name: "Record verified deployment", status: "completed", conclusion: "success" };
    job.steps.push(record);
    expect(() => verifyPriorDeployment("81", tag, payload, { ...options, readApi: singleRead })).toThrow("run-untrusted");
    expect(() => verifyPriorDeployment("81", tag, payload, single)).toThrow("prior-deployment-id-required");
    record.conclusion = "failure";
    expect(() => verifyPriorDeployment("81", tag, payload, single)).toThrow("not-verified");
    job.steps.pop();
    const latestFailed = { ...run, run_attempt: 2, conclusion: "failure" };
    const attemptRead = (endpoint: string) => endpoint.includes("/jobs?") ? jobs : endpoint.startsWith("actions/workflows/") ? workflow : endpoint.includes("/attempts/1") ? run : latestFailed;
    expect(verifyPriorDeployment("81", tag, payload, { ...options, readApi: attemptRead }).attempt).toBe(1);
    expect(() => verifyPriorDeployment("81", tag, payload, { ...options, attempt: "2", readApi: attemptRead })).toThrow("run-untrusted");
    expect(() => verifyPriorDeployment("81", tag, payload, { ...options, attempt: undefined })).toThrow("attempt-required");
    expect(() => verifyPriorDeployment("81", tag, "d".repeat(64), options)).toThrow("not-successful");
    job.steps[0].conclusion = "failure"; expect(() => verifyPriorDeployment("81", tag, payload, options)).toThrow("not-verified");
    job.steps[0].conclusion = "skipped"; expect(() => verifyPriorDeployment("81", tag, payload, options)).toThrow("not-verified");
    run.status = "in_progress"; expect(() => verifyPriorDeployment("81", tag, payload, options)).toThrow("run-untrusted");
  });
  it("keeps default rehearsal and publication disabled with write permissions isolated", () => {
    const workflow = readFileSync(".github/workflows/retained-release.yml", "utf8");
    expect(workflow).toMatch(/workflow_dispatch:/); expect(workflow).not.toMatch(/\n\s*push:/);
    expect(workflow).toMatch(/default: rehearse/); expect(workflow).toMatch(/if: \${{ inputs\.operation == 'deploy' && vars\.ARTIFACT_DEPLOYMENT_ENABLED == 'true' }}/);
    const prepare = workflow.slice(workflow.indexOf("  prepare:"), workflow.indexOf("  retain:"));
    const retain = workflow.slice(workflow.indexOf("  retain:"), workflow.indexOf("  deploy:"));
    expect(prepare).not.toMatch(/contents:\s*write|pages:\s*write|id-token:\s*write|deploy-pages/);
    expect(retain).toMatch(/contents:\s*write/); expect(retain).not.toMatch(/pages:\s*write|id-token:\s*write|deploy-pages/);
    expect(workflow.indexOf("Recheck selected release before packaging")).toBeLessThan(workflow.indexOf("Upload actual Pages package"));
    expect(workflow.indexOf("Retrieve and verify actual Pages package")).toBeLessThan(workflow.indexOf("  deploy:"));
    expect(workflow.indexOf("Recheck approved release and current invalidation")).toBeLessThan(workflow.indexOf("Deploy approved Pages package"));
    expect(workflow).not.toMatch(/npm run build|evidence:qualify|promote:production/);
    expect(workflow.indexOf("Verify public index bytes")).toBeLessThan(workflow.indexOf("Summarize verified deployment"));
    expect(workflow).toMatch(/options: \[rehearse, retain, deploy\]/);
  });

  it("requires a reviewed main-only environment before publication", () => {
    const environment = { id: 17, name: "github-pages", can_admins_bypass: false, protection_rules: [{ type: "required_reviewers", reviewers: [{ type: "User" }] }], deployment_branch_policy: { custom_branch_policies: true } };
    const branches = { total_count: 1, branch_policies: [{ name: "main", type: "branch" }] };
    const approvals = [{ state: "approved", user: { id: 9 }, environments: [{ id: 17, name: "github-pages" }] }];
    const readApi = (path: string) => path.includes("deployment-branch-policies") ? branches : path.endsWith("/approvals") ? approvals : environment;
    const verification = { runId: "81", attempt: "1", readApi };
    expect(verifyPublicationEnvironment(verification).status).toBe("PUBLICATION_ENVIRONMENT_PROTECTED");
    environment.can_admins_bypass = true; expect(() => verifyPublicationEnvironment(verification)).toThrow("approval-not-configured"); environment.can_admins_bypass = false;
    environment.protection_rules[0].reviewers = []; expect(() => verifyPublicationEnvironment(verification)).toThrow("approval-not-configured"); environment.protection_rules[0].reviewers = [{ type: "User" }];
    branches.branch_policies[0].name = "production"; expect(() => verifyPublicationEnvironment(verification)).toThrow("branch-policy-not-isolated"); branches.branch_policies[0].name = "main";
    approvals[0].state = "rejected"; expect(() => verifyPublicationEnvironment(verification)).toThrow("approval-not-demonstrated"); approvals[0].state = "approved";
    approvals[0].environments[0].id = 18; expect(() => verifyPublicationEnvironment(verification)).toThrow("approval-not-demonstrated");
    expect(() => verifyPublicationEnvironment({ ...verification, attempt: "2" })).toThrow("fresh-dispatch");
  });

  it("requires a resolved previous Pages outcome before another publication", () => {
    const deployments = [{ id: 9, environment: "github-pages", sha: "a".repeat(40), ref: "main", created_at: "2026-11-30T00:00:00Z" }, { id: 8, environment: "github-pages", sha: "a".repeat(40), ref: "main", created_at: "2026-11-29T00:00:00Z" }];
    const own = [{ state: "in_progress", created_at: "2026-11-30T00:00:01Z", log_url: "https://github.com/chau-hm/view-camera-simulator/actions/runs/81/job/1" }];
    const prior = [{ state: "success", created_at: "2026-11-29T00:00:01Z", log_url: "https://github.com/chau-hm/view-camera-simulator/actions/runs/80/job/1" }];
    const readApi = (path: string) => path.startsWith("deployments?") ? deployments : path.includes("/9/") ? own : prior;
    expect(verifyPreviousPagesOutcome("81", { currentJob: "1", readApi })).toEqual({ status: "PREVIOUS_DEPLOYMENT_CONFIRMED", deploymentId: "8" });
    own[0].log_url = "https://github.com/chau-hm/view-camera-simulator/actions/runs/81/job/2";
    expect(() => verifyPreviousPagesOutcome("81", { currentJob: "1", readApi })).toThrow("unresolved");
    own[0].log_url = "https://github.com/chau-hm/view-camera-simulator/actions/runs/81/job/1";
    own[0].log_url = "https://github.com/chau-hm/view-camera-simulator/actions/runs/81/job/2"; own[0].state = "success";
    expect(verifyPreviousPagesOutcome("81", { currentJob: "1", readApi }).deploymentId).toBe("9");
    own[0].state = "in_progress"; own[0].log_url = "https://github.com/chau-hm/view-camera-simulator/actions/runs/81/job/1";
    expect(() => verifyPreviousPagesOutcome("81", { readApi })).toThrow("run-invalid");
    prior[0].state = "failure"; expect(() => verifyPreviousPagesOutcome("81", { currentJob: "1", readApi })).toThrow("unverified");
    const failedJob = { id: 1, run_id: 80, run_attempt: 1, status: "completed", conclusion: "failure", steps: [{ name: "Deploy approved Pages package", status: "completed", conclusion: "skipped" }] };
    const failedRun = { id: 80, run_attempt: 1, path: ".github/workflows/retained-release.yml", event: "workflow_dispatch", head_branch: "main", repository: { full_name: "chau-hm/view-camera-simulator" }, head_repository: { full_name: "chau-hm/view-camera-simulator" } };
    const earlier = [{ id: 7, environment: "github-pages", sha: "a".repeat(40), ref: "main", created_at: "2026-11-28T00:00:00Z" }];
    const success = [{ state: "success", created_at: "2026-11-28T00:00:01Z", log_url: "https://github.com/chau-hm/view-camera-simulator/actions/runs/79/job/3" }];
    const withFailedPreparation = (path: string) => path.startsWith("deployments?") ? [...deployments, ...earlier] : path.includes("/9/") ? own : path.includes("/8/") ? prior : path.includes("/7/") ? success : path.startsWith("actions/jobs/") ? failedJob : failedRun;
    expect(verifyPreviousPagesOutcome("81", { currentJob: "1", readApi: withFailedPreparation }).deploymentId).toBe("7");
    const source = "a".repeat(40), singleRun = { runId: "81", source };
    const priorRun = { ...failedRun, path: singleWorkflow, status: "completed", conclusion: "failure", head_sha: source, workflow_id: 3 };
    const failedSingle = (path: string) => {
      if (path.startsWith("deployments?")) return [{ ...deployments[0], sha: source }, { ...deployments[1], sha: source }, { ...earlier[0], sha: source }];
      if (path === "actions/jobs/3") return { id: 3, run_id: 79, run_attempt: 1, head_sha: source, status: "completed", conclusion: "success" };
      if (path === "actions/runs/79/attempts/1") return { ...failedRun, id: 79, status: "completed", conclusion: "success", head_sha: source, workflow_id: 3 };
      if (path.startsWith("actions/jobs/")) return { ...failedJob, name: `Publish vcs-${source} / ${"b".repeat(64)}`, head_sha: source };
      if (path.startsWith("actions/runs/")) return priorRun;
      if (path.startsWith("actions/workflows/")) return { id: 3, path: singleWorkflow };
      return withFailedPreparation(path);
    };
    const single = { currentJob: "1", readApi: failedSingle, canonical: (sha: string) => sha === source };
    expect(() => verifyPreviousPagesOutcome("81", single)).toThrow("unverified");
    expect(verifyPreviousPagesOutcome("81", { ...single, singleRun })).toMatchObject({ currentDeploymentId: "9", deploymentId: "7" });
    expect(() => verifyPreviousPagesOutcome("81", { ...single, singleRun, currentJob: "2" })).toThrow("current-unverified");
    expect(() => verifyPreviousPagesOutcome("81", { ...single, singleRun: { ...singleRun, source: "c".repeat(40) } })).toThrow("current-unverified");
    failedJob.steps[0].conclusion = "failure";
    expect(() => verifyPreviousPagesOutcome("81", { ...single, singleRun })).toThrow("unresolved");
    expect(() => verifyPreviousPagesOutcome("81", { currentJob: "1", readApi: withFailedPreparation })).toThrow("unresolved");
    prior[0].state = "in_progress"; expect(() => verifyPreviousPagesOutcome("81", { currentJob: "1", readApi })).toThrow("unresolved");
    prior.length = 0; expect(() => verifyPreviousPagesOutcome("81", { currentJob: "1", readApi })).toThrow("unavailable");
  });

  it("builds recovery public proof from the retained archive and rechecks its identity", async () => {
    const f = fixture(), tag = `vcs-${f.descriptor.source}`;
    const response = async (url: URL) => new Response(readFileSync(join(f.root, "candidate/payload", url.pathname.endsWith(".js") ? "assets/main-abcdef.js" : "index.html"), "utf8"));
    const retained = { releaseId: "44", tagObjectId: "f".repeat(40), archiveAssetId: "45", descriptorSha256: "a".repeat(64), archiveSha256: f.descriptor.archiveSha256, descriptor: f.descriptor, archive: f.bytes };
    const recovery = { currentTag: tag, currentReleaseId: "44", currentTagObject: retained.tagObjectId, currentArchive: retained.archiveSha256, currentRecord: f.descriptor.recordSha256, currentDigest: f.descriptor.contentDigest };
    let calls = 0;
    const verifyRetained = () => { calls++; return retained; };
    const checkPublic = (actual: { contentDigest: string }) => { expect(actual.contentDigest).toBe(f.descriptor.contentDigest); return verifyPublishedPages(actual, { request: response }); };
    const options = { verifyRetained, checkPublic, tempRoot: tmpdir(), invalidations };
    expect(await verifyRecoveryPublicState(recovery, options)).toMatchObject({ status: "PUBLICATION_VERIFIED", tag, contentDigest: f.descriptor.contentDigest });
    expect(calls).toBe(2);
    const observedIndex = '<script src="/view-camera-simulator/assets/a-abcdef.js"></script><link href="/view-camera-simulator/assets/b-abcdef.css">';
    const observation = { files: [{ path: "index.html", size: Buffer.byteLength(observedIndex), sha256: hash(Buffer.from(observedIndex)) }, { path: "assets/a-abcdef.js", size: 1, sha256: hash(Buffer.from("a")) }, { path: "assets/b-abcdef.css", size: 1, sha256: hash(Buffer.from("b")) }] };
    const observe = async (url: URL) => new Response(url.pathname.endsWith(".js") ? "a" : url.pathname.endsWith(".css") ? "b" : observedIndex);
    const checkObserved = (m: unknown, args: { requireReferencedAssets: boolean }) => verifyPublishedPages(m, { ...args, request: observe, attempts: 1 });
    expect(await verifyRecoveryPublicState({ observation }, { checkPublic: checkObserved })).toEqual({ status: "PUBLICATION_VERIFIED", kind: "OBSERVED_NOT_IDENTIFIED", observationSha256: hash(Buffer.from(JSON.stringify(observation))) });
    await expect(verifyRecoveryPublicState({ observation }, { checkPublic: (m: unknown, args: { requireReferencedAssets: boolean }) => verifyPublishedPages(m, { ...args, request: async () => new Response("different"), attempts: 1 }) })).rejects.toThrow("public-content-mismatch");

    await expect(verifyRecoveryPublicState({ ...recovery, currentArchive: "9".repeat(64) }, options)).rejects.toThrow("current-release-mismatch");
    await expect(verifyRecoveryPublicState(recovery, { ...options, checkPublic: async () => ({ status: "UNKNOWN" }) })).rejects.toThrow("public-state-unverified");
    calls = 0;
    await expect(verifyRecoveryPublicState(recovery, { ...options, verifyRetained: () => { calls++; return calls === 1 ? retained : { ...retained, archiveAssetId: "46" }; } })).rejects.toThrow("current-release-changed");
    await expect(verifyRecoveryPublicState(recovery, { ...options, invalidations: { schemaVersion: 1, invalidations: [{ recordSha256: recovery.currentRecord, reason: "revoked" }] }, verifyRetained: (_tag: string, args: { invalidations: { invalidations: { recordSha256: string }[] } }) => { if (args.invalidations.invalidations.some((entry) => entry.recordSha256 === recovery.currentRecord)) throw Error("invalidated"); return retained; } })).rejects.toThrow("invalidated");
  });

  it("permits only an incident-bound recovery after terminal Pages and public-state evidence", async () => {
    const repo = "chau-hm/view-camera-simulator", path = ".github/workflows/retained-release.yml", head = "c".repeat(40), pagesId = "d".repeat(40);
    const f = fixture(), selectedTag = `vcs-${"4".repeat(40)}`, selectedDigest = "b".repeat(64), currentTag = `vcs-${f.descriptor.source}`;
    const recovery = { schemaVersion: 1, deploymentId: "8", statusId: "12", environmentState: "failure", runId: "80", attempt: "2", jobId: "55", pagesId, pagesStatus: "deployment_failed", selectedTag, selectedDigest, currentTag, currentReleaseId: "44", currentTagObject: "f".repeat(40), currentArchive: f.descriptor.archiveSha256, currentRecord: f.descriptor.recordSha256, currentDigest: f.descriptor.contentDigest, reason: "Reviewed terminal failure" };
    const retained = { releaseId: "44", tagObjectId: recovery.currentTagObject, archiveAssetId: "45", descriptorSha256: "5".repeat(64), archiveSha256: recovery.currentArchive, descriptor: f.descriptor, archive: f.bytes };
    const publicProof = await verifyRecoveryPublicState(recovery, { verifyRetained: () => retained, tempRoot: tmpdir(), invalidations, checkPublic: (manifest: unknown, options: { requireNoRedirect: boolean }) => verifyPublishedPages(manifest, { ...options, request: async (url: URL) => new Response(readFileSync(join(f.root, "candidate/payload", url.pathname.endsWith(".js") ? "assets/main-abcdef.js" : "index.html"), "utf8")), attempts: 1 }) });
    const deployments = [{ id: 9, environment: "github-pages", sha: "a".repeat(40), ref: "main", created_at: "2026-12-01T00:00:02Z" }, { id: 8, environment: "github-pages", sha: head, ref: "main", created_at: "2026-12-01T00:00:01Z" }];
    const own = [{ id: 13, state: "in_progress", created_at: "2026-12-01T00:00:03Z", log_url: `https://github.com/${repo}/actions/runs/81/job/66` }];
    const previous = [{ id: 12, state: "failure", created_at: "2026-12-01T00:00:02Z", log_url: `https://github.com/${repo}/actions/runs/80/job/55` }];
    const deploy = { name: "Deploy approved Pages package", number: 7, status: "completed", conclusion: "failure" };
    const publicCheck = { name: "Verify public index bytes", number: 8, status: "completed", conclusion: "skipped" };
    const job = { id: 55, name: `Publish ${selectedTag} / ${selectedDigest}`, run_id: 80, run_attempt: 2, head_sha: head, status: "completed", conclusion: "failure", steps: [deploy, publicCheck] };
    const run = { id: 80, run_attempt: 2, workflow_id: 3, head_sha: head, status: "completed", conclusion: "failure", path, event: "workflow_dispatch", head_branch: "main", repository: { full_name: repo }, head_repository: { full_name: repo } };
    const page = { status: "deployment_failed" }, requests: string[] = [];
    const readApi = (endpoint: string) => { requests.push(endpoint); if (endpoint.startsWith("deployments?")) return deployments; if (endpoint.includes("/9/")) return own; if (endpoint.includes("/8/") || endpoint.includes("/7/")) return previous; if (endpoint.startsWith("actions/jobs/")) return job; if (endpoint.startsWith("actions/runs/")) return run; if (endpoint.startsWith("actions/workflows/")) return { id: 3, path }; if (endpoint.startsWith("pages/deployments/")) return page; throw Error(endpoint); };
    const options = { currentJob: "66", recovery, selectedTag, selectedDigest, publicProof, readApi, canonical: (source: string) => source === head, readLog: () => `Created deployment for ${head}, ID: ${pagesId}` };
    expect(() => verifyPreviousPagesOutcome("81", { currentJob: "66", readApi })).toThrow("unresolved");
    expect(verifyPreviousPagesOutcome("81", options)).toMatchObject({ status: "PREVIOUS_DEPLOYMENT_RECONCILED", deploymentId: "8", priorOutcome: "deployment_failed" });
    const index = '<script src="/view-camera-simulator/assets/a-abcdef.js"></script><link href="/view-camera-simulator/assets/b-abcdef.css">';
    const observation = { files: [{ path: "index.html", size: Buffer.byteLength(index), sha256: hash(Buffer.from(index)) }, { path: "assets/a-abcdef.js", size: 1, sha256: hash(Buffer.from("a")) }, { path: "assets/b-abcdef.css", size: 1, sha256: hash(Buffer.from("b")) }] };
    const common = Object.fromEntries(Object.entries(recovery).filter(([key]) => !["currentTag", "currentReleaseId", "currentTagObject", "currentArchive", "currentRecord", "currentDigest"].includes(key)));
    const observedRecovery = { ...common, observation };
    const observedProof = { status: "PUBLICATION_VERIFIED", kind: "OBSERVED_NOT_IDENTIFIED", observationSha256: hash(Buffer.from(JSON.stringify(observation))) };
    expect(verifyPreviousPagesOutcome("81", { ...options, recovery: observedRecovery, publicProof: observedProof })).toMatchObject({ publicState: "OBSERVED_NOT_IDENTIFIED" });
    expect(() => verifyPreviousPagesOutcome("81", { ...options, recovery: { ...observedRecovery, observation: { files: observation.files.slice(0, 2) } }, publicProof: observedProof })).toThrow("observation-invalid");
    expect(() => verifyPreviousPagesOutcome("81", { ...options, recovery: observedRecovery, publicProof: { ...observedProof, observationSha256: "0".repeat(64) } })).toThrow("public-state-unverified");

    expect(requests.every((endpoint) => !/^(POST|PATCH|DELETE)/.test(endpoint))).toBe(true);
    expect(() => verifyPreviousPagesOutcome("81", { ...options, recovery: { ...recovery, force: true } })).toThrow("authorization-invalid");
    previous[0].log_url = `https://github.com/${repo}/actions/runs/81/job/55`; job.run_id = 81; run.id = 81;
    expect(verifyPreviousPagesOutcome("81", { ...options, recovery: { ...recovery, runId: "81" } }).status).toBe("PREVIOUS_DEPLOYMENT_RECONCILED");
    previous[0].log_url = `https://github.com/${repo}/actions/runs/80/job/55`; job.run_id = 80; run.id = 80;
    for (const [key, value] of Object.entries({ deploymentId: "7", statusId: "99", runId: "79", attempt: "1", jobId: "56", selectedTag: currentTag, pagesId: "other", currentReleaseId: "99" })) {
      expect(() => verifyPreviousPagesOutcome("81", { ...options, recovery: { ...recovery, [key]: value } })).toThrow();
    }
    expect(() => verifyPreviousPagesOutcome("81", { ...options, publicProof: { ...publicProof, status: "UNKNOWN" } })).toThrow("public-state-unverified");
    expect(() => verifyPreviousPagesOutcome("81", { ...options, readLog: () => "missing" })).toThrow("pages-association-unverified");
    page.status = "deployment_queued"; expect(() => verifyPreviousPagesOutcome("81", options)).toThrow("pages-outcome-unverified"); page.status = "deployment_failed";
    previous[0].state = "in_progress"; expect(() => verifyPreviousPagesOutcome("81", options)).toThrow("incident-changed"); previous[0].state = "failure";
    deployments.splice(1, 0, { id: 7, environment: "github-pages", sha: "a".repeat(40), ref: "main", created_at: "2026-12-01T00:00:01.500Z" });
    expect(() => verifyPreviousPagesOutcome("81", options)).toThrow("recovery-incident-changed"); deployments.splice(1, 1);
    // An interrupted recovery (C) did not publish, so a fresh request (D)
    // must still reconcile the original failed publication (B).
    deployments.push({ id: 6, environment: "github-pages", sha: head, ref: "main", created_at: "2026-12-01T00:00:00Z" }); // A: prior successful publication.
    const preparation = { id: 10, environment: "github-pages", sha: "a".repeat(40), ref: "main", created_at: "2026-12-01T00:00:01.700Z" };
    const prepStatus = [{ id: 20, state: "failure", created_at: "2026-12-01T00:00:02Z", log_url: `https://github.com/${repo}/actions/runs/82/job/67` }];
    const prepJob = { id: 67, run_id: 82, run_attempt: 1, status: "completed", conclusion: "failure", steps: [{ name: "Deploy approved Pages package", status: "completed", conclusion: "skipped" }] };
    const prepRun = { ...run, id: 82, run_attempt: 1 };
    const retryApi = (endpoint: string) => endpoint.includes("/10/statuses") ? prepStatus : endpoint === "actions/jobs/67" ? prepJob : endpoint === "actions/runs/82/attempts/1" ? prepRun : readApi(endpoint);
    deployments.splice(1, 0, preparation);
    expect(verifyPreviousPagesOutcome("81", { ...options, readApi: retryApi })).toMatchObject({ status: "PREVIOUS_DEPLOYMENT_RECONCILED", deploymentId: "8" });
    const second = { id: 11, environment: "github-pages", sha: "a".repeat(40), ref: "main", created_at: "2026-12-01T00:00:01.500Z" };
    const retryTwice = (endpoint: string) => endpoint.includes("/11/statuses") ? [{ ...prepStatus[0], log_url: `https://github.com/${repo}/actions/runs/83/job/68` }] : endpoint === "actions/jobs/68" ? { ...prepJob, id: 68, run_id: 83 } : endpoint === "actions/runs/83/attempts/1" ? { ...prepRun, id: 83 } : retryApi(endpoint);
    deployments.splice(2, 0, second);
    expect(verifyPreviousPagesOutcome("81", { ...options, readApi: retryTwice }).deploymentId).toBe("8");
    deployments.splice(2, 1);
    prepJob.steps[0].conclusion = "failure";
    expect(() => verifyPreviousPagesOutcome("81", { ...options, readApi: retryApi })).toThrow("recovery-incident-changed");
    prepJob.steps[0].conclusion = "unknown";
    expect(() => verifyPreviousPagesOutcome("81", { ...options, readApi: retryApi })).toThrow();
    prepJob.steps.length = 0;
    expect(() => verifyPreviousPagesOutcome("81", { ...options, readApi: retryApi })).toThrow();
    prepJob.steps.push({ name: "Deploy approved Pages package", status: "completed", conclusion: "skipped" });
    prepJob.run_attempt = 2;
    expect(() => verifyPreviousPagesOutcome("81", { ...options, readApi: retryApi })).toThrow();
    prepJob.run_attempt = 1;
    expect(() => verifyPreviousPagesOutcome("81", { ...options, readApi: (endpoint: string) => { if (endpoint === "actions/jobs/67") throw Error("job unavailable"); return retryApi(endpoint); } })).toThrow("job unavailable");
    deployments.splice(1, 1); deployments.pop();
    deploy.conclusion = "success"; publicCheck.conclusion = "failure"; page.status = "succeed";
    expect(verifyPreviousPagesOutcome("81", { ...options, recovery: { ...recovery, pagesStatus: "succeed" } }).status).toBe("PREVIOUS_DEPLOYMENT_RECONCILED");
    publicCheck.conclusion = "skipped"; expect(() => verifyPreviousPagesOutcome("81", { ...options, recovery: { ...recovery, pagesStatus: "succeed" } })).toThrow("public-failure-unverified");
  });

  it("checks the exact Pages artifact and rejects a changed package identity", async () => {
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
    const before = { run: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT, sha: process.env.GITHUB_SHA, digest: process.env.EXPECTED_PACKAGE_DIGEST, workflow: process.env.GITHUB_WORKFLOW_REF };
    try {
      process.env.GITHUB_RUN_ID = "81"; process.env.GITHUB_RUN_ATTEMPT = "1"; process.env.GITHUB_SHA = source;
      process.env.GITHUB_WORKFLOW_REF = "chau-hm/view-camera-simulator/.github/workflows/deploy-production.yml@refs/heads/main";
      const staging = { id: 30, name: "retained-stage-81-1", expired: false };
      delete process.env.EXPECTED_PACKAGE_DIGEST;
      const pauses: number[] = [];
      const observed = { pause: async (ms: number) => { pauses.push(ms); }, log: () => {} };
      const artifacts = [metadata, staging];
      const readApi = (endpoint: string) => endpoint.includes("/runs/") ? { total_count: artifacts.length, artifacts } : metadata;
      let job = "prepare";
      const verify = (read = readApi, download = () => bytes) => verifyPackage(stage, hash(descriptorBytes), hash(f.bytes), "31", { readApi: read, download, job, ...observed });
      const notFound = Object.assign(Error("gh failed"), { status: 1, stderr: Buffer.from("gh: Not Found (HTTP 404)\n") });
      artifacts.push({ ...staging, id: 32, name: "unexpected" });
      await expect(verify()).rejects.toThrow("native-publication-artifact-inventory-invalid");
      artifacts.pop();
      for (const entries of [[{ ...staging, name: "retained-stage-81-2" }], [{ ...staging, expired: true }], [{ ...metadata, id: 32 }], [staging, { ...staging, id: 32 }], [metadata, { ...staging, id: metadata.id }]]) {
        await expect(verify((endpoint: string) => endpoint.includes("/runs/") ? { total_count: entries.length, artifacts: entries } : metadata)).rejects.toThrow("native-publication-artifact-inventory-invalid");
      }
      await expect(verify(() => { throw Object.assign(Error("denied"), { status: 1, stderr: "gh: Forbidden (HTTP 403)" }); })).rejects.toThrow("denied");
      await expect(verify(readApi, () => Buffer.alloc(bytes.length))).rejects.toThrow("Artifact transport size or digest mismatch");
      expect(pauses).toEqual([]);
      await expect(verify(() => { throw notFound; })).rejects.toThrow("release-evidence-unavailable:pages-artifact/31/run/81/attempt/1/metadata");
      expect(pauses.splice(0)).toEqual([2000, 5000, 10000]);
      await expect(verify((endpoint: string) => endpoint.includes("/runs/") ? { total_count: 1, artifacts: [staging] } : metadata)).rejects.toThrow("/inventory");
      expect(pauses.splice(0)).toEqual([2000, 5000, 10000]);
      job = "deploy";
      await expect(verify(() => { throw Error("unexpected read"); })).rejects.toThrow("approved-pages-package-digest-required");
      process.env.EXPECTED_PACKAGE_DIGEST = "sha256:" + "0".repeat(64);
      await expect(verify()).rejects.toThrow("pages-package-identity-changed");
      process.env.EXPECTED_PACKAGE_DIGEST = metadata.digest;
      await expect(verify(() => { throw notFound; })).rejects.toBe(notFound);
      expect(pauses).toEqual([]);
      const http = (status: number) => Object.assign(Error("gh failed"), { status: 1, stderr: `gh: Request failed (HTTP ${status})` });
      await expect(verify(() => { throw http(502); })).rejects.toThrow("observations=4");
      expect(pauses.splice(0)).toEqual([1000, 3000, 6000]);
      for (const contradictory of [{ ...metadata, expired: true }, { ...metadata, workflow_run: { ...metadata.workflow_run, head_sha: "4".repeat(40) } }]) {
        let seen = false;
        await expect(verify(() => { if (!seen) { seen = true; throw http(502); } return contradictory; })).rejects.toThrow("association-mismatch");
        expect(pauses.splice(0)).toEqual([1000]);
      }
      await expect(verify((endpoint: string) => endpoint.includes("/runs/") ? { total_count: 1, artifacts: [staging] } : metadata)).rejects.toThrow("inventory-invalid");
      let seenInventory = false;
      await expect(verify((endpoint: string) => {
        if (!endpoint.includes("/runs/")) return metadata;
        if (!seenInventory) { seenInventory = true; throw http(503); }
        return { total_count: 2, artifacts: [metadata, { ...staging, name: "unexpected" }] };
      })).rejects.toThrow("inventory-invalid");
      expect(pauses.splice(0)).toEqual([1000]);
      // The dormant path re-opens the Release instead of transferring a second stage.
      const receipt = { ...staging, name: "single-qualified-pages-81-1" };
      const singlePackage = (qualifiedId?: string, extra = qualifiedId ? [receipt] : []) => {
        const copy = mkdtempSync(join(tmpdir(), "single-pages-")); dirs.push(copy);
        cpSync(stage, copy, { recursive: true });
        return verifyPackage(copy, hash(descriptorBytes), hash(f.bytes), "31", {
          single: { qualifiedId }, job, ...observed, download: () => bytes,
          readApi: (path: string) => path.includes("/runs/") ? { total_count: 1 + extra.length, artifacts: [metadata, ...extra] } : metadata,
        });
      };
      await expect(singlePackage()).resolves.toMatchObject({ artifactId: "31", transportDigest: metadata.digest });
      await expect(singlePackage("30")).resolves.toMatchObject({ artifactId: "31", transportDigest: metadata.digest });
      await expect(singlePackage("32")).rejects.toThrow("inventory-invalid");
      await expect(singlePackage("30", [staging])).rejects.toThrow("inventory-invalid");
      await expect(singlePackage(undefined, [receipt])).rejects.toThrow("inventory-invalid");
      const approvedStage = mkdtempSync(join(tmpdir(), "retained-approved-pages-")); dirs.push(approvedStage);
      cpSync(stage, approvedStage, { recursive: true });
      const attempts = new Map<string, number>();
      const simulate = (key: string, code: number) => {
        const count = attempts.get(key) ?? 0;
        attempts.set(key, count + 1);
        if (count === 0) throw http(code);
      };
      await expect(verifyPackage(approvedStage, hash(descriptorBytes), hash(f.bytes), "31", {
        job, ...observed,
        readApi: (endpoint: string) => { simulate(endpoint, endpoint.includes("/runs/") ? 503 : 502); return readApi(endpoint); },
        download: (artifactId: string) => { expect(artifactId).toBe("31"); simulate("download", 504); return bytes; },
      })).resolves.toMatchObject({ artifactId: "31", transportDigest: metadata.digest });
      expect([...attempts.values()]).toEqual([3, 3, 2]);
      expect(pauses.splice(0)).toEqual([1000, 1000, 1000]);
      const changedStage = mkdtempSync(join(tmpdir(), "retained-changed-pages-")); dirs.push(changedStage);
      for (const file of ["contents", "release.json", "qualified-pages.zip"]) cpSync(join(stage, file), join(changedStage, file), { recursive: true });
      let checkedMetadata = false;
      await expect(verifyPackage(changedStage, hash(descriptorBytes), hash(f.bytes), "31", {
        job, ...observed, download: () => bytes,
        readApi: (endpoint: string) => {
          if (endpoint.includes("/runs/")) return readApi(endpoint);
          if (!checkedMetadata) { checkedMetadata = true; return metadata; }
          return { ...metadata, digest: "sha256:" + "f".repeat(64) };
        },
      })).rejects.toThrow("identity-changed");
      expect(pauses).toEqual([]);
      const wrongPackage = join(stage, "wrong-payload.zip");
      execFileSync("python3", ["-c", `
import io, tarfile, sys, zipfile
data = io.BytesIO()
with tarfile.open(fileobj=data, mode="w") as archive:
    content = b"wrong index"
    info = tarfile.TarInfo("./index.html")
    info.size = len(content)
    archive.addfile(info, io.BytesIO(content))
with zipfile.ZipFile(sys.argv[1], "w") as archive:
    archive.writestr("artifact.tar", data.getvalue())
`, wrongPackage]);
      for (const wrongBytes of [Buffer.from("not a ZIP"), readFileSync(wrongPackage)]) {
        const corruptStage = mkdtempSync(join(tmpdir(), "retained-corrupt-pages-")); dirs.push(corruptStage);
        for (const file of ["contents", "release.json", "qualified-pages.zip"]) cpSync(join(stage, file), join(corruptStage, file), { recursive: true });
        const wrong = { ...metadata, digest: `sha256:${hash(wrongBytes)}`, size_in_bytes: wrongBytes.length };
        process.env.EXPECTED_PACKAGE_DIGEST = wrong.digest;
        let downloads = 0;
        await expect(verifyPackage(corruptStage, hash(descriptorBytes), hash(f.bytes), "31", {
          job, ...observed,
          readApi: (endpoint: string) => endpoint.includes("/runs/") ? { total_count: 2, artifacts: [wrong, staging] } : wrong,
          download: () => { downloads++; return wrongBytes; },
        })).rejects.toThrow(/extract-pages-artifact|release-pages-inspect/);
        expect(downloads).toBe(1);
        expect(pauses).toEqual([]);
      }
      job = "prepare";
      delete process.env.EXPECTED_PACKAGE_DIGEST;
      const calls: string[] = [];
      let metadataReads = 0, inventories = 0, downloads = 0;
      const result = await verifyPackage(stage, hash(descriptorBytes), hash(f.bytes), "31", {
        ...observed, job,
        readApi: (endpoint: string) => {
          calls.push(endpoint);
          if (endpoint === "actions/artifacts/31") {
            const attempt = metadataReads++;
            if (attempt === 0) throw http(502);
            if (attempt === 1) throw notFound;
          }
          if (endpoint === "actions/runs/81/artifacts?per_page=100") {
            const attempt = inventories++;
            if (attempt === 0) throw http(503);
            if (attempt === 1) return { total_count: 1, artifacts: [staging] };
          }
          return readApi(endpoint);
        },
        download: (artifactId: string) => {
          calls.push(artifactId);
          const attempt = downloads++;
          if (attempt === 0) throw http(504);
          if (attempt === 1) throw notFound;
          return bytes;
        },
      });
      expect(calls).toEqual([
        ...Array(3).fill("actions/artifacts/31"),
        ...Array(3).fill("actions/runs/81/artifacts?per_page=100"),
        "31", "31", "31",
      ]);
      expect(pauses.splice(0)).toEqual([2000, 5000, 2000, 5000, 2000, 5000]);
      expect(result.payload).toEqual({ fileCount: f.identity.fileCount, size: f.identity.size, contentDigest: f.identity.contentDigest });
      delete process.env.GITHUB_WORKFLOW_REF;
      metadata.id = 32;
      await expect(verify()).rejects.toThrow("association-mismatch");
      expect(pauses).toEqual([]);
    } finally {
      for (const [key, value] of Object.entries({ GITHUB_RUN_ID: before.run, GITHUB_RUN_ATTEMPT: before.attempt, GITHUB_SHA: before.sha, EXPECTED_PACKAGE_DIGEST: before.digest, GITHUB_WORKFLOW_REF: before.workflow })) {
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
