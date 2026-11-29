import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyPinned } from './pages-artifact.mjs';
import { checkArchive } from './release-artifact-preflight.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = 'chau-hm/view-camera-simulator';
const workflow = '.github/workflows/qualified-artifact.yml';
const id = (v) => typeof v === 'number' ? Number.isSafeInteger(v) && v > 0 : typeof v === 'string' && /^[1-9][0-9]{0,15}$/.test(v);
const sha = (v) => /^[a-f0-9]{40}$/.test(v ?? '');
const digest = (data) => createHash('sha256').update(data).digest('hex');
// Filled from the reviewed issuer dependency closure. This identifies issuer
// code, not historical source policies, and does not compare old candidates to
// the current historical manifest.
export const REVIEWED_ISSUER_BLOBS = Object.freeze({
  '.github/workflows/qualified-artifact.yml': 'a96e4488a35ea3b6c50a7d1acfe99b2d1165c0b6',
  'scripts/qualified-artifact-issuer.mjs': '7ae1e7968042b034fd686f449d7063e851cfa48b',
  'scripts/mirror-shift-supplement.mjs': 'a38f57a5b5daca0229d3fbb37d2b31b8d269bb39',
  'scripts/mirror-shift-run-evidence.mjs': 'd25b4bd039f05495ccbf09618ab231ab725b6d4b',
  'scripts/release-artifact-qualify.mjs': 'a36bc3eaac61dd7b4cbc4aa0ab4e85544f51d96d',
  'scripts/release-artifact-preflight.mjs': '74c832a71972bbf6b49847df287c930f15e5dd3f',
  'scripts/release-candidate-eligibility.mjs': 'a0d3720414a52591e86567a7dc935f0388f3c0df',
  'scripts/pages-artifact.mjs': '2e5268c81b9ee0cc6ed9fe2b677b82aa1770667d',
  'scripts/extract-pages-artifact.py': '716bdcc4e0f5ee7d74dbe68faf702672b9919914',
  'scripts/historical-production-release.mjs': '30e1c6a4097011561f435d07979776ee8cdcea3f',
  'scripts/historical-source-execution.mjs': '6a7e73e8beb519773271086ce17386ba67b02fd8',
  'scripts/historical-source-pins.mjs': '4c0eb431d2fb229fc83b7866ae4a88481975ea96',
  'scripts/historical-evidence-routing.mjs': 'c94b322e18973652dce1e6546f9ab4388ba3265b',
  'scripts/historical-evidence-manifest.json': '2aec92a04f57065a0275ed6ce72a55d562e16090',
  'scripts/historical-qualification-baseline.mjs': '987a01234db171f9795d27bd894d27200dda1c70',
  'scripts/historical-qualification-baseline.json': '654a35b37e6ee3deebc5d0efb17c3fa9182f6371',
  'package.json': '67632e46d4929703cfea38ebb7635f2f3bed58e0',
  'package-lock.json': 'c2c2b080d313809454c394ca3f4c2271443cc988',
});
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const gh = (...args) => execFileSync('gh', args, { maxBuffer: 128 * 1024 * 1024 });
const readApi = (path) => JSON.parse(gh('api', `repos/${repo}/${path}`).toString('utf8'));

// Qualified-only inventory. Pending candidates are deliberately not included;
// an unresolved retained qualification aborts discovery instead of downgrading.
export function listQualifiedArtifacts({ pages, history, verify }) {
  if (!Array.isArray(pages) || !pages.length || pages.some((page) => !Array.isArray(page?.artifacts) || !Number.isSafeInteger(page.total_count) || page.total_count < 0) || !Array.isArray(history) || !history.length) throw new Error('qualified-list-inventory-incomplete');
  const all = pages.flatMap((page) => page.artifacts);
  if (pages.some((page) => page.total_count !== all.length) || all.some((entry) => !id(entry?.id)) || new Set(all.map((entry) => String(entry.id))).size !== all.length) throw new Error('qualified-list-inventory-incomplete');
  const results = [];
  for (const artifact of all) {
    const match = /^qualified-pages-([1-9][0-9]*)-([1-9][0-9]*)$/.exec(artifact.name ?? '');
    if (!match || artifact.expired === true) continue;
    const result = verify({ runId: match[1], attempt: match[2], artifactId: String(artifact.id) });
    if (result?.status !== 'QUALIFIED_ARTIFACT_VERIFIED' || !history.includes(result.source)) throw new Error('qualified-list-source-unverified');
    results.push(result);
  }
  const descending = (a, b) => BigInt(a) === BigInt(b) ? 0 : BigInt(a) > BigInt(b) ? -1 : 1;
  results.sort((a, b) => history.indexOf(a.source) - history.indexOf(b.source) || descending(a.issuerRun, b.issuerRun) || descending(a.issuerAttempt, b.issuerAttempt) || descending(a.artifactId, b.artifactId));
  return results;
}

