// Entry points for individual jobs. GitHub needs owns sequencing and authorization.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { REPO, verifyRun, verifyArtifactMetadata } from './release-run-identity.mjs';
import { acceptedLocalReview, requireOwnerDispatch, verifyIssuerEvidence, verifyLocalIssuer,
  verifyQualifiedArtifact, verifyQualificationTransport } from './qualified-artifact-verify.mjs';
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
export function request(input, main) {
  const { mode, source, previous, run, attempt, artifact, proof, release } = input;
  const fields = { new: ['run', 'attempt', 'artifact', 'proof'], qualified: ['run', 'attempt', 'artifact', 'proof'],
    retained: ['release', 'proof'], rollback: ['release', 'proof', 'run', 'attempt', 'prior_deployment'] };
  requireEvidence(Object.hasOwn(fields, mode) && id(previous) && /^[a-f0-9]{40}$/.test(source) && typeof source === 'string', 'invalid-request');
  const allowed = ['mode', 'source', 'previous', ...fields[mode]];
  if (mode === 'retained' || mode === 'rollback') allowed.push('recovery');
  let recovery;
  if (input.recovery) {
    requireEvidence(typeof input.recovery === 'string' && input.recovery.length <= 3000, 'invalid-recovery-input');
    recovery = JSON.parse(input.recovery);
    requireEvidence(recovery?.deploymentId === previous, 'recovery-incident-changed');
    validateRecoveryRequest(recovery, `vcs-${source}`, recovery.selectedDigest);
  }
  for (const key of Object.keys(input)) requireEvidence(allowed.includes(key) || input[key] === '', 'unexpected-input');
  for (const key of fields[mode]) requireEvidence(key === 'proof' ? digest(input[key]) : id(input[key]), 'missing-or-invalid-input');
  if (mode === 'rollback') requireEvidence(source !== main, 'rollback-requires-prior-source');
  else requireEvidence(source === main, 'main-advanced');
  return { mode, source, previous, run, attempt, artifact, proof, release, recovery, prior_deployment: input.prior_deployment };
}
export function currentCI(req, api = read) {
  verifyRun(api(`actions/runs/${req.run}`), { id: req.run, attempt: req.attempt, source: req.source,
    path: '.github/workflows/pages.yml', event: 'push', workflowId: 304398257 });
}
// Reuse the enrolled gate in read-only admission. For rollback, the original
// receipt selects the run. The gate authenticates its attempt, jobs, uploads,
// issuance window and registry history before we compare the entire decision.
export async function verifyDirectQualification(content, rollback, gate) {
  const { source, tree, a2Qualification } = content;
  requireEvidence(!env.A2_QUALIFICATION_RUN_ID, 'unexpected-a2-run-override');
  if (rollback && a2Qualification?.decision === 'A2_CURRENT_CANDIDATE_QUALIFIED') {
    requireEvidence(Number.isSafeInteger(a2Qualification.runId) && a2Qualification.runId > 0, 'invalid-a2-run');
    env.A2_QUALIFICATION_RUN_ID = String(a2Qualification.runId);
  }
  try {
    const verified = await gate({ source, tree, release: true });
    if (verified.decision === 'A2_PRE_POLICY_RELEASE_SOURCE') {
      // The established cutoff predates receipts. This branch of requireA2
      // returns before resolving the active registry, so validate it here.
      const { resolveA2Authority } = await import('./ground-glass-a2/authority-profile.mjs');
      const registry = env.A2_AUTHORITY_REGISTRY;
      resolveA2Authority({ repositoryRoot: process.cwd(), registry, dispatchSha: JSON.parse(registry).activeSource,
        issuing: true, issuedAt: new Date().toISOString() });
      if (rollback && a2Qualification === undefined) return;
    }
    requireEvidence(isDeepStrictEqual(verified, a2Qualification), 'qualification-decision-changed');
  } finally {
    delete env.A2_QUALIFICATION_RUN_ID;
  }
}

function qualifiedIds(descriptor) {
  return { runId: descriptor.issuerRun, attempt: descriptor.issuerAttempt, artifactId: descriptor.qualifiedArtifactId };
}

