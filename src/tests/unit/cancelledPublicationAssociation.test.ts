import { describe, expect, it } from "vitest";
import cInventory from "./fixtures/cancelled-publication-c.json";
// @ts-expect-error JavaScript release functions have no declarations
import { verifyDeploymentAssociation, verifyPreviousPagesOutcome, verifyPriorDeployment } from "../../../scripts/retained-release.mjs";
// @ts-expect-error JavaScript release functions have no declarations
import { selectedRelease } from "../../../scripts/release-single.mjs";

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
function fixture() {
  const inventory = structuredClone(cInventory);
  const job = inventory.jobs.find(j => String(j.id) === jobId)!;
  const run = { id: Number(runId), workflow_id: 450692227, path: workflowPath, run_attempt: 1, head_sha: source,
    head_branch: "main", repository: { full_name: repository }, head_repository: { full_name: repository },
    event: "workflow_dispatch", status: "completed", conclusion: "cancelled" };
  const workflow = { id: run.workflow_id, path: workflowPath };
  const deployment = { id: Number(deploymentId), environment: "github-pages", sha: source, created_at: "2026-12-13T11:32:47Z" };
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
      case "actions/workflows/450692227": return workflow;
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
