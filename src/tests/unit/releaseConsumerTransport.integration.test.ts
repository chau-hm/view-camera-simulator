import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import rejectedFixture from "./fixtures/rejected-publication-attempt1.json";
import cancelledC from "./fixtures/cancelled-publication-c.json";
// @ts-expect-error JavaScript release consumer has no declaration
import { reconcileSelection, selectedRelease } from "../../../scripts/release-single.mjs";
// @ts-expect-error JavaScript release verifier has no declaration
import { candidateIdentity } from "../../../scripts/pages-artifact.mjs";

const REPO = "chau-hm/view-camera-simulator";
const REPO_ID = 1283640696;
const OWNER_ID = 26915666;
const WORKFLOW = ".github/workflows/release-single.yml";
const RETENTION_RUN = "49103996343";
const RETENTION_WORKFLOW_ID = 450692227;
const C_QUALIFIED_ARTIFACT = "16672435059";
const C_RELEASE_DESCRIPTOR_ASSET = "874327031";
const C_RELEASE_ARCHIVE_ASSET = "874327039";
const C_SOURCE = "57ec14def2e2e73bd89b7b433bf8dfd58d7cc0d2";
const C_RUN = "49104296163";
const C_JOB = "151049402020";
const C_DEPLOYMENT = "8511801686";
const C_RELEASE = "480341898";
const C_DIGEST = "820c79c69119acd3cfaf7cc8c4720262b34fefbcfc07f8fa863db2687fa816e3";
const REJECTED_RUN = "49124964168";
const REJECTED_WRITER_BLOB = "7ae47b06901b70677b2ac11fce2a193711cef723";
const invalidations = { schemaVersion: 1, invalidations: [] as { recordSha256: string; reason: string }[] };
const tempRoots: string[] = [];
const sha256 = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
type RepositoryIdentity = { id: number; full_name: string; owner: { id: number; login: string; type: string } };
type FixtureStep = { name: string; status: string; conclusion: string; number?: number; started_at?: string; completed_at?: string };
type FixtureJob = { id: number; run_id: number; run_attempt: number; head_sha: string; name: string; run_url: string;
  status: string; conclusion: string; runner_id?: number; runner_name?: string; runner_group_id?: number;
  runner_group_name?: string; steps: FixtureStep[]; [key: string]: unknown };
type FixtureRun = { id: number; workflow_id: number; path: string; run_attempt: number; head_sha: string;
  head_branch: string; repository: RepositoryIdentity; head_repository: RepositoryIdentity; event: string;
  status: string; conclusion: string; [key: string]: unknown };
type RejectedEvidence = { repository: RepositoryIdentity; environment: { id: number; name: string };
  run: FixtureRun; latestRun: FixtureRun; directJob: FixtureJob; inventory: { total_count: number; jobs: FixtureJob[] };
  statuses: { id: number; state: string; created_at: string; log_url: string; target_url: string; [key: string]: unknown }[];
  reviews: { state: string; user?: { id: number; login: string; type?: string }; environments?: { id: number; name: string }[] }[];
  deployment: { id: number; environment: string; sha: string; created_at: string; ref: string } };
function objectRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("fixture-object-required");
  return value as Record<string, unknown>;
}

