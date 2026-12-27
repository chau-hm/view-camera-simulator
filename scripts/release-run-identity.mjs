import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

// Main CI run identity is also required by release jobs that do not qualify candidates.
export const REPO = 'chau-hm/view-camera-simulator';

export function verifyRun(run, { id, attempt, source, path, event, workflowId }) {
  if (String(run.id) !== id || run.run_attempt !== Number(attempt) || run.path !== path || run.workflow_id !== workflowId ||
      run.event !== event || run.status !== 'completed' || run.conclusion !== 'success' || run.head_sha !== source ||
      run.head_branch !== 'main' || run.repository?.full_name !== REPO || run.head_repository?.full_name !== REPO) throw new Error(`INELIGIBLE:Untrusted run: ${id} attempt ${attempt}`);
}

export const REPO_ID = 1283640696;
export const MAX_ARCHIVE = 128 * 1024 * 1024;
export function verifyArtifactMetadata(artifact, { artifactId, producerId, attempt, source, now = Date.now() }) {
  if (String(artifact.id) !== artifactId || artifact.name !== `pages-candidate-${producerId}-${attempt}` || artifact.expired !== false ||
      !Number.isSafeInteger(artifact.size_in_bytes) || artifact.size_in_bytes <= 0 || artifact.size_in_bytes > MAX_ARCHIVE ||
      !/^sha256:[a-f0-9]{64}$/.test(artifact.digest ?? '') || !Number.isFinite(Date.parse(artifact.created_at)) || !Number.isFinite(Date.parse(artifact.expires_at)) || Date.parse(artifact.expires_at) <= now ||
      String(artifact.workflow_run?.id) !== producerId || artifact.workflow_run?.head_sha !== source || artifact.workflow_run?.head_branch !== 'main' ||
      artifact.workflow_run?.repository_id !== REPO_ID || artifact.workflow_run?.head_repository_id !== REPO_ID) throw Error('INELIGIBLE:Untrusted, missing, expired or mismatched artifact');
}

// S1 is deliberately dormant. Adoption requires a reviewed source change AND
// the matching owner registry entry. Neither an input nor the registry alone
// can enable this path. Missing metadata after adoption is a hard failure.
const adoptedDigest = null;
const version = 'a2-applicability-v1';
const pages = '.github/workflows/pages.yml';
const oid = /^[a-f0-9]{40}$/;
const positive = n => Number.isSafeInteger(n) && n > 0;
export const a2Digest = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex');
export function insist(condition, reason) {
  if (!condition) throw Error('a2-' + reason);
}

