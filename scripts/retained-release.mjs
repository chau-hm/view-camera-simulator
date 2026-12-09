import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectRetainedArchive } from './retained-qualified-archive.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = 'chau-hm/view-camera-simulator';
const retentionWorkflow = '.github/workflows/retained-release.yml';
const publicationWorkflows = new Set([retentionWorkflow, '.github/workflows/deploy-production.yml']);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const gh = (...args) => execFileSync('gh', args, { maxBuffer: 128 * 1024 * 1024 });
const api = (path) => JSON.parse(gh('api', `repos/${repo}/${path}`).toString('utf8'));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const id = (v) => typeof v === 'number' ? Number.isSafeInteger(v) && v > 0 : typeof v === 'string' && /^[1-9][0-9]{0,15}$/.test(v);
const sha = (v) => /^[a-f0-9]{40}$/.test(v ?? '');
const fail = (reason) => { throw new Error(reason); };

export function readReleaseEvidence(path, timeout = 30000) {
  return execFileSync('gh', ['api', '--method', 'GET', `repos/${repo}/${path}`], {
    maxBuffer: 128 * 1024 * 1024, timeout, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'],
  });
}

// GitHub CLI emits its HTTP status on stderr. Do not classify response bodies,
// JSON parse failures, validation exceptions or process failures as HTTP errors.
export function githubReadStatus(error) {
  if (error?.status !== 1 || error.signal || !error.stderr) return undefined;
  const line = String(error.stderr).trim().split('\n').at(-1);
  const match = /^gh: [^\r\n]+ \(HTTP ([1-5][0-9]{2})\)$/.exec(line);
  return match ? Number(match[1]) : undefined;
}

const delay = (ms) => new Promise((done) => setTimeout(done, ms));

// The caller must validate each observation before returning it. Only the
// explicit undefined sentinel means otherwise valid evidence is still incomplete.
export async function observeReleaseRead(read, { label, retryHttp = () => false, pause = delay, now = Date.now, deadline = Infinity, log = console.log }) {
  const waits = [2000, 5000, 10000];
  for (let i = 0; now() < deadline; i++) {
    let reason = 'incomplete evidence';
    try {
      const evidence = await read();
      if (evidence !== undefined && now() < deadline) return evidence;
    } catch (error) {
      const status = githubReadStatus(error);
      if (!retryHttp(status)) throw error;
      reason = `HTTP ${status}`;
    }
    if (i === waits.length || now() + waits[i] >= deadline) break;
    log(`Release evidence retry ${i + 1}/${waits.length}: ${label} (${reason})`);
    await pause(waits[i]);
  }
  throw Error(`release-evidence-unavailable:${label}`);
}

