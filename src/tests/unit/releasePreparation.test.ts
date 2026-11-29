import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
// @ts-expect-error JavaScript dependency without declarations
import { load } from 'js-yaml';
// @ts-expect-error JavaScript test fixture
import { fixture } from './helpers/releasePreflightFixture.mjs';
// @ts-expect-error JavaScript helper
import { runPreflight } from '../../../scripts/release-artifact-preflight.mjs';
// @ts-expect-error JavaScript helper
import { prepare, finalize } from '../../../scripts/release-preparation.mjs';
// @ts-expect-error JavaScript helper
import { dispatchRequest } from '../../../scripts/release-preparation-request.mjs';

const originalEnv = { ...process.env };
afterEach(() => { process.env = { ...originalEnv }; });
const digest = (v: Buffer) => createHash('sha256').update(v).digest('hex');
function setup() {
  const f = fixture();
  process.env.GITHUB_RUN_ID = '34'; process.env.GITHUB_RUN_ATTEMPT = '1'; process.env.GITHUB_SHA = f.main;
  const preflight = (ids: string[]) => runPreflight(ids, { runCommand: f.command, tempRoot: f.root });
  const download = () => f.archive;
  const qualify = async (_ids: string[], options: { preflight: () => unknown }) => ({ status: 'RELEASE_HISTORICALLY_QUALIFIED', historicalDecision: 'QUALIFIED_WITH_LEGACY_ARCHIVAL', deploymentAuthorization: 'NOT_GRANTED', deployment: 'NOT_DEPLOYED', candidate: await options.preflight(), qualification: { validators: [{ exitCode: 0 }], sourceFetches: [{ exitCode: 0 }], coverage: { unresolvedPaths: [] } }, ordinaryCiReruns: 0, pagesArtifactBuilds: 0 });
  return { f, preflight, download, qualify };
}
function archivePackage(f: ReturnType<typeof fixture>, stage: string, payload = join(stage, "candidate/payload")) {
  const tar = join(f.root, 'action.tar'), zip = join(f.root, 'action.zip');
  execFileSync('tar', ['-cf', tar, '-C', payload, '.'], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
  execFileSync('python3', ['-c', 'import sys,zipfile\nwith zipfile.ZipFile(sys.argv[1],"w") as z: z.write(sys.argv[2],"artifact.tar")', zip, tar]);
  const bytes = readFileSync(zip);
  return { bytes, metadata: { id: 55, name: 'pages-d1-34-1', expired: false, size_in_bytes: bytes.length, digest: `sha256:${digest(bytes)}`, created_at: '2026-01-01T00:00:00Z', expires_at: '2099-01-01T00:00:00Z', workflow_run: { id: 34, head_sha: f.main, head_branch: 'main', repository_id: 1283640696, head_repository_id: 1283640696 } } };
}
describe('non-publishing release preparation', () => {
  it('uses real trusted preflight, actual nested archives, and preserves hidden content', async () => {
    const { f, preflight, download, qualify } = setup();
    try {
      const result = await prepare(f.args, { preflight, download, qualify, tempRoot: f.root });
      const action = archivePackage(f, result.stage);
      const output = await finalize(result.stage, result.pinHash, result.reportHash, '55', { readApi: () => action.metadata, download: () => action.bytes });
      expect(output.record).toMatchObject({ status: 'RELEASE_PREPARATION_VERIFIED', originalIdentity: f.pin, pagesPackage: { id: '55', payload: { contentDigest: f.pin.contentDigest, fileCount: 4 } }, applicationBuilds: 0, deployment: 'NOT_DEPLOYED' });
      expect(existsSync(join(result.stage, 'candidate'))).toBe(false);
      expect(readdirSync(join(result.stage, 'reports')).sort()).toEqual(['manifest.json', 'preparation.json', 'qualification.json', 'summary.md', 'validation.json']);
      expect(f.calls.some((call: string[]) => call.includes('build') || call.includes('push'))).toBe(false);
    } finally { f.cleanup(); }
  });
  it.each(['transport', 'qualification', 'payload', 'pin', 'package-id', 'package-transport', 'package-missing', 'report-generation'])('fails closed on %s', async (mode) => {
    const { f, preflight, download, qualify } = setup();
    try {
      if (mode === 'transport') {
        await expect(prepare(f.args, { preflight, download: () => Buffer.from('bad'), qualify, tempRoot: f.root })).rejects.toThrow('transport');
        expect(readdirSync(f.root).filter((name: string) => name.startsWith('vcs-release-d1-'))).toEqual([]);
        return;
      }
      if (mode === 'qualification') {
        await expect(prepare(f.args, { preflight, download, qualify: () => { throw Error('qualification failed'); }, tempRoot: f.root })).rejects.toThrow('qualification failed');
        expect(readdirSync(f.root).filter((name: string) => name.startsWith('vcs-release-d1-'))).toEqual([]);
        return;
      }
      const result = await prepare(f.args, { preflight, download, qualify, tempRoot: f.root });
      const action = archivePackage(f, result.stage);
      if (mode === 'payload') writeFileSync(join(result.stage, 'candidate/payload/index.html'), 'changed');
      if (mode === 'pin') writeFileSync(join(result.stage, 'pin.json'), '{}');
      if (mode === 'package-id') action.metadata.workflow_run.id = 35;
      if (mode === 'package-transport') action.metadata.digest = `sha256:${'0'.repeat(64)}`;
      if (mode === 'report-generation') writeFileSync(join(result.stage, 'reports'), 'not a directory');
      await expect(finalize(result.stage, result.pinHash, result.reportHash, '55', { readApi: () => action.metadata, download: () => { if (mode === 'package-missing') throw Error('artifact unavailable'); return action.bytes; } })).rejects.toThrow();
      expect(existsSync(join(result.stage, 'reports/preparation.json'))).toBe(false);
    } finally { f.cleanup(); }
  });
  it.each(['missing-hidden', 'unexpected', 'altered', 'fallback'])('rejects an actual packaged payload with %s', async (mode) => {
    const { f, preflight, download, qualify } = setup();
    try {
      const result = await prepare(f.args, { preflight, download, qualify, tempRoot: f.root });
      const alternate = join(f.root, 'alternate');
      cpSync(join(result.stage, 'candidate/payload'), alternate, { recursive: true });
      if (mode === 'missing-hidden') unlinkSync(join(alternate, '.nojekyll'));
      if (mode === 'unexpected') writeFileSync(join(alternate, 'extra'), 'x');
      if (mode === 'altered') writeFileSync(join(alternate, '.well-known/test'), 'change');
      if (mode === 'fallback') writeFileSync(join(alternate, '404.html'), 'other');
      const action = archivePackage(f, result.stage, alternate);
      await expect(finalize(result.stage, result.pinHash, result.reportHash, '55', { readApi: () => action.metadata, download: () => action.bytes })).rejects.toThrow();
      expect(existsSync(join(result.stage, 'reports/preparation.json'))).toBe(false);
    } finally { f.cleanup(); }
  });
  it('rejects mutation of staged payload during qualification and removes staging', async () => {
    const { f, preflight, download } = setup();
    try {
      const qualify = async () => {
        const stage = readdirSync(f.root).find((name: string) => name.startsWith('vcs-release-d1-'))!;
        writeFileSync(join(f.root, stage, 'candidate/payload/index.html'), 'tampered');
        throw Error('validator failed');
      };
      await expect(prepare(f.args, { preflight, download, qualify, tempRoot: f.root })).rejects.toThrow('validator failed');
      expect(readdirSync(f.root).filter((name: string) => name.startsWith('vcs-release-d1-'))).toEqual([]);
    } finally { f.cleanup(); }
  });
  it('generates an exact candidate request without treating the report as authority', () => {
    const { f } = setup();
    try {
      const selected = { source: f.source, ciId: '123', ciAttempt: '2', producerId: '456', producerAttempt: '1', artifactId: '789' };
      const report = { selection: { state: 'ELIGIBLE_FOR_PREFLIGHT', candidate: selected }, result: { status: 'RELEASE_HISTORICALLY_QUALIFIED', deployment: 'NOT_DEPLOYED', deploymentAuthorization: 'NOT_GRANTED', candidate: { status: 'RELEASE_PREFLIGHT_VERIFIED', source: f.source, ci: { runId: '123', attempt: 2 }, producer: { runId: '456', attempt: 1 }, artifact: { id: '789' } } } };
      expect(dispatchRequest(report)).toContain('artifact_id=789');
      report.result.candidate.artifact.id = '790';
      expect(() => dispatchRequest(report)).toThrow('identity-mismatch');
    } finally { f.cleanup(); }
  });
  it.each([
    ['wrong repository', { GITHUB_REPOSITORY: 'other/repo', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main' }],
    ['pull request', { GITHUB_REPOSITORY: 'chau-hm/view-camera-simulator', GITHUB_EVENT_NAME: 'pull_request', GITHUB_REF: 'refs/heads/main' }],
    ['feature ref', { GITHUB_REPOSITORY: 'chau-hm/view-camera-simulator', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/feature' }],
  ])('rejects %s invocation before executing the pipeline', (_name, env) => {
    const result = spawnSync(process.execPath, ['scripts/release-preparation.mjs', 'prepare'], { encoding: 'utf8', env: { ...process.env, ...env } });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('untrusted-preparation-invocation');
  });
  it('rejects unsafe, duplicate and linked tar entries before writing', () => {
    const f = fixture();
    try {
      for (const kind of ['traversal', 'absolute', 'symlink', 'hardlink', 'duplicate', 'collision', 'unexpected', 'oversize']) {
        const tar = join(f.root, `${kind}.tar`), dest = join(f.root, `extract-${kind}`);
        execFileSync('python3', ['-c', `import io,sys,tarfile\np,k=sys.argv[1:]\nwith tarfile.open(p,'w') as t:\n n={'traversal':'./../escape','absolute':'/escape','symlink':'./index.html','hardlink':'./index.html','duplicate':'./index.html','collision':'./INDEX.html','unexpected':'./extra','oversize':'./index.html'}[k]\n x=tarfile.TarInfo(n); x.size=6 if k=='oversize' else 5\n if k in ('symlink','hardlink'): x.type=tarfile.SYMTYPE if k=='symlink' else tarfile.LNKTYPE; x.linkname='404.html'; x.size=0\n t.addfile(x,io.BytesIO(b'hello!') if x.size else None)\n if k=='duplicate': t.addfile(x,io.BytesIO(b'hello'))`, tar, kind]);
        const result = spawnSync('python3', ['scripts/release-pages-inspect.py', tar, join(f.candidate, 'manifest.json'), dest]);
        expect(result.status, kind).not.toBe(0);
        expect(existsSync(dest), kind).toBe(false);
      }
    } finally { f.cleanup(); }
  });
  it('rejects portable manifest collisions and excessive expansion before extracting', () => {
    const f = fixture();
    try {
      const tar = join(f.root, 'empty.tar');
      execFileSync('python3', ['-c', 'import sys,tarfile; tarfile.open(sys.argv[1],"w").close()', tar]);
      for (const files of [[{ path: 'a', size: 0 }, { path: 'A', size: 0 }], [{ path: 'Foo/a', size: 0 }, { path: 'foo/b', size: 0 }], [{ path: 'é/a', size: 0 }, { path: 'e\u0301/b', size: 0 }], [{ path: 'large', size: 512 * 1024 * 1024 + 1 }]]) {
        const manifest = join(f.root, `manifest-${files.length}.json`);
        writeFileSync(manifest, JSON.stringify({ files }));
        const destination = join(f.root, `output-${files.length}`);
        const result = spawnSync('python3', ['scripts/release-pages-inspect.py', tar, manifest, destination]);
        expect(result.status).not.toBe(0);
        expect(existsSync(destination)).toBe(false);
      }
    } finally { f.cleanup(); }
  });
  it('loads the pinned artifact helper only after the canonical CLI gate', () => {
    const script = readFileSync('scripts/release-preparation.mjs', 'utf8');
    expect(script).not.toMatch(/^import .*from ['"]\.\/pages-artifact/m);
    expect(script).not.toMatch(/^import .*from ['"]\.\/release-artifact-preflight/m);
    const entry = script.slice(script.indexOf('if (process.argv[1]'));
    expect(entry.indexOf('await verifyReleaseBContract()')).toBeLessThan(entry.indexOf('await prepare('));
    expect(entry.indexOf('await verifyReleaseBContract()')).toBeLessThan(entry.indexOf('await finalize('));
    expect(entry.indexOf('await verifyReleaseBContract()')).toBeLessThan(entry.indexOf("await import('./release-artifact-preflight.mjs')"));
  });
  it('normalizes only the two exact hosted HTTPS origins in a real Git checkout', () => {
    const workflow = load(readFileSync('.github/workflows/release-preparation.yml', 'utf8')) as { jobs: { prepare: { steps: Array<{ name?: string; run?: string }> } } };
    const script = workflow.jobs.prepare.steps.find((step) => step.name === 'Validate and normalize canonical origin')?.run;
    expect(script).toBeTruthy();
    const root = mkdtempSync(join(tmpdir(), 'vcs-origin-test-'));
    try {
      execFileSync('git', ['init', '-q', root]);
      const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
      const run = () => spawnSync('bash', ['-c', script!], { cwd: root, encoding: 'utf8' });
      expect(run().status).not.toBe(0);
      git('remote', 'add', 'origin', 'https://github.com/chau-hm/view-camera-simulator');
      expect(run().status).toBe(0);
      expect(git('remote', 'get-url', 'origin')).toBe('https://github.com/chau-hm/view-camera-simulator.git');
      for (const file of ['scripts/release-artifact-preflight.mjs', 'scripts/release-artifact-qualify.mjs']) expect(readFileSync(file, 'utf8')).toContain(git('remote', 'get-url', 'origin'));
      const f = fixture();
      try {
        f.remote = git('remote', 'get-url', 'origin');
        expect(runPreflight(f.args, { runCommand: f.command, tempRoot: f.root }).status).toBe('RELEASE_PREFLIGHT_VERIFIED');
      } finally { f.cleanup(); }
      expect(run().status).toBe(0);
      for (const remote of ['https://github.com/chau-hm/other.git', 'https://github.com/other/view-camera-simulator.git', 'https://github.com.evil.test/chau-hm/view-camera-simulator', 'http://github.com/chau-hm/view-camera-simulator', 'https://user:pass@github.com/chau-hm/view-camera-simulator', 'https://github.com/chau-hm/view-camera-simulator/extra', 'git@github.com:chau-hm/view-camera-simulator.git']) {
        git('remote', 'set-url', 'origin', remote);
        expect(run().status, remote).not.toBe(0);
        expect(git('remote', 'get-url', 'origin')).toBe(remote);
      }
      const failed = spawnSync('/bin/bash', ['-c', script!], { cwd: root, encoding: 'utf8', env: { ...process.env, PATH: '/nonexistent' } });
      expect(failed.status).not.toBe(0);
      expect(git('remote', 'get-url', 'origin')).toBe('git@github.com:chau-hm/view-camera-simulator.git');
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
  it('keeps the workflow manually triggered, read-only and non-publishing', () => {
    const workflow = load(readFileSync('.github/workflows/release-preparation.yml', 'utf8')) as { on: Record<string, unknown>; permissions: Record<string, string>; jobs: { prepare: { environment?: unknown; steps: Array<{ name?: string; uses?: string; env?: Record<string, string> }> } } };
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
    expect(workflow.permissions).toEqual({ actions: 'read', contents: 'read' });
    const job = workflow.jobs.prepare;
    expect(job.environment).toBeUndefined();
    const steps = job.steps;
    expect(steps.map((step) => step.uses).filter(Boolean)).toContain('actions/upload-pages-artifact@v3');
    expect(steps.some((step) => /deploy-pages|release-action/.test(step.uses ?? ''))).toBe(false);
    const names = steps.map((step) => step.name);
    expect(steps.findIndex((step) => step.uses === 'actions/checkout@v4')).toBeLessThan(names.indexOf('Validate and normalize canonical origin'));
    expect(names.indexOf('Validate and normalize canonical origin')).toBeLessThan(names.indexOf('Qualify and retain verified candidate'));
    expect(names.indexOf('Qualify and retain verified candidate')).toBeLessThan(names.indexOf('Upload actual Pages package'));
    expect(names.indexOf('Upload actual Pages package')).toBeLessThan(names.indexOf('Retrieve and verify actual Pages package'));
    expect(names.indexOf('Retrieve and verify actual Pages package')).toBeLessThan(names.indexOf('Retain preparation evidence'));
    expect(steps.find((step) => step.name === 'Retrieve and verify actual Pages package')?.env?.PAGES_ARTIFACT_ID).toBe('${{ steps.pages.outputs.artifact_id }}');
  });
});
