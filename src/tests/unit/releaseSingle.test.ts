import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { describe, expect, it, vi } from "vitest";
// @ts-expect-error JavaScript helper has no declaration
import { request, currentCI, exactArchive, previous, selectedRelease, recordOutcome } from "../../../scripts/release-single.mjs";
// @ts-expect-error js-yaml ships without type declarations
import { load } from "js-yaml";

const source = "a".repeat(40), proof = "b".repeat(64), archive = "c".repeat(64);
const context = { source, runId: "81" };
const base = { source, previous: "12" };
const fresh = { ...base, mode: "new", run: "3", attempt: "1", artifact: "4" };
const qualified = { ...fresh, mode: "qualified", proof };
const retained = { ...base, mode: "retained", proof, release: "6" };
const rollback = { ...retained, mode: "rollback", run: "7", attempt: "1" };
const repo = "chau-hm/view-camera-simulator";
const tag = `vcs-${source}`;

describe("single release request", () => {
  it("requires an exact tuple for each route, with no implicit fallback", () => {
    for (const req of [fresh, qualified, retained, rollback]) {
      expect(request(req, source)).toMatchObject(req);
      for (const key of Object.keys(req)) expect(() => request({ ...req, [key]: "" }, source)).toThrow();
    }
    for (const req of [{ ...fresh, proof }, { ...qualified, release: "1" }, { ...retained, attempt: "1" },
      { ...rollback, artifact: "88" }, { ...fresh, artifact: "0" }, { ...fresh, mode: "latest" }, { ...retained, proof: "b" }])
      expect(() => request(req, source)).toThrow();
    expect(() => request(fresh, "d".repeat(40))).toThrow("main-advanced");
    expect(request(rollback, "d".repeat(40))).toMatchObject(rollback);
  });

  it("rejects superseded or incomplete current attempts before full preflight", () => {
    const repository = { full_name: repo };
    const run = { id: 3, run_attempt: 1, path: ".github/workflows/pages.yml", workflow_id: 304398257,
      event: "push", status: "completed", conclusion: "success", head_sha: source, head_branch: "main", repository, head_repository: repository };
    currentCI(fresh, (path: string) => { expect(path).toBe("actions/runs/3"); return run; });
    for (const change of [{ run_attempt: 2 }, { head_sha: "f".repeat(40) }, { status: "in_progress" }, { conclusion: "failure" }])
      expect(() => currentCI(fresh, () => ({ ...run, ...change }))).toThrow();
  });

  it("binds the authenticated archive to the request and successful predecessor outputs", () => {
    const issued = { id: "5", record: proof };
    const evidence = { runId: "3", attempt: 1 };
    const result = { descriptor: { source, recordSha256: proof }, content: { ci: evidence, producer: evidence, candidate: { id: "4" } } };
    const prepare = vi.fn(() => result);
    exactArchive(fresh, context, {}, issued, prepare);
    expect(prepare).toHaveBeenCalledWith({ runId: "81", attempt: "1", artifactId: "5" }, expect.anything());
    exactArchive(qualified, context, {}, undefined, prepare);
    expect(prepare).toHaveBeenLastCalledWith({ runId: "3", attempt: "1", artifactId: "4" }, expect.anything());
    for (const bad of [{}, { ...issued, record: archive }]) expect(() => exactArchive(fresh, context, {}, bad, prepare)).toThrow();
    result.content.candidate.id = "9";
    expect(() => exactArchive(fresh, context, {}, issued, prepare)).toThrow("wrong-candidate");
  });

  it("requires prior success for rollback and binds both reused and newly retained bytes", () => {
    const result = { tag, releaseId: "6", tagObjectId: source, descriptorAssetId: "9", archiveAssetId: "10",
      descriptorSha256: proof, archiveSha256: archive, descriptor: { source, tree: source, recordSha256: proof, contentDigest: archive } };
    const prior = vi.fn(), verify = () => result;
    selectedRelease(rollback, context, {}, undefined, verify, prior);
    expect(prior).toHaveBeenCalledWith("7", tag, archive, { attempt: "1", singleRun: context });
    expect(() => selectedRelease(rollback, context, {}, undefined, verify, () => { throw Error("missing metadata"); })).toThrow("metadata");
    selectedRelease(fresh, context, {}, { id: "6", archive, record: proof }, verify);
    expect(() => selectedRelease(fresh, context, {}, { id: "6", archive: proof, record: proof }, verify)).toThrow("changed");
    result.descriptorSha256 = archive;
    expect(() => selectedRelease(retained, context, {}, undefined, verify)).toThrow("changed");
  });
});

