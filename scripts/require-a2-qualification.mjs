// CI and release callers share the same source selection and enrolled verifier.
// No application or verifier module is imported from the candidate checkout.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { a2ConsumerPolicy, a2Digest, checkPull, historicalUpload, insist, pagesRun, preEnforcement,
  requireRepo, reviewedMerge, selectA2Run, uniqueJson, verifyA2Continuation } from "./release-run-identity.mjs";

const repository = "chau-hm/view-camera-simulator";
const sha = /^[0-9a-f]{40}$/;
export function eventCandidate({ eventName, ref, commit, event, report }) {
  if (!sha.test(commit ?? "")) throw Error("a2-event-commit-invalid");
  if (eventName === "pull_request") {
    const pr = event.pull_request;
    if (!sha.test(pr?.base?.sha ?? "") || !sha.test(pr?.head?.sha ?? "")) throw Error("a2-pr-parents-unavailable");
    return { source: commit, base: pr.base.sha, feature: pr.head.sha };
  }
  if (eventName !== "push" || event.deleted || event.after !== commit || event.ref !== ref) throw Error("a2-push-mismatch");
  if (ref !== "refs/heads/production") return { source: commit };
  const { promotedSourceSha: source, sourceTreeSha: tree } = report?.releaseProof ?? {};
  if (!sha.test(source ?? "") || !sha.test(tree ?? "") || report.releaseProof.eventAfterSha !== commit ||
      report.releaseProof.sourceIsVerifiedMainAncestor !== true || report.releaseProof.destinationTreeSha !== tree) {
    throw Error("a2-release-proof-missing");
  }
  return { source, tree, release: true };
}

// The legacy classifier authenticates the original receipt's dependency digest.
// Applicability additionally covers *every* regular file, including passive docs.
function inputGit(cwd, args, input) {
  return execFileSync("git", ["--no-replace-objects", ...args], {
    cwd, input, maxBuffer: 64 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"],
    env: { PATH: process.env.PATH, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "",
      GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_GRAFT_FILE: "/dev/null" },
  });
}

// ls-tree and --batch-check alone do not authenticate the stored object bodies.
// Batch by advertised size to avoid buffering the entire evidence corpus at once.
function verifyInputObjects(root, objects) {
  const ids = [...objects.keys()];
  const sizes = inputGit(root, ["cat-file", "--batch-check"], ids.join("\n") + "\n").toString().trimEnd().split("\n");
  if (sizes.length !== ids.length) throw Error("a2-object-response-incomplete");
  for (let i = 0; i < ids.length;) {
    const start = i;
    let size = 0;
    do {
      const length = Number(sizes[i].split(" ")[2]);
      if (!Number.isSafeInteger(length) || length < 0 || length > 32 * 1024 * 1024 ||
          sizes[i] !== `${ids[i]} ${objects.get(ids[i])} ${length}`) throw Error("a2-object-unverified");
      size += length;
      i++;
    } while (i < ids.length && size < 24 * 1024 * 1024);
    const bytes = inputGit(root, ["cat-file", "--batch"], ids.slice(start, i).join("\n") + "\n");
    let offset = 0;
    for (let j = start; j < i; j++) {
      const header = sizes[j];
      const body = offset + header.length + 1;
      const end = body + Number(header.split(" ")[2]);
      if (bytes.toString("latin1", offset, body) !== header + "\n" || bytes[end] !== 10 ||
          createHash("sha1").update(header.slice(41) + "\0").update(bytes.subarray(body, end)).digest("hex") !== ids[j]) {
        throw Error("a2-object-content-unverified");
      }
      offset = end + 1;
    }
    if (offset !== bytes.length) throw Error("a2-object-response-invalid");
  }
}