export function verifyQualifiedArtifact({ runId, attempt, artifactId }, { api = readApi,
  download = (artifact) => gh('api', `repos/${repo}/actions/artifacts/${artifact}/zip`),
  readBlob = (source, path) => git('rev-parse', `${source}:${path}`),
  invalidations, tempRoot = tmpdir() } = {}) {
  if (![runId, attempt, artifactId].every(id)) throw new Error('qualified-verifier-invalid-identifiers');
  const run = api(`actions/runs/${runId}/attempts/${attempt}`);
  if (String(run.id) !== String(runId) || String(run.run_attempt) !== String(attempt) || run.path !== workflow || run.event !== 'workflow_dispatch' || run.head_branch !== 'main' || !sha(run.head_sha) || run.status !== 'completed' || run.conclusion !== 'success' || run.repository?.full_name !== repo || run.head_repository?.full_name !== repo) throw new Error('qualified-verifier-untrusted-run');
  if (!Object.keys(REVIEWED_ISSUER_BLOBS).length) throw new Error('qualified-verifier-issuer-contract-unconfigured');
  for (const [path, blob] of Object.entries(REVIEWED_ISSUER_BLOBS)) if (readBlob(run.head_sha, path) !== blob) throw new Error(`qualified-verifier-unreviewed-issuer:${path}`);
  const inventory = api(`actions/runs/${runId}/attempts/${attempt}/jobs?per_page=100`);
  if (!Array.isArray(inventory.jobs) || inventory.total_count !== inventory.jobs.length || inventory.jobs.some((j) => !id(j?.id) || String(j.run_id) !== String(runId) || String(j.run_attempt) !== String(attempt) || j.head_sha !== run.head_sha) || new Set(inventory.jobs.map((j) => String(j.id))).size !== inventory.jobs.length) throw new Error('qualified-verifier-job-inventory');
  const jobs = inventory.jobs.filter((j) => j.name === 'qualify');
  if (jobs.length !== 1 || jobs[0].status !== 'completed' || jobs[0].conclusion !== 'success' || !Array.isArray(jobs[0].steps)) throw new Error('qualified-verifier-job');
  const numbers = jobs[0].steps.map((step) => step.number);
  if (numbers.some((number) => !Number.isSafeInteger(number) || number < 1) || new Set(numbers).size !== numbers.length) throw new Error('qualified-verifier-step-inventory');
  for (const name of ['Require canonical manual invocation', 'Validate and normalize origin', 'Qualify exact candidate', 'Retain qualified candidate and evidence', 'Clean qualification staging']) {
    const steps = jobs[0].steps.filter((s) => s.name === name);
    if (steps.length !== 1 || steps[0].status !== 'completed' || steps[0].conclusion !== 'success') throw new Error(`qualified-verifier-step:${name}`);
  }
  const artifact = api(`actions/artifacts/${artifactId}`);
  if (String(artifact.id) !== String(artifactId) || artifact.name !== `qualified-pages-${runId}-${attempt}` || artifact.expired !== false || !Number.isFinite(Date.parse(artifact.expires_at)) || Date.parse(artifact.expires_at) <= Date.now() || String(artifact.workflow_run?.id) !== String(runId) || artifact.workflow_run?.head_sha !== run.head_sha || artifact.workflow_run?.head_branch !== 'main' || artifact.workflow_run?.repository_id !== 1283640696 || artifact.workflow_run?.head_repository_id !== 1283640696 || !/^sha256:[a-f0-9]{64}$/.test(artifact.digest ?? '') || !Number.isSafeInteger(artifact.size_in_bytes) || artifact.size_in_bytes < 1 || artifact.size_in_bytes > 128 * 1024 * 1024) throw new Error('qualified-verifier-artifact-unavailable-or-untrusted');
  const bytes = download(artifactId);
  checkArchive(artifact, bytes);
  const temp = mkdtempSync(join(tempRoot, 'vcs-qualified-verification-'));
  try {
    const zip = join(temp, 'issuer.zip'), contents = join(temp, 'issuer');
    writeFileSync(zip, bytes, { flag: 'wx', mode: 0o600 });
    execFileSync('python3', [join(root, 'scripts/extract-pages-artifact.py'), zip, contents]);
    if (JSON.stringify(readdirSync(contents).sort()) !== JSON.stringify(['browser-evidence.json', 'candidate', 'qualification.json', 'qualified.json'])) throw new Error('qualified-verifier-unexpected-entries');
    const qualificationBytes = readFileSync(join(contents, 'qualification.json'));
    const recordBytes = readFileSync(join(contents, 'qualified.json'));
    const record = JSON.parse(recordBytes), qualification = JSON.parse(qualificationBytes);
    const browserBytes = readFileSync(join(contents, 'browser-evidence.json'));
    const browserDetails = JSON.parse(browserBytes);
    const policyPaths = ['scripts/historical-evidence-manifest.json', 'scripts/historical-evidence-routing.mjs', '.github/workflows/mirror-shift-qualification.yml'];
    if (!id(record.candidate?.id) || !/^sha256:[a-f0-9]{64}$/.test(record.candidate?.transportDigest ?? '') || !Number.isSafeInteger(record.candidate?.transportSize) || record.candidate.transportSize < 1 || !id(record.ci?.runId) || !id(record.ci?.attempt) || !id(record.producer?.runId) || !id(record.producer?.attempt) || !record.sourcePolicy || Object.keys(record.sourcePolicy).length !== policyPaths.length || policyPaths.some((path) => !sha(record.sourcePolicy[path])) || !Number.isFinite(Date.parse(record.qualifiedAt))) throw new Error('qualified-verifier-record-schema');
    if (JSON.stringify(record.ci) !== JSON.stringify(qualification.candidate?.ci) || JSON.stringify(record.producer) !== JSON.stringify(qualification.candidate?.producer)) throw new Error('qualified-verifier-provenance-mismatch');
    if (record.schemaVersion !== 1 || record.status !== 'ARTIFACT_QUALIFIED' || record.repository !== repo || !sha(record.source) || !sha(record.tree) || record.issuer?.workflow !== workflow || record.issuer.source !== run.head_sha || String(record.issuer.runId) !== String(runId) || String(record.issuer.attempt) !== String(attempt) || record.deploymentAuthorization !== 'NOT_GRANTED' || record.deployment !== 'NOT_DEPLOYED' || record.historicalEvidenceSha256 !== digest(qualificationBytes) || !['QUALIFIED', 'QUALIFIED_WITH_LEGACY_ARCHIVAL'].includes(record.historicalDecision) || qualification.status !== 'RELEASE_HISTORICALLY_QUALIFIED' || qualification.historicalDecision !== record.historicalDecision || qualification.candidate?.source !== record.source || qualification.candidate?.tree !== record.tree || JSON.stringify(qualification.candidate?.identity) !== JSON.stringify(record.identity) || JSON.stringify(qualification.candidate?.artifact) !== JSON.stringify(record.candidate) || record.browserEvidence?.source !== record.source || record.browserEvidence?.tree !== record.tree || !['MIRROR_SHIFT_SUPPLEMENT_EXECUTED', 'MIRROR_SHIFT_SOURCE_RUN_VERIFIED', 'MIRROR_SHIFT_COMBINED_VERIFIED'].includes(record.browserEvidence?.status) || record.browserEvidence?.reflection !== 'EXECUTED' || record.browserEvidence?.sharedGather !== 'EXECUTED') throw new Error('qualified-verifier-record-invalid');
    if (['MIRROR_SHIFT_SOURCE_RUN_VERIFIED', 'MIRROR_SHIFT_COMBINED_VERIFIED'].includes(record.browserEvidence.status) && (!id(record.browserEvidence.runId) || !id(record.browserEvidence.attempt) || !id(record.browserEvidence.jobId) || typeof browserDetails.routeLog !== 'string' || !browserDetails.routeLog.trim())) throw new Error('qualified-verifier-browser-provenance-invalid');
    if (record.browserEvidence.detailsSha256 !== digest(browserBytes) || browserDetails.source !== record.source || browserDetails.tree !== record.tree || typeof browserDetails.reflectionLog !== 'string' || !browserDetails.reflectionLog.trim() || typeof browserDetails.gatherLog !== 'string' || !browserDetails.gatherLog.trim()) throw new Error('qualified-verifier-browser-evidence-invalid');
    if (!invalidations || invalidations.schemaVersion !== 1 || !Array.isArray(invalidations.invalidations) || invalidations.invalidations.some((entry) => !/^[a-f0-9]{64}$/.test(entry?.recordSha256 ?? '') || typeof entry.reason !== 'string' || !entry.reason.trim())) throw new Error('qualified-verifier-invalidation-policy-unavailable');
    const recordSha256 = digest(recordBytes);
    if (invalidations.invalidations.some((entry) => entry.recordSha256 === recordSha256)) throw new Error('qualified-verifier-record-invalidated');
    verifyPinned(join(contents, 'candidate'), record.identity, { sourceCommit: record.source, sourceTree: record.tree }, true);
    return { status: 'QUALIFIED_ARTIFACT_VERIFIED', source: record.source, tree: record.tree, artifactId: String(artifactId), issuerRun: String(runId), issuerAttempt: Number(attempt), recordSha256, contentDigest: record.identity.contentDigest, historicalDecision: record.historicalDecision, deploymentAuthorization: 'NOT_GRANTED', deployment: 'NOT_DEPLOYED' };
  } finally { rmSync(temp, { recursive: true, force: true }); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.cwd() !== root) throw new Error('qualified-verifier-repository-root-required');
    if (!['https://github.com/chau-hm/view-camera-simulator.git', 'git@github.com:chau-hm/view-camera-simulator.git'].includes(git('remote', 'get-url', 'origin'))) throw new Error('qualified-verifier-remote-mismatch');
    const remote = git('ls-remote', '--heads', 'origin', 'refs/heads/main').split(/\s+/);
    const main = git('rev-parse', 'refs/remotes/origin/main');
    if (remote[0] !== main || remote[1] !== 'refs/heads/main' || git('rev-parse', 'HEAD') !== main || git('status', '--porcelain')) throw new Error('qualified-verifier-canonical-checkout-required');
    const invalidations = JSON.parse(readFileSync(join(root, 'scripts/qualified-artifact-invalidations.json'), 'utf8'));
    const args = process.argv.slice(2);
    if (args.length === 3 && args.every(id)) {
      console.log(JSON.stringify(verifyQualifiedArtifact({ runId: args[0], attempt: args[1], artifactId: args[2] }, { invalidations }), null, 2));
    } else {
      if (!(args.length === 1 && ['list', '--latest'].includes(args[0])) && !(args.length === 2 && args[0] === '--source' && sha(args[1]))) throw new Error('qualified-verifier-invalid-selection');
      const pages = JSON.parse(gh('api', '--paginate', '--slurp', `repos/${repo}/actions/artifacts?per_page=100`).toString('utf8'));
      const history = git('rev-list', '--first-parent', main).split('\n');
      const results = listQualifiedArtifacts({ pages, history, verify: (selection) => verifyQualifiedArtifact(selection, { invalidations }) });
      const unavailable = pages.flatMap((page) => page.artifacts).filter((artifact) => /^qualified-pages-[1-9][0-9]*-[1-9][0-9]*$/.test(artifact.name ?? '') && artifact.expired === true).map((artifact) => ({ artifactId: String(artifact.id), name: artifact.name, status: 'EXPIRED' }));
      const selected = args[0] === 'list' ? results : results.find((result) => args[0] === '--latest' || result.source === args[1]);
      if (!selected) throw new Error('qualified-list-no-available-artifact');
      console.log(JSON.stringify({ status: 'QUALIFIED_ARTIFACT_SELECTION', qualification: 'VERIFIED_FOR_LISTED_RESULTS', deployment: 'NOT_DEPLOYED', result: selected, unavailable }, null, 2));
    }
  } catch (error) { console.error(`QUALIFIED_VERIFICATION_FAILED: ${error.message}`); process.exitCode = 1; }
}
