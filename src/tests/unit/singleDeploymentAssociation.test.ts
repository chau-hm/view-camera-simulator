import { describe, expect, it } from "vitest";
// @ts-expect-error JavaScript release functions have no declarations
import { verifyDeploymentAssociation, verifyPreviousPagesOutcome, verifyPriorDeployment } from "../../../scripts/retained-release.mjs";
// @ts-expect-error JavaScript release functions have no declarations
import { recordOutcome, selectedRelease } from "../../../scripts/release-single.mjs";

const repository = "chau-hm/view-camera-simulator";
const workflowPath = ".github/workflows/release-single.yml";
const source = "a".repeat(40), workflowSource = "b".repeat(40), digest = "c".repeat(64);
const tag = "vcs-" + source, operation = "f".repeat(40);
const singleRun = { runId: "99", source: workflowSource };
const environment = "github-pages", logUrl = `https://github.com/${repository}/actions/runs/82/job/83`;
const created = (seconds: number) => `2026-12-09T00:00:${String(seconds).padStart(2, "0")}Z`;
type StatusBody = { state: string; environment: string; description: string; log_url: string };
type Status = StatusBody & { id: number; created_at: string; creator: { login: string } };

function fixture() {
  const deployment = { id: 80, environment, sha: workflowSource, ref: "main", created_at: created(1) };
  const statuses: Status[] = [];
  const makeStatus = (id: number, state: string, seconds: number): Status => ({
    id, state, environment, description: "", log_url: logUrl, created_at: created(seconds), creator: { login: "github-actions[bot]" },
  });
  const run = { id: 82, workflow_id: 468284778, path: workflowPath, run_attempt: 1, head_sha: workflowSource, head_branch: "main",
    repository: { full_name: repository }, head_repository: { full_name: repository }, event: "workflow_dispatch",
    status: "in_progress", conclusion: "", created_at: created(0) };
  const workflow = { id: run.workflow_id, path: workflowPath };
  const job = { id: 83, run_id: 82, run_attempt: 1, head_sha: workflowSource, status: "in_progress", conclusion: "", started_at: created(1), completed_at: "",
    name: `Publish ${tag} / ${digest}`, steps: ["Deploy approved Pages package", "Verify public index bytes", "Record verified deployment"]
      .map((name, index) => ({ name, number: index + 5, status: index === 2 ? "in_progress" : "completed",
        conclusion: index === 2 ? "" : "success", started_at: created(3 + index * 3), completed_at: index === 2 ? "" : created(5 + index * 3) })) };
  const approvals = [{ state: "approved", user: { id: 84 }, environments: [{ id: 89, name: environment }] }];
  const pages = { status: "succeed" };
  const retained = { status: "RETAINED_RELEASE_VERIFIED", releaseId: "85", tag, descriptorSha256: "d".repeat(64),
    archiveSha256: "e".repeat(64), tagObjectId: workflowSource, descriptorAssetId: "86", archiveAssetId: "87",
    descriptor: { source, tree: "e".repeat(40), contentDigest: digest, recordSha256: "a".repeat(64) } };
  const evidence = { log: `Created deployment for ${workflowSource}, ID: ${operation}\n` };
  const lookup = (path: string) => {
    switch (path) {
      case "deployments/80": return deployment;
      case "deployments/80/statuses?per_page=100": return statuses;
      case "deployments/80/statuses/91": return statuses.find(s => s.id === 91);
      case "deployments?environment=github-pages&per_page=100": return [deployment];
      case "actions/jobs/83": return job;
      case "actions/runs/82/attempts/1": return run;
      case "actions/runs/82/attempts/1/jobs?per_page=100": return { total_count: 1, jobs: [job] };
      case `actions/workflows/${workflow.id}`: return workflow;
      case "actions/runs/82/approvals": return approvals;
      case "pages/deployments/" + operation: return pages;
      default: throw Error("unexpected metadata read: " + path);
    }
  };
  const options = { singleRun, readApi: lookup, readLog: (id: number, step: number) => {
    if (String(id) !== "83" || step !== 5) throw Error("wrong step log");
    return evidence.log;
  }, verify: (selectedTag: string) => {
    if (selectedTag !== tag) throw Error("release unavailable");
    return retained;
  }, invalidations: { schemaVersion: 1, invalidations: [] }, canonical: (sha: string) => sha === workflowSource };
  statuses.push(makeStatus(90, "in_progress", 5));
  recordOutcome({ job, deployment: "80", approver: "84", pin: retained, log: evidence.log }, lookup, (path: string, body: StatusBody) => {
    if (path !== "deployments/80/statuses") throw Error("wrong status destination");
    const binding = { ...makeStatus(91, "in_progress", 10), ...body };
    statuses.unshift(binding);
    return binding;
  });
  Object.assign(job.steps[2], { status: "completed", conclusion: "success", completed_at: created(11) });
  Object.assign(job, { status: "completed", conclusion: "success", completed_at: created(12) });
  Object.assign(run, { status: "completed", conclusion: "success" });
  const binding = statuses[0], final = makeStatus(92, "success", 15);
  statuses.unshift(final);
  const audit = () => verifyDeploymentAssociation("80", { ...options, singleRun: undefined });
  const admit = () => verifyPreviousPagesOutcome("99", { ...options, beforeApproval: true });
  const rollback = () => selectedRelease({ mode: "rollback", previous: "88", source, release: "85",
    proof: retained.descriptorSha256, run: "82", attempt: "1", prior_deployment: "80" }, singleRun, options.invalidations, undefined,
    options.verify, (runId: string, tagName: string, content: string, prior: object) =>
      verifyPriorDeployment(runId, tagName, content, { ...options, ...prior }));
  return { audit, admit, rollback, options, deployment, workflow, run, job, statuses, approvals, retained, pages, evidence, binding, final };
}
type Fixture = ReturnType<typeof fixture>;

