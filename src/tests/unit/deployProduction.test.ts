import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
// @ts-expect-error JavaScript module has no declaration
import { orchestrate, parseDispatchResult, validateChild, preparedPackage, readPreparationLog, assertExpiredQualificationsUnrelated } from '../../../scripts/deploy-production.mjs';
// @ts-expect-error JavaScript module has no declaration
import { verifyQualificationPin, verifyReleasePin } from '../../../scripts/retained-release-workflow.mjs';

const main = 'a'.repeat(40), old = 'b'.repeat(40), tree = 'c'.repeat(40), digest = 'd'.repeat(64), archive = 'e'.repeat(64), record = 'f'.repeat(64);
function fixture(source = main) {
  const tag = `vcs-${source}`;
  const descriptor = { source, tree, recordSha256: record, contentDigest: digest, archiveSha256: archive, issuerRun: '11', issuerAttempt: '1', qualifiedArtifactId: '22', retention: { runId: '32', attempt: '1' } };
  const retained = { tag, releaseId: '33', tagObjectId: '1'.repeat(40), descriptorAssetId: '34', archiveAssetId: '35', descriptorSha256: '2'.repeat(64), archiveSha256: archive, descriptor };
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
    expect(result.status).toBe('DEPLOYMENT_AWAITING_APPROVAL');
    expect(f.calls).toEqual(['retained', 'main', 'dispatch:retained-release.yml', 'wait:33', 'package']);
    expect(result.deployment).toBe('NOT_YET_VERIFIED');
    expect(f.notes.find((x) => x.includes('DEPLOYMENT_CHILD_DISPATCHED'))).toContain('/actions/runs/33');
    const summary = f.notes.find((x) => x.startsWith('# Action required'))!;
    expect(summary).toContain('[Open production deployment approval](https://github.com/chau-hm/view-camera-simulator/actions/runs/33)');
    expect(summary).toContain('| Qualification | Reused | — |');
    expect(summary).toContain('| Retention | Reused | — |');
  });
  it('preserves the dispatched child link if observation or reporting fails, without redispatch', async () => {
    for (const stage of ['wait', 'package', 'highlight']) {
      const f = fixture();
      if (stage === 'wait') f.ops.waitFor = () => { throw Error('unavailable'); };
      if (stage === 'package') f.ops.preparedPackage = () => { throw Error('unavailable'); };
      if (stage === 'highlight') f.ops.highlight = () => { throw Error('unavailable'); };
      await expect(orchestrate(request, f.ops)).rejects.toThrow('DEPLOYMENT_CHILD_OBSERVATION_OR_REPORTING_FAILED');
      expect(f.notes.find((n) => n.includes('DEPLOYMENT_CHILD_DISPATCHED'))).toContain('/actions/runs/33');
      expect(f.notes.at(-1)).toContain('Inspect this existing child');
      expect(f.calls.filter((c) => c.startsWith('dispatch:'))).toHaveLength(1);
      expect(f.notes.some((n) => n.startsWith('# Action required'))).toBe(false);
    }
  });
  it('does not claim approval is waiting when the child has progressed', async () => {
    const f = fixture();
    const ops = { ...f.ops, observe: () => ({ run: { status: 'in_progress' }, jobs: [{ name: `Publish ${f.retained.tag} / ${digest}`, status: 'in_progress' }] }) };
    await expect(orchestrate(request, ops)).rejects.toThrow('DEPLOYMENT_CHILD_STATE_CHANGED');
    expect(f.notes.some((n) => n.startsWith('# Action required'))).toBe(false);
  });
  it('constructs the exact escaped-log CLI request without printing the response', () => {
    const args: string[] = [];
    const data = '\x1b[32mstructured\x1b[0m';
    expect(readPreparationLog('55', (...input: string[]) => { args.push(...input); return data; })).toBe(data);
    expect(args).toEqual(['api', '--allow-escape-sequences', 'repos/chau-hm/view-camera-simulator/actions/jobs/55/logs']);
    expect(() => readPreparationLog('55', () => { throw Error('\x1b[31msensitive'); })).toThrow('deployment-preparation-log-retrieval-failed');
  });
  it('plans without dispatch and resolves latest only once', async () => {
    const f = fixture(); const result = await orchestrate({ ...request, plan: true }, f.ops);
    expect(result.status).toBe('PLAN_RELEASE_VERIFIED'); expect(f.calls).toEqual(['retained']);
  });
  it('retains an exact existing qualification once', async () => {
    const f = fixture(); f.clearRelease(); const r = await orchestrate(request, f.ops);
    expect(r.status).toBe('DEPLOYMENT_AWAITING_APPROVAL');
    expect(f.calls).toContain('qualified'); expect(f.calls).not.toContain('dispatch:qualified-artifact.yml');
    expect(f.calls.filter((x) => x === 'dispatch:retained-release.yml')).toHaveLength(2);
  });
  it('qualifies and retains a validated exact candidate once', async () => {
    const f = fixture(); f.clearRelease(); f.clearQualification(); const r = await orchestrate(request, f.ops);
    expect(r.status).toBe('DEPLOYMENT_AWAITING_APPROVAL'); expect(f.calls.filter((x) => x === 'dispatch:qualified-artifact.yml')).toHaveLength(1);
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
    expect(parent).not.toMatch(/pages:\s*write|id-token:\s*write|contents:\s*write|actions\/deploy-pages/);
    expect(parent).toContain('options: [plan, deploy]');
    expect(parent).toContain('default: plan');
    expect(child).toContain("inputs.operation == 'deploy' && vars.ARTIFACT_DEPLOYMENT_ENABLED == 'true'");
    expect(child).toContain('name: github-pages');
    expect(child).toContain('Verify publication environment protections');
  });
  it('binds the approval handoff to the actual child package and protected environment', () => {
    const f = fixture(); const pin = { tag: f.retained.tag, source: main, tree, recordSha256: record, archiveSha256: archive, contentDigest: digest };
    const required = ['Require canonical manual invocation', 'Validate canonical checkout origin', 'Verify exact retained release', 'Recheck selected release before packaging', 'Upload actual Pages package', 'Retrieve and verify actual Pages package', 'Summarize non-publishing preparation', 'Clean owned staging'];
    const prep = { id: 55, name: 'prepare', steps: required.map((name) => ({ name, status: 'completed', conclusion: 'success' })) };
    const evidence = { run: { head_sha: main }, jobs: [prep, { name: `Publish ${pin.tag} / ${digest}`, status: 'waiting' }] };
    const artifact = { id: 44, name: 'pages-retained-33-1', workflow_run: { id: 33, head_sha: main, repository_id: 1283640696, head_repository_id: 1283640696 }, expired: false, digest: `sha256:${digest}` };
    const result = { artifactId: '44', transportDigest: artifact.digest, payload: { contentDigest: digest, fileCount: 59, size: 100 }, descriptor: { source: main, tree, recordSha256: record, archiveSha256: archive } };
    const env = { can_admins_bypass: false, deployment_branch_policy: { custom_branch_policies: true }, protection_rules: [{ type: 'required_reviewers', reviewers: [1] }] };
    const branches = { total_count: 1, branch_policies: [{ name: 'main', type: 'branch' }] };
    const readApi = (path: string) => path.startsWith('environments/github-pages/deployment-branch') ? branches : path === 'environments/github-pages' ? env : artifact;
    const options = { readApi, readLog: () => `timestamp ${JSON.stringify(result)}` };
    expect(preparedPackage('33', evidence, pin, options)).toMatchObject({ id: '44', files: 59 });
    const ansiLog = `2026-12-02T13:36:31Z \x1b[36m${JSON.stringify(result)}\x1b[0m\r\n`;
    expect(preparedPackage('33', evidence, pin, { ...options, readLog: () => ansiLog })).toMatchObject({ id: '44', digest: artifact.digest, files: 59, size: 100 });
    expect(() => preparedPackage('33', evidence, pin, { ...options, readLog: () => `${ansiLog}${ansiLog}` })).toThrow('deployment-package-log-unavailable');
    expect(() => preparedPackage('33', evidence, pin, { ...options, readLog: () => '\x1b[31m{"artifactId":broken\x1b[0m' })).toThrow('deployment-package-log-invalid');
    expect(() => preparedPackage('33', evidence, pin, { ...options, readLog: () => `\x1b[32m${JSON.stringify({ ...result, payload: { ...result.payload, contentDigest: '0'.repeat(64) } })}\x1b[0m` })).toThrow('package-identity');
    artifact.workflow_run.id = 34; expect(() => preparedPackage('33', evidence, pin, options)).toThrow('package-identity'); artifact.workflow_run.id = 33;
    env.can_admins_bypass = true; expect(() => preparedPackage('33', evidence, pin, options)).toThrow('environment-unverified'); env.can_admins_bypass = false;
    prep.steps.find((s) => s.name === 'Retrieve and verify actual Pages package')!.conclusion = 'failure';
    expect(() => preparedPackage('33', evidence, pin, options)).toThrow('preparation-step');
  });
});
