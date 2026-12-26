import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { A2_HISTORICAL_PROFILE } from "./historical-profile.mjs";

import { A2_ARCHIVE_SHA256, replayRetainedA2Archive } from "./retained-archive.mjs";
import { resolveA2Authority } from "./authority-profile.mjs";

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

export const A2_R188_RAW_MARKER = "a2-r188-transition.json";

export function a2R188Marker(execution, candidate) {
  return JSON.stringify({ ...execution, scope: A2_SCOPE, candidate }) + "\n";
}

export function verifyA2R188Inventory(inventory, execution, candidate) {
  const markers = inventory.filter(({ path }) => path === A2_R188_RAW_MARKER);
  if (!Object.hasOwn(execution?.authority ?? {}, "r188Transition")) {
    if (markers.length) throw new Error("a2-unexpected-r188-observation-marker");
    return;
  }
  const marker = a2R188Marker(execution, candidate);
  if (markers.length !== 1 || markers[0].bytes !== Buffer.byteLength(marker) ||
      markers[0].sha256 !== digest(marker).slice(7)) throw new Error("a2-r188-observation-marker-mismatch");
}

const validCandidate = ({ source, tree, parents, profile, dependencyDigest }) => SHA.test(source ?? "") &&
  SHA.test(tree ?? "") && Array.isArray(parents) && parents.every((parent) => SHA.test(parent)) &&
  typeof profile === "string" && profile.length > 0 && /^[a-f0-9]{64}$/.test(dependencyDigest ?? "");

export function acceptedA2Assessment(observed, candidate, authority) {
  if (authority.r188Transition) {
    const tie = observed?.reset?.application?.transition?.resetTie;
    if (observed?.assessment?.sourceEra !== "a2-architecture-foreground-r188-raster/v1" ||
        tie?.accepted !== true || !Array.isArray(tie.records) ||
        !same(tie.records.map((record) => record?.tag), ["legacy-reset", "extended-reset", "legacy-return-reset"])) {
      return false;
    }
  }
  return observed?.accepted === true && same(observed.issues, []) &&
    observed.reset?.accepted === true && observed.tilted?.accepted === true &&
    observed.candidate?.commitSha === candidate.source && observed.candidate?.treeSha === candidate.tree &&
    observed.candidate?.cleanTrackedAndUntrackedSource === true && observed.assessment?.revision === authority.executionSha;
}

