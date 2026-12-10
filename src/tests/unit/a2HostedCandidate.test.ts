import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error The CLI verifier exposes its tests through its JavaScript entry.
import { A2_REPOSITORY, A2_SCOPE, A2_WORKFLOW, verifyA2HostedCandidate } from "../../../scripts/ground-glass-a2/hosted-candidate.mjs";
// @ts-expect-error The enrolled archive digest is a JavaScript constant.
import { A2_ARCHIVE_SHA256 } from "../../../scripts/ground-glass-a2/retained-archive.mjs";
import { A2_HISTORICAL_PROFILE } from "../../../scripts/ground-glass-a2/historical-profile.mjs";

const hash = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
const digest = (bytes: string | Buffer) => "sha256:" + hash(bytes);
const candidate = { source: "a".repeat(40), tree: "b".repeat(40), parents: ["c".repeat(40), "d".repeat(40)],
  profile: "a2-reviewed-profile", dependencyDigest: "e".repeat(64) };
const authority = { profileId: "v1", source: "f".repeat(40), dispatchSha: "9".repeat(40),
  executionSha: "f".repeat(40), workflowBlob: "1".repeat(40) };
const execution = { repository: A2_REPOSITORY, authority, runId: 208, attempt: 2 };

function zip(path: string, bytes: Buffer | string) {
  const root = mkdtempSync(join(tmpdir(), "a2-hosted-test-"));
  try {
    writeFileSync(join(root, path), bytes);
    return execFileSync("zip", ["-Xq", "-", path], { cwd: root });
  } finally { rmSync(root, { recursive: true, force: true }); }
}

function fixture() {
  const run = { id: 208, run_attempt: 2, status: "completed", conclusion: "success", event: "workflow_dispatch", workflow_id: 29,
    repository: { full_name: A2_REPOSITORY }, head_repository: { full_name: A2_REPOSITORY }, head_sha: authority.dispatchSha,
    head_branch: "main", path: A2_WORKFLOW, display_title: `A2 qualification ${candidate.source}` };
  const jobSteps: [string, string[]][] = [
    ["Capture A2 observations", ["Authenticate enrolled A2 authority", "Verify trusted capture tooling", "Run A2 browser captures and fixtures", "Retain raw A2 observations"]],
    ["Independently assess A2 observations", ["Authenticate enrolled A2 authority", "Replay immutable historical A2 evidence", "Retrieve exact raw artifact",
      "Recompute A2 application and fixture acceptance", "Retain independent A2 assessment", "Bind retained A2 artifacts", "Retain A2 qualification receipt"]],
  ];
  const jobs = jobSteps.map(([name, steps]) => ({ name, run_id: run.id, run_attempt: run.run_attempt, head_sha: run.head_sha,
    status: "completed", conclusion: "success", steps: steps.map((name, index) => ({
      name, number: index + 1, status: "completed", conclusion: "success", completed_at: "2026-01-03T00:00:00Z",
    })) }));
  const rawBytes = "actual raw fixture bytes";
  const raw = [{ path: "frame.bin", bytes: Buffer.byteLength(rawBytes), sha256: hash(rawBytes) }];
  const report = { execution: structuredClone(execution), candidate: structuredClone(candidate), raw, scope: A2_SCOPE,
    assessment: { accepted: true, issues: [], reset: { accepted: true }, tilted: { accepted: true },
      candidate: { commitSha: candidate.source, treeSha: candidate.tree, cleanTrackedAndUntrackedSource: true },
      assessment: { revision: authority.executionSha } } };
  const reportBytes = JSON.stringify(report);
  const archives = new Map<number, Buffer>([[71, zip("frame.bin", rawBytes)], [72, zip("a2-assessment.json", reportBytes)]]);
  const receipt = { schemaVersion: 2, ...structuredClone(execution), scope: A2_SCOPE,
    decision: "A2_CURRENT_CANDIDATE_QUALIFIED", candidate: structuredClone(candidate),
    historical: { decision: "A2_IMMUTABLE_HISTORICAL_REPLAY_PASS", source: A2_HISTORICAL_PROFILE.source,
      tree: A2_HISTORICAL_PROFILE.tree, transport: "release-asset", transportId: "200", transportDigest: `sha256:${A2_ARCHIVE_SHA256}`, archiveSha256: A2_ARCHIVE_SHA256, files: 194, manifests: 3 },
    raw: { id: 71, digest: digest(archives.get(71)!), inventoryDigest: digest(JSON.stringify(raw)) },
    assessment: { id: 72, digest: digest(archives.get(72)!), contentDigest: digest(reportBytes) } };
  archives.set(73, zip("a2-receipt.json", JSON.stringify(receipt)));
  const artifacts = ["raw", "assessment", "receipt"].map((kind, index) => {
    const id = 71 + index, bytes = archives.get(id)!;
    return { id, name: `a2-${kind}-208-2`, expired: false, expires_at: "2099-01-01T00:00:00Z", digest: digest(bytes),
      size_in_bytes: bytes.length, workflow_run: { id: 208, head_sha: run.head_sha, head_branch: "main",
        repository_id: 1283640696, head_repository_id: 1283640696 } };
  });
  function retain(id: number, filename: string, content: string) {
    const bytes = zip(filename, content);
    archives.set(id, bytes);
    const item = artifacts.find((item) => item.id === id)!;
    item.digest = digest(bytes);
    item.size_in_bytes = bytes.length;
  }
  function retainReceipt() { retain(73, "a2-receipt.json", JSON.stringify(receipt)); }
  function retainReport() {
    const bytes = JSON.stringify(report);
    retain(72, "a2-assessment.json", bytes);
    receipt.assessment.digest = artifacts[1]!.digest;
    receipt.assessment.contentDigest = digest(bytes);
    retainReceipt();
  }
  const request = async (path: string) => {
    if (path.endsWith("a2-qualification.yml")) return { id: 29, path: A2_WORKFLOW, state: "active" };
    if (path.startsWith("/actions/workflows/29/runs?")) return { workflow_runs: [run] };
    if (path === "/actions/runs/208") return run;
    if (path.endsWith("/jobs?per_page=100")) return { jobs, total_count: jobs.length };
    if (path.endsWith("/artifacts?per_page=100")) return { artifacts, total_count: artifacts.length };
    const id = Number(path.match(/^\/actions\/artifacts\/(\d+)\/zip$/)?.[1]);
    if (archives.has(id)) return archives.get(id);
    throw new Error("unexpected fixture request");
  };
  const verify = () => verifyA2HostedCandidate({ candidate, request, resolveAuthority: () => authority });
  return { run, receipt, report, artifacts, jobs, archives, verify, retainReceipt, retainReport, retain };
}