// Only admit imports source-side verification for an existing selection.
async function verifyReuse(req, singleRun, result, invalidations) {
  const { content, descriptor } = result;
  if (req.mode === 'retained') {
    verifyQualifiedArtifact(qualifiedIds(descriptor), { singleRun, invalidations, download: () => result.archive });
  }
  const { verifyReleaseBContract, localSourcePolicy } = await import('./release-artifact-qualify.mjs');
  await verifyReleaseBContract({ singleIssuer: true });
  if (req.mode !== 'rollback') {
    requireEvidence(isDeepStrictEqual(content.sourcePolicy, await localSourcePolicy(req.source)), 'qualification-policy-mismatch');
    const { runPreflight } = await import('./release-artifact-preflight.mjs');
    const { ci, producer, candidate, identity, tree } = content;
    const current = runPreflight([req.source, ci.runId, String(ci.attempt), producer.runId, String(producer.attempt), candidate.id]);
    requireEvidence(current.main === req.source && current.tree === tree && isDeepStrictEqual(current.ci, ci) &&
      isDeepStrictEqual(current.producer, producer) && isDeepStrictEqual(current.artifact, candidate) &&
      isDeepStrictEqual(current.identity, identity), 'qualification-origin-mismatch');
    return;
  }
  if (content.localReview) return;
  const { requireA2 } = await import('./require-a2-qualification.mjs');
  await verifyDirectQualification(content, true, requireA2);
}

export function verifyOrdinaryTuple(req, content, api = read) {
  const { ci, producer, candidate, source } = content;
  requireEvidence(source === req.source && id(ci?.runId) && Number.isSafeInteger(ci.attempt) && ci.attempt > 0 &&
    producer?.runId === ci.runId && producer.attempt === ci.attempt && id(String(producer.jobId)) && id(candidate?.id) &&
    (req.mode !== 'new' || (req.run === ci.runId && req.attempt === String(ci.attempt) && req.artifact === candidate.id)), 'wrong-originating-ci');
  const artifact = api(`actions/artifacts/${candidate.id}`);
  verifyArtifactMetadata(artifact, { artifactId: candidate.id, producerId: ci.runId, attempt: ci.attempt, source });
  requireEvidence(artifact.digest === candidate.transportDigest && artifact.size_in_bytes === candidate.transportSize &&
    artifact.created_at === candidate.createdAt && artifact.expires_at === candidate.expiresAt, 'changed-ci-artifact');
  const job = api(`actions/jobs/${producer.jobId}`);
  requireEvidence(job.id === producer.jobId && String(job.run_id) === ci.runId && job.run_attempt === ci.attempt &&
    job.name === 'ci' && job.head_sha === source && job.status === 'completed' && job.conclusion === 'success', 'changed-ci-job');
  currentCI({ source, run: ci.runId, attempt: ci.attempt }, api);
}

// A verified run and its immutable evidence must still be available. The
// privileged jobs never execute the candidate or load its qualification code.
export function verifyMeasurementTransport(decision, api = read) {
  if (decision?.decision !== 'A2_CURRENT_CANDIDATE_QUALIFIED') return;
  const { runId, attempt, authority } = decision;
  const prefix = `actions/runs/${runId}`;
  const inventory = api(prefix + '/artifacts?per_page=100');
  requireEvidence(Array.isArray(inventory.artifacts) && inventory.total_count === inventory.artifacts.length, 'incomplete-a2-artifacts');
  for (const type of ['raw', 'assessment', 'receipt']) {
    const matches = inventory.artifacts.filter(a => a.name === `a2-${type}-${runId}-${attempt}`);
    const item = matches[0];
    requireEvidence(matches.length === 1 && item.id === decision[type + 'ArtifactId'] && item.digest === decision[type + 'Digest'] &&
      item.expired === false && Date.parse(item.expires_at) > Date.now() && item.workflow_run?.id === runId &&
      item.workflow_run.head_sha === authority.dispatchSha, 'changed-a2-artifact');
  }
  const run = api(prefix);
  verifyRun(run, { id: String(runId), attempt, source: authority.dispatchSha, event: 'workflow_dispatch',
    path: '.github/workflows/a2-qualification.yml', workflowId: 448490555 });
  requireEvidence(run.display_title === 'A2 qualification ' + decision.candidate.source, 'changed-a2-run');
}

// The historical gate is selected from canonical Git history, never by a
// field supplied by the archive. N was the last main under hosted policy.
export function verifyRollbackEra(history, source, content) {
  const cutoff = history.indexOf('307676ca7acb7147ba1f859f387f50ec39547801');
  const index = history.indexOf(source);
  requireEvidence(cutoff >= 0 && index >= 0 && (index < cutoff) === Boolean(content.localReview),
    'rollback-policy-mismatch');
}

