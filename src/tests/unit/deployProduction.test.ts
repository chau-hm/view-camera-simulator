import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
// @ts-expect-error JavaScript module has no declaration
import { orchestrate, findQualified, parseDispatchResult, validateChild, assertExpiredQualificationsUnrelated, waitFor } from '../../../scripts/deploy-production.mjs';
// @ts-expect-error JavaScript module has no declaration
import { verifyQualificationPin, verifyReleasePin } from '../../../scripts/retained-release-workflow.mjs';

const main = 'a'.repeat(40), old = 'b'.repeat(40), tree = 'c'.repeat(40), digest = 'd'.repeat(64), archive = 'e'.repeat(64), record = 'f'.repeat(64);
function fixture(source = main) {
  const tag = `vcs-${source}`;
  const descriptor = { source, tree, recordSha256: record, contentDigest: digest, archiveSha256: archive, issuerRun: '11', issuerAttempt: '1', qualifiedArtifactId: '22', retention: { runId: '32', attempt: '1' } };
  const retained = { status: 'RETAINED_RELEASE_VERIFIED', tag, releaseId: '33', tagObjectId: '1'.repeat(40), descriptorAssetId: '34', archiveAssetId: '35', descriptorSha256: '2'.repeat(64), archiveSha256: archive, descriptor };
  const qualified = { issuerRun: '11', issuerAttempt: 1, artifactId: '22', recordSha256: record, contentDigest: digest, tree };
  const calls: string[] = [];
  const notes: string[] = [];
  let existing: typeof retained | null = retained;
  let q: typeof qualified | null = qualified;
  let selected = { runId: '11', attempt: '1', artifactId: '22' };
  const ops = {
    note: (text: string) => { notes.push(text); }, highlight: (text: string) => { notes.push(text); }, checkMain: () => { calls.push('main'); },
    retained: () => { calls.push('retained'); return existing; },
    qualified: () => { calls.push('qualified'); return q; },
    candidate: (s: string) => { calls.push('candidate'); return { selection: { state: 'ELIGIBLE_FOR_PREFLIGHT', candidate: { source: s, artifactId: '1', ciId: '2', ciAttempt: '1', producerId: '2', producerAttempt: '1', sourceTree: tree, transportDigest: `sha256:${digest}`, transportSize: 100 } } }; },
    verifyQualified: (selection = { runId: '11', attempt: '1', artifactId: '22' }) => { calls.push('verify'); selected = selection; return { descriptor: { ...descriptor, issuerRun: selection.runId, issuerAttempt: selection.attempt, qualifiedArtifactId: selection.artifactId }, content: { candidate: { id: '1', transportDigest: `sha256:${digest}`, transportSize: 100 }, ci: { runId: '2', attempt: 1 }, producer: { runId: '2', attempt: 1 } } }; },
    dispatch: (wf: string) => { calls.push(`dispatch:${wf}`); if (wf === 'qualified-artifact.yml') return '31'; if (!existing) { descriptor.issuerRun = selected.runId; descriptor.issuerAttempt = selected.attempt; descriptor.qualifiedArtifactId = selected.artifactId; existing = retained; return '32'; } return '33'; },
    waitFor: (run: string) => { calls.push(`wait:${run}`); return { run: { status: 'in_progress' }, jobs: [{ name: `Publish ${tag} / ${digest}`, status: 'waiting' }] }; }, issuerArtifact: () => '22',
    preparedPackage: () => { calls.push('package'); return { id: '44', digest: `sha256:${digest}` }; },
  };
  return { descriptor, retained, qualified, calls, notes, ops, clearRelease: () => { existing = null; }, clearQualification: () => { q = null; } };
}
const request = { mode: 'latest', version: '', main, plan: false };

