import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
// @ts-expect-error JavaScript dependency without declarations
import { load } from "js-yaml";
import { describe, expect, it, vi } from "vitest";
// @ts-expect-error Plain JavaScript CI entry point.
import { eventCandidate, requireA2, originalEvent, verifyPriorMeasurement } from "../../../scripts/require-a2-qualification.mjs";

// @ts-expect-error JavaScript CI metadata reader
import { a2ConsumerPolicy, pagesRun, reviewedMerge, selectA2Run, uniqueJson } from "../../../scripts/release-run-identity.mjs";

const commit = "a".repeat(40), base = "b".repeat(40), feature = "c".repeat(40), tree = "d".repeat(40);
const ref = "refs/heads/production";
const push = { eventName: "push", ref, commit, event: { after: commit, ref } };
const proof = { promotedSourceSha: base, sourceTreeSha: tree, destinationTreeSha: tree,
  eventAfterSha: commit, sourceIsVerifiedMainAncestor: true };

describe("A2 exact event selection", () => {
  it.each(["refs/heads/main", "refs/heads/feature/scene"])("uses the pushed SHA on %s", (ref) => {
    const input = { ...push, ref, event: { after: commit, ref }, report: { releaseProof: proof } };
    expect(eventCandidate(input)).toEqual({ source: commit });
    expect(() => eventCandidate({ ...input, commit: feature })).toThrow("push-mismatch");
  });
  it("binds the PR merge to both event parents in order", () => {
    const event = { pull_request: { base: { sha: base }, head: { sha: feature } } };
    expect(eventCandidate({ eventName: "pull_request", commit, event })).toEqual({ source: commit, base, feature });
    expect(() => eventCandidate({ eventName: "pull_request", commit, event: {} })).toThrow("parents-unavailable");
  });
  it("selects only the promoted source from the verified production event", () => {
    expect(eventCandidate({ ...push, report: { releaseProof: proof } })).toEqual({ source: base, tree, release: true });
    for (const mutation of [{ eventAfterSha: base }, { sourceIsVerifiedMainAncestor: false },
      { destinationTreeSha: feature }, { promotedSourceSha: "" }]) {
      expect(() => eventCandidate({ ...push, report: { releaseProof: { ...proof, ...mutation } } })).toThrow("release-proof");
    }
    expect(() => eventCandidate(push)).toThrow("release-proof");
  });
  it("never exempts an ordinary source from the registry requirement", async () => {
    const source = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    vi.stubEnv("A2_AUTHORITY_REGISTRY", "");
    try {
      await expect(requireA2({ source })).rejects.toThrow("authority-unconfigured");
      await expect(requireA2({ source, release: true, tree })).rejects.toThrow("source-mismatch");
    } finally { vi.unstubAllEnvs(); }
  });
});

type Step = { name?: string; run?: string; env?: Record<string, string>; if?: string };
type Job = { steps?: Step[]; if?: string; permissions?: Record<string, string> };
function workflow(name: string) {
  return (load(readFileSync(".github/workflows/" + name + ".yml", "utf8")) as { jobs: Record<string, Job> }).jobs;
}

it("keeps source admission on deduplicated pushes and wires both release callers", () => {
  const historical = workflow("pages")["historical-qualification"]!;
  expect(historical.if).not.toContain("covered-by-pr");
  expect(historical.if).toContain("no-commit");
  expect(historical.permissions?.actions).toBe("read");
  for (const [name, command] of [["historical-qualification", "require-a2-qualification.mjs"],
    ["release-preparation", "release-preparation.mjs prepare"], ["qualified-artifact", "qualified-artifact-issuer.mjs"]] as const) {
    const steps = Object.values(workflow(name)).flatMap(job => job.steps ?? []);
    const gate = steps.find(step => step.run?.trimEnd().endsWith("node scripts/" + command));
    if (name === "historical-qualification") {
      const caller = execFileSync("git", ["hash-object", "--no-filters", "scripts/require-a2-qualification.mjs"], { encoding: "utf8" }).trim();
      expect(gate?.run).toContain('test "$(git hash-object --no-filters scripts/require-a2-qualification.mjs)" = "' + caller + '"');
      expect(gate?.if).toBe("github.event_name == 'pull_request' || github.event_name == 'push'");
    }
    expect(gate?.env?.GH_TOKEN).toBe("${{ github.token }}");
    for (const key of ["A2_AUTHORITY_REGISTRY", "A2_HISTORICAL_RELEASE_ASSET_ID", "A2_HISTORICAL_EVIDENCE_ARTIFACT_ID"]) {
      expect(gate?.env?.[key]).toBe("${{ vars." + key + " }}");
    }
  }
});