function inspectA2HostedEvidence({ candidate, authority, workflowId, run, attempt, jobs, raw, assessed, retained, receipt, report, reportBytes, inventory }) {
  if (!validCandidate(candidate)) throw new Error("a2-candidate-identity-unverified");
  if (!SHA.test(authority?.source ?? "") || !SHA.test(authority.workflowBlob ?? "")) throw new Error("a2-authority-unverified");
  if (!validId(workflowId) || !validId(run?.id) || !validId(attempt) || run.run_attempt !== attempt || run.workflow_id !== workflowId ||
    run.repository?.full_name !== A2_REPOSITORY || run.head_repository?.full_name !== A2_REPOSITORY ||
    run.head_sha !== authority.dispatchSha || run.head_branch !== "main" || run.path !== A2_WORKFLOW ||
    run.event !== "workflow_dispatch" || run.status !== "completed" || run.conclusion !== "success" ||
    run.display_title !== `A2 qualification ${candidate.source}`) throw new Error("a2-hosted-run-unverified");

  const transition = authority.r188Transition;
  if (Object.hasOwn(authority, "r188Transition")) {
    if (!transition || !same(transition.candidate, candidate)) throw new Error("a2-r188-candidate-mismatch");
    if (transition.schemaVersion !== 1 || !["transition", "same-pair"].includes(transition.kind) ||
        !SHA.test(transition.toolingTree ?? "") || !/^[a-f0-9]{64}$/.test(transition.approvalDigest ?? "")) {
      throw new Error("a2-r188-era-identity-unverified");
    }
  }
  const requiredSteps = new Map([
    ["Capture A2 observations", ["Authenticate enrolled A2 authority", "Verify trusted capture tooling",
      ...(transition ? ["Install candidate dependencies and Chromium"] : []),
      "Run A2 browser captures and fixtures", "Retain raw A2 observations"]],
    ["Independently assess A2 observations", ["Authenticate enrolled A2 authority",
      ...(transition ? ["Verify trusted assessment inputs", "Install trusted assessor dependencies"] : []),
      "Replay immutable historical A2 evidence", "Retrieve exact raw artifact", "Recompute A2 application and fixture acceptance",
      "Retain independent A2 assessment", "Bind retained A2 artifacts", "Retain A2 qualification receipt"]],
  ]);
  for (const [name, steps] of requiredSteps) {
    const matches = jobs.filter((job) => job.name === name);
    const selected = matches[0];
    if (matches.length !== 1 || selected.run_id !== run.id || selected.run_attempt !== attempt || selected.head_sha !== authority.dispatchSha ||
        selected.status !== "completed" || selected.conclusion !== "success") throw new Error("a2-required-job-unverified");
    let lastNumber = 0;
    for (const name of steps) {
      const step = selected.steps.filter((step) => step.name === name);
      if (step.length !== 1 || step[0].conclusion !== "success" || step[0].status !== "completed" ||
          !validId(step[0].number) || step[0].number <= lastNumber) throw new Error("a2-required-step-unverified");
      lastNumber = step[0].number;
    }
  }

  const execution = { repository: A2_REPOSITORY, authority, runId: run.id, attempt };
  verifyA2R188Inventory(inventory, execution, candidate);
  if (report.scope !== A2_SCOPE || !same(report.execution, execution) || Object.hasOwn(report, "r188Transition") ||
      !same(report.candidate, candidate) || !same(report.raw, inventory) ||
      !acceptedA2Assessment(report.assessment, candidate, authority)) {
    throw new Error("a2-independent-assessment-unverified");
  }
  if (!receipt || receipt.schemaVersion !== (transition ? 3 : 2) || Object.hasOwn(receipt, "r188Transition") ||
      receipt.repository !== A2_REPOSITORY ||
    receipt.scope !== A2_SCOPE || receipt.decision !== "A2_CURRENT_CANDIDATE_QUALIFIED" ||
    !same(receipt.candidate, candidate) || !same(receipt.authority, authority) ||
    receipt.runId !== run.id || receipt.attempt !== attempt ||
    receipt.historical?.decision !== "A2_IMMUTABLE_HISTORICAL_REPLAY_PASS" ||
    receipt.historical.source !== A2_HISTORICAL_PROFILE.source || receipt.historical.tree !== A2_HISTORICAL_PROFILE.tree ||
    !["actions-cache", "release-asset"].includes(receipt.historical.transport) ||
    !/^[1-9][0-9]{0,15}$/.test(receipt.historical.transportId ?? "") || !DIGEST.test(receipt.historical.transportDigest ?? "") ||
    (receipt.historical.transport === "release-asset" && receipt.historical.transportDigest !== `sha256:${A2_ARCHIVE_SHA256}`) ||
    receipt.historical.archiveSha256 !== A2_ARCHIVE_SHA256 || receipt.historical.files !== 194 || receipt.historical.manifests !== 3 ||
    receipt.raw?.id !== raw.id || receipt.raw.digest !== raw.digest ||
    receipt.raw.inventoryDigest !== digest(JSON.stringify(inventory)) || receipt.assessment?.id !== assessed.id ||
    receipt.assessment.digest !== assessed.digest || receipt.assessment.contentDigest !== digest(reportBytes)) throw new Error("a2-hosted-receipt-mismatch");
  return { decision: receipt.decision, candidate, scope: receipt.scope, authority, runId: run.id,
    attempt, rawArtifactId: raw.id, rawDigest: raw.digest, rawInventoryDigest: receipt.raw.inventoryDigest,
    assessmentArtifactId: assessed.id, assessmentDigest: assessed.digest, assessmentContentDigest: receipt.assessment.contentDigest,
    receiptArtifactId: retained.id, receiptDigest: retained.digest };
}