function makeQualifiedArchive() {
  const root = mkdtempSync(join(tmpdir(), "r2f4-consumer-archive-"));
  tempRoots.push(root);
  const sourceZip = join(root, "hosted-c-qualified.zip");
  const unpacked = join(root, "unpacked");
  mkdirSync(unpacked, { recursive: true });
  writeFileSync(sourceZip, readFileSync(join(process.cwd(), "src/tests/unit/fixtures/cancelled-c-qualified.zip")));
  execFileSync("python3", ["-c", "import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])", sourceZip, unpacked]);
  const candidate = join(unpacked, "candidate");
  const manifestPath = join(candidate, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  // The bytes originate from the host-derived C qualification archive. This
  // test-only copy adapts repository metadata to the production reader; it is
  // intentionally not represented as the exact retained Release asset.
  manifest.repository = REPO;
  manifest.basePath = "/view-camera-simulator/";
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const tree = manifest.sourceTree;
  const identity = candidateIdentity(candidate, { sourceCommit: C_SOURCE, sourceTree: tree });
  writeFileSync(join(candidate, "validation.json"), JSON.stringify({ ...identity, status: "ARTIFACT_VALIDATED", qualification: "RELEASE_QUALIFICATION_PENDING", deployment: "NOT_DEPLOYED" }));
  const recordPath = join(unpacked, "qualified.json");
  const record = JSON.parse(readFileSync(recordPath, "utf8"));
  record.repository = REPO;
  record.identity = identity;
  const recordBytes = Buffer.from(JSON.stringify(record));
  writeFileSync(recordPath, recordBytes);
  const zip = join(tmpdir(), `r2f4-qualified-${process.pid}-${Math.random()}.zip`);
  tempRoots.push(zip);
  execFileSync("python3", ["-c", "import os,sys,zipfile\nr,z=sys.argv[1:]\nwith zipfile.ZipFile(z,'w') as a:\n for base,dirs,files in os.walk(r):\n  dirs.sort(); files.sort()\n  for f in files:\n   p=os.path.join(base,f);a.write(p,os.path.relpath(p,r))", unpacked, zip]);
  const archive = readFileSync(zip);
  const descriptor = { schemaVersion: 1, repository: REPO, source: C_SOURCE, tree,
    issuerRun: "49103844608", issuerAttempt: "1", qualifiedArtifactId: C_QUALIFIED_ARTIFACT,
    recordSha256: sha256(recordBytes), contentDigest: identity.contentDigest,
    archiveSha256: sha256(archive), archiveSize: archive.length,
    retention: { workflow: WORKFLOW, source: C_SOURCE, runId: RETENTION_RUN, attempt: "1" } };
  if (identity.contentDigest !== C_DIGEST) throw new Error("C-hosted-payload-digest-changed");
  return { archive, descriptor, tree, identity };
}

function setupHostFixture() {
  const rejected = structuredClone(rejectedFixture) as unknown as RejectedEvidence;
  const previousRepository = "chau-hm/vcs-release-rehearsal-c";
  const remap = (text: string) => text.replaceAll(previousRepository, REPO);
  const repo = { id: REPO_ID, full_name: REPO, owner: { id: OWNER_ID, login: "chau-hm", type: "User" } };
  for (const run of [rejected.run, rejected.latestRun]) {
    run.repository = structuredClone(repo);
    run.head_repository = structuredClone(repo);
  }
  rejected.repository = structuredClone(repo);
  rejected.directJob.run_url = remap(rejected.directJob.run_url);
  for (const job of rejected.inventory.jobs) job.run_url = remap(job.run_url);
  for (const status of rejected.statuses) {
    status.log_url = remap(status.log_url);
    status.target_url = remap(status.target_url);
  }

  const cInventory = structuredClone(cancelledC);
  const cJob = cInventory.jobs.find(job => String(job.id) === C_JOB);
  if (!cJob) throw new Error("hosted-C-job-fixture-missing");
  const cCreatedAt = "2026-12-13T11:32:47Z";
  const cLogUrl = `https://github.com/${REPO}/actions/runs/${C_RUN}/job/${C_JOB}`;
  const cRun = { id: Number(C_RUN), workflow_id: 450692227, path: WORKFLOW, run_attempt: 1, head_sha: C_SOURCE,
    head_branch: "main", repository: structuredClone(repo), head_repository: structuredClone(repo),
    event: "workflow_dispatch", status: "completed", conclusion: "cancelled" };
  const cWorkflow = { id: 450692227, path: WORKFLOW };
  const retentionRun = { id: Number(RETENTION_RUN), workflow_id: RETENTION_WORKFLOW_ID, path: WORKFLOW,
    run_attempt: 1, head_sha: C_SOURCE, head_branch: "main", repository: structuredClone(repo),
    head_repository: structuredClone(repo), event: "workflow_dispatch", status: "completed", conclusion: "cancelled" };
  const retentionJobs = { total_count: 2, jobs: [
    { id: 151048321710, name: "admit", run_id: Number(RETENTION_RUN), run_attempt: 1, head_sha: C_SOURCE,
      status: "completed", conclusion: "success", completed_at: "2026-12-13T11:29:28Z", steps: [] },
    { id: 151048419021, name: "retain", run_id: Number(RETENTION_RUN), run_attempt: 1, head_sha: C_SOURCE,
      status: "completed", conclusion: "success", started_at: "2026-12-13T11:29:31Z", completed_at: "2026-12-13T11:29:58Z",
      steps: [{ name: "Recheck verified archive", status: "completed", conclusion: "success", completed_at: "2026-12-13T11:29:46Z" },
        { name: "Publish verified release", status: "completed", conclusion: "success", completed_at: "2026-12-13T11:29:55Z" }] },
  ] };
  const cDeployment = { id: Number(C_DEPLOYMENT), environment: "github-pages", sha: C_SOURCE, ref: "main", created_at: cCreatedAt };
  const bindingDescription = `verified ${C_RELEASE} ${"0".repeat(64)} ${C_SOURCE} ${OWNER_ID}`;
  const cStatuses = [
    { id: 24693070468, state: "success", created_at: "2026-12-13T11:34:31Z", environment: "github-pages", log_url: cLogUrl, creator: { login: "github-actions[bot]" } },
    { id: 24693068149, state: "in_progress", created_at: "2026-12-13T11:34:27Z", environment: "github-pages", log_url: cLogUrl, target_url: cLogUrl, description: bindingDescription, creator: { login: "github-actions[bot]" } },
    { id: 24693048283, state: "in_progress", created_at: "2026-12-13T11:33:55Z", environment: "github-pages", log_url: cLogUrl, creator: { login: "github-actions[bot]" } },
  ];
  const descriptorData = makeQualifiedArchive();
  const descriptorBytes = Buffer.from(JSON.stringify(descriptorData.descriptor));
  const descriptorSha = sha256(descriptorBytes);
  cStatuses[1].description = `verified ${C_RELEASE} ${descriptorSha} ${C_SOURCE} ${OWNER_ID}`;
  const releaseTag = `vcs-${C_SOURCE}`;
  const asset = (id: number, name: string, bytes: Buffer) => ({ id, name, state: "uploaded", uploader: { login: "github-actions[bot]" }, size: bytes.length, digest: `sha256:${sha256(bytes)}` });
  const release = { id: Number(C_RELEASE), tag_name: releaseTag, draft: false, prerelease: false, author: { login: "github-actions[bot]" },
    assets: [asset(Number(C_RELEASE_DESCRIPTOR_ASSET), "release.json", descriptorBytes), asset(Number(C_RELEASE_ARCHIVE_ASSET), "qualified-pages.zip", descriptorData.archive)] };
  const tagObjectId = "245e00f85ca1af35c3aca789f4c6122617be8d6d";
  const tagRef = { ref: `refs/tags/${releaseTag}`, object: { type: "tag", sha: tagObjectId } };
  const tagObject = { sha: tagObjectId, tag: releaseTag, object: { type: "commit", sha: C_SOURCE },
    message: JSON.stringify({ schemaVersion: 1, descriptorSha256: descriptorSha,
      archiveSha256: descriptorData.descriptor.archiveSha256, recordSha256: descriptorData.descriptor.recordSha256,
      retentionRun: RETENTION_RUN, retentionAttempt: "1" }) };
  const rootPath = mkdtempSync(join(tmpdir(), "r2f4-gh-fixture-"));
  tempRoots.push(rootPath);
  const fixturePath = join(rootPath, "responses.json");
  const callsPath = join(rootPath, "calls.jsonl");
  const archivePath = join(rootPath, "archive.zip");
  const descriptorPath = join(rootPath, "release.json");
  writeFileSync(archivePath, descriptorData.archive);
  writeFileSync(descriptorPath, descriptorBytes);
  const responses: Record<string, unknown> = {
    ["repos/" + REPO]: repo,
    ["repos/" + REPO + "/environments/github-pages"]: { id: 30493041118, name: "github-pages" },
    ["repos/" + REPO + "/deployments?environment=github-pages&per_page=100"]: [rejected.deployment, cDeployment],
    [`repos/${REPO}/deployments/${rejected.deployment.id}/statuses?per_page=100`]: rejected.statuses,
    [`repos/${REPO}/actions/jobs/${rejected.directJob.id}`]: rejected.directJob,
    [`repos/${REPO}/actions/runs/${REJECTED_RUN}`]: rejected.latestRun,
    [`repos/${REPO}/actions/runs/${REJECTED_RUN}/attempts/1`]: rejected.run,
    [`repos/${REPO}/actions/runs/${REJECTED_RUN}/attempts/1/jobs?per_page=100`]: rejected.inventory,
    [`repos/${REPO}/actions/runs/${REJECTED_RUN}/approvals`]: rejected.reviews,
    [`repos/${REPO}/deployments/${C_DEPLOYMENT}/statuses?per_page=100`]: cStatuses,
    [`repos/${REPO}/actions/jobs/${C_JOB}`]: cJob,
    [`repos/${REPO}/actions/runs/${C_RUN}/attempts/1`]: cRun,
    [`repos/${REPO}/actions/workflows/450692227`]: cWorkflow,
    [`repos/${REPO}/actions/runs/${C_RUN}/attempts/1/jobs?per_page=100`]: cInventory,
    [`repos/${REPO}/actions/runs/${C_RUN}/approvals`]: [{ state: "approved", user: { id: OWNER_ID }, environments: [{ id: 30493041118, name: "github-pages" }] }],
    [`repos/${REPO}/actions/runs/${RETENTION_RUN}/attempts/1`]: retentionRun,
    [`repos/${REPO}/actions/runs/${RETENTION_RUN}/attempts/1/jobs?per_page=100`]: retentionJobs,
    [`repos/${REPO}/releases/tags/${releaseTag}`]: release,
    [`repos/${REPO}/git/ref/tags/${releaseTag}`]: tagRef,
    [`repos/${REPO}/git/tags/${tagObjectId}`]: tagObject,
    [`repos/${REPO}/actions/jobs/${C_JOB}/steps/6/logs`]: `Created deployment for ${C_SOURCE}, ID: ${C_SOURCE}\n`,
  };
  writeFileSync(fixturePath, JSON.stringify({ responses, archivePath, descriptorPath }));
  const refreshFixture = () => writeFileSync(fixturePath, JSON.stringify({ responses, archivePath, descriptorPath }));
  const gh = join(rootPath, "gh");
  writeFileSync(gh, `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.R2F4_GH_CALLS, JSON.stringify(args) + '\\n');
const endpoint = args.at(-1);
if (endpoint === 'repos/${REPO}/') { console.error('gh: Not Found (HTTP 404)'); process.exit(1); }
const fixture = JSON.parse(fs.readFileSync(process.env.R2F4_GH_FIXTURE, 'utf8'));
if (endpoint.startsWith('repos/${REPO}/releases/assets/')) { const id = endpoint.split('/').at(-1); process.stdout.write(fs.readFileSync(id === '${C_RELEASE_DESCRIPTOR_ASSET}' ? fixture.descriptorPath : fixture.archivePath)); process.exit(0); }
if (!Object.prototype.hasOwnProperty.call(fixture.responses, endpoint)) { console.error('unmapped-gh-fixture-endpoint: ' + endpoint); process.exit(1); }
let response = fixture.responses[endpoint];
if (response.sequence) {
  const calls = fs.readFileSync(process.env.R2F4_GH_CALLS, 'utf8').trim().split('\\n');
  response = response.sequence[calls.filter(line => JSON.parse(line).at(-1) === endpoint).length - 1];
}
if (response.http === 404) { console.error('gh: Not Found (HTTP 404)'); process.exit(1); }
process.stdout.write(typeof response === 'string' ? response : JSON.stringify(response));
`, { mode: 0o700 });
  const git = join(rootPath, "git");
  writeFileSync(git, `#!/bin/sh\ncase "$*" in\n  "rev-list --first-parent refs/remotes/origin/main") printf '%s\\n%s\\n' '${rejected.run.head_sha}' '${C_SOURCE}' ;;\n  "rev-parse ${rejected.run.head_sha}:${WORKFLOW}") printf '%s\\n' '${REJECTED_WRITER_BLOB}' ;;\n  "rev-parse ${C_SOURCE}^{tree}") printf '%s\\n' '${descriptorData.tree}' ;;\n  *) echo "unmapped-git-fixture: $*" >&2; exit 1 ;;\nesac\n`, { mode: 0o700 });
  vi.stubEnv("PATH", `${rootPath}:${process.env.PATH ?? ""}`);
  vi.stubEnv("R2F4_GH_FIXTURE", fixturePath);
  vi.stubEnv("R2F4_GH_CALLS", callsPath);
  return { rootPath, fixturePath, callsPath, responses, rejected, cRun, cJob, cDeployment, cStatuses, descriptorData, descriptorSha, releaseTag, release, refreshFixture };
}

afterEach(() => {
  vi.unstubAllEnvs();
  for (const path of tempRoots.splice(0)) rmSync(path, { recursive: true, force: true });
});

describe("release-single actual default transport through rejected history", () => {
  it("authenticates the owner rejection, continues to cancelled-parent C, and detects the old root-slash failure", async () => {
    const f = setupHostFixture();
    const singleRun = { runId: "49130000000", source: "f58e209c5586e54dc31f2192e2d1ecd3e231b93f" };
    // Deliberately omit `api`, `readApi`, `verify`, and `readLog`: this is the
    // release-single consumer's production default path through gh and Git.
    const selected = selectedRelease({ mode: "retained", source: C_SOURCE, release: C_RELEASE, proof: f.descriptorSha }, singleRun, invalidations, undefined);
    expect(selected).toMatchObject({ status: "RETAINED_RELEASE_VERIFIED", releaseId: C_RELEASE,
      descriptor: { source: C_SOURCE, contentDigest: C_DIGEST } });
    const request = { mode: "retained", source: C_SOURCE, previous: C_DEPLOYMENT, release: C_RELEASE, proof: f.descriptorSha };
    const result = await reconcileSelection(request, selected, singleRun, undefined, { invalidations });
    expect(result).toEqual({ deployment: undefined });
    // A second admission-style call without the selected shortcut forces the
    // historical association reader to authenticate C through its own route.
    await expect(reconcileSelection(request, undefined, singleRun, undefined, { invalidations })).resolves.toEqual({ deployment: undefined });
    expect(f.rejected.run.id).toBe(Number(REJECTED_RUN));
    expect(f.rejected.reviews).toHaveLength(1);
    expect(f.cRun.conclusion).toBe("cancelled");
    expect(f.cJob.conclusion).toBe("success");
    expect(f.release.id).toBe(Number(C_RELEASE));

    const calls = readFileSync(f.callsPath, "utf8").trim().split("\n").map(line => JSON.parse(line) as string[]);
    const requestedEndpoints = calls.map(args => args.at(-1));
    expect(requestedEndpoints).toContain(`repos/${REPO}`);
    expect(requestedEndpoints).not.toContain(`repos/${REPO}/`);
    expect(requestedEndpoints).toContain(`repos/${REPO}/actions/runs/${REJECTED_RUN}/approvals`);
    expect(requestedEndpoints).toContain(`repos/${REPO}/releases/tags/${f.releaseTag}`);
    expect(requestedEndpoints).toContain(`repos/${REPO}/actions/jobs/${C_JOB}/steps/6/logs`);
    expect(calls.some(args => args.includes("Accept: application/octet-stream") && args.at(-1)?.endsWith(`/releases/assets/${C_RELEASE_DESCRIPTOR_ASSET}`))).toBe(true);
    expect(calls.some(args => args.includes("Accept: application/octet-stream") && args.at(-1)?.endsWith(`/releases/assets/${C_RELEASE_ARCHIVE_ASSET}`))).toBe(true);
  }, 10_000);

  it.each(["stable", "changed", "404"])("checks all pages through the actual gh consumer (%s)", async scenario => {
    const f = setupHostFixture();
    const first = `repos/${REPO}/deployments?environment=github-pages&per_page=100`;
    const second = first + "&page=2";
    const older = Array.from({ length: 99 }, (_, i) => ({ ...f.cDeployment, id: 1000 + i,
      created_at: new Date(Date.parse(f.cDeployment.created_at) - 1000 * (i + 1)).toISOString() }));
    f.responses[first] = [f.rejected.deployment, f.cDeployment, ...older.slice(0, 98)];
    const tail = older.slice(98);
    f.responses[second] = scenario === "404" ? { http: 404 } : scenario === "changed"
      ? { sequence: [tail, [{ ...tail[0], ref: "production" }]] } : tail;
    f.refreshFixture();
    const check = reconcileSelection({ mode: "retained", source: C_SOURCE, previous: C_DEPLOYMENT,
      release: C_RELEASE, proof: f.descriptorSha }, undefined, { runId: "49130000000", source: C_SOURCE }, undefined, { invalidations });
    if (scenario === "stable") await expect(check).resolves.toEqual({ deployment: undefined });
    else await expect(check).rejects.toThrow(scenario === "404" ? "HTTP 404" : "inventory-changed");
    const calls = readFileSync(f.callsPath, "utf8").trim().split("\n").map(line => JSON.parse(line) as string[]);
    const expected = scenario === "404" ? [first, second] : scenario === "changed"
      ? [first, second, first, second] : [first, second, first, second, first];
    expect(calls.slice(0, expected.length)).toEqual(expected.map(path => ["api", "--method", "GET", path]));
    if (scenario !== "stable") expect(calls).toHaveLength(expected.length);
    else {
      expect(calls.filter(call => call.at(-1)?.startsWith(first))).toHaveLength(5);
      expect(calls[5].at(-1)).toBe(`repos/${REPO}/deployments/${f.rejected.deployment.id}/statuses?per_page=100`);
      expect(calls.map(call => call.at(-1))).toContain(`repos/${REPO}`);
      expect(calls.map(call => call.at(-1))).toContain(`repos/${REPO}/actions/jobs/${C_JOB}/steps/6/logs`);
    }
  }, 10_000);

  it("keeps repository, rejection, runner, and unresolved-history evidence fail-closed on the default transport", async () => {
    const f = setupHostFixture();
    const singleRun = { runId: "49130000000", source: "f58e209c5586e54dc31f2192e2d1ecd3e231b93f" };
    const selected = selectedRelease({ mode: "retained", source: C_SOURCE, release: C_RELEASE, proof: f.descriptorSha }, singleRun, invalidations, undefined);
    const request = () => reconcileSelection({ mode: "retained", source: C_SOURCE, previous: C_DEPLOYMENT,
      release: C_RELEASE, proof: f.descriptorSha }, selected, singleRun, undefined, { invalidations });
    const repository = objectRecord(f.responses[`repos/${REPO}`]);
    const repositoryId = repository.id;
    Reflect.deleteProperty(repository, "id");
    f.refreshFixture();
    await expect(request()).rejects.toThrow("previous-pages-deployment-unresolved");
    repository.id = repositoryId;

    const owner = objectRecord(repository.owner);
    owner.id = Number(owner.id) + 1;
    f.refreshFixture();
    await expect(request()).rejects.toThrow("previous-pages-deployment-unresolved");
    owner.id = OWNER_ID;

    const rootEnvironment = objectRecord(f.responses[`repos/${REPO}/environments/github-pages`]);
    rootEnvironment.name = "unexpected-environment";
    f.refreshFixture();
    await expect(request()).rejects.toThrow("previous-pages-deployment-unresolved");
    rootEnvironment.name = "github-pages";

    const runRepository = f.rejected.latestRun.repository.full_name;
    f.rejected.latestRun.repository.full_name = "chau-hm/unrelated-repository";
    f.refreshFixture();
    await expect(request()).rejects.toThrow("previous-pages-deployment-unresolved");
    f.rejected.latestRun.repository.full_name = runRepository;

    const reviews = f.rejected.reviews.splice(0);
    f.refreshFixture();
    await expect(request()).rejects.toThrow("previous-pages-deployment-unresolved");
    f.rejected.reviews.push(...reviews);

    f.rejected.directJob.runner_id = 1;
    f.refreshFixture();
    await expect(request()).rejects.toThrow("previous-pages-deployment-unresolved");
    f.rejected.directJob.runner_id = 0;

    const originalStatusId = f.rejected.statuses[1].id;
    f.rejected.statuses[1].id = f.rejected.statuses[0].id;
    f.refreshFixture();
    await expect(request()).rejects.toThrow("previous-pages-deployment-unresolved");
    f.rejected.statuses[1].id = originalStatusId;

    const steps = f.rejected.directJob.steps;
    f.rejected.directJob.steps = [{ name: "Deploy approved Pages package", status: "completed", conclusion: "failure" }];
    f.refreshFixture();
    await expect(request()).rejects.toThrow("previous-pages-deployment-unresolved");
    f.rejected.directJob.steps = steps;

    const incident = { id: 8514999999, sha: "c".repeat(40), environment: "github-pages", ref: "main", created_at: "2026-12-13T16:00:00Z" };
    f.responses[`repos/${REPO}/deployments?environment=github-pages&per_page=100`] = [incident, f.rejected.deployment, f.cDeployment];
    f.responses[`repos/${REPO}/deployments/${incident.id}/statuses?per_page=100`] = [{ id: 2474999999, state: "failure",
      created_at: "2026-12-13T16:01:00Z", log_url: "https://example.invalid/unresolved-publication" }];
    f.refreshFixture();
    await expect(request()).rejects.toThrow("previous-pages-deployment-unresolved");
  }, 10_000);

  it("fails closed when the selected C archive is revoked", async () => {
    const f = setupHostFixture();
    const singleRun = { runId: "49130000000", source: "f58e209c5586e54dc31f2192e2d1ecd3e231b93f" };
    invalidations.invalidations = [{ recordSha256: f.descriptorData.descriptor.recordSha256, reason: "fixture revocation" }];
    try {
      expect(() => selectedRelease({ mode: "retained", source: C_SOURCE, release: C_RELEASE, proof: f.descriptorSha }, singleRun, invalidations, undefined)).toThrow("retained-record-invalidated");
    } finally {
      invalidations.invalidations = [];
    }
  });
});