// Shared by in-progress draft readback and completed retention verification.
// This authenticates content and tag binding, not workflow completion.
export function verifyReleaseContents(tag, release, { readApi, download, invalidations, draft, expectedId, expectedDescriptor, expectedArchive, expectedTagObject } = {}) {
  if (!id(release?.id) || (expectedId && String(release.id) !== String(expectedId)) || release.tag_name !== tag || release.draft !== draft || release.prerelease !== false || release.author?.login !== 'github-actions[bot]' || !Array.isArray(release.assets)) fail('retained-release-untrusted');
  const assets = release.assets;
  if (assets.length !== 2 || new Set(assets.map((asset) => String(asset.id))).size !== 2) fail('retained-release-assets-invalid');
  const get = (name, limit, expected) => {
    const matches = assets.filter((asset) => asset.name === name);
    if (matches.length !== 1) fail('retained-release-assets-invalid');
    const asset = matches[0];
    if (!id(asset.id) || asset.state !== 'uploaded' || asset.uploader?.login !== 'github-actions[bot]' || !Number.isSafeInteger(asset.size) || asset.size < 1 || asset.size > limit || !/^sha256:[a-f0-9]{64}$/.test(asset.digest ?? '')) fail('retained-release-asset-untrusted');
    const bytes = download(String(asset.id));
    if (!Buffer.isBuffer(bytes) || bytes.length !== asset.size || `sha256:${hash(bytes)}` !== asset.digest || (expected && !bytes.equals(expected))) fail('retained-release-asset-corrupt');
    return { asset, bytes };
  };
  const descriptorAsset = get('release.json', 64 * 1024, expectedDescriptor);
  const descriptor = JSON.parse(descriptorAsset.bytes.toString('utf8'));
  const retention = descriptor.retention;
  if (!retention || retention.workflow !== retentionWorkflow || !id(retention.runId) || !id(retention.attempt) || !sha(retention.source) || tag !== `vcs-${descriptor.source}`) fail('retained-release-descriptor-invalid');
  const tagRef = readApi(`git/ref/tags/${tag}`);
  if (tagRef.ref !== `refs/tags/${tag}` || tagRef.object?.type !== 'tag' || !sha(tagRef.object.sha) || (expectedTagObject && tagRef.object.sha !== expectedTagObject)) fail('retained-release-tag-mismatch');
  const tagObject = readApi(`git/tags/${tagRef.object.sha}`);
  if (tagObject.sha !== tagRef.object.sha || tagObject.tag !== tag || tagObject.object?.type !== 'commit' || tagObject.object?.sha !== descriptor.source) fail('retained-release-tag-mismatch');
  let binding;
  try { binding = JSON.parse(tagObject.message); } catch { fail('retained-release-tag-binding-invalid'); }
  if (binding.schemaVersion !== 1 || binding.descriptorSha256 !== hash(descriptorAsset.bytes) || binding.archiveSha256 !== descriptor.archiveSha256 || binding.recordSha256 !== descriptor.recordSha256 || String(binding.retentionRun) !== String(retention.runId) || String(binding.retentionAttempt) !== String(retention.attempt)) fail('retained-release-tag-binding-invalid');
  const archive = get('qualified-pages.zip', 128 * 1024 * 1024, expectedArchive);
  const content = inspectRetainedArchive(archive.bytes, descriptor, invalidations);
  return { descriptorAsset, descriptor, retention, tagRef, archive, content };
}

// Authentication uses GitHub's repository-controlled retention execution and
// release metadata. Authorized repository release writers remain trusted; this
// does not turn mutable GitHub Releases into immutable or signed attestations.
export function verifyRetainedRelease(tag, { readApi = api, download = (asset) => gh('api', '-H', 'Accept: application/octet-stream', `repos/${repo}/releases/assets/${asset}`), invalidations,
  freshRetention, pause, log, canonical = (source) => git('rev-list', '--first-parent', 'refs/remotes/origin/main').split('\n').includes(source), sourceTree = (source) => git('rev-parse', `${source}^{tree}`) } = {}) {
  if (!/^vcs-[a-f0-9]{40}$/.test(tag ?? '')) fail('retained-release-invalid-tag');
  const release = readApi(`releases/tags/${tag}`);
  const { descriptorAsset, descriptor, retention, tagRef, archive, content } = verifyReleaseContents(tag, release, { readApi, download, invalidations, draft: false });
  const run = readApi(`actions/runs/${retention.runId}/attempts/${retention.attempt}`);
  if (String(run.id) !== String(retention.runId) || String(run.run_attempt) !== String(retention.attempt) || run.path !== retentionWorkflow || run.event !== 'workflow_dispatch' || run.head_branch !== 'main' || run.head_sha !== retention.source || run.status !== 'completed' || run.conclusion !== 'success' || run.repository?.full_name !== repo || run.head_repository?.full_name !== repo || !id(run.workflow_id) || !canonical(run.head_sha)) fail('retained-release-run-untrusted');
  const workflow = readApi(`actions/workflows/${run.workflow_id}`);
  if (String(workflow.id) !== String(run.workflow_id) || workflow.path !== retentionWorkflow) fail('retained-release-workflow-untrusted');
  if (freshRetention && (String(retention.runId) !== freshRetention.runId || String(retention.attempt) !== '1' || run.head_sha !== freshRetention.source)) fail('retained-identity-mismatch');
  const readJobs = freshRetention && readApi === api ? (path) => JSON.parse(readReleaseEvidence(path)) : readApi;
  let retainJobId;
  const readSteps = () => {
    const inventory = readJobs(`actions/runs/${retention.runId}/attempts/${retention.attempt}/jobs?per_page=100`);
    if (!Array.isArray(inventory?.jobs) || inventory.total_count !== inventory.jobs.length || inventory.jobs.some((job) => !id(job?.id) || String(job.run_id) !== String(retention.runId) || String(job.run_attempt) !== String(retention.attempt) || job.head_sha !== run.head_sha) || new Set(inventory.jobs.map((job) => String(job.id))).size !== inventory.jobs.length) fail('retained-release-job-inventory-invalid');
    const jobs = inventory.jobs.filter((job) => job.name === 'retain');
    if (jobs.length !== 1 || jobs[0].status !== 'completed' || jobs[0].conclusion !== 'success' || !Array.isArray(jobs[0].steps) || (retainJobId && retainJobId !== String(jobs[0].id))) fail('retained-release-job-untrusted');
    retainJobId = String(jobs[0].id);
    let pending = false;
    for (const name of ['Recheck verified archive', 'Publish verified release']) {
      const steps = jobs[0].steps.filter((step) => step?.name === name);
      if (steps.length !== 1) fail('retained-release-step-untrusted');
      const [{ status, conclusion }] = steps;
      if (status === 'completed' && conclusion === 'success') continue;
      if (freshRetention && status === 'pending' && conclusion === null) pending = true;
      else fail('retained-release-step-untrusted');
    }
    return pending ? undefined : true;
  };
  if (sourceTree(descriptor.source) !== descriptor.tree) fail('retained-release-source-tree-mismatch');
  const result = () => ({ status: 'RETAINED_RELEASE_VERIFIED', tag, releaseId: String(release.id), descriptorAssetId: String(descriptorAsset.asset.id), descriptorSha256: hash(descriptorAsset.bytes), archiveAssetId: String(archive.asset.id), tagObjectId: tagRef.object.sha, archiveSha256: hash(archive.bytes), descriptor, content, archive: archive.bytes, deploymentAuthorization: 'NOT_GRANTED', deployment: 'NOT_DEPLOYED' });
  if (freshRetention) {
    return observeReleaseRead(readSteps, { label: `retention/${retention.runId}/attempt/1/job-steps`, pause, log }).then(result);
  }
  readSteps();
  return result();
}