const repo = { id: 1283640696, full_name: "chau-hm/view-camera-simulator" };
const branch = "feature/focus/angle";
const pull = { number: 42, state: "open", base: { repo, sha: base, ref: "main" }, head: { repo, sha: feature, ref: branch } };
const prEvent = { repository: repo, number: 42, action: "synchronize", pull_request: pull };
const candidate = { source: commit, tree, parents: [base, feature] };
const projection = (event: object, ref: string, name = "push", selected = candidate) => originalEvent({
  GITHUB_REPOSITORY: repo.full_name, GITHUB_REPOSITORY_ID: String(repo.id), GITHUB_EVENT_NAME: name,
  GITHUB_RUN_ID: "23", GITHUB_RUN_ATTEMPT: "2", GITHUB_SHA: commit, GITHUB_REF: ref,
  GITHUB_WORKFLOW_REF: repo.full_name + "/.github/workflows/pages.yml@" + ref, GITHUB_WORKFLOW_SHA: commit,
}, Buffer.from(JSON.stringify(event, null, 3)), selected);

describe("original Pages events under the proposed consumer", () => {
  const pushed = { repository: repo, ref: "refs/heads/" + branch, created: false, deleted: false,
    forced: false, before: feature, after: commit, extra: { allowed: true } };
  const merged = { ...pushed, before: base, ref: "refs/heads/main" };
  const prRef = "refs/pull/42/merge";
  it("does not activate from an environment or arbitrary descriptor", () => {
    vi.stubEnv("A2_AUTHORITY_REGISTRY", JSON.stringify({ applicability: { version: "a2-applicability-v1" } }));
    try { expect(() => a2ConsumerPolicy()).toThrow("policy-era-mismatch"); } finally { vi.unstubAllEnvs(); }
  });
  it("parses real JSON without accepting nested or escaped duplicate keys", () => {
    expect(uniqueJson(' { "x": [ {"a":1}, {"a":2} ] }')).toEqual({ x: [{ a: 1 }, { a: 2 }] });
    expect(() => uniqueJson('{"p":{"a":1,"\\u0061":2}}')).toThrow("duplicate-key");
    expect(() => uniqueJson('{"a":')).toThrow();
  });
  it("projects feature creation and later pushes with no future PR, approval or F", () => {
    for (const change of [{ created: true, before: "0".repeat(40) }, { before: feature }]) {
      expect(projection({ ...pushed, ...change }, pushed.ref, "push", { ...candidate, parents: [feature] }))
        .toMatchObject({ role: "H", branch, ...change });
    }
    expect(projection(prEvent, prRef, "pull_request")).toMatchObject({ role: "M", base, head: feature });
    expect(projection(merged, merged.ref)).toMatchObject({ role: "F", before: base, after: commit });
  });
  it.each([{ forced: true }, { deleted: true }, { created: true }, { after: base }, { before: "0".repeat(40) },
    { repository: { ...repo, id: 1 } }, { ref: "refs/heads/main" }, { ref: "refs/heads/../main" },
    { ref: "refs/tags/dev" }, { ref: "refs/heads/production" }])("denies unsupported feature %j", change => {
    const event = { ...pushed, ...change };
    expect(() => projection(event, event.ref)).toThrow();
  });
  it("uses the checked-out integration when synchronize still reports the previous merge", () => {
    const event = { ...prEvent, before: base, after: feature, pull_request: { ...pull, merge_commit_sha: tree } };
    expect(projection(event, prRef, "pull_request")).toMatchObject({ role: "M", source: commit, base, head: feature });
    for (const change of [{ action: "opened" }, { after: base }, { before: feature },
      { pull_request: { ...pull, merge_commit_sha: "invalid" } }]) {
      expect(() => projection({ ...event, ...change }, prRef, "pull_request")).toThrow("pr-event");
    }
  });
  it("denies foreign PR repos, main head, wrong refs, squash, reordered parents or cumulative pushes", () => {
    for (const bad of [{ ...pull, base: { ...pull.base, ref: "other" } }, { ...pull, head: { ...pull.head, ref: "main" } },
      ...["base", "head"].map(side => ({ ...pull, [side]: { ...pull[side as "base" | "head"], repo: { ...repo, id: 1 } } }))]) {
      expect(() => projection({ ...prEvent, pull_request: bad }, prRef, "pull_request")).toThrow();
    }
    expect(() => projection(prEvent, "refs/pull/24/merge", "pull_request")).toThrow();
    expect(() => projection({ ...merged, repository: { ...repo, full_name: "wrong" } }, merged.ref)).toThrow();
    for (const parents of [[base], [feature, base], [base, feature, tree]]) {
      expect(() => projection(merged, merged.ref, "push", { ...candidate, parents })).toThrow();
    }
  });
  it("requires an ordinary human collaborator approval on the exact head", () => {
    const graph = { number: 42, branch, base, head: feature, merge: tree };
    const pr = { ...pull, state: "closed", merged: true, merge_commit_sha: commit, user: { id: 8 },
      merged_by: { id: 8 }, merged_at: "2026-01-01T00:00:00Z" };
    const approval = { id: 1, state: "APPROVED", user: { id: 9, type: "User" }, author_association: "COLLABORATOR", commit_id: feature, submitted_at: "2025-12-31T23:59:00Z",
      body: "" };
    const check = (change: object, prs = [pr]) => reviewedMerge((path: string) =>
      path.startsWith("commits/") ? prs : path === "pulls/42" ? pr : [{ ...approval, ...change }], commit, graph);
    expect(check({})).toMatchObject({ reviewer: 9 });
    for (const change of [{ user: { id: 8, type: "User" } }, { commit_id: base }, { state: "DISMISSED" },
      { author_association: "NONE" }, { user: { id: 9, type: "Bot" } }, { submitted_at: "2026-02-01T00:00:00Z" }]) expect(() => check(change)).toThrow();
    expect(() => check({}, [pr, pr])).toThrow();
  });
  it("does not search past failed, ambiguous or later-attempt evidence", () => {
    const run = { id: 20, run_attempt: 2, display_title: "A2 qualification " + commit, status: "completed", conclusion: "success",
      head_branch: branch, event: "push", head_sha: commit, path: ".github/workflows/pages.yml", workflow_id: 304398257,
      repository: repo, head_repository: repo };
    const list = (...workflow_runs: object[]) => ({ total_count: workflow_runs.length, workflow_runs });
    expect(selectA2Run(() => list(), commit)).toBeNull();
    expect(selectA2Run(() => list(run), commit)).toEqual(run);
    for (const value of [list(run, { ...run, id: 21 }), list({ ...run, conclusion: "failure" }),
      list({ ...run, status: "queued" })]) expect(() => selectA2Run(() => value, commit)).toThrow();
    const read = (path: string) => path.includes("workflows/") ? list(run) : run;
    expect(() => pagesRun(read, { branch, head: commit }, { runId: "20", attempt: 1 })).toThrow("stale");
  });
});

it("compares the whole prior measurement, even if an omitted field would be recovered by replay", () => {
  const partial = { candidate, runId: 27, attempt: 2 };
  const legacy = { ...partial, decision: "A2_CURRENT_CANDIDATE_QUALIFIED", scope: "fixture", authority: {},
    rawArtifactId: 1, rawDigest: "a", rawInventoryDigest: "b", assessmentArtifactId: 2,
    assessmentDigest: "c", assessmentContentDigest: "d", receiptArtifactId: 3, receiptDigest: "e" };
  const measured = { ...legacy, jobs: [{ id: 42 }], receiptContentDigest: "f" };
  verifyPriorMeasurement(structuredClone(measured), measured);
  for (const prior of [partial, legacy, { ...measured, jobs: [] }, { ...measured, receiptDigest: "other" }]) {
    expect(() => verifyPriorMeasurement(prior, measured)).toThrow("prior-measurement-changed");
  }
});
