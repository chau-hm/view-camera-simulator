import { describe, expect, it } from "vitest";
import cInventory from "./fixtures/cancelled-publication-c.json";
import rejectedEvidence from "./fixtures/rejected-publication-attempt1.json";
// @ts-expect-error JavaScript release functions have no declarations
import { verifyDeploymentAssociation, verifyPreviousPagesOutcome, verifyPriorDeployment } from "../../../scripts/retained-release.mjs";
// @ts-expect-error JavaScript release functions have no declarations
import { previous as releasePrevious, selectedRelease } from "../../../scripts/release-single.mjs";

// Job and step IDs, outcomes, and timestamps are sanitized from hosted C, attempt 1.
// URLs use this repository so these tests never contact the rehearsal repository.
const repository = "chau-hm/view-camera-simulator";
const workflowPath = ".github/workflows/release-single.yml";
const source = "57ec14def2e2e73bd89b7b433bf8dfd58d7cc0d2";
const sourceA = "043ef679515aa2daed4a41c1e36b197a7bcd9676";
const digest = "820c79c69119acd3cfaf7cc8c4720262b34fefbcfc07f8fa863db2687fa816e3";
const descriptor = "59a1750221aa46379dbb3aeaca9c6873eae852463282a382291325671d0bc602";
const tag = `vcs-${source}`, runId = "49104296163", jobId = "151049402020", deploymentId = "8511801686";
const singleRun = { runId: "49110000000", source: "f58e209c5586e54dc31f2192e2d1ecd3e231b93f" };
const logUrl = `https://github.com/${repository}/actions/runs/${runId}/job/${jobId}`;

type Job = typeof cInventory.jobs[number];
type Step = Job["steps"][number];
// Model this repository's PC6 registration for rollback, preserving the original rehearsal ID for incident history.
function fixture(workflowId = 468284778) {
  const inventory = structuredClone(cInventory);
  const job = inventory.jobs.find(j => String(j.id) === jobId)!;
  const run = { id: Number(runId), workflow_id: workflowId, path: workflowPath, run_attempt: 1, head_sha: source,
    head_branch: "main", repository: { full_name: repository }, head_repository: { full_name: repository },
    event: "workflow_dispatch", status: "completed", conclusion: "cancelled" };
  const workflow = { id: run.workflow_id, path: workflowPath };
  const deployment = { id: Number(deploymentId), environment: "github-pages", sha: source, ref: "main", created_at: "2026-12-13T11:32:47Z" };
  const status = (id: number, state: string, created_at: string, description = "") => ({
    id, state, created_at, description, environment: "github-pages", log_url: logUrl, creator: { login: "github-actions[bot]" },
  });
  const binding = status(24693068149, "in_progress", "2026-12-13T11:34:27Z", `verified 480341898 ${descriptor} ${source} 26915666`);
  const final = status(24693070468, "success", "2026-12-13T11:34:31Z");
  const statuses = [final, binding, status(24693048283, "in_progress", "2026-12-13T11:33:55Z")];
  const approvals = [{ state: "approved", user: { id: 26915666 }, environments: [{ id: 30493041118, name: "github-pages" }] }];
  const retained = { status: "RETAINED_RELEASE_VERIFIED", releaseId: "480341898", tag, descriptorSha256: descriptor,
    archiveSha256: "5c7ba754d4e3e6d7a8926c9bbe3cd669db3d505af6738e9dd9341af0e36d915d", tagObjectId: "245e00f85ca1af35c3aca789f4c6122617be8d6d",
    descriptorAssetId: "100", archiveAssetId: "101", descriptor: { source, tree: "e".repeat(40), contentDigest: digest, recordSha256: "a".repeat(64) } };
  const state = { canonical: true, log: `Created deployment for ${source}, ID: ${source}\n`, revoked: false };
  const lookup = (path: string) => {
    switch (path) {
      case `deployments/${deploymentId}`: return deployment;
      case `deployments/${deploymentId}/statuses?per_page=100`: return statuses;
      case "deployments?environment=github-pages&per_page=100": return [deployment];
      case `actions/jobs/${jobId}`: return job;
      case `actions/runs/${runId}/attempts/1`: return run;
      case `actions/runs/${runId}/attempts/1/jobs?per_page=100`: return inventory;
      case `actions/workflows/${workflowId}`: return workflow;
      case `actions/runs/${runId}/approvals`: return approvals;
      default: throw Error(`unexpected metadata read: ${path}`);
    }
  };
  const options = { singleRun, readApi: lookup, readLog: (id: number, step: number) => {
    if (String(id) !== jobId || step !== 6) throw Error("wrong Pages log");
    return state.log;
  }, verify: () => state.revoked ? { ...retained, status: "HISTORICAL_RELEASE_AUTHENTICATED", qualificationRevoked: true } : retained,
  canonical: (candidate: string) => state.canonical && candidate === source,
  invalidations: { schemaVersion: 1, invalidations: [] } };
  const audit = () => verifyDeploymentAssociation(deploymentId, options);
  const previous = () => verifyPreviousPagesOutcome(singleRun.runId, { ...options, beforeApproval: true });
  const prior = () => verifyPriorDeployment(runId, tag, digest, { ...options, attempt: "1", deploymentId, retained });
  const rollback = () => selectedRelease({ mode: "rollback", previous: "8511449364", source, release: retained.releaseId,
    proof: descriptor, run: runId, attempt: "1", prior_deployment: deploymentId }, singleRun, options.invalidations, undefined,
    options.verify, (r: string, t: string, d: string, args: object) => verifyPriorDeployment(r, t, d, { ...options, ...args }));
  return { inventory, job, run, workflow, deployment, statuses, binding, final, approvals, retained, state, options, audit, previous, prior, rollback,
    named: (name: string) => inventory.jobs.find(j => j.name === name)!,
    step: (j: Job, name: string): Step => j.steps.find(s => s.name === name)! };
}
type Fixture = ReturnType<typeof fixture>;