export async function compareA2Inputs({ repositoryRoot, trusted, source, measured }) {
  if (process.env.GIT_GRAFT_FILE || process.env.GIT_REPLACE_REF_BASE || process.env.GIT_NAMESPACE ||
      inputGit(repositoryRoot, ["for-each-ref", "refs/replace/"]).length) throw Error("a2-git-overlay");
  const load = name => import(pathToFileURL(join(trusted, "scripts/ground-glass-a2", name)).href);
  const { classifyA2Candidate } = await load("current-dependency-profile.mjs");
  const { a2CandidateIdentity } = await load("hosted-candidate.mjs");
  const objects = new Map();
  function object(oid, type) {
    if (objects.has(oid) && objects.get(oid) !== type) throw Error("a2-object-type-conflict");
    objects.set(oid, type);
  }
  function identify(candidateSha) {
    const result = classifyA2Candidate({ repositoryRoot, candidateSha });
    if (!result.dependencyDigest || result.unknownPaths.length || result.decision === "A2_DEPENDENCY_CLOSURE_UNRESOLVED") {
      throw Error("a2-input-unverified:" + result.reason);
    }
    for (const oid of [candidateSha, ...result.candidateParents]) object(oid, "commit");
    return a2CandidateIdentity(result);
  }
  function inventory(tree) {
    object(tree, "tree");
    const rows = new TextDecoder("utf-8", { fatal: true }).decode(
      inputGit(repositoryRoot, ["ls-tree", "-rtz", "--full-tree", tree])).split("\0");
    if (rows.pop() !== "") throw Error("a2-tree-incomplete");
    const paths = new Set(), entries = [];
    for (const row of rows) {
      const match = /^(040000 tree|100(?:644|755) blob) ([a-f0-9]{40})\t([a-zA-Z0-9_.→/-]+)$/.exec(row);
      if (!match) throw Error("a2-tree-entry-invalid");
      const [, header, oid, path] = match;
      const [mode, type] = header.split(" ");
      // Only ASCII and the existing arrow in historical evidence paths are
      // supported. Include directories in collision checks before descending.
      const key = path.toLowerCase();
      if (key.split("/").some(p => !p || p === ".git" || p.endsWith(".")) || paths.has(key)) {
        throw Error("a2-tree-path-invalid");
      }
      paths.add(key);
      object(oid, type);
      if (type === "blob") entries.push([path, mode, oid]);
    }
    for (const path of ["package.json", "package-lock.json", "index.html", "src/main.tsx", "src/render/GroundGlassRTT.tsx"]) {
      if (!entries.some(([name]) => name === path)) throw Error("a2-required-input-missing:" + path);
    }
    return entries;
  }
  const candidate = identify(source), original = measured === source ? candidate : identify(measured);
  const entries = inventory(candidate.tree);
  const prior = original.tree === candidate.tree ? entries : inventory(original.tree);
  verifyInputObjects(repositoryRoot, objects);
  if (!isDeepStrictEqual(entries, prior) || candidate.tree !== original.tree) throw Error("a2-fresh-qualification-required");
  return { candidate, original, inputs: { inventory: entries, digest: a2Digest(JSON.stringify(entries)), exceptions: [] } };
}

// AS2 is the enrolled superset of all 29 capture operands. Compare to E as
// well as to the other commit. Equal candidate inputs cannot approve a new tool.
export function measuredA2Profile({ trusted, report, candidate, authority, jobs }) {
  const { executionSha, workflowBlob, profileId } = authority;
  const file = (commit, path) => inputGit(trusted, ["cat-file", "blob", commit + ":" + path]);
  const { requiredPaths, optionalPaths } = JSON.parse(file(executionSha, "scripts/ground-glass-a2/authority-policy.json"));
  const listing = commit => inputGit(trusted, ["ls-tree", "-z", commit, "--", ...requiredPaths, ...optionalPaths]);
  const protectedInputs = listing(executionSha);
  if (!protectedInputs.equals(listing(candidate.source))) throw Error("a2-measured-tooling-mismatch");
  const renderer = a2Digest(file(candidate.source, "src/render/GroundGlassRTT.tsx")).slice(7);
  const { runtime, assessment, evidence } = report.assessment;
  const { resetFrames, tiltedFrames, rendererSourceSha256, ...observed } = runtime;
  const { browserVersions, adapters, executionBackends, transitionControls } = observed;
  const launchArgs = resetFrames[0]?.launchArgs;
  if (report.assessment.schema !== "a2-current-candidate-evidence/v1" ||
      report.assessment.candidate.repositoryIdentity !== "https://github.com/" + repository ||
      assessment.revision !== executionSha || !Object.keys(assessment.sourceFiles).length ||
      Object.entries(assessment.sourceFiles).some(([path, digest]) =>
        !/^scripts\/ground-glass-a2\/[a-z0-9-]+\.(?:mjs|ts)$/.test(path) ||
        a2Digest(file(executionSha, path)) !== "sha256:" + digest) ||
      evidence.fileCount !== report.raw.length || !report.raw.length || evidence.decisionsEmbeddedInInputIgnored !== true ||
      a2Digest(JSON.stringify(evidence.files)) !== "sha256:" + evidence.manifestSha256 ||
      !isDeepStrictEqual(evidence.files, report.raw.map(({ path, bytes, sha256 }) => ({ path, size: bytes, sha256 }))) ||
      !isDeepStrictEqual(rendererSourceSha256, [renderer]) || !Array.isArray(launchArgs) || !launchArgs.length ||
      ![browserVersions, adapters, executionBackends].every(list => Array.isArray(list) && list.length === 1 && list[0]) ||
      !transitionControls.rejectedPreviousFrame || !transitionControls.distinctResetRequestIds || !transitionControls.canonicalStateRestored ||
      resetFrames.length !== observed.resetFrameCount || tiltedFrames.length !== observed.tiltedFrameCount ||
      !resetFrames.length || !tiltedFrames.length || [...resetFrames, ...tiltedFrames].some(frame =>
        frame.source !== candidate.source || frame.rendererSha256 !== renderer || frame.browser !== browserVersions[0] ||
        frame.adapter !== adapters[0] || frame.executionBackend !== executionBackends[0] ||
        !isDeepStrictEqual(frame.launchArgs, launchArgs))) throw Error("a2-observed-profile-unverified");
  // Include the ordered job/step protocol and observed hardware/software profile
  // in the independently approved pin, excluding per-run IDs and product bytes.
  const environment = {
    profileId, executionSha, workflowBlob, scope: report.scope, protectedDigest: a2Digest(protectedInputs),
    packageDigest: a2Digest(file(candidate.source, "package.json")), lockDigest: a2Digest(file(candidate.source, "package-lock.json")),
    assessorFiles: assessment.sourceFiles, observed, launchArgs, resetTags: resetFrames.map(f => f.tag),
    tiltedTags: tiltedFrames.map(f => f.tag),
    jobs: jobs.map(({ name, labels, steps }) => ({ name, labels, steps: steps.map(s => [s.number, s.name]) })),
  };
  return { environment, environmentDigest: a2Digest(JSON.stringify(environment)), rendererSourceSha256: renderer };
}

