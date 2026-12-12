import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error The CLI verifier exposes its tests through its JavaScript entry.
import { A2_REPOSITORY, A2_SCOPE, A2_WORKFLOW, verifyA2HostedCandidate } from "../../../scripts/ground-glass-a2/hosted-candidate.mjs";
// @ts-expect-error The authority resolver is JavaScript and is exercised with actual enrolled Git objects below.
import { resolveA2Authority } from "../../../scripts/ground-glass-a2/authority-profile.mjs";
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
const canonicalRoot = process.cwd();
let canonicalTestRoot = "";
let cleanupCanonicalTestRoot = () => {};
const enrolledRegistry = {
  activeSource: "d7e1a29660792ce00fd158d284da249365df6512",
  profiles: [
    { profileId: "a2-v1", source: "51a72616fd02038e919beb5d4ee91b95781d0fe7",
      startsAt: "2026-12-10T14:23:57.845Z", status: "retired", endsAt: "2026-12-10T15:36:07.967Z" },
    { profileId: "a2-v2", source: "08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a",
      startsAt: "2026-12-10T15:36:07.967Z", status: "retired", endsAt: "2026-12-12T02:34:10.864Z" },
    { profileId: "a2-v3", source: "d7e1a29660792ce00fd158d284da249365df6512",
      startsAt: "2026-12-12T02:34:10.864Z", status: "active" },
  ],
};
const historicalEpochs = [
  { profileId: "a2-v1", source: "51a72616fd02038e919beb5d4ee91b95781d0fe7",
    dispatchSha: "51a72616fd02038e919beb5d4ee91b95781d0fe7", issuedAt: "2026-12-10T14:24:00.000Z" },
  { profileId: "a2-v2", source: "08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a",
    dispatchSha: "08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a", issuedAt: "2026-12-10T15:37:00.000Z" },
  { profileId: "a2-v3", source: "d7e1a29660792ce00fd158d284da249365df6512",
    dispatchSha: "d7e1a29660792ce00fd158d284da249365df6512", issuedAt: "2026-12-12T02:35:00.000Z" },
];

function zip(path: string, bytes: Buffer | string) {
  const root = mkdtempSync(join(tmpdir(), "a2-hosted-test-"));
  try {
    writeFileSync(join(root, path), bytes);
    return execFileSync("zip", ["-Xq", "-", path], { cwd: root });
  } finally { rmSync(root, { recursive: true, force: true }); }
}