describe('production release orchestration', () => {
  it('reuses an exact retained release without qualification or retention', async () => {
    const f = fixture(); const result = await orchestrate(request, f.ops);
    expect(result.status).toBe('RETAINED_RELEASE_READY_FOR_PREPARATION');
    expect(result.release).toMatchObject({ tag: f.retained.tag, source: main, tree, contentDigest: digest });
    expect(f.calls).toEqual(['retained', 'main']);
    expect(result.deployment).toBe('NOT_DEPLOYED');
  });
  it('does not hand off a release after canonical main moves', async () => {
    const f = fixture();
    f.ops.checkMain = () => { throw Error('CANONICAL_MAIN_MOVED_RETRY'); };
    await expect(orchestrate(request, f.ops)).rejects.toThrow('CANONICAL_MAIN_MOVED_RETRY');
    expect(f.calls).toEqual(['retained']);
  });
  it('plans without dispatch and resolves latest only once', async () => {
    const f = fixture(); const result = await orchestrate({ ...request, plan: true }, f.ops);
    expect(result.status).toBe('PLAN_RELEASE_VERIFIED'); expect(f.calls).toEqual(['retained']);
  });
  it('retains an exact existing qualification once', async () => {
    const f = fixture(); f.clearRelease(); const r = await orchestrate(request, f.ops);
    expect(r.status).toBe('RETAINED_RELEASE_READY_FOR_PREPARATION');
    expect(f.calls).toContain('qualified'); expect(f.calls).not.toContain('dispatch:qualified-artifact.yml');
    expect(f.calls.filter((x) => x === 'dispatch:retained-release.yml')).toHaveLength(1);
  });
  it('recovers qualified inventory before issuing exactly one retention dispatch', async () => {
    const f = fixture(); f.clearRelease();
    const url = 'https://api.github.com/repos/chau-hm/view-camera-simulator/actions/artifacts/22';
    const a = { id: 22, name: 'qualified-pages-11-1', expired: false, url, archive_download_url: `${url}/zip`, digest: `sha256:${archive}`, size_in_bytes: 100,
      workflow_run: { id: 11, head_sha: main, head_branch: 'main', repository_id: 1283640696, head_repository_id: 1283640696 } };
    const pages = [{ total_count: 1, artifacts: [] }, { total_count: 1, artifacts: [a] }];
    const identity = { source: main, ...f.qualified };
    let time = 0;
    const qualified = (source: string) => findQualified(source, {
      read: () => pages.shift(), now: () => time, pause: (ms: number) => { time += ms; }, log: () => {}, readHistory: () => [main],
      inspect: () => ({ ...identity, status: 'QUALIFIED_ARTIFACT_DISCOVERED' }), verify: () => ({ ...identity, status: 'QUALIFIED_ARTIFACT_VERIFIED' }),
    });
    const r = await orchestrate(request, { ...f.ops, qualified });
    expect(r.status).toBe('RETAINED_RELEASE_READY_FOR_PREPARATION');
    expect(time).toBe(2000); expect(pages).toHaveLength(0);
    expect(f.calls.filter(x => x.startsWith('dispatch:'))).toEqual(['dispatch:retained-release.yml']);
    expect(f.calls).not.toContain('candidate');
  });
  it('qualifies and retains a validated exact candidate once', async () => {
    const f = fixture(); f.clearRelease(); f.clearQualification(); const r = await orchestrate(request, f.ops);
    expect(r.status).toBe('RETAINED_RELEASE_READY_FOR_PREPARATION'); expect(f.calls.filter((x) => x === 'dispatch:qualified-artifact.yml')).toHaveLength(1);
  });
  it('does not qualify or deploy if latest source has no candidate', async () => {
    const f = fixture(); f.clearRelease(); f.clearQualification(); f.ops.candidate = () => { throw Error('candidate-unavailable'); };
    await expect(orchestrate(request, f.ops)).rejects.toThrow('candidate-unavailable'); expect(f.calls.some((x) => x.startsWith('dispatch:'))).toBe(false);
  });
  it('rejects an older substitute and an invalidated release without dispatch', async () => {
    const f = fixture(); f.clearRelease(); f.clearQualification(); const candidate = f.ops.candidate;
    f.ops.candidate = () => candidate(old);
    await expect(orchestrate(request, f.ops)).rejects.toThrow('exact-source-candidate-unavailable');
    const g = fixture(); g.ops.retained = () => { throw Error('retained-record-invalidated'); };
    await expect(orchestrate(request, g.ops)).rejects.toThrow('invalidated');
    expect([...f.calls, ...g.calls].some((x) => x.startsWith('dispatch:'))).toBe(false);
  });
  it('honours explicit older source and existing tag', async () => {
    for (const [mode, version] of [['source', old], ['release', `vcs-${old}`]]) {
      const f = fixture(old); const r = await orchestrate({ mode, version, main, plan: true }, f.ops);
      expect(r.source).toBe(old); expect(r.status).toBe('PLAN_RELEASE_VERIFIED');
    }
  });
  it('fails closed on a changed qualification or release identity', async () => {
    const f = fixture(); f.clearRelease(); const original = f.ops.verifyQualified(); f.ops.verifyQualified = () => ({ ...original, descriptor: { ...f.descriptor, recordSha256: '0'.repeat(64) } });
    await expect(orchestrate(request, f.ops)).rejects.toThrow('qualified-selection-changed');
    const pin = { issuerRun: '11', issuerAttempt: '1', artifactId: '22', source: main, tree, recordSha256: record, contentDigest: digest, archiveSha256: archive };
    verifyQualificationPin(pin, f.descriptor);
    expect(() => verifyQualificationPin({ ...pin, artifactId: '23' }, f.descriptor)).toThrow('qualification-pin-mismatch');
    const rp = { tag: f.retained.tag, releaseId: '33', tagObjectId: f.retained.tagObjectId, descriptorAssetId: '34', archiveAssetId: '35', descriptorSha256: f.retained.descriptorSha256, archiveSha256: archive, source: main, tree, recordSha256: record, contentDigest: digest };
    verifyReleasePin(rp, f.retained); expect(() => verifyReleasePin({ ...rp, archiveSha256: '0'.repeat(64) }, f.retained)).toThrow('release-pin-mismatch');
  });
  it('does not advance after uncertain dispatch or failed child', async () => {
    const f = fixture(); f.clearRelease(); f.clearQualification();
    f.ops.dispatch = () => { throw Error('CHILD_DISPATCH_OUTCOME_UNCERTAIN'); };
    await expect(orchestrate(request, f.ops)).rejects.toThrow('CHILD_DISPATCH_OUTCOME_UNCERTAIN');
    const g = fixture(); g.clearRelease(); g.ops.waitFor = () => { throw Error('CHILD_WORKFLOW_FAILED'); };
    await expect(orchestrate(request, g.ops)).rejects.toThrow('CHILD_WORKFLOW_FAILED'); expect(g.calls).not.toContain('package');
  });
  it('rejects a different qualified candidate after the child succeeds', async () => {
    const f = fixture(); f.clearRelease(); f.clearQualification(); const original = f.ops.verifyQualified;
    f.ops.verifyQualified = (selection) => { const result = original(selection); return { ...result, content: { ...result.content, candidate: { ...result.content.candidate, id: '999' } } }; };
    await expect(orchestrate(request, f.ops)).rejects.toThrow('qualified-candidate-identity-mismatch');
    expect(f.calls).not.toContain('dispatch:retained-release.yml');
  });
  it('limits retention step re-observation to the newly dispatched child', async () => {
    const f = fixture();
    f.clearRelease();
    const readRetained = f.ops.retained;
    const scopes: unknown[] = [];
    const retained = (tag: string, freshRetention?: { runId: string; source: string }) => {
      scopes.push({ tag, freshRetention });
      if (freshRetention) throw Error('release-evidence-unavailable:retention');
      return readRetained();
    };
    await expect(orchestrate(request, { ...f.ops, retained })).rejects.toThrow('release-evidence-unavailable:retention');
    expect(scopes).toEqual([
      { tag: f.retained.tag, freshRetention: undefined },
      { tag: f.retained.tag, freshRetention: { runId: '32', source: main } },
    ]);
    expect(f.calls.filter((call) => call.startsWith('dispatch:'))).toEqual(['dispatch:retained-release.yml']);
  });

  it('stops after exactly one retention dispatch when its run identity is incomplete', async () => {
    const f = fixture(); f.clearRelease();
    const readPaths: string[] = [];
    const waitForChild = (id: string, workflow: string, revision: string, dispatchedAt: number) => waitFor(id, workflow, revision, {
      dispatchedAt, now: () => dispatchedAt + 274, pause: async () => { throw Error('unexpected retry'); },
      readApi: (path: string) => {
        readPaths.push(path);
        return { id: 32, run_attempt: 1, path: '.github/workflows/retained-release.yml', event: 'workflow_dispatch', head_branch: 'main', head_sha: revision, repository: { full_name: 'chau-hm/view-camera-simulator' }, workflow_id: 55 };
      },
    });
    await expect(orchestrate(request, { ...f.ops, waitFor: waitForChild })).rejects.toThrow(
      `child-run-identity-mismatch:head-repository:missing:run=32:attempt=1:workflow=retained-release.yml:source=${main}:observations=1:elapsed_ms=274`,
    );
    expect(readPaths).toEqual(['actions/runs/32/attempts/1']);
    expect(f.calls).toEqual(['retained', 'qualified', 'verify', 'main', 'dispatch:retained-release.yml']);
  });

  it('does not dispatch when planning a qualification or retention', async () => {
    const f = fixture(); f.clearRelease(); expect((await orchestrate({ ...request, plan: true }, f.ops)).status).toBe('PLAN_RETENTION_REQUIRED');
    const g = fixture(); g.clearRelease(); g.clearQualification(); expect((await orchestrate({ ...request, plan: true }, g.ops)).status).toBe('PLAN_QUALIFICATION_REQUIRED');
    expect([...f.calls, ...g.calls].some((x) => x.startsWith('dispatch:'))).toBe(false);
  });
  it('classifies expired issuers using authenticated run evidence and actual first-parent Git history', async () => {
    const issuer = '4a3690929ada22e7c9d71d600456552e52ab451b';
    const selected = '95743abeb325cb09ae24fbc77f6619ec4b837245';
    const olderApplication = 'b378977a5eb60702e60c49b649b7c02f6b083801';
    const history = execFileSync('git', ['rev-list', '--first-parent', selected], { encoding: 'utf8' }).trim().split('\n');
    const issuerHistory = (revision: string) => execFileSync('git', ['rev-list', '--first-parent', revision], { encoding: 'utf8' }).trim().split('\n');
    const issuerWorkflowExists = (revision: string) => /^[a-f0-9]{40}$/.test(execFileSync('git', ['rev-parse', `${revision}:.github/workflows/qualified-artifact.yml`], { encoding: 'utf8' }).trim());
    const repo = 'chau-hm/view-camera-simulator', path = '.github/workflows/qualified-artifact.yml';
    const run = { id: 123, run_attempt: 1, path, event: 'workflow_dispatch', head_branch: 'main', head_sha: issuer, status: 'completed', conclusion: 'success', workflow_id: 44, repository: { full_name: repo }, head_repository: { full_name: repo } };
    const names = ['Require canonical manual invocation', 'Validate and normalize origin', 'Qualify exact candidate', 'Retain qualified candidate and evidence', 'Clean qualification staging'];
    const job = { id: 55, name: 'qualify', run_id: 123, run_attempt: 1, head_sha: issuer, status: 'completed', conclusion: 'success', steps: names.map((name, i) => ({ name, number: i + 1, status: 'completed', conclusion: 'success' })) };
    const artifact = { id: 99, name: 'qualified-pages-123-1', expired: true, workflow_run: { id: 123, head_branch: 'main', head_sha: issuer, repository_id: 1283640696, head_repository_id: 1283640696 } };
    const readApi = (endpoint: string) => endpoint.includes('/jobs?') ? { total_count: 1, jobs: [endpoint.includes('/124/') ? { ...job, id: 56, run_id: 124 } : job] } : endpoint.startsWith('actions/workflows/') ? { id: 44, path } : endpoint.includes('/124/') ? { ...run, id: 124 } : run;
    const options = { history, issuerHistory, issuerWorkflowExists, readApi };
    expect(() => assertExpiredQualificationsUnrelated([{ artifacts: [artifact] }], selected, options)).not.toThrow();
    const second = { ...artifact, id: 100, name: 'qualified-pages-124-1', workflow_run: { ...artifact.workflow_run, id: 124 } };
    expect(() => assertExpiredQualificationsUnrelated([{ artifacts: [artifact, second] }], selected, options)).not.toThrow();
    expect(() => assertExpiredQualificationsUnrelated([{ artifacts: [artifact] }], olderApplication, options)).toThrow(`source=${olderApplication}:artifact=99:issuer_run=123:attempt=1:reason=selected-source-was-eligible-at-issuer:NOT_DEPLOYED`);
    // The issuer is a tooling revision; an older application source also could have been qualified by it.
    expect(olderApplication).not.toBe(issuer);
    expect(() => assertExpiredQualificationsUnrelated([{ artifacts: [artifact] }], issuer, options)).toThrow('selected-source-was-eligible-at-issuer');
    const f = fixture(selected); f.clearRelease(); f.clearQualification();
    f.ops.qualified = () => { assertExpiredQualificationsUnrelated([{ artifacts: [artifact] }], selected, options); return null; };
    expect((await orchestrate({ mode: 'latest', version: '', main: selected, plan: true }, f.ops)).status).toBe('PLAN_QUALIFICATION_REQUIRED');
    expect(f.calls.some((call) => call.startsWith('dispatch:'))).toBe(false);
    for (const broken of [{ ...artifact, workflow_run: { ...artifact.workflow_run, id: 124 } }, { ...artifact, workflow_run: { ...artifact.workflow_run, head_sha: '0'.repeat(40) } }, { ...artifact, workflow_run: undefined }]) expect(() => assertExpiredQualificationsUnrelated([{ artifacts: [broken] }], selected, options)).toThrow('qualified-expired-evidence-unresolved');
    expect(() => assertExpiredQualificationsUnrelated([{ artifacts: [artifact] }], selected, { ...options, readApi: () => { throw Error('unavailable'); } })).toThrow('issuer-evidence-or-history-unavailable');
    expect(() => assertExpiredQualificationsUnrelated([{ artifacts: [artifact] }], selected, { ...options, issuerHistory: () => { throw Error('missing object'); } })).toThrow('issuer-evidence-or-history-unavailable');
    run.run_attempt = 2;
    expect(() => assertExpiredQualificationsUnrelated([{ artifacts: [artifact] }], selected, options)).toThrow('issuer-evidence-or-history-unavailable');
    run.run_attempt = 1; run.path = '.github/workflows/other.yml';
    expect(() => assertExpiredQualificationsUnrelated([{ artifacts: [artifact] }], selected, options)).toThrow('issuer-evidence-or-history-unavailable');
    run.path = path;
    job.steps[2].conclusion = 'failure';
    expect(() => assertExpiredQualificationsUnrelated([{ artifacts: [artifact] }], selected, options)).toThrow('issuer-evidence-or-history-unavailable');
  });
  it('requires the exact returned child run, workflow, attempt and job inventory', () => {
    const repository = { full_name: 'chau-hm/view-camera-simulator' };
    const path = '.github/workflows/qualified-artifact.yml';
    const run = { id: 31, run_attempt: 1, path, event: 'workflow_dispatch', head_branch: 'main', head_sha: main, repository, head_repository: repository, workflow_id: 44 };
    const wf = { id: 44, path };
    const inv = { total_count: 1, jobs: [{ id: 55, run_id: 31, run_attempt: 1, head_sha: main }] };
    const response = { workflow_run_id: 31, html_url: 'https://github.com/chau-hm/view-camera-simulator/actions/runs/31', run_url: 'https://api.github.com/repos/chau-hm/view-camera-simulator/actions/runs/31' };
    expect(parseDispatchResult(response, 'qualified-artifact.yml')).toBe('31');
    expect(() => parseDispatchResult({ ...response, run_url: response.run_url.replace('/31', '/32') }, 'qualified-artifact.yml')).toThrow('UNCERTAIN');
    expect(validateChild('31', 'qualified-artifact.yml', main, run, wf, inv).jobs).toHaveLength(1);
    for (const changed of [{ ...run, id: 32 }, { ...run, run_attempt: 2 }, { ...run, head_sha: old }, { ...run, path: '.github/workflows/other.yml' }, { ...run, repository: { full_name: 'other/repo' } }]) expect(() => validateChild('31', 'qualified-artifact.yml', main, changed, wf, inv)).toThrow();
    expect(() => validateChild('31', 'qualified-artifact.yml', main, run, { ...wf, path: 'other' }, inv)).toThrow('workflow-identity');
    expect(() => validateChild('31', 'qualified-artifact.yml', main, run, wf, { ...inv, total_count: 2 })).toThrow('inventory');
  });
  it('preserves the existing deployment guard and separates parent permissions', () => {
    const parent = readFileSync('.github/workflows/deploy-production.yml', 'utf8');
    const child = readFileSync('.github/workflows/retained-release.yml', 'utf8');
    expect(parent).toContain('actions: write');
    const [preparation, publication] = parent.split('  deploy:\n');
    expect(preparation).not.toMatch(/pages:\s*write|id-token:\s*write|contents:\s*write|actions\/deploy-pages/);
    expect(preparation).toContain("if: inputs.operation == 'deploy'");
    expect(preparation).toContain('RELEASE_PIN: ${{ needs.orchestrate.outputs.release_pin }}');
    expect(parent).toContain('default: plan');
    expect(publication).toContain('needs: [orchestrate, prepare]');
    expect(publication).toContain("inputs.operation == 'deploy' && vars.ARTIFACT_DEPLOYMENT_ENABLED == 'true'");
    for (const workflow of [publication, child]) {
      expect(workflow).toContain('group: production-pages-artifact');
      expect(workflow).toContain('name: github-pages');
      expect(workflow).toContain('Verify publication environment protections');
      expect(workflow).toContain('Recheck exact approved Pages package');
      expect(workflow).toContain('Verify public index bytes');
    }
    expect(publication).toContain('if test "$RESULT" != success');
  });
});