// A rollback is the same preparation/deployment path, with a successful prior
// deployment run supplied as evidence. Merely preparing a release is not a
// successful deployment. GitHub run/job metadata remains the outcome record.
export function verifyPriorDeployment(runId, tag, contentDigest, { attempt, readApi = api,
  canonical = (source) => git('rev-list', '--first-parent', 'refs/remotes/origin/main').split('\n').includes(source) } = {}) {
  if (!id(runId) || !/^vcs-[a-f0-9]{40}$/.test(tag ?? '') || !/^[a-f0-9]{64}$/.test(contentDigest ?? '')) fail('prior-deployment-identity-invalid');
  if (!id(attempt)) fail('prior-deployment-attempt-required');
  const run = readApi(`actions/runs/${runId}/attempts/${attempt}`);
  if (String(run.id) !== String(runId) || String(run.run_attempt) !== String(attempt) || !publicationWorkflows.has(run.path) || run.event !== 'workflow_dispatch' || run.head_branch !== 'main' || !sha(run.head_sha) || run.status !== 'completed' || run.conclusion !== 'success' || run.repository?.full_name !== repo || run.head_repository?.full_name !== repo || !id(run.workflow_id) || !canonical(run.head_sha)) fail('prior-deployment-run-untrusted');
  const workflow = readApi(`actions/workflows/${run.workflow_id}`);
  if (String(workflow.id) !== String(run.workflow_id) || workflow.path !== run.path) fail('prior-deployment-workflow-untrusted');
  const inventory = readApi(`actions/runs/${runId}/attempts/${run.run_attempt}/jobs?per_page=100`);
  if (!Array.isArray(inventory.jobs) || inventory.total_count !== inventory.jobs.length || inventory.jobs.some((job) => !id(job.id) || String(job.run_id) !== String(runId) || String(job.run_attempt) !== String(run.run_attempt) || job.head_sha !== run.head_sha) || new Set(inventory.jobs.map((job) => String(job.id))).size !== inventory.jobs.length) fail('prior-deployment-inventory-invalid');
  const jobs = inventory.jobs.filter((job) => job.name === `Publish ${tag} / ${contentDigest}`);
  if (jobs.length !== 1 || jobs[0].status !== 'completed' || jobs[0].conclusion !== 'success' || !Array.isArray(jobs[0].steps)) fail('prior-deployment-not-successful');
  for (const name of ['Deploy approved Pages package', 'Verify public index bytes']) {
    const steps = jobs[0].steps.filter((step) => step.name === name);
    if (steps.length !== 1 || steps[0].status !== 'completed' || steps[0].conclusion !== 'success') fail('prior-deployment-not-verified');
  }
  return { status: 'PRIOR_DEPLOYMENT_VERIFIED', runId: String(runId), attempt: run.run_attempt, tag, contentDigest };
}