describe("completed publication under a cancelled single-workflow parent", () => {
  it("authenticates C across historical, predecessor and rollback consumers", () => {
    const f = fixture();
    expect(f.audit()).toMatchObject({ deploymentId, runId, jobId, source, tag, releaseId: "480341898", descriptorSha256: descriptor, contentDigest: digest, operation: source, approver: "26915666" });
    expect(f.previous()).toMatchObject({ deploymentId, status: "PREVIOUS_DEPLOYMENT_CONFIRMED" });
    expect(f.prior()).toMatchObject({ status: "PRIOR_DEPLOYMENT_VERIFIED", tag, contentDigest: digest });
    expect(f.rollback().releaseId).toBe("480341898");
  });

  it("allows equal second-level timestamps without changing identity", () => {
    const f = fixture();
    f.job.started_at = f.named("prepare").completed_at;
    f.named("result").started_at = f.job.completed_at;
    expect(f.audit().source).toBe(source);
    expect(f.prior().tag).toBe(tag);
  });

  it("does not poll mutable historical Pages state", () => {
    const f = fixture();
    expect(f.audit().source).toBe(source);
    expect(f.previous().deploymentId).toBe(deploymentId);
    expect(f.prior().tag).toBe(tag);
  });

  it("authenticates revoked history without making it eligible for rollback", () => {
    const f = fixture(); f.state.revoked = true;
    expect(f.audit()).toMatchObject({ source, qualificationRevoked: true });
    expect(f.previous()).toMatchObject({ deploymentId, status: "PREVIOUS_DEPLOYMENT_CONFIRMED" });
    expect(f.rollback).toThrow();
  });

  it("does not confuse C with A even when the public bytes are identical", () => {
    const f = fixture();
    expect(f.audit()).toMatchObject({ source, contentDigest: digest, releaseId: "480341898" });
    f.retained.tag = `vcs-${sourceA}`; f.retained.descriptor.source = sourceA; f.retained.releaseId = "479668362";
    expect(f.audit).toThrow(); expect(f.previous).toThrow(); expect(f.rollback).toThrow();
  });

  it.each<[string, (f: Fixture) => void]>([
    ["an in-progress parent", f => { f.run.status = "in_progress"; }],
    ["a failed parent", f => { f.run.conclusion = "failure"; }],
    ["a cancelled legacy parent", f => { f.run.path = f.workflow.path = ".github/workflows/deploy-production.yml"; }],
    ["a different workflow", f => { f.workflow.path = ".github/workflows/other.yml"; }],
    ["a wrong repository", f => { f.run.repository.full_name = "other/repository"; }],
    ["a wrong head repository", f => { f.run.head_repository.full_name = "other/repository"; }],
    ["a wrong branch", f => { f.run.head_branch = "feature"; }],
    ["a wrong event", f => { f.run.event = "push"; }],
    ["a different attempt", f => { f.run.run_attempt = 2; }],
    ["a noncanonical source", f => { f.state.canonical = false; }],
    ["a truncated inventory", f => { f.inventory.total_count++; }],
    ["duplicate job IDs", f => { f.inventory.jobs[0].id = f.inventory.jobs[1].id; }],
    ["duplicate admission", f => { f.inventory.jobs.push({ ...f.named("admit"), id: 2 }); f.inventory.total_count++; }],
    ["duplicate publication", f => { f.inventory.jobs.push({ ...f.job, id: 3 }); f.inventory.total_count++; }],
    ["a conflicting job run", f => { f.named("prepare").run_id++; }],
    ["a conflicting job attempt", f => { f.named("prepare").run_attempt++; }],
    ["a conflicting job source", f => { f.named("prepare").head_sha = sourceA; }],
    ["an unsupported job", f => { f.inventory.jobs.push({ ...f.named("result"), id: 3, name: "unexpected" }); f.inventory.total_count++; }],
    ["duplicate admission step", f => { const j = f.named("admit"); j.steps.push({ ...f.step(j, "Run node scripts/release-single.mjs admit"), number: 12 }); }],
    ["missing package verification", f => { const j = f.named("prepare"); j.steps.splice(j.steps.indexOf(f.step(j, "Run node scripts/release-single.mjs package")), 1); }],
    ["missing protected recheck", f => { f.job.steps.splice(f.job.steps.indexOf(f.step(f.job, "Run node scripts/release-single.mjs deploy")), 1); }],
    ["unverified result execution", f => { f.named("result").steps[1].conclusion = "failure"; }],
    ["missing result decision", f => { const j = f.named("result"); j.steps.splice(1, 1); }],
    ["skipped result decision", f => { f.named("result").steps[1].conclusion = "skipped"; }],
    ["result step outside its job", f => { f.named("result").steps[1].started_at = "2026-12-13T11:34:29Z"; }],
    ["failed admission", f => { f.named("admit").conclusion = "failure"; }],
    ["failed preparation", f => { f.named("prepare").conclusion = "failure"; }],
    ["skipped preparation", f => { f.named("prepare").conclusion = "skipped"; }],
    ["missing qualification evidence", f => { f.inventory.jobs.splice(f.inventory.jobs.indexOf(f.named("qualify")), 1); f.inventory.total_count--; }],
    ["unsupported qualification success", f => { f.named("qualify").conclusion = "success"; }],
    ["missing retention evidence", f => { f.inventory.jobs.splice(f.inventory.jobs.indexOf(f.named("retain")), 1); f.inventory.total_count--; }],
    ["unsupported retention success", f => { f.named("retain").conclusion = "success"; }],
    ["cancelled publication", f => { f.job.conclusion = "cancelled"; }],
    ["failed publication", f => { f.job.conclusion = "failure"; }],
    ["incomplete deployment", f => { f.step(f.job, "Deploy approved Pages package").status = "in_progress"; }],
    ["incomplete public verification", f => { f.step(f.job, "Verify public index bytes").conclusion = "failure"; }],
    ["incomplete recording", f => { f.step(f.job, "Record verified deployment").conclusion = "failure"; }],
    ["missing result", f => { f.inventory.jobs.splice(f.inventory.jobs.indexOf(f.named("result")), 1); f.inventory.total_count--; }],
    ["failed result", f => { f.named("result").conclusion = "failure"; }],
    ["cancelled result", f => { f.named("result").conclusion = "cancelled"; }],
    ["skipped result", f => { f.named("result").conclusion = "skipped"; }],
    ["missing timestamps", f => { f.named("admit").started_at = ""; }],
    ["invalid timestamps", f => { f.named("prepare").completed_at = "not-a-time"; }],
    ["publication before preparation", f => { f.job.started_at = "2026-12-13T11:32:00Z"; }],
    ["recording before public verification", f => { f.step(f.job, "Record verified deployment").started_at = "2026-12-13T11:34:20Z"; }],
    ["recording after job completion", f => { f.step(f.job, "Record verified deployment").completed_at = "2026-12-13T11:34:31Z"; }],
    ["result before publication completion", f => { f.named("result").started_at = "2026-12-13T11:34:29Z"; }],
    ["missing binding", f => { f.statuses.splice(f.statuses.indexOf(f.binding), 1); }],
    ["duplicate binding", f => { f.statuses.push({ ...f.binding, id: 1, created_at: "2026-12-13T11:34:26Z" }); }],
    ["conflicting binding", f => { f.statuses.push({ ...f.binding, id: 1, created_at: "2026-12-13T11:34:26Z", description: f.binding.description.replace("480341898", "479668362") }); }],
    ["incorrect binding author", f => { f.binding.creator.login = "other"; }],
    ["missing final success", f => { f.statuses.splice(f.statuses.indexOf(f.final), 1); }],
    ["ambiguous status ordering", f => { f.binding.created_at = f.final.created_at; }],
    ["missing operation log", f => { f.state.log = ""; }],
    ["operation substitution", f => { f.binding.description = f.binding.description.replace(source, sourceA); }],
    ["approval mismatch", f => { f.approvals[0].user.id++; }],
    ["Release substitution", f => { f.retained.releaseId = "479668362"; }],
    ["descriptor mismatch", f => { f.retained.descriptorSha256 = "a".repeat(64); }],
    ["corrupt archive", f => { f.options.verify = () => { throw Error("retained-release-asset-corrupt"); }; }],
    ["source substitution with equal payload", f => { f.retained.descriptor.source = sourceA; }],
  ])("fails closed for %s", (_name, change) => {
    const f = fixture(); change(f);
    expect(f.audit).toThrow(); expect(f.previous).toThrow();
    expect(f.rollback).toThrow();
  });
});

