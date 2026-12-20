// Standalone migration check. No token or network is needed unless --read-github is explicit.
// Run in a clean, full checkout after fetching origin/main.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trimEnd();
const original = 'b058bb43f59f6281d49c09c74a93b2dcf67e94e4';
const head = git('rev-parse', 'HEAD');
const main = git('rev-parse', 'refs/remotes/origin/main');
assert.ok(process.argv.length === 2 || (process.argv.length === 3 && process.argv[2] === '--read-github'));
assert.equal(git('status', '--porcelain'), '', 'commit or isolate local edits first');

// Same ledger as the research inventory. Count complete physical files except for
// the Main producer block. Diagnostic code is still counted if its file remains.
const producer = '.github/workflows/pages.yml';
const legacy = ['.github/workflows/deploy-production.yml', '.github/workflows/qualified-artifact.yml',
  '.github/workflows/retained-release.yml', 'scripts/deploy-production.mjs', 'scripts/deploy-qualified-inventory.mjs'];
const kept = [producer, 'playwright.pages-artifact.config.ts', 'scripts/extract-pages-artifact.py',
  'scripts/release-pages-inspect.py', 'scripts/qualified-artifact-invalidations.json',
  ...['pages-artifact', 'pages-artifact-server', 'retrieve-ci-artifact', 'release-candidate',
    'qualified-artifact-issuer', 'qualified-artifact-verify', 'release-candidate-eligibility',
    'release-artifact-preflight', 'release-artifact-qualify', 'historical-source-execution',
    'historical-source-pins', 'historical-production-release', 'mirror-shift-run-evidence',
    'mirror-shift-supplement', 'retained-qualified-archive', 'retained-release',
    'retained-release-workflow', 'verify-published-pages'].map(name => `scripts/${name}.mjs`)];
const transport = 'scripts/release-artifact-transport.mjs';
// #429 added this release qualification caller; older shared A2 policy stays outside this release-specific count.
const a2Gate = 'scripts/require-a2-qualification.mjs';
const added = ['.github/workflows/release-single.yml.disabled', 'scripts/release-single.mjs',
  'scripts/release-run-identity.mjs'];
const blob = (revision, path) => execFileSync('git', ['show', `${revision}:${path}`], { cwd: root });
function measure(revision, paths) {
  assert.equal(new Set(paths).size, paths.length);
  const lines = paths.map(path => {
    if (path === producer) {
      // Count only the producer block; unrelated Main CI routing may evolve.
      const block = ref => {
        const text = blob(ref, path).toString('utf8');
        const start = text.indexOf('      - name: Build and identify candidate\n');
        const end = text.indexOf('  deploy:\n', start);
        assert.ok(start >= 0 && end > start, 'producer block unavailable');
        return text.slice(start, end);
      };
      const current = block(revision);
      assert.equal(current, block(original), 'producer block changed, re-audit its scope');
      assert.equal(current.split('\n').length - 1, 42);
      return 42;
    }
    const text = blob(revision, path).toString('utf8');
    return text.split('\n').length - Number(text.endsWith('\n'));
  });
  return { files: paths.length, lines: lines.reduce((sum, n) => sum + n, 0) };
}
const originalBaseline = measure(original, [...kept, ...legacy]);
assert.deepEqual(originalBaseline, { files: 28, lines: 4297 });
assert.equal(git('merge-base', main, head), main, 'reconcile current main before measuring');
for (const path of [...legacy, 'scripts/promote-production.mjs', 'package.json']) {
  assert.deepEqual(blob(head, path), blob(main, path), `review changed fallback ${path}`);
}
const projected = [...kept, a2Gate, transport, ...added];
console.log({ head, main, originalBaseline, canonical: measure(main, [...kept, a2Gate, transport, ...legacy]),
  transition: measure(head, [...projected, ...legacy]), projected: measure(head, projected),
  withoutCandidateCLI: measure(head, projected.filter(path => path !== 'scripts/release-candidate.mjs')) });

