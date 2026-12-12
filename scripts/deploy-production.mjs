import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listQualifiedArtifacts, verifyQualifiedArtifact, verifyIssuerEvidence } from './qualified-artifact-verify.mjs';
import { prepareQualifiedArchive } from './retained-qualified-archive.mjs';
import { verifyRetainedRelease, githubReadStatus, observeReleaseRead, readReleaseEvidence, CHILD_TRANSPORT_WAITS, transientReleaseTransport, evidenceTimeout } from './retained-release.mjs';
import { acquireQualifiedInventory } from './deploy-qualified-inventory.mjs';
import { main as candidateRequest } from './release-candidate.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = 'chau-hm/view-camera-simulator';
const sha = (v) => /^[a-f0-9]{40}$/.test(v ?? '');
const id = (v) => typeof v === 'number' ? Number.isSafeInteger(v) && v > 0 : typeof v === 'string' && /^[1-9][0-9]{0,15}$/.test(v);
const fail = (s) => { throw Error(s); };
const gh = (...args) => execFileSync('gh', args, { cwd: root, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const api = (path) => JSON.parse(gh('api', `repos/${repo}/${path}`));
const download = (artifact) => execFileSync('gh', ['api', `repos/${repo}/actions/artifacts/${artifact}/zip`], { cwd: root, maxBuffer: 128 * 1024 * 1024 });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const policy = () => JSON.parse(readFileSync(resolve(root, 'scripts/qualified-artifact-invalidations.json'), 'utf8'));
const note = (line) => { console.log(line); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`); };
const seconds = (start) => `${((Date.now() - start) / 1000).toFixed(1)} s`;

export function releaseIdentity(r) {
  return { tag: r.tag, releaseId: r.releaseId, tagObjectId: r.tagObjectId, descriptorAssetId: r.descriptorAssetId, archiveAssetId: r.archiveAssetId, descriptorSha256: r.descriptorSha256, archiveSha256: r.archiveSha256, source: r.descriptor.source, tree: r.descriptor.tree, recordSha256: r.descriptor.recordSha256, contentDigest: r.descriptor.contentDigest };
}
export function qualificationIdentity(p) {
  const d = p.descriptor;
  return { issuerRun: d.issuerRun, issuerAttempt: d.issuerAttempt, artifactId: d.qualifiedArtifactId, source: d.source, tree: d.tree, recordSha256: d.recordSha256, contentDigest: d.contentDigest, archiveSha256: d.archiveSha256 };
}
function findRetained(tag, freshRetention) {
  if (freshRetention) return verifyRetainedRelease(tag, { invalidations: policy, freshRetention });
  const endpoint = `repos/${repo}/releases/tags/${tag}`;
  const result = spawnSync('gh', ['api', endpoint], { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) {
    if (/\(HTTP 404\)/.test(result.stderr ?? '')) {
      const ref = spawnSync('gh', ['api', `repos/${repo}/git/ref/tags/${tag}`], { cwd: root, encoding: 'utf8' });
      if (ref.status !== 0 && /\(HTTP 404\)/.test(ref.stderr ?? '')) return null;
      fail('retained-release-incomplete-or-unavailable');
    }
    fail('retained-release-metadata-unavailable');
  }
  return verifyRetainedRelease(tag, { invalidations: policy() });
}
export async function findQualified(source, {
  readHistory = () => git('rev-list', '--first-parent', 'refs/remotes/origin/main').split('\n'),
  inspect = (s) => verifyQualifiedArtifact(s, { invalidations: policy(), inspectionOnly: true }),
  verify = (s) => verifyQualifiedArtifact(s, { invalidations: policy() }),
  ...acquisition
} = {}) {
  const pages = await acquireQualifiedInventory(source, acquisition);
  const history = readHistory();
  try {
    return listQualifiedArtifacts({ pages, history, source, inspect, verify });
  } catch (e) {
    if (e.message !== 'qualified-list-no-available-artifact') throw e;
    assertExpiredQualificationsUnrelated(pages, source, { history });
    return null;
  }
}
export function assertExpiredQualificationsUnrelated(pages, source, { history, readApi = api, issuerHistory = (issuer) => git('rev-list', '--first-parent', issuer).split('\n'), issuerWorkflowExists = (issuer) => sha(git('rev-parse', `${issuer}:.github/workflows/qualified-artifact.yml`)) } = {}) {
  if (!sha(source) || !Array.isArray(history) || !history.includes(source)) fail('qualified-expiry-source-history-unverified:NOT_DEPLOYED');
  for (const artifact of pages.flatMap((page) => page.artifacts)) {
    const match = /^qualified-pages-([1-9][0-9]*)-([1-9][0-9]*)$/.exec(artifact.name ?? '');
    if (artifact.expired === true && artifact.name?.startsWith('qualified-pages-') && !match) fail(`qualified-expired-evidence-unresolved:source=${source}:artifact=${artifact.id ?? 'unknown'}:issuer_run=unknown:attempt=unknown:reason=artifact-name-invalid:NOT_DEPLOYED`);
    if (!match || artifact.expired !== true) continue;
    const [, runId, attempt] = match;
    const stop = (reason) => fail(`qualified-expired-evidence-unresolved:source=${source}:artifact=${artifact.id ?? 'unknown'}:issuer_run=${runId}:attempt=${attempt}:reason=${reason}:NOT_DEPLOYED`);
    if (!id(artifact.id) || !id(runId) || !id(attempt) || String(artifact.workflow_run?.id) !== runId || artifact.workflow_run?.head_branch !== 'main' || !sha(artifact.workflow_run?.head_sha) || artifact.workflow_run?.repository_id !== 1283640696 || artifact.workflow_run?.head_repository_id !== 1283640696) stop('artifact-association-unverified');
    let run, ancestry;
    try {
      run = verifyIssuerEvidence({ runId, attempt }, { api: readApi, canonicalIssuer: (issuer) => history.includes(issuer) && issuerWorkflowExists(issuer) });
      if (run.head_sha !== artifact.workflow_run.head_sha) stop('issuer-artifact-source-mismatch');
      ancestry = issuerHistory(run.head_sha);
      if (!Array.isArray(ancestry) || ancestry[0] !== run.head_sha || ancestry.some((commit) => !sha(commit))) stop('issuer-history-invalid');
    } catch (error) {
      if (error.message?.startsWith('qualified-expired-evidence-unresolved:')) throw error;
      stop('issuer-evidence-or-history-unavailable');
    }
    if (ancestry.includes(source)) stop('selected-source-was-eligible-at-issuer');
  }
}
function verifyQualified(selection) {
  return prepareQualifiedArchive(selection, { invalidations: policy(), download });
}
function dispatch(workflow, inputs) {
  // A failed or unreadable dispatch response is ambiguous: never retry it.
  let result;
  try {
    result = JSON.parse(execFileSync('gh', ['api', '--method', 'POST', '-H', 'X-GitHub-Api-Version: 2026-03-10', `repos/${repo}/actions/workflows/${workflow}/dispatches`, '--input', '-'], { cwd: root, encoding: 'utf8', input: JSON.stringify({ ref: 'main', inputs }), maxBuffer: 1024 * 1024 }));
  } catch { fail(`CHILD_DISPATCH_OUTCOME_UNCERTAIN:${workflow}`); }
  return parseDispatchResult(result, workflow);
}
export function parseDispatchResult(result, workflow) {
  if (!id(result?.workflow_run_id) || result.html_url !== `https://github.com/${repo}/actions/runs/${result.workflow_run_id}` || result.run_url !== `https://api.github.com/repos/${repo}/actions/runs/${result.workflow_run_id}`) fail(`CHILD_DISPATCH_OUTCOME_UNCERTAIN:${workflow}`);
  return String(result.workflow_run_id);
}
class ChildIdentityError extends Error {}
const childRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const childText = (value) => typeof value === 'string' && value.length > 0 && !/[\s\p{Cc}]/u.test(value);
const workflowPath = (value) => childText(value) && /^\.github\/workflows\/[^/]+\.ya?ml$/.test(value);
const repositoryName = (value) => childText(value) && /^[^/]+\/[^/]+$/.test(value);

function requireChildField(field, value, valid, expected, prefix = 'child-run-identity-mismatch') {
  // Never interpolate the API value. No identity failure is eligible for observation retry.
  const reason = value == null ? 'missing' : !valid(value) ? 'malformed'
    : expected !== undefined && String(value) !== String(expected) ? 'contradictory' : null;
  if (reason) throw new ChildIdentityError(`${prefix}:${field}:${reason}`);
}
function validateChildRun(runId, workflow, main, run, observedWorkflowId) {
  requireChildField('run', run, childRecord);
  requireChildField('run-id', run.id, id, runId);
  requireChildField('attempt', run.run_attempt, (v) => Number.isSafeInteger(v) && v > 0, 1);
  requireChildField('workflow-path', run.path, workflowPath, `.github/workflows/${workflow}`);
  requireChildField('event', run.event, childText, 'workflow_dispatch');
  requireChildField('branch', run.head_branch, childText, 'main');
  requireChildField('head-sha', run.head_sha, (v) => typeof v === 'string' && sha(v), main);
  for (const [field, repository] of [['repository', run.repository], ['head-repository', run.head_repository]]) {
    requireChildField(field, repository, childRecord);
    requireChildField(field, repository.full_name, repositoryName, repo);
  }
  requireChildField('workflow-id', run.workflow_id, id, observedWorkflowId);
}
function validateChildWorkflow(run, wf) {
  const prefix = 'child-workflow-identity-mismatch';
  requireChildField('workflow', wf, childRecord, undefined, prefix);
  requireChildField('workflow-id', wf.id, id, run.workflow_id, prefix);
  requireChildField('workflow-path', wf.path, workflowPath, run.path, prefix);
}
function childJobs(runId, main, inv) {
  if (!Array.isArray(inv?.jobs) || inv.total_count !== inv.jobs.length || inv.jobs.some((j) => !id(j?.id) || String(j.run_id) !== runId || j.run_attempt !== 1 || j.head_sha !== main) || new Set(inv.jobs.map((j) => String(j.id))).size !== inv.jobs.length) fail('child-job-inventory-invalid');
  return inv.jobs;
}
export function validateChild(runId, workflow, main, run, wf, inv) {
  validateChildRun(runId, workflow, main, run);
  validateChildWorkflow(run, wf);
  return { run, jobs: childJobs(runId, main, inv) };
}
function child(runId, workflow, main, readApi, identity) {
  const run = readApi(`actions/runs/${runId}/attempts/1`);
  validateChildRun(runId, workflow, main, run, identity.workflowId);
  // All other run identity fields have fixed expectations from dispatch. Pin this
  // one across polls, even when a subsequent workflow or jobs GET fails.
  identity.workflowId ??= String(run.workflow_id);
  validateChildWorkflow(run, readApi(`actions/workflows/${run.workflow_id}`));
  if (run.status === 'completed' && run.conclusion !== 'success') fail(`CHILD_WORKFLOW_FAILED:${workflow}:${runId}`);
  return { run, jobs: childJobs(runId, main, readApi(`actions/runs/${runId}/attempts/1/jobs?per_page=100`)) };
}
export async function waitFor(runId, workflow, main, { readApi, pause = wait, now = Date.now, log = console.log, parentDeadline = Infinity, dispatchedAt } = {}) {
  const started = now();
  const identity = {};
  let observations = 0;
  const deadline = Math.min(started + 90 * 60 * 1000, parentDeadline);
  const read = (path) => {
    const timeout = evidenceTimeout(deadline, now);
    return readApi ? readApi(path, timeout) : JSON.parse(readReleaseEvidence(path, timeout));
  };
  while (now() < deadline) {
    let evidence;
    try {
      evidence = await observeReleaseRead(() => {
        observations++;
        return child(runId, workflow, main, read, identity);
      }, {
        label: `child/${workflow}/${runId}/attempt/1`,
        retryHttp: transientReleaseTransport, waits: CHILD_TRANSPORT_WAITS, pause, now, deadline, log,
      });
    } catch (error) {
      if (error instanceof ChildIdentityError) fail(`${error.message}:run=${runId}:attempt=1:workflow=${workflow}:source=${main}:observations=${observations}:elapsed_ms=${now() - (dispatchedAt ?? started)}`);
      // Preserve the existing short visibility window for a new dispatch.
      if (now() - started < 30000 && now() + 3000 < deadline && githubReadStatus(error) === 404) { await pause(3000); continue; }
      if (now() >= deadline || error.message?.includes('exhausted=deadline')) fail(`CHILD_OBSERVATION_TIMEOUT:${workflow}:${runId}:${error.message?.startsWith('release-evidence-unavailable:') ? error.message : 'request-budget-exhausted'}`);
      throw error;
    }
    if (evidence.run.status === 'completed') return evidence;
    await pause(Math.min(15000, deadline - now()));
  }
  fail(`CHILD_OBSERVATION_TIMEOUT:${workflow}:${runId}`);
}
function issuerArtifact(runId) {
  const inv = api(`actions/runs/${runId}/artifacts?per_page=100`);
  if (!Array.isArray(inv.artifacts) || inv.total_count !== inv.artifacts.length || new Set(inv.artifacts.map((a) => String(a.id))).size !== inv.artifacts.length) fail('issuer-artifact-inventory-invalid');
  const matching = inv.artifacts.filter((a) => a.name === `qualified-pages-${runId}-1` && a.expired === false && id(a.id));
  if (matching.length !== 1) fail('issuer-artifact-unavailable');
  return String(matching[0].id);
}
function checkMain(main) {
  const refs = git('ls-remote', '--heads', 'origin', 'refs/heads/main').split(/\s+/);
  if (refs[0] !== main || refs[1] !== 'refs/heads/main') fail('CANONICAL_MAIN_MOVED_RETRY');
}

// The state machine is deliberately limited to the three existing release stages.
// Injected operations let tests exercise the actual sequencing without dispatch.
export async function orchestrate({ mode, version, main, plan }, ops) {
  if (!sha(main) || !['latest', 'source', 'release'].includes(mode) || typeof plan !== 'boolean') fail('release-request-invalid');
  const source = mode === 'latest' ? main : mode === 'source' ? version : /^vcs-[a-f0-9]{40}$/.test(version ?? '') ? version.slice(4) : '';
  if (!sha(source) || (mode === 'latest' && version) || (mode === 'source' && !sha(version))) fail('release-target-invalid');
  const tag = `vcs-${source}`;
  const stages = { candidate: { result: 'Not required', duration: '—', run: null }, qualification: { result: 'Reused', duration: '—', run: null }, retention: { result: 'Reused', duration: '—', run: null } };
  ops.note(`TARGET_SELECTED source=${source} tag=${tag}`);
  let retained = await ops.retained(tag);
  if (!retained && mode === 'release') fail('retained-release-not-found');
  if (!retained) {
    let q = await ops.qualified(source);
    let requestedCandidate;
    if (!q) {
      const candidateStarted = Date.now();
      const request = await ops.candidate(source);
      stages.candidate = { result: 'Verified', duration: seconds(candidateStarted), run: request?.selection?.candidate?.ciId ?? null };
      const c = request?.selection?.candidate;
      if (request?.selection?.state !== 'ELIGIBLE_FOR_PREFLIGHT' || c?.source !== source) fail('exact-source-candidate-unavailable');
      requestedCandidate = c;
      ops.note(`QUALIFICATION_REQUIRED source=${source} candidate=${c.artifactId}`);
      if (plan) return { status: 'PLAN_QUALIFICATION_REQUIRED', source, candidate: c.artifactId };
      await ops.checkMain(main);
      const qualificationStarted = Date.now();
      const run = await ops.dispatch('qualified-artifact.yml', { source_sha: source, ci_run: c.ciId, ci_attempt: c.ciAttempt, producer_run: c.producerId, producer_attempt: c.producerAttempt, artifact_id: c.artifactId });
      const dispatchedAt = Date.now();
      ops.note(`QUALIFICATION_DISPATCHED https://github.com/${repo}/actions/runs/${run}`);
      await ops.waitFor(run, 'qualified-artifact.yml', main, dispatchedAt);
      stages.qualification = { result: 'Completed', duration: seconds(qualificationStarted), run };
      const artifact = await ops.issuerArtifact(run);
      q = { issuerRun: run, issuerAttempt: 1, artifactId: artifact };
    } else ops.note(`QUALIFICATION_REUSED run=${q.issuerRun} artifact=${q.artifactId}`);
    if (!stages.qualification.run) stages.qualification.run = String(q.issuerRun);
    const prepared = await ops.verifyQualified({ runId: String(q.issuerRun), attempt: String(q.issuerAttempt), artifactId: String(q.artifactId) });
    const pin = qualificationIdentity(prepared);
    if (pin.source !== source || pin.issuerRun !== String(q.issuerRun) || pin.issuerAttempt !== String(q.issuerAttempt) || pin.artifactId !== String(q.artifactId) || (q.recordSha256 && (pin.recordSha256 !== q.recordSha256 || pin.contentDigest !== q.contentDigest || pin.tree !== q.tree))) fail('qualified-selection-changed');
    if (requestedCandidate && (prepared.content?.candidate?.id !== requestedCandidate.artifactId || prepared.content.candidate.transportDigest !== requestedCandidate.transportDigest || prepared.content.candidate.transportSize !== requestedCandidate.transportSize || String(prepared.content.ci?.runId) !== requestedCandidate.ciId || String(prepared.content.ci?.attempt) !== requestedCandidate.ciAttempt || String(prepared.content.producer?.runId) !== requestedCandidate.producerId || String(prepared.content.producer?.attempt) !== requestedCandidate.producerAttempt || pin.tree !== requestedCandidate.sourceTree)) fail('qualified-candidate-identity-mismatch');
    ops.note(`RETENTION_REQUIRED source=${source} record=${pin.recordSha256}`);
    if (plan) return { status: 'PLAN_RETENTION_REQUIRED', source, qualification: pin };
    await ops.checkMain(main);
    const retentionStarted = Date.now();
    const run = await ops.dispatch('retained-release.yml', { operation: 'retain', intent: 'deploy', source_sha: source, qualification_pin: JSON.stringify(pin) });
    const dispatchedAt = Date.now();
    ops.note(`RETENTION_DISPATCHED https://github.com/${repo}/actions/runs/${run}`);
    await ops.waitFor(run, 'retained-release.yml', main, dispatchedAt);
    retained = await ops.retained(tag, { runId: run, source: main });
    stages.retention = { result: 'Completed', duration: seconds(retentionStarted), run };
    if (!retained || retained.descriptor.retention.runId !== run || String(retained.descriptor.retention.attempt) !== '1' || retained.descriptor.source !== source || String(retained.descriptor.issuerRun) !== pin.issuerRun || String(retained.descriptor.issuerAttempt) !== pin.issuerAttempt || String(retained.descriptor.qualifiedArtifactId) !== pin.artifactId || retained.descriptor.recordSha256 !== pin.recordSha256 || retained.archiveSha256 !== pin.archiveSha256 || retained.descriptor.contentDigest !== pin.contentDigest || retained.descriptor.tree !== pin.tree) fail('retained-identity-mismatch');
  } else ops.note(`RETAINED_RELEASE_REUSED tag=${tag} release=${retained.releaseId}`);
  stages.qualification.run ??= String(retained.descriptor.issuerRun);
  stages.retention.run ??= String(retained.descriptor.retention.runId);
  const pin = releaseIdentity(retained);
  if (pin.source !== source || pin.tag !== tag) fail('retained-source-mismatch');
  if (plan) return { status: 'PLAN_RELEASE_VERIFIED', source, release: pin };
  await ops.checkMain(main);
  return { status: 'RETAINED_RELEASE_READY_FOR_PREPARATION', source, release: pin, versionMode: mode, canonicalMain: source === main, stages, deployment: 'NOT_DEPLOYED' };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const main = process.env.GITHUB_SHA;
    if (process.cwd() !== root || process.env.GITHUB_REPOSITORY !== repo || process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || process.env.GITHUB_RUN_ATTEMPT !== '1' || process.env.GITHUB_REF !== 'refs/heads/main' || process.env.GITHUB_WORKFLOW_REF !== `${repo}/.github/workflows/deploy-production.yml@refs/heads/main` || process.env.GITHUB_WORKFLOW_SHA !== main || git('rev-parse', 'HEAD') !== main || git('rev-parse', 'refs/remotes/origin/main') !== main || git('status', '--porcelain') || git('remote', 'get-url', 'origin') !== `https://github.com/${repo}.git`) fail('orchestration-canonical-checkout-required');
    checkMain(main);
    const mode = process.env.VERSION_MODE, version = process.env.VERSION_VALUE ?? '';
    if (mode === 'source' && !git('rev-list', '--first-parent', main).split('\n').includes(version)) fail('source-not-on-main-history');
    const plan = process.env.OPERATION === 'plan';
    if (!['plan', 'deploy'].includes(process.env.OPERATION)) fail('operation-invalid');
    if (!plan && process.env.DEPLOYMENT_ENABLED !== 'true') fail('PRODUCTION_DEPLOYMENT_DISABLED');
    let parentDeadline = Infinity;
    if (!plan) {
      const run = process.env.GITHUB_RUN_ID;
      if (!id(run) || process.env.GITHUB_JOB !== 'orchestrate') fail('parent-budget-job-unverified');
      const inventory = JSON.parse(readReleaseEvidence(`actions/runs/${run}/attempts/1/jobs?per_page=100`));
      const matches = inventory?.jobs?.filter((job) => job.name === 'orchestrate') ?? [];
      const job = matches[0], startedAt = Date.parse(job?.started_at);
      if (inventory.total_count !== inventory.jobs?.length || matches.length !== 1 || !id(job.id) || String(job.run_id) !== run || job.run_attempt !== 1 || job.head_sha !== main || job.status !== 'in_progress' || !Number.isFinite(startedAt) || startedAt > Date.now()) fail('parent-budget-job-unverified');
      // Leave two minutes of the 100-minute job for runner overhead and final reporting.
      parentDeadline = startedAt + 98 * 60000;
    }
    const checkBudget = () => evidenceTimeout(parentDeadline, Date.now);
    const result = await orchestrate({ mode, version, main, plan }, {
      retained: (tag, fresh) => findRetained(tag, fresh && { ...fresh, deadline: parentDeadline }),
      qualified: (source) => findQualified(source, { parentDeadline }), candidate: (source) => candidateRequest(['request', '--source', source]), verifyQualified,
      dispatch: (...args) => { checkBudget(); return dispatch(...args); },
      waitFor: (run, workflow, source, dispatchedAt) => waitFor(run, workflow, source, { parentDeadline, dispatchedAt }),
      issuerArtifact, checkMain: (source) => { checkBudget(); checkMain(source); checkBudget(); }, note,
    });
    if (!plan) {
      const pin = JSON.stringify(result.release);
      if (!process.env.GITHUB_OUTPUT || pin.length > 4096 || /[\r\n]/.test(pin)) fail('invalid-release-handoff');
      appendFileSync(process.env.GITHUB_OUTPUT, `release_pin=${pin}\ntag=${result.release.tag}\n`);
    }
    note(`\n\`\`\`json\n${JSON.stringify(result, null, 2)}\n\`\`\``);
  } catch (error) {
    const message = stripVTControlCharacters(String(error.message ?? 'unknown')).replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
    try { note(`PRODUCTION_ORCHESTRATION_FAILED: ${message}`); } catch { console.error(`PRODUCTION_ORCHESTRATION_FAILED: ${message}`); }
    process.exitCode = 1;
  }
}
