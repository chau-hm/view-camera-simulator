import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareQualifiedArchive, inspectRetainedArchive } from './retained-qualified-archive.mjs';
import { verifyPreviousPagesOutcome, verifyPriorDeployment, verifyRetainedRelease } from './retained-release.mjs';
import { verifyPinned, verify } from './pages-artifact.mjs';
import { checkArchive } from './release-artifact-preflight.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = 'chau-hm/view-camera-simulator';
const workflow = `${repo}/.github/workflows/retained-release.yml@refs/heads/main`;
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fail = (reason) => { throw new Error(reason); };
const gh = (...args) => execFileSync('gh', args, { maxBuffer: 128 * 1024 * 1024 });
const api = (path) => JSON.parse(gh('api', `repos/${repo}/${path}`).toString('utf8'));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const policy = () => JSON.parse(readFileSync(join(root, 'scripts/qualified-artifact-invalidations.json'), 'utf8'));
const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const id = (value) => /^[1-9][0-9]{0,15}$/.test(value ?? '');
const sha = (value) => /^[a-f0-9]{40}$/.test(value ?? '');
const digest = (value) => /^[a-f0-9]{64}$/.test(value ?? '');
function output(key, value) {
  if (!process.env.GITHUB_OUTPUT || /[\r\n]/.test(String(value))) fail('invalid-workflow-output');
  appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
}
function invocation() {
  if (resolve(process.cwd()) !== root || process.env.GITHUB_REPOSITORY !== repo || process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || process.env.GITHUB_REF !== 'refs/heads/main' || process.env.GITHUB_WORKFLOW_REF !== workflow || process.env.GITHUB_WORKFLOW_SHA !== process.env.GITHUB_SHA || !sha(process.env.GITHUB_SHA) || !id(process.env.GITHUB_RUN_ID) || !id(process.env.GITHUB_RUN_ATTEMPT)) fail('retained-workflow-invocation-invalid');
  if (git('remote', 'get-url', 'origin') !== `https://github.com/${repo}.git` || git('rev-parse', 'HEAD') !== process.env.GITHUB_SHA || git('rev-parse', 'refs/remotes/origin/main') !== process.env.GITHUB_SHA || git('status', '--porcelain')) fail('retained-workflow-checkout-invalid');
  const remote = git('ls-remote', '--heads', 'origin', 'refs/heads/main').split(/\s+/);
  if (remote[0] !== process.env.GITHUB_SHA || remote[1] !== 'refs/heads/main') fail('retained-workflow-main-moved');
}
function stagePath(value) {
  const temp = realpathSync(process.env.RUNNER_TEMP ?? fail('runner-temp-required'));
  const stage = realpathSync(value ?? fail('stage-required'));
  if (dirname(stage) !== temp || !stage.startsWith(join(temp, 'vcs-retained-release-'))) fail('invalid-stage');
  return stage;
}
function checkedStage(stage, descriptorHash, archiveHash) {
  if (!digest(descriptorHash) || !digest(archiveHash)) fail('invalid-pinned-stage');
  const descriptorBytes = readFileSync(join(stage, 'release.json'));
  const bytes = readFileSync(join(stage, 'qualified-pages.zip'));
  if (hash(descriptorBytes) !== descriptorHash || hash(bytes) !== archiveHash) fail('retained-stage-changed');
  const descriptor = JSON.parse(descriptorBytes);
  const result = inspectRetainedArchive(bytes, descriptor, policy(), process.env.RUNNER_TEMP);
  return { bytes, descriptorBytes, descriptor, result };
}
function prepare() {
  const source = process.env.SOURCE_SHA ?? '';
  if (source && !sha(source)) fail('invalid-selected-source');
  const args = source ? ['--source', source] : ['--latest'];
  const selectionResult = JSON.parse(execFileSync(process.execPath, [join(root, 'scripts/qualified-artifact-verify.mjs'), ...args], { cwd: root, encoding: 'utf8', maxBuffer: 1024 * 1024 }));
  const selected = selectionResult.result;
  if (selected?.status !== 'QUALIFIED_ARTIFACT_VERIFIED' || (source && selected.source !== source)) fail('qualified-selection-failed');
  const selection = { runId: selected.issuerRun, attempt: String(selected.issuerAttempt), artifactId: selected.artifactId };
  const prepared = prepareQualifiedArchive(selection, { invalidations: policy(), download: (artifact) => gh('api', `repos/${repo}/actions/artifacts/${artifact}/zip`) });
  if (prepared.descriptor.recordSha256 !== selected.recordSha256 || prepared.descriptor.contentDigest !== selected.contentDigest || prepared.descriptor.source !== selected.source) fail('qualified-selection-changed');
  const stage = mkdtempSync(join(realpathSync(process.env.RUNNER_TEMP), 'vcs-retained-release-'));
  try {
    const descriptor = { ...prepared.descriptor, retention: { workflow: '.github/workflows/retained-release.yml', source: process.env.GITHUB_SHA, runId: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT } };
    const descriptorBytes = json(descriptor);
    writeFileSync(join(stage, 'release.json'), descriptorBytes, { flag: 'wx', mode: 0o600 });
    writeFileSync(join(stage, 'qualified-pages.zip'), prepared.archive, { flag: 'wx', mode: 0o600 });
    return { stage, descriptor, descriptorHash: hash(descriptorBytes), archiveHash: hash(prepared.archive), tag: `vcs-${descriptor.source}` };
  } catch (error) { rmSync(stage, { recursive: true, force: true }); throw error; }
}
export function assertMatchingRetainedRelease(retained, archiveHash, recordSha256) {
  if (retained?.status !== 'RETAINED_RELEASE_VERIFIED' || retained.archiveSha256 !== archiveHash || retained.descriptor?.recordSha256 !== recordSha256) fail('retained-release-conflict');
}
function publish(stage, descriptorHash, archiveHash) {
  const { descriptor } = checkedStage(stage, descriptorHash, archiveHash);
  if (descriptor.retention?.source !== process.env.GITHUB_SHA || descriptor.retention?.runId !== process.env.GITHUB_RUN_ID || descriptor.retention?.attempt !== process.env.GITHUB_RUN_ATTEMPT || descriptor.retention?.workflow !== '.github/workflows/retained-release.yml') fail('retention-provenance-mismatch');
  const tag = `vcs-${descriptor.source}`;
  // Never overwrite a tag or existing release. A previous successful identical
  // retention is identified explicitly; a conflicting one fails closed.
  const existing = spawnSync('gh', ['release', 'view', tag, '--repo', repo, '--json', 'id'], { encoding: 'utf8' });
  if (existing.status === 0) {
    const retained = verifyRetainedRelease(tag, { invalidations: policy() });
    assertMatchingRetainedRelease(retained, archiveHash, descriptor.recordSha256);
    console.log(`Existing identical release: ${tag}`); return;
  }
  if (!/404|not found/i.test(existing.stderr ?? '')) fail('retained-release-lookup-unavailable');
  const ref = spawnSync('gh', ['api', `repos/${repo}/git/ref/tags/${tag}`], { encoding: 'utf8' });
  if (ref.status === 0) fail('retained-release-tag-already-exists');
  if (!/404|not found/i.test(ref.stderr ?? '')) fail('retained-release-tag-lookup-unavailable');
  // The annotated tag independently binds the exact descriptor and archive to
  // the selected application commit; never replace an existing ref.
  const binding = JSON.stringify({ schemaVersion: 1, descriptorSha256: descriptorHash, archiveSha256: archiveHash, recordSha256: descriptor.recordSha256, retentionRun: process.env.GITHUB_RUN_ID, retentionAttempt: process.env.GITHUB_RUN_ATTEMPT });
  const tagObject = JSON.parse(gh('api', '--method', 'POST', `repos/${repo}/git/tags`, '-f', `tag=${tag}`, '-f', `message=${binding}`, '-f', `object=${descriptor.source}`, '-f', 'type=commit', '-f', 'tagger[name]=github-actions[bot]', '-f', 'tagger[email]=41898282+github-actions[bot]@users.noreply.github.com').toString('utf8'));
  if (!sha(tagObject.sha) || tagObject.object?.sha !== descriptor.source || tagObject.object?.type !== 'commit') fail('retained-tag-creation-invalid');
  gh('api', '--method', 'POST', `repos/${repo}/git/refs`, '-f', `ref=refs/tags/${tag}`, '-f', `sha=${tagObject.sha}`);
  gh('release', 'create', tag, join(stage, 'qualified-pages.zip'), join(stage, 'release.json'), '--repo', repo, '--verify-tag', '--title', `Qualified release ${descriptor.source.slice(0, 12)}`, '--notes', `Qualified source ${descriptor.source}; payload ${descriptor.contentDigest}.`, '--draft');
  // A draft or failed run is never accepted as a completed retention.
  gh('release', 'edit', tag, '--repo', repo, '--draft=false');
  console.log(`Retained ${tag}; qualification is not deployment authorization.`);
}
function checkIntent(tag, descriptor) {
  const intent = process.env.RELEASE_INTENT;
  if (!['deploy', 'redeploy'].includes(intent)) fail('release-intent-invalid');
  if (intent === 'redeploy') {
    if (!process.env.PRIOR_DEPLOYMENT_RUN) fail('prior-deployment-required');
    verifyPriorDeployment(process.env.PRIOR_DEPLOYMENT_RUN, tag, descriptor.contentDigest);
  } else if (process.env.PRIOR_DEPLOYMENT_RUN) fail('unexpected-prior-deployment');
}
function stageRelease(tag) {
  const result = verifyRetainedRelease(tag, { invalidations: policy() });
  checkIntent(tag, result.descriptor);
  const stage = mkdtempSync(join(realpathSync(process.env.RUNNER_TEMP), 'vcs-retained-release-'));
  try {
    const descriptorBytes = json(result.descriptor);
    writeFileSync(join(stage, 'release.json'), descriptorBytes, { flag: 'wx', mode: 0o600 });
    writeFileSync(join(stage, 'qualified-pages.zip'), result.archive, { flag: 'wx', mode: 0o600 });
    execFileSync('python3', [join(root, 'scripts/extract-pages-artifact.py'), join(stage, 'qualified-pages.zip'), join(stage, 'contents')]);
    const descriptorHash = hash(descriptorBytes), archiveHash = hash(result.archive);
    checkedStage(stage, descriptorHash, archiveHash);
    return { stage, tag, descriptor: result.descriptor, descriptorHash, archiveHash, releaseId: result.releaseId, assetId: result.archiveAssetId, tagObjectId: result.tagObjectId };
  } catch (error) { rmSync(stage, { recursive: true, force: true }); throw error; }
}
export function verifyPackage(stage, descriptorHash, archiveHash, artifactId, { readApi = api, download = (artifact) => gh('api', `repos/${repo}/actions/artifacts/${artifact}/zip`) } = {}) {
  if (!id(artifactId)) fail('invalid-pages-artifact-id');
  const { descriptor } = checkedStage(stage, descriptorHash, archiveHash);
  const record = JSON.parse(readFileSync(join(stage, 'contents/qualified.json')));
  verifyPinned(join(stage, 'contents/candidate'), record.identity, { sourceCommit: descriptor.source, sourceTree: descriptor.tree }, true);
  const artifact = readApi(`actions/artifacts/${artifactId}`);
  const name = `pages-retained-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`;
  if (String(artifact.id) !== artifactId || artifact.name !== name || artifact.expired !== false || String(artifact.workflow_run?.id) !== process.env.GITHUB_RUN_ID || artifact.workflow_run?.head_sha !== process.env.GITHUB_SHA || artifact.workflow_run?.head_branch !== 'main' || !Number.isFinite(Date.parse(artifact.expires_at)) || Date.parse(artifact.expires_at) <= Date.now() || artifact.workflow_run?.repository_id !== 1283640696 || artifact.workflow_run?.head_repository_id !== 1283640696) fail('pages-package-association-mismatch');
  const bytes = download(artifactId); checkArchive(artifact, bytes);
  const zip = join(stage, 'pages.zip'); writeFileSync(zip, bytes, { flag: 'wx', mode: 0o600 });
  execFileSync('python3', [join(root, 'scripts/extract-pages-artifact.py'), zip, join(stage, 'pages-outer')]);
  if (JSON.stringify(readdirSync(join(stage, 'pages-outer')).sort()) !== JSON.stringify(['artifact.tar'])) fail('unexpected-pages-archive');
  execFileSync('python3', [join(root, 'scripts/release-pages-inspect.py'), join(stage, 'pages-outer/artifact.tar'), join(stage, 'contents/candidate/manifest.json'), join(stage, 'pages-unpacked')]);
  const manifest = JSON.parse(readFileSync(join(stage, 'contents/candidate/manifest.json')));
  const payload = verify(join(stage, 'pages-unpacked'), manifest, { sourceCommit: descriptor.source, sourceTree: descriptor.tree });
  if (payload.contentDigest !== descriptor.contentDigest) fail('pages-package-payload-mismatch');
  checkedStage(stage, descriptorHash, archiveHash);
  verifyPinned(join(stage, 'contents/candidate'), record.identity, { sourceCommit: descriptor.source, sourceTree: descriptor.tree }, true);
  if (process.env.EXPECTED_PACKAGE_DIGEST && process.env.EXPECTED_PACKAGE_DIGEST !== artifact.digest) fail('pages-package-identity-changed');
  return { artifactId, name, transportDigest: artifact.digest, payload, descriptor };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    invocation(); const mode = process.argv[2];
    if (mode === 'prepare' || mode === 'stage') {
      const r = mode === 'prepare' ? prepare() : stageRelease(process.env.RELEASE_TAG);
      for (const [key, value] of Object.entries({ stage: r.stage, tag: r.tag, descriptor_hash: r.descriptorHash, archive_hash: r.archiveHash, source: r.descriptor.source, content_digest: r.descriptor.contentDigest })) output(key, value);
      if (mode === 'stage') { output('release_id', r.releaseId); output('asset_id', r.assetId); output('tag_object_id', r.tagObjectId); }
      console.log(JSON.stringify({ status: mode === 'prepare' ? 'QUALIFIED_RETENTION_PREPARED' : 'RETAINED_RELEASE_VERIFIED', tag: r.tag, source: r.descriptor.source, contentDigest: r.descriptor.contentDigest, deploymentAuthorization: 'NOT_GRANTED', deployment: 'NOT_DEPLOYED' }));
    } else if (mode === 'restore') {
      const stage = stagePath(process.env.RETENTION_STAGE);
      const { descriptor } = checkedStage(stage, process.env.DESCRIPTOR_HASH, process.env.ARCHIVE_HASH);
      const retained = verifyRetainedRelease(process.env.RELEASE_TAG, { invalidations: policy() });
      if (retained.archiveSha256 !== process.env.ARCHIVE_HASH || retained.descriptorSha256 !== process.env.DESCRIPTOR_HASH || retained.releaseId !== process.env.RELEASE_ID || retained.archiveAssetId !== process.env.RELEASE_ASSET_ID || retained.tagObjectId !== process.env.TAG_OBJECT_ID || retained.descriptor.recordSha256 !== descriptor.recordSha256 || retained.descriptor.source !== descriptor.source) fail('retained-selection-changed');
      checkIntent(process.env.RELEASE_TAG, descriptor);
      execFileSync('python3', [join(root, 'scripts/extract-pages-artifact.py'), join(stage, 'qualified-pages.zip'), join(stage, 'contents')]);
    } else if (mode === 'publish') publish(stagePath(process.env.RETENTION_STAGE), process.env.DESCRIPTOR_HASH, process.env.ARCHIVE_HASH);
    else if (mode === 'reconcile') console.log(JSON.stringify(verifyPreviousPagesOutcome(process.env.GITHUB_RUN_ID)));
    else if (mode === 'recheck') checkedStage(stagePath(process.env.RETENTION_STAGE), process.env.DESCRIPTOR_HASH, process.env.ARCHIVE_HASH);
    else if (mode === 'verify-package') { const result = verifyPackage(stagePath(process.env.RETENTION_STAGE), process.env.DESCRIPTOR_HASH, process.env.ARCHIVE_HASH, process.env.PAGES_ARTIFACT_ID); output('package_digest', result.transportDigest); console.log(JSON.stringify(result)); }
    else fail('unknown-retained-workflow-mode');
  } catch (error) { console.error(`RETAINED_RELEASE_FAILED: ${error.message}`); process.exitCode = 1; }
}