// GitHub needs binds the read-only decision to this invocation. Only a legacy
// rollback still depends on the authority snapshot.
export function selectionDigest(req, singleRun, invalidations, registry, result) {
  const values = [req, singleRun, invalidations];
  if (result) {
    const { descriptor, content } = result;
    requireEvidence(digest(content.recordSha256), 'missing-release-record');
    if (content.localReview) {
      const proof = req.mode === 'new' ? req.proof : content.localReview.proofSha256;
      requireEvidence(content.source === req.source && content.a2Qualification === undefined &&
        isDeepStrictEqual(content.localReview, acceptedLocalReview(content, proof)), 'qualification-local-review-changed');
      values.push(content.localReview);
    } else {
      requireEvidence(req.mode === 'rollback', 'missing-local-review');
      requireEvidence(registry, 'missing-authority-registry');
      values.push(hash(registry));
    }
    values.push(content.recordSha256, content.a2Qualification,
      req.mode === 'new' ? null : [qualifiedIds(descriptor), descriptor.archiveSha256],
      req.release ? releasePin(result) : null);
  }
  return hash(JSON.stringify(values));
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
  requireOwnerDispatch(env);
  invocation('single');
  const singleRun = { runId: env.GITHUB_RUN_ID, source: env.GITHUB_SHA };
  const req = request(JSON.parse(env.REQUEST), singleRun.source);
  const history = execFileSync('git', ['rev-list', '--first-parent', 'refs/remotes/origin/main'], { encoding: 'utf8' });
  requireEvidence(history.split('\n').includes(req.source), 'source-not-on-canonical-main');
  const policy = readFileSync('scripts/qualified-artifact-invalidations.json');
  const invalidations = JSON.parse(policy);
  const issued = { id: env.ISSUED_ID, record: env.ISSUED_RECORD };
  const created = { id: env.CREATED_ID, archive: env.CREATED_ARCHIVE, record: env.CREATED_RECORD };
  const registry = env.A2_AUTHORITY_REGISTRY;
  const selection = result => selectionDigest(req, singleRun, invalidations, registry, result);
  const recheck = result => {
    const { descriptor, content } = result;
    const selected = selection(result);
    const producing = job === 'admit' || job === 'qualify';
    if (!producing) requireEvidence(selected === (req.mode === 'new' ? env.QUALIFIED_SELECTION : env.ADMITTED_SELECTION),
      'verified-selection-changed');
    if (req.mode === 'rollback') {
      if (content.localReview) {
        const issuer = verifyIssuerEvidence(qualifiedIds(descriptor), { api: read, singleRun });
        verifyLocalIssuer(issuer, req.source);
      } else verifyMeasurementTransport(content.a2Qualification);
    }
    if (req.mode !== 'rollback') {
      if (descriptor) {
        const ids = qualifiedIds(descriptor);
        const { artifact, run } = verifyQualificationTransport(ids, { api: read, singleRun });
        verifyLocalIssuer(run, req.source);
        const latest = read(`actions/runs/${ids.runId}`);
        requireEvidence(run.path === singleWorkflow && run.workflow_id === 468284778 && run.head_sha === req.source &&
          latest.id === run.id && latest.run_attempt === run.run_attempt &&
          artifact.digest === 'sha256:' + descriptor.archiveSha256 && artifact.size_in_bytes === descriptor.archiveSize &&
          (req.mode !== 'new' || (ids.runId === singleRun.runId && ids.artifactId === issued.id &&
            descriptor.archiveSha256 === env.ISSUED_ARCHIVE?.replace(/^sha256:/, ''))), 'qualified-archive-changed');
      }
      verifyOrdinaryTuple(req, content);
    }
    invocation('single');
    if (producing) output('selection', selected);
  };
  const readback = pin => {
    const result = selectedRelease(req, singleRun, invalidations, created);
    verifyReleasePin(pin, result);
    recheck(result);
    return result;
  };
  if (req.mode === 'new' && ['admit', 'qualify'].includes(job)) currentCI(req);
  if (job === 'admit') {
    const retained = req.release ? selectedRelease(req, singleRun, invalidations) : undefined;
    const checked = await reconcileSelection(req, retained, singleRun, undefined, { invalidations });
    if (checked.evidence) output('incident', checked.evidence);
    const selected = req.mode === 'qualified' ? exactArchive(req, singleRun, invalidations) : retained;
    if (selected) {
      if (req.mode === 'rollback') verifyRollbackEra(history.split('\n'), req.source, selected.content);
      await verifyReuse(req, singleRun, selected, invalidations);
      recheck(selected);
    } else output('selection', selection());
    const proof = req.mode === 'new' ? req.proof : selected.content.localReview?.proofSha256;
    const decision = proof ? `Owner accepted independent local review · index SHA-256 ${proof}` : `Registry snapshot SHA-256 ${hash(registry)}`;
    appendFileSync(env.GITHUB_STEP_SUMMARY, `${decision} · ${req.mode} · ${req.source}\n`);
    output('mode', req.mode);
  } else if (job === 'qualify' && req.mode === 'new') {
    requireEvidence(selection() === env.ADMITTED_SELECTION, 'verified-selection-changed');
    const { verifyReleaseBContract } = await import('./release-artifact-qualify.mjs');
    await verifyReleaseBContract({ singleIssuer: true });
    const { issueQualifiedArtifact } = await import('./qualified-artifact-issuer.mjs');
    const ids = [req.source, req.run, req.attempt, req.run, req.attempt, req.artifact];
    const { stage, record } = await issueQualifiedArtifact(ids, { proofSha256: req.proof });
    output('stage', stage);
    const recordSha256 = hash(readFileSync(join(stage, 'qualified.json')));
    recheck({ content: { ...record, recordSha256, a2Qualification: readQualification(stage, record) } });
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
    try { output('release', publish(stage, env.DESCRIPTOR, env.ARCHIVE, singleRun, recheck).releaseId); }
    finally { rmSync(stage, { recursive: true, force: true }); }
  } else if (job === 'stage' || job === 'deploy') {
    const result = selectedRelease(req, singleRun, invalidations, created);
    const pin = releasePin(result);
    recheck(result);
    const { stage } = writeRetainedStage(result);
    output('stage', stage);
    if (job === 'stage') {
      if (!req.recovery) previous(req, singleRun, undefined, read, { invalidations });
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
      const latest = readback(pin);
      const final = await reconcileSelection(req, latest, singleRun, String(current.id), { invalidations });
      requireEvidence(final.deployment === deployment && final.evidence === evidence, 'deployment-changed-after-package');
      requireEvidence(verifyPublicationEnvironment({ runId: singleRun.runId, attempt: '1', includeApprover: true }).approver === approver,
        'approval-changed-after-package');
      recheck(latest);
      output('approval', JSON.stringify({ deployment, approver, jobId: current.id }));
    }
  } else if (job === 'package') {
    const pin = JSON.parse(env.PIN);
    const stage = stagePath(env.STAGE);
    const pkg = await checkPackage(stage, pin, req);
    const latest = readback(pin);
    const checked = await reconcileSelection(req, latest, singleRun, undefined, { invalidations });
    if (req.recovery) requireEvidence(checked.evidence === env.ADMITTED_INCIDENT, 'incident-changed-after-package');
    const record = JSON.parse(readFileSync(join(stage, 'contents/qualified.json')));
    output('transport', pkg.transportDigest);
    appendFileSync(env.GITHUB_STEP_SUMMARY, [
      `## Review ${req.mode} · expected previous deployment ${req.previous}`,
      `- Source ${pin.source} · Main CI ${record.ci.runId}/${record.ci.attempt} · candidate ${record.candidate.id}`,
      `- Qualified ${record.historicalDecision} / ${record.localReview ? record.localReview.status + ' · index SHA-256 ' + record.localReview.proofSha256 : record.browserEvidence.status} · ${pin.recordSha256} · issuer ${record.issuer.runId}/${record.issuer.attempt} · artifact ${pkg.descriptor.qualifiedArtifactId}`,
      `- Policy main ${singleRun.source} · invalidations ${hash(policy)} · source policy ${hash(JSON.stringify(record.sourcePolicy))}`,
      `- Release ${pin.releaseId} · ${pin.tag} · descriptor ${pin.descriptorSha256} · archive ${pin.archiveSha256}`,
      `- Payload ${pin.contentDigest} · manifest ${hash(readFileSync(join(stage, 'contents/candidate/manifest.json')))}`,
      `- Pages ${pkg.name} / ${pkg.artifactId} · ${pkg.transportDigest}`, '',
    ].join('\n'));
  } else if (job === 'record') {
    const pin = JSON.parse(env.PIN);
    const current = currentJob(singleRun, pin);
    const approval = JSON.parse(env.APPROVAL);
    readback(pin);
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