describe("publication boundary", () => {
  const url = `https://github.com/${repo}/actions/runs/81/job/73`;
  it("rejects intervening success, competing writers and uncertain outcomes", () => {
    const deployment = { environment: "github-pages", sha: source, id: 12 };
    const entries = [deployment];
    const api = (path: string) => path.startsWith("deployments?") ? entries :
      [{ created_at: "2026-07-20T01:20:30Z", state: path.startsWith("deployments/13/") ? "in_progress" : "success",
        log_url: path.startsWith("deployments/13/") ? url : "previous" }];
    previous(fresh, context, undefined, api);
    entries.unshift({ ...deployment, id: 13 });
    expect(previous(fresh, context, "73", api)).toBe("13");
    expect(() => previous(fresh, context, undefined, api)).toThrow("unresolved");
    deployment.id = 14;
    expect(() => previous(fresh, context, "73", api)).toThrow("intervening");
    entries.unshift({ ...deployment, id: 15 });
    expect(() => previous(fresh, context, "73", api)).toThrow("current-unverified");
  });
  it("associates one successful Pages operation with the deployment and reads the status back once", () => {
    const args = { job: { head_sha: source, run_id: 81, id: 73 }, deployment: "13", approver: "9",
      pin: { releaseId: "6", descriptorSha256: proof }, log: `Created deployment for ${source}, ID: 77` };
    const status = { id: 72, state: "in_progress", log_url: url, description: `verified 6 ${proof} 77 9`, environment: "github-pages" };
    const read = (path: string) => path === "pages/deployments/77" ? { status: "succeed" } : path === "deployments/13/statuses/72" ? status : {};
    const write = vi.fn(() => ({ id: 72 }));
    for (const log of ["", args.log + args.log, args.log.replace(source, "d".repeat(40))])
      expect(() => recordOutcome({ ...args, log }, read, write)).toThrow("ambiguous");
    expect(() => recordOutcome(args, () => ({ status: "deployment_failed" }), write)).toThrow("unverified");
    expect(() => recordOutcome(args, () => { throw Error("Pages timeout"); }, write)).toThrow("timeout");
    expect(write).not.toHaveBeenCalled();
    expect(recordOutcome(args, read, write)).toMatchObject({ deployment: "13", statusId: 72 });
    expect(write).toHaveBeenCalledWith("deployments/13/statuses", expect.objectContaining({ description: status.description, log_url: url }));
    status.description = "wrong";
    expect(() => recordOutcome(args, read, write)).toThrow("readback");
    write.mockClear().mockImplementation(() => { throw Error("unknown outcome"); });
    expect(() => recordOutcome(args, read, write)).toThrow("unknown outcome");
    expect(write).toHaveBeenCalledTimes(1);
  });
  it("keeps a dormant, least-privilege graph with no implicit skipped success", () => {
    const path = ".github/workflows/release-single.yml";
    expect(existsSync(path)).toBe(false);
    const yaml = readFileSync(path + ".disabled", "utf8");
    const { jobs, permissions, on } = load(yaml);
    expect(permissions).toEqual({});
    expect(Object.keys(on)).toEqual(["workflow_dispatch"]);
    expect(Object.keys(jobs)).toEqual(["admit", "qualify", "retain", "prepare", "deploy", "result"]);
    expect(jobs.retain.permissions).toEqual({ actions: "read", contents: "write" });
    for (const name of ["admit", "qualify", "prepare"]) expect(Object.values(jobs[name].permissions).every(v => v === "read")).toBe(true);
    expect(jobs.deploy.permissions).toEqual({ actions: "read", contents: "read", deployments: "write", pages: "write", "id-token": "write" });
    expect(jobs.deploy.environment.name).toBe("github-pages");
    expect(jobs.deploy.concurrency).toEqual({ group: "production-pages-artifact", "cancel-in-progress": false });
    expect(JSON.stringify([jobs.retain, jobs.prepare, jobs.deploy])).not.toMatch(/npm |npx |build |qualifyCandidate/);
    expect(yaml + readFileSync("scripts/release-single.mjs", "utf8")).not.toMatch(/workflow run|\/dispatches|actions\/artifacts\?|--latest|--paginate|continue-on-error/);
    expect(jobs.prepare.needs).toEqual(["admit", "qualify", "retain"]);
    for (const gate of [jobs.admit, jobs.deploy]) expect(gate.if).toContain("vars.ARTIFACT_DEPLOYMENT_ENABLED == 'true'");
    expect(jobs.deploy.if).toContain("needs.prepare.result == 'success'");
    const steps = jobs.deploy.steps.map((step: { name?: string }) => step.name);
    expect(steps.slice(-3)).toEqual(["Deploy approved Pages package", "Verify public index bytes", "Record verified deployment"]);
    expect(jobs.result.if).toBe("always()");
    for (const RESULT of ["success", "failure", "cancelled", "skipped", ""])
      expect(spawnSync("bash", ["-c", jobs.result.steps[0].run], { env: { RESULT } }).status).toBe(RESULT === "success" ? 0 : 1);
  });
});