describe("completed Pages deployment association", () => {
  it("recovers the retained source from the intermediate status after the environment succeeds", () => {
    const f = fixture();
    expect(f.audit()).toMatchObject({ deploymentId: "80", runId: "82", attempt: "1", jobId: "83", workflow: workflowPath,
      statusId: "91", approver: "84", operation, releaseId: "85", descriptorSha256: f.retained.descriptorSha256, tag, source, contentDigest: digest });
    expect(f.admit()).toMatchObject({ deploymentId: "80", status: "PREVIOUS_DEPLOYMENT_CONFIRMED" });
    expect(f.rollback().releaseId).toBe("85");
    f.statuses.unshift({ ...f.final, id: 93, created_at: created(20), state: "inactive" });
    expect(f.audit().source).toBe(source);
    expect(f.rollback().releaseId).toBe("85");
    expect(() => f.admit()).toThrow();
  });

  // R2 deployment 8499002475 retained its binding and success after B became current.
  it.each(["succeed", "purging_cdn", "", "unknown", "absent", "unavailable"])(
    "authenticates recorded success without polling a mutable operation (%s)", status => {
      const f = fixture();
      const read = f.options.readApi;
      const calls: string[] = [];
      f.options.readApi = path => {
        if (path.startsWith("pages/deployments/")) {
          calls.push(path);
          if (status === "unavailable") throw Error("unavailable");
          if (status === "absent") return Object.create(null);
          return { status };
        }
        return read(path);
      };
      expect(f.admit().deploymentId).toBe("80");
      f.statuses.unshift({ ...f.final, id: 93, created_at: created(20), state: "inactive" });
      expect(f.audit()).toMatchObject({ source, operation, releaseId: "85", contentDigest: digest });
      expect(f.rollback()).toBe(f.retained);
      expect(calls).toEqual([]);
    },
  );

  it("distinguishes two publications sharing a workflow SHA and operation identifier", () => {
    const f = fixture();
    const url = logUrl.replace("82/job/83", "182/job/183");
    const second = { ...f.options, readLog: (id: number, step: number) => {
      expect([id, step]).toEqual([183, 5]);
      return f.evidence.log;
    }, readApi: (path: string) => {
      switch (path) {
        case "deployments/180": return { ...f.deployment, id: 180 };
        case "deployments/180/statuses?per_page=100":
          return f.statuses.map(s => ({ ...s, id: s.id + 100, log_url: url }));
        case "actions/jobs/183": return { ...f.job, id: 183, run_id: 182 };
        case "actions/runs/182/attempts/1": return { ...f.run, id: 182 };
        case "actions/runs/182/approvals": return f.approvals;
        default: return f.options.readApi(path);
      }
    } };
    expect(f.audit()).toMatchObject({ jobId: "83", operation, source });
    expect(verifyDeploymentAssociation("180", second)).toMatchObject({
      deploymentId: "180", runId: "182", jobId: "183", statusId: "191", operation, source,
    });
    expect(() => verifyDeploymentAssociation("180", f.options)).toThrow();
  });

  it.each<[string, (f: Fixture) => void]>([
    ["a different Release with identical payload", f => { f.retained.releaseId = "185"; }],
    ["a different source with identical payload", f => { f.retained.descriptor.source = workflowSource; }],
    ["an altered descriptor", f => { f.retained.descriptorSha256 = "f".repeat(64); }],
    ["a missing Release", f => { f.options.verify = () => { throw Error("release unavailable"); }; }],
    ["a changed workflow path", f => { f.workflow.path = ".github/workflows/other.yml"; }],
    ["another repository", f => { f.run.head_repository.full_name = "another/repository"; }],
    ["a different job ID", f => { f.job.id++; }],
    ["a mismatched job link", f => { f.binding.log_url += "0"; }],
    ["a wrong environment", f => { f.deployment.environment = "other"; }],
    ["a missing binding", f => { f.statuses.splice(f.statuses.indexOf(f.binding), 1); }],
    ["duplicate bindings", f => { f.statuses.push({ ...f.binding, id: 94, created_at: created(8) }); }],
    ["conflicting bindings", f => { f.statuses.push({ ...f.binding, id: 94, created_at: created(8), description: f.binding.description.replace("85", "185") }); }],
    ["a timestamp tie", f => { f.binding.created_at = f.final.created_at; }],
    ["an untrusted binding writer", f => { f.binding.creator.login = "another-user"; }],
    ["a failed final job", f => { f.job.conclusion = "failure"; }],
    ["a failed final environment status", f => { f.statuses.unshift({ ...f.final, id: 93, created_at: created(18), state: "failure" }); }],
    ["a missing public verification step", f => { f.job.steps.splice(1, 1); }],
    ["an unsuccessful recording step", f => { f.job.steps[2].conclusion = "failure"; }],
    ["a missing operation log", f => { f.evidence.log = ""; }],
    ["an inconsistent Pages operation", f => { f.binding.description = f.binding.description.replace(operation, "123"); }],
    ["a substituted operation log", f => { f.evidence.log = f.evidence.log.replace(operation, "123"); }],
    ["an incomplete run", f => { f.run.status = "in_progress"; }],
    ["an incomplete job", f => { f.job.status = "in_progress"; }],
    ["a different attempt", f => { f.job.run_attempt++; }],
    ["a failed deployment", f => { f.job.steps[0].conclusion = "failure"; }],
    ["a failed public sample", f => { f.job.steps[1].conclusion = "failure"; }],
    ["an absent final success", f => { f.statuses.shift(); }],
    ["a late binding", f => { f.binding.created_at = created(16); }],
    ["missing approvals", f => { f.approvals.length = 0; }],
    ["a different approval identity", f => { f.approvals[0].user.id++; }],
  ])("rejects %s in the reader and at release admission", (_name, change) => {
    const f = fixture();
    change(f);
    expect(f.audit).toThrow();
    expect(f.admit).toThrow();
  });

  it("requires the binding for single-workflow rollback even with a successful published job", () => {
    const f = fixture();
    f.binding.description = f.binding.description.replace("verified 85 ", "verified 185 ");
    expect(f.rollback).toThrow("deployment-release-mismatch");
  });

  it("rejects a different registration even when the single workflow path matches", () => {
    const f = fixture();
    f.run.workflow_id = f.workflow.id = 81;
    expect(f.rollback).toThrow("prior-deployment-workflow-untrusted");
  });

  it.each([
    ["retained-release", undefined], ["retained-release", "80"],
    ["deploy-production", undefined], ["deploy-production", "80"],
  ])("keeps %s history out of PC6 prior use with deployment %s", (name, deploymentId) => {
    const f = fixture();
    f.run.path = f.workflow.path = `.github/workflows/${name}.yml`;
    f.job.steps.pop();
    const options = { ...f.options, attempt: "1", retained: f.retained };
    expect(verifyPriorDeployment("82", tag, digest, { ...options, singleRun: undefined }).status)
      .toBe("PRIOR_DEPLOYMENT_VERIFIED");
    expect(() => verifyPriorDeployment("82", tag, digest, { ...options, deploymentId }))
      .toThrow("prior-deployment-workflow-untrusted");
    expect(f.rollback).toThrow("prior-deployment-workflow-untrusted");
  });

  it("admits a successful legacy deployment using its original run and job evidence", () => {
    const f = fixture();
    f.run.path = f.workflow.path = ".github/workflows/deploy-production.yml";
    f.statuses.splice(f.statuses.indexOf(f.binding), 1);
    f.job.steps.pop();
    expect(f.admit().deploymentId).toBe("80");
    expect(f.audit()).toMatchObject({ deploymentId: "80", workflow: f.run.path });
  });
});

