import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { tmpdir } from "node:os";
// @ts-expect-error JavaScript implementation has no declarations
import { verifyQualifiedArtifact, listQualifiedArtifacts } from "../../../scripts/qualified-artifact-verify.mjs";
// @ts-expect-error Existing JavaScript helper has no declarations
import { candidateIdentity, contentDigest, inventory } from "../../../scripts/pages-artifact.mjs";
// @ts-expect-error JavaScript implementation has no declarations
import { request, selectionDigest } from "../../../scripts/release-single.mjs";
// @ts-expect-error Shared JavaScript producer contract.
import { CI_STEPS, PRODUCER_STEPS } from "../../../scripts/release-run-identity.mjs";
const dirs: string[] = [];
const hash = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const singleWorkflow = ".github/workflows/release-single.yml";
function fixture(generation: "A" | "B" = "A", workflow = ".github/workflows/qualified-artifact.yml",
  setup?: (root: string, git: (...args: string[]) => string) => void) {
  const temp = mkdtempSync(join(tmpdir(), "qualified-test-")); dirs.push(temp);
  const repoRoot = join(temp, "repo"), root = join(temp, "retained"); mkdirSync(repoRoot); mkdirSync(root);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z", GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z" } }).trim();
  git("init", "-q"); git("config", "user.name", "Qualification Fixture"); git("config", "user.email", "fixture@example.invalid");
  mkdirSync(join(repoRoot, ".github/workflows"), { recursive: true });
  mkdirSync(join(repoRoot, "scripts"), { recursive: true });
  writeFileSync(join(repoRoot, workflow), "name: qualification\n");
  writeFileSync(join(repoRoot, "scripts/historical-evidence-manifest.json"), JSON.stringify({ sharedQualificationPaths: [] }));
  git("add", "."); git("commit", "-qm", "source A and reviewed issuer");
  const sourceA = git("rev-parse", "HEAD");
  const policyPath = join(repoRoot, "scripts/historical-evidence-manifest.json");
  const policy = JSON.parse(readFileSync(policyPath, "utf8")); policy.sharedQualificationPaths.push("scripts/later-unrelated-owner.mjs");
  writeFileSync(policyPath, JSON.stringify(policy)); git("add", "."); git("commit", "-qm", "source B adds an unrelated owner");
  setup?.(repoRoot, git);
  const later = git("rev-parse", "HEAD");
  const sha = generation === "A" ? sourceA : later, tree = git("rev-parse", `${sha}^{tree}`), issuer = sha;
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
  const record = { schemaVersion: 1, status: "ARTIFACT_QUALIFIED", repository: "chau-hm/view-camera-simulator", source: sha, tree, identity, candidate: artifact, ci: { runId: "1", attempt: 1 }, producer: { runId: "1", attempt: 1 }, sourcePolicy: { "scripts/historical-evidence-manifest.json": sha, "scripts/historical-evidence-routing.mjs": sha, ".github/workflows/mirror-shift-qualification.yml": sha }, qualifiedAt: "2026-11-29T00:00:00Z", historicalDecision: qualification.historicalDecision, historicalEvidenceSha256: hash(evidence), browserEvidence: { source: sha, tree, status: "MIRROR_SHIFT_SUPPLEMENT_EXECUTED", reflection: "EXECUTED", sharedGather: "EXECUTED", detailsSha256: hash(browser) }, issuer: { workflow, source: issuer, runId: "21", attempt: "1" }, deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED" };
  const recordBytes = Buffer.from(JSON.stringify(record)); writeFileSync(join(root, "qualified.json"), recordBytes);
  const zip = join(root, "archive.zip");
  execFileSync("python3", ["-c", "import os,sys,zipfile\nr,z=sys.argv[1:]\nwith zipfile.ZipFile(z,'w') as a:\n for base,dirs,files in os.walk(r):\n  for f in files:\n   p=os.path.join(base,f)\n   if p != z: a.write(p,os.path.relpath(p,r))", root, zip]);
  let archive = readFileSync(zip);
  const run = { workflow_id: 55, id: 21, run_attempt: 1, path: workflow, event: "workflow_dispatch", head_branch: "main", head_sha: issuer, status: "completed", conclusion: "success", repository: { full_name: "chau-hm/view-camera-simulator" }, head_repository: { full_name: "chau-hm/view-camera-simulator" } };
  const stepNames = ["Require canonical manual invocation", "Validate and normalize origin", "Qualify exact candidate", "Retain qualified candidate and evidence", "Clean qualification staging"];
  const jobs = { total_count: 1, jobs: [{ id: 23, name: "qualify", run_id: 21, run_attempt: 1, head_sha: issuer, status: "completed", conclusion: "success", steps: stepNames.map((name, index) => ({ name, number: index + 1, status: "completed", conclusion: "success" })) }] };
  const retained = { id: 22, name: "qualified-pages-21-1", expired: false, expires_at: "2099-01-01T00:00:00Z", digest: `sha256:${hash(archive)}`, size_in_bytes: archive.length, workflow_run: { id: 21, head_sha: issuer, head_branch: "main", repository_id: 1283640696, head_repository_id: 1283640696 } };
  // This fixture permits only direct reads. The inventory test below assigns
  // separate run and artifact IDs to each archived generation.
  const api = (path: string) => {
    const attempt = `actions/runs/${jobs.jobs[0].run_id}/attempts/1`;
    if (path === attempt) return run;
    if (path === "actions/workflows/55") return { id: 55, path: workflow };
    if (path === `${attempt}/jobs?per_page=100`) return jobs;
    if (path === `actions/artifacts/${retained.id}`) return retained;
    throw new Error(`Unexpected qualified artifact request: ${path}`);
  };
  const download = (artifactId: string) => {
    if (artifactId !== String(retained.id)) throw new Error("Unexpected qualified archive ID");
    return archive;
  };
  const options = { api, download, sourceTree: (commit: string) => git("rev-parse", `${commit}^{tree}`), canonicalIssuer: (commit: string, path: string) => git("rev-list", "--first-parent", "HEAD").split("\n").includes(commit) && !!git("rev-parse", `${commit}:${path}`), invalidations: { schemaVersion: 1, invalidations: [] as { recordSha256: string; reason: string }[] } };
  const repack = () => {
    rmSync(zip);
    execFileSync("python3", ["-c", "import os,sys,zipfile\nr,z=sys.argv[1:]\nwith zipfile.ZipFile(z,'w') as a:\n for base,dirs,files in os.walk(r):\n  for f in files:\n   p=os.path.join(base,f)\n   if p != z: a.write(p,os.path.relpath(p,r))", root, zip]);
    archive = readFileSync(zip); retained.digest = `sha256:${hash(archive)}`; retained.size_in_bytes = archive.length;
  };
  return { repoRoot, options, run, jobs, retained, archive, recordSha256: hash(recordBytes), source: sha, tree, later, root, repack };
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

  it("rechecks a synthetic completed qualification in the active retention CLI without policy imports or writes", () => {
    const repo = { id: 1283640696, full_name: "chau-hm/view-camera-simulator" };
    const policy = {
      version: "a2-applicability-v1", executionSha: "ad91440718c6d9462e31b6d47fc422e859972d06",
      environmentDigest: "sha256:579533f4515e79f5f82122c4f6300222a66941d69bf0c8f385454d0be61bb8da",
      digest: "sha256:" + hash(readFileSync(singleWorkflow)),
    };
    const { executionSha } = policy;
    const digest = () => policy.digest;
    let base = "";
    const f = fixture("B", singleWorkflow, (root, git) => {
      for (const path of ["scripts", ".github/workflows", "package.json", "package-lock.json"])
        cpSync(path, join(root, path), { recursive: true });
      git("remote", "add", "origin", "https://github.com/" + repo.full_name + ".git");
      base = git("rev-parse", "HEAD");
      git("add", "."); git("commit", "-qm", "reviewed release inputs");
      git("update-ref", "refs/remotes/origin/main", "HEAD");
    });
    const runner = mkdtempSync(join(tmpdir(), "pc6-active-runner-")); dirs.push(runner);
    const source = f.source, tree = f.tree, head = "a".repeat(40), merge = "b".repeat(40);
    const authority = { source: executionSha, executionSha, dispatchSha: base, profileId: "v7" };
    const registry = JSON.stringify({ activeSource: executionSha,
      profiles: [{ source: executionSha, profileId: "v7", status: "active", startsAt: "2025-01-01T00:00:00Z" }] });
    const issuedAt = "2026-01-01T00:00:00Z", expires = "2099-01-01T00:00:00Z";
    const complete = { status: "completed", conclusion: "success" };
    const run = { ...f.run, repository: repo, head_repository: repo, workflow_id: 468284778 };
    const metadata = (id: number, sha: string, branch = "main") => ({ id, head_sha: sha, head_branch: branch,
      repository_id: repo.id, head_repository_id: repo.id });
    const step = (name: string, i: number) => ({ ...complete, name, number: i + 1, started_at: issuedAt, completed_at: issuedAt });
    const admit = { ...f.jobs.jobs[0], name: "admit", id: 24, steps: [step("Run node scripts/release-single.mjs admit", 0)] };
    const branch = "feature/s1";
    const api: Record<string, unknown> = {
      "actions/runs/81": { ...run, id: 81, status: "in_progress", conclusion: null },
      "actions/runs/81/attempts/1/jobs?per_page=100": { total_count: 1, jobs: [{ ...admit, run_id: 81 }] },
      "actions/runs/21/attempts/1": run,
      "actions/runs/21/attempts/1/jobs?per_page=100": { total_count: 2, jobs: [...f.jobs.jobs, admit] },
      "actions/workflows/468284778": { id: 468284778, path: singleWorkflow },
      "actions/variables/A2_AUTHORITY_REGISTRY": { name: "A2_AUTHORITY_REGISTRY", value: registry },
      "git/ref/heads/main": { object: { sha: source } },
      ["commits/" + source + "/pulls?per_page=100"]: [{ number: 42 }],
      "pulls/42": { number: 42, base: { ref: "main", sha: base, repo }, head: { sha: head, ref: branch, repo },
        state: "closed", merged: true, merge_commit_sha: source, user: { id: 3 }, merged_by: { id: 4 }, merged_at: issuedAt },
      "pulls/42/reviews?per_page=100": [{ id: 7, user: { id: 13, type: "User" }, author_association: "COLLABORATOR", state: "APPROVED", submitted_at: issuedAt,
        commit_id: head }],
    };
    const historical = (id: number, sha: string, ref: string, number: number | null) => {
      const event = number ? "pull_request" : "push";
      const original = { ...run, id, event, head_sha: sha, head_branch: ref, path: ".github/workflows/pages.yml", workflow_id: 304398257 };
      api[`actions/workflows/304398257/runs?event=${event}&head_sha=${sha}&per_page=100`] = { total_count: 1, workflow_runs: [original] };
      api["actions/runs/" + id] = original;
      const names = ["Checkout the event revision", "Classify changes and run required historical qualification",
        "Require the A2 decision for current source", "Preserve machine-readable qualification result"];
      if (number) names.splice(1, 0, "Reproduce the failed production route and verify cumulative recovery");
      const ciJob = { ...complete, name: "ci", steps: [...CI_STEPS, ...PRODUCER_STEPS.slice(1)].map(step), id: id + 100, run_id: id, run_attempt: 1, head_sha: sha };
      const historicalJob = { ...ciJob, id: id + 200, name: "historical-qualification / Historical evidence decision", steps: [...names, "Bind the historical result upload"].map(step) };
      const item = { id: id + 300, name: `historical-qualification-${id}-1`, digest: digest(), expired: false, size_in_bytes: 5,
        created_at: issuedAt, expires_at: expires, workflow_run: metadata(id, sha, ref) };
      api["actions/jobs/" + ciJob.id] = ciJob;
      api[`actions/runs/${id}/attempts/1/jobs?per_page=100`] = { total_count: 4, jobs: [ciJob, historicalJob,
        { ...ciJob, name: "feature-push-routing", steps: [step("Allow full CI for non-feature-push events", 0)] },
        { ...ciJob, name: "feature-push-validation-gate", steps: [step("Allow full CI unless exact PR validation covers this push", 0)] }] };
      api[`actions/runs/${id}/artifacts?per_page=100`] = { total_count: 1, artifacts: [item] };
      return { ci: { runId: String(id), attempt: 1 }, head: sha, branch: ref, number, job: historicalJob.id,
        steps: historicalJob.steps.slice(0, -1).map(s => s.number), binding: names.length + 1, id: item.id, digest: item.digest, size: item.size_in_bytes, expiresAt: expires };
    };
    const workflow = { id: 448490555, state: "active", path: ".github/workflows/a2-qualification.yml" };
    const measurement = { ...run, id: 40, path: workflow.path, workflow_id: workflow.id, head_sha: base, display_title: "A2 qualification " + merge };
    api["actions/workflows/448490555/runs?event=workflow_dispatch&branch=main&per_page=100&page=1"] =
      { total_count: 1, workflow_runs: [measurement] };
    api["actions/workflows/a2-qualification.yml"] = workflow;
    api["actions/runs/40"] = measurement;
    const jobs = ["Capture A2 observations", "Independently assess A2 observations"].map((name, i) =>
      ({ ...complete, id: i + 70, name, run_id: 40, run_attempt: 1, head_sha: base }));
    const artifacts = ["raw", "assessment", "receipt"].map((name, i) =>
      ({ id: 90 + i, digest: digest(), name, expired: false, expires_at: expires }));
    api["actions/runs/40/attempts/1/jobs?per_page=100"] = { total_count: 2, jobs };
    api["actions/runs/40/artifacts?per_page=100"] = { total_count: 3,
      artifacts: artifacts.map(a => ({ ...a, workflow_run: metadata(40, base) })) };
    const history = historical(1, source, "main", null);
    const integration = historical(2, head, branch, 42);
    const a2Qualification = { decision: "A2_EXISTING_QUALIFICATION_REUSABLE", applicability: "applicable-existing-evidence", version: policy.version, policyDigest: digest(),
      candidate: { source, tree }, role: "F", ci: history.ci, history, graph: { base, head, merge, branch, integration, number: 42,
        review: { reviewer: 13, review: 7, merger: 4, mergedAt: issuedAt } },
      measurement: { authority, issuedAt, environmentDigest: policy.environmentDigest, candidate: { source: merge },
        runId: 40, attempt: 1, jobs, artifacts } };
    const file = (name: string) => join(f.root, name + ".json");
    const record = JSON.parse(readFileSync(file("qualified"), "utf8"));
    const evidence = JSON.parse(readFileSync(file("qualification"), "utf8"));
    record.producer.jobId = 101;
    record.candidate.createdAt = issuedAt; record.candidate.expiresAt = expires;
    api["actions/artifacts/99"] = { id: 99, name: "pages-candidate-1-1", created_at: issuedAt, expires_at: expires,
      workflow_run: metadata(1, source), expired: false, size_in_bytes: 10, digest: record.candidate.transportDigest };
    Object.assign(evidence.candidate, { producer: record.producer, artifact: record.candidate });
    evidence.qualification = { a2Qualification };
    writeFileSync(file("qualification"), JSON.stringify(evidence));
    record.historicalEvidenceSha256 = hash(readFileSync(file("qualification")));
    writeFileSync(file("qualified"), JSON.stringify(record)); f.repack();
    const proof = hash(readFileSync(file("qualified")));
    api["actions/artifacts/22"] = { ...f.retained, name: "single-qualified-pages-21-1" };
    const req = request({ mode: "qualified", source, previous: "3", proof, run: "21", attempt: "1", artifact: "22" }, source);
    const selection = selectionDigest(req, { runId: "81", source }, { digest: digest() },
      JSON.parse(readFileSync("scripts/qualified-artifact-invalidations.json", "utf8")),
      { content: { ...record, recordSha256: proof, a2Qualification },
        descriptor: { issuerRun: "21", issuerAttempt: "1", qualifiedArtifactId: "22", archiveSha256: f.retained.digest.slice(7) } }, registry);
    const hook = `
      import cp from 'node:child_process';
      import { readFileSync } from 'node:fs';
      import { registerHooks, syncBuiltinESMExports } from 'node:module';
      const api = JSON.parse(readFileSync(process.env.RUNNER_TEMP + '/api.json'));
      const exec = cp.execFileSync;
      let remoteReads = 0;
      cp.execFileSync = (cmd, args, options) => {
        if (cmd === 'git' && args[0] === 'ls-remote') {
          const main = ++remoteReads > 1 && process.env.DRIFT ? '${head}' : '${source}';
          return main + '  refs/heads/main';
        }
        if (cmd === 'gh') {
          if (args[0] !== 'api' || args.includes('--method') && !args.includes('GET')) throw Error('write attempted');
          const path = args.at(-1).split('repos/${repo.full_name}/')[1];
          if (path === 'actions/artifacts/22/zip') return readFileSync(process.env.ARCHIVE_ZIP);
          if (!(path in api)) throw Error('unexpected API ' + path);
          return Buffer.from(JSON.stringify(api[path]));
        }
        return exec(cmd, args, options);
      };
      cp.spawnSync = () => { throw Error('unexpected write or process'); };
      syncBuiltinESMExports();
      registerHooks({ load(url, context, next) {
        if (/(require-a2-qualification|release-artifact-qualify|release-artifact-preflight|qualified-artifact-issuer|release-candidate-eligibility|rq1a-source-profile)\\.mjs$/.test(url))
          throw Error('candidate import: ' + url);
        return next(url, context);
      } });
    `;
    function check(changes = {}, selectionOutput = selection, drift = "") {
      writeFileSync(join(runner, "api.json"), JSON.stringify({ ...api, ...changes }));
      return spawnSync(process.execPath, ["--import", "data:text/javascript," + encodeURIComponent(hook), "scripts/release-single.mjs", "check"],
        { cwd: f.repoRoot, encoding: "utf8", env: { ...process.env, GITHUB_REPOSITORY: repo.full_name,
          GITHUB_SHA: source, GITHUB_WORKFLOW_SHA: source, GITHUB_RUN_ATTEMPT: "1", GITHUB_EVENT_NAME: "workflow_dispatch",
          GITHUB_RUN_ID: "81", GITHUB_REF: "refs/heads/main", GITHUB_WORKFLOW_REF: repo.full_name + "/" + singleWorkflow + "@refs/heads/main",
          GITHUB_JOB: "retain", REQUEST: JSON.stringify(req), A2_AUTHORITY_REGISTRY: registry, RUNNER_TEMP: runner, ARCHIVE_ZIP: join(f.root, "archive.zip"),
          GITHUB_OUTPUT: join(runner, "output"), ADMITTED_SELECTION: selectionOutput, DRIFT: drift } });
    }
    const accepted = check();
    expect(accepted.status, accepted.stderr.slice(-1800)).toBe(0);
    expect(readFileSync(join(runner, "output"), "utf8")).toContain("record=" + proof);
    expect(check({}, "").stderr).toContain("verified-selection-changed");
    expect(check({ "actions/runs/1": { ...run, run_attempt: 2 } }).stderr).toContain("Untrusted run");
    expect(check({ "actions/variables/A2_AUTHORITY_REGISTRY": undefined }).stderr).toContain("unexpected API actions/variables");
    expect(check({ "actions/variables/A2_AUTHORITY_REGISTRY": { value: "{}" } }).stderr).toContain("authority-registry-changed");
    expect(check({ "actions/runs/40/artifacts?per_page=100": { total_count: 3,
      artifacts: artifacts.map(a => ({ ...a, workflow_run: metadata(40, base), expired: true })) } }).stderr).toContain("artifact-changed");
    expect(check({ "pulls/42/reviews?per_page=100": [] }).stderr).toContain("independent-review-unverified");
    expect(check({}, selection, "moved").stderr).toContain("retained-workflow-main-moved");
    for (const path of ["scripts/release-pages-inspect.py", "scripts/verify-published-pages.mjs"]) {
      const reader = join(f.repoRoot, path);
      const original = readFileSync(reader);
      // Force the byte pin to catch a substitution invisible to git status.
      execFileSync("git", ["update-index", "--assume-unchanged", path], { cwd: f.repoRoot });
      writeFileSync(reader, path.endsWith(".mjs")
        ? "throw Error('unreviewed reader executed'); export function verifyPublishedPages() {}"
        : "raise RuntimeError('unreviewed inspector executed')");
      expect(execFileSync("git", ["status", "--porcelain"], { cwd: f.repoRoot, encoding: "utf8" })).toBe("");
      expect(check().stderr).toContain("modified-consumer");
      writeFileSync(reader, original);
      execFileSync("git", ["update-index", "--no-assume-unchanged", path], { cwd: f.repoRoot });
    }
    writeFileSync(file("qualification"), JSON.stringify({ ...evidence, qualification: {} }));
    f.repack();
    expect(check({ "actions/artifacts/22": { ...f.retained, name: "single-qualified-pages-21-1" } }).stderr).toContain("qualified-verifier-record-invalid");
  }, 30000);

  it("accepts only authenticated single-workflow predecessors and completed prior qualifications", () => {
    const f = fixture("A", singleWorkflow);
    f.retained.name = "single-qualified-pages-21-1";
    const qualify = f.jobs.jobs[0];
    const admit = { ...qualify, name: "admit", id: 24, steps: [] };
    f.jobs.total_count = f.jobs.jobs.push(admit);
    Object.assign(f.run, { status: "in_progress", conclusion: null });
    const context = { runId: "21", source: f.source };
    const prior = { runId: "30", source: f.later };
    const verify = (singleRun = context) => verifyQualifiedArtifact(ids, { ...f.options, singleRun });
    expect(verify()).toMatchObject({ status: "QUALIFIED_ARTIFACT_VERIFIED", ci: { runId: "1" }, candidate: { id: "99" }, identity: { sourceCommit: f.source } });
    expect(() => verifyQualifiedArtifact(ids, f.options)).toThrow("single-context");
    expect(() => verify(prior)).toThrow("single-run");
    expect(() => verify({ ...context, source: f.later })).toThrow("single-run");
    admit.conclusion = "skipped";
    expect(() => verify()).toThrow("single-admission");
    admit.conclusion = "success";
    f.jobs.total_count = f.jobs.jobs.push({ ...admit, id: 25 });
    expect(() => verify()).toThrow("single-admission");
    f.jobs.jobs.pop();
    f.jobs.total_count = f.jobs.jobs.length;
    qualify.steps[2].conclusion = "skipped";
    expect(() => verify()).toThrow("qualified-verifier-step");
    qualify.steps[2].conclusion = "success";
    Object.assign(f.run, { status: "completed", conclusion: "failure" });
    expect(verify(prior).status).toBe("QUALIFIED_ARTIFACT_VERIFIED");
    qualify.conclusion = "failure";
    expect(() => verify(prior)).toThrow("qualified-verifier-job");
    qualify.conclusion = "success";
    const path = join(f.root, "qualified.json");
    const record = JSON.parse(readFileSync(path, "utf8"));
    record.issuer.workflow = ".github/workflows/qualified-artifact.yml";
    writeFileSync(path, JSON.stringify(record)); f.repack();
    expect(() => verify(prior)).toThrow("qualified-verifier-record-invalid");
  });
  it("reuses only a completed upload and qualification after downstream cancellation", () => {
    const f = fixture("A", singleWorkflow);
    f.retained.name = "single-qualified-pages-21-1";
    f.run.conclusion = "cancelled";
    const options = { ...f.options, singleRun: { runId: "30", source: f.later } };
    const verify = () => verifyQualifiedArtifact(ids, options);
    const qualify = Object.assign(f.jobs.jobs[0], { started_at: "2026-11-29T00:00:01Z", completed_at: "2026-11-29T00:00:30Z" });
    const admit = { ...qualify, name: "admit", id: 24, steps: [], completed_at: "2026-11-29T00:00:01Z" };
    const upload = Object.assign(qualify.steps[3], { completed_at: "2026-11-29T00:00:29Z" });
    f.jobs.total_count = f.jobs.jobs.push(admit, { ...admit, id: 25, name: "retain", conclusion: "cancelled" });
    expect(verify()).toMatchObject({ recordSha256: f.recordSha256, deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED" });
    for (const interrupted of [admit, qualify, qualify.steps[2], upload, qualify.steps[4]]) {
      interrupted.conclusion = "cancelled";
      expect(verify).toThrow("qualified-verifier");
      interrupted.conclusion = "success";
    }
    for (const completed_at of [null, "2026-11-29T00:00:31Z"]) {
      Object.assign(upload, { completed_at });
      expect(verify).toThrow("cancelled-writer-completion-unverified");
    }
    upload.completed_at = "2026-11-29T00:00:29Z";
    options.invalidations.invalidations.push({ recordSha256: f.recordSha256, reason: "revoked after cancellation" });
    expect(verify).toThrow("record-invalidated");
  });
  it("keeps the completed-success requirement on the original workflow during reuse", () => {
    const f = fixture();
    const verify = () => verifyQualifiedArtifact(ids, { ...f.options, singleRun: { runId: "30", source: f.later } });
    expect(verify().ci.runId).toBe("1");
    for (const conclusion of ["failure", "cancelled"]) {
      f.run.conclusion = conclusion;
      expect(verify).toThrow("untrusted-run");
    }
  });
  it("issues and verifies both canonical issuer generations across policy evolution", async () => {
    const temp = mkdtempSync(join(tmpdir(), "qualified-generations-")); dirs.push(temp);
    const repo = join(temp, "repo"); mkdirSync(repo);
    cpSync("scripts", join(repo, "scripts"), { recursive: true });
    cpSync("package.json", join(repo, "package.json"));
    mkdirSync(join(repo, ".github/workflows"), { recursive: true });
    cpSync(".github/workflows/qualified-artifact.yml", join(repo, ".github/workflows/qualified-artifact.yml"));
    // This fixture exercises verification of legacy records across issuer generations.
    const legacyWorkflow = gunzipSync(Buffer.from("H4sIAAAAAAAC/61V72/bNhD9rr/iFgx1A4xSVvSTgAwLliwr0GWFEyAoisGgqZPFjiIV/rBnJPnfe6QcW3KdAMNiGDZEnu7evXt81LzFEv6U1hoL142sPcytWTm0cBe4krUU3Eujs8zoMgPoglIzi3cBne+fXRP/gV7jWjToSvjScqn/zrIObSudo7ddDBFGe9SeAizyKsvoWQRrUYt13F5YE7oS2gSFuQiFbaCwH+/vYSF9E+Y5LinHTBNsOD2FyRDPBN68gdrYlvu3k86y+5PHyU+j9/JheK5DO0d7DA8PT0EWa3h8jFipF1RMatZZs7DoCLW3AbPsq5mnbihUoYjU9O3boB2jBwjzoH1ginuqkbacx871UQAMdKL8twbFPyZ4SrSUuMIKmsgKbD7BRSZ5KuAKsQn+dfl+G7EiyOX2KQEqYZ+occOxQu4aPug4PqWOnz41etGwCjvKDieDDZqmk84zYbGizJIrAljTL5Eybu0aPYQOrkyF+Vf3TEsOfeiYppiXmor7bBkrR2rfvf++VBwC9DryLDa41W/Um6VyOwSyIu0RjbhdoamVqQg4YWXnXaGM4IoJWRwSYt5SP3sQPmjnuVJAlKEmZoREB1xXNGFrWhnaUflNollqf7dDo0sqyRO8nH664F2+E1kSe1TgZIz9YUhW14KQo4V/oVN8vbJy0XiQG6SMRZrjjB2IJ5B7XU2DHrvCLc4vPw5Uv2cP/7+TX9heK7RK7ZRpIGVtBOmnIuz0NStN8x0NaJd/kIUxfIfMdSjAWVHEA+mKZ14br0cz0hVbKO4cW3DfkAmlM5HHbPlAU69WZRfEUrOvWolUoLkdbG+zH5i7sZWk6DVcJnxwGfFBz8ILY4/e80NvnAqrt8fRjXspjEQfJSHMxr5dEILMdbKLHcuG7InsZrapvVXO0LJQL4eO8enj2efb6YfLP25m13/9fnN7Nr2YTS+uzi+mF9PZ9c3Z1fnZ9LyEo5+P9kzgRcUd4J2WitEAK1MzOmBzqaRfP8fvJ7pL0C7Jb5JzUf4RoXTAOmOHlkXEcrXiazck9D+crbHrhk4ZXjFuvaxp7UXrTXgPXseHNUBXBI+XRs4X8ZoveniFkCwRWgwCpRYqkLM3siLHZLVU+HTBDoJquh76PToRxHMJK2519g0+NvDoswgAAA==", "base64"));
    expect(createHash("sha1").update(`blob ${legacyWorkflow.length}\0`).update(legacyWorkflow).digest("hex"))
      .toBe("28afdd9eed1d88749cf3956233ffdb04f30090a9");
    writeFileSync(join(repo, ".github/workflows/mirror-shift-qualification.yml"), legacyWorkflow);
    const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
    git("init", "-q"); git("config", "user.name", "Fixture"); git("config", "user.email", "fixture@example.invalid");
    git("add", "."); git("commit", "-qm", "issuer A"); const a = git("rev-parse", "HEAD");
    const manifestPath = join(repo, "scripts/historical-evidence-manifest.json");
    const policy = JSON.parse(readFileSync(manifestPath, "utf8")); policy.sharedQualificationPaths.push("scripts/future-ownership.mjs");
    writeFileSync(manifestPath, JSON.stringify(policy)); git("add", "."); git("commit", "-qm", "issuer B adds ownership"); const b = git("rev-parse", "HEAD");
    const records: { ids: { runId: string; attempt: string; artifactId: string }; options: Record<string, unknown>; recordSha256: string }[] = [];
    for (const [i, source] of [a, b].entries()) {
        git("checkout", "-q", source); const tree = git("rev-parse", `${source}^{tree}`);
        const original = join(temp, `candidate-${i}`), payload = join(original, "payload"); mkdirSync(payload, { recursive: true });
        writeFileSync(join(payload, "index.html"), `generation ${i}`); writeFileSync(join(payload, "404.html"), `generation ${i}`);
        const files = inventory(payload);
        writeFileSync(join(original, "manifest.json"), JSON.stringify({ schemaVersion: 1, repository: "chau-hm/view-camera-simulator", sourceCommit: source, sourceTree: tree, buildConfiguration: "vite-pages-v1", basePath: "/view-camera-simulator/", mode: "production", nodeVersion: "v24.3.0", packageLockSha256: "d".repeat(64), buildCommand: "npm run build -- --base=<basePath>", files, contentDigest: contentDigest(files) }));
        const identity = candidateIdentity(original, { sourceCommit: source, sourceTree: tree });
        writeFileSync(join(original, "validation.json"), JSON.stringify({ ...identity, status: "ARTIFACT_VALIDATED", qualification: "RELEASE_QUALIFICATION_PENDING", deployment: "NOT_DEPLOYED" }));
        const zip = join(temp, `candidate-${i}.zip`);
        execFileSync("python3", ["-c", "import os,sys,zipfile\nr,z=sys.argv[1:]\nwith zipfile.ZipFile(z,'w') as a:\n for base,dirs,files in os.walk(r):\n  for f in files:\n   p=os.path.join(base,f);a.write(p,os.path.relpath(p,r))", original, zip]);
        const bytes = readFileSync(zip), runId = String(21 + i), artifactId = String(31 + i);
        const candidate = { status: "RELEASE_PREFLIGHT_VERIFIED", source, tree, artifact: { id: "99", transportSize: bytes.length, transportDigest: `sha256:${hash(bytes)}` }, identity, ci: { runId: "1", attempt: 1 }, producer: { runId: "1", attempt: 1 } };
        const issueScript = `
          import { issueQualifiedArtifact } from './scripts/qualified-artifact-issuer.mjs';
          import { readFileSync } from 'node:fs';
          const candidate = JSON.parse(process.env.TEST_CANDIDATE);
          const { source, tree } = candidate;
          const browser = () => ({ status: 'MIRROR_SHIFT_SUPPLEMENT_EXECUTED', source, tree, reflection: 'EXECUTED', sharedGather: 'EXECUTED', details: { source, tree, reflectionLog: 'passed', gatherLog: 'passed' } });
          const qualify = async (_ids, opts) => { await opts.sourceEra(); return { status: 'RELEASE_HISTORICALLY_QUALIFIED', historicalDecision: 'QUALIFIED_WITH_LEGACY_ARCHIVAL', deploymentAuthorization: 'NOT_GRANTED', deployment: 'NOT_DEPLOYED', candidate }; };
          const issued = await issueQualifiedArtifact([source, '1', '1', '1', '1', '99'], { preflight: async () => candidate, findBrowserEvidence: () => null, browser, qualify, download: () => readFileSync(process.env.TEST_ZIP), tempRoot: process.env.TEST_TEMP });
          console.log(issued.stage);
        `;
        const stage = execFileSync(process.execPath, ["--input-type=module", "-e", issueScript], { cwd: repo, encoding: "utf8", env: { ...process.env, GITHUB_SHA: source, GITHUB_RUN_ID: runId, GITHUB_RUN_ATTEMPT: "1", TEST_CANDIDATE: JSON.stringify(candidate), TEST_ZIP: zip, TEST_TEMP: temp } }).trim();
        const archivePath = join(temp, `issued-${i}.zip`);
        execFileSync("python3", ["-c", "import os,sys,zipfile\nr,z=sys.argv[1:]\nwith zipfile.ZipFile(z,'w') as a:\n for base,dirs,files in os.walk(r):\n  for f in files:\n   p=os.path.join(base,f);a.write(p,os.path.relpath(p,r))", stage, archivePath]);
        const archive = readFileSync(archivePath);
        const run = { id: Number(runId), workflow_id: 55, run_attempt: 1, path: ".github/workflows/qualified-artifact.yml", event: "workflow_dispatch", head_branch: "main", head_sha: source, status: "completed", conclusion: "success", repository: { full_name: "chau-hm/view-camera-simulator" }, head_repository: { full_name: "chau-hm/view-camera-simulator" } };
        const steps = ["Require canonical manual invocation", "Validate and normalize origin", "Qualify exact candidate", "Retain qualified candidate and evidence", "Clean qualification staging"].map((name, j) => ({ name, number: j + 1, status: "completed", conclusion: "success" }));
        const jobs = { total_count: 1, jobs: [{ id: 23, name: "qualify", run_id: Number(runId), run_attempt: 1, head_sha: source, status: "completed", conclusion: "success", steps }] };
        const retained = { id: Number(artifactId), name: `qualified-pages-${runId}-1`, expired: false, expires_at: "2099-01-01T00:00:00Z", digest: `sha256:${hash(archive)}`, size_in_bytes: archive.length, workflow_run: { id: Number(runId), head_sha: source, head_branch: "main", repository_id: 1283640696, head_repository_id: 1283640696 } };
        const options = { api: (path: string) => path.includes("/jobs?") ? jobs : path.includes("/artifacts/") ? retained : path.startsWith("actions/workflows/") ? { id: 55, path: run.path } : run, download: () => archive, canonicalIssuer: (commit: string) => git("rev-list", "--first-parent", b).split("\n").includes(commit) && !!git("rev-parse", `${commit}:${run.path}`), sourceTree: (commit: string) => git("rev-parse", `${commit}^{tree}`), invalidations: { schemaVersion: 1, invalidations: [] } };
        const ids = { runId, attempt: "1", artifactId }; const result = verifyQualifiedArtifact(ids, options);
        records.push({ ids, options, recordSha256: result.recordSha256 });
      }
    for (const record of records) expect(verifyQualifiedArtifact(record.ids, record.options).recordSha256).toBe(record.recordSha256);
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
  it.each([
    ["different CI run", "qualified-verifier-provenance-mismatch"],
    ["different producer attempt", "qualified-verifier-provenance-mismatch"],
    ["skipped gather", "qualified-verifier-record-invalid"],
    ["missing reflection log", "qualified-verifier-browser-evidence-invalid"],
    ["missing historical report", "qualified-verifier-unexpected-entries"],
  ])("rejects %s even with a valid archive digest", (change, reason) => {
    const f = fixture();
    const path = join(f.root, "qualified.json");
    const record = JSON.parse(readFileSync(path, "utf8"));
    if (change === "different CI run") record.ci.runId = "2";
    if (change === "different producer attempt") record.producer.attempt = 2;
    if (change === "skipped gather") record.browserEvidence.sharedGather = "SKIPPED";
    if (change === "missing reflection log") {
      const browserPath = join(f.root, "browser-evidence.json");
      const browser = JSON.parse(readFileSync(browserPath, "utf8"));
      delete browser.reflectionLog;
      const bytes = Buffer.from(JSON.stringify(browser));
      record.browserEvidence.detailsSha256 = hash(bytes);
      writeFileSync(browserPath, bytes);
    }
    if (change === "missing historical report") rmSync(join(f.root, "qualification.json"));
    writeFileSync(path, JSON.stringify(record));
    f.repack();
    expect(() => verifyQualifiedArtifact(ids, f.options)).toThrow(reason);
  });
  it("rejects unsupported contracts and mismatched issuer provenance", () => {
    for (const change of ["repository", "workflow", "workflow-id", "run", "attempt", "failed", "step", "tree", "schema", "evidence", "association"]) {
      const f = fixture();
      if (change === "repository") f.run.repository.full_name = "other/repo";
      if (change === "workflow") f.run.path = ".github/workflows/other.yml";
      if (change === "workflow-id") f.run.workflow_id = 0;
      if (change === "run") f.run.id = 20;
      if (change === "attempt") f.run.run_attempt = 2;
      if (change === "failed") f.run.conclusion = "failure";
      if (change === "step") f.jobs.jobs[0].steps[2].conclusion = "skipped";
      if (change === "association") f.retained.workflow_run.id = 999;
      if (["tree", "schema", "evidence"].includes(change)) {
        const path = join(f.root, "qualified.json"), record = JSON.parse(readFileSync(path, "utf8"));
        if (change === "tree") record.tree = "f".repeat(40);
        if (change === "schema") record.schemaVersion = 2;
        if (change === "evidence") record.historicalEvidenceSha256 = "f".repeat(64);
        writeFileSync(path, JSON.stringify(record)); f.repack();
      }
      expect(() => verifyQualifiedArtifact(ids, f.options), change).toThrow();
    }
  });
  it("rejects untrusted issuer, expired artifact, corrupted transport and noncanonical issuer source", () => {
    for (const kind of ["issuer", "expired", "transport", "code"]) {
      const f = fixture();
      if (kind === "issuer") f.run.head_branch = "feature";
      if (kind === "expired") f.retained.expired = true;
      if (kind === "transport") f.archive[0] ^= 1;
      if (kind === "code") f.options.canonicalIssuer = () => false;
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
    const inspect = ({ runId, attempt, artifactId }: { runId: string; attempt: string; artifactId: string }) => ({ status: "QUALIFIED_ARTIFACT_DISCOVERED", source: runId === "8" ? older : newer, issuerRun: runId, issuerAttempt: Number(attempt), artifactId });
    const verify = (selection: { runId: string; attempt: string; artifactId: string }) => ({ ...inspect(selection), status: "QUALIFIED_ARTIFACT_VERIFIED" });
    expect(listQualifiedArtifacts({ pages, history: [newer, older], inspect, verify }).map((item: { artifactId: string }) => item.artifactId)).toEqual(["6", "5", "4"]);
  });
  it("rejects duplicate inventory and never downgrades past unverified evidence", () => {
    const artifact = { id: 4, name: "qualified-pages-8-1", expired: false };
    expect(() => listQualifiedArtifacts({ pages: [{ total_count: 2, artifacts: [artifact, artifact] }], history: ["a".repeat(40)], inspect: () => ({}), verify: () => ({}) })).toThrow("inventory");
    expect(() => listQualifiedArtifacts({ pages: [{ total_count: 1, artifacts: [artifact] }], history: ["a".repeat(40)], inspect: () => { throw new Error("unverified"); }, verify: () => ({}) })).toThrow("unverified");
  });
  it("isolates revoked records and pins selection before verification", () => {
    const sources = ["c".repeat(40), "b".repeat(40), "a".repeat(40)];
    const pages = [{ total_count: 3, artifacts: sources.map((_, i) => ({ id: i + 1, name: `qualified-pages-${i + 1}-1`, expired: false })) }];
    let inspections = 0, verifications = 0;
    const inspect = ({ artifactId }: { artifactId: string }) => { inspections++; const i = Number(artifactId) - 1; return { source: sources[i], status: i === 1 ? "QUALIFIED_ARTIFACT_REVOKED" : "QUALIFIED_ARTIFACT_DISCOVERED", issuerRun: artifactId, issuerAttempt: 1, artifactId, reason: i === 1 ? "revoked" : undefined }; };
    const verify = (selection: { artifactId: string }) => { verifications++; return { ...inspect(selection), status: "QUALIFIED_ARTIFACT_VERIFIED" }; };
    const selected = listQualifiedArtifacts({ pages, history: sources, inspect, verify, source: sources[2] });
    expect(selected.source).toBe(sources[2]); expect(inspections).toBe(4); expect(verifications).toBe(1);
    expect(listQualifiedArtifacts({ pages, history: sources, inspect, verify, latest: true }).source).toBe(sources[0]);
    expect(() => listQualifiedArtifacts({ pages, history: sources, inspect, verify, source: sources[1] })).toThrow("invalidated");
    expect(listQualifiedArtifacts({ pages, history: sources, inspect, verify }).map((item: { status: string }) => item.status)).toEqual(["QUALIFIED_ARTIFACT_VERIFIED", "QUALIFIED_ARTIFACT_REVOKED", "QUALIFIED_ARTIFACT_VERIFIED"]);
    let calls = 0;
    expect(() => listQualifiedArtifacts({ pages, history: sources, inspect, latest: true, verify: () => { calls++; throw new Error("corrupt selected"); } })).toThrow("corrupt selected");
    expect(calls).toBe(1);
    expect(() => listQualifiedArtifacts({ pages, history: sources, inspect, latest: true, verify: (selection: { artifactId: string }) => ({ ...inspect(selection), status: "QUALIFIED_ARTIFACT_VERIFIED", source: sources[2] }) })).toThrow("identity-changed:source");
    const incomplete = { ...pages[0], artifacts: pages[0].artifacts.slice(0, 2) };
    expect(() => listQualifiedArtifacts({ pages: [incomplete], history: sources, inspect, verify, latest: true })).toThrow("inventory-incomplete");
    expect(() => listQualifiedArtifacts({ pages, history: sources, latest: true, inspect: () => { throw new Error("unknown evidence"); }, verify })).toThrow("unknown evidence");
    const expired = [{ total_count: 4, artifacts: [...pages[0].artifacts, { id: 4, name: "qualified-pages-4-1", expired: true }] }];
    expect(listQualifiedArtifacts({ pages: expired, history: sources, inspect, verify, latest: true }).source).toBe(sources[0]);
  });
  it("inspects real retained archives and verifies only the pinned selection", () => {
    const f = [fixture("A"), fixture("B"), fixture("A")];
    const history = [f[1].source, f[0].source];
    const artifacts = f.map((item, i) => {
      const run = 31 + i, artifact = 41 + i;
      item.run.id = run; item.jobs.jobs[0].run_id = run; item.retained.id = artifact;
      item.retained.name = `qualified-pages-${run}-1`; item.retained.workflow_run.id = run;
      const path = join(item.root, "qualified.json"), record = JSON.parse(readFileSync(path, "utf8")); record.issuer.runId = String(run);
      writeFileSync(path, JSON.stringify(record)); item.repack();
      return { id: artifact, name: item.retained.name, expired: false };
    });
    const revoked = hash(readFileSync(join(f[1].root, "qualified.json")));
    for (const item of f) item.options.invalidations.invalidations.push({ recordSha256: revoked, reason: "explicitly revoked" });
    let downloads = 0;
    const run = (selection: { artifactId: string; runId: string; attempt: string }, inspectionOnly: boolean) => {
      const item = f[Number(selection.artifactId) - 41];
      return verifyQualifiedArtifact(selection, { ...item.options, download: (id: string) => { downloads++; return item.options.download(id); }, inspectionOnly });
    };
    const options = { pages: [{ total_count: 3, artifacts }], history, inspect: (selection: { artifactId: string; runId: string; attempt: string }) => run(selection, true), verify: (selection: { artifactId: string; runId: string; attempt: string }) => run(selection, false) };
    const result = listQualifiedArtifacts({ ...options, latest: true });
    expect(result.source).toBe(f[0].source); expect(downloads).toBe(4);
    downloads = 0;
    expect(listQualifiedArtifacts({ ...options, source: f[0].source }).source).toBe(f[0].source); expect(downloads).toBe(4);
    expect(() => listQualifiedArtifacts({ ...options, source: f[1].source })).toThrow("invalidated");
    expect(listQualifiedArtifacts(options).map((entry: { status: string }) => entry.status)).toContain("QUALIFIED_ARTIFACT_REVOKED");
    const corrupt = { ...options, verify: (selection: { artifactId: string; runId: string; attempt: string }) => { const item = f[Number(selection.artifactId) - 41]; writeFileSync(join(item.root, "candidate/payload/index.html"), "corrupt"); item.repack(); return run(selection, false); } };
    expect(() => listQualifiedArtifacts({ ...corrupt, latest: true })).toThrow();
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
    const gatherLog = ["PASS: Playwright Chromium: ground-glass-dof-stability.spec.ts",
      ...["1308956167", "2216828045", "2706139994"].map((seed) => `Ground Glass seeded stability evidence {"seed":"${seed}","requestId":"fixture"}`)].join("\n");
    const controlsLog = "Ground Glass DOF depth-edge fixture: {}\n1 passed";
    const browser = () => ({ status: "MIRROR_SHIFT_SUPPLEMENT_EXECUTED", source, tree: sourceTree, reflection: "EXECUTED", sharedGather: "EXECUTED", details: { source, tree: sourceTree, reflectionLog: "passed", gatherLog, controlsLog } });
    let called = 0;
    const qualify = async (_ids: string[], options: { sourceEra: () => Promise<unknown> }) => {
      called++; expect(await options.sourceEra()).toMatchObject({ currentOnlyOwnerStatus: "SUPPLEMENT_EXECUTED" });
      return { status: "RELEASE_HISTORICALLY_QUALIFIED", deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED", historicalDecision: "QUALIFIED_WITH_LEGACY_ARCHIVAL", candidate };
    };
    const result = await issueQualifiedArtifact(ids, { preflight: async () => candidate, findBrowserEvidence: () => null, browser, qualify, download: () => bytes, tempRoot: temp });
    expect(called).toBe(1); expect(result.record).toMatchObject({ status: "ARTIFACT_QUALIFIED", source, tree: sourceTree, deploymentAuthorization: "NOT_GRANTED" });
    expect(readFileSync(join(result.stage, "browser-evidence.json"), "utf8")).toContain("passed");
    const reused = { status: "MIRROR_SHIFT_SOURCE_RUN_VERIFIED", source, tree: sourceTree, reflection: "EXECUTED", sharedGather: "EXECUTED", runId: "7", attempt: 1, jobId: "8", details: { source, tree: sourceTree, routeLog: "routing", reflectionLog: "passed", gatherLog, controlsLog } };
    const reuseQualify = async (_ids: string[], options: { sourceEra: () => Promise<unknown> }) => {
      expect(await options.sourceEra()).toMatchObject({ currentOnlyOwnerStatus: "SOURCE_RUN_EXECUTED" });
      return { status: "RELEASE_HISTORICALLY_QUALIFIED", deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED", historicalDecision: "QUALIFIED_WITH_LEGACY_ARCHIVAL", candidate };
    };
    const reuseResult = await issueQualifiedArtifact(ids, { preflight: async () => candidate, findBrowserEvidence: () => reused, browser: () => { throw new Error("unexpected browser execution"); }, qualify: reuseQualify, download: () => bytes, tempRoot: temp });
    expect(reuseResult.record.browserEvidence.status).toBe("MIRROR_SHIFT_SOURCE_RUN_VERIFIED");
    expect(reuseResult.record.issuer.workflow).toBe(".github/workflows/qualified-artifact.yml");
    vi.stubEnv("GITHUB_SHA", source).stubEnv("GITHUB_RUN_ATTEMPT", "1");
    try {
      const options = { issuerWorkflow: singleWorkflow, preflight: async () => candidate, findBrowserEvidence: () => reused, qualify: reuseQualify, download: () => bytes, tempRoot: temp };
      expect((await issueQualifiedArtifact(ids, options)).record.issuer.workflow).toBe(singleWorkflow);
      await expect(issueQualifiedArtifact([source, "1", "1", "2", "1", "99"], options)).rejects.toThrow("single-selection");
      vi.stubEnv("GITHUB_RUN_ATTEMPT", "2");
      await expect(issueQualifiedArtifact(ids, options)).rejects.toThrow("single-selection");
    } finally { vi.unstubAllEnvs(); }
    const partial = { ...reused, sharedGather: "NOT_APPLICABLE_TO_PUSH", details: { ...reused.details, gatherLog: "", controlsLog: "" } };
    const partialBrowser = (_input: unknown, options: { lanes: { reflection: boolean; sharedGather: boolean } }) => {
      expect(options.lanes).toEqual({ reflection: false, sharedGather: true });
      return { status: "MIRROR_SHIFT_SUPPLEMENT_EXECUTED", source, tree: sourceTree, reflection: "NOT_RUN", sharedGather: "EXECUTED", details: { source, tree: sourceTree, reflectionLog: "", gatherLog, controlsLog } };
    };
    const partialQualify = async (_ids: string[], options: { sourceEra: () => Promise<unknown> }) => {
      expect(await options.sourceEra()).toMatchObject({ currentOnlyOwnerStatus: "SOURCE_RUN_AND_SUPPLEMENT" });
      return { status: "RELEASE_HISTORICALLY_QUALIFIED", deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED", historicalDecision: "QUALIFIED_WITH_LEGACY_ARCHIVAL", candidate };
    };
    const partialResult = await issueQualifiedArtifact(ids, { preflight: async () => candidate, findBrowserEvidence: () => partial, browser: partialBrowser, qualify: partialQualify, download: () => bytes, tempRoot: temp });
    expect(partialResult.record.browserEvidence).toMatchObject({ status: "MIRROR_SHIFT_COMBINED_VERIFIED", reflection: "EXECUTED", sharedGather: "EXECUTED" });
    expect(JSON.parse(readFileSync(join(partialResult.stage, "browser-evidence.json"), "utf8")))
      .toMatchObject({ routeLog: "routing", reflectionLog: "passed", gatherLog, controlsLog });
    await expect(issueQualifiedArtifact(ids, { preflight: async () => candidate,
      findBrowserEvidence: () => ({ ...reused, details: { ...reused.details, controlsLog: "" } }),
      browser, qualify, download: () => bytes, tempRoot: temp })).rejects.toThrow(/optical-response-controls/);
    await expect(issueQualifiedArtifact(ids, { preflight: async () => candidate, findBrowserEvidence: () => null, browser: () => { throw new Error("browser failed"); }, qualify, download: () => bytes, tempRoot: temp })).rejects.toThrow("browser failed");
    expect(called).toBe(1);
  });
});
