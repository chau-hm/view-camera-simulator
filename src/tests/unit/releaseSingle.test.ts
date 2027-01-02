import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { describe, expect, it, vi } from "vitest";
// @ts-expect-error JavaScript helper has no declaration
import { request, currentCI, verifyOrdinaryTuple, verifyDirectQualification, verifyMeasurementTransport, verifyRollbackEra, selectionDigest, exactArchive, reconcileSelection, previous, selectedRelease, recordOutcome } from "../../../scripts/release-single.mjs";
// @ts-expect-error js-yaml ships without type declarations
import { load } from "js-yaml";

// @ts-expect-error Enrolled JavaScript authority resolver
import { resolveA2Authority } from "../../../scripts/ground-glass-a2/authority-profile.mjs";

const source = "a".repeat(40), proof = "b".repeat(64), archive = "c".repeat(64);
const context = { source, runId: "81" };
const base = { source, previous: "12" };
const fresh = { ...base, mode: "new", proof, run: "3", attempt: "1", artifact: "4" };
const qualified = { ...fresh, mode: "qualified", proof };
const retained = { ...base, mode: "retained", proof, release: "6" };
const rollback = { ...retained, mode: "rollback", run: "7", attempt: "1", prior_deployment: "8" };
const repo = "chau-hm/view-camera-simulator";
const tag = `vcs-${source}`;