// All rejection IDs, timestamps, outcomes, no-runner fields, review, and status
// history originate in the recorded hosted attempt. Only repository names and
// URLs are remapped for this production-reader fixture; the reviewed writer
// blob is injected because the actual rehearsal writer uses a different blob.
function rejectedFixture() {
  const rejected = structuredClone(rejectedEvidence);
  const c = fixture(rejected.run.workflow_id);
  const rejectedSource = rejected.run.head_sha;
  const rejectedRun = String(rejected.run.id), rejectedJob = String(rejected.directJob.id);
  const rejectedDeployment = String(rejected.deployment.id);
  const oldRepo = "chau-hm/vcs-release-rehearsal-c";
  const remap = (value: string) => value.replace(oldRepo, repository);
  for (const run of [rejected.run, rejected.latestRun]) {
    run.repository.full_name = repository;
    run.head_repository.full_name = repository;
  }
  rejected.repository.full_name = repository;
  rejected.directJob.run_url = remap(rejected.directJob.run_url);
  for (const job of rejected.inventory.jobs) job.run_url = remap(job.run_url);
  for (const status of rejected.statuses) {
    status.log_url = remap(status.log_url);
    status.target_url = remap(status.target_url);
  }
  const publication = rejected.inventory.jobs.find(j => String(j.id) === rejectedJob)!;
  const state = { blob: "7ae47b06901b70677b2ac11fce2a193711cef723", canonical: true, protected: false };
  const requests: string[] = [];
  const deploymentInventory: { id: number; sha: string; ref: string; environment: string; created_at: string }[] = [rejected.deployment, c.deployment];
  const own = { id: 8519999991, sha: singleRun.source, environment: "github-pages", ref: "main", created_at: "2026-12-13T16:00:00Z" };
  const ownStatus = [{ id: 2479999991, state: "in_progress", created_at: "2026-12-13T16:00:01Z",
    log_url: `https://github.com/${repository}/actions/runs/${singleRun.runId}/job/151199999991` }];
  // These current-execution objects are fixture-only and do not claim a real
  // protected invocation or publication.
  const lookup = (path: string) => {
    requests.push(path);
    switch (path) {
      case "": return rejected.repository;
      case "environments/github-pages": return rejected.environment;
      case "deployments?environment=github-pages&per_page=100": return state.protected ? [own, ...deploymentInventory] : deploymentInventory;
      case `deployments/${own.id}/statuses?per_page=100`: return ownStatus;
      case `deployments/${rejectedDeployment}/statuses?per_page=100`: return rejected.statuses;
      case `actions/jobs/${rejectedJob}`: return rejected.directJob;
      case `actions/runs/${rejectedRun}`: return rejected.latestRun;
      case `actions/runs/${rejectedRun}/attempts/1`: return rejected.run;
      case `actions/runs/${rejectedRun}/attempts/1/jobs?per_page=100`: return rejected.inventory;
      case `actions/runs/${rejectedRun}/approvals`: return rejected.reviews;
      default: return c.options.readApi(path);
    }
  };
  const options = { ...c.options, readApi: lookup, sourceWorkflowBlob: () => state.blob,
    canonical: (candidate: string) => candidate === rejectedSource ? state.canonical : c.options.canonical(candidate) };
  const previous = () => verifyPreviousPagesOutcome(singleRun.runId, { ...options, beforeApproval: true });
  const protectedPrevious = () => {
    state.protected = true;
    return verifyPreviousPagesOutcome(singleRun.runId, { ...options, currentJob: "151199999991", beforeApproval: false });
  };
  const named = (name: string) => rejected.inventory.jobs.find(j => j.name === name)!;
  return { c, rejected, rejectedSource, rejectedRun, rejectedJob, rejectedDeployment, publication, state, options, requests, previous, protectedPrevious, named, own, ownStatus, deploymentInventory };
}
type RejectedFixture = ReturnType<typeof rejectedFixture>;

