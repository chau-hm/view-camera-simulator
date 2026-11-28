import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { qualifyCandidate, verifyReleaseBContract } from './release-artifact-qualify.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = 'chau-hm/view-camera-simulator';
const max = 512 * 1024 * 1024;
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const gh = (...args) => execFileSync('gh', args, { maxBuffer: max, stdio: ['ignore', 'pipe', 'pipe'] });
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: max }).trim();
const api = (path) => JSON.parse(gh('api', `repos/${repo}/${path}`).toString('utf8'));
const fail = (message) => { throw new Error(message); };
const jsonBytes = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const strictId = (value) => /^[1-9][0-9]{0,15}$/.test(value ?? '');

function stagePath(value) {
  const temp = realpathSync(process.env.RUNNER_TEMP ?? fail('runner-temp-required'));
  const path = realpathSync(value ?? fail('preparation-stage-required'));
  if (dirname(path) !== temp || !path.startsWith(`${temp}${sep}vcs-release-d1-`) || !lstatSync(path).isDirectory()) fail('invalid-preparation-stage');
  return path;
}
function writeOutput(name, value) {
  if (!process.env.GITHUB_OUTPUT || /[\r\n]/.test(String(value))) fail('invalid-workflow-output');
  appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}
function checkInvocation() {
  if (resolve(process.cwd()) !== root || process.env.GITHUB_REPOSITORY !== repo || process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || process.env.GITHUB_REF !== 'refs/heads/main' || !/^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA ?? '') || !strictId(process.env.GITHUB_RUN_ID) || !strictId(process.env.GITHUB_RUN_ATTEMPT)) fail('untrusted-preparation-invocation');
  if (process.env.GITHUB_WORKFLOW_REF !== `${repo}/.github/workflows/release-preparation.yml@refs/heads/main` || process.env.GITHUB_WORKFLOW_SHA !== process.env.GITHUB_SHA) fail('untrusted-preparation-workflow');
  if (git('rev-parse', 'HEAD') !== process.env.GITHUB_SHA || git('rev-parse', 'refs/remotes/origin/main') !== process.env.GITHUB_SHA) fail('preparation-main-not-current');
}
function checkTransport(metadata, bytes) {
  if (!Number.isSafeInteger(metadata.size_in_bytes) || metadata.size_in_bytes < 1 || metadata.size_in_bytes > max || !/^sha256:[a-f0-9]{64}$/.test(metadata.digest ?? '') || bytes.length !== metadata.size_in_bytes || `sha256:${hash(bytes)}` !== metadata.digest) fail('artifact-transport-mismatch');
}
function verifyStage(stage, expectedPinHash, expectedReportHash, { verifyPinned }) {
  const pinBytes = readFileSync(join(stage, 'pin.json'));
  const reportBytes = readFileSync(join(stage, 'qualification.json'));
  if (!/^[a-f0-9]{64}$/.test(expectedPinHash ?? '') || hash(pinBytes) !== expectedPinHash || !/^[a-f0-9]{64}$/.test(expectedReportHash ?? '') || hash(reportBytes) !== expectedReportHash) fail('preparation-evidence-changed');
  const pin = JSON.parse(pinBytes);
  const qualification = JSON.parse(reportBytes);
  const candidate = qualification.candidate;
  if (qualification.status !== 'RELEASE_HISTORICALLY_QUALIFIED' || qualification.deploymentAuthorization !== 'NOT_GRANTED' || qualification.deployment !== 'NOT_DEPLOYED' || candidate?.status !== 'RELEASE_PREFLIGHT_VERIFIED' || JSON.stringify(candidate.identity) !== JSON.stringify(pin)) fail('preparation-qualification-identity-mismatch');
  verifyPinned(join(stage, 'candidate'), pin, { sourceCommit: candidate.source, sourceTree: candidate.tree }, true);
  return { pin, qualification, candidate };
}

