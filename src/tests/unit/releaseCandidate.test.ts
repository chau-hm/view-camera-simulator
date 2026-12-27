import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
// @ts-expect-error JavaScript helper
import { INTEGRATED_PAGES_BLOB, INTEGRATED_SOURCE_BLOBS, PRODUCER_STEPS } from '../../../scripts/release-artifact-preflight.mjs';
// @ts-expect-error Existing JavaScript policy module has no declarations
import { PAGES_ARTIFACT_SPEC, RELOAD_BUDGET_BLOB, SEEDED_NAVIGATION_SPEC, SPLIT_SEEDED_NAVIGATION_BLOB, RQ1A_BUILD_SOURCE_BLOBS, verifyIntegratedBuildProfile } from '../../../scripts/release-candidate-eligibility.mjs';
// @ts-expect-error JavaScript helper
import { flattenPages, selectCandidate, formatSummary } from '../../../scripts/release-candidate.mjs';

const tip = 'a'.repeat(40), old = 'b'.repeat(40);
const run = (id: number, source: string, integrated = true, attempt = 1) => ({ id, head_sha: source, head_branch: 'main', path: integrated ? '.github/workflows/pages.yml' : '.github/workflows/pages-artifact-pilot.yml', event: integrated ? 'push' : 'workflow_dispatch', run_attempt: attempt, status: 'completed', conclusion: 'success' });
const artifact = (id: number, producer: number, attempt = 1) => ({ id, name: `pages-candidate-${producer}-${attempt}`, expired: false, expires_at: '2099-01-01T00:00:00Z', workflow_run: { id: producer } });
const fixture = () => ({ main: tip, history: [tip, old], runs: [run(10, old), run(11, tip)], artifacts: [artifact(100, 10), artifact(101, 11)] });
const select = (input: object) => selectCandidate({ ...input, blobsBySource: {}, assess: ({ ciRun, producerRun, artifact }: { ciRun: { id: number; run_attempt: number; conclusion: string; discoveryEligible?: boolean }; producerRun: { id: number; path: string; run_attempt: number; conclusion: string }; artifact: { name: string; expired: boolean } }) => ciRun.discoveryEligible === false ? { state: 'UNVERIFIED', reason: 'incomplete' } : ciRun.conclusion !== 'success' || producerRun.conclusion !== 'success' || artifact.expired || artifact.name !== `pages-candidate-${producerRun.id}-${producerRun.run_attempt}` || (producerRun.path === '.github/workflows/pages.yml' && (ciRun.id !== producerRun.id || ciRun.run_attempt !== producerRun.run_attempt)) ? { state: 'INELIGIBLE' } : { state: 'ELIGIBLE_FOR_PREFLIGHT', policy: 'fixture' } });
describe('release candidate discovery', () => {
  it('rejects a different working directory before discovery or qualification', () => {
    for (const script of ['scripts/release-candidate.mjs', 'scripts/release-artifact-preflight.mjs', 'scripts/release-artifact-qualify.mjs']) {
      const result = spawnSync(process.execPath, [resolve(script), 'list'], { cwd: tmpdir(), encoding: 'utf8' });
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('qualification-must-run-from-repository-root');
    }
  });
  it('checks canonical tooling before loading preflight', () => {
    const source = readFileSync('scripts/release-candidate.mjs', 'utf8');
    expect(source).not.toMatch(/^import .*from ['"]\.\/release-artifact-preflight/m);
    expect(source.indexOf('await gate()')).toBeLessThan(source.indexOf("await import('./release-artifact-preflight.mjs')"));
  });
  it('combines every API page and fails closed on missing pages', () => {
    const pages = [{ total_count: 2, artifacts: [{ id: 1 }] }, { total_count: 2, artifacts: [{ id: 2 }] }];
    expect(flattenPages(pages, 'artifacts')).toEqual([{ id: 1 }, { id: 2 }]);
    expect(() => flattenPages(pages.slice(0, 1), 'artifacts')).toThrow('pagination-incomplete');
  });
  it.each([
    ['duplicate within page', [{ total_count: 2, artifacts: [{ id: 1 }, { id: 1 }] }]],
    ['duplicate across pages', [{ total_count: 2, artifacts: [{ id: 1 }] }, { total_count: 2, artifacts: [{ id: '1' }] }]],
    ['conflicting duplicate', [{ total_count: 2, artifacts: [{ id: 1, name: 'a' }, { id: 1, name: 'b' }] }]],
    ['matching count but missing unique entry', [{ total_count: 4, artifacts: [{ id: 100 }, { id: 101 }] }, { total_count: 4, artifacts: [{ id: 101 }, { id: 103 }] }]],
    ['missing id', [{ total_count: 1, artifacts: [{}] }]],
    ['invalid id', [{ total_count: 1, artifacts: [{ id: '1.0' }] }]],
    ['unsafe numeric id', [{ total_count: 1, artifacts: [{ id: 9007199254740992 }] }]],
    ['inconsistent totals', [{ total_count: 2, artifacts: [{ id: 1 }] }, { total_count: 3, artifacts: [{ id: 2 }] }]],
    ['missing page', [{ total_count: 2, artifacts: [{ id: 1 }] }]],
    ['malformed page', [{ total_count: 1, artifacts: null }]],
  ])('rejects pagination with %s', (_label, pages) => {
    expect(() => flattenPages(pages, 'artifacts')).toThrow('candidate-api-pagination-');
  });
  it('accepts unique single-page and empty inventories', () => {
    expect(flattenPages([{ total_count: 2, workflow_runs: [{ id: 1 }, { id: '9007199254740993' }] }], 'workflow_runs')).toHaveLength(2);
    expect(flattenPages([{ total_count: 0, artifacts: [] }], 'artifacts')).toEqual([]);
  });
  it('does not downgrade when mandatory job evidence is incomplete', () => {
    const f = fixture();
    const incomplete = { ...f.runs[1]!, discoveryEligible: false };
    expect(() => select({ ...f, runs: [f.runs[0], incomplete] })).toThrow('candidate-evidence-unverified');
  });
  it('uses main history rather than artifact or run completion order', () => {
    const f = fixture(); f.runs.push(run(99, old)); f.artifacts.push(artifact(999, 99));
    expect(select(f)).toMatchObject({ selectedSource: tip, isMainTip: true, candidate: { artifactId: '101' } });
  });
  it('reports a missing or expired tip and selects an older source', () => {
    const f = fixture(); f.artifacts[1]!.expired = true;
    expect(select(f)).toMatchObject({ selectedSource: old, isMainTip: false, newerIneligible: [{ source: tip }] });
  });
  it('does not substitute an explicitly selected source', () => {
    const f = fixture(); f.artifacts[1]!.expired = true;
    expect(() => select({ ...f, source: tip })).toThrow('no-retained-candidate');
    expect(select({ ...f, source: old }).selectedSource).toBe(old);
  });
  it('prefers a same-source integrated producer and newest attempt', () => {
    const f = fixture(); f.runs.push(run(90, tip, false), run(12, tip, true, 2)); f.artifacts.push(artifact(190, 90), artifact(102, 12, 2));
    expect(select(f).candidate).toMatchObject({ ciId: '12', producerId: '12', producerAttempt: '2', artifactId: '102' });
  });
  it('excludes failed CI and unassociated artifact names', () => {
    const f = fixture(); f.runs[1]!.conclusion = 'failure';
    expect(select(f).selectedSource).toBe(old);
  });
  it('rejects multiple artifacts for the same producing attempt', () => {
    const f = fixture(); f.artifacts.push(artifact(500, 11));
    expect(() => select(f)).toThrow('ambiguous-retained-artifacts');
  });
  it('requires the expected authoritative history', () => {
    expect(() => select({ ...fixture(), history: [old] })).toThrow();
  });
  it('pins the source build and Preview contract to the reviewed files', () => {
    const blobs = Object.fromEntries([...Object.keys(RQ1A_BUILD_SOURCE_BLOBS), 'scripts/require-a2-qualification.mjs', '.github/workflows/pages.yml'].map((path) => {
      const bytes = readFileSync(path);
      return [path, createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')];
    }));
    expect(blobs[PAGES_ARTIFACT_SPEC]).toBe(RELOAD_BUDGET_BLOB);
    expect(blobs[SEEDED_NAVIGATION_SPEC]).toBe(SPLIT_SEEDED_NAVIGATION_BLOB);
    expect(() => verifyIntegratedBuildProfile(blobs)).not.toThrow();
  });
  it('gates all producer steps on canonical actual main pushes', () => {
    const yaml = readFileSync('.github/workflows/pages.yml', 'utf8');
    const bytes = Buffer.from(yaml);
    const blob = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    expect(blob).toBe(SUCCESSOR_PAGES);
    const producer = yaml.slice(yaml.indexOf('      - name: Build and identify candidate'), yaml.indexOf('\n  deploy:'));
    expect(producer.match(/github\.event_name == 'push'/g)).toHaveLength(7);
    expect(producer.match(/github\.ref == 'refs\/heads\/main'/g)).toHaveLength(7);
    expect(producer).toContain('prepare-after-typecheck');
    expect(producer).toContain('include-hidden-files: true');
    expect(producer).toContain('node scripts/retrieve-ci-artifact.mjs');
    expect(producer).toContain('steps.upload.outputs.artifact-id');
    expect(producer).toContain('steps.upload.outputs.artifact-digest');
    expect(producer).not.toMatch(/deploy-pages|pages:\s*write|id-token:\s*write|continue-on-error/);
    expect(yaml).not.toMatch(/deploy-pages|pages:\s*write|id-token:\s*write|github-pages/);
  });
});

// The fixture uses real manifest, payload, archive and preflight validation.
// @ts-expect-error JavaScript fixture
import { fixture as preflightFixture } from './helpers/releasePreflightFixture.mjs';
// @ts-expect-error JavaScript helper
import { assessCandidateMetadata, A2_PAGES_BLOB, A2_HISTORICAL_WORKFLOW_BLOB, SUCCESSOR_PAGES, SUCCESSOR_WORKFLOW, SUCCESSOR_CALLER, A2_QUALIFICATION_STEP, RETRIEVAL_SOURCE_BLOBS } from '../../../scripts/release-candidate-eligibility.mjs';
// @ts-expect-error JavaScript helper
import { runPreflight } from '../../../scripts/release-artifact-preflight.mjs';
// @ts-expect-error JavaScript helper
import { main as candidateMain } from '../../../scripts/release-candidate.mjs';

function metadataFixture() {
  const f = preflightFixture();
  const metadata = { source: f.source, ciId: '123', ciAttempt: '2', producerId: '456', producerAttempt: '1', artifactId: '789', blobs: f.blobs, ciRun: f.ciRun, ciJobs: f.ciJobs, producerRun: f.producerRun, producerJobs: f.producerJobs, artifact: f.artifact };
  return { f, metadata };
}

describe('shared eligibility and actual selector orchestration', () => {
  it('accepts real historical metadata and full preflight through the same verifier', () => {
    const { f, metadata } = metadataFixture();
    try {
      expect(assessCandidateMetadata(metadata)).toMatchObject({ state: 'ELIGIBLE_FOR_PREFLIGHT', policy: 'historical-two-run-v1' });
      expect(runPreflight(f.args, { runCommand: f.command, tempRoot: f.root })).toMatchObject({ status: 'RELEASE_PREFLIGHT_VERIFIED', policy: 'historical-two-run-v1' });
    } finally { f.cleanup(); }
  });
  it('does not downgrade when actual metadata lacks mandatory evidence', () => {
    const { f, metadata } = metadataFixture();
    try {
      const ci = { ...f.ciRun, jobs: f.ciJobs };
      const producer = { ...f.producerRun, jobs: f.producerJobs };
      f.producerJobs[0].steps.pop();
      expect(() => selectCandidate({ main: f.main, history: [f.main, f.source], source: f.source, runs: [ci, producer], artifacts: [f.artifact], blobsBySource: { [f.source]: metadata.blobs }, assess: assessCandidateMetadata })).toThrow('candidate-evidence-unverified');
    } finally { f.cleanup(); }
  });
  it('rejects an unrelated artifact attempt without interpreting missing job evidence', () => {
    const { f, metadata } = metadataFixture();
    try { metadata.producerAttempt = '2'; metadata.ciJobs = []; expect(assessCandidateMetadata(metadata).state).toBe('INELIGIBLE'); } finally { f.cleanup(); }
  });
  it('accepts same-run integrated metadata and rejects an altered source build profile', () => {
    const { f, metadata } = metadataFixture();
    try {
      f.blobs['.github/workflows/pages.yml'] = INTEGRATED_PAGES_BLOB;
      Object.assign(f.blobs, INTEGRATED_SOURCE_BLOBS);
      f.ciJobs[2].steps.push(...PRODUCER_STEPS.filter((name: string) => name !== 'Test artifact and workflow contracts').map((name: string) => ({ name, status: 'completed', conclusion: 'success' })));
      f.artifact.name = 'pages-candidate-123-2'; f.artifact.workflow_run.id = 123;
      metadata.producerId = '123'; metadata.producerAttempt = '2'; metadata.producerRun = f.ciRun; metadata.producerJobs = f.ciJobs;
      expect(assessCandidateMetadata(metadata)).toMatchObject({ state: 'ELIGIBLE_FOR_PREFLIGHT', policy: 'main-ci-integrated-v1' });
      f.blobs['vite.config.ts'] = 'f'.repeat(40);
      expect(assessCandidateMetadata(metadata).state).toBe('INELIGIBLE');
    } finally { f.cleanup(); }
  });
  it('accepts only the reviewed exact-ID retrieval producer profile', () => {
    const { f, metadata } = metadataFixture();
    try {
      f.blobs['.github/workflows/pages.yml'] = 'c0fad04adc0a77d29397c5c0d3a04f012d98a743';
      Object.assign(f.blobs, INTEGRATED_SOURCE_BLOBS, { 'scripts/retrieve-ci-artifact.mjs': '905c6894b1e499be54e9025001c0308073fedd45', 'scripts/extract-pages-artifact.py': '716bdcc4e0f5ee7d74dbe68faf702672b9919914' });
      f.ciJobs[2].steps.push(...PRODUCER_STEPS.filter((name: string) => name !== 'Test artifact and workflow contracts').map((name: string) => ({ name, status: 'completed', conclusion: 'success' })));
      f.artifact.name = 'pages-candidate-123-2'; f.artifact.workflow_run.id = 123;
      metadata.producerId = '123'; metadata.producerAttempt = '2'; metadata.producerRun = f.ciRun; metadata.producerJobs = f.ciJobs;
      expect(assessCandidateMetadata(metadata)).toMatchObject({ state: 'ELIGIBLE_FOR_PREFLIGHT', policy: 'main-ci-integrated-v1' });
      f.blobs[SEEDED_NAVIGATION_SPEC] = SPLIT_SEEDED_NAVIGATION_BLOB;
      expect(assessCandidateMetadata(metadata).state).toBe('ELIGIBLE_FOR_PREFLIGHT');
      Object.assign(f.blobs, RQ1A_BUILD_SOURCE_BLOBS);
      expect(assessCandidateMetadata(metadata).state).toBe('ELIGIBLE_FOR_PREFLIGHT');
      const exactOwners = f.blobs['scripts/local-ci/owners.json'];
      f.blobs['scripts/local-ci/owners.json'] = 'f67d3f8ed08756771e4226d7acd7be3d11a6852f';
      expect(assessCandidateMetadata(metadata)).toMatchObject({ state: 'INELIGIBLE', reason: expect.stringContaining('owners.json') });
      f.blobs['scripts/local-ci/owners.json'] = exactOwners;
      const exactLock = f.blobs['package-lock.json'];
      delete f.blobs['package-lock.json'];
      expect(assessCandidateMetadata(metadata).state).toBe('UNVERIFIED');
      f.blobs['package-lock.json'] = exactLock;
      f.blobs[SEEDED_NAVIGATION_SPEC] = INTEGRATED_SOURCE_BLOBS[SEEDED_NAVIGATION_SPEC];
      expect(assessCandidateMetadata(metadata)).toMatchObject({ state: 'INELIGIBLE', reason: expect.stringContaining(SEEDED_NAVIGATION_SPEC) });
      f.blobs[SEEDED_NAVIGATION_SPEC] = 'f'.repeat(40);
      expect(assessCandidateMetadata(metadata).state).toBe('INELIGIBLE');
      f.blobs[SEEDED_NAVIGATION_SPEC] = SPLIT_SEEDED_NAVIGATION_BLOB;
      f.ciJobs[2].steps.find((step: { name: string }) => step.name === 'Test prebuilt candidate')!.conclusion = 'failure';
      expect(assessCandidateMetadata(metadata).state).toBe('INELIGIBLE');
      f.ciJobs[2].steps.find((step: { name: string }) => step.name === 'Test prebuilt candidate')!.conclusion = 'success';
      f.blobs['scripts/retrieve-ci-artifact.mjs'] = 'f'.repeat(40);
      expect(assessCandidateMetadata(metadata).state).toBe('INELIGIBLE');
      delete f.blobs['scripts/retrieve-ci-artifact.mjs'];
      expect(assessCandidateMetadata(metadata).state).toBe('UNVERIFIED');
    } finally { f.cleanup(); }
  });
  it.each([
    ['qualification workflow', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.blobs['.github/workflows/historical-qualification.yml'] = 'f'.repeat(40); }, 'INELIGIBLE'],
    ['pilot workflow blob', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.blobs['.github/workflows/pages-artifact-pilot.yml'] = 'f'.repeat(40); }, 'INELIGIBLE'],
    ['invalid size', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.artifact.size_in_bytes = 0; }, 'INELIGIBLE'],
    ['pilot workflow', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.producerRun.workflow_id = 42; }, 'INELIGIBLE'],
    ['artifact source', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.artifact.workflow_run.head_sha = 'f'.repeat(40); }, 'INELIGIBLE'],
    ['artifact repository', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.artifact.workflow_run.repository_id = 1; }, 'INELIGIBLE'],
    ['invalid digest', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.artifact.digest = 'bad'; }, 'INELIGIBLE'],
    ['expired', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.artifact.expired = true; }, 'INELIGIBLE'],
    ['failed attempt', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.ciRun.conclusion = 'failure'; }, 'INELIGIBLE'],
    ['failed retention', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.producerJobs[0].steps.at(-1).conclusion = 'failure'; }, 'INELIGIBLE'],
    ['malformed job record', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.ciJobs.push(null); }, 'UNVERIFIED'],
    ['missing retention', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.producerJobs[0].steps.pop(); }, 'UNVERIFIED'],
    ['duplicate job', (m: ReturnType<typeof metadataFixture>["metadata"]) => { m.ciJobs.push(m.ciJobs[2]); }, 'UNVERIFIED'],
    ['missing artifact identity', (m: ReturnType<typeof metadataFixture>["metadata"]) => { delete m.artifact.workflow_run.repository_id; }, 'UNVERIFIED'],
  ])('classifies %s consistently with preflight', (_name, mutate, expectedState) => {
    const { f, metadata } = metadataFixture();
    try {
      (mutate as (value: typeof metadata) => void)(metadata);
      expect(assessCandidateMetadata(metadata).state).toBe(expectedState);
      expect(() => runPreflight(f.args, { runCommand: f.command, tempRoot: f.root })).toThrow(new RegExp(`${expectedState}`));
    } finally { f.cleanup(); }
  });
  function orchestrationFixture(integrated = false) {
    const f = preflightFixture({ integrated });
    f.main = f.localMain = f.finalMain = f.source;
    let preflights = 0;
    const git = (...args: string[]) => args[0] === 'rev-list' ? f.source : String(f.command('git', args, {})).trim();
    const gh = (...args: string[]) => {
      if (args[1]?.includes('/123/attempts/1/jobs')) return JSON.stringify({ total_count: f.ciJobs.length, jobs: f.ciJobs.map((j: { run_attempt: number }) => ({ ...j, run_attempt: 1 })) });
      if (args[1]?.endsWith('/123/attempts/1')) return JSON.stringify({ ...f.ciRun, run_attempt: 1, conclusion: 'failure' });
      return f.command('gh', args, {}).toString();
    };
    const opts = {
      git, gh, gate: async () => {},
      pages: (path: string) => path.startsWith('actions/runs') ? [f.ciRun, f.producerRun] : [f.artifact],
      preflightModule: { runPreflight: (args: string[]) => { preflights++; return runPreflight(args, { runCommand: f.command, tempRoot: f.root }); } },
      qualify: async (args: string[], { preflight }: { preflight: (a: string[]) => unknown }) => ({ candidate: preflight(args), status: 'fixture-qualified' }),
    };
    return { f, opts, preflights: () => preflights };
  }
  it.each([
    ['current pair', 'accepted'], ['pre-A2 pair without A2 step', 'accepted'],
    ['missing binding', 'UNVERIFIED'], ['failed binding', 'INELIGIBLE'],
    ['missing A2 step', 'UNVERIFIED'], ['duplicate A2 step', 'UNVERIFIED'],
    ['skipped A2 step', 'INELIGIBLE'], ['failed A2 step', 'INELIGIBLE'],
    ['old historical workflow', 'INELIGIBLE'], ['old Pages workflow', 'INELIGIBLE'],
    ['predecessor pair', 'accepted'],
    ['unreviewed caller', 'INELIGIBLE'], ['old Pages with successor', 'INELIGIBLE'],
    ['successor with old historical', 'INELIGIBLE'], ['old Pages spec', 'INELIGIBLE'], ['old seeded journey', 'INELIGIBLE'],
    ['RQ1-A package', 'INELIGIBLE'], ['modified retrieval helper', 'INELIGIBLE'],
  ])('checks the A2 transition in discovery and preflight with %s', async (variant, expected) => {
    const { f, opts, preflights } = orchestrationFixture(true);
    try {
      const pages = '.github/workflows/pages.yml';
      const historical = '.github/workflows/historical-qualification.yml';
      const priorHistorical = f.blobs[historical];
      for (const path of [...Object.keys(f.blobs), ...Object.keys(INTEGRATED_SOURCE_BLOBS), ...Object.keys(RETRIEVAL_SOURCE_BLOBS)]) {
        const bytes = readFileSync(path);
        f.blobs[path] = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
      }
      expect(f.blobs[historical]).toBe(SUCCESSOR_WORKFLOW);
      expect(readFileSync(historical, 'utf8')).toContain(SUCCESSOR_CALLER);
      // Replay the actual predecessor bytes. This must hash back to the
      // independently reviewed old pin even in a shallow checkout.
      const old = readFileSync(historical, 'utf8').split('\n      - name: Bind the historical result upload')[0]!
        .replace('        id: history\n', '').replace('if-no-files-found: error', 'if-no-files-found: warn')
        .replace(/^ +test .*release-run-identity.*\n/m, '')
        .replace(SUCCESSOR_CALLER, 'd3f6c33d12b461e71afcdac14b97900a58ce15b0');
      const oldBlob = createHash('sha1').update(`blob ${Buffer.byteLength(old)}\0`).update(old).digest('hex');
      expect(oldBlob).toBe(A2_HISTORICAL_WORKFLOW_BLOB);
      f.blobs['scripts/require-a2-qualification.mjs'] = SUCCESSOR_CALLER;
      if (variant === 'unreviewed caller') f.blobs['scripts/require-a2-qualification.mjs'] = 'f'.repeat(40);
      if (variant === 'predecessor pair' || variant === 'old Pages with successor') f.blobs[pages] = A2_PAGES_BLOB;
      if (variant === 'predecessor pair' || variant === 'successor with old historical') f.blobs[historical] = oldBlob;
      expect(readFileSync(historical, 'utf8')).toContain(`- name: ${A2_QUALIFICATION_STEP}\n`);
      const job = f.ciJobs.find((entry: { name: string }) => entry.name === 'historical-qualification / Historical evidence decision');
      const step = { name: 'Require the A2 decision for current source', status: 'completed', conclusion: 'success' };
      if (variant !== 'missing A2 step' && variant !== 'pre-A2 pair without A2 step') job.steps.push(step);
      if (f.blobs[pages] === SUCCESSOR_PAGES && variant !== 'missing binding') {
        job.steps.push({ name: 'Bind the historical result upload', status: 'completed',
          conclusion: variant === 'failed binding' ? 'failure' : 'success' });
      }
      if (variant === 'duplicate A2 step') job.steps.push({ ...step });
      if (variant === 'skipped A2 step') step.conclusion = 'skipped';
      if (variant === 'failed A2 step') step.conclusion = 'failure';
      if (variant === 'old historical workflow' || variant === 'pre-A2 pair without A2 step') f.blobs[historical] = priorHistorical;
      if (variant === 'old Pages workflow' || variant === 'pre-A2 pair without A2 step') f.blobs[pages] = 'c0fad04adc0a77d29397c5c0d3a04f012d98a743';
      if (variant === 'old Pages spec') f.blobs[PAGES_ARTIFACT_SPEC] = INTEGRATED_SOURCE_BLOBS[PAGES_ARTIFACT_SPEC];
      if (variant === 'old seeded journey') f.blobs[SEEDED_NAVIGATION_SPEC] = INTEGRATED_SOURCE_BLOBS[SEEDED_NAVIGATION_SPEC];
      if (variant === 'RQ1-A package') f.blobs['package.json'] = RQ1A_BUILD_SOURCE_BLOBS['package.json'];
      if (variant === 'modified retrieval helper') f.blobs['scripts/retrieve-ci-artifact.mjs'] = 'f'.repeat(40);
      const discovery = candidateMain(['qualify', '--source', f.source], opts);
      if (expected === 'accepted') {
        await expect(discovery).resolves.toMatchObject({ result: { candidate: { status: 'RELEASE_PREFLIGHT_VERIFIED', policy: 'main-ci-integrated-v1' } } });
        expect(preflights()).toBe(1);
      } else {
        await expect(discovery).rejects.toThrow(expected === 'UNVERIFIED' ? 'candidate-evidence-unverified' : 'no-retained-candidate');
        expect(preflights()).toBe(0);
        expect(() => runPreflight(f.args, { runCommand: f.command, tempRoot: f.root })).toThrow(`Metadata ${expected}`);
        expect(f.calls.some((call: string[]) => call.at(-1)?.endsWith('/zip'))).toBe(false);
      }
    } finally { f.cleanup(); }
  });
  function scopedFixture(newer: boolean) {
    const base = orchestrationFixture();
    const { f, opts } = base;
    const other = 'b'.repeat(40);
    const otherRun = { ...f.producerRun, id: 556, head_sha: other };
    const otherArtifact = { ...f.artifact, id: 790, name: 'pages-candidate-556-1', workflow_run: { ...f.artifact.workflow_run, id: 556, head_sha: other } };
    if (newer) f.main = f.localMain = f.finalMain = other;
    const gitCalls: string[][] = [], ghCalls: string[][] = [];
    const originalGit = opts.git, originalGh = opts.gh;
    opts.git = (...args: string[]) => {
      gitCalls.push(args);
      if (args[0] === 'rev-list') return newer ? `${other}\n${f.source}` : `${f.source}\n${other}`;
      if (args.some((arg) => arg.startsWith(`${other}:`))) throw new Error('unrelated Git object unavailable');
      return originalGit(...args);
    };
    opts.gh = (...args: string[]) => {
      ghCalls.push(args);
      if (args.some((arg) => arg.includes('/556/'))) throw new Error('unrelated jobs unavailable');
      return originalGh(...args);
    };
    opts.pages = (path: string) => path.startsWith('actions/runs') ? [f.ciRun, f.producerRun, otherRun] : [f.artifact, otherArtifact];
    return { ...base, other, gitCalls, ghCalls };
  }
  it.each([
    ['explicit current', false, '--source'],
    ['explicit older', true, '--source'],
    ['latest', false, '--latest'],
  ])('%s never acquires unrelated source objects or jobs', async (_label, newer, option) => {
    const { f, opts, other, gitCalls, ghCalls, preflights } = scopedFixture(newer);
    try {
      const result = await candidateMain(option === '--source' ? ['qualify', option, f.source] : ['qualify', option], opts);
      expect(result.selection.selectedSource).toBe(f.source);
      expect(preflights()).toBe(1);
      expect(gitCalls.some((args) => args.some((arg) => arg.startsWith(`${other}:`)))).toBe(false);
      expect(ghCalls.some((args) => args.some((arg) => arg.includes('/556/')))).toBe(false);
    } finally { f.cleanup(); }
  });
  it('stops on unavailable newer evidence without acquiring or selecting older evidence', async () => {
    const { f, opts, gitCalls, preflights } = scopedFixture(true);
    try {
      await expect(candidateMain(['qualify', '--latest'], opts)).rejects.toThrow('unrelated Git object unavailable');
      expect(gitCalls.some((args) => args.some((arg) => arg.startsWith(`${f.source}:`)))).toBe(false);
      expect(preflights()).toBe(0);
    } finally { f.cleanup(); }
  });
  it('does not substitute another source when explicitly requested evidence is unavailable', async () => {
    const { f, opts, other, preflights } = scopedFixture(true);
    try {
      await expect(candidateMain(['qualify', '--source', other], opts)).rejects.toThrow('unrelated Git object unavailable');
      expect(preflights()).toBe(0);
    } finally { f.cleanup(); }
  });
  it('continues to an older source after a newer producer is demonstrably ineligible', async () => {
    const { f, opts, other, preflights } = scopedFixture(true);
    const previousGit = opts.git;
    try {
      opts.git = (...args: string[]) => {
        const key = args.at(-1) || '';
        if (args[0] === 'rev-parse' && key.startsWith(`${other}:`)) return f.blobs[key.slice(41)];
        return previousGit(...args);
      };
      const previousPages = opts.pages;
      opts.pages = (path: string) => previousPages(path).map((entry: { id: number; event?: string }) => entry.id === 556 ? { ...entry, event: 'pull_request' } : entry);
      const result = await candidateMain(['qualify', '--latest'], opts);
      expect(result.selection).toMatchObject({ selectedSource: f.source, newerIneligible: [{ source: other, reason: 'no-supported-producer' }] });
      expect(preflights()).toBe(1);
    } finally { f.cleanup(); }
  });
  it('prefers an integrated same-source producer through actual eligibility orchestration', async () => {
    const { f, opts } = orchestrationFixture();
    try {
      f.blobs['.github/workflows/pages.yml'] = INTEGRATED_PAGES_BLOB;
      Object.assign(f.blobs, INTEGRATED_SOURCE_BLOBS);
      f.ciJobs[2].steps.push(...PRODUCER_STEPS.filter((name: string) => name !== 'Test artifact and workflow contracts').map((name: string) => ({ name, status: 'completed', conclusion: 'success' })));
      const integrated = { ...f.artifact, id: 790, name: 'pages-candidate-123-2', workflow_run: { ...f.artifact.workflow_run, id: 123 } };
      opts.pages = (path: string) => path.startsWith('actions/runs') ? [f.ciRun, f.producerRun] : [f.artifact, integrated];
      let selected: string[] = [];
      opts.qualify = async (args: string[]) => { selected = args; throw new Error('selected for test'); };
      await expect(candidateMain(['qualify', '--latest'], opts)).rejects.toThrow('selected for test');
      expect(selected.slice(1)).toEqual(['123', '2', '123', '2', '790']);
    } finally { f.cleanup(); }
  });
  it('collects the selected RQ1-A profile before actual two-run discovery and preflight', async () => {
    const { f, opts, preflights } = orchestrationFixture();
    try {
      Object.assign(f.blobs, {
        '.github/workflows/pages.yml': 'c0fad04adc0a77d29397c5c0d3a04f012d98a743',
        'scripts/retrieve-ci-artifact.mjs': '905c6894b1e499be54e9025001c0308073fedd45',
        'scripts/extract-pages-artifact.py': '716bdcc4e0f5ee7d74dbe68faf702672b9919914',
        ...INTEGRATED_SOURCE_BLOBS,
        [SEEDED_NAVIGATION_SPEC]: '5cf5f9bc73340259cb599c49d178ed6e3603a854',
        [PAGES_ARTIFACT_SPEC]: '5aeadf69264119bea346cc950b046b3e37bb367c',
        'package.json': '77fa4ffdc163dd2c66020b42350af128b1d90a61',
        'package-lock.json': 'c2c2b080d313809454c394ca3f4c2271443cc988',
        'scripts/local-ci/owners.json': '08ef650b35b5fa63501a6151e10e8904cc50a889',
        'scripts/ci-local.mjs': 'ce202075568c5ad01596810d5a2f5d0c6d52b5b4',
        'scripts/local-ci/reporting.mjs': '17f8e55ffab2ae1da58d9cae3cf3c3174c396936',
      });
      f.ciJobs[2].steps.push(...PRODUCER_STEPS.filter((name: string) => name !== 'Test artifact and workflow contracts').map((name: string) => ({ name, status: 'completed', conclusion: 'success' })));
      const result = await candidateMain(['qualify', '--source', f.source], opts);
      expect(result.selection).toMatchObject({ state: 'ELIGIBLE_FOR_PREFLIGHT', candidate: { policy: 'historical-two-run-v1' } });
      expect(result.result.candidate.status).toBe('RELEASE_PREFLIGHT_VERIFIED');
      expect(preflights()).toBe(1);
      for (const path of ['package-lock.json', 'scripts/local-ci/owners.json', 'scripts/ci-local.mjs', 'scripts/local-ci/reporting.mjs']) {
        expect(f.calls.filter((call: string[]) => call[0] === 'git' && call[1] === 'rev-parse' && call[2] === `${f.source}:${path}`).length).toBeGreaterThanOrEqual(2);
      }
    } finally { f.cleanup(); }
  });
  it('does not substitute an older source for an explicitly ineligible source', async () => {
    const { f, opts, preflights } = scopedFixture(false);
    try {
      const previousPages = opts.pages;
      opts.pages = (path: string) => previousPages(path).map((entry: { id: number }) => entry.id === 456 ? { ...entry, event: 'pull_request' } : entry);
      await expect(candidateMain(['qualify', '--source', f.source], opts)).rejects.toThrow('no-retained-candidate');
      expect(preflights()).toBe(0);
    } finally { f.cleanup(); }
  });
  it('treats unavailable relevant job evidence as unverified without fallback', async () => {
    const { f, opts, preflights, ghCalls } = scopedFixture(false);
    try {
      const previousGh = opts.gh;
      opts.gh = (...args: string[]) => {
        if (args.some((arg) => arg.includes('/456/attempts/1/jobs'))) throw new Error('jobs unavailable');
        return previousGh(...args);
      };
      await expect(candidateMain(['qualify', '--latest'], opts)).rejects.toThrow('candidate-evidence-unverified');
      expect(ghCalls.some((args) => args.some((arg) => arg.includes('/556/')))).toBe(false);
      expect(preflights()).toBe(0);
    } finally { f.cleanup(); }
  });
  it('rejects duplicate initial inventory before source evaluation', async () => {
    const { f, opts, gitCalls, preflights } = scopedFixture(false);
    try {
      opts.pages = (path: string) => path.startsWith('actions/runs') ? [f.ciRun, f.ciRun] : [f.artifact];
      await expect(candidateMain(['qualify', '--latest'], opts)).rejects.toThrow('pagination-duplicate-id');
      expect(gitCalls.some((args) => args.some((arg) => arg.includes(':')))).toBe(false);
      expect(preflights()).toBe(0);
    } finally { f.cleanup(); }
  });
  it('resolves an exact candidate through real metadata and real preflight without a build or push', async () => {
    const { f, opts, preflights } = orchestrationFixture();
    try {
      const result = await candidateMain(['qualify', '--source', f.source], opts);
      expect(result.selection).toMatchObject({ state: 'ELIGIBLE_FOR_PREFLIGHT', selectedSource: f.source, candidate: { artifactId: '789' } });
      expect(result.result.candidate.status).toBe('RELEASE_PREFLIGHT_VERIFIED');
      expect(preflights()).toBe(1);
      expect(f.calls.some((call: string[]) => call.includes('push') || call.includes('build'))).toBe(false);
    } finally { f.cleanup(); }
  });
  it('constructs a pinned qualification request without running preflight or qualification', async () => {
    const { f, opts, preflights } = orchestrationFixture();
    try {
      const result = await candidateMain(['request', '--source', f.source], opts);
      expect(result).toMatchObject({ status: 'QUALIFICATION_REQUEST', qualification: 'PENDING', deployment: 'NOT_DEPLOYED', selection: { selectedSource: f.source } });
      expect(result.command).toContain('qualified-artifact.yml');
      expect(result.command).toContain(`source_sha=${f.source}`);
      expect(result.command).toContain('artifact_id=789');
      const olderSummary = formatSummary({ ...result, selection: { ...result.selection, isMainTip: false, newerIneligible: [{ source: 'b'.repeat(40), reason: 'no-eligible-run-and-artifact' }] } });
      expect(olderSummary).toContain('Current main tip: NO');
      expect(olderSummary).toContain('no-eligible-run-and-artifact');
      expect(preflights()).toBe(0);
    } finally { f.cleanup(); }
  });
  it.each(['gate', 'preflight', 'qualification', 'api', 'git', 'main-moved'])('stops on %s without falling back', async (mode) => {
    const { f, opts, preflights } = orchestrationFixture();
    try {
      if (mode === 'gate') opts.gate = async () => { throw new Error('canonical tooling failure'); };
      if (mode === 'preflight') f.log = 'missing original pin';
      if (mode === 'qualification') opts.qualify = async (args: string[], { preflight }: { preflight: (a: string[]) => unknown }) => { preflight(args); throw new Error('qualification failed'); };
      if (mode === 'api') opts.gh = () => { throw new Error('API unavailable'); };
      if (mode === 'git') { const original = opts.git; opts.git = (...args: string[]) => { if (args.at(-1)?.includes('pages.yml')) throw new Error('git unavailable'); return original(...args); }; }
      if (mode === 'main-moved') f.finalMain = 'b'.repeat(40);
      await expect(candidateMain(['qualify', '--latest'], opts)).rejects.toThrow();
      expect(preflights()).toBe(mode === 'preflight' || mode === 'qualification' || mode === 'main-moved' ? 1 : 0);
    } finally { f.cleanup(); }
  });
});

