// Entry points for individual jobs. GitHub needs owns sequencing and authorization.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO, verifyRun, verifyArtifactMetadata, a2ConsumerPolicy, verifyA2Continuation, preEnforcement, uniqueJson } from './release-run-identity.mjs';
import { verifyQualifiedArtifact, verifyQualificationTransport } from './qualified-artifact-verify.mjs';
import { prepareQualifiedArchive, readQualification } from './retained-qualified-archive.mjs';
import { readReleaseEvidence, verifyRetainedRelease, verifyPriorDeployment, verifyPreviousPagesOutcome, validateRecoveryRequest, pagesOperation, readPagesLog } from './retained-release.mjs';
import { observeHistoricalRelease } from './retained-release.mjs';
import { invocation, singleWorkflow, publish, stagePath, writeQualifiedStage, writeRetainedStage,
  releasePin, verifyReleasePin, verifyPublicationEnvironment, verifyRecoveryPublicState, verifyPackage } from './retained-release-workflow.mjs';

const env = process.env;
const read = path => JSON.parse(readReleaseEvidence(path));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const id = value => typeof value === 'string' && /^[1-9]\d{0,15}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
function requireEvidence(ok, reason) { if (!ok) throw Error(reason); }
function output(name, value) {
  requireEvidence(value && !/[\r\n]/.test(value), 'missing-or-invalid-output');
  appendFileSync(env.GITHUB_OUTPUT, `${name}=${value}\n`);
}
export function request(input, main, consumer) {
  const { mode, source, previous, run, attempt, artifact, proof, release } = input;
  const fields = { new: ['run', 'attempt', 'artifact'], qualified: ['run', 'attempt', 'artifact', 'proof'],
    retained: ['release', 'proof'], rollback: ['release', 'proof', 'run', 'attempt'] };
  requireEvidence(Object.hasOwn(fields, mode) && id(previous) && /^[a-f0-9]{40}$/.test(source) && typeof source === 'string', 'invalid-request');
  const allowed = ['mode', 'source', 'previous', ...fields[mode]];
  if (mode === 'rollback') allowed.push('prior_deployment');
  if (mode === 'retained' || mode === 'rollback') allowed.push('recovery');
  if (input.prior_deployment) requireEvidence(id(input.prior_deployment), 'invalid-prior-deployment');
  let recovery;
  if (input.recovery) {
    requireEvidence(typeof input.recovery === 'string' && input.recovery.length <= 3000, 'invalid-recovery-input');
    recovery = uniqueJson(input.recovery);
    requireEvidence(recovery?.deploymentId === previous, 'recovery-incident-changed');
    validateRecoveryRequest(recovery, `vcs-${source}`, recovery.selectedDigest);
  }
  for (const key of Object.keys(input)) requireEvidence(allowed.includes(key) || input[key] === '', 'unexpected-input');
  for (const key of fields[mode]) requireEvidence(key === 'proof' ? digest(input[key]) : id(input[key]), 'missing-or-invalid-input');
  if (consumer && mode === 'rollback') requireEvidence(source !== main, 'rollback-requires-prior-source');
  else if (consumer || mode === 'new') requireEvidence(source === main, 'main-advanced');
  return { mode, source, previous, run, attempt, artifact, proof, release, recovery, prior_deployment: input.prior_deployment };
}
export function currentCI(req, api = read) {
  verifyRun(api(`actions/runs/${req.run}`), { id: req.run, attempt: req.attempt, source: req.source,
    path: '.github/workflows/pages.yml', event: 'push', workflowId: 304398257 });
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The dispatch identifies an issuer or a Release in the two reuse modes.
// Only the authenticated record identifies the original push and producer.
export function verifyOrdinaryTuple(req, content, consumer, api = read) {
  const { ci, producer, candidate, identity, source, tree, a2Qualification: decision } = content;
  requireEvidence(source === req.source && source === consumer.head && identity?.sourceCommit === source &&
    identity.sourceTree === tree && id(ci?.runId) && Number.isSafeInteger(ci.attempt) && ci.attempt > 0 &&
    producer?.runId === ci.runId && producer.attempt === ci.attempt && id(String(producer.jobId)) && id(candidate?.id) &&
    (req.mode !== 'new' || (req.run === ci.runId && req.attempt === String(ci.attempt) && req.artifact === candidate.id)), 'wrong-originating-ci');
  currentCI({ source, run: ci.runId, attempt: ci.attempt }, api);
  requireEvidence(decision?.version === consumer.version && decision.policyDigest === consumer.digest &&
    decision.role === 'F' && decision.applicability === 'applicable-existing-evidence' &&
    same(decision.ci, ci) && decision.candidate?.source === source && decision.candidate.tree === tree &&
    ['A2_CURRENT_CANDIDATE_QUALIFIED', 'A2_EXISTING_QUALIFICATION_REUSABLE'].includes(decision.decision),
  'wrong-a2-selection');
  const artifact = api(`actions/artifacts/${candidate.id}`);
  verifyArtifactMetadata(artifact, { artifactId: candidate.id, producerId: ci.runId, attempt: ci.attempt, source });
  requireEvidence(artifact.digest === candidate.transportDigest && artifact.size_in_bytes === candidate.transportSize &&
    artifact.created_at === candidate.createdAt && artifact.expires_at === candidate.expiresAt, 'changed-ci-artifact');
  const producerJob = api(`actions/jobs/${producer.jobId}`);
  requireEvidence(producerJob.id === producer.jobId && String(producerJob.run_id) === ci.runId &&
    producerJob.run_attempt === ci.attempt && producerJob.name === 'ci' && producerJob.head_sha === source &&
    producerJob.status === 'completed' && producerJob.conclusion === 'success', 'changed-ci-job');
}

function qualifiedIds(descriptor) {
  return { runId: descriptor.issuerRun, attempt: descriptor.issuerAttempt, artifactId: descriptor.qualifiedArtifactId };
}

// Run only in read-only admission. Authenticate the archive and reviewed
// orchestration bytes before importing the source-side policy.
async function verifyReuse(req, singleRun, result, invalidations) {
  const { content, descriptor } = result;
  if (req.mode === 'retained') {
    verifyQualifiedArtifact(qualifiedIds(descriptor), { singleRun, invalidations, download: () => result.archive });
  }
  const { verifyReleaseBContract } = await import('./release-artifact-qualify.mjs');
  await verifyReleaseBContract({ singleIssuer: true });
  const { runPreflight } = await import('./release-artifact-preflight.mjs');
  const { ci, tree, candidate, producer, identity, a2Qualification } = content;
  const selected = runPreflight([req.source, ci.runId, String(ci.attempt), producer.runId, String(producer.attempt), candidate.id]);
  requireEvidence(selected.main === req.source && selected.tree === tree && same(selected.ci, ci) &&
    same(selected.producer, producer) && same(selected.artifact, candidate) && same(selected.identity, identity),
  'qualification-origin-mismatch');
  const { requireA2 } = await import('./require-a2-qualification.mjs');
  const decision = await requireA2({ source: req.source, tree, release: true, ci });
  requireEvidence(same(a2Qualification, decision), 'qualification-decision-changed');
}

export function verifyController(job, req, singleRun, api = read) {
  const run = api(`actions/runs/${singleRun.runId}`);
  requireEvidence(String(run.id) === singleRun.runId && run.run_attempt === 1 && run.workflow_id === 468284778 &&
    run.path === singleWorkflow && run.head_sha === singleRun.source && run.head_branch === 'main' &&
    run.event === 'workflow_dispatch' && run.status === 'in_progress' && run.conclusion === null &&
    [run.repository, run.head_repository].every(r => r?.id === 1283640696 && r.full_name === REPO), 'untrusted-controller');
  const expected = { admit: 'admit', qualify: 'qualify', check: 'retain', retain: 'retain', stage: 'prepare',
    package: 'prepare', deploy: 'deploy', record: 'deploy' }[job];
  requireEvidence(expected && env.GITHUB_JOB === expected, 'wrong-release-job');
  if (expected === 'admit') return;
  const inventory = api(`actions/runs/${singleRun.runId}/attempts/1/jobs?per_page=100`);
  const jobs = inventory.jobs;
  requireEvidence(Array.isArray(jobs) && jobs.length === inventory.total_count &&
    new Set(jobs.map(j => j.id)).size === jobs.length && jobs.every(j => id(String(j.id)) &&
      String(j.run_id) === singleRun.runId && j.run_attempt === 1 && j.head_sha === singleRun.source), 'untrusted-controller-jobs');
  const requireJob = (name, steps) => {
    const matches = jobs.filter(j => j.name === name);
    const selected = matches[0];
    requireEvidence(matches.length === 1 && selected.status === 'completed' && selected.conclusion === 'success' &&
      Array.isArray(selected.steps) && steps.every(label => {
        const found = selected.steps.filter(s => s.name === label);
        return found.length === 1 && found[0].status === 'completed' && found[0].conclusion === 'success';
      }), `unverified-release-predecessor:${name}`);
  };
  requireJob('admit', ['Run node scripts/release-single.mjs admit']);
  if (expected !== 'qualify' && req.mode === 'new') requireJob('qualify', ['Qualify exact candidate', 'Retain qualified candidate and evidence']);
  if (['prepare', 'deploy'].includes(expected) && !req.release) requireJob('retain', ['Recheck verified archive', 'Publish verified release']);
  if (expected === 'deploy') requireJob('prepare', ['Run node scripts/release-single.mjs stage', 'Run node scripts/release-single.mjs package']);
}

// GitHub needs carries this digest from a successful read-only job. The
// privileged consumer reconstructs it from independently verified bytes.
export function selectionDigest(req, singleRun, consumer, invalidations, result, registry) {
  const { content, descriptor } = result;
  requireEvidence(digest(content.recordSha256) && /^sha256:[a-f0-9]{64}$/.test(consumer.digest) && registry, 'missing-release-selection');
  return hash(JSON.stringify([req, singleRun, consumer.digest, invalidations, hash(registry), content.recordSha256,
    content.a2Qualification, content.ci, content.producer, content.candidate, content.identity,
    req.mode === 'new' ? null : [qualifiedIds(descriptor), descriptor.archiveSha256],
    req.release ? releasePin(result) : null]));
}

export function verifyLiveAuthority(content, registry, api = read) {
  // vars is a dispatch-time snapshot. If live read access is unavailable,
  // ordinary publication and rollback remain closed.
  const live = api('actions/variables/A2_AUTHORITY_REGISTRY');
  requireEvidence(live.name === 'A2_AUTHORITY_REGISTRY' && registry && live.value === registry, 'authority-registry-changed');
  const { profiles, activeSource } = uniqueJson(registry);
  requireEvidence(Array.isArray(profiles) && profiles.filter(p => p.status === 'active').length === 1 &&
    profiles.find(p => p.status === 'active').source === activeSource, 'invalid-authority-registry');
  const decision = content.a2Qualification;
  const authority = decision?.measurement?.authority ?? decision?.authority;
  if (!authority) {
    if (decision?.decision === 'A2_EXISTING_QUALIFICATION_REUSABLE' && !decision.version &&
      decision.candidate?.source === content.source && decision.candidate.tree === content.tree &&
      decision.historical?.decision === 'A2_IMMUTABLE_HISTORICAL_REPLAY_PASS') return;
    execFileSync('git', ['--no-replace-objects', 'merge-base', '--is-ancestor', content.source, preEnforcement]);
    return;
  }
  const matching = profiles.filter(p => p.profileId === authority.profileId || p.source === authority.source);
  requireEvidence(matching.length === 1 && ['active', 'retired'].includes(matching[0].status) &&
    matching[0].profileId === authority.profileId && matching[0].source === authority.source &&
    authority.source === authority.executionSha && /^[a-f0-9]{40}$/.test(authority.source), 'qualification-authority-revoked');
}

function verifySelection(job, req, singleRun, consumer, invalidations, result) {
  const { descriptor, content } = result;
  const producing = job === 'admit' || job === 'qualify';
  const registry = env.A2_AUTHORITY_REGISTRY;
  const selection = selectionDigest(req, singleRun, consumer, invalidations, result, registry);
  if (!producing) requireEvidence((req.mode === 'new' ? env.QUALIFIED_SELECTION : env.ADMITTED_SELECTION) === selection, 'verified-selection-changed');
  if (req.mode !== 'rollback') {
    if (descriptor) {
      const { artifact, run } = verifyQualificationTransport(qualifiedIds(descriptor), { api: read, singleRun });
      requireEvidence(run.workflow_id === 468284778 && run.path === singleWorkflow && run.head_sha === req.source &&
        artifact.digest === 'sha256:' + descriptor.archiveSha256 && artifact.size_in_bytes === descriptor.archiveSize &&
        (req.mode !== 'new' || (descriptor.issuerRun === singleRun.runId && descriptor.qualifiedArtifactId === env.ISSUED_ID &&
          descriptor.archiveSha256 === env.ISSUED_ARCHIVE?.replace(/^sha256:/, ''))), 'qualified-archive-changed');
    }
    verifyOrdinaryTuple(req, content, consumer);
    verifyA2Continuation(content.a2Qualification, read);
  }
  verifyLiveAuthority(content, registry);
  if (req.mode !== 'rollback') currentCI({ source: req.source, run: content.ci.runId, attempt: content.ci.attempt });
  invocation('single');
  if (producing) output('selection', selection);
}

export function exactArchive(req, singleRun, invalidations, issued, prepare = prepareQualifiedArchive) {
  const fresh = req.mode === 'new';
  const selection = fresh ? { runId: singleRun.runId, attempt: '1', artifactId: issued.id }
    : { runId: req.run, attempt: req.attempt, artifactId: req.artifact };
  const record = fresh ? issued.record : req.proof;
  requireEvidence(id(selection.artifactId) && digest(record), 'missing-qualification-output');
  const result = prepare(selection, { invalidations, download: artifact => readReleaseEvidence(`actions/artifacts/${artifact}/zip`),
    verify: (ids, options) => verifyQualifiedArtifact(ids, { ...options, singleRun }) });
  const { descriptor, content } = result;
  requireEvidence(descriptor.source === req.source && descriptor.recordSha256 === record, 'wrong-qualified-selection');
  if (fresh) requireEvidence(content.ci.runId === req.run && String(content.ci.attempt) === req.attempt &&
    content.producer.runId === req.run && String(content.producer.attempt) === req.attempt && content.candidate.id === req.artifact, 'wrong-candidate');
  return result;
}
export function selectedRelease(req, singleRun, invalidations, created, verify = verifyRetainedRelease, prior = verifyPriorDeployment) {
  const result = verify(`vcs-${req.source}`, { singleRun, invalidations });
  const pin = releasePin(result);
  verifyReleasePin(pin, result);
  requireEvidence(pin.source === req.source && (req.release
    ? pin.releaseId === req.release && pin.descriptorSha256 === req.proof
    : pin.releaseId === created.id && pin.archiveSha256 === created.archive && pin.recordSha256 === created.record), 'retained-selection-changed');
  if (req.mode === 'rollback') prior(req.run, pin.tag, pin.contentDigest,
    { attempt: req.attempt, singleRun, retained: result, deploymentId: req.prior_deployment });
  return result;
}
export function previous(req, singleRun, currentJob, api = read, options = {}) {
  requireEvidence(!req.recovery || options.recovery === req.recovery, 'recovery-proof-required');
  const result = verifyPreviousPagesOutcome(singleRun.runId, { singleRun, currentJob, beforeApproval: !currentJob, readApi: api, ...options });
  requireEvidence(result.deploymentId === req.previous, 'intervening-deployment');
  return options.recovery ? result : result.currentDeploymentId;
}
// Reconcile a pinned incident at admission, before review, and again after approval.
export async function reconcileSelection(req, retained, singleRun, currentJob, {
  api = read, invalidations, prove = verifyRecoveryPublicState, verify = observeHistoricalRelease, readLog = readPagesLog, canonical,
} = {}) {
  if (!req.recovery) return { deployment: previous(req, singleRun, currentJob, api, { invalidations, retained, readLog, canonical, verify }) };
  requireEvidence(['retained', 'rollback'].includes(req.mode) && retained?.releaseId === req.release &&
    retained.descriptorSha256 === req.proof && retained.descriptor.source === req.source, 'recovery-selected-release-mismatch');
  const recovery = validateRecoveryRequest(req.recovery, retained.tag, retained.descriptor.contentDigest);
  const publicProof = await prove(recovery, { invalidations, verifyRetained: (tag, opts) => verify(tag, { ...opts, singleRun, readApi: api }) });
  const outcome = previous(req, singleRun, currentJob, api, { recovery, selectedTag: retained.tag,
    selectedDigest: retained.descriptor.contentDigest, publicProof, invalidations, retained, verify, canonical, readLog });
  const { currentDeploymentId: deployment, ...incident } = outcome;
  return { deployment, incident, evidence: hash(JSON.stringify([recovery, incident])) };
}
function currentJob(singleRun, pin) {
  const inventory = read(`actions/runs/${singleRun.runId}/attempts/1/jobs?per_page=100`);
  requireEvidence(Array.isArray(inventory.jobs) && inventory.jobs.length === inventory.total_count, 'incomplete-deployment-inventory');
  const jobs = inventory.jobs.filter(j => j.name === `Publish ${pin.tag} / ${pin.contentDigest}`);
  const job = jobs[0];
  requireEvidence(jobs.length === 1 && id(String(job.id)) && String(job.run_id) === singleRun.runId &&
    job.run_attempt === 1 && job.head_sha === singleRun.source && job.status === 'in_progress', 'deployment-job-unverified');
  return job;
}
function post(path, body) {
  return JSON.parse(execFileSync('gh', ['api', '--method', 'POST', `repos/${REPO}/${path}`, '--input', '-'],
    { input: JSON.stringify(body), timeout: 30000 }));
}
// The environment status owns run/job identity. The descriptor commits to the archive,
// record, source and payload. Leave the final job conclusion to GitHub.
export function recordOutcome({ job, deployment, approver, pin, log }, api = read, write = post) {
  const operation = pagesOperation(log, job.head_sha);
  requireEvidence(api(`pages/deployments/${operation}`).status === 'succeed', 'pages-operation-unverified');
  const description = `verified ${pin.releaseId} ${pin.descriptorSha256} ${operation} ${approver}`;
  requireEvidence(id(deployment) && id(approver) && id(pin.releaseId) && digest(pin.descriptorSha256) && description.length <= 140, 'invalid-binding');
  const path = `deployments/${deployment}/statuses`;
  const log_url = `https://github.com/${REPO}/actions/runs/${job.run_id}/job/${job.id}`;
  const response = write(path, { state: 'in_progress', description, log_url, environment: 'github-pages', auto_inactive: false });
  requireEvidence(id(String(response.id)), 'binding-write-unresolved');
  const status = api(`${path}/${response.id}`);
  requireEvidence(status.id === response.id && status.log_url === log_url && status.state === 'in_progress' &&
    status.description === description && status.environment === 'github-pages', 'binding-readback-unresolved');
  return { deployment, log_url, description, statusId: status.id };
}
async function execute(job) {
  invocation('single');
  const singleRun = { runId: env.GITHUB_RUN_ID, source: env.GITHUB_SHA };
  const consumer = a2ConsumerPolicy();
  const req = request(uniqueJson(env.REQUEST), singleRun.source, consumer);
  if (consumer) verifyController(job, req, singleRun);
  const history = execFileSync('git', ['rev-list', '--first-parent', 'refs/remotes/origin/main'], { encoding: 'utf8' });
  requireEvidence(history.split('\n').includes(req.source), 'source-not-on-canonical-main');
  const policy = readFileSync('scripts/qualified-artifact-invalidations.json');
  const invalidations = JSON.parse(policy);
  const issued = { id: env.ISSUED_ID, record: env.ISSUED_RECORD };
  const created = { id: env.CREATED_ID, archive: env.CREATED_ARCHIVE, record: env.CREATED_RECORD };
  const recheck = result => {
    if (consumer) verifySelection(job, req, singleRun, consumer, invalidations, result);
  };
  const readback = pin => {
    const result = selectedRelease(req, singleRun, invalidations, created);
    verifyReleasePin(pin, result);
    recheck(result);
    return result;
  };
  if (req.mode === 'new' && ['admit', 'qualify', 'retain', 'deploy'].includes(job)) currentCI(req);
  if (job === 'admit') {
    const retained = req.release ? selectedRelease(req, singleRun, invalidations) : undefined;
    const checked = await reconcileSelection(req, retained, singleRun, undefined, { invalidations });
    if (checked.evidence) output('incident', checked.evidence);
    const selected = req.mode === 'qualified' ? exactArchive(req, singleRun, invalidations) : retained;
    if (consumer && selected) {
      if (req.mode !== 'rollback') {
        verifyOrdinaryTuple(req, selected.content, consumer);
        await verifyReuse(req, singleRun, selected, invalidations);
      }
      recheck(selected);
    }
    output('mode', req.mode);
  } else if (job === 'qualify' && req.mode === 'new') {
    const { verifyReleaseBContract } = await import('./release-artifact-qualify.mjs');
    await verifyReleaseBContract({ singleIssuer: true });
    const { issueQualifiedArtifact } = await import('./qualified-artifact-issuer.mjs');
    const ids = [req.source, req.run, req.attempt, req.run, req.attempt, req.artifact];
    const { stage, record } = await issueQualifiedArtifact(ids, { issuerWorkflow: singleWorkflow });
    output('stage', stage);
    const recordSha256 = hash(readFileSync(join(stage, 'qualified.json')));
    if (consumer) {
      previous(req, singleRun, undefined, read, { invalidations });
      recheck({ content: { ...record, recordSha256, a2Qualification: readQualification(stage, record) } });
    }
    output('record', recordSha256);
  } else if (job === 'check' && !req.release) {
    const prepared = exactArchive(req, singleRun, invalidations, issued);
    recheck(prepared);
    const result = writeQualifiedStage(prepared, singleWorkflow);
    output('stage', result.stage);
    output('descriptor', result.descriptorHash);
    output('archive', result.archiveHash);
    output('record', result.descriptor.recordSha256);
  } else if (job === 'retain' && !req.release) {
    const stage = stagePath(env.STAGE);
    try {
      const retained = publish(stage, env.DESCRIPTOR, env.ARCHIVE, singleRun, result => {
        if (consumer) previous(req, singleRun, undefined, read, { invalidations });
        recheck(result);
      });
      output('release', retained.releaseId);
    }
    finally { rmSync(stage, { recursive: true, force: true }); }
  } else if (job === 'stage' || job === 'deploy') {
    const result = selectedRelease(req, singleRun, invalidations, created);
    const pin = releasePin(result);
    recheck(result);
    const { stage } = writeRetainedStage(result);
    output('stage', stage);
    if (job === 'stage') {
      if (consumer && !req.recovery) previous(req, singleRun, undefined, read, { invalidations });
      if (req.recovery) {
        const checked = await reconcileSelection(req, result, singleRun, undefined, { invalidations });
        requireEvidence(checked.evidence === env.ADMITTED_INCIDENT, 'incident-changed-during-preparation');
        output('incident', checked.evidence);
        appendFileSync(env.GITHUB_STEP_SUMMARY, `### Incident reconciliation awaiting fresh approval\n\n${JSON.stringify(checked.incident)}\n\nOperator reason: \`${req.recovery.reason}\`\n\nEvidence SHA-256 ${checked.evidence}\n`);
      }
      output('pin', JSON.stringify(pin));
      output('tag', pin.tag);
      output('digest', pin.contentDigest);
    } else {
      verifyReleasePin(JSON.parse(env.PIN), result);
      const current = currentJob(singleRun, pin);
      const { deployment, evidence } = await reconcileSelection(req, result, singleRun, String(current.id), { invalidations });
      if (req.recovery) {
        requireEvidence(evidence === env.REVIEWED_INCIDENT, 'incident-changed-after-approval');
        verifyReleasePin(pin, selectedRelease(req, singleRun, invalidations, created));
      }
      const { approver } = verifyPublicationEnvironment({ runId: singleRun.runId, attempt: '1', includeApprover: true });
      await checkPackage(stage, pin, req);
      if (consumer) {
        const latest = readback(pin);
        const final = await reconcileSelection(req, latest, singleRun, String(current.id), { invalidations });
        requireEvidence(final.deployment === deployment && final.evidence === evidence, 'deployment-changed-after-package');
        requireEvidence(verifyPublicationEnvironment({ runId: singleRun.runId, attempt: '1', includeApprover: true }).approver === approver,
          'approval-changed-after-package');
        recheck(latest);
      }
      invocation('single');
      output('approval', JSON.stringify({ deployment, approver, jobId: current.id }));
    }
  } else if (job === 'package') {
    const pin = JSON.parse(env.PIN);
    const stage = stagePath(env.STAGE);
    const pkg = await checkPackage(stage, pin, req);
    if (consumer) {
      const latest = readback(pin);
      const checked = await reconcileSelection(req, latest, singleRun, undefined, { invalidations });
      if (req.recovery) requireEvidence(checked.evidence === env.ADMITTED_INCIDENT, 'incident-changed-after-package');
    }
    const record = JSON.parse(readFileSync(join(stage, 'contents/qualified.json')));
    output('transport', pkg.transportDigest);
    appendFileSync(env.GITHUB_STEP_SUMMARY, [
      `## Review ${req.mode} · expected previous deployment ${req.previous}`,
      `- Source ${pin.source} · Main CI ${record.ci.runId}/${record.ci.attempt} · candidate ${record.candidate.id}`,
      `- Qualified ${record.historicalDecision} / ${record.browserEvidence.status} · ${pin.recordSha256} · issuer ${record.issuer.runId}/${record.issuer.attempt} · artifact ${pkg.descriptor.qualifiedArtifactId}`,
      `- Policy main ${singleRun.source} · invalidations ${hash(policy)} · source policy ${hash(JSON.stringify(record.sourcePolicy))}`,
      `- Release ${pin.releaseId} · ${pin.tag} · descriptor ${pin.descriptorSha256} · archive ${pin.archiveSha256}`,
      `- Payload ${pin.contentDigest} · manifest ${hash(readFileSync(join(stage, 'contents/candidate/manifest.json')))}`,
      `- Pages ${pkg.name} / ${pkg.artifactId} · ${pkg.transportDigest}`, '',
    ].join('\n'));
  } else if (job === 'record') {
    const pin = JSON.parse(env.PIN);
    const current = currentJob(singleRun, pin);
    const approval = JSON.parse(env.APPROVAL);
    if (consumer) readback(pin);
    // Publication may have changed public bytes. Do not compare against the pre-deploy sample here.
    const [latest] = read('deployments?environment=github-pages&per_page=1');
    const [status] = read(`deployments/${approval.deployment}/statuses?per_page=1`);
    requireEvidence(current.id === approval.jobId && String(latest?.id) === approval.deployment && latest.sha === singleRun.source &&
      latest.environment === 'github-pages' && status?.state === 'in_progress' &&
      status.log_url === `https://github.com/${REPO}/actions/runs/${singleRun.runId}/job/${current.id}`, 'deployment-changed');
    const steps = current.steps.filter(step => step.name === 'Deploy approved Pages package');
    requireEvidence(steps.length === 1 && steps[0].conclusion === 'success' && Number.isSafeInteger(steps[0].number), 'pages-step-unverified');
    const log = readPagesLog(current.id, steps[0].number);
    const binding = recordOutcome({ ...approval, job: current, pin, log });
    appendFileSync(env.GITHUB_STEP_SUMMARY, `Public sample verified and recorded\n\n${JSON.stringify(binding)}\n`);
  } else throw Error('invalid-release-operation');
}
function checkPackage(stage, pin, req) {
  if (req.mode === 'new') requireEvidence(id(env.ISSUED_ID), 'missing-issued-id');
  return verifyPackage(stage, pin.descriptorSha256, pin.archiveSha256, env.PAGES_ID,
    { single: { qualifiedId: req.mode === 'new' ? env.ISSUED_ID : undefined } });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await execute(process.argv[2]);
}