const digest = (bytes) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const transportLimits = { raw: 256 * 1024 * 1024, assessment: 4 * 1024 * 1024, receipt: 256 * 1024 };

export function rawInventory(root) {
  function visit(relative) {
    return readdirSync(join(root, relative), { withFileTypes: true }).flatMap((entry) => {
      const path = join(relative, entry.name);
      if (!/^[a-zA-Z0-9_.-]+$/.test(entry.name)) throw new Error("a2-raw-path-invalid");
      if (entry.isDirectory()) return visit(path);
      if (!entry.isFile()) throw new Error("a2-raw-special-file");
      return [path];
    });
  }
  return visit("").sort().map((path) => {
    const bytes = readFileSync(join(root, path));
    return { path, bytes: bytes.length, sha256: digest(bytes).slice(7) };
  });
}

function checkedArtifact(type, run, artifacts) {
  const matches = artifacts.filter((item) => item.name === `a2-${type}-${run.id}-${run.run_attempt}`);
  const item = matches[0];
  if (matches.length !== 1 || !validId(item.id) || !DIGEST.test(item.digest ?? "") || item.expired !== false ||
      !validId(item.size_in_bytes) || item.size_in_bytes > transportLimits[type] ||
      !Number.isFinite(Date.parse(item.expires_at)) || Date.parse(item.expires_at) <= Date.now() ||
      item.workflow_run?.id !== run.id || item.workflow_run.head_sha !== run.head_sha ||
      item.workflow_run.head_branch !== "main" || item.workflow_run.repository_id !== A2_REPOSITORY_ID ||
      item.workflow_run.head_repository_id !== A2_REPOSITORY_ID) throw new Error(`a2-${type}-artifact-unverified`);
  return item;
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
      if (size > artifact) throw new Error("a2-artifact-archive-too-large");
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  };
  return request;
}

async function extractArtifact(request, type, metadata, directory) {
  const bytes = await request(`/actions/artifacts/${metadata.id}/zip`, transportLimits[type]);
  if (bytes.length !== metadata.size_in_bytes || digest(bytes) !== metadata.digest) {
    throw new Error(`a2-${type}-archive-digest-mismatch`);
  }
  const archive = join(directory, type + ".zip");
  const destination = join(directory, type);
  writeFileSync(archive, bytes);
  const extract = resolve(dirname(fileURLToPath(import.meta.url)), "../extract-pages-artifact.py");
  execFileSync("python3", [extract, archive, destination]);
  if (type === "raw") return rawInventory(destination);
  const member = `a2-${type}.json`;
  if (!same(readdirSync(destination), [member])) throw new Error(`a2-${type}-unexpected-members`);
  const result = readFileSync(join(destination, member));
  if (result.length > transportLimits[type]) throw new Error(`a2-${type}-content-too-large`);
  return result;
}

async function findCandidateRun(request, workflowId, source, selectedRunId) {
  if (selectedRunId) {
    if (!/^[1-9][0-9]{0,15}$/.test(selectedRunId)) throw new Error("a2-hosted-run-id-invalid");
    return Number(selectedRunId);
  }
  const title = `A2 qualification ${source}`;
  for (let page = 1; ; page++) {
    const response = await request(`/actions/workflows/${workflowId}/runs?event=workflow_dispatch&branch=main&per_page=100&page=${page}`);
    if (!Array.isArray(response.workflow_runs)) throw new Error("a2-hosted-run-list-unverified");
    const selected = response.workflow_runs.find((run) => run.display_title === title);
    if (selected && validId(selected.id)) return selected.id;
    if (response.workflow_runs.length < 100 || page === 10) break;
  }
  throw new Error("a2-hosted-candidate-evidence-missing");
}

