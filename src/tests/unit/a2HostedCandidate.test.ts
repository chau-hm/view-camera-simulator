import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error CLI JavaScript exposes its provenance contract directly.
import { A2_REPOSITORY, A2_SCOPE, A2_WORKFLOW, inspectA2HostedEvidence, verifyA2HostedCandidate } from "../../../scripts/ground-glass-a2/hosted-candidate.mjs";

import { A2_HISTORICAL_PROFILE } from "../../../scripts/ground-glass-a2/historical-profile.mjs";

const candidate = { source: "a".repeat(40), tree: "b".repeat(40), parents: ["c".repeat(40), "d".repeat(40)],
  profile: "a2-reviewed-profile", dependencyDigest: "e".repeat(64) };
const authority = { source: "f".repeat(40), workflowBlob: "1".repeat(40) };
const digest = `sha256:${"2".repeat(64)}`;

function fixture() {
  const run = {
    id: 208, run_attempt: 2, status: "completed", conclusion: "success", event: "workflow_dispatch", workflow_id: 29,
    repository: { full_name: A2_REPOSITORY }, head_repository: { full_name: A2_REPOSITORY },
    head_sha: authority.source, head_branch: "main", path: A2_WORKFLOW, display_title: `A2 qualification ${candidate.source}`,
  };
  const jobSteps: [string, string[]][] = [
    ["Capture A2 observations", ["Verify trusted capture tooling", "Run A2 browser captures and fixtures", "Retain raw A2 observations"]],
    ["Independently assess A2 observations", ["Replay immutable historical A2 evidence", "Retrieve exact raw artifact", "Recompute A2 application and fixture acceptance", "Retain A2 qualification receipt"]],
  ];
  const jobs = jobSteps.map(([name, steps]) => ({
    name, run_id: run.id, run_attempt: run.run_attempt, head_sha: authority.source,
    status: "completed", conclusion: "success",
    steps: steps.map((name, index) => ({ name, number: index + 1, status: "completed", conclusion: "success" })),
  }));
  const workflow_run = { id: run.id, head_sha: authority.source, head_branch: "main",
    repository_id: 1283640696, head_repository_id: 1283640696 };
  const artifacts = [71, 72].map((id, index) => ({ id, name: `a2-${index === 0 ? "raw" : "receipt"}-208-2`,
    expired: false, digest, workflow_run: { ...workflow_run }, size_in_bytes: 100,
    expires_at: "2099-01-01T00:00:00Z" }));
  const receipt = { schemaVersion: 1, repository: A2_REPOSITORY, scope: A2_SCOPE,
    decision: "A2_CURRENT_CANDIDATE_QUALIFIED", candidate: structuredClone(candidate), authority: { ...authority },
    historical: { decision: "A2_IMMUTABLE_HISTORICAL_REPLAY_PASS", source: A2_HISTORICAL_PROFILE.source, tree: A2_HISTORICAL_PROFILE.tree, artifactId: "70", artifactDigest: digest },
    runId: run.id, attempt: run.run_attempt, raw: { id: 71, digest, inventoryDigest: digest }, assessmentDigest: digest };
  return { candidate, authority, workflowId: run.workflow_id, run, attempt: run.run_attempt, jobs, artifacts, receipt };
}

describe("A2 hosted candidate admission", () => {
  it("binds the candidate, authority, independent workflow steps and both artifacts", () => {
    expect(inspectA2HostedEvidence(fixture())).toMatchObject({
      decision: "A2_CURRENT_CANDIDATE_QUALIFIED", candidate, authority, runId: 208,
      attempt: 2, rawArtifactId: 71, receiptArtifactId: 72,
    });
  });

  const mutations: [string, (data: ReturnType<typeof fixture>) => void][] = [
    ["candidate SHA", (f) => { f.receipt.candidate.source = "0".repeat(40); }],
    ["candidate tree", (f) => { f.receipt.candidate.tree = "0".repeat(40); }],
    ["merge parent", (f) => { f.receipt.candidate.parents.reverse(); }],
    ["dependency digest", (f) => { f.receipt.candidate.dependencyDigest = "0".repeat(64); }],
    ["wrong workflow", (f) => { f.run.workflow_id += 1; }],
    ["unapproved workflow source", (f) => { f.run.head_sha = candidate.source; }],
    ["feature-branch dispatch", (f) => { f.run.head_branch = "feature"; }],
    ["candidate PR run", (f) => { f.run.event = "pull_request"; }],
    ["wrong attempt", (f) => { f.jobs[1]!.run_attempt -= 1; }],
    ["missing independent assessment", (f) => { f.jobs.pop(); }],
    ["skipped browser producer", (f) => { f.jobs[0]!.steps[1]!.conclusion = "skipped"; }],
    ["wrong raw archive", (f) => { f.receipt.raw.digest = `sha256:${"0".repeat(64)}`; }],
    ["expired evidence", (f) => { f.artifacts[0]!.expired = true; }],
    ["artifact repository", (f) => { f.artifacts[0]!.workflow_run.head_repository_id = 42; }],
    ["producer-only claimed pass", (f) => { f.receipt.assessmentDigest = ""; }],
    ["wrong retained replay source", (f) => { f.receipt.historical.source = "0".repeat(40); }],
    ["skipped immutable replay", (f) => { f.jobs[1]!.steps[0]!.conclusion = "skipped"; }],
  ];

  it.each(mutations)("rejects %s", (_name, mutate) => {
    const f = fixture();
    mutate(f);
    expect(() => inspectA2HostedEvidence(f)).toThrow(/a2-/);
  });

  it("authenticates the downloaded receipt bytes before parsing the result", async () => {
    const directory = mkdtempSync(join(tmpdir(), "a2-hosted-test-"));
    try {
      const f = fixture();
      writeFileSync(join(directory, "a2-receipt.json"), JSON.stringify(f.receipt));
      execFileSync("zip", ["-q", "receipt.zip", "a2-receipt.json"], { cwd: directory });
      const bytes = readFileSync(join(directory, "receipt.zip"));
      f.artifacts[1]!.digest = `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
      let tamper = false;
      const request = async (path: string) => {
        if (path.endsWith("a2-qualification.yml")) return { id: f.workflowId, path: A2_WORKFLOW, state: "active" };
        if (path.startsWith("/actions/workflows/29/runs?")) return { workflow_runs: [f.run] };
        if (path.endsWith("/jobs?per_page=100")) return { jobs: f.jobs, total_count: f.jobs.length };
        if (path.endsWith("/artifacts?per_page=100")) return { artifacts: f.artifacts, total_count: f.artifacts.length };
        if (path === "/actions/runs/208") return f.run;
        if (path === "/actions/artifacts/72/zip") return tamper ? Buffer.concat([bytes, Buffer.from("x")]) : bytes;
        throw new Error("unexpected request");
      };
      await expect(verifyA2HostedCandidate({ candidate, authority, request })).resolves.toMatchObject({ receiptArtifactId: 72 });
      tamper = true;
      await expect(verifyA2HostedCandidate({ candidate, authority, request })).rejects.toThrow("archive-digest-mismatch");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
