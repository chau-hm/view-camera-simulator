import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
// @ts-expect-error JavaScript module
import { parseOutputOptions, formatSummary } from '../../../scripts/release-candidate.mjs';

describe('release candidate operator output', () => {
  it('preserves piped JSON and defaults interactive output to summary', () => {
    expect(parseOutputOptions(['list'], false)).toEqual({ positional: ['list'], format: 'json', report: undefined });
    expect(parseOutputOptions(['list'], true).format).toBe('summary');
    expect(parseOutputOptions(['preflight', '--source', 'a'.repeat(40), '--json', '--report', '/tmp/a'], true)).toEqual({ positional: ['preflight', '--source', 'a'.repeat(40)], format: 'json', report: '/tmp/a' });
    expect(() => parseOutputOptions(['--json', '--summary'], true)).toThrow('output-format-conflict');
    expect(() => parseOutputOptions(['--report'], false)).toThrow('report-path-required');
  });
  it('reports preflight identity and pending qualification without claiming deployment', () => {
    const preflight = { status: 'RELEASE_PREFLIGHT_VERIFIED', main: 'a'.repeat(40), source: 'b'.repeat(40),
      ci: { runId: '1', attempt: 2 }, artifact: { id: '123' }, identity: { contentDigest: 'f'.repeat(64) },
      deployment: 'NOT_DEPLOYED', qualification: 'RELEASE_QUALIFICATION_PENDING' };
    const text = formatSummary({ preflight });
    for (const value of [preflight.source, preflight.main, '1 / 2', '123', preflight.identity.contentDigest,
      preflight.qualification, preflight.deployment]) expect(text).toContain(value);
    for (const invalid of [{ status: 'UNVERIFIED' }, { deployment: 'DEPLOYED' }, { qualification: 'QUALIFIED' }]) {
      expect(formatSummary({ preflight: { ...preflight, ...invalid } })).toContain('RESULT: FAILED');
    }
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