function fixture(options: { authority?: typeof authority; dispatchSha?: string; issuedAt?: string; registry?: unknown;
  realResolver?: boolean; repositoryRoot?: string } = {}) {
  const selectedAuthority = options.authority ?? authority;
  const dispatchSha = options.dispatchSha ?? selectedAuthority.dispatchSha;
  const issuedAt = options.issuedAt ?? "2026-01-03T00:00:00Z";
  const selectedExecution = { ...execution, authority: structuredClone(selectedAuthority) };
  const run = { id: 208, run_attempt: 2, status: "completed", conclusion: "success", event: "workflow_dispatch", workflow_id: 29,
    repository: { full_name: A2_REPOSITORY }, head_repository: { full_name: A2_REPOSITORY }, head_sha: dispatchSha,
    head_branch: "main", path: A2_WORKFLOW, display_title: `A2 qualification ${candidate.source}` };
  const jobSteps: [string, string[]][] = [
    ["Capture A2 observations", ["Authenticate enrolled A2 authority", "Verify trusted capture tooling", "Run A2 browser captures and fixtures", "Retain raw A2 observations"]],
    ["Independently assess A2 observations", ["Authenticate enrolled A2 authority", "Replay immutable historical A2 evidence", "Retrieve exact raw artifact",
      "Recompute A2 application and fixture acceptance", "Retain independent A2 assessment", "Bind retained A2 artifacts", "Retain A2 qualification receipt"]],
  ];
  const jobs = jobSteps.map(([name, steps]) => ({ name, run_id: run.id, run_attempt: run.run_attempt, head_sha: run.head_sha,
    status: "completed", conclusion: "success", steps: steps.map((name, index) => ({
      name, number: index + 1, status: "completed", conclusion: "success", completed_at: issuedAt,
    })) }));
  const rawBytes = "actual raw fixture bytes";
  const raw = [{ path: "frame.bin", bytes: Buffer.byteLength(rawBytes), sha256: hash(rawBytes) }];
  const report = { execution: structuredClone(selectedExecution), candidate: structuredClone(candidate), raw, scope: A2_SCOPE,
    assessment: { accepted: true, issues: [], reset: { accepted: true }, tilted: { accepted: true },
      candidate: { commitSha: candidate.source, treeSha: candidate.tree, cleanTrackedAndUntrackedSource: true },
      assessment: { revision: selectedAuthority.executionSha } } };
  const reportBytes = JSON.stringify(report);
  const archives = new Map<number, Buffer>([[71, zip("frame.bin", rawBytes)], [72, zip("a2-assessment.json", reportBytes)]]);
  const receipt = { schemaVersion: 2, ...structuredClone(selectedExecution), scope: A2_SCOPE,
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
  const verify = () => verifyA2HostedCandidate({ candidate, request,
    ...(options.realResolver
      ? { repositoryRoot: options.repositoryRoot ?? canonicalRoot, registry: options.registry ?? enrolledRegistry }
      : { resolveAuthority: () => selectedAuthority }) });
  return { run, receipt, report, artifacts, jobs, archives, verify, retainReceipt, retainReport, retain };
}

function enrolledFixture(epoch: (typeof historicalEpochs)[number], registry: unknown = enrolledRegistry) {
  const expectedAuthority = resolveA2Authority({ repositoryRoot: canonicalTestRoot, dispatchSha: epoch.dispatchSha,
    registry, issuedAt: epoch.issuedAt, issuing: false, profileId: epoch.profileId });
  return fixture({ authority: expectedAuthority, dispatchSha: epoch.dispatchSha, issuedAt: epoch.issuedAt,
    registry, realResolver: true, repositoryRoot: canonicalTestRoot });
}

function descendantWithFile(baseSha: string, path: string, contents: Buffer | string) {
  const directory = mkdtempSync(join(tmpdir(), "a2-hosted-authority-history-"));
  const repositoryRoot = join(directory, "repository");
  execFileSync("git", ["clone", "--shared", "--quiet", "--no-checkout", canonicalRoot, repositoryRoot]);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repositoryRoot, encoding: "utf8" }).trim();
  const gitWithInput = (args: string[], input: Buffer | string) => execFileSync("git", args, {
    cwd: repositoryRoot, input, encoding: "utf8",
  }).trim();
  git("remote", "set-url", "origin", "https://github.com/chau-hm/view-camera-simulator.git");
  git("config", "user.name", "A2 hosted authority test");
  git("config", "user.email", "a2-hosted-authority-test@example.invalid");
  git("read-tree", baseSha);
  const blob = gitWithInput(["hash-object", "-w", "--stdin"], contents);
  git("update-index", "--add", "--cacheinfo", `100644,${blob},${path}`);
  const tree = git("write-tree");
  const dispatchSha = git("commit-tree", tree, "-p", baseSha, "-m", "controlled source-era authority input change");
  git("update-ref", "refs/remotes/origin/main", dispatchSha);
  return { repositoryRoot, dispatchSha, cleanup: () => rmSync(directory, { recursive: true, force: true }) };
}

function canonicalHistoryFixture() {
  const directory = mkdtempSync(join(tmpdir(), "a2-hosted-canonical-history-"));
  const repositoryRoot = join(directory, "repository");
  execFileSync("git", ["clone", "--shared", "--quiet", "--no-checkout", canonicalRoot, repositoryRoot]);
  execFileSync("git", ["-C", repositoryRoot, "remote", "set-url", "origin", "https://github.com/chau-hm/view-camera-simulator.git"]);
  execFileSync("git", ["-C", repositoryRoot, "update-ref", "refs/remotes/origin/main", "d7e1a29660792ce00fd158d284da249365df6512"]);
  return { repositoryRoot, cleanup: () => rmSync(directory, { recursive: true, force: true }) };
}