// Exercise retained and already-qualified readers in a directory that contains
// only their runtime modules, archive extractor and data. Historical Git objects
// remain available for source/tree proof. A new qualification uses a larger closure.
const scratch = mkdtempSync(join(root, '.release-reader-check-'));
try {
  const readers = ['package.json', 'scripts/extract-pages-artifact.py',
    'scripts/qualified-artifact-invalidations.json', transport,
    ...['release-single', 'release-run-identity', 'pages-artifact', 'qualified-artifact-verify',
      'retained-qualified-archive', 'retained-release', 'retained-release-workflow',
      'verify-published-pages'].map(name => `scripts/${name}.mjs`)];
  for (const path of readers) {
    const target = join(scratch, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, blob(head, path), { flag: 'wx' });
  }
  const load = name => import(pathToFileURL(join(scratch, 'scripts', name + '.mjs')));
  for (const path of [...legacy, 'scripts/release-candidate.mjs', 'scripts/release-artifact-qualify.mjs',
    'scripts/qualified-artifact-issuer.mjs', 'scripts/rq1a-source-profile.mjs']) {
    assert.equal(existsSync(join(scratch, path)), false);
  }
  // Only the historical audit excludes mutable Pages state. Live and incident reads remain mandatory.
  const historicalRead = read => path => {
    assert.ok(!path.startsWith('pages/deployments/'), 'historical audit polled live operation state');
    return read(path);
  };
  const { request, exactArchive, selectedRelease, reconcileSelection } = await load('release-single');
  const { releasePin } = await load('retained-release-workflow');
  const { readReleaseEvidence, verifyDeploymentAssociation } = await load('retained-release');
  const { prepareQualifiedArchive } = await load('retained-qualified-archive');
  const pending = { id: 12, environment: 'github-pages', ref: 'main', sha: main, created_at: '2026-12-11T00:00:00Z' };
  const readPending = path => {
    if (path === 'deployments?environment=github-pages&per_page=100') return [pending];
    if (path === 'deployments/12') return pending;
    if (path === 'deployments/12/statuses?per_page=100') return [{ state: 'in_progress', log_url: '', created_at: '2026-12-11T00:00:00Z' }];
    throw Error(`Unexpected projection lookup ${path}`);
  };
  assert.throws(() => verifyDeploymentAssociation('12', { readApi: historicalRead(readPending) }), /deployment-success-unverified/);
  await assert.rejects(reconcileSelection({ mode: 'rollback', previous: '12' }, undefined, { runId: '13', source: main },
    undefined, { api: readPending }), /previous-pages-deployment-unresolved/);
  console.log('Projected readers rejected incomplete deployment and unapproved rollback without legacy orchestration');
  if (process.argv[2] === '--read-github') {
    const checkMain = () => assert.equal(git('ls-remote', 'origin', 'refs/heads/main').split(/\s+/)[0], main, 'fetch and reassess main');
    checkMain();
    const policy = 'scripts/qualified-artifact-invalidations.json';
    assert.deepEqual(blob(head, policy), blob(main, policy), 'main policy differs');
    const invalidations = JSON.parse(blob(main, policy));
    // Historical examples are fixed. Refresh the current environment independently.
    const expected = '8439943337';
    const select = input => request({ ...input, previous: expected }, main);
    const fallback = select({ mode: 'rollback', source: '99f17a7e267a35be0d044086c5618606855f449a',
      release: '474023611', proof: '23998551a7cd60dbf1a76e234bb722578b17559b77f523154e6ca891fb1ebd04', run: '48540496403', attempt: '1' });
    const later = select({ mode: 'retained', source: 'e582eb023498b9bdc4b9cf396d1a2f572cdd2774',
      release: '476687673', proof: 'a09ea2b6bac98aa07044f92a6bba58ac298150619e4d55bc4a8d080e604a6fee' });
    const issued = select({ mode: 'qualified', source: 'ffa46525125531cdb60de98073326e258aa80bc0',
      proof: '594cec27795aef4b669c1d5b28c64d0d42f84f5e325e0398d9f24b4d461b0842', run: '48809146466', attempt: '1', artifact: '16537704792' });
    const history = new Set(git('rev-list', '--first-parent', main).split('\n'));
    for (const input of [fallback, later, issued]) assert.ok(history.has(input.source));
    const read = path => JSON.parse(execFileSync('gh', ['api', '--method', 'GET', `repos/chau-hm/view-camera-simulator/${path}`]));
    const readCurrent = () => {
      const [entry] = read('deployments?environment=github-pages&per_page=1');
      assert.equal(entry?.environment, 'github-pages');
      const [status] = read(`deployments/${entry.id}/statuses?per_page=1`);
      return { id: String(entry.id), sha: entry.sha, status: status?.state, statusId: status?.id, job: status?.log_url };
    };
    const current = readCurrent();
    console.log('Current github-pages deployment observed', current);
    const checkHistoricalDeployment = () => {
      const prior = verifyDeploymentAssociation(expected, { readApi: historicalRead(read), invalidations });
      assert.equal(prior.workflow, '.github/workflows/deploy-production.yml');
      assert.equal(prior.runId, fallback.run);
      assert.equal(prior.attempt, fallback.attempt);
      assert.equal(prior.jobId, '149131526948');
      const archived = read(`deployments/${expected}`);
      assert.equal(archived.sha, later.source);
      const job = read(`actions/jobs/${prior.jobId}`);
      assert.equal(job.head_sha, archived.sha);
      return job.name;
    };
    const jobName = checkHistoricalDeployment();
    const retained = selectedRelease(fallback, undefined, invalidations);
    const pin = releasePin(retained);
    assert.equal(pin.contentDigest, 'd263b03c92a13049544e00dd5a4d3e296528a04da985bf9465e3c52154c56a52');
    assert.equal(jobName, `Publish ${pin.tag} / ${pin.contentDigest}`);
    console.log('Verified fallback and prior deployment', pin);
    const other = releasePin(selectedRelease(later, undefined, invalidations));
    assert.equal(other.contentDigest, pin.contentDigest);
    assert.notEqual(other.source, pin.source);
    console.log('Verified distinct retained release', other);
    // Allow a slower transport only for this pinned read-only ZIP. The normal verifier
    // still authenticates the original run, archive, descriptor and payload.
    const { descriptor } = exactArchive(issued, undefined, invalidations, undefined,
      (selection, options) => prepareQualifiedArchive(selection, { ...options, download: artifact => {
        assert.equal(String(artifact), issued.artifact);
        return readReleaseEvidence(`actions/artifacts/${artifact}/zip`, 180_000);
      } }));
    assert.equal(descriptor.archiveSha256, '8c70b93344ae811002dc0604740e6cac7ca97597a32e0217e20dea48fc8e1e18');
    assert.equal(descriptor.contentDigest, pin.contentDigest);
    console.log('Verified original qualified archive', descriptor);
    assert.deepEqual(readCurrent(), current, 'current deployment changed during read');
    assert.equal(current.id, expected, 'recorded fallback is historical only; authenticate current deployment separately');
    assert.equal(current.sha, later.source);
    assert.equal(current.status, 'success');
    assert.equal(current.job, `https://github.com/chau-hm/view-camera-simulator/actions/runs/${fallback.run}/job/149131526948`);
    checkMain();
    console.log('Read-only snapshot verified. No publication or approval.');
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