const inventory = "deployments?environment=github-pages&per_page=100";
type Entry = ReturnType<typeof fixture>["deployment"];

function paged(size: number, skipped = 0, incident = -1) {
  const f = fixture();
  const entries = Array.from({ length: size }, (_, i) => ({
    ...f.deployment, id: i === skipped ? 80 : 1000 + i,
    created_at: new Date(Date.parse(f.deployment.created_at) + (skipped - i) * 1000).toISOString(),
  }));
  const reads: string[] = [];
  const admit = (respond: (page: Entry[], call: number) => unknown = page => page) => {
    const readApi = (path: string) => {
      reads.push(path);
      if (path.startsWith(inventory)) {
        const number = Number(new URLSearchParams(path.split("?")[1]).get("page") ?? 1);
        return respond(structuredClone(entries.slice(100 * (number - 1), 100 * number)), reads.length);
      }
      const match = /^deployments\/(\d+)\/statuses/.exec(path);
      if (match && match[1] !== "80") {
        const i = Number(match[1]);
        return [{ state: i === 1000 + incident ? "in_progress" : "failure", created_at: created(0), log_url: `https://github.com/${repository}/actions/runs/${i}/job/${i}` }];
      }
      const job = /^actions\/jobs\/(1\d{3})$/.exec(path);
      if (job) return { ...f.job, id: Number(job[1]), run_id: Number(job[1]), conclusion: "failure",
        steps: [{ name: "Deploy approved Pages package", status: "completed", conclusion: "skipped" }] };
      const run = /^actions\/runs\/(1\d{3})\/attempts\/1$/.exec(path);
      if (run) return { ...f.run, id: Number(run[1]), conclusion: "failure" };
      return f.options.readApi(path);
    };
    return verifyPreviousPagesOutcome("99", { ...f.options, beforeApproval: true, readApi });
  };
  return { ...f, entries, reads, admit };
}