describe("A2 hosted artifact admission", () => {
  beforeAll(() => {
    const history = canonicalHistoryFixture();
    canonicalTestRoot = history.repositoryRoot;
    cleanupCanonicalTestRoot = history.cleanup;
  });
  afterAll(() => cleanupCanonicalTestRoot());

  it("authenticates three distinct transports and binds the independently retained assessment to the raw inventory", async () => {
    await expect(fixture().verify()).resolves.toMatchObject({ candidate, authority, runId: 208, attempt: 2,
      rawArtifactId: 71, assessmentArtifactId: 72, receiptArtifactId: 73 });
  });
  it.each(historicalEpochs)("admits a synthetic schema-v2 receipt under the enrolled $profileId source policy after rotation", async (epoch) => {
    const f = enrolledFixture(epoch);
    await expect(f.verify()).resolves.toMatchObject({
      candidate,
      authority: {
        profileId: epoch.profileId,
        source: epoch.source,
        dispatchSha: epoch.dispatchSha,
        executionSha: epoch.source,
        workflowBlob: "e4e509d4291a285ae4d30a6c762f9110593e9533",
      },
      runId: 208,
      attempt: 2,
      rawArtifactId: 71,
      assessmentArtifactId: 72,
      receiptArtifactId: 73,
    });
  });
  it("rejects the active v3 receipt when it claims a retired comparator after the v2 boundary", async () => {
    const f = enrolledFixture(historicalEpochs[2]!);
    f.receipt.authority.profileId = "a2-v2";
    f.retainReceipt();
    await expect(f.verify()).rejects.toThrow(/a2-/);
  });
  it.each([historicalEpochs[0]!, historicalEpochs[1]!])("rejects a historical $profileId receipt after its source epoch is revoked", async (epoch) => {
    const registry = structuredClone(enrolledRegistry);
    const f = enrolledFixture(epoch, registry);
    await expect(f.verify()).resolves.toMatchObject({ authority: { profileId: epoch.profileId }, runId: 208, attempt: 2 });
    registry.profiles.find((entry) => entry.profileId === epoch.profileId)!.status = "revoked";
    await expect(f.verify()).rejects.toThrow("a2-authority-version-ineligible");
  });
  it("rejects a profile ID paired with another enrolled epoch's source", () => {
    const wrongPair = {
      activeSource: historicalEpochs[2]!.source,
      profiles: [{ ...enrolledRegistry.profiles[2]!, profileId: "a2-v2" }],
    };
    expect(() => resolveA2Authority({ repositoryRoot: canonicalTestRoot,
      dispatchSha: historicalEpochs[2]!.dispatchSha, registry: wrongPair,
      issuedAt: historicalEpochs[2]!.issuedAt, issuing: false, profileId: "a2-v2" })).toThrow(/a2-/);
  });
  it("rejects a well-formed successor binding with an unsupported comparator version on a new source", async () => {
    const history = descendantWithFile(historicalEpochs[2]!.source, "README.md", "Disposable successor source.\n");
    const unsupported = {
      activeSource: history.dispatchSha,
      profiles: [{ profileId: "a2-v4", source: history.dispatchSha,
        startsAt: "2026-12-12T02:35:00.000Z", status: "active",
        comparisonPolicy: { schemaVersion: 1, comparatorVersion: "git-ls-tree-v2-unsupported",
          policyId: "a2-as2-v1", descriptorSha256: hash("well-shaped descriptor digest"),
          resolverBlob: execFileSync("git", ["hash-object", "scripts/ground-glass-a2/authority-profile.mjs"],
            { cwd: canonicalRoot, encoding: "utf8" }).trim() } }],
    };
    const unsupportedAuthority = {
      profileId: "a2-v4", source: history.dispatchSha,
      dispatchSha: history.dispatchSha, executionSha: history.dispatchSha,
      workflowBlob: "e4e509d4291a285ae4d30a6c762f9110593e9533",
    };
    try {
      const f = fixture({ authority: unsupportedAuthority, dispatchSha: history.dispatchSha,
        issuedAt: "2026-12-12T02:35:00.000Z", registry: unsupported, realResolver: true,
        repositoryRoot: history.repositoryRoot });
      await expect(f.verify()).rejects.toThrow("a2-authority-policy-version-unsupported");
    } finally {
      history.cleanup();
    }
  }, 15_000);
  it("rejects receipt-provided comparator claims instead of treating them as authority", async () => {
    const f = enrolledFixture(historicalEpochs[2]!);
    (f.receipt.authority as typeof authority & { comparisonPolicy?: unknown }).comparisonPolicy = {
      comparatorVersion: "legacy-v1", enrollmentSource: historicalEpochs[0]!.source,
    };
    (f.report.execution.authority as typeof authority & { comparisonPolicy?: unknown }).comparisonPolicy =
      structuredClone((f.receipt.authority as typeof authority & { comparisonPolicy: unknown }).comparisonPolicy);
    f.retainReport();
    await expect(f.verify()).rejects.toThrow(/a2-/);
  });
  it("keeps the original v1 comparator when its later dispatch gains the QSP1 optional helper", async () => {
    const helper = execFileSync("git", ["show", "d7e1a29660792ce00fd158d284da249365df6512:scripts/rq1a-source-profile.mjs"],
      { cwd: canonicalRoot });
    const history = descendantWithFile(historicalEpochs[0]!.source, "scripts/rq1a-source-profile.mjs", helper);
    try {
      const expectedAuthority = resolveA2Authority({ repositoryRoot: history.repositoryRoot,
        dispatchSha: history.dispatchSha, registry: enrolledRegistry, issuedAt: historicalEpochs[0]!.issuedAt,
        issuing: false, profileId: historicalEpochs[0]!.profileId });
      const f = fixture({ authority: expectedAuthority, dispatchSha: history.dispatchSha,
        issuedAt: historicalEpochs[0]!.issuedAt, registry: enrolledRegistry, realResolver: true,
        repositoryRoot: history.repositoryRoot });
      await expect(f.verify()).resolves.toMatchObject({ authority: expectedAuthority, runId: 208, attempt: 2 });
    } finally {
      history.cleanup();
    }
  }, 15_000);
  it("keeps the v3 comparator bound to the enrolled QSP1 helper bytes", async () => {
    const history = descendantWithFile(historicalEpochs[2]!.source, "scripts/rq1a-source-profile.mjs",
      "export const changedAfterEnrollment = true;\n");
    try {
      const f = fixture({ authority: { profileId: "a2-v3", source: historicalEpochs[2]!.source,
        dispatchSha: history.dispatchSha, executionSha: historicalEpochs[2]!.source,
        workflowBlob: "e4e509d4291a285ae4d30a6c762f9110593e9533" },
      dispatchSha: history.dispatchSha, issuedAt: historicalEpochs[2]!.issuedAt,
      registry: enrolledRegistry, realResolver: true, repositoryRoot: history.repositoryRoot });
      await expect(f.verify()).rejects.toThrow(/a2-authority-.*(closure|policy)/);
    } finally {
      history.cleanup();
    }
  }, 15_000);
  it("rejects a retired profile at its exact exclusive end time", async () => {
    const f = enrolledFixture(historicalEpochs[1]!);
    f.jobs[1]!.steps[6]!.completed_at = "2026-12-12T02:34:10.864Z";
    await expect(f.verify()).rejects.toThrow(/outside-issuance-window/);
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
    ["wrong receipt attempt", f => { f.receipt.attempt--; f.retainReceipt(); }],
    ["wrong receipt scope", f => { f.receipt.scope = "other-scope"; f.retainReceipt(); }],
    ["wrong independent assessment scope", f => { f.report.scope = "other-scope"; f.retainReport(); }],
    ["wrong raw transport", f => { f.receipt.raw.digest = digest("other"); f.retainReceipt(); }],
    ["wrong assessment transport", f => { f.receipt.assessment.digest = digest("other"); f.retainReceipt(); }],
    ["wrong assessment content", f => { f.receipt.assessment.contentDigest = digest("other"); f.retainReceipt(); }],
    ["wrong raw inventory", f => { f.receipt.raw.inventoryDigest = digest("other"); f.retainReceipt(); }],
    ["skipped assessment retention", f => { f.jobs[1]!.steps[4]!.conclusion = "skipped"; }],
    ["failed capture job", f => { f.jobs[0]!.conclusion = "failure"; }],
    ["failed independent assessment job", f => { f.jobs[1]!.conclusion = "failure"; }],
    ["missing independent assessment job", f => { f.jobs.splice(1, 1); }],
    ["skipped browser capture", f => { f.jobs[0]!.steps[2]!.conclusion = "skipped"; }],
    ["failed browser capture", f => { f.jobs[0]!.steps[2]!.conclusion = "failure"; }],
    ["skipped authority authentication", f => { f.jobs[1]!.steps[0]!.conclusion = "skipped"; }],
    ["skipped historical replay", f => { f.jobs[1]!.steps[1]!.conclusion = "skipped"; }],
    ["failed receipt retention", f => { f.jobs[1]!.steps[6]!.conclusion = "failure"; }],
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
