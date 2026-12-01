import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectRetainedArchive } from './retained-qualified-archive.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = 'chau-hm/view-camera-simulator';
const retentionWorkflow = '.github/workflows/retained-release.yml';
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const gh = (...args) => execFileSync('gh', args, { maxBuffer: 128 * 1024 * 1024 });
const api = (path) => JSON.parse(gh('api', `repos/${repo}/${path}`).toString('utf8'));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const id = (v) => typeof v === 'number' ? Number.isSafeInteger(v) && v > 0 : typeof v === 'string' && /^[1-9][0-9]{0,15}$/.test(v);
const sha = (v) => /^[a-f0-9]{40}$/.test(v ?? '');
const fail = (reason) => { throw new Error(reason); };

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
  canonical = (source) => git('rev-list', '--first-parent', 'refs/remotes/origin/main').split('\n').includes(source), sourceTree = (source) => git('rev-parse', `${source}^{tree}`) } = {}) {
  if (!/^vcs-[a-f0-9]{40}$/.test(tag ?? '')) fail('retained-release-invalid-tag');
  const release = readApi(`releases/tags/${tag}`);
  const { descriptorAsset, descriptor, retention, tagRef, archive, content } = verifyReleaseContents(tag, release, { readApi, download, invalidations, draft: false });
  const run = readApi(`actions/runs/${retention.runId}/attempts/${retention.attempt}`);
  if (String(run.id) !== String(retention.runId) || String(run.run_attempt) !== String(retention.attempt) || run.path !== retentionWorkflow || run.event !== 'workflow_dispatch' || run.head_branch !== 'main' || run.head_sha !== retention.source || run.status !== 'completed' || run.conclusion !== 'success' || run.repository?.full_name !== repo || run.head_repository?.full_name !== repo || !id(run.workflow_id) || !canonical(run.head_sha)) fail('retained-release-run-untrusted');
  const workflow = readApi(`actions/workflows/${run.workflow_id}`);
  if (String(workflow.id) !== String(run.workflow_id) || workflow.path !== retentionWorkflow) fail('retained-release-workflow-untrusted');
  const inventory = readApi(`actions/runs/${retention.runId}/attempts/${retention.attempt}/jobs?per_page=100`);
  if (!Array.isArray(inventory.jobs) || inventory.total_count !== inventory.jobs.length || inventory.jobs.some((job) => !id(job.id) || String(job.run_id) !== String(retention.runId) || String(job.run_attempt) !== String(retention.attempt) || job.head_sha !== run.head_sha) || new Set(inventory.jobs.map((job) => String(job.id))).size !== inventory.jobs.length) fail('retained-release-job-inventory-invalid');
  const jobs = inventory.jobs.filter((job) => job.name === 'retain');
  if (jobs.length !== 1 || jobs[0].status !== 'completed' || jobs[0].conclusion !== 'success' || !Array.isArray(jobs[0].steps)) fail('retained-release-job-untrusted');
  for (const name of ['Recheck verified archive', 'Publish verified release']) {
    const steps = jobs[0].steps.filter((step) => step.name === name);
    if (steps.length !== 1 || steps[0].status !== 'completed' || steps[0].conclusion !== 'success') fail('retained-release-step-untrusted');
  }
  if (sourceTree(descriptor.source) !== descriptor.tree) fail('retained-release-source-tree-mismatch');
  return { status: 'RETAINED_RELEASE_VERIFIED', tag, releaseId: String(release.id), descriptorAssetId: String(descriptorAsset.asset.id), descriptorSha256: hash(descriptorAsset.bytes), archiveAssetId: String(archive.asset.id), tagObjectId: tagRef.object.sha, archiveSha256: hash(archive.bytes), descriptor, content, archive: archive.bytes, deploymentAuthorization: 'NOT_GRANTED', deployment: 'NOT_DEPLOYED' };
}