function measuredA2Timeline(run, jobs, artifacts, result) {
  const time = value => {
    if (typeof value !== "string" || !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().replace(".000Z", "Z") !== value) throw Error("a2-measurement-time-invalid");
    return Date.parse(value);
  };
  const now = Date.now();
  let last = time(run.run_started_at);
  if (time(run.created_at) > last || time(run.updated_at) > now || run.repository?.id !== 1283640696 ||
      run.head_repository?.id !== 1283640696 || jobs.length !== 2 || jobs[0].id === jobs[1].id) {
    throw Error("a2-measurement-run-invalid");
  }
  for (const job of jobs) {
    if (!Number.isSafeInteger(job.id) || job.id <= 0 || job.head_branch !== "main" ||
        time(job.started_at) < last || time(job.completed_at) > time(run.updated_at)) throw Error("a2-measurement-job-invalid");
    last = time(job.started_at);
    let number = 0;
    for (const step of job.steps) {
      if (step.status !== "completed" || step.conclusion !== "success" || !Number.isSafeInteger(step.number) ||
          step.number <= number || time(step.started_at) < last || time(step.completed_at) < time(step.started_at) ||
          time(step.completed_at) > time(job.completed_at)) throw Error("a2-measurement-step-invalid");
      number = step.number;
      last = time(step.completed_at);
    }
    last = time(job.completed_at);
  }
  const uploads = [
    [jobs[0], "Retain raw A2 observations", result.rawArtifactId],
    [jobs[1], "Retain independent A2 assessment", result.assessmentArtifactId],
    [jobs[1], "Retain A2 qualification receipt", result.receiptArtifactId],
  ].map(([job, name, id]) => {
    const step = job.steps.find(s => s.name === name);
    const matches = artifacts.filter(a => a.id === id);
    const artifact = matches[0];
    if (matches.length !== 1 || !step || time(artifact.created_at) < time(step.started_at) ||
        time(artifact.created_at) > time(step.completed_at) || time(artifact.expires_at) <= now ||
        time(artifact.expires_at) > time(artifact.created_at) + 90 * 86400000) throw Error("a2-measurement-upload-invalid");
    return { artifact, step };
  });
  return { workflowId: run.workflow_id, startedAt: run.run_started_at, updatedAt: run.updated_at,
    issuedAt: uploads[2].step.completed_at, expiresAt: new Date(Math.min(...uploads.map(u => time(u.artifact.expires_at)))).toISOString(),
    jobs, artifacts: uploads.map(({ artifact: { id, name, created_at, expires_at, size_in_bytes, digest } }) =>
      ({ id, name, created_at, expires_at, size_in_bytes, digest })) };
}