describe("A2 hosted artifact admission", () => {
  it("authenticates three distinct transports and binds the independently retained assessment to the raw inventory", async () => {
    await expect(fixture().verify()).resolves.toMatchObject({ candidate, authority, runId: 208, attempt: 2,
      rawArtifactId: 71, assessmentArtifactId: 72, receiptArtifactId: 73 });
  });
  const mutations: [string, (f: ReturnType<typeof fixture>) => void][] = [
    ...([0, 1, 2] as const).map((i): [string, (f: ReturnType<typeof fixture>) => void] =>
      [`missing artifact ${i}`, f => { f.artifacts.splice(i, 1); }]),
    ...([71, 72, 73] as const).map((id): [string, (f: ReturnType<typeof fixture>) => void] =>
      [`altered ZIP ${id}`, f => { f.archives.set(id, Buffer.concat([f.archives.get(id)!, Buffer.from("x")])); }]),
    ["workflow", f => { f.run.workflow_id++; }],
    ["source run", f => { f.run.head_sha = candidate.source; }],
    ["branch", f => { f.run.head_branch = "feature"; }],
    ["event", f => { f.run.event = "pull_request"; }],
    ["job attempt", f => { f.jobs[1]!.run_attempt--; }],
    ["run ID", f => { f.jobs[1]!.run_id--; }],
    ["wrong artifact name", f => { f.artifacts[0]!.name += "-another"; }],
    ["wrong artifact ID", f => { f.receipt.assessment.id++; f.retainReceipt(); }],
    ["wrong raw transport", f => { f.receipt.raw.digest = digest("other"); f.retainReceipt(); }],
    ["wrong assessment transport", f => { f.receipt.assessment.digest = digest("other"); f.retainReceipt(); }],
    ["wrong assessment content", f => { f.receipt.assessment.contentDigest = digest("other"); f.retainReceipt(); }],
    ["wrong raw inventory", f => { f.receipt.raw.inventoryDigest = digest("other"); f.retainReceipt(); }],
    ["skipped assessment retention", f => { f.jobs[1]!.steps[4]!.conclusion = "skipped"; }],
    ["skipped browser capture", f => { f.jobs[0]!.steps[2]!.conclusion = "skipped"; }],
    ["skipped authority authentication", f => { f.jobs[1]!.steps[0]!.conclusion = "skipped"; }],
    ["skipped historical replay", f => { f.jobs[1]!.steps[1]!.conclusion = "skipped"; }],
    ["wrong historical content", f => { f.receipt.historical.archiveSha256 = hash("other"); f.retainReceipt(); }],
    ["issuer repository", f => { f.artifacts[1]!.workflow_run.repository_id = 42; }],
    ["expired receipt", f => { f.artifacts[2]!.expires_at = "2000-01-01T00:00:00Z"; }],
    ["expired raw", f => { f.artifacts[0]!.expired = true; }],
    ["mismatched assessment source", f => { f.report.candidate.source = "7".repeat(40); f.retainReport(); }],
    ["mismatched assessment authority", f => { f.report.execution.authority.profileId = "other"; f.retainReport(); }],
    ["assessment mismatch inside retained JSON", f => { f.report.assessment.candidate.treeSha = "7".repeat(40); f.retainReport(); }],
    ["raw bytes disagree with authenticated report", f => {
      f.retain(71, "frame.bin", "another real raw capture");
      f.receipt.raw.digest = f.artifacts[0]!.digest;
      f.retainReceipt();
    }],
    ["self-declared pass after a failed optical assessment", f => { f.report.assessment.tilted.accepted = false; f.retainReport(); }],
    ["ordered candidate parents", f => { f.receipt.candidate.parents.reverse(); f.retainReceipt(); }],
    ["changed dependency digest", f => { f.receipt.candidate.dependencyDigest = hash("other"); f.retainReceipt(); }],
  ];
  it.each(mutations)("rejects %s", async (_label, mutate) => {
    const f = fixture();
    mutate(f);
    await expect(f.verify()).rejects.toThrow(/a2-/);
  });
});