describe('exact integrated Main selection', () => {
  function exact() {
    const f = preflightFixture({ integrated: true });
    Object.assign(f.blobs, INTEGRATED_SOURCE_BLOBS, {
      '.github/workflows/pages.yml': INTEGRATED_PAGES_BLOB,
    });
    const allowed = new Set([
      'actions/runs/123/attempts/2', 'actions/runs/123/attempts/2/jobs?per_page=100',
      'actions/artifacts/789', 'actions/artifacts/789/zip',
    ]);
    const seen: string[] = [];
    const command = (bin: string, args: string[], options: object) => {
      if (bin === 'gh') {
        const path = args.at(-1)?.replace(/^repos\/chau-hm\/view-camera-simulator\//, '') ?? '';
        const step = /^actions\/jobs\/882\/steps\/(11|14|15|16)\/logs$/.test(path);
        const expected = step ? ['api', '--allow-escape-sequences', '-H', 'X-GitHub-Api-Version: 2026-03-10'] : ['api'];
        if ((!allowed.has(path) && !step) || args.join(' ') !== [...expected, `repos/chau-hm/view-camera-simulator/${path}`].join(' ')) {
          throw Error(`forbidden request: ${path}`);
        }
        seen.push(path);
      }
      return f.command(bin, args, options);
    };
    return { f, seen, command, verify: () => runPreflight(f.args, { runCommand: command, tempRoot: f.root }) };
  }

  it('checks only one attempt, four numbered logs and one real archive, unlike legacy discovery', async () => {
    const { f, seen, verify, command } = exact();
    try {
      expect(verify()).toMatchObject({
        status: 'RELEASE_PREFLIGHT_VERIFIED', qualification: 'RELEASE_QUALIFICATION_PENDING',
        source: f.source, policy: 'main-ci-integrated-v1', identity: f.pin,
        producer: { runId: '123', attempt: 2 }, artifact: { id: '789', transportDigest: f.artifact.digest },
      });
      expect(new Set(seen).size).toBe(8);
      for (const path of ['actions/artifacts?per_page=100', 'actions/workflows/qualified-artifact.yml/dispatches']) {
        expect(() => command('gh', ['api', `repos/chau-hm/view-camera-simulator/${path}`], {})).toThrow('forbidden request');
      }
      await expect(candidateMain(['request', '--source', f.source], {
        git: (op: string) => op === 'ls-remote' ? `${f.main}\trefs/heads/main` : op === 'rev-list' ? `${f.main}\n${f.source}` : f.main,
        pages: (path: string) => command('gh', ['api', `repos/chau-hm/view-camera-simulator/${path}`], {}),
      })).rejects.toThrow('forbidden request: actions/runs?');
    } finally { f.cleanup(); }
  });

  it.each([
    ['wrong source', 'source commit unavailable'], ['equal payload, different manifest source', 'identity mismatch'],
    ['different artifact with same name', 'Untrusted'], ['different run', 'Untrusted'], ['different attempt', 'Untrusted'],
    ['mixed jobs', 'mismatched attempt'], ['partial attempt', 'mismatched attempt'],
    ['failed CI', 'failed'], ['skipped preview', 'failed'], ['expired', 'Untrusted'],
    ['no external pin', 'missing or inconsistent'], ['wrong digest', 'digest mismatch'],
    ['unreviewed profile', 'unreviewed integrated'], ['advanced main', 'changed during preflight'],
  ])('blocks %s without fallback', (failure, reason) => {
    const { f, verify } = exact();
    try {
      switch (failure) {
        case 'wrong source': f.args[0] = old; break;
        case 'equal payload, different manifest source':
          f.manifest.sourceCommit = old; f.saveManifest(); f.pack(); break;
        case 'different artifact with same name': f.artifact.id++; break;
        case 'different run': f.ciRun.id++; break;
        case 'different attempt': f.ciRun.run_attempt++; break;
        case 'mixed jobs': f.ciJobs[2].run_id++; break;
        case 'partial attempt': f.incompleteJobs = true; break;
        case 'failed CI': f.ciJobs[2].conclusion = 'failure'; break;
        case 'skipped preview': f.ciJobs[2].steps[11].conclusion = 'skipped'; break;
        case 'expired': f.artifact.expired = true; break;
        case 'no external pin': f.log = f.log.slice(f.log.indexOf('\n') + 1); break;
        case 'wrong digest': f.artifact.digest = `sha256:${'0'.repeat(64)}`; break;
        case 'unreviewed profile': f.blobs['package.json'] = old; break;
        case 'advanced main': f.finalMain = 'd'.repeat(40); break;
      }
      expect(verify).toThrow(reason);
    } finally { f.cleanup(); }
  });
});