describe("authenticated pre-execution owner rejection", () => {
  it("skips the exact rejected attempt, then authenticates C without treating rejection as publication", () => {
    const f = rejectedFixture();
    expect(f.previous()).toMatchObject({ status: "PREVIOUS_DEPLOYMENT_CONFIRMED", deploymentId });
    expect(f.requests).toContain(`actions/runs/${f.rejectedRun}/attempts/1/jobs?per_page=100`);
    expect(f.requests).toContain(`actions/runs/${f.rejectedRun}/approvals`);
    expect(f.requests.some(request => request.startsWith("pages/deployments/"))).toBe(false);
    expect(f.rejected.run.conclusion).toBe("failure");
    expect(f.c.run.conclusion).toBe("cancelled");
    expect(f.c.audit()).toMatchObject({ deploymentId, source, releaseId: "480341898", contentDigest: digest });
    expect(f.rejected.statuses.map(status => status.state)).toEqual(["failure", "waiting", "waiting"]);
    expect(f.rejected.statuses[1].created_at).toBe(f.rejected.statuses[2].created_at);
  });

  it("uses the real retained/rollback predecessor consumer before and after approval", () => {
    const f = rejectedFixture();
    for (const mode of ["retained", "rollback"]) {
      expect(releasePrevious({ mode, previous: deploymentId }, singleRun, undefined, f.options.readApi, f.options)).toBeUndefined();
      f.state.protected = true;
      expect(releasePrevious({ mode, previous: deploymentId }, singleRun, "151199999991", f.options.readApi, f.options)).toBe(String(f.own.id));
      f.state.protected = false;
      expect(() => releasePrevious({ mode, previous: String(f.rejected.deployment.id) }, singleRun, undefined, f.options.readApi, f.options)).toThrow("intervening-deployment");
    }
    expect(f.protectedPrevious()).toMatchObject({ status: "PREVIOUS_DEPLOYMENT_CONFIRMED", deploymentId, currentDeploymentId: String(f.own.id) });
  });

  it("keeps the existing explicit skipped-step path independent of the new rejection evidence", () => {
    const f = rejectedFixture();
    Reflect.set(f.rejected.directJob, "steps", [{ name: "Deploy approved Pages package", status: "completed", conclusion: "skipped" }]);
    f.rejected.directJob.conclusion = "cancelled";
    f.rejected.run.conclusion = "cancelled";
    f.rejected.reviews.length = 0;
    expect(f.previous()).toMatchObject({ status: "PREVIOUS_DEPLOYMENT_CONFIRMED", deploymentId });
    expect(f.requests).not.toContain(`actions/runs/${f.rejectedRun}/approvals`);
  });

  it("does not add exceptional rejection reads to an ordinary successful predecessor", () => {
    const f = fixture(), requests: string[] = [];
    const readApi = (path: string) => { requests.push(path); return f.options.readApi(path); };
    expect(verifyPreviousPagesOutcome(singleRun.runId, { ...f.options, readApi, beforeApproval: true,
      sourceWorkflowBlob: () => { throw Error("unexpected writer blob read"); } })).toMatchObject({ deploymentId });
    expect(requests).not.toContain("");
    expect(requests).not.toContain("environments/github-pages");
  });

  it("does not authenticate C ahead of a newer unresolved incident hidden by a reordered inventory", () => {
    const f = rejectedFixture();
    // The 14:00 incident is newer than C at 11:32, although this malformed
    // GitHub response lists it after C. It must not be bypassed by early return.
    f.deploymentInventory.push({ id: 8513000020, sha: "c".repeat(40), environment: "github-pages", ref: "main", created_at: "2026-12-13T14:00:00Z" });
    expect(f.previous).toThrow();
    expect(() => releasePrevious({ mode: "retained", previous: deploymentId }, singleRun, undefined, f.options.readApi, f.options)).toThrow();
    expect(f.requests).not.toContain(`deployments/${deploymentId}`);
  });

  it("rejects a C-first inventory that hides the newer actual rejection before returning success", () => {
    const f = rejectedFixture();
    f.deploymentInventory.reverse(); // Malformed order: C 11:32, then rejection 15:01.
    expect(f.deploymentInventory.map(entry => entry.id)).toEqual([Number(deploymentId), Number(f.rejectedDeployment)]);
    expect(f.previous).toThrow();
    expect(() => releasePrevious({ mode: "retained", previous: deploymentId }, singleRun, undefined, f.options.readApi, f.options)).toThrow();
    expect(f.requests).not.toContain(`deployments/${deploymentId}/statuses?per_page=100`);
  });

  it.each(["equal timestamps", "missing timestamp", "invalid timestamp", "potentially truncated inventory"])(
    "fails closed when the deployment inventory has %s",
    condition => {
      const f = rejectedFixture();
      if (condition === "equal timestamps") f.c.deployment.created_at = f.rejected.deployment.created_at;
      if (condition === "missing timestamp") Reflect.deleteProperty(f.c.deployment, "created_at");
      if (condition === "invalid timestamp") f.c.deployment.created_at = "not-a-date";
      if (condition === "potentially truncated inventory") {
        for (let index = 0; index < 98; index++) {
          f.deploymentInventory.push({ id: 8600000000 + index, ref: "main", sha: "c".repeat(40), environment: "github-pages",
            created_at: new Date(Date.parse("2026-12-13T11:00:00Z") - index * 1000).toISOString() });
        }
        expect(f.deploymentInventory).toHaveLength(100);
      }
      expect(f.previous).toThrow();
    },
  );

  it.each<[string, (f: RejectedFixture) => void]>([
    ["an in-progress parent", f => { f.rejected.run.status = "in_progress"; }],
    ["a run created after its jobs", f => { f.rejected.run.created_at = "2026-12-13T15:02:00Z"; }],
    ["a run updated before result completion", f => { f.rejected.run.updated_at = "2026-12-13T15:10:57Z"; }],
    ["a cancelled parent", f => { f.rejected.run.conclusion = "cancelled"; }],
    ["a successful parent", f => { f.rejected.run.conclusion = "success"; }],
    ["a legacy parent", f => { f.rejected.run.path = ".github/workflows/retained-release.yml"; }],
    ["a wrong event", f => { f.rejected.run.event = "push"; }],
    ["a wrong branch", f => { f.rejected.run.head_branch = "feature"; }],
    ["an untrusted workflow", f => { f.rejected.run.workflow_id++; }],
    ["an untrusted repository", f => { f.rejected.run.repository.full_name = "other/repository"; }],
    ["an untrusted head repository", f => { f.rejected.run.head_repository.full_name = "other/repository"; }],
    ["a repository owner mismatch", f => { f.rejected.run.repository.owner.id++; }],
    ["a head repository owner mismatch", f => { f.rejected.run.head_repository.owner.id++; }],
    ["a changed authoritative repository owner", f => { f.rejected.repository.owner.id++; }],
    ["a wrong owner login", f => { f.rejected.repository.owner.login = "other"; }],
    ["a noncanonical source", f => { f.state.canonical = false; }],
    ["an unreviewed writer graph", f => { f.state.blob = "f".repeat(40); }],
    ["a later latest run attempt", f => { f.rejected.latestRun.run_attempt = 2; }],
    ["a latest run with a different source", f => { f.rejected.latestRun.head_sha = sourceA; }],
    ["a latest run with a different repository owner", f => { f.rejected.latestRun.repository.owner.id++; }],
    ["a different attempt", f => { f.rejected.directJob.run_attempt = 2; }],
    ["a wrong publication job", f => { f.rejected.directJob.id++; }],
    ["a wrong publication run", f => { f.rejected.directJob.run_id++; }],
    ["a wrong publication source", f => { f.rejected.directJob.head_sha = sourceA; }],
    ["a different publication name", f => { f.rejected.directJob.name = "publish"; }],
    ["a running publication", f => { f.rejected.directJob.status = "in_progress"; }],
    ["a successful publication", f => { f.rejected.directJob.conclusion = "success"; }],
    ["missing steps", f => { Reflect.deleteProperty(f.rejected.directJob, "steps"); }],
    ["null steps", f => { Reflect.set(f.rejected.directJob, "steps", null); }],
    ["non-array steps", f => { Reflect.set(f.rejected.directJob, "steps", {}); }],
    ["a partially executed step", f => { Reflect.set(f.rejected.directJob, "steps", [{ name: "Deploy approved Pages package", status: "completed", conclusion: "failure" }]); }],
    ["a missing runner ID", f => { Reflect.deleteProperty(f.rejected.directJob, "runner_id"); }],
    ["a null runner ID", f => { Reflect.set(f.rejected.directJob, "runner_id", null); }],
    ["an assigned runner ID", f => { f.rejected.directJob.runner_id = 1; }],
    ["a missing runner name", f => { Reflect.deleteProperty(f.rejected.directJob, "runner_name"); }],
    ["a null runner name", f => { Reflect.set(f.rejected.directJob, "runner_name", null); }],
    ["an assigned runner name", f => { f.rejected.directJob.runner_name = "runner"; }],
    ["a missing runner group ID", f => { Reflect.deleteProperty(f.rejected.directJob, "runner_group_id"); }],
    ["a null runner group ID", f => { Reflect.set(f.rejected.directJob, "runner_group_id", null); }],
    ["an assigned runner group ID", f => { f.rejected.directJob.runner_group_id = 1; }],
    ["a missing runner group name", f => { Reflect.deleteProperty(f.rejected.directJob, "runner_group_name"); }],
    ["a null runner group name", f => { Reflect.set(f.rejected.directJob, "runner_group_name", null); }],
    ["an assigned runner group name", f => { f.rejected.directJob.runner_group_name = "group"; }],
    ["a truncated job inventory", f => { f.rejected.inventory.total_count++; }],
    ["a missing job", f => { f.rejected.inventory.jobs.pop(); }],
    ["duplicate job IDs", f => { f.rejected.inventory.jobs[0].id = f.rejected.inventory.jobs[1].id; }],
    ["duplicate publication identity", f => { f.rejected.inventory.jobs[0].name = f.publication.name; }],
    ["a wrong inventory run", f => { f.named("prepare").run_id++; }],
    ["a wrong inventory attempt", f => { f.named("prepare").run_attempt++; }],
    ["a wrong inventory source", f => { f.named("prepare").head_sha = sourceA; }],
    ["a non-terminal inventory job", f => { f.named("admit").status = "in_progress"; }],
    ["a failed admission", f => { f.named("admit").conclusion = "failure"; }],
    ["a failed preparation", f => { f.named("prepare").conclusion = "failure"; }],
    ["a successful qualification", f => { f.named("qualify").conclusion = "success"; }],
    ["a successful retention", f => { f.named("retain").conclusion = "success"; }],
    ["a successful result job", f => { f.named("result").conclusion = "success"; }],
    ["a conflicting publication inventory ID", f => { f.publication.id++; }],
    ["a conflicting publication inventory runner", f => { f.publication.runner_id = 1; }],
    ["an upstream deployment step", f => { const job = f.named("admit"); Reflect.set(job, "steps", [...job.steps, { name: "Deploy approved Pages package" }]); }],
    ["an unavailable rejection review", f => { f.rejected.reviews.length = 0; }],
    ["an approval rather than rejection", f => { f.rejected.reviews[0].state = "approved"; }],
    ["conflicting approval and rejection", f => { f.rejected.reviews.push({ ...f.rejected.reviews[0], state: "approved" }); }],
    ["a different rejecting reviewer", f => { f.rejected.reviews[0].user.id++; }],
    ["a non-user rejecting reviewer", f => { f.rejected.reviews[0].user.type = "Bot"; }],
    ["a missing rejecting reviewer", f => { Reflect.deleteProperty(f.rejected.reviews[0], "user"); }],
    ["a different review environment ID", f => { f.rejected.reviews[0].environments[0].id++; }],
    ["a different review environment name", f => { f.rejected.reviews[0].environments[0].name = "other"; }],
    ["a changed current environment identity", f => { f.rejected.environment.id++; }],
    ["a missing current environment identity", f => { Reflect.deleteProperty(f.rejected.environment, "id"); }],
    ["a missing deployment status", f => { f.rejected.statuses.pop(); }],
    ["a duplicate deployment status ID", f => { f.rejected.statuses[1].id = f.rejected.statuses[0].id; }],
    ["a successful deployment status", f => { f.rejected.statuses[1].state = "success"; }],
    ["a verified publication binding", f => { f.rejected.statuses[1].description = "verified 1 x y 1"; }],
    ["a mismatched status job URL", f => { f.rejected.statuses[1].log_url += "1"; }],
    ["a mismatched final status job URL", f => { f.rejected.statuses[0].log_url += "1"; }],
    ["a mismatched status target URL", f => { f.rejected.statuses[1].target_url += "1"; }],
    ["a mismatched status environment", f => { f.rejected.statuses[1].environment = "other"; }],
    ["ambiguous final status ordering", f => { f.rejected.statuses[1].created_at = f.rejected.statuses[0].created_at; }],
    ["a waiting status after publication completion", f => { f.rejected.statuses[1].created_at = "2026-12-13T15:10:54.500Z"; f.rejected.statuses[0].created_at = "2026-12-13T15:10:55Z"; }],
    ["a final failure after the result job starts", f => { f.rejected.statuses[0].created_at = "2026-12-13T16:10:54Z"; }],
    ["a mismatched deployment source", f => { f.rejected.deployment.sha = sourceA; }],
    ["a mismatched deployment ref", f => { f.rejected.deployment.ref = "other"; }],
    ["a deployment created after its waiting statuses", f => { f.rejected.deployment.created_at = "2026-12-13T15:01:25Z"; }],
    ["missing C binding", f => { f.c.statuses.splice(f.c.statuses.indexOf(f.c.binding), 1); }],
    ["missing C operation log", f => { f.c.state.log = ""; }],
    ["substituting A for C", f => { f.c.retained.releaseId = "479668362"; f.c.retained.descriptor.source = sourceA; }],
    ["a corrupt C retained archive", f => { f.options.verify = () => { throw Error("retained-release-asset-corrupt"); }; }],
  ])("fails closed for %s", (_name, change) => {
    const f = rejectedFixture(); change(f);
    expect(f.previous).toThrow();
  });
});

