import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
// @ts-expect-error JavaScript module
import { parseOutputOptions, formatSummary } from '../../../scripts/release-candidate.mjs';

describe('release candidate operator output', () => {
  it('preserves piped JSON and defaults interactive output to summary', () => {
    expect(parseOutputOptions(['qualify', '--latest'], false)).toEqual({ positional: ['qualify', '--latest'], format: 'json', report: undefined });
    expect(parseOutputOptions(['qualify', '--latest'], true).format).toBe('summary');
    expect(parseOutputOptions(['qualify', '--source', 'a'.repeat(40), '--json', '--report', '/tmp/a'], true)).toEqual({ positional: ['qualify', '--source', 'a'.repeat(40)], format: 'json', report: '/tmp/a' });
    expect(() => parseOutputOptions(['--json', '--summary'], true)).toThrow('output-format-conflict');
    expect(() => parseOutputOptions(['--report'], false)).toThrow('report-path-required');
  });
  it('reports measured evidence and the archival decision without claiming deployment', () => {
    const output = { selection: { main: 'a'.repeat(40), isMainTip: true, candidate: { source: 'a'.repeat(40), artifactId: '123', policy: 'main-ci-integrated-v1', ciId: '1', ciAttempt: '2', producerId: '1', producerAttempt: '2' } }, result: { status: 'RELEASE_HISTORICALLY_QUALIFIED', historicalDecision: 'QUALIFIED_WITH_LEGACY_ARCHIVAL', deploymentAuthorization: 'NOT_GRANTED', deployment: 'NOT_DEPLOYED', ordinaryCiReruns: 0, pagesArtifactBuilds: 0, candidate: { status: 'RELEASE_PREFLIGHT_VERIFIED' }, qualification: { validators: [{ exitCode: 0 }, { exitCode: 0 }], sourceFetches: [{ exitCode: 0 }], coverage: { unresolvedPaths: [], invalidatedBaselinePaths: [] } }, timings: { totalMs: 1234 } } };
    const text = formatSummary(output);
    expect(text).toContain('QUALIFIED_WITH_LEGACY_ARCHIVAL');
    expect(text).toContain('2/2');
    output.result.qualification.validators[0].exitCode = 1;
    expect(formatSummary(output)).toContain('RESULT: FAILED');
    output.result.qualification.validators[0].exitCode = 0;
    output.result.candidate.status = 'UNVERIFIED';
    expect(formatSummary(output)).toContain('RESULT: FAILED');
    output.result.candidate.status = 'RELEASE_PREFLIGHT_VERIFIED';
    output.result.deployment = 'DEPLOYED';
    expect(formatSummary(output)).toContain('RESULT: FAILED');
    expect(text).toContain('1/1');
    expect(text).toContain('1.23s');
    expect(text).toContain('NOT_DEPLOYED');
  });
  it('renders failures as failures and strips terminal control characters', () => {
    const text = formatSummary({ status: 'RELEASE_CANDIDATE_FAILED', reason: 'bad\u001b[31m' });
    expect(text).toContain('RESULT: FAILED');
    expect(text).not.toContain('\u001b');
    expect(text).not.toContain('QUALIFICATION PASSED');
  });
  it('writes machine-readable failure reports and does not overwrite existing files', () => {
    const directory = mkdtempSync(join(tmpdir(), 'vcs-release-output-'));
    try {
      const path = join(directory, 'report.json');
      const run = spawnSync(process.execPath, ['scripts/release-candidate.mjs', 'bad', '--report', path, '--json'], { encoding: 'utf8' });
      expect(run.status).not.toBe(0);
      expect(JSON.parse(run.stdout).status).toBe('RELEASE_CANDIDATE_FAILED');
      expect(JSON.parse(readFileSync(path, 'utf8')).status).toBe('RELEASE_CANDIDATE_FAILED');
      writeFileSync(path, 'unchanged');
      const second = spawnSync(process.execPath, ['scripts/release-candidate.mjs', 'bad', '--report', path, '--summary'], { encoding: 'utf8' });
      expect(second.status).not.toBe(0);
      expect(second.stdout).toContain('RESULT: FAILED');
      expect(readFileSync(path, 'utf8')).toBe('unchanged');
    } finally { rmSync(directory, { recursive: true, force: true }); }
  });
  it('renders candidate lists without claiming qualification', () => {
    const text = formatSummary({ status: 'CANDIDATE_DISCOVERY', main: 'abc', artifacts: [{ id: 2, source: 'abc', expired: false }] });
    expect(text).toContain('RELEASE CANDIDATES');
    expect(text).toContain('2  abc  retained');
    expect(text).not.toContain('QUALIFICATION PASSED');
  });
});
