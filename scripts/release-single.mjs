// Entry points for individual jobs. GitHub needs owns sequencing and authorization.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO, verifyRun } from './release-candidate-eligibility.mjs';
import { verifyReleaseBContract } from './release-artifact-qualify.mjs';
import { issueQualifiedArtifact } from './qualified-artifact-issuer.mjs';
import { verifyQualifiedArtifact } from './qualified-artifact-verify.mjs';
import { prepareQualifiedArchive } from './retained-qualified-archive.mjs';
import { readReleaseEvidence, verifyRetainedRelease, verifyPriorDeployment, verifyPreviousPagesOutcome } from './retained-release.mjs';
import { invocation, singleWorkflow, publish, stagePath, writeQualifiedStage, writeRetainedStage,
  releasePin, verifyReleasePin, verifyPublicationEnvironment, verifyPackage } from './retained-release-workflow.mjs';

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
  const fields = { new: ['run', 'attempt', 'artifact'], qualified: ['run', 'attempt', 'artifact', 'proof'],
    retained: ['release', 'proof'], rollback: ['release', 'proof', 'run', 'attempt'] };
  requireEvidence(Object.hasOwn(fields, mode) && id(previous) && /^[a-f0-9]{40}$/.test(source) && typeof source === 'string', 'invalid-request');
  const allowed = ['mode', 'source', 'previous', ...fields[mode]];
  for (const key of Object.keys(input)) requireEvidence(allowed.includes(key) || input[key] === '', 'unexpected-input');
  for (const key of fields[mode]) requireEvidence(key === 'proof' ? digest(input[key]) : id(input[key]), 'missing-or-invalid-input');
  if (mode === 'new') requireEvidence(source === main, 'main-advanced');
  return { mode, source, previous, run, attempt, artifact, proof, release };
}
export function currentCI(req, api = read) {
  verifyRun(api(`actions/runs/${req.run}`), { id: req.run, attempt: req.attempt, source: req.source,
    path: '.github/workflows/pages.yml', event: 'push', workflowId: 304398257 });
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
  if (req.mode === 'rollback') prior(req.run, pin.tag, pin.contentDigest, { attempt: req.attempt, singleRun });
  return result;
}
export function previous(req, singleRun, currentJob, api = read) {
  const result = verifyPreviousPagesOutcome(singleRun.runId, { singleRun, currentJob, beforeApproval: !currentJob, readApi: api });
  requireEvidence(result.deploymentId === req.previous, 'intervening-deployment');
  return result.currentDeploymentId;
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
  const matches = [...log.matchAll(/Created deployment for ([a-f0-9]{40}), ID: ([A-Za-z0-9_-]+)(?=\s|$)/g)];
  requireEvidence(log.split('Created deployment for ').length === 2 && matches.length === 1 && matches[0][1] === job.head_sha, 'pages-operation-ambiguous');
  const operation = matches[0][2];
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
  const req = request(JSON.parse(env.REQUEST), singleRun.source);
  const history = execFileSync('git', ['rev-list', '--first-parent', 'refs/remotes/origin/main'], { encoding: 'utf8' });
  requireEvidence(history.split('\n').includes(req.source), 'source-not-on-canonical-main');
  const policy = readFileSync('scripts/qualified-artifact-invalidations.json');
  const invalidations = JSON.parse(policy);
  const issued = { id: env.ISSUED_ID, record: env.ISSUED_RECORD };
  const created = { id: env.CREATED_ID, archive: env.CREATED_ARCHIVE, record: env.CREATED_RECORD };
  if (req.mode === 'new' && job !== 'record') currentCI(req);
  if (job === 'admit') {
    previous(req, singleRun);
    if (req.release) selectedRelease(req, singleRun, invalidations);
    if (req.mode === 'qualified') exactArchive(req, singleRun, invalidations);
    output('mode', req.mode);
  } else if (job === 'qualify' && req.mode === 'new') {
    await verifyReleaseBContract();
    const ids = [req.source, req.run, req.attempt, req.run, req.attempt, req.artifact];
    const { stage } = await issueQualifiedArtifact(ids, { issuerWorkflow: singleWorkflow });
    output('stage', stage);
    output('record', hash(readFileSync(join(stage, 'qualified.json'))));
  } else if (job === 'check' && !req.release) {
    const prepared = exactArchive(req, singleRun, invalidations, issued);
    const result = writeQualifiedStage(prepared, singleWorkflow);
    output('stage', result.stage);
    output('descriptor', result.descriptorHash);
    output('archive', result.archiveHash);
    output('record', result.descriptor.recordSha256);
  } else if (job === 'retain' && !req.release) {
    const stage = stagePath(env.STAGE);
    try { output('release', publish(stage, env.DESCRIPTOR, env.ARCHIVE, singleRun).releaseId); }
    finally { rmSync(stage, { recursive: true, force: true }); }
  } else if (job === 'stage' || job === 'deploy') {
    const result = selectedRelease(req, singleRun, invalidations, created);
    const pin = releasePin(result);
    const { stage } = writeRetainedStage(result);
    output('stage', stage);
    if (job === 'stage') {
      previous(req, singleRun);
      output('pin', JSON.stringify(pin));
      output('tag', pin.tag);
      output('digest', pin.contentDigest);
    } else {
      verifyReleasePin(JSON.parse(env.PIN), result);
      const current = currentJob(singleRun, pin);
      const deployment = previous(req, singleRun, String(current.id));
      const { approver } = verifyPublicationEnvironment({ runId: singleRun.runId, attempt: '1', includeApprover: true });
      await checkPackage(stage, pin, req);
      invocation('single');
      output('approval', JSON.stringify({ deployment, approver, jobId: current.id }));
    }
  } else if (job === 'package') {
    const pin = JSON.parse(env.PIN);
    const stage = stagePath(env.STAGE);
    const pkg = await checkPackage(stage, pin, req);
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
    requireEvidence(current.id === approval.jobId && previous(req, singleRun, String(current.id)) === approval.deployment, 'deployment-changed');
    const steps = current.steps.filter(step => step.name === 'Deploy approved Pages package');
    requireEvidence(steps.length === 1 && steps[0].conclusion === 'success' && Number.isSafeInteger(steps[0].number), 'pages-step-unverified');
    const log = execFileSync('gh', ['api', '--allow-escape-sequences', '-H', 'X-GitHub-Api-Version: 2026-03-10',
      `repos/${REPO}/actions/jobs/${current.id}/steps/${steps[0].number}/logs`], { encoding: 'utf8', timeout: 30000 });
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