describe("bounded deployment inventory before predecessor selection", () => {
  it.each([[1, 1], [99, 1], [100, 5], [101, 5], [200, 7], [247, 7], [499, 11], [500, 13]])(
    "authenticates %i records with exactly %i inventory GETs", (size, count) => {
      const f = paged(size);
      expect(f.admit().deploymentId).toBe("80");
      expect(f.reads.filter(path => path.startsWith(inventory))).toHaveLength(count);
      expect(f.reads[count]).toBe("deployments/80/statuses?per_page=100");
    },
  );

  it("rejects any sixth-page record without examining an earlier success", () => {
    const f = paged(501);
    expect(() => f.admit()).toThrow("inventory-limit");
    expect(f.reads).toHaveLength(6);
    expect(f.reads.at(-1)).toBe(inventory + "&page=6");
  });

  it.each<[string, (rows: Entry[]) => void]>([
    ["duplicate within", rows => { rows[2].id = rows[1].id; }],
    ["duplicate across", rows => { rows[100].id = rows[0].id; }],
    ["bad ID", rows => { rows[100].id = 0; }],
    ["malformed SHA", rows => { rows[100].sha = "bad"; }],
    ["missing ref", rows => { Reflect.deleteProperty(rows[100], "ref"); }],
    ["wrong environment", rows => { rows[100].environment = "other"; }],
    ["invalid date", rows => { rows[100].created_at = "2026-02-30T00:00:00Z"; }],
    ["reordered within", rows => { [rows[1], rows[2]] = [rows[2], rows[1]]; }],
    ["reordered across", rows => { [rows[99], rows[100]] = [rows[100], rows[99]]; }],
    ["tie across", rows => { rows[100].created_at = rows[99].created_at.replace(".000Z", "Z"); }],
  ])("blocks %s before status traversal", (_, mutate) => {
    const f = paged(101);
    mutate(f.entries);
    expect(() => f.admit()).toThrow(/inventory-invalid|order-ambiguous/);
    expect(f.reads.every(path => path.startsWith(inventory))).toBe(true);
  });

  it.each<[string, number, (page: Entry[]) => unknown]>([
    ["missing page", 2, () => undefined],
    ["non-array", 2, () => ({})],
    ["oversize page", 2, p => Array(101).fill(p[0])],
    ["transport", 2, () => { throw Error("transport"); }],
    ["short first scan", 2, () => []],
    ["removed terminal record", 4, () => []],
    ["new terminal record", 4, p => [...p, { ...p[0], id: 5000, created_at: "2026-01-01T00:00:00Z" }]],
    ["changed ID", 4, p => [{ ...p[0], id: 5000 }]],
    ["changed SHA", 4, p => [{ ...p[0], sha: source }]],
    ["changed ref", 4, p => [{ ...p[0], ref: "production" }]],
    ["changed creation time", 4, p => [{ ...p[0], created_at: "2026-01-01T00:00:00Z" }]],
    ["different first page", 3, p => p.slice(1)],
    ["last head drift", 5, p => [{ ...p[0], id: 5000 }, ...p.slice(1)]],
  ])("rejects %s during bounded scans", (_, at, change) => {
    const f = paged(101);
    expect(() => f.admit((p, n) => n === at ? change(p) : p)).toThrow(/inventory-(invalid|changed)|transport/);
    expect(f.reads.every(path => path.startsWith(inventory))).toBe(true);
  });

  it("authenticates a publication on page two only after proving every skipped submission", () => {
    const f = paged(101, 100);
    expect(f.admit().deploymentId).toBe("80");
    expect(f.reads).toContain("actions/jobs/1099");
    expect(f.reads).toContain("actions/runs/82/approvals");
  });

  it.each([0, 100])("blocks an unresolved incident at offset %i ahead of valid history", offset => {
    const f = paged(102, 101, offset);
    expect(() => f.admit()).toThrow("unresolved");
    expect(f.reads).not.toContain("deployments/80/statuses?per_page=100");
  });
});
