import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { A2_HISTORICAL_PROFILE, replayA2HistoricalProfile } from "./historical-profile.mjs";

export const A2_REPOSITORY = "chau-hm/view-camera-simulator";
const A2_REPOSITORY_ID = 1283640696;
export const A2_WORKFLOW = ".github/workflows/a2-qualification.yml";
export const A2_SCOPE = "architecture-foreground-reset-and-tilted-webgl2-v1";
const SHA = /^[a-f0-9]{40}$/;
const DIGEST = /^sha256:[a-f0-9]{64}$/;
const validId = (value) => Number.isSafeInteger(value) && value > 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function a2Git(root, ...args) {
  const { GIT_GRAFT_FILE, GIT_NAMESPACE, GIT_REPLACE_REF_BASE, ...env } = process.env;
  if (GIT_GRAFT_FILE || GIT_NAMESPACE || GIT_REPLACE_REF_BASE) throw new Error("a2-git-environment-unverified");
  for (const key of ["GIT_DIR", "GIT_COMMON_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_SHALLOW_FILE",
    "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES"]) delete env[key];
  return execFileSync("git", ["--no-replace-objects", ...args], {
    cwd: root, encoding: "utf8", env: { ...env, GIT_GRAFT_FILE: devNull, GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

export const a2CandidateIdentity = ({ candidateSha, candidateTree, candidateParents, profileId, dependencyDigest }) => ({
  source: candidateSha, tree: candidateTree, parents: candidateParents, profile: profileId, dependencyDigest,
});

const validCandidate = ({ source, tree, parents, profile, dependencyDigest }) => SHA.test(source ?? "") &&
  SHA.test(tree ?? "") && Array.isArray(parents) && parents.every((parent) => SHA.test(parent)) &&
  typeof profile === "string" && profile.length > 0 && /^[a-f0-9]{64}$/.test(dependencyDigest ?? "");

export function inspectA2HostedEvidence({ candidate, authority, workflowId, run, attempt, jobs, artifacts, receipt }) {
  if (!validCandidate(candidate)) throw new Error("a2-candidate-identity-unverified");
  if (!SHA.test(authority?.source ?? "") || !SHA.test(authority.workflowBlob ?? "")) throw new Error("a2-authority-unverified");
  if (!validId(workflowId) || !validId(run?.id) || !validId(attempt) || run.run_attempt !== attempt || run.workflow_id !== workflowId ||
    run.repository?.full_name !== A2_REPOSITORY || run.head_repository?.full_name !== A2_REPOSITORY ||
    run.head_sha !== authority.source || run.head_branch !== "main" || run.path !== A2_WORKFLOW ||
    run.event !== "workflow_dispatch" || run.status !== "completed" || run.conclusion !== "success" ||
    run.display_title !== `A2 qualification ${candidate.source}`) throw new Error("a2-hosted-run-unverified");

  const requiredSteps = new Map([
    ["Capture A2 observations", ["Verify trusted capture tooling", "Run A2 browser captures and fixtures", "Retain raw A2 observations"]],
    ["Independently assess A2 observations", ["Replay immutable historical A2 evidence", "Retrieve exact raw artifact", "Recompute A2 application and fixture acceptance", "Retain A2 qualification receipt"]],
  ]);
  for (const [name, steps] of requiredSteps) {
    const matches = jobs.filter((job) => job.name === name);
    const selected = matches[0];
    if (matches.length !== 1 || selected.run_id !== run.id || selected.run_attempt !== attempt || selected.head_sha !== authority.source ||
        selected.status !== "completed" || selected.conclusion !== "success") throw new Error("a2-required-job-unverified");
    let lastNumber = 0;
    for (const name of steps) {
      const step = selected.steps.filter((step) => step.name === name);
      if (step.length !== 1 || step[0].conclusion !== "success" || step[0].status !== "completed" ||
          !validId(step[0].number) || step[0].number <= lastNumber) throw new Error("a2-required-step-unverified");
      lastNumber = step[0].number;
    }
  }

  const rawName = `a2-raw-${run.id}-${attempt}`;
  const receiptName = `a2-receipt-${run.id}-${attempt}`;
  const checkArtifact = (name) => {
    const matches = artifacts.filter((artifact) => artifact.name === name);
    const artifact = matches[0];
    if (matches.length !== 1 || !validId(artifact.id) || artifact.expired !== false || !DIGEST.test(artifact.digest ?? "") ||
        artifact.workflow_run?.id !== run.id || artifact.workflow_run?.head_sha !== authority.source ||
        artifact.workflow_run?.head_branch !== "main" || artifact.workflow_run?.repository_id !== A2_REPOSITORY_ID ||
        artifact.workflow_run?.head_repository_id !== A2_REPOSITORY_ID ||
        Date.parse(artifact.expires_at) <= Date.now() || !Number.isFinite(Date.parse(artifact.expires_at)) || !validId(artifact.size_in_bytes)) throw new Error("a2-hosted-artifact-unverified");
    return artifact;
  };
  const raw = checkArtifact(rawName);
  const retained = checkArtifact(receiptName);
  if (!receipt || receipt.schemaVersion !== 1 || receipt.repository !== A2_REPOSITORY ||
    receipt.scope !== A2_SCOPE || receipt.decision !== "A2_CURRENT_CANDIDATE_QUALIFIED" ||
    !same(receipt.candidate, candidate) || !same(receipt.authority, authority) ||
    receipt.runId !== run.id || receipt.attempt !== attempt ||
    receipt.historical?.decision !== "A2_IMMUTABLE_HISTORICAL_REPLAY_PASS" ||
    receipt.historical.source !== A2_HISTORICAL_PROFILE.source || receipt.historical.tree !== A2_HISTORICAL_PROFILE.tree ||
    !/^[1-9][0-9]{0,15}$/.test(receipt.historical.artifactId ?? "") || !DIGEST.test(receipt.historical.artifactDigest ?? "") ||
    receipt.raw?.id !== raw.id || receipt.raw.digest !== raw.digest ||
    !DIGEST.test(receipt.raw.inventoryDigest ?? "") ||
    !DIGEST.test(receipt.assessmentDigest ?? "")) throw new Error("a2-hosted-receipt-mismatch");
  return { decision: receipt.decision, candidate, scope: receipt.scope, authority, runId: run.id,
    attempt, rawArtifactId: raw.id, receiptArtifactId: retained.id, receiptDigest: retained.digest };
}

function makeGitHubClient(token) {
  if (!token) throw new Error("a2-hosted-read-token-required");
  const api = `https://api.github.com/repos/${A2_REPOSITORY}`;
  const request = async (path, artifact = false) => {
    const response = await fetch(api + path, {
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28", "user-agent": "view-camera-a2-qualification" },
      redirect: artifact ? "follow" : "error",
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) throw new Error(`a2-hosted-api-unavailable:${response.status}`);
    if (!artifact) return response.json();
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 256 * 1024) throw new Error("a2-receipt-archive-too-large");
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  };
  return request;
}

function decodeReceipt(bytes, expectedDigest) {
  if (`sha256:${createHash("sha256").update(bytes).digest("hex")}` !== expectedDigest) {
    throw new Error("a2-receipt-archive-digest-mismatch");
  }
  const directory = mkdtempSync(join(tmpdir(), "a2-hosted-receipt-"));
  try {
    const zip = join(directory, "receipt.zip");
    writeFileSync(zip, bytes);
    const entries = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8", maxBuffer: 32 * 1024 }).trim();
    if (entries !== "a2-receipt.json") throw new Error("a2-receipt-archive-unexpected-members");
    return JSON.parse(execFileSync("unzip", ["-p", zip, entries], { encoding: "utf8", maxBuffer: 128 * 1024 }));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

export async function verifyA2HostedCandidate({ candidate, authority, token, request = makeGitHubClient(token) }) {
  if (!validCandidate(candidate) || !SHA.test(authority?.source ?? "") || !SHA.test(authority.workflowBlob ?? "")) {
    throw new Error("a2-qualification-request-unverified");
  }
  const workflow = await request("/actions/workflows/a2-qualification.yml");
  if (!validId(workflow.id) || workflow.path !== A2_WORKFLOW || workflow.state !== "active") {
    throw new Error("a2-hosted-workflow-unverified");
  }
  const all = await request(`/actions/workflows/${workflow.id}/runs?event=workflow_dispatch&branch=main&head_sha=${authority.source}&per_page=100`);
  if (!Array.isArray(all.workflow_runs)) throw new Error("a2-hosted-run-list-unverified");
  const selected = all.workflow_runs.find((run) => run.display_title === `A2 qualification ${candidate.source}`);
  if (!validId(selected?.id) || !validId(selected.run_attempt)) throw new Error("a2-hosted-candidate-evidence-missing");
  const [run, jobList, artifactList] = await Promise.all([
    request(`/actions/runs/${selected.id}`),
    request(`/actions/runs/${selected.id}/attempts/${selected.run_attempt}/jobs?per_page=100`),
    request(`/actions/runs/${selected.id}/artifacts?per_page=100`),
  ]);
  const jobs = jobList.jobs;
  const artifacts = artifactList.artifacts;
  if (run.id !== selected.id || run.run_attempt !== selected.run_attempt ||
    !Array.isArray(jobs) || !Array.isArray(artifacts) || jobs.length !== jobList.total_count ||
    artifacts.length !== artifactList.total_count) throw new Error("a2-hosted-evidence-incomplete");
  const retained = artifacts.find((item) => item.name === `a2-receipt-${run.id}-${selected.run_attempt}`);
  if (!validId(retained?.id) || !DIGEST.test(retained.digest ?? "")) throw new Error("a2-hosted-receipt-unavailable");
  const receipt = decodeReceipt(await request(`/actions/artifacts/${retained.id}/zip`, true), retained.digest);
  return inspectA2HostedEvidence({ candidate, authority, workflowId: workflow.id, run, attempt: selected.run_attempt, jobs, artifacts, receipt });
}

export function replayA2HostedRetainedEvidence({ repositoryRoot = process.cwd(),
  artifactId = process.env.A2_HISTORICAL_EVIDENCE_ARTIFACT_ID } = {}) {
  if (!/^[1-9][0-9]{0,15}$/.test(artifactId ?? "")) throw new Error("a2-retained-evidence-artifact-identity-unconfigured");
  const path = `repos/${A2_REPOSITORY}/actions/artifacts/${artifactId}`;
  const get = (suffix, maxBuffer) => execFileSync("gh", ["api", path + suffix], { maxBuffer, timeout: 60000 });
  const metadata = JSON.parse(get("", 1024 * 1024));
  if (String(metadata.id) !== artifactId || metadata.name !== "a2-retained-evidence-v1" ||
      metadata.expired !== false || metadata.workflow_run?.repository_id !== A2_REPOSITORY_ID ||
      metadata.workflow_run?.head_repository_id !== A2_REPOSITORY_ID || !DIGEST.test(metadata.digest ?? "") ||
      !validId(metadata.size_in_bytes) || metadata.size_in_bytes > 128 * 1024 * 1024 ||
      !Number.isFinite(Date.parse(metadata.expires_at)) || Date.parse(metadata.expires_at) <= Date.now()) {
    throw new Error("a2-retained-evidence-artifact-unverified");
  }
  const bytes = get("/zip", 128 * 1024 * 1024);
  if (bytes.length !== metadata.size_in_bytes || `sha256:${createHash("sha256").update(bytes).digest("hex")}` !== metadata.digest) {
    throw new Error("a2-retained-evidence-artifact-digest-mismatch");
  }
  const directory = mkdtempSync(join(tmpdir(), "a2-hosted-retained-"));
  try {
    const archive = join(directory, "retained.zip");
    const evidenceRoot = join(directory, "retained");
    writeFileSync(archive, bytes);
    const extract = resolve(dirname(fileURLToPath(import.meta.url)), "../extract-pages-artifact.py");
    execFileSync("python3", [extract, archive, evidenceRoot]);
    const replay = replayA2HistoricalProfile({ repositoryRoot, evidenceRoot, acquire: true });
    return { decision: replay.decision, source: replay.profile.source, tree: replay.profile.tree,
      artifactId, artifactDigest: metadata.digest, files: replay.evidenceInventory.files };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const LEGACY_RELEASE_CUTOFF = "e582eb023498b9bdc4b9cf396d1a2f572cdd2774";

export async function requireA2CandidateQualification({ repositoryRoot = process.cwd(), candidateSha,
  release = false, authoritySha = process.env.A2_QUALIFICATION_AUTHORITY_SHA,
  token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN } = {}) {
  if (!SHA.test(candidateSha ?? "") || a2Git(repositoryRoot, "rev-parse", "--verify", `${candidateSha}^{commit}`) !== candidateSha) {
    throw new Error("a2-candidate-source-unavailable");
  }
  if (release && a2Git(repositoryRoot, "merge-base", LEGACY_RELEASE_CUTOFF, candidateSha) === candidateSha) {
    return { decision: "A2_PRE_POLICY_RELEASE_SOURCE", source: candidateSha };
  }
  const { authenticateA2HistoricalProfile } = await import("./historical-profile.mjs");
  await authenticateA2HistoricalProfile({ repositoryRoot, acquire: true });
  const { classifyA2Candidate } = await import("./current-dependency-profile.mjs");
  const result = classifyA2Candidate({ repositoryRoot, candidateSha });
  if (result.decision === "A2_DEPENDENCY_CLOSURE_UNRESOLVED") throw new Error("a2-dependency-closure-unresolved");
  if (result.decision === "A2_EXISTING_QUALIFICATION_REUSABLE") {
    const historical = replayA2HostedRetainedEvidence({ repositoryRoot });
    return { decision: result.decision, candidate: a2CandidateIdentity(result), scope: A2_SCOPE, historical };
  }
  if (result.decision !== "A2_CURRENT_QUALIFICATION_REQUIRED") throw new Error("a2-dependency-decision-unrecognized");
  if (!SHA.test(authoritySha ?? "")) throw new Error("a2-evidence-admission-blocked:authority-unconfigured");
  const origin = a2Git(repositoryRoot, "remote", "get-url", "origin");
  if (![`https://github.com/${A2_REPOSITORY}.git`, `https://github.com/${A2_REPOSITORY}`, `git@github.com:${A2_REPOSITORY}.git`].includes(origin)) {
    throw new Error("a2-evidence-admission-blocked:canonical-origin-required");
  }
  a2Git(repositoryRoot, "fetch", "--no-tags", "origin", "refs/heads/main:refs/remotes/origin/main");
  if (a2Git(repositoryRoot, "merge-base", authoritySha, "refs/remotes/origin/main") !== authoritySha) {
    throw new Error("a2-evidence-admission-blocked:authority-outside-main");
  }
  const workflowBlob = a2Git(repositoryRoot, "rev-parse", "--verify", `${authoritySha}:${A2_WORKFLOW}`);
  const authority = { source: authoritySha, workflowBlob };
  return verifyA2HostedCandidate({ candidate: a2CandidateIdentity(result), authority, token });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const [candidateSha, mode] = process.argv.slice(2);
    if (mode && mode !== "--release") throw new Error("usage: hosted-candidate.mjs <candidate-sha> [--release]");
    const result = candidateSha === "--replay-retained" && !mode
      ? replayA2HostedRetainedEvidence()
      : await requireA2CandidateQualification({ candidateSha, release: mode === "--release" });
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
