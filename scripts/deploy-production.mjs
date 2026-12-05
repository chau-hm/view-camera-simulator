import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listQualifiedArtifacts, verifyQualifiedArtifact, verifyIssuerEvidence } from './qualified-artifact-verify.mjs';
import { prepareQualifiedArchive } from './retained-qualified-archive.mjs';
import { verifyRetainedRelease } from './retained-release.mjs';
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
const highlight = (text) => { if (process.env.GITHUB_STEP_SUMMARY) { const path = process.env.GITHUB_STEP_SUMMARY; writeFileSync(path, `${text}\n\n${readFileSync(path, 'utf8')}`); } console.log(text); };
const runLink = (run) => `https://github.com/${repo}/actions/runs/${run}`;
const seconds = (start) => `${((Date.now() - start) / 1000).toFixed(1)} s`;

export function releaseIdentity(r) {
  return { tag: r.tag, releaseId: r.releaseId, tagObjectId: r.tagObjectId, descriptorAssetId: r.descriptorAssetId, archiveAssetId: r.archiveAssetId, descriptorSha256: r.descriptorSha256, archiveSha256: r.archiveSha256, source: r.descriptor.source, tree: r.descriptor.tree, recordSha256: r.descriptor.recordSha256, contentDigest: r.descriptor.contentDigest };
}
export function qualificationIdentity(p) {
  const d = p.descriptor;
  return { issuerRun: d.issuerRun, issuerAttempt: d.issuerAttempt, artifactId: d.qualifiedArtifactId, source: d.source, tree: d.tree, recordSha256: d.recordSha256, contentDigest: d.contentDigest, archiveSha256: d.archiveSha256 };
}
function findRetained(tag) {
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
function findQualified(source) {
  const pages = JSON.parse(gh('api', '--paginate', '--slurp', `repos/${repo}/actions/artifacts?per_page=100`));
  const history = git('rev-list', '--first-parent', 'refs/remotes/origin/main').split('\n');
  try {
    return listQualifiedArtifacts({ pages, history, source, inspect: (s) => verifyQualifiedArtifact(s, { invalidations: policy(), inspectionOnly: true }), verify: (s) => verifyQualifiedArtifact(s, { invalidations: policy() }) });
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
export function validateChild(runId, workflow, main, run, wf, inv) {
  if (String(run.id) !== runId || run.run_attempt !== 1 || run.path !== `.github/workflows/${workflow}` || run.event !== 'workflow_dispatch' || run.head_branch !== 'main' || run.head_sha !== main || run.repository?.full_name !== repo || run.head_repository?.full_name !== repo || !id(run.workflow_id)) fail('child-run-identity-mismatch');
  if (String(wf.id) !== String(run.workflow_id) || wf.path !== run.path) fail('child-workflow-identity-mismatch');
  if (!Array.isArray(inv.jobs) || inv.total_count !== inv.jobs.length || inv.jobs.some((j) => !id(j.id) || String(j.run_id) !== runId || j.run_attempt !== 1 || j.head_sha !== main) || new Set(inv.jobs.map((j) => String(j.id))).size !== inv.jobs.length) fail('child-job-inventory-invalid');
  return { run, jobs: inv.jobs };
}
function child(runId, workflow, main) {
  const run = api(`actions/runs/${runId}/attempts/1`);
  return validateChild(runId, workflow, main, run, api(`actions/workflows/${run.workflow_id}`), api(`actions/runs/${runId}/attempts/1/jobs?per_page=100`));
}
async function waitFor(runId, workflow, main, deployment = false) {
  const started = Date.now();
  const deadline = Date.now() + 90 * 60 * 1000;
  while (Date.now() < deadline) {
    let evidence;
    try { evidence = child(runId, workflow, main); }
    catch (error) {
      // Only newly dispatched run metadata may briefly be unavailable; never
      // retry an identity mismatch or re-dispatch an uncertain child.
      if (Date.now() - started < 30000 && /\(HTTP 404\)/.test(String(error.stderr ?? ''))) { await wait(3000); continue; }
      throw error;
    }
    if (deployment) {
      const prepare = evidence.jobs.filter((j) => j.name === 'prepare');
      const publish = evidence.jobs.filter((j) => j.name.startsWith('Publish '));
      if (prepare.length === 1 && prepare[0].status === 'completed' && prepare[0].conclusion !== 'success') fail(`DEPLOYMENT_PREPARATION_FAILED:${runId}`);
      if (prepare.length === 1 && prepare[0].conclusion === 'success' && publish.length === 1 && publish[0].status === 'waiting') return evidence;
      if (prepare.length === 1 && prepare[0].conclusion === 'success' && publish.length === 1 && ['in_progress', 'completed'].includes(publish[0].status)) fail(`DEPLOYMENT_CHILD_ALREADY_PROGRESSED:status=${publish[0].status}:conclusion=${publish[0].conclusion ?? 'pending'}`);
    }
    if (evidence.run.status === 'completed') {
      if (evidence.run.conclusion !== 'success') fail(`CHILD_WORKFLOW_FAILED:${workflow}:${runId}`);
      if (deployment) fail(`DEPLOYMENT_OUTCOME_REQUIRES_INSPECTION:${runId}`);
      return evidence;
    }
    await wait(15000);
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
      ops.note(`QUALIFICATION_DISPATCHED https://github.com/${repo}/actions/runs/${run}`);
      await ops.waitFor(run, 'qualified-artifact.yml', main, false);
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
    ops.note(`RETENTION_DISPATCHED https://github.com/${repo}/actions/runs/${run}`);
    await ops.waitFor(run, 'retained-release.yml', main, false);
    retained = await ops.retained(tag);
    stages.retention = { result: 'Completed', duration: seconds(retentionStarted), run };
    if (!retained || retained.descriptor.retention.runId !== run || String(retained.descriptor.retention.attempt) !== '1' || retained.descriptor.source !== source || String(retained.descriptor.issuerRun) !== pin.issuerRun || String(retained.descriptor.issuerAttempt) !== pin.issuerAttempt || String(retained.descriptor.qualifiedArtifactId) !== pin.artifactId || retained.descriptor.recordSha256 !== pin.recordSha256 || retained.archiveSha256 !== pin.archiveSha256 || retained.descriptor.contentDigest !== pin.contentDigest || retained.descriptor.tree !== pin.tree) fail('retained-identity-mismatch');
  } else ops.note(`RETAINED_RELEASE_REUSED tag=${tag} release=${retained.releaseId}`);
  stages.qualification.run ??= String(retained.descriptor.issuerRun);
  stages.retention.run ??= String(retained.descriptor.retention.runId);
  const pin = releaseIdentity(retained);
  if (pin.source !== source || pin.tag !== tag) fail('retained-source-mismatch');
  if (plan) return { status: 'PLAN_RELEASE_VERIFIED', source, release: pin };
  await ops.checkMain(main);
  const preparationStarted = Date.now();
  const run = await ops.dispatch('retained-release.yml', { operation: 'deploy', intent: 'deploy', release_tag: tag, release_pin: JSON.stringify(pin) });
  const link = runLink(run);
  try {
    ops.note(`## DEPLOYMENT_CHILD_DISPATCHED — preparation not yet verified\n\n[Open deployment child](${link}). Inspect this existing child before making another request; it is independently dispatched.`);
    const evidence = await ops.waitFor(run, 'retained-release.yml', main, true);
    const packageIdentity = await ops.preparedPackage(run, evidence, pin);
    // Re-read after package verification so a child that already advanced is not presented as waiting.
    const current = ops.observe ? await ops.observe(run, main) : evidence;
    const publication = current.jobs.find((j) => j.name === `Publish ${pin.tag} / ${pin.contentDigest}`);
    if (!publication || publication.status !== 'waiting' || current.run.status === 'completed') fail(`DEPLOYMENT_CHILD_STATE_CHANGED:${publication?.status ?? 'unknown'}:${current.run.status}`);
    const report = { status: 'DEPLOYMENT_AWAITING_APPROVAL', source, release: pin, childRun: run, package: packageIdentity, deployment: 'NOT_YET_VERIFIED' };
    const line = (stage) => `| ${stage.result} | ${stage.duration} | ${stage.run && id(stage.run) ? `[Run](${runLink(stage.run)})` : '—'} |`;
    const summary = `# Action required — Approve production deployment\n\n**[Open production deployment approval](${link})**\n\n1. Open the deployment child.\n2. Select **Review deployments**.\n3. Select **github-pages**.\n4. Approve and deploy.\n\nDEPLOYMENT_AWAITING_APPROVAL — production has not yet been published by this child.\n\n## Selected release\n\n- Version mode: ${mode}; source: \`${source}\`; canonical main tip: ${source === main ? 'yes' : 'no'}.\n- [${tag}](https://github.com/${repo}/releases/tag/${tag}); release ID: ${pin.releaseId}.\n\n## Release preparation\n\n| Stage | Result | Duration | Workflow |\n|---|---|---|---|\n| Candidate selection ${line(stages.candidate)}\n| Qualification ${line(stages.qualification)}\n| Retention ${line(stages.retention)}\n| Deployment preparation ${line({ result: 'Verified', duration: seconds(preparationStarted), run })}\n\n## Integrity evidence\n\n- Source tree: \`${pin.tree}\`\n- Qualification record: \`${pin.recordSha256}\`\n- Qualified archive: \`${pin.archiveSha256}\`\n- Payload: \`${pin.contentDigest}\` (${packageIdentity.files} files / ${packageIdentity.size} bytes)\n- Pages artifact: ${packageIdentity.id}; transport: \`${packageIdentity.digest}\``;
    if (ops.highlight) ops.highlight(summary); else ops.note(summary);
    return report;
  } catch (error) {
    // The child is independent: a parent observation or reporting failure cannot cancel it.
    const reason = stripVTControlCharacters(String(error.message ?? 'unknown')).replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
    const diagnostic = `DEPLOYMENT_CHILD_OBSERVATION_OR_REPORTING_FAILED: ${link} — preparation/publication outcome may be unknown; ${reason}. Inspect this existing child before another request.`;
    try { ops.note(diagnostic); } catch { console.error(diagnostic); }
    throw Error(diagnostic);
  }
}

export function readPreparationLog(jobId, runGh = gh) {
  try { return runGh('api', '--allow-escape-sequences', `repos/${repo}/actions/jobs/${jobId}/logs`); }
  catch { fail('deployment-preparation-log-retrieval-failed'); }
}

export function preparedPackage(runId, evidence, release, { readApi = api, readLog = readPreparationLog } = {}) {
  const prep = evidence.jobs.find((j) => j.name === 'prepare');
  const publication = evidence.jobs.find((j) => j.name === `Publish ${release.tag} / ${release.contentDigest}`);
  if (!prep || !publication || publication.status !== 'waiting' || !Array.isArray(prep.steps)) fail('deployment-approval-handoff-unverified');
  for (const name of ['Require canonical manual invocation', 'Validate canonical checkout origin', 'Verify exact retained release', 'Recheck selected release before packaging', 'Upload actual Pages package', 'Retrieve and verify actual Pages package', 'Summarize non-publishing preparation', 'Clean owned staging']) {
    const steps = prep.steps.filter((s) => s.name === name);
    if (steps.length !== 1 || steps[0].status !== 'completed' || steps[0].conclusion !== 'success') fail(`deployment-preparation-step-unverified:${name}`);
  }
  const environment = readApi('environments/github-pages');
  const branches = readApi('environments/github-pages/deployment-branch-policies?per_page=100');
  if (environment.can_admins_bypass !== false || !environment.deployment_branch_policy?.custom_branch_policies || !environment.protection_rules?.some((r) => r.type === 'required_reviewers' && r.reviewers?.length) || branches.total_count !== 1 || branches.branch_policies?.length !== 1 || branches.branch_policies[0].name !== 'main' || branches.branch_policies[0].type !== 'branch') fail('deployment-environment-unverified');
  const log = stripVTControlCharacters(readLog(prep.id)).replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g, '');
  const results = [];
  for (const line of log.split('\n')) {
    const start = line.indexOf('{"artifactId":');
    if (start < 0) continue;
    try { results.push(JSON.parse(line.slice(start))); } catch { fail('deployment-package-log-invalid'); }
  }
  if (results.length !== 1) fail('deployment-package-log-unavailable');
  const result = results[0];
  if (!id(result.artifactId) || !/^sha256:[a-f0-9]{64}$/.test(result.transportDigest ?? '') || !Number.isSafeInteger(result.payload?.fileCount) || result.payload.fileCount < 1 || !Number.isSafeInteger(result.payload?.size) || result.payload.size < 1) fail('deployment-package-identity-mismatch');
  const artifact = readApi(`actions/artifacts/${result.artifactId}`);
  if (!id(result.artifactId) || String(artifact.id) !== String(result.artifactId) || artifact.name !== `pages-retained-${runId}-1` || artifact.workflow_run?.id !== Number(runId) || artifact.workflow_run?.head_sha !== evidence.run.head_sha || artifact.workflow_run?.repository_id !== 1283640696 || artifact.workflow_run?.head_repository_id !== 1283640696 || artifact.expired !== false || artifact.digest !== result.transportDigest || result.payload?.contentDigest !== release.contentDigest || result.descriptor?.source !== release.source || result.descriptor?.tree !== release.tree || result.descriptor?.recordSha256 !== release.recordSha256 || result.descriptor?.archiveSha256 !== release.archiveSha256) fail('deployment-package-identity-mismatch');
  return { id: String(artifact.id), digest: artifact.digest, files: result.payload.fileCount, size: result.payload.size };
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
    const result = await orchestrate({ mode, version, main, plan }, { retained: findRetained, qualified: findQualified, candidate: (source) => candidateRequest(['request', '--source', source]), verifyQualified, dispatch, waitFor, issuerArtifact, checkMain, preparedPackage, note, highlight, observe: (run, expectedMain) => child(run, 'retained-release.yml', expectedMain) });
    note(`\n\`\`\`json\n${JSON.stringify(result, null, 2)}\n\`\`\``);
    if (result.childRun) note(`Review the prepared release at https://github.com/${repo}/actions/runs/${result.childRun}. Publication requires the existing protected environment approval.`);
  } catch (error) {
    const message = stripVTControlCharacters(String(error.message ?? 'unknown')).replace(/[\x00-\x1f\x7f-\x9f]/g, ' ');
    try { note(`PRODUCTION_ORCHESTRATION_FAILED: ${message}`); } catch { console.error(`PRODUCTION_ORCHESTRATION_FAILED: ${message}`); }
    process.exitCode = 1;
  }
}