describe("earlier incident after an authenticated rejection", () => {
  it("blocks ordinary traversal and reconciles only the exact earlier incident", () => {
    const f = rejectedFixture();
    // Fixture-only prior incident. It models an actual possible submission and
    // precedes the real rejection; it is not claimed as hosted evidence.
    const incidentSource = "c".repeat(40), incidentOperation = "d".repeat(40);
    const selectedTag = `vcs-${sourceA}`, selectedDigest = "b".repeat(64);
    const incident = { id: 8513000000, environment: "github-pages", sha: incidentSource, ref: "main", created_at: "2026-12-13T14:00:00Z" };
    const incidentStatus = [{ id: 24700000001, state: "failure", created_at: "2026-12-13T14:01:00Z",
      log_url: `https://github.com/${repository}/actions/runs/49000000001/job/151000000001` }];
    const deploy = { name: "Deploy approved Pages package", number: 7, status: "completed", conclusion: "failure" };
    const incidentJob = { id: 151000000001, name: `Publish ${selectedTag} / ${selectedDigest}`, run_id: 49000000001,
      run_attempt: 2, head_sha: incidentSource, status: "completed", conclusion: "failure", steps: [deploy] };
    const incidentRun = { id: 49000000001, run_attempt: 2, workflow_id: 450692230, head_sha: incidentSource,
      status: "completed", conclusion: "failure", path: ".github/workflows/retained-release.yml", event: "workflow_dispatch",
      head_branch: "main", repository: { full_name: repository }, head_repository: { full_name: repository } };
    const pages = { status: "deployment_failed" };
    const readApi = (path: string) => {
      switch (path) {
        case "deployments?environment=github-pages&per_page=100": return [f.rejected.deployment, incident, f.c.deployment];
        case `deployments/${incident.id}/statuses?per_page=100`: return incidentStatus;
        case `actions/jobs/${incidentJob.id}`: return incidentJob;
        case `actions/runs/${incidentRun.id}/attempts/2`: return incidentRun;
        case `actions/workflows/${incidentRun.workflow_id}`: return { id: incidentRun.workflow_id, path: incidentRun.path };
        case `pages/deployments/${incidentOperation}`: return pages;
        default: return f.options.readApi(path);
      }
    };
    const options = { ...f.options, readApi,
      canonical: (candidate: string) => candidate === incidentSource || f.options.canonical(candidate),
      readLog: (job: number, step: number) => String(job) === String(incidentJob.id)
        ? `Created deployment for ${incidentSource}, ID: ${incidentOperation}` : f.options.readLog(job, step) };
    const recovery = { schemaVersion: 1, deploymentId: String(incident.id), statusId: String(incidentStatus[0].id),
      environmentState: "failure", runId: String(incidentRun.id), attempt: "2", jobId: String(incidentJob.id),
      pagesId: incidentOperation, pagesStatus: "deployment_failed", selectedTag, selectedDigest,
      currentTag: tag, currentReleaseId: f.c.retained.releaseId, currentTagObject: f.c.retained.tagObjectId,
      currentRecord: f.c.retained.descriptor.recordSha256, currentArchive: f.c.retained.archiveSha256,
      currentDigest: f.c.retained.descriptor.contentDigest, reason: "Reconcile the exact earlier incident" };
    const publicProof = { status: "PUBLICATION_VERIFIED", tag, releaseId: recovery.currentReleaseId,
      tagObjectId: recovery.currentTagObject, recordSha256: recovery.currentRecord, archiveSha256: recovery.currentArchive,
      contentDigest: recovery.currentDigest, qualificationRevoked: false };
    const previous = () => verifyPreviousPagesOutcome(singleRun.runId, { ...options, beforeApproval: true });
    const recover = () => verifyPreviousPagesOutcome(singleRun.runId, { ...options, beforeApproval: true,
      recovery, selectedTag, selectedDigest, publicProof });
    expect(previous).toThrow("previous-pages-deployment-unresolved");
    expect(recover()).toMatchObject({ status: "PREVIOUS_DEPLOYMENT_RECONCILED", deploymentId: String(incident.id), priorOutcome: "deployment_failed" });
    pages.status = "deployment_queued";
    expect(recover).toThrow();
    pages.status = "deployment_failed";
    incidentStatus[0].id++;
    expect(recover).toThrow("recovery-incident-changed");
  });
});