// The second download is bound to the original producer pin and transport
// verified by fresh preflight. The staging directory is owned by this process.
export async function prepare(ids, { preflight, qualify = qualifyCandidate, download = gh, tempRoot = process.env.RUNNER_TEMP } = {}) {
  if (!Array.isArray(ids) || ids.length !== 6 || !/^[a-f0-9]{40}$/.test(ids[0] ?? '') || !ids.slice(1).every(strictId) || typeof preflight !== 'function') fail('invalid-preparation-identifiers');
  const { verifyPinned } = await import('./pages-artifact.mjs');
  const started = Date.now();
  const candidate = await preflight(ids);
  const preflightMs = Date.now() - started;
  if (candidate?.status !== 'RELEASE_PREFLIGHT_VERIFIED' || candidate.source !== ids[0] || candidate.artifact?.id !== ids[5]) fail('preparation-preflight-failed');
  const stage = mkdtempSync(join(realpathSync(tempRoot), 'vcs-release-d1-'));
  try {
    const downloadStarted = Date.now();
    const bytes = download('api', `repos/${repo}/actions/artifacts/${ids[5]}/zip`);
    checkTransport({ size_in_bytes: candidate.artifact.transportSize, digest: candidate.artifact.transportDigest }, bytes);
    const archive = join(stage, 'candidate.zip');
    writeFileSync(archive, bytes, { flag: 'wx', mode: 0o600 });
    execFileSync('python3', [join(root, 'scripts/extract-pages-artifact.py'), archive, join(stage, 'candidate')], { stdio: ['ignore', 'ignore', 'pipe'] });
    verifyPinned(join(stage, 'candidate'), candidate.identity, { sourceCommit: candidate.source, sourceTree: candidate.tree }, true);
    const handoffMs = Date.now() - downloadStarted;
    const qualification = await qualify(ids, { preflight: async () => candidate });
    if (qualification.status !== 'RELEASE_HISTORICALLY_QUALIFIED' || qualification.candidate?.artifact?.id !== ids[5] || JSON.stringify(qualification.candidate.identity) !== JSON.stringify(candidate.identity)) fail('preparation-qualification-failed');
    verifyPinned(join(stage, 'candidate'), candidate.identity, { sourceCommit: candidate.source, sourceTree: candidate.tree }, true);
    const pinBytes = jsonBytes(candidate.identity), reportBytes = jsonBytes(qualification);
    writeFileSync(join(stage, 'pin.json'), pinBytes, { flag: 'wx', mode: 0o600 });
    writeFileSync(join(stage, 'qualification.json'), reportBytes, { flag: 'wx', mode: 0o600 });
    writeFileSync(join(stage, 'timings.json'), jsonBytes({ preflightMs, handoffMs, preparationMs: Date.now() - started }), { flag: 'wx', mode: 0o600 });
    return { stage, pinHash: hash(pinBytes), reportHash: hash(reportBytes) };
  } catch (error) { rmSync(stage, { recursive: true, force: true }); throw error; }
}

