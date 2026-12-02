import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error JavaScript module has no declaration
import { orchestrate, parseDispatchResult, validateChild, preparedPackage, assertNoUnknownExpiredQualification } from '../../../scripts/deploy-production.mjs';
// @ts-expect-error JavaScript module has no declaration
import { verifyQualificationPin, verifyReleasePin } from '../../../scripts/retained-release-workflow.mjs';

const main = 'a'.repeat(40), old = 'b'.repeat(40), tree = 'c'.repeat(40), digest = 'd'.repeat(64), archive = 'e'.repeat(64), record = 'f'.repeat(64);
function fixture(source = main) {
  const tag = `vcs-${source}`;
  const descriptor = { source, tree, recordSha256: record, contentDigest: digest, archiveSha256: archive, issuerRun: '11', issuerAttempt: '1', qualifiedArtifactId: '22', retention: { runId: '32', attempt: '1' } };
  const retained = { tag, releaseId: '33', tagObjectId: '1'.repeat(40), descriptorAssetId: '34', archiveAssetId: '35', descriptorSha256: '2'.repeat(64), archiveSha256: archive, descriptor };
  const qualified = { issuerRun: '11', issuerAttempt: 1, artifactId: '22', recordSha256: record, contentDigest: digest, tree };
  const calls: string[] = [];
  let existing: typeof retained | null = retained;
  let q: typeof qualified | null = qualified;
  let selected = { runId: '11', attempt: '1', artifactId: '22' };
  const ops = {
    note: () => {}, checkMain: () => { calls.push('main'); },
    retained: () => { calls.push('retained'); return existing; },
    qualified: () => { calls.push('qualified'); return q; },
    candidate: (s: string) => { calls.push('candidate'); return { selection: { state: 'ELIGIBLE_FOR_PREFLIGHT', candidate: { source: s, artifactId: '1', ciId: '2', ciAttempt: '1', producerId: '2', producerAttempt: '1', sourceTree: tree, transportDigest: `sha256:${digest}`, transportSize: 100 } } }; },
    verifyQualified: (selection = { runId: '11', attempt: '1', artifactId: '22' }) => { calls.push('verify'); selected = selection; return { descriptor: { ...descriptor, issuerRun: selection.runId, issuerAttempt: selection.attempt, qualifiedArtifactId: selection.artifactId }, content: { candidate: { id: '1', transportDigest: `sha256:${digest}`, transportSize: 100 }, ci: { runId: '2', attempt: 1 }, producer: { runId: '2', attempt: 1 } } }; },
    dispatch: (wf: string) => { calls.push(`dispatch:${wf}`); if (wf === 'qualified-artifact.yml') return '31'; if (!existing) { descriptor.issuerRun = selected.runId; descriptor.issuerAttempt = selected.attempt; descriptor.qualifiedArtifactId = selected.artifactId; existing = retained; return '32'; } return '33'; },
    waitFor: (run: string) => { calls.push(`wait:${run}`); return {}; }, issuerArtifact: () => '22',
    preparedPackage: () => { calls.push('package'); return { id: '44', digest: `sha256:${digest}` }; },
  };
  return { descriptor, retained, qualified, calls, ops, clearRelease: () => { existing = null; }, clearQualification: () => { q = null; } };
}
const request = { mode: 'latest', version: '', main, plan: false };

describe('production release orchestration', () => {
  it('reuses an exact retained release without qualification or retention', async () => {
    const f = fixture(); const result = await orchestrate(request, f.ops);
    expect(result.status).toBe('DEPLOYMENT_AWAITING_APPROVAL');
    expect(f.calls).toEqual(['retained', 'main', 'dispatch:retained-release.yml', 'wait:33', 'package']);
    expect(result.deployment).toBe('NOT_YET_VERIFIED');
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
  it('does not infer a missing qualification from expired source-unknown evidence', () => {
    expect(() => assertNoUnknownExpiredQualification([{ artifacts: [{ name: 'qualified-pages-123-1', expired: true }] }])).toThrow('expired-source-unavailable');
    expect(() => assertNoUnknownExpiredQualification([{ artifacts: [{ name: 'pages-candidate-123-1', expired: true }] }])).not.toThrow();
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
    artifact.workflow_run.id = 34; expect(() => preparedPackage('33', evidence, pin, options)).toThrow('package-identity'); artifact.workflow_run.id = 33;
    env.can_admins_bypass = true; expect(() => preparedPackage('33', evidence, pin, options)).toThrow('environment-unverified'); env.can_admins_bypass = false;
    prep.steps.find((s) => s.name === 'Retrieve and verify actual Pages package')!.conclusion = 'failure';
    expect(() => preparedPackage('33', evidence, pin, options)).toThrow('preparation-step');
  });
});