describe("single-workflow recording incident behind an authenticated rejection", () => {
  it("requires the exact incident, successful Pages operation and verified public state on both sides of approval", () => {
    const f = rejectedFixture();
    // The intervening rejection is hosted-derived. This earlier incident is a
    // fixture-only model of the accepted future fault experiment, not a claim
    // that any fault or recovery publication has run on GitHub.
    const incidentSource = "c".repeat(40), operation = "d".repeat(40);
    const publishedSource = "12d81d975113b1f1462e887ac971e60e1712788d";
    const publishedTag = `vcs-${publishedSource}`;
    const publishedDigest = "ec56dba95f72379bdb7eae6634f398f0575d1cc1833afcbf4bef71f4239c0aae";
    const selectedTag = tag, selectedDigest = digest;
    const incident = { id: 8513000001, environment: "github-pages", sha: incidentSource, ref: "main", created_at: "2026-12-13T14:00:00Z" };
    const statuses = [{ id: 24700000002, state: "failure", created_at: "2026-12-13T14:01:00Z", environment: "github-pages", description: "",
      log_url: `https://github.com/${repository}/actions/runs/49000000002/job/151000000002` }];
    const steps = ["Deploy approved Pages package", "Verify public index bytes", "Record verified deployment"]
      .map((name, index) => ({ name, number: index + 4, status: "completed", conclusion: index === 2 ? "failure" : "success" }));
    const job = { id: 151000000002, name: `Publish ${publishedTag} / ${publishedDigest}`, run_id: 49000000002, run_attempt: 1,
      head_sha: incidentSource, status: "completed", conclusion: "failure", steps };
    const run = { id: 49000000002, run_attempt: 1, workflow_id: 450692227, head_sha: incidentSource, status: "completed",
      conclusion: "failure", path: workflowPath, event: "workflow_dispatch", head_branch: "main",
      repository: { full_name: repository }, head_repository: { full_name: repository } };
    const pages = { status: "succeed" };
    const readApi = (path: string) => {
      switch (path) {
        case "deployments?environment=github-pages&per_page=100":
          return f.state.protected ? [f.own, f.rejected.deployment, incident, f.c.deployment] : [f.rejected.deployment, incident, f.c.deployment];
        case `deployments/${incident.id}/statuses?per_page=100`: return statuses;
        case `actions/jobs/${job.id}`: return job;
        case `actions/runs/${run.id}/attempts/1`: return run;
        case `pages/deployments/${operation}`: return pages;
        default: return f.options.readApi(path);
      }
    };
    const options = { ...f.options, readApi,
      canonical: (candidate: string) => candidate === incidentSource || f.options.canonical(candidate),
      readLog: (jobId: number, step: number) => String(jobId) === String(job.id)
        ? `Created deployment for ${incidentSource}, ID: ${operation}` : f.options.readLog(jobId, step) };
    const recovery = { schemaVersion: 1, deploymentId: String(incident.id), statusId: String(statuses[0].id), environmentState: "failure",
      runId: String(run.id), attempt: "1", jobId: String(job.id), pagesId: operation, pagesStatus: "succeed", selectedTag, selectedDigest,
      currentTag: publishedTag, currentReleaseId: "479682058", currentTagObject: "e".repeat(40), currentRecord: "a".repeat(64),
      currentArchive: "b".repeat(64), currentDigest: publishedDigest, reason: "Investigate the exact recording failure" };
    const publicProof = { status: "PUBLICATION_VERIFIED", tag: recovery.currentTag, releaseId: recovery.currentReleaseId,
      tagObjectId: recovery.currentTagObject, recordSha256: recovery.currentRecord, archiveSha256: recovery.currentArchive,
      contentDigest: recovery.currentDigest, qualificationRevoked: false };
    const request = { mode: "retained", previous: String(incident.id), recovery };
    const recover = (currentJob?: string) => releasePrevious(request, singleRun, currentJob, readApi,
      { ...options, recovery, selectedTag, selectedDigest, publicProof });
    for (const mode of ["retained", "rollback"]) {
      expect(() => releasePrevious({ mode, previous: deploymentId }, singleRun, undefined, readApi, options)).toThrow("previous-pages-deployment-unresolved");
    }
    expect(recover()).toMatchObject({ status: "PREVIOUS_DEPLOYMENT_RECONCILED", deploymentId: String(incident.id),
      incidentKind: "recording-unverified", bindingId: "absent", priorOutcome: "succeed" });
    f.state.protected = true;
    expect(recover("151199999991")).toMatchObject({ status: "PREVIOUS_DEPLOYMENT_RECONCILED", deploymentId: String(incident.id),
      currentDeploymentId: String(f.own.id), incidentKind: "recording-unverified" });
    for (const status of ["", "unknown", "purging_cdn", "deploying", "deployment_queued"]) {
      pages.status = status;
      expect(() => recover("151199999991")).toThrow("recovery-pages-outcome-unverified");
    }
    pages.status = "succeed";
    steps[1].conclusion = "failure";
    expect(() => recover("151199999991")).toThrow("recovery-step-outcome-unsupported");
    steps[1].conclusion = "success";
    steps[2].status = "in_progress";
    expect(() => recover("151199999991")).toThrow("recovery-job-incomplete");
    steps[2].status = "completed";
    steps[2].conclusion = "success";
    expect(() => recover("151199999991")).toThrow("recovery-step-outcome-unsupported");
    steps[2].conclusion = "failure";
    publicProof.releaseId = "479668362";
    expect(() => recover("151199999991")).toThrow("recovery-public-state-unverified");
    publicProof.releaseId = recovery.currentReleaseId;
    statuses[0].id++;
    expect(() => recover("151199999991")).toThrow("recovery-incident-changed");
    statuses[0].id--;
    job.head_sha = sourceA;
    expect(() => recover("151199999991")).toThrow("recovery-job-unverified");
    job.head_sha = incidentSource;
    const driftedOperation = { ...options, readLog: () => `Created deployment for ${incidentSource}, ID: changed-operation` };
    expect(() => releasePrevious(request, singleRun, "151199999991", readApi,
      { ...driftedOperation, recovery, selectedTag, selectedDigest, publicProof })).toThrow("recovery-pages-association-unverified");
  });
});