// A rollback is the same preparation/deployment path, with a successful prior
// deployment run supplied as evidence. Merely preparing a release is not a
// successful deployment. GitHub run/job metadata remains the outcome record.
export function verifyPriorDeployment(runId, tag, contentDigest, { attempt, readApi = api,
  canonical = (source) => git('rev-list', '--first-parent', 'refs/remotes/origin/main').split('\n').includes(source) } = {}) {
  if (!id(runId) || !/^vcs-[a-f0-9]{40}$/.test(tag ?? '') || !/^[a-f0-9]{64}$/.test(contentDigest ?? '')) fail('prior-deployment-identity-invalid');
  if (!id(attempt)) fail('prior-deployment-attempt-required');
  const run = readApi(`actions/runs/${runId}/attempts/${attempt}`);
  if (String(run.id) !== String(runId) || String(run.run_attempt) !== String(attempt) || run.path !== retentionWorkflow || run.event !== 'workflow_dispatch' || run.head_branch !== 'main' || !sha(run.head_sha) || run.status !== 'completed' || run.conclusion !== 'success' || run.repository?.full_name !== repo || run.head_repository?.full_name !== repo || !id(run.workflow_id) || !canonical(run.head_sha)) fail('prior-deployment-run-untrusted');
  const workflow = readApi(`actions/workflows/${run.workflow_id}`);
  if (String(workflow.id) !== String(run.workflow_id) || workflow.path !== retentionWorkflow) fail('prior-deployment-workflow-untrusted');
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

// Fail closed if the latest earlier Pages deployment has no confirmed success.
// The environment creates a deployment for the current job before steps run;
// identify it by GitHub's status log URL and do not confuse it with a previous
// unresolved publication. An operator must reconcile failures before retrying.
export function verifyPreviousPagesOutcome(currentRun, { currentJob, readApi = api } = {}) {
  if (!id(currentRun) || !id(currentJob)) fail('deployment-reconciliation-run-invalid');
  const deployments = readApi('deployments?environment=github-pages&per_page=100');
  if (!Array.isArray(deployments) || deployments.some((entry) => !id(entry?.id) || entry.environment !== 'github-pages') || new Set(deployments.map((entry) => String(entry.id))).size !== deployments.length) fail('deployment-reconciliation-inventory-invalid');
  for (const entry of deployments) {
    const statuses = readApi(`deployments/${entry.id}/statuses?per_page=100`);
    if (!Array.isArray(statuses) || !statuses.length || statuses.some((status) => !Number.isFinite(Date.parse(status?.created_at)) || typeof status.state !== 'string' || typeof status.log_url !== 'string')) fail('deployment-reconciliation-status-unavailable');
    const newest = [...statuses].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
    if (newest.log_url === `https://github.com/${repo}/actions/runs/${currentRun}/job/${currentJob}`) continue;
    // A failed environment job can be ignored only when GitHub identifies its
    // exact trusted workflow attempt and proves the deployment step was skipped.
    const match = newest.log_url.match(new RegExp(`^https://github\\.com/${repo}/actions/runs/([1-9][0-9]*)/job/([1-9][0-9]*)$`));
    if (match && ['failure', 'error'].includes(newest.state)) {
      const [, runId, jobId] = match;
      const job = readApi(`actions/jobs/${jobId}`);
      if (String(job.id) !== jobId || String(job.run_id) !== runId || !id(job.run_attempt)) fail('deployment-reconciliation-job-unverified');
      const run = readApi(`actions/runs/${runId}/attempts/${job.run_attempt}`);
      const steps = Array.isArray(job.steps) ? job.steps.filter((step) => step.name === 'Deploy approved Pages package') : [];
      if (String(run.id) !== runId || String(run.run_attempt) !== String(job.run_attempt) || run.path !== retentionWorkflow || run.event !== 'workflow_dispatch' || run.head_branch !== 'main' || run.repository?.full_name !== repo || run.head_repository?.full_name !== repo) fail('deployment-reconciliation-job-unverified');
      if (job.status === 'completed' && ['failure', 'cancelled'].includes(job.conclusion) && steps.length === 1 && steps[0].status === 'completed' && steps[0].conclusion === 'skipped') continue;
    }
    if (newest.state !== 'success') fail('previous-pages-deployment-unresolved');
    return { status: 'PREVIOUS_DEPLOYMENT_CONFIRMED', deploymentId: String(entry.id) };
  }
  fail('previous-pages-deployment-unavailable');
}