describe("single release request", () => {
  it("requires an exact tuple for each route, with no implicit fallback", () => {
    for (const req of [fresh, qualified, retained, rollback]) {
      expect(request(req, req === rollback ? "d".repeat(40) : source)).toMatchObject(req);
      for (const key of Object.keys(req)) expect(() => request({ ...req, [key]: "" }, req === rollback ? "d".repeat(40) : source)).toThrow();
    }
    for (const req of [{ ...fresh, proof: undefined }, { ...qualified, release: "1" }, { ...retained, attempt: "1" },
      { ...rollback, artifact: "88" }, { ...fresh, artifact: "0" }, { ...fresh, mode: "latest" }, { ...retained, proof: "b" }])
      expect(() => request(req, source)).toThrow();
    for (const ordinary of [fresh, qualified, retained]) expect(() => request(ordinary, "d".repeat(40))).toThrow("main-advanced");
    expect(() => request(rollback, source)).toThrow("rollback-requires-prior-source");
    expect(request(rollback, "d".repeat(40))).toMatchObject(rollback);
  });

  it("requires a canonical prior deployment ID only for rollback", () => {
    const main = "d".repeat(40);
    const missing = { ...retained, mode: "rollback", run: "7", attempt: "1" };
    expect(() => request(missing, main)).toThrow("missing-or-invalid-input");
    for (const prior_deployment of ["", "0", "08", "-1", "8 ", "1".repeat(17), 8, null]) {
      expect(() => request({ ...missing, prior_deployment }, main)).toThrow("missing-or-invalid-input");
    }
    for (const ordinary of [fresh, qualified, retained]) {
      expect(request({ ...ordinary, prior_deployment: "" }, source)).toMatchObject(ordinary);
      expect(() => request({ ...ordinary, prior_deployment: "8" }, source)).toThrow("unexpected-input");
    }
  });

  it("rejects superseded or incomplete current attempts before full preflight", () => {
    const repository = { full_name: repo };
    const run = { id: 3, run_attempt: 1, path: ".github/workflows/pages.yml", workflow_id: 304398257,
      event: "push", status: "completed", conclusion: "success", head_sha: source, head_branch: "main", repository, head_repository: repository };
    currentCI(fresh, (path: string) => { expect(path).toBe("actions/runs/3"); return run; });
    for (const change of [{ run_attempt: 2 }, { head_sha: "f".repeat(40) }, { status: "in_progress" }, { conclusion: "failure" }])
      expect(() => currentCI(fresh, () => ({ ...run, ...change }))).toThrow();
  });

  it("uses the originating push for every ordinary mode even when the request names an issuer or Release", () => {
    const repository = { full_name: repo };
    const run = { id: 3, run_attempt: 1, path: ".github/workflows/pages.yml", workflow_id: 304398257,
      event: "push", status: "completed", conclusion: "success", head_sha: source, head_branch: "main", repository, head_repository: repository };
    const expires = "2099-02-01T00:00:00Z", created = "2026-01-01T00:00:00Z";
    const candidate = { id: "4", transportSize: 13, transportDigest: "sha256:" + proof, createdAt: created, expiresAt: expires };
    const content = { source, candidate, ci: { runId: "3", attempt: 1 }, producer: { runId: "3", attempt: 1, jobId: 7 } };
    const artifact = { id: 4, name: "pages-candidate-3-1", expired: false, expires_at: expires, created_at: created,
      digest: candidate.transportDigest, size_in_bytes: 13, workflow_run: { id: 3, head_sha: source, head_branch: "main",
        repository_id: 1283640696, head_repository_id: 1283640696 } };
    const api = (path: string) => {
      if (path === "actions/artifacts/4") return artifact;
      if (path === "actions/jobs/7") return { ...run, id: 7, name: "ci", run_id: 3, run_attempt: 1 };
      if (path === "actions/runs/3") return run;
      throw Error("unexpected API " + path);
    };
    for (const req of [fresh, { ...qualified, run: "21", artifact: "22" }, retained]) {
      verifyOrdinaryTuple(req, content, api);
      run.run_attempt++;
      expect(() => verifyOrdinaryTuple(req, content, api)).toThrow("Untrusted run");
      run.run_attempt--;
      expect(() => verifyOrdinaryTuple(req, { ...content, producer: { ...content.producer, attempt: 2 } }, api)).toThrow("originating-ci");
      expect(() => verifyOrdinaryTuple(req, { ...content, candidate: { ...candidate, transportSize: 12 } }, api)).toThrow("changed-ci-artifact");
      artifact.expired = true;
      expect(() => verifyOrdinaryTuple(req, content, api)).toThrow("expired");
      artifact.expired = false;
    }
  });

  it("replays the original rollback receipt through the full resolver and releases the run override on denial", async () => {
    const original = { decision: "A2_CURRENT_CANDIDATE_QUALIFIED", runId: 40, attempt: 1, receiptDigest: proof };
    const content = { source, tree: source, a2Qualification: original };
    const profile = { profileId: "v7", source, startsAt: "2026-01-01T00:00:00Z", status: "active" };
    const old = { profileId: "old", source: "d".repeat(40), startsAt: "2025-01-01T00:00:00Z",
      endsAt: profile.startsAt, status: "retired" };
    for (const [profiles, reason] of [
      [[old, old, profile], "registry-invalid"],
      [[old, { ...profile, startsAt: "2026-03-01T00:00:00Z" }], "outside-issuance-window"],
      [[{ ...old, status: "revoked" }, profile], "version-ineligible"],
    ] as const) {
      const replay = vi.fn(() => {
        expect(process.env.A2_QUALIFICATION_RUN_ID).toBe("40");
        return resolveA2Authority({ registry: { activeSource: source, profiles }, dispatchSha: source,
          profileId: reason === "version-ineligible" ? "old" : "v7", issuedAt: "2026-02-01T00:00:00Z" });
      });
      await expect(verifyDirectQualification(content, true, replay)).rejects.toThrow(reason);
      expect(replay).toHaveBeenCalledWith({ source, tree: source, release: true });
      expect(process.env.A2_QUALIFICATION_RUN_ID).toBeUndefined();
    }
    await expect(verifyDirectQualification(content, true, () => ({ ...original, attempt: 2 }))).rejects.toThrow("decision-changed");
    await expect(verifyDirectQualification(content, false, () => ({ ...original, receiptDigest: archive }))).rejects.toThrow("decision-changed");
  });

  it("binds the accepted review index to current content without interpreting a hosted receipt as local", () => {
    const tree = "d".repeat(40);
    const identity = { sourceCommit: source, sourceTree: tree, contentDigest: archive };
    const localReview = { status: "OWNER_ACCEPTED_INDEPENDENT_LOCAL_REVIEW", ownerId: "26915666",
      source, tree, contentDigest: archive, proofSha256: proof };
    const content = { source, tree, recordSha256: archive, localReview, identity };
    const digest = (changes: object) => selectionDigest(fresh, context, {}, undefined, { content: { ...content, ...changes } });
    expect(digest({})).toMatch(/^[a-f0-9]{64}$/);
    for (const change of [{ source: tree }, { tree: source }, { proofSha256: archive }, { contentDigest: proof },
      { ownerId: "7" }, { status: "EXECUTED" }, { runId: "99" }])
      expect(() => digest({ localReview: { ...localReview, ...change } })).toThrow("review-changed");
    expect(() => digest({ localReview: undefined })).toThrow("missing-local-review");
    expect(() => digest({ a2Qualification: { decision: "A2_CURRENT_CANDIDATE_QUALIFIED" } })).toThrow("review-changed");
  });

  it("selects rollback policy by canonical source history and preserves hosted artifact rejection", () => {
    const n = "307676ca7acb7147ba1f859f387f50ec39547801", b = "e18f7b1c09369a6e777110bfbec59854472ca9bf";
    const history = [source, n, b];
    const local = { localReview: { proofSha256: proof } };
    verifyRollbackEra(history, b, {});
    verifyRollbackEra(history, source, local);
    expect(() => verifyRollbackEra(history, b, local)).toThrow("rollback-policy-mismatch");
    expect(() => verifyRollbackEra(history, n, local)).toThrow("rollback-policy-mismatch");
    expect(() => verifyRollbackEra(history, source, {})).toThrow("rollback-policy-mismatch");
    expect(() => verifyRollbackEra([source, b], b, {})).toThrow("rollback-policy-mismatch");
    const decision = { decision: "A2_CURRENT_CANDIDATE_QUALIFIED", runId: 40, attempt: 1, rawArtifactId: 90,
      rawDigest: "sha256:" + proof, authority: { dispatchSha: n } };
    const api = () => ({ total_count: 1, artifacts: [{ name: "a2-raw-40-1", id: 90, digest: decision.rawDigest,
      expired: true, expires_at: "2099-01-01T00:00:00Z", workflow_run: { id: 40, head_sha: n } }] });
    expect(() => verifyMeasurementTransport(decision, api)).toThrow("changed-a2-artifact");
    const result = { status: "RETAINED_RELEASE_VERIFIED", content: { a2Qualification: decision, recordSha256: archive }, descriptor: { issuerRun: "40" } };
    expect(() => selectionDigest(rollback, context, {}, undefined, result)).toThrow("missing-authority-registry");
    expect(selectionDigest(rollback, context, {}, "history", result)).not.toBe(selectionDigest(rollback, context, {}, "changed", result));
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
    const result = { status: "RETAINED_RELEASE_VERIFIED", tag, releaseId: "6", tagObjectId: source, descriptorAssetId: "9", archiveAssetId: "10",
      descriptorSha256: proof, archiveSha256: archive, descriptor: { source, tree: source, recordSha256: proof, contentDigest: archive } };
    const prior = vi.fn(), verify = () => result;
    selectedRelease(rollback, context, {}, undefined, verify, prior);
    expect(prior).toHaveBeenCalledWith("7", tag, archive, { attempt: "1", singleRun: context, retained: result, deploymentId: "8" });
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
    const deployment = { environment: "github-pages", sha: source, id: 12, ref: "main", created_at: "2026-07-20T01:20:00Z" };
    const entries = [deployment];
    const repoRef = { full_name: repo };
    const api = (path: string) => path === "actions/jobs/6" ? { id: 6, run_id: 5, run_attempt: 1, status: "completed", conclusion: "success", head_sha: source }
      : path === "actions/runs/5/attempts/1" ? { id: 5, run_attempt: 1, status: "completed", conclusion: "success", head_sha: source,
        path: ".github/workflows/deploy-production.yml", event: "workflow_dispatch", head_branch: "main", repository: repoRef, head_repository: repoRef }
      : path.startsWith("deployments?") ? entries :
      [{ created_at: "2026-07-20T01:20:30Z", state: path.startsWith("deployments/13/") ? "in_progress" : "success",
        log_url: path.startsWith("deployments/13/") ? url : `https://github.com/${repo}/actions/runs/5/job/6` }];
    previous(fresh, context, undefined, api, { canonical: (s: string) => s === source });
    entries.unshift({ ...deployment, id: 13, created_at: "2026-07-20T01:20:20Z" });
    expect(previous(fresh, context, "73", api, { canonical: (s: string) => s === source })).toBe("13");
    expect(() => previous(fresh, context, undefined, api, { canonical: (s: string) => s === source })).toThrow("unresolved");
    deployment.id = 14;
    expect(() => previous(fresh, context, "73", api, { canonical: (s: string) => s === source })).toThrow("intervening");
    entries.unshift({ ...deployment, id: 15, created_at: "2026-07-20T01:20:25Z" });
    expect(() => previous(fresh, context, "73", api, { canonical: (s: string) => s === source })).toThrow("current-unverified");
  });
  it("associates one successful Pages operation with the deployment and reads the status back once", () => {
    const args = { job: { head_sha: source, run_id: 81, id: 73 }, deployment: "13", approver: "9",
      pin: { releaseId: "6", descriptorSha256: proof }, log: `Created deployment for ${source}, ID: 77` };
    const status = { id: 72, state: "in_progress", log_url: url, description: `verified 6 ${proof} 77 9`, environment: "github-pages" };
    const read = (path: string) => path === "pages/deployments/77" ? { status: "succeed" } : path === "deployments/13/statuses/72" ? status : {};
    const write = vi.fn(() => ({ id: 72 }));
    for (const log of ["", args.log + args.log, args.log.replace(source, "d".repeat(40))])
      expect(() => recordOutcome({ ...args, log }, read, write)).toThrow("ambiguous");
    for (const status of ["purging_cdn", "", "unknown", "deployment_failed", undefined]) {
      expect(() => recordOutcome(args, () => ({ status }), write)).toThrow("unverified");
      expect(write).not.toHaveBeenCalled();
    }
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
  it("keeps a manual, least-privilege graph with no implicit skipped success", () => {
    const path = ".github/workflows/release-single.yml";
    expect(existsSync(path + ".disabled")).toBe(false);
    const yaml = readFileSync(path, "utf8");
    const { jobs, permissions, on, env } = load(yaml);
    expect(permissions).toEqual({});
    expect(Object.keys(on)).toEqual(["workflow_dispatch"]);
    expect(Object.keys(jobs)).toEqual(["admit", "qualify", "retain", "prepare", "deploy", "result"]);
    expect(jobs.retain.permissions).toEqual({ actions: "read", contents: "write" });
    for (const name of ["admit", "qualify", "prepare"]) expect(Object.values(jobs[name].permissions).every(v => v === "read")).toBe(true);
    const qualify = jobs.qualify.steps.find((step: { name?: string }) => step.name === "Qualify exact candidate");
    expect(env.A2_AUTHORITY_REGISTRY).toBe('${{ vars.A2_AUTHORITY_REGISTRY }}');
    expect(jobs.admit.if).toContain("github.actor_id == '26915666'");
    expect(jobs.admit.if).toContain("github.triggering_actor == 'chau-hm'");
    expect(JSON.stringify(jobs.qualify)).not.toMatch(/npm ci|playwright install/);
    expect(qualify.env.ADMITTED_SELECTION).toBe('${{ needs.admit.outputs.selection }}');
    for (const job of [jobs.retain, jobs.prepare, jobs.deploy]) {
      expect(job.needs).toEqual(expect.arrayContaining(["admit", "qualify"]));
      expect(job.env.ADMITTED_SELECTION).toBe('${{ needs.admit.outputs.selection }}');
      expect(job.env.QUALIFIED_SELECTION).toBe('${{ needs.qualify.outputs.selection }}');
      expect(job.env.ISSUED_ARCHIVE).toBe('${{ needs.qualify.outputs.archive }}');
    }
    for (const variable of ["A2_HISTORICAL_RELEASE_ASSET_ID", "A2_HISTORICAL_EVIDENCE_ARTIFACT_ID"]) {
      expect(jobs.admit.steps.at(-1).env[variable]).toBe('${{ vars.' + variable + ' }}');
      expect(qualify.env[variable]).toBeUndefined();
    }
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

describe("recovery through the retained release request", () => {
  it("checks the exact incident, terminal operation and current public sample on both sides of approval", async () => {
    const repoRef = { full_name: repo };
    const state = { state: "failure", id: 34, created_at: "2026-10-03T00:00:02Z", environment: "github-pages", log_url: `https://github.com/${repo}/actions/runs/28/job/29` };
    const failed = { id: 12, sha: source, environment: state.environment, ref: "main", created_at: "2026-10-03T00:00:00Z" };
    const current = { ...failed, id: 13, created_at: "2026-10-04T00:00:00Z" };
    const own = { ...state, id: 35, created_at: current.created_at, state: "in_progress", log_url: `https://github.com/${repo}/actions/runs/81/job/73` };
    const steps = ["Deploy approved Pages package", "Verify public index bytes", "Record verified deployment"]
      .map((name, i) => ({ name, number: i + 4, status: "completed", conclusion: i === 2 ? "failure" : "success" }));
    const job = { id: 29, run_id: 28, run_attempt: 1, head_sha: source, status: "completed", conclusion: "failure", name: `Publish ${tag} / ${archive}`, steps };
    const run = { id: 28, run_attempt: 1, workflow_id: 20, event: "workflow_dispatch", head_sha: source, head_branch: "main",
      repository: repoRef, head_repository: repoRef, path: ".github/workflows/release-single.yml", status: "completed", conclusion: "failure" };
    const index = '<link href="assets/b-abcdef.css"><script src="assets/a-abcdef.js"></script>';
    const { createHash } = await import("node:crypto");
    const bytes = (path: string) => path.endsWith(".js") ? "a" : path.endsWith(".css") ? "b" : index;
    const observation = { files: ["index.html", "assets/a-abcdef.js", "assets/b-abcdef.css"].map(path =>
      ({ path, size: bytes(path).length, sha256: createHash("sha256").update(bytes(path)).digest("hex") })) };
    const incident = { schemaVersion: 1, deploymentId: "12", statusId: "34", environmentState: "failure", runId: "28", attempt: "1",
      jobId: "29", pagesId: "77", pagesStatus: "succeed", selectedTag: tag, selectedDigest: archive, reason: "Investigated failed recording", observation };
    const req = request({ ...retained, recovery: JSON.stringify(incident) }, source);
    const release = { status: "RETAINED_RELEASE_VERIFIED", tag, releaseId: "6", descriptorSha256: proof, descriptor: { source, contentDigest: archive } };
    const statuses = [{ ...state, description: "", creator: { login: "github-actions[bot]" } }];
    const entries = [failed];
    const page = { status: "succeed" };
    const api = (path: string) => {
      if (path === "deployments?environment=github-pages&per_page=100") return entries;
      if (path === "deployments/12/statuses?per_page=100") return statuses;
      if (path === "deployments/13/statuses?per_page=100") return [own];
      if (path === "actions/jobs/29") return job;
      if (path === "actions/runs/28/attempts/1") return run;
      if (path === "actions/workflows/20") return { id: 20, path: run.path };
      if (path === "pages/deployments/77") return page;
      if (path === "actions/runs/28/approvals") return [{ state: "approved", user: { id: 9 }, environments: [{ id: 42, name: "github-pages" }] }];
      throw Error(`Unexpected endpoint ${path}`);
    };
    // @ts-expect-error JavaScript module has no declaration
    const { verifyRecoveryPublicState } = await import("../../../scripts/retained-release-workflow.mjs");
    // @ts-expect-error JavaScript module has no declaration
    const { verifyPublishedPages } = await import("../../../scripts/verify-published-pages.mjs");
    let stalePublic = false;
    const opts = { api, verify: () => release, readLog: () => `Created deployment for ${source}, ID: 77`,
      canonical: (s: string) => s === source, prove: (r: unknown) => verifyRecoveryPublicState(r, {
        checkPublic: (manifest: unknown, options: object) => verifyPublishedPages(manifest, { ...options, attempts: 1,
          request: (url: URL) => new Response(stalePublic ? "changed" : bytes(url.pathname)) }),
      }) };
    const check = (jobId?: string) => reconcileSelection(req, release, context, jobId, opts);
    for (const plain of [retained, rollback]) await expect(reconcileSelection(plain, release, context, undefined, opts)).rejects.toThrow("unresolved");
    const inventory = "deployments?environment=github-pages&per_page=100";
    const history = Array.from({ length: 100 }, (_, i) => ({ ...failed, id: 1000 + i,
      created_at: new Date(Date.parse(failed.created_at) - 1000 * (i + 1)).toISOString() }));
    const paged = (scenario: string) => {
      let tailReads = 0;
      return reconcileSelection(req, release, context, undefined, { ...opts, api: (path: string) => {
        if (path === inventory) return [failed, ...history.slice(0, 99)];
        if (path === inventory + "&page=2") {
          if (scenario === "missing") throw Error("page unavailable");
          if (++tailReads === 2 && scenario === "drift") return [];
          return history.slice(99);
        }
        return api(path);
      } });
    };
    await expect(paged("missing")).rejects.toThrow("page unavailable");
    await expect(paged("drift")).rejects.toThrow("inventory-changed");
    const before = await check();
    await expect(paged("stable")).resolves.toEqual(before);
    expect(before.incident).toMatchObject({ incidentKind: "recording-unverified", bindingId: "absent", statusId: "34" });
    expect(before.deployment).toBeUndefined();
    entries.unshift(current);
    expect(await check("73")).toMatchObject({ deployment: "13", evidence: before.evidence });
    stalePublic = true; await expect(check("73")).rejects.toThrow("public-content-mismatch"); stalePublic = false;
    state.id = 36; statuses[0].id = 36; await expect(check("73")).rejects.toThrow("incident-changed"); statuses[0].id = 34;
    await expect(reconcileSelection(req, { ...release, descriptorSha256: archive }, context, "73", opts)).rejects.toThrow("release-mismatch");
    const saved = { ...statuses[0], id: 32, state: "in_progress", description: `verified 6 ${proof} 77 9`, created_at: "2026-10-03T00:00:01Z" };
    statuses.push(saved);
    for (const status of ["purging_cdn", "", "unknown"]) {
      page.status = status;
      await expect(check("73")).rejects.toThrow("pages-outcome-unverified");
    }
    page.status = "succeed";
    const found = await check("73");
    expect(found.incident.bindingId).toBe("32"); expect(found.evidence).not.toBe(before.evidence);
    saved.description = `verified 6 ${archive} 77 9`; await expect(check("73")).rejects.toThrow("release-mismatch");
    statuses.pop(); steps[1].conclusion = "failure"; steps[2].conclusion = "skipped";
    expect((await check("73")).incident.incidentKind).toBe("public-verification-incomplete");
    steps[0].conclusion = "cancelled"; steps[1].conclusion = "skipped"; job.conclusion = "cancelled"; run.conclusion = "cancelled";
    page.status = "deploying"; await expect(check("73")).rejects.toThrow("pages-outcome-unverified");
    page.status = "succeed"; expect((await check("73")).incident.incidentKind).toBe("operation-succeeded-after-interruption");
    page.status = "deployment_failed"; req.recovery.pagesStatus = page.status;
    expect((await check("73")).incident.incidentKind).toBe("terminal-deployment-failure");
    await expect(reconcileSelection(req, release, context, "73", { ...opts, readLog: () => "" })).rejects.toThrow("association-unverified");
  });
});