// Parse syntax first, then walk string tokens (including escaped key names).
export function uniqueJson(bytes) {
  const text = typeof bytes === 'string' ? bytes : new TextDecoder('utf8', { fatal: true }).decode(bytes);
  const result = JSON.parse(text);
  const objects = [];
  for (const [token, key] of text.matchAll(/("(?:[^"\\]|\\.)*")\s*:|"(?:[^"\\]|\\.)*"|[{}]/gs)) {
    if (token === '{') objects.push(new Set());
    if (token === '}') objects.pop();
    if (key) {
      const name = JSON.parse(key);
      insist(!objects.at(-1).has(name), 'duplicate-key');
      objects.at(-1).add(name);
    }
  }
  return result;
}

const controller = 'scripts/release-run-identity.mjs';
const governance = [
  pages, '.github/workflows/historical-qualification.yml', '.github/workflows/release-single.yml',
  'scripts/require-a2-qualification.mjs', 'scripts/historical-qualification-ci-gate.mjs',
  'scripts/run-historical-qualification.mjs', 'scripts/release-candidate-eligibility.mjs',
  'scripts/release-artifact-qualify.mjs', 'scripts/release-single.mjs', 'scripts/qualified-artifact-issuer.mjs',
  'scripts/qualified-artifact-verify.mjs', 'scripts/retained-qualified-archive.mjs',
  'scripts/retained-release.mjs', 'scripts/retained-release-workflow.mjs', 'scripts/release-artifact-preflight.mjs',
  'scripts/release-artifact-transport.mjs', 'scripts/pages-artifact.mjs', 'scripts/extract-pages-artifact.py',
  'scripts/verify-published-pages.mjs', 'scripts/release-pages-inspect.py',
  'scripts/historical-source-pins.mjs', 'scripts/historical-production-release.mjs',
  'scripts/historical-evidence-routing.mjs', 'scripts/historical-evidence-manifest.json',
  'scripts/historical-source-execution.mjs', 'scripts/historical-qualification-baseline.mjs',
  'scripts/historical-qualification-baseline.json', 'scripts/mirror-shift-run-evidence.mjs',
  'scripts/mirror-shift-supplement.mjs', 'scripts/rq1a-source-profile.mjs',
  'scripts/retrieve-ci-artifact.mjs', 'package.json', 'package-lock.json',
];

export function a2ConsumerPolicy() {
  if (adoptedDigest === null) {
    if (process.env.A2_AUTHORITY_REGISTRY) {
      insist(!Object.hasOwn(uniqueJson(process.env.A2_AUTHORITY_REGISTRY), 'applicability'), 'policy-era-mismatch');
    }
    return null;
  }
  const policy = uniqueJson(process.env.A2_AUTHORITY_REGISTRY).applicability;
  insist(policy?.version === version && a2Digest(JSON.stringify(policy)) === adoptedDigest &&
    oid.test(policy.source) && oid.test(policy.executionSha) && policy.workflowId === 448490555 &&
    /^sha256:[0-9a-f]{64}$/.test(policy.environmentDigest) &&
    Array.isArray(policy.reviewers) && policy.reviewers.length && policy.reviewers.every(positive) &&
    /^[1-9]\d+$/.test(policy.ci?.runId) && positive(policy.ci.attempt) &&
    positive(policy.runId) && positive(policy.attempt), 'unapproved-policy');
  const git = (...args) => execFileSync('git', ['--no-replace-objects', ...args],
    { encoding: 'utf8', env: { ...process.env, GIT_GRAFT_FILE: '/dev/null' } }).trimEnd();
  git('merge-base', '--is-ancestor', policy.source, 'HEAD');
  git('diff', '--quiet', policy.source, 'HEAD', '--', ...governance);
  for (const path of [...governance, controller]) {
    insist(git('hash-object', '--no-filters', '--', path) === git('rev-parse', 'HEAD:' + path), 'modified-consumer');
  }
  const inactive = git('show', policy.source + ':' + controller);
  insist(inactive.includes('const adoptedDigest = null;') &&
    inactive.replace('const adoptedDigest = null;', "const adoptedDigest = '" + adoptedDigest + "';") ===
      git('show', 'HEAD:' + controller), 'unreviewed-controller');
  return { ...policy, digest: adoptedDigest, head: git('rev-parse', 'HEAD') };
}

export function requireRepo(repo) {
  insist(repo?.id === REPO_ID && repo.full_name === REPO, 'foreign-repository');
}

export function selectA2Run(read, source) {
  insist(oid.test(source), 'measurement-source');
  const runs = [];
  let total;
  for (let page = 1; page <= 10; page++) {
    const result = read('actions/workflows/448490555/runs?event=workflow_dispatch&branch=main&per_page=100&page=' + page);
    total ??= result.total_count;
    insist(Number.isSafeInteger(total) && total >= 0 && total === result.total_count &&
      Array.isArray(result.workflow_runs), 'incomplete-runs');
    runs.push(...result.workflow_runs);
    if (runs.length >= total) break;
  }
  insist(runs.length === total && new Set(runs.map(r => r.id)).size === total, 'incomplete-runs');
  const selected = runs.filter(r => r.display_title === 'A2 qualification ' + source);
  if (!selected.length) return null;
  const [run] = selected;
  insist(selected.length === 1 && positive(run.id) && positive(run.run_attempt) &&
    run.status === 'completed' && run.conclusion === 'success', 'ambiguous-or-failed-measurement');
  return run;
}

export function pagesRun(read, { head, branch, number }, expected, executing = false) {
  const event = number ? 'pull_request' : 'push';
  insist(oid.test(head), 'bad-head');
  const list = read('actions/workflows/304398257/runs?event=' + event + '&head_sha=' + head + '&per_page=100');
  insist(Array.isArray(list.workflow_runs) && list.total_count === list.workflow_runs.length, 'ci-incomplete');
  const matches = list.workflow_runs.filter(r => r.head_branch === branch);
  insist(matches.length === 1 && positive(matches[0].id), 'ci-ambiguous');
  const run = read('actions/runs/' + matches[0].id);
  requireRepo(run.repository);
  requireRepo(run.head_repository);
  insist(run.id === matches[0].id && positive(run.run_attempt) && matches[0].run_attempt === run.run_attempt &&
    run.head_sha === head && run.head_branch === branch && run.event === event && run.workflow_id === 304398257 &&
    run.path === pages && (executing ? run.status === 'in_progress' :
      run.status === 'completed' && run.conclusion === 'success'), 'ci-mismatch');
  const ci = { runId: String(run.id), attempt: run.run_attempt };
  if (expected) insist(isDeepStrictEqual(expected, ci), 'ci-stale');
  return ci;
}

export const CI_STEPS = ['Checkout', 'Require successful historical qualification and fail-open routing', 'Lint', 'Type-check', 'Unit and integration tests', 'Run ordinary Chromium application smoke', 'Verify production preview WebGL isolation', 'Validate M7R broad E2E recovery evidence integrity', 'Validate M7V E2E qualification lane and skip governance policy'];
export const PRODUCER_STEPS = ['Test artifact and workflow contracts', 'Build and identify candidate', 'Pin original identity outside the candidate', 'Test prebuilt candidate', 'Verify unchanged payload', 'Retain candidate and identity', 'Retrieve retained candidate into a fresh directory', 'Verify retained candidate'];

export function historicalUpload(read, ci, head, branch, number) {
  const prefix = 'actions/runs/' + ci.runId;
  const { jobs, total_count } = read(prefix + '/attempts/' + ci.attempt + '/jobs?per_page=100');
  insist(Array.isArray(jobs) && jobs.length === total_count && jobs.every(job =>
    String(job.run_id) === ci.runId && job.run_attempt === ci.attempt && job.head_sha === head), 'wrong-ci-jobs');
  function success(list, name) {
    const matches = list.filter(item => item.name === name);
    insist(matches.length === 1 && matches[0].status === 'completed' && matches[0].conclusion === 'success',
      'ci-step-unverified:' + name);
    return matches[0];
  }
  const product = success(jobs, 'ci');
  const required = number ? CI_STEPS : [...CI_STEPS, ...PRODUCER_STEPS.slice(1)];
  const productSteps = required.map(name => success(product.steps, name));
  insist(positive(product.id) && productSteps.every((step, i) => positive(step.number) &&
    (!i || step.number > productSteps[i - 1].number)), 'product-step-order');
  success(success(jobs, 'feature-push-routing').steps, 'Allow full CI for non-feature-push events');
  success(success(jobs, 'feature-push-validation-gate').steps, 'Allow full CI unless exact PR validation covers this push');
  const job = success(jobs, 'historical-qualification / Historical evidence decision');
  const names = ['Checkout the event revision', 'Classify changes and run required historical qualification',
    'Require the A2 decision for current source', 'Preserve machine-readable qualification result'];
  if (number) names.splice(1, 0, 'Reproduce the failed production route and verify cumulative recovery');
  const steps = names.map(name => success(job.steps, name));
  insist(positive(job.id) && steps.every((step, i) => positive(step.number) && (!i || step.number > steps[i - 1].number)), 'ci-step-order');
  const list = read(prefix + '/artifacts?per_page=100');
  const artifacts = list.artifacts.filter(a => a.name === 'historical-qualification-' + ci.runId + '-' + ci.attempt);
  const [item] = artifacts;
  const run = item?.workflow_run;
  insist(list.total_count === list.artifacts.length && artifacts.length === 1 && positive(item.id) &&
    item.expired === false && Date.parse(item.expires_at) > Date.now() &&
    Date.parse(item.created_at) >= Date.parse(steps.at(-1).started_at) &&
    Date.parse(item.created_at) <= Date.parse(steps.at(-1).completed_at) &&
    positive(item.size_in_bytes) && item.size_in_bytes <= 16 * 1024 * 1024 && /^sha256:[a-f0-9]{64}$/.test(item.digest) &&
    String(run?.id) === ci.runId && run.head_sha === head && run.head_branch === branch &&
    run.repository_id === REPO_ID && run.head_repository_id === REPO_ID, 'historical-artifact');
  const binding = success(job.steps, 'Bind the historical result upload');
  insist(positive(binding.number) && binding.number > steps.at(-1).number, 'history-binding');
  return { ci, head, branch, binding: binding.number, number: number ?? null, job: job.id, steps: steps.map(s => s.number),
    id: item.id, digest: item.digest, size: item.size_in_bytes, expiresAt: item.expires_at };
}

export const preEnforcement = '5def4b503ef2bc908bd74535138d9d6fd161188f';

export function checkPull(pr, { number, base, head, branch }) {
  requireRepo(pr.base.repo);
  requireRepo(pr.head.repo);
  insist(positive(number) && pr.number === number && pr.base.ref === 'main' && pr.base.sha === base &&
    pr.head.sha === head && pr.head.ref === branch && !['main', 'production'].includes(branch), 'pr-association');
}

// Approval on H alone does not identify the tested integration. Until a
// verifiable independent review names B and M, canonical reuse stays closed.
export function reviewedMerge(read, policy, source, { number, base, head, branch, merge }) {
  const associated = read('commits/' + source + '/pulls?per_page=100');
  insist(associated.length === 1 && associated[0].number === number, 'ambiguous-integration');
  const pr = read('pulls/' + number);
  checkPull(pr, { number, base, head, branch });
  insist(pr.state === 'closed' && pr.merged === true && pr.merge_commit_sha === source &&
    positive(pr.user.id) && positive(pr.merged_by.id) && Date.parse(pr.merged_at) <= Date.now(), 'not-merged');
  const reviews = read('pulls/' + number + '/reviews?per_page=100');
  insist(Array.isArray(reviews) && reviews.length < 100, 'reviews-incomplete');
  const approvals = reviews.filter(r => r.state === 'APPROVED' && policy.reviewers.includes(r.user.id) &&
    r.user.id !== pr.user.id && r.commit_id === head && positive(r.id) &&
    Date.parse(r.submitted_at) <= Date.parse(pr.merged_at) &&
    r.body?.split(/\r?\n/).includes(['Reviewed', base, head, merge].join(' ')));
  insist(approvals.length === 1 && !reviews.some(r => r.state === 'CHANGES_REQUESTED' && r.commit_id === head),
    'independent-review-unverified');
  return { reviewer: approvals[0].user.id, review: approvals[0].id, mergedAt: pr.merged_at, merger: pr.merged_by.id };
}

// Privileged continuations only re-read metadata against the exact decision
// bound into the authenticated predecessor. No source-side verifier imports.
export function verifyA2Continuation(decision, read) {
  const policy = a2ConsumerPolicy();
  const { candidate, measurement: m, ci, graph, history } = decision;
  insist(policy && decision.version === version && decision.policyDigest === policy.digest &&
    decision.role === 'F' && candidate.source === policy.head && read('git/ref/heads/main').object.sha === policy.head &&
    m.environmentDigest === policy.environmentDigest && m.authority.executionSha === policy.executionSha, 'continuation-policy');
  const registry = uniqueJson(process.env.A2_AUTHORITY_REGISTRY);
  const entry = registry.profiles.find(p => p.profileId === m.authority.profileId);
  insist(entry?.source === policy.executionSha && ['active', 'retired'].includes(entry.status) &&
    Date.parse(entry.startsAt) <= Date.parse(m.issuedAt) && (!entry.endsAt || Date.parse(m.issuedAt) < Date.parse(entry.endsAt)),
    'continuation-revoked');
  insist(isDeepStrictEqual(reviewedMerge(read, policy, policy.head, graph), graph.review), 'review-changed');
  for (const record of [history, graph.integration]) {
    const { head, branch, number } = record;
    pagesRun(read, record, record.ci);
    insist(isDeepStrictEqual(historicalUpload(read, record.ci, head, branch, number), record), 'history-changed');
  }
  insist(isDeepStrictEqual(history.ci, ci) && history.head === policy.head, 'continuation-ci');
  const selected = selectA2Run(read, m.candidate.source);
  const workflow = read('actions/workflows/a2-qualification.yml');
  insist(selected?.id === m.runId && selected.run_attempt === m.attempt && workflow.state === 'active' &&
    workflow.id === policy.workflowId && workflow.path === '.github/workflows/a2-qualification.yml', 'measurement-changed');
  const prefix = 'actions/runs/' + m.runId;
  const run = read(prefix);
  requireRepo(run.repository);
  requireRepo(run.head_repository);
  verifyRun(run, { id: String(m.runId), attempt: m.attempt, source: m.authority.dispatchSha,
    event: 'workflow_dispatch', path: workflow.path, workflowId: workflow.id });
  const jobs = read(prefix + '/attempts/' + m.attempt + '/jobs?per_page=100');
  const list = read(prefix + '/artifacts?per_page=100');
  insist(run.display_title === selected.display_title && jobs.total_count === m.jobs.length &&
    isDeepStrictEqual(jobs.jobs, m.jobs) && list.total_count === list.artifacts.length && m.artifacts.length === 3, 'attempt-changed');
  for (const expected of m.artifacts) {
    const matches = list.artifacts.filter(a => a.name === expected.name);
    const item = matches[0];
    insist(matches.length === 1 && Object.entries(expected).every(([k, v]) => item[k] === v) &&
      item.expired === false && Date.parse(item.expires_at) > Date.now() && item.workflow_run.id === m.runId &&
      item.workflow_run.head_sha === run.head_sha && item.workflow_run.repository_id === REPO_ID &&
      item.workflow_run.head_repository_id === REPO_ID, 'artifact-changed');
  }
}