export async function verifyA2HostedCandidate({ candidate, repositoryRoot = process.cwd(), registry,
  selectedRunId = process.env.A2_QUALIFICATION_RUN_ID, token, request = makeGitHubClient(token),
  resolveAuthority = resolveA2Authority }) {
  if (!validCandidate(candidate)) throw new Error("a2-qualification-request-unverified");
  const workflow = await request("/actions/workflows/a2-qualification.yml");
  if (!validId(workflow.id) || workflow.path !== A2_WORKFLOW || workflow.state !== "active") {
    throw new Error("a2-hosted-workflow-unverified");
  }
  const id = await findCandidateRun(request, workflow.id, candidate.source, selectedRunId);
  const run = await request(`/actions/runs/${id}`);
  if (run.id !== id || !validId(run.run_attempt) || run.workflow_id !== workflow.id || run.path !== A2_WORKFLOW ||
      run.repository?.full_name !== A2_REPOSITORY || run.head_repository?.full_name !== A2_REPOSITORY ||
      run.event !== "workflow_dispatch" || run.head_branch !== "main" || run.conclusion !== "success" ||
      run.display_title !== `A2 qualification ${candidate.source}`) throw new Error("a2-hosted-run-unverified");
  const [jobList, artifactList] = await Promise.all([
    request(`/actions/runs/${id}/attempts/${run.run_attempt}/jobs?per_page=100`),
    request(`/actions/runs/${id}/artifacts?per_page=100`),
  ]);
  const jobs = jobList.jobs, artifacts = artifactList.artifacts;
  if (!Array.isArray(jobs) || !Array.isArray(artifacts) || jobs.length !== jobList.total_count ||
      artifacts.length !== artifactList.total_count) throw new Error("a2-hosted-evidence-incomplete");
  const raw = checkedArtifact("raw", run, artifacts);
  const assessed = checkedArtifact("assessment", run, artifacts);
  const retained = checkedArtifact("receipt", run, artifacts);
  if (new Set([raw.id, assessed.id, retained.id]).size !== 3) throw new Error("a2-distinct-artifacts-required");
  const directory = mkdtempSync(join(tmpdir(), "a2-admission-"));
  try {
    const receipt = JSON.parse(await extractArtifact(request, "receipt", retained, directory));
    const issuedAt = jobs.find((job) => job.name === "Independently assess A2 observations")
      ?.steps?.find((step) => step.name === "Retain A2 qualification receipt")?.completed_at;
    if (!Number.isFinite(Date.parse(issuedAt))) throw new Error("a2-hosted-issuance-time-unverified");
    const authority = resolveAuthority({ repositoryRoot, dispatchSha: run.head_sha, registry,
      issuedAt, issuing: false, profileId: receipt.authority?.profileId, candidateSource: candidate.source });
    const reportBytes = await extractArtifact(request, "assessment", assessed, directory);
    const inventory = await extractArtifact(request, "raw", raw, directory);
    return inspectA2HostedEvidence({ candidate, authority, workflowId: workflow.id, run, attempt: run.run_attempt,
      jobs, raw, assessed, retained, receipt, report: JSON.parse(reportBytes), reportBytes, inventory });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

export const replayA2HostedRetainedEvidence = replayRetainedA2Archive;

const LEGACY_RELEASE_CUTOFF = "e582eb023498b9bdc4b9cf396d1a2f572cdd2774";

export async function requireA2CandidateQualification({ repositoryRoot = process.cwd(), candidateSha,
  release = false, registry = process.env.A2_AUTHORITY_REGISTRY,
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
  if (!registry) throw new Error("a2-evidence-admission-blocked:authority-unconfigured");
  const origin = a2Git(repositoryRoot, "remote", "get-url", "origin");
  if (![`https://github.com/${A2_REPOSITORY}.git`, `https://github.com/${A2_REPOSITORY}`, `git@github.com:${A2_REPOSITORY}.git`].includes(origin)) {
    throw new Error("a2-evidence-admission-blocked:canonical-origin-required");
  }
  a2Git(repositoryRoot, "fetch", "--no-tags", "origin", "refs/heads/main:refs/remotes/origin/main");
  return verifyA2HostedCandidate({ candidate: a2CandidateIdentity(result), repositoryRoot, registry, token });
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