export function validateRecoveryRequest(recovery, selectedTag, selectedDigest) {
  const common = ['schemaVersion', 'deploymentId', 'statusId', 'environmentState', 'runId', 'attempt', 'jobId', 'pagesId', 'pagesStatus', 'selectedTag', 'selectedDigest', 'reason'];
  const observed = Object.hasOwn(recovery ?? {}, 'observation');
  const keys = common.concat(observed ? ['observation'] : ['currentTag', 'currentReleaseId', 'currentTagObject', 'currentRecord', 'currentArchive', 'currentDigest']);
  if (!recovery || typeof recovery !== 'object' || Array.isArray(recovery) || recovery.schemaVersion !== 1 || Object.keys(recovery).sort().join(',') !== keys.sort().join(',') || !id(recovery.deploymentId) || !id(recovery.statusId) || !id(recovery.runId) || !id(recovery.attempt) || !id(recovery.jobId) || !/^vcs-[a-f0-9]{40}$/.test(recovery.selectedTag ?? '') || recovery.selectedTag !== selectedTag || recovery.selectedDigest !== selectedDigest || !/^[a-f0-9]{64}$/.test(recovery.selectedDigest ?? '') || !/^[A-Za-z0-9_-]{1,100}$/.test(recovery.pagesId ?? '') || !['failure', 'error'].includes(recovery.environmentState) || !['deployment_failed', 'deployment_perms_error', 'deployment_content_failed', 'succeed'].includes(recovery.pagesStatus) || typeof recovery.reason !== 'string' || recovery.reason.trim().length < 12 || recovery.reason.length > 500 || /[\r\n`]/.test(recovery.reason)) fail('recovery-authorization-invalid');
  if (observed) {
    const files = recovery.observation?.files;
    if (Object.keys(recovery.observation ?? {}).join(',') !== 'files' || !Array.isArray(files) || files.length !== 3 || new Set(files.map((entry) => entry?.path)).size !== 3 || files.filter((entry) => entry?.path === 'index.html').length !== 1 || files.filter((entry) => /^assets\/[A-Za-z0-9._-]+-[A-Za-z0-9_-]+\.(js|css)$/.test(entry?.path ?? '')).length !== 2 || files.some((entry) => !entry || Object.keys(entry).sort().join(',') !== 'path,sha256,size' || !Number.isSafeInteger(entry.size) || entry.size < 1 || entry.size > 20 * 1024 * 1024 || !/^[a-f0-9]{64}$/.test(entry.sha256 ?? ''))) fail('recovery-observation-invalid');
  } else if (!/^vcs-[a-f0-9]{40}$/.test(recovery.currentTag ?? '') || !id(recovery.currentReleaseId) || !sha(recovery.currentTagObject) || !/^[a-f0-9]{64}$/.test(recovery.currentRecord ?? '') || !/^[a-f0-9]{64}$/.test(recovery.currentArchive ?? '') || !/^[a-f0-9]{64}$/.test(recovery.currentDigest ?? '')) fail('recovery-authorization-invalid');
  return recovery;
}

// Fail closed if the latest earlier Pages deployment has no confirmed success.
// The environment creates a deployment for the current job before steps run;
// identify it by GitHub's status log URL and do not confuse it with a previous
// unresolved publication. An operator must reconcile failures before retrying.
export function verifyPreviousPagesOutcome(currentRun, { currentJob, readApi = api, recovery, selectedTag, selectedDigest, publicProof, readLog, canonical = (source) => git('rev-list', '--first-parent', 'refs/remotes/origin/main').split('\n').includes(source) } = {}) {
  if (!id(currentRun) || !id(currentJob)) fail('deployment-reconciliation-run-invalid');
  const deployments = readApi('deployments?environment=github-pages&per_page=100');
  if (!Array.isArray(deployments) || deployments.some((entry) => !id(entry?.id) || entry.environment !== 'github-pages') || new Set(deployments.map((entry) => String(entry.id))).size !== deployments.length) fail('deployment-reconciliation-inventory-invalid');
  if (recovery && deployments.length === 100) fail('recovery-deployment-inventory-incomplete');
  if (recovery && (deployments.some((entry) => !Number.isFinite(Date.parse(entry.created_at))) || deployments.some((entry, i) => i > 0 && Date.parse(deployments[i - 1].created_at) <= Date.parse(entry.created_at)))) fail('recovery-deployment-order-ambiguous');
  let currentFound = false;
  for (const entry of deployments) {
    const statuses = readApi(`deployments/${entry.id}/statuses?per_page=100`);
    if (!Array.isArray(statuses) || !statuses.length || statuses.some((status) => !Number.isFinite(Date.parse(status?.created_at)) || typeof status.state !== 'string' || typeof status.log_url !== 'string')) fail('deployment-reconciliation-status-unavailable');
    const newest = [...statuses].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
    if (newest.log_url === `https://github.com/${repo}/actions/runs/${currentRun}/job/${currentJob}`) { currentFound = true; continue; }
    // A failed environment job can be ignored only when GitHub identifies its
    // exact trusted workflow attempt and proves the deployment step was skipped.
    const match = newest.log_url.match(new RegExp(`^https://github\\.com/${repo}/actions/runs/([1-9][0-9]*)/job/([1-9][0-9]*)$`));
    if (match && ['failure', 'error'].includes(newest.state)) {
      const [, runId, jobId] = match;
      const job = readApi(`actions/jobs/${jobId}`);
      if (String(job.id) !== jobId || String(job.run_id) !== runId || !id(job.run_attempt)) fail('deployment-reconciliation-job-unverified');
      const run = readApi(`actions/runs/${runId}/attempts/${job.run_attempt}`);
      const steps = Array.isArray(job.steps) ? job.steps.filter((step) => step.name === 'Deploy approved Pages package') : [];
      if (String(run.id) !== runId || String(run.run_attempt) !== String(job.run_attempt) || !publicationWorkflows.has(run.path) || run.event !== 'workflow_dispatch' || run.head_branch !== 'main' || run.repository?.full_name !== repo || run.head_repository?.full_name !== repo) fail('deployment-reconciliation-job-unverified');
      if (run.path !== retentionWorkflow && (!/^Publish vcs-[a-f0-9]{40} \/ [a-f0-9]{64}$/.test(job.name ?? '') ||
          String(job.run_attempt) !== '1' || !sha(run.head_sha) || run.head_sha !== job.head_sha || entry.sha !== job.head_sha ||
          !canonical(run.head_sha))) fail('deployment-reconciliation-job-unverified');
      if (job.status === 'completed' && ['failure', 'cancelled'].includes(job.conclusion) && steps.length === 1 && steps[0].status === 'completed' && steps[0].conclusion === 'skipped') continue;
    }
    if (recovery) {
      validateRecoveryRequest(recovery, selectedTag, selectedDigest);
      if (!currentFound || !id(recovery.deploymentId) || !id(recovery.statusId) || statuses.length === 100 || statuses.filter((status) => status.created_at === newest.created_at).length !== 1 || String(entry.id) !== recovery.deploymentId || String(newest.id) !== recovery.statusId || newest.state !== recovery.environmentState || !['failure', 'error'].includes(newest.state)) fail('recovery-incident-changed');
      if (!id(recovery.runId) || !id(recovery.attempt) || !id(recovery.jobId) || !/^[A-Za-z0-9_-]{1,100}$/.test(recovery.pagesId ?? '') || newest.log_url !== `https://github.com/${repo}/actions/runs/${recovery.runId}/job/${recovery.jobId}` || recovery.runId === String(currentRun) && recovery.jobId === String(currentJob)) fail('recovery-association-invalid');
      if (!publicProof || publicProof.status !== 'PUBLICATION_VERIFIED') fail('recovery-public-state-unverified');
      if (recovery.observation) {
        if (publicProof.kind !== 'OBSERVED_NOT_IDENTIFIED' || publicProof.observationSha256 !== hash(Buffer.from(JSON.stringify(recovery.observation)))) fail('recovery-public-state-unverified');
      } else if (publicProof.tag !== recovery.currentTag || publicProof.releaseId !== recovery.currentReleaseId || publicProof.archiveSha256 !== recovery.currentArchive || publicProof.tagObjectId !== recovery.currentTagObject || publicProof.recordSha256 !== recovery.currentRecord || publicProof.contentDigest !== recovery.currentDigest) fail('recovery-public-state-unverified');
      const job = readApi(`actions/jobs/${recovery.jobId}`);
      const run = readApi(`actions/runs/${recovery.runId}/attempts/${recovery.attempt}`);
      if (String(job.id) !== recovery.jobId || String(job.run_id) !== recovery.runId || String(job.run_attempt) !== recovery.attempt || !/^Publish vcs-[a-f0-9]{40} \/ [a-f0-9]{64}$/.test(job.name ?? '') || job.status !== 'completed' || !['failure', 'cancelled'].includes(job.conclusion) || String(run.id) !== recovery.runId || String(run.run_attempt) !== recovery.attempt || !publicationWorkflows.has(run.path) || run.event !== 'workflow_dispatch' || run.head_branch !== 'main' || run.repository?.full_name !== repo || run.head_repository?.full_name !== repo || entry.sha !== job.head_sha || run.head_sha !== job.head_sha || !sha(run.head_sha) || !canonical(run.head_sha) || run.status !== 'completed' || !['failure', 'cancelled'].includes(run.conclusion) || !id(run.workflow_id)) fail('recovery-job-unverified');
      const workflow = readApi(`actions/workflows/${run.workflow_id}`);
      if (String(workflow.id) !== String(run.workflow_id) || workflow.path !== run.path) fail('recovery-workflow-unverified');
      const deploy = Array.isArray(job.steps) ? job.steps.filter((step) => step.name === 'Deploy approved Pages package') : [];
      const publicCheck = Array.isArray(job.steps) ? job.steps.filter((step) => step.name === 'Verify public index bytes') : [];
      if (deploy.length !== 1 || deploy[0].status !== 'completed' || !['failure', 'success'].includes(deploy[0].conclusion) || !id(deploy[0].number)) fail('recovery-deployment-step-unverified');
      if (deploy[0].conclusion === 'success' && (publicCheck.length !== 1 || publicCheck[0].status !== 'completed' || publicCheck[0].conclusion !== 'failure')) fail('recovery-public-failure-unverified');
      if (typeof readLog !== 'function') fail('recovery-pages-log-unavailable');
      const log = readLog(recovery.jobId, deploy[0].number);
      const matches = typeof log === 'string' ? [...log.matchAll(/Created deployment for ([a-f0-9]{40}), ID: ([A-Za-z0-9_-]+)/g)] : [];
      if (matches.length !== 1 || matches[0][1] !== job.head_sha || matches[0][2] !== recovery.pagesId) fail('recovery-pages-association-unverified');
      const pages = readApi(`pages/deployments/${recovery.pagesId}`);
      const failures = ['deployment_failed', 'deployment_perms_error', 'deployment_content_failed'];
      if (pages.status !== recovery.pagesStatus || !(deploy[0].conclusion === 'failure' ? failures.includes(pages.status) : pages.status === 'succeed')) fail('recovery-pages-outcome-unverified');
      return { status: 'PREVIOUS_DEPLOYMENT_RECONCILED', deploymentId: recovery.deploymentId, statusId: recovery.statusId, pagesId: recovery.pagesId, priorOutcome: pages.status, publicState: recovery.observation ? 'OBSERVED_NOT_IDENTIFIED' : recovery.currentTag };
    }
    if (newest.state !== 'success') fail('previous-pages-deployment-unresolved');
    return { status: 'PREVIOUS_DEPLOYMENT_CONFIRMED', deploymentId: String(entry.id) };
  }
  fail('previous-pages-deployment-unavailable');
}