export async function finalize(stage, pinHash, reportHash, packageId, { readApi = api, download = gh } = {}) {
  if (!strictId(packageId)) fail('invalid-pages-package-id');
  const helpers = await import('./pages-artifact.mjs');
  const start = Date.now();
  const { pin, qualification, candidate } = verifyStage(stage, pinHash, reportHash, helpers);
  const artifact = readApi(`actions/artifacts/${packageId}`);
  const expectedName = `pages-d1-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`;
  if (String(artifact.id) !== packageId || artifact.name !== expectedName || artifact.expired !== false || String(artifact.workflow_run?.id) !== process.env.GITHUB_RUN_ID || artifact.workflow_run?.head_sha !== process.env.GITHUB_SHA || artifact.workflow_run?.head_branch !== 'main' || artifact.workflow_run?.repository_id !== 1283640696 || artifact.workflow_run?.head_repository_id !== 1283640696 || !Number.isFinite(Date.parse(artifact.created_at)) || !Number.isFinite(Date.parse(artifact.expires_at)) || Date.parse(artifact.expires_at) <= Date.now()) fail('pages-package-association-mismatch');
  const bytes = download('api', `repos/${repo}/actions/artifacts/${packageId}/zip`);
  checkTransport(artifact, bytes);
  const zip = join(stage, 'pages.zip'), outer = join(stage, 'pages-outer'), unpacked = join(stage, 'pages-unpacked');
  writeFileSync(zip, bytes, { flag: 'wx', mode: 0o600 });
  execFileSync('python3', [join(root, 'scripts/extract-pages-artifact.py'), zip, outer], { stdio: ['ignore', 'ignore', 'pipe'] });
  if (JSON.stringify(readdirSync(outer)) !== JSON.stringify(['artifact.tar'])) fail('unexpected-pages-archive');
  execFileSync('python3', [join(root, 'scripts/release-pages-inspect.py'), join(outer, 'artifact.tar'), join(stage, 'candidate/manifest.json'), unpacked], { stdio: ['ignore', 'ignore', 'pipe'] });
  const manifest = JSON.parse(readFileSync(join(stage, 'candidate/manifest.json'), 'utf8'));
  const packaged = helpers.verify(unpacked, manifest, { sourceCommit: candidate.source, sourceTree: candidate.tree });
  verifyStage(stage, pinHash, reportHash, helpers);
  if (packaged.contentDigest !== pin.contentDigest || packaged.fileCount !== pin.fileCount || packaged.size !== pin.size) fail('pages-payload-mismatch');
  const timings = JSON.parse(readFileSync(join(stage, 'timings.json'), 'utf8'));
  const manifestBytes = readFileSync(join(stage, 'candidate/manifest.json'));
  const validationBytes = readFileSync(join(stage, 'candidate/validation.json'));
  const record = { schemaVersion: 1, status: 'RELEASE_PREPARATION_VERIFIED', repository: repo, candidate, validationSha256: hash(validationBytes), historicalDecision: qualification.historicalDecision, qualificationReportSha256: reportHash, originalIdentity: pin, pagesPackage: { id: packageId, name: artifact.name, transportDigest: artifact.digest, transportSize: artifact.size_in_bytes, payload: packaged }, preparation: { workflow: '.github/workflows/release-preparation.yml', source: process.env.GITHUB_SHA, runId: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT }, timings: { ...timings, packageVerificationMs: Date.now() - start }, ordinaryCiReruns: 0, applicationBuilds: 0, pagesArtifactBuilds: 0, packagingOperations: 1, deploymentAuthorization: 'NOT_GRANTED', deployment: 'NOT_DEPLOYED', cleanup: 'PAYLOAD_AND_ARCHIVES_REMOVED_REPORT_CLEANUP_AFTER_UPLOAD' };
  const reports = join(stage, 'reports');
  mkdirSync(reports, { mode: 0o700 });
  writeFileSync(join(reports, 'qualification.json'), readFileSync(join(stage, 'qualification.json')), { flag: 'wx', mode: 0o600 });
  writeFileSync(join(reports, 'manifest.json'), manifestBytes, { flag: 'wx', mode: 0o600 });
  writeFileSync(join(reports, 'validation.json'), validationBytes, { flag: 'wx', mode: 0o600 });
  writeFileSync(join(reports, 'preparation.json'), jsonBytes(record), { flag: 'wx', mode: 0o600 });
  for (const name of ['candidate', 'candidate.zip', 'pages.zip', 'pages-outer', 'pages-unpacked']) rmSync(join(stage, name), { recursive: true, force: true });
  const validators = qualification.qualification.validators, pins = qualification.qualification.sourceFetches;
  const summary = [`## RELEASE PREPARATION`, '', `Source: ${candidate.source}`, `Original artifact: ${candidate.artifact.id}`, `Producer policy: ${candidate.policy}`, '', `Trusted preflight: PASS`, `Historical validators: PASS (${validators.length}/${validators.length})`, `Source pins: PASS (${pins.length}/${pins.length})`, `Unresolved paths: ${qualification.qualification.coverage.unresolvedPaths.length}`, `Pages package: VERIFIED (${packageId})`, `Payload digest: ${pin.contentDigest}`, '', 'Ordinary CI reruns: 0', 'Application rebuilds: 0', 'Pages artifact rebuilds: 0', 'Packaging operations: 1', 'Deployment authority: NOT_GRANTED', 'Deployment: NOT_DEPLOYED', '', '**RESULT: PREPARATION VERIFIED**'].join('\n');
  writeFileSync(join(reports, 'summary.md'), `${summary}\n`, { flag: 'wx', mode: 0o600 });
  return { record, summary };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    checkInvocation();
    await verifyReleaseBContract();
    const mode = process.argv[2];
    if (mode === 'prepare') {
      const { runPreflight } = await import('./release-artifact-preflight.mjs');
      const ids = ['SOURCE_SHA', 'CI_RUN', 'CI_ATTEMPT', 'PRODUCER_RUN', 'PRODUCER_ATTEMPT', 'ARTIFACT_ID'].map((key) => process.env[key]);
      const result = await prepare(ids, { preflight: runPreflight });
      try { writeOutput('stage', result.stage); writeOutput('pin_hash', result.pinHash); writeOutput('report_hash', result.reportHash); } catch (error) { rmSync(result.stage, { recursive: true, force: true }); throw error; }
      console.log('Trusted qualification complete; deployment not authorized.');
    } else if (mode === 'verify-stage') {
      verifyStage(stagePath(process.env.PREPARATION_STAGE), process.env.PIN_HASH, process.env.REPORT_HASH, await import('./pages-artifact.mjs'));
    } else if (mode === 'finalize') {
      const result = await finalize(stagePath(process.env.PREPARATION_STAGE), process.env.PIN_HASH, process.env.REPORT_HASH, process.env.PAGES_ARTIFACT_ID);
      console.log(`Pages package verified: ${result.record.pagesPackage.id}; evidence upload pending.`);
    } else if (mode === 'summarize') {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, readFileSync(join(stagePath(process.env.PREPARATION_STAGE), 'reports/summary.md')));
    } else fail('unknown-preparation-command');
  } catch (error) { console.error(`RELEASE_PREPARATION_FAILED: ${error.message}`); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## RELEASE PREPARATION FAILED\n\nReason: ${String(error.message).replace(/[\r\n\x00-\x1f]/g, ' ')}\n\nDeployment: NOT_DEPLOYED\n`); process.exitCode = 1; }
}