describe('exact child workflow observation', () => {
  const repo = { full_name: 'chau-hm/view-camera-simulator' };
  const workflow = 'qualified-artifact.yml';
  const runPath = 'actions/runs/42/attempts/1';
  const jobsPath = `${runPath}/jobs?per_page=100`;
  const run = { id: 42, run_attempt: 1, path: `.github/workflows/${workflow}`, event: 'workflow_dispatch', head_branch: 'main', head_sha: main, repository: repo, head_repository: repo, workflow_id: 55, status: 'completed', conclusion: 'success' };
  const http = (status: number) => Object.assign(Error('gh failed'), { status: 1, stderr: `gh: Request failed (HTTP ${status})\n` });
  function fixture() {
    let time = 0;
    const pauses: number[] = [], calls: string[] = [];
    const read = (path: string) => {
      calls.push(path);
      if (path === runPath) return run;
      if (path === 'actions/workflows/55') return { id: 55, path: run.path };
      if (path === jobsPath) return { total_count: 1, jobs: [{ id: 66, run_id: 42, run_attempt: 1, head_sha: main }] };
      throw Error('unexpected endpoint');
    };
    const options = { pause: async (ms: number) => { pauses.push(ms); time += ms; }, now: () => time, log: () => {} };
    return { calls, pauses, read, options };
  }

  const runFields = [
    ['id', 'run-id', [42], 43],
    ['run_attempt', 'attempt', '1', 2],
    ['path', 'workflow-path', {}, '.github/workflows/other.yml'],
    ['workflow_id', 'workflow-id', -1, 56],
    ['event', 'event', '\n::error::untrusted', 'push'],
    ['head_branch', 'branch', '', 'other'],
    ['head_sha', 'head-sha', [main], old],
    ['repository', 'repository', [], { full_name: 'other/repo' }],
    ['head_repository', 'head-repository', { full_name: 1 }, { full_name: 'other/repo' }],
  ] as const;

  it.each(runFields)('classifies missing, malformed and contradictory %s without consuming a later correct run', async (key, field, malformed, conflicting) => {
    for (const [kind, value] of [['missing', null], ['malformed', malformed], ['contradictory', conflicting]] as const) {
      const f = fixture();
      let runReads = 0;
      // A structurally valid but wrong workflow ID is contradicted by the workflow lookup.
      const mismatchedWorkflow = key === 'workflow_id' && kind === 'contradictory';
      const prefix = mismatchedWorkflow ? 'child-workflow-identity-mismatch' : 'child-run-identity-mismatch';
      await expect(waitFor('42', workflow, main, { ...f.options, readApi: (path: string) => {
        if (path === runPath) return ++runReads === 1 ? { ...run, [key]: value } : run;
        if (mismatchedWorkflow && path === 'actions/workflows/56') return { id: 55, path: run.path };
        return f.read(path);
      } })).rejects.toThrow(new Error(`${prefix}:${field}:${kind}:run=42:attempt=1:workflow=${workflow}:source=${main}:observations=1:elapsed_ms=0`));
      expect(runReads).toBe(1);
      expect(f.pauses).toEqual([]);
    }
  });

  it.each(['jobs 502', 'normal poll'])('pins the workflow ID across a %s and rejects disappearance or replacement', async (scenario) => {
    for (const workflowId of [undefined, 56]) {
      const f = fixture();
      let runReads = 0;
      await expect(waitFor('42', workflow, main, { ...f.options, readApi: (path: string) => {
        if (path === runPath) return ++runReads === 1 ? { ...run, status: 'in_progress' } : { ...run, workflow_id: workflowId };
        if (path === jobsPath && scenario === 'jobs 502') throw http(502);
        return f.read(path);
      } })).rejects.toThrow(`child-run-identity-mismatch:workflow-id:${workflowId ? 'contradictory' : 'missing'}:run=42:attempt=1:workflow=${workflow}:source=${main}:observations=2:elapsed_ms=${scenario === 'jobs 502' ? 2000 : 15000}`);
      expect(runReads).toBe(2);
      expect(f.calls.filter((path) => path.startsWith('actions/workflows/'))).toEqual(['actions/workflows/55']);
    }
  });

  it('recovers an early 404 and a later jobs 502 on the exact child and attempt', async () => {
    const f = fixture();
    let jobsReads = 0, firstRead = true;
    const result = await waitFor('42', workflow, main, { ...f.options, readApi: (path: string) => {
      const evidence = f.read(path);
      if (path === runPath && firstRead) { firstRead = false; throw http(404); }
      if (path === runPath && f.options.now() < 18 * 60000) return { ...evidence, status: 'in_progress' };
      if (path === jobsPath && f.options.now() >= 18 * 60000 && jobsReads++ === 0) throw http(502);
      return evidence;
    } });
    expect(result).toMatchObject({ run: { id: 42, run_attempt: 1 }, jobs: [{ id: 66 }] });
    expect(f.pauses[0]).toBe(3000);
    expect(f.pauses.at(-1)).toBe(2000);
    expect(jobsReads).toBe(2);
  });

  it('bounds repeated 502, 503 and 504 responses', async () => {
    const f = fixture(), statuses = [502, 503, 504, 502];
    await expect(waitFor('42', workflow, main, { ...f.options, readApi: (path: string) => {
      const evidence = f.read(path);
      if (path === jobsPath) throw http(statuses.shift()!);
      return evidence;
    } })).rejects.toThrow('release-evidence-unavailable:child');
    expect(f.pauses).toEqual([2000, 5000, 10000]);
    expect(statuses).toEqual([]);
  });

  it.each([401, 403, 429, 500])('rejects HTTP %i without retry', async (status) => {
    const f = fixture(), error = http(status);
    await expect(waitFor('42', workflow, main, { ...f.options, readApi: () => { throw error; } })).rejects.toBe(error);
    expect(f.pauses).toEqual([]);
  });

  it('rejects contradictory terminal and attempt evidence immediately', async () => {
    const f = fixture();
    for (const [bad, verdict] of [[{ run_attempt: 2 }, 'child-run-identity-mismatch'], [{ conclusion: 'failure' }, 'CHILD_WORKFLOW_FAILED']] as const) {
      await expect(waitFor('42', workflow, main, { ...f.options, readApi: (path: string) => path === runPath ? { ...run, ...bad } : f.read(path) })).rejects.toThrow(verdict);
    }
    expect(f.pauses).toEqual([]);
    expect(f.calls).toEqual(['actions/workflows/55']);
  });

  it('clamps each child read to the shared parent budget and rejects a late result', async () => {
    const f = fixture();
    const caps: number[] = [];
    await expect(waitFor('42', workflow, main, {
      ...f.options, parentDeadline: 5000,
      readApi: (path: string, timeout: number) => {
        caps.push(timeout);
        if (path === jobsPath) void f.options.pause(timeout);
        return f.read(path);
      },
    })).rejects.toThrow('observations=1:elapsed_ms=5000:final_reason=observation-after-deadline:exhausted=deadline');
    expect(caps).toEqual([5000, 5000, 5000]);
  });

  it('preserves the overall 90 minute deadline and rejects late 404s', async () => {
    const f = fixture();
    await expect(waitFor('42', workflow, main, { ...f.options, readApi: (path: string) => path === runPath ? { ...run, status: 'in_progress' } : f.read(path) })).rejects.toThrow('CHILD_OBSERVATION_TIMEOUT');
    expect(f.options.now()).toBe(90 * 60000);
    const error = http(404);
    const g = fixture();
    await expect(waitFor('42', workflow, main, { ...g.options, readApi: (path: string) => {
      if (g.options.now() >= 30000) throw error;
      return path === runPath ? { ...run, status: 'in_progress' } : g.read(path);
    } })).rejects.toBe(error);
    expect(g.pauses).toEqual([15000, 15000]);
  });
});