export async function measureA2Inputs({ repositoryRoot, trusted, registry, policy, source, measured, runId, request }) {
  if (typeof runId !== "string" || !/^[1-9]\d{0,15}$/.test(runId) || !Number.isSafeInteger(Number(runId)) ||
      inputGit(trusted, ["rev-parse", "HEAD"]).toString().trim() !== policy.executionSha) throw Error("a2-measurement-selection-invalid");
  const { candidate, original, inputs } = await compareA2Inputs({ repositoryRoot, trusted, source, measured });
  const { verifyA2HostedCandidate, replayA2HostedRetainedEvidence } = await import(
    pathToFileURL(join(trusted, "scripts/ground-glass-a2/hosted-candidate.mjs")).href);
  // Keep the very responses examined by the enrolled reader. Never resolve a
  // second "latest" run or mix artifacts between attempts.
  const responses = new Map();
  const result = await verifyA2HostedCandidate({ candidate: original, repositoryRoot: trusted, registry, selectedRunId: runId,
    request: async (path, limit) => {
      const response = await request(path, limit);
      responses.set(path, response);
      return response;
    } });
  const path = "/actions/runs/" + runId;
  const run = responses.get(path);
  const jobs = responses.get(path + "/attempts/" + result.attempt + "/jobs?per_page=100").jobs;
  const artifacts = responses.get(path + "/artifacts?per_page=100").artifacts;
  if (result.authority.executionSha !== policy.executionSha || run.workflow_id !== policy.workflowId) {
    throw Error("a2-measurement-instrument-mismatch");
  }
  const timeline = measuredA2Timeline(run, jobs, artifacts, result);
  // Re-read only the two single-member ZIPs already checked by v7. Demand the
  // exact serialization emitted by the pinned producer (including unique keys).
  const folder = mkdtempSync(join(tmpdir(), "a2-profile-"));
  function member(kind, id) {
    const archive = join(folder, kind + ".zip");
    writeFileSync(archive, responses.get("/actions/artifacts/" + id + "/zip"));
    const bytes = execFileSync("unzip", ["-p", archive, "a2-" + kind + ".json"], { maxBuffer: 4 * 1024 * 1024 });
    const json = JSON.parse(bytes);
    if (!bytes.equals(Buffer.from(JSON.stringify(json, null, 2) + "\n"))) throw Error("a2-measurement-serialization-invalid");
    return { json, digest: a2Digest(bytes) };
  }
  try {
    const receipt = member("receipt", result.receiptArtifactId);
    const assessment = member("assessment", result.assessmentArtifactId);
    if (assessment.digest !== result.assessmentContentDigest) throw Error("a2-assessment-content-mismatch");
    const profile = measuredA2Profile({ trusted, report: assessment.json, candidate: original, authority: result.authority, jobs });
    if (profile.environmentDigest !== policy.environmentDigest) throw Error("a2-measurement-environment-mismatch");
    const replay = replayA2HostedRetainedEvidence({ repositoryRoot: trusted });
    if (replay.decision !== receipt.json.historical.decision || replay.archiveSha256 !== receipt.json.historical.archiveSha256 ||
        Date.parse(timeline.expiresAt) <= Date.now()) throw Error("a2-measurement-replay-unverified");
    return { candidate, decision: source === measured ? result.decision : "A2_EXISTING_QUALIFICATION_REUSABLE",
      scope: result.scope, inputs, measurement: { ...result, ...profile, ...timeline,
        receiptContentDigest: receipt.digest, historical: receipt.json.historical } };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function transport(path, limit) {
  const bytes = execFileSync("gh", ["api", "--allow-escape-sequences", "-H", "X-GitHub-Api-Version: 2026-03-10",
    "repos/" + repository + path], { timeout: 180000, maxBuffer: limit || 16 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  return limit ? bytes : uniqueJson(bytes);
}
const read = path => transport("/" + path);
const zero = "0".repeat(40);
const validSha = value => typeof value === "string" && sha.test(value) && value !== zero;
function featureBranch(branch) {
  insist(typeof branch === "string" && branch && !["main", "production"].includes(branch), "unsupported-branch");
  execFileSync("git", ["check-ref-format", "refs/heads/" + branch], { stdio: "ignore" });
  return branch;
}

export function originalEvent(env, bytes, candidate) {
  const event = uniqueJson(bytes);
  const { source, tree, parents } = candidate;
  const { GITHUB_EVENT_NAME: name, GITHUB_REF: ref } = env;
  requireRepo(event.repository);
  insist(validSha(source) && validSha(tree) && parents.every(validSha) && env.GITHUB_SHA === source &&
    env.GITHUB_REPOSITORY === repository && env.GITHUB_REPOSITORY_ID === "1283640696" &&
    env.GITHUB_WORKFLOW_SHA === source && env.GITHUB_WORKFLOW_REF === repository + "/.github/workflows/pages.yml@" + ref &&
    /^[1-9]\d*$/.test(env.GITHUB_RUN_ID) && /^[1-9]\d*$/.test(env.GITHUB_RUN_ATTEMPT), "event-context");
  const common = { name, ref, source, tree, parents, digest: a2Digest(bytes), repository, repositoryId: 1283640696,
    workflow: env.GITHUB_WORKFLOW_REF, ci: { runId: env.GITHUB_RUN_ID, attempt: Number(env.GITHUB_RUN_ATTEMPT) } };
  if (name === "pull_request") {
    const pr = event.pull_request;
    const [base, head] = parents;
    const branch = featureBranch(pr.head.ref);
    checkPull(pr, { number: event.number, base, head, branch });
    insist(["opened", "synchronize", "reopened"].includes(event.action) && pr.state === "open" &&
      parents.length === 2 && ref === "refs/pull/" + event.number + "/merge" &&
      (!pr.merge_commit_sha || pr.merge_commit_sha === source), "pr-event");
    return { ...common, role: "M", number: event.number, action: event.action, base, head, branch };
  }
  insist(name === "push" && ref.startsWith("refs/heads/") && event.ref === ref && event.after === source &&
    event.deleted === false && event.forced === false && typeof event.created === "boolean" &&
    (event.created ? event.before === zero : validSha(event.before) && event.before !== source), "push-event");
  const push = { ...common, before: event.before, after: source, created: event.created };
  if (ref === "refs/heads/main") {
    insist(!event.created && parents.length === 2 && parents[0] === event.before, "canonical-parents");
    return { ...push, role: "F", branch: "main", head: source };
  }
  return { ...push, role: "H", branch: featureBranch(ref.slice(11)), head: source };
}

function readHistory(trusted, identity, expected) {
  const { head, branch, number } = identity;
  const ci = pagesRun(read, identity, expected);
  const upload = historicalUpload(read, ci, head, branch, number);
  const log = transport("/actions/jobs/" + upload.job + "/steps/" + upload.binding + "/logs", 1024 * 1024);
  const matches = log.toString().match(/A2-HISTORY [1-9]\d* [a-f0-9]{64}\b/g);
  insist(isDeepStrictEqual(matches, ["A2-HISTORY " + upload.id + " " + upload.digest.slice(7)]), "history-log");
  const bytes = transport("/actions/artifacts/" + upload.id + "/zip", upload.size);
  insist(bytes.length === upload.size && a2Digest(bytes) === upload.digest, "history-digest");
  const folder = mkdtempSync(join(tmpdir(), "a2-history-"));
  try {
    const zip = join(folder, "result.zip"), out = join(folder, "files");
    writeFileSync(zip, bytes);
    execFileSync("python3", [join(trusted, "scripts/extract-pages-artifact.py"), zip, out]);
    const file = "historical-qualification-result.json";
    insist(isDeepStrictEqual(readdirSync(out), [file]), "history-members");
    const report = uniqueJson(readFileSync(join(out, file)));
    insist(["QUALIFIED", "QUALIFIED_WITH_LEGACY_ARCHIVAL", "NOT_APPLICABLE"].includes(report.decision), "history-failed");
    return { upload, record: report.a2Qualification, push: report.a2OriginalPush };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// Only the pre-adoption record has the smaller schema returned by v7.
// Project from the freshly authenticated reader, never from supplied keys.
const originalFields = ["decision", "candidate", "scope", "authority", "runId", "attempt",
  "rawArtifactId", "rawDigest", "rawInventoryDigest", "assessmentArtifactId", "assessmentDigest",
  "assessmentContentDigest", "receiptArtifactId", "receiptDigest"];

export function verifyPriorMeasurement(prior, measured, initial) {
  const expected = initial ? Object.fromEntries(originalFields.map(key => [key, measured[key]])) : measured;
  insist(originalFields.every(key => Object.hasOwn(prior, key)) && isDeepStrictEqual(prior, expected),
    "prior-measurement-changed");
}

function retainedDecision({ upload, record }, policy, role, source) {
  const { event, measurement, inputs, candidate } = record;
  const direct = measurement?.candidate?.source === source;
  insist(record.decision === (direct ? "A2_CURRENT_CANDIDATE_QUALIFIED" : "A2_EXISTING_QUALIFICATION_REUSABLE") &&
    measurement?.decision === "A2_CURRENT_CANDIDATE_QUALIFIED" && measurement.scope === record.scope &&
    measurement.environmentDigest === policy.environmentDigest && measurement.candidate.tree === candidate.tree &&
    originalFields.every(key => Object.hasOwn(measurement, key)) &&
    Array.isArray(inputs?.inventory) && inputs.inventory.length && inputs.digest === a2Digest(JSON.stringify(inputs.inventory)) &&
    isDeepStrictEqual(inputs.exceptions, []), "history-measurement-incomplete");
  insist(record.version === policy.version && record.policyDigest === policy.digest && record.role === role &&
    record.candidate.source === source && event.role === role && event.source === source &&
    event.tree === record.candidate.tree && isDeepStrictEqual(event.parents, record.candidate.parents) &&
    event.repository === repository && event.repositoryId === 1283640696 && /^sha256:[a-f0-9]{64}$/.test(event.digest) &&
    event.head === upload.head && event.branch === upload.branch && (event.number ?? null) === upload.number &&
    isDeepStrictEqual(record.ci, upload.ci) && isDeepStrictEqual(event.ci, upload.ci) &&
    record.applicability === "applicable-existing-evidence" && record.measurement?.candidate?.source, "history-record");
  return record;
}

function commitIdentity(root, source, bytes) {
  insist(validSha(source), "commit-invalid");
  if (bytes !== undefined) {
    const raw = Buffer.from(bytes, "base64");
    insist(raw.toString("base64") === bytes && raw.length <= 1024 * 1024 &&
      createHash("sha1").update("commit " + raw.length + "\0").update(raw).digest("hex") === source, "merge-bytes");
    inputGit(root, ["hash-object", "-w", "-t", "commit", "--stdin"], raw);
  }
  const [tree, ...parents] = inputGit(root, ["show", "-s", "--format=%T %P", source]).toString().trim().split(" ");
  return { source, tree, parents };
}

function integration(root, trusted, policy, selected) {
  const { source, tree, parents: [base, head] } = selected;
  const [pr] = read("commits/" + source + "/pulls?per_page=100");
  const number = pr.number, branch = featureBranch(pr.head.ref);
  checkPull(pr, { number, base, head, branch });
  const history = readHistory(trusted, { number, branch, head });
  const merge = history.record.candidate.source;
  const original = retainedDecision(history, policy, "M", merge);
  insist(typeof original.graph.commit === "string" && original.graph.merge === merge &&
    original.graph.head === head && original.graph.base === base && original.graph.number === number &&
    ["opened", "synchronize", "reopened"].includes(original.event.action), "original-graph");
  const actual = commitIdentity(root, merge, original.graph.commit);
  insist(merge !== source && actual.tree === tree && isDeepStrictEqual(actual.parents, [base, head]) &&
    original.candidate.tree === tree && isDeepStrictEqual(original.candidate.parents, actual.parents) &&
    original.event.base === base && original.event.ref === "refs/pull/" + number + "/merge" &&
    original.event.name === "pull_request" && original.event.workflow === repository +
      "/.github/workflows/pages.yml@" + original.event.ref, "merge-not-reviewed");
  const graph = { number, branch, head, base, merge, integration: history.upload };
  const review = reviewedMerge(read, policy, source, graph);
  return { graph: { ...graph, review }, prior: original.measurement, original };
}

function openGraph(root, git, event, main) {
  const { source, head, branch } = event;
  if (event.role === "M") {
    const pr = read("pulls/" + event.number);
    checkPull(pr, event);
    insist(main === event.base && pr.state === "open" && pr.merge_commit_sha === source, "stale-merge");
    return { base: main, head, number: pr.number, merge: source,
      commit: inputGit(root, ["cat-file", "commit", source]).toString("base64") };
  }
  const path = branch.split("/").map(encodeURIComponent).join("/");
  insist(read("git/ref/heads/" + path).object.sha === head, "stale-feature");
  if (!event.created) git("merge-base", "--is-ancestor", event.before, head);
  const prs = read("pulls?state=open&base=main&head=" + encodeURIComponent("chau-hm:" + branch) + "&per_page=100");
  insist(Array.isArray(prs) && prs.length <= 1, "ambiguous-pr");
  if (!prs.length) return { head };
  const pr = read("pulls/" + prs[0].number);
  checkPull(pr, { number: prs[0].number, base: main, head, branch });
  insist(pr.state === "open" && validSha(pr.merge_commit_sha), "pending-merge");
  const merge = pr.merge_commit_sha;
  git("fetch", "--no-tags", "--no-write-fetch-head", "origin", "refs/pull/" + pr.number + "/merge");
  insist(isDeepStrictEqual(commitIdentity(root, merge).parents, [main, head]) &&
    git("ls-remote", "origin", "refs/pull/" + pr.number + "/merge").split(/\s/)[0] === merge, "stale-merge");
  return { head, base: main, number: pr.number, merge };
}

function baseMeasurement(root, trusted, policy, base) {
  const initial = base === policy.source;
  const history = readHistory(trusted, { head: base, branch: "main" }, initial ? policy.ci : undefined);
  const { tree, parents } = commitIdentity(root, base);
  const record = history.record;
  insist(record.candidate.source === base && record.candidate.tree === tree && parents.length === 2 &&
    isDeepStrictEqual(record.candidate.parents, parents), "base-identity");
  if (initial) {
    const push = history.push;
    insist(push?.role === "F" && push.name === "push" && push.source === base && push.tree === tree &&
      isDeepStrictEqual(push.parents, parents) && isDeepStrictEqual(push.ci, policy.ci) &&
      push.before === parents[0] && push.after === base && push.ref === "refs/heads/main" &&
      push.repository === repository && push.repositoryId === 1283640696 && /^sha256:[0-9a-f]{64}$/.test(push.digest),
      "epoch-push-unverified");
    insist(record.decision === "A2_CURRENT_CANDIDATE_QUALIFIED" && !record.version &&
      record.runId === policy.runId && record.attempt === policy.attempt, "epoch-not-qualified");
  } else {
    retainedDecision(history, policy, "F", base);
    insist(record.event.before === parents[0] && record.event.after === base && record.event.name === "push" &&
      record.event.ref === "refs/heads/main", "prior-push");
  }
  return { prior: initial ? record : record.measurement, reference: history.upload, initial, original: record };
}

async function applicability({ repositoryRoot, trusted, registry, policy, git, selected, release, ci }) {
  const { source, tree, parents } = selected;
  const main = read("git/ref/heads/main").object.sha;
  insist(policy.head === source && git("rev-parse", "refs/remotes/origin/main") === main &&
    !git("status", "--porcelain", "--untracked-files=all", "--ignored", "--", ".", ":(exclude)node_modules") &&
    !git("ls-files", "-v").split("\n").some(line => !line.startsWith("H ")), "checkout-overlay");
  git("merge-base", "--is-ancestor", policy.source, main);
  let event, history;
  if (release) {
    insist(main === source && ci && parents.length === 2, "release-source");
    history = readHistory(trusted, { head: source, branch: "main" }, ci);
    event = retainedDecision(history, policy, "F", source).event;
    insist(event.ref === "refs/heads/main" && event.name === "push" && event.after === source &&
      event.before === parents[0] && event.created === false && event.workflow === repository +
      "/.github/workflows/pages.yml@refs/heads/main", "push-substitution");
  } else {
    event = originalEvent(process.env, readFileSync(process.env.GITHUB_EVENT_PATH), selected);
    pagesRun(read, event, event.ci, true);
  }
  const { role } = event;
  if (role === "F") insist(main === source && parents.length === 2 && event.before === parents[0], "stale-main");
  const state = role === "F" ? integration(repositoryRoot, trusted, policy, selected)
    : { graph: openGraph(repositoryRoot, git, event, main) };
  const { graph } = state;
  let { prior, original } = state;
  let initial = false;
  let measured = source;
  let run = selectA2Run(read, measured);
  if (run) prior = undefined;
  else {
    if (role === "H" && graph.merge) {
      measured = graph.merge;
      run = selectA2Run(read, measured);
    }
    if (!run) {
      if (!prior && graph.base) {
        const base = baseMeasurement(repositoryRoot, trusted, policy, graph.base);
        graph.reference = base.reference;
        ({ prior, initial, original } = base);
      }
      insist(prior, "fresh-qualification-required");
      measured = prior.candidate.source;
      if (measured !== graph.merge && measured !== graph.base) {
        // A prior canonical result may point directly at a retired merge.
        // Fetch the original object by ID only, never synthesize its bytes.
        insist(validSha(measured), "original-source-invalid");
        git("fetch", "--no-tags", "--no-write-fetch-head", "origin", measured);
      }
      run = selectA2Run(read, measured);
      insist(run && prior.runId === run.id && prior.attempt === run.run_attempt, "prior-measurement-stale");
    }
  }
  const evidence = await measureA2Inputs({ repositoryRoot, trusted, registry, policy, source, measured,
    runId: String(run.id), request: transport });
  const m = evidence.measurement;
  if (original) {
    const { candidate: checked, inputs } = await compareA2Inputs({ repositoryRoot, trusted,
      source: original.candidate.source, measured: source });
    insist(isDeepStrictEqual(checked, original.candidate) && (initial || isDeepStrictEqual(original.inputs, inputs)),
      "prior-inventory-changed");
  }
  insist(m.attempt === run.run_attempt, "prior-measurement-stale");
  if (prior) verifyPriorMeasurement(prior, m, initial);
  const result = { ...evidence, version: policy.version, policyDigest: policy.digest, role, ci: event.ci,
    applicability: "applicable-existing-evidence", graph, event };
  insist(read("git/ref/heads/main").object.sha === main, "main-moved");
  if (!release) {
    pagesRun(read, event, event.ci, true);
    const current = selectA2Run(read, measured);
    insist(current?.id === m.runId && current.run_attempt === m.attempt, "measurement-moved");
    if (role === "F") {
      const currentMerge = integration(repositoryRoot, trusted, policy, selected);
      insist(isDeepStrictEqual(currentMerge.graph, graph), "integration-moved");
    } else {
      const { reference, ...expected } = graph;
      insist(isDeepStrictEqual(openGraph(repositoryRoot, git, event, main), expected), "pr-moved");
      if (reference) pagesRun(read, reference, reference.ci);
    }
    return result;
  }
  insist(isDeepStrictEqual(result, history.record), "canonical-result-changed");
  const bound = { ...result, history: history.upload };
  verifyA2Continuation(bound, read);
  return bound;
}

export async function requireA2({ source, tree, base, feature, ci, release = false, repositoryRoot = process.cwd() }) {
  const git = (...args) => execFileSync("git", ["--no-replace-objects", ...args], {
    cwd: repositoryRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, GIT_GRAFT_FILE: "/dev/null", GIT_TERMINAL_PROMPT: "0" },
  }).trim();
  if (!sha.test(source ?? "") || git("rev-parse", "--verify", source + "^{commit}") !== source ||
      (release && (!sha.test(tree ?? "") || git("rev-parse", source + "^{tree}") !== tree))) throw Error("a2-source-mismatch");
  if (!["https://github.com/" + repository, "https://github.com/" + repository + ".git",
    "git@github.com:" + repository + ".git"].includes(git("remote", "get-url", "origin"))) throw Error("a2-origin-invalid");
  const policy = a2ConsumerPolicy();
  if (!policy && release && git("merge-base", preEnforcement, source) === source) {
    return { decision: "A2_PRE_POLICY_RELEASE_SOURCE", source, tree, cutoff: preEnforcement };
  }

  const registry = process.env.A2_AUTHORITY_REGISTRY;
  const authority = uniqueJson(registry || "{}").activeSource;
  if (!sha.test(authority ?? "")) throw Error("a2-authority-unconfigured");
  git("fetch", "--no-tags", "origin", "refs/heads/main:refs/remotes/origin/main");
  if (git("merge-base", authority, "refs/remotes/origin/main") !== authority) throw Error("a2-authority-not-canonical");

  const root = mkdtempSync(join(tmpdir(), "a2-enrolled-"));
  const trusted = join(root, "authority");
  const load = name => import(pathToFileURL(join(trusted, "scripts/ground-glass-a2", name)).href);
  let attached = false;
  try {
    git("worktree", "add", "--detach", trusted, authority);
    attached = true;
    const { resolveA2Authority } = await load("authority-profile.mjs");
    // Authenticate the active toolchain. Receipts are independently resolved
    // against their own dispatch, profile and authenticated upload time.
    resolveA2Authority({ repositoryRoot: trusted, registry, dispatchSha: authority,
      issuing: true, issuedAt: new Date().toISOString() });
    const { qualificationSource } = await load("qualification-source.mjs");
    const selected = qualificationSource(repositoryRoot, source, { base, feature });
    if (policy) {
      // Current issuance and original receipt verification have different
      // clocks. A rotation cannot silently select a different original reader.
      const original = policy.executionSha;
      if (original === authority) return await applicability({ repositoryRoot, trusted, registry, policy, git, selected, release, ci });
      const entry = uniqueJson(registry).profiles.find(p => p.source === original);
      insist(entry?.status === "retired" && git("merge-base", original, "refs/remotes/origin/main") === original,
        "historical-issuer-ineligible");
      const reader = join(root, "original");
      git("worktree", "add", "--detach", reader, original);
      try {
        return await applicability({ repositoryRoot, trusted: reader, registry, policy, git, selected, release, ci });
      } finally {
        git("worktree", "remove", reader);
      }
    }
    const { requireA2CandidateQualification } = await load("hosted-candidate.mjs");
    const result = await requireA2CandidateQualification({ repositoryRoot: trusted, candidateSha: source, registry });
    if (!["A2_CURRENT_CANDIDATE_QUALIFIED", "A2_EXISTING_QUALIFICATION_REUSABLE"].includes(result?.decision) ||
        result.candidate?.source !== source || result.candidate.tree !== selected.tree ||
        JSON.stringify(result.candidate.parents) !== JSON.stringify(selected.parents) ||
        !/^[a-f0-9]{64}$/.test(result.candidate.dependencyDigest ?? "")) throw Error("a2-admission-mismatch");
    return result;
  } finally {
    if (attached) git("worktree", "remove", trusted);
    rmdirSync(root);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { GITHUB_REPOSITORY, GITHUB_EVENT_NAME: eventName, GITHUB_REF: ref, GITHUB_SHA: commit,
    GITHUB_EVENT_PATH, A2_HISTORICAL_REPORT } = process.env;
  if (GITHUB_REPOSITORY !== repository) throw Error("a2-repository-mismatch");
  if (execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim() !== commit) {
    throw Error("a2-checkout-mismatch");
  }
  const json = path => uniqueJson(readFileSync(path));
  const selected = eventCandidate({ eventName, ref, commit, event: json(GITHUB_EVENT_PATH),
    report: ref === "refs/heads/production" ? json(A2_HISTORICAL_REPORT) : undefined });
  const report = json(A2_HISTORICAL_REPORT);
  insist(!Object.hasOwn(report, "a2Qualification"), "duplicate-result");
  try {
    const result = await requireA2(selected);
    // Preserve the predecessor's exact main push for a possible first
    // adoption. Legacy non-merge pushes cannot bootstrap a new epoch.
    if (!result.version && ref === "refs/heads/main" && result.candidate?.parents?.length === 2 &&
        eventName === "push" && json(GITHUB_EVENT_PATH).before === result.candidate.parents[0]) {
      report.a2OriginalPush = originalEvent(process.env, readFileSync(GITHUB_EVENT_PATH), result.candidate);
    }
    report.a2Qualification = result;
    console.log(JSON.stringify({ decision: result.decision, source: selected.source, role: result.role }));
  } catch (error) {
    report.a2Qualification = { source: selected.source, applicability:
      error.message === "a2-fresh-qualification-required" ? "fresh-qualification-required" : "blocked" };
    throw error;
  } finally {
    writeFileSync(A2_HISTORICAL_REPORT, JSON.stringify(report) + "\n");
  }
}
