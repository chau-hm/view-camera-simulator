import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error Release tooling runs directly as JavaScript.
import { acquireQualifiedInventory } from '../../../scripts/deploy-qualified-inventory.mjs';
// @ts-expect-error Release tooling runs directly as JavaScript.
import { findQualified, orchestrate } from '../../../scripts/deploy-production.mjs';

const repo = 'chau-hm/view-camera-simulator', repoId = 1283640696;
const main = 'a'.repeat(40), older = 'b'.repeat(40);
const endpoint = (n: number) => `actions/artifacts?per_page=100&page=${n}`;
function artifact(id: number, issuer?: number) {
  const url = `https://api.github.com/repos/${repo}/actions/artifacts/${id}`;
  return {
    id, name: issuer ? `qualified-pages-${issuer}-1` : 'ordinary', expired: false, url, archive_download_url: `${url}/zip`,
    digest: `sha256:${'d'.repeat(64)}`, size_in_bytes: 100,
    workflow_run: { id: issuer ?? 1000, head_sha: main, head_branch: 'main', repository_id: repoId, head_repository_id: repoId },
  };
}
const page = (artifacts: unknown[], total_count = artifacts.length) => ({ artifacts, total_count });
const hundred = Array.from({ length: 100 }, (_, i) => artifact(i + 1));
function fixture(...pages: unknown[]) {
  let time = 1000;
  const read = vi.fn<(path: string, timeout: number) => unknown>(() => {
    if (!pages.length) throw Error('unexpected-extra-read');
    return pages.shift();
  });
  const options = { read, now: () => time, pause: vi.fn(async (ms: number) => { time += ms; }), log: vi.fn(), readHistory: () => [main, older] };
  return { options, advance(ms: number) { time += ms; } };
}
type Selection = { runId: string; attempt: string; artifactId: string };
const result = (s: Selection, source: string, status: string) => ({
  status, source, tree: main, recordSha256: 'c'.repeat(64), contentDigest: 'd'.repeat(64),
  issuerRun: s.runId, issuerAttempt: Number(s.attempt), artifactId: s.artifactId,
});

describe('Deploy Production whole-repository qualified inventory', () => {
  it('concludes absence on a complete valid inventory, including an empty repository', async () => {
    for (const items of [[], [artifact(1)]]) {
      const { options } = fixture(page(items));
      expect(await findQualified(main, options)).toBeNull();
      expect(options.read.mock.calls).toEqual([[endpoint(1), 30000]]);
    }
  });

  it('uses the terminal empty page at an exact multiple of 100, independent of reported total', async () => {
    const pages = [page(hundred, 100), page([], 100)];
    const { options } = fixture(...pages);
    expect(await acquireQualifiedInventory(main, options)).toEqual(pages);
    expect(options.read.mock.calls.map(([p]) => p)).toEqual([endpoint(1), endpoint(2)]);
  });

  it('restarts at page one and uses only the final pass for exact-source and issuer selection', async () => {
    const final = [page([...hundred.slice(0, 98), artifact(299, 7), artifact(300, 9)], 101), page([artifact(101, 11)], 101)];
    const { options } = fixture(
      page([artifact(1000, 999)], 2),
      page(hundred.slice(0, 99), 98),
      page([...hundred.slice(0, 99), artifact(999, 800)], 100), page([artifact(500)], 101),
      ...final,
    );
    const inspect = vi.fn((s: Selection) => result(s, s.runId === '11' ? older : main, 'QUALIFIED_ARTIFACT_DISCOVERED'));
    const verify = vi.fn((s: Selection) => result(s, main, 'QUALIFIED_ARTIFACT_VERIFIED'));
    const selected = await findQualified(main, { ...options, inspect, verify });
    expect(selected).toMatchObject({ source: main, issuerRun: '9', artifactId: '300' });
    expect(inspect.mock.calls.map(([s]) => s.runId)).toEqual(['7', '9', '11']);
    expect(verify.mock.calls).toEqual([[{ artifactId: '300', runId: '9', attempt: '1' }]]);
    expect(options.read.mock.calls.map(([p]) => p)).toEqual([1, 1, 1, 2, 1, 2].map(endpoint));
    expect(options.pause.mock.calls.flat()).toEqual([2000, 5000, 10000]);
    expect(options.log.mock.calls.flat().join('\n')).toMatch(/count-below-total[\s\S]*count-above-total[\s\S]*page-totals-differ/);
  });

  it('fails closed on persistent count discrepancy without candidate fallback or writes', async () => {
    const { options } = fixture(...Array(4).fill(page([artifact(1)], 2)));
    const candidate = vi.fn(), dispatch = vi.fn();
    const ops = { note: vi.fn(), retained: () => null, qualified: (s: string) => findQualified(s, options), candidate, dispatch };
    await expect(orchestrate({ mode: 'latest', version: '', main, plan: false }, ops)).rejects.toThrow(
      `source/${main}:observations=4:elapsed_ms=17000:final_reason=inventory-count-inconsistent:exhausted=attempts:last_inconsistency=count-below-total:pages=1:items=1:min_total=2:max_total=2`,
    );
    expect(options.read).toHaveBeenCalledTimes(4);
    expect(candidate).not.toHaveBeenCalled(); expect(dispatch).not.toHaveBeenCalled();
  });

  it('does not start a retry at the parent deadline and retains the last inconsistency', async () => {
    const { options } = fixture(page([], 2));
    await expect(findQualified(main, { ...options, parentDeadline: 3000 })).rejects.toThrow('exhausted=deadline:last_inconsistency=count-below-total');
    expect(options.pause).not.toHaveBeenCalled();
  });

  it('bounds every GET by the remaining budget, including a late successful last page', async () => {
    const { options, advance } = fixture();
    options.read.mockImplementationOnce(() => { advance(3000); return page(hundred, 101); });
    options.read.mockImplementationOnce(() => { advance(2001); return page([artifact(101)], 101); });
    await expect(findQualified(main, { ...options, parentDeadline: 6000 })).rejects.toThrow('observations=1:elapsed_ms=5001:final_reason=observation-after-deadline:exhausted=deadline');
    expect(options.read.mock.calls).toEqual([[endpoint(1), 5000], [endpoint(2), 2000]]);
  });

  it('caps the entire pass at 90s and never starts a further subprocess after timeout', async () => {
    const { options, advance } = fixture();
    options.read.mockImplementation((path, timeout) => {
      advance(timeout);
      if (path === endpoint(3)) throw Object.assign(Error('timeout'), { code: 'ETIMEDOUT' });
      const offset = path === endpoint(1) ? 0 : 100;
      return page(hundred.map((a) => artifact(a.id + offset)), 300);
    });
    await expect(findQualified(main, options)).rejects.toThrow('observations=1:elapsed_ms=90000:final_reason=request-deadline-exceeded:exhausted=deadline');
    expect(options.read.mock.calls).toEqual([1, 2, 3].map(n => [endpoint(n), 30000]));
    expect(options.pause).not.toHaveBeenCalled();
  });

  it('rejects malformed and contradictory evidence even if totals also disagree', async () => {
    const a = artifact(1, 11);
    const cases: [unknown, string][] = [
      [null, 'page-structure'], [{ total_count: 1 }, 'page-structure'], [page(Array(101).fill(a)), 'page-structure'],
      ...[-1, 1.5, Number.MAX_SAFE_INTEGER + 1, '2'].map((n): [unknown, string] => [{ artifacts: [a], total_count: n }, 'page-total']),
      ...[null, {}, { ...a, id: 0 }, { ...a, id: '01' }].map((v): [unknown, string] => [page([v], 4), 'artifact-id']),
      [page([{ ...a, name: [] }], 4), 'artifact-metadata'], [page([{ ...a, expired: null }], 4), 'artifact-metadata'],
      [page([a, a], 4), 'duplicate-artifact-id:non-boundary:id=1:page=1:row=2'], [page([a, { ...a, name: 'another' }], 4), 'duplicate-artifact-id:non-boundary:id=1:page=1:row=2'],
      [page([{ ...a, url: 'https://other.example/private-secret' }], 4), 'artifact-repository-or-endpoint'],
      [page([{ ...a, archive_download_url: a.url }], 4), 'artifact-repository-or-endpoint'],
      [page([{ ...a, workflow_run: { ...a.workflow_run, repository_id: 1 } }], 4), 'artifact-repository-or-endpoint'],
      ...[{ id: 12 }, { head_repository_id: 1 }, { head_branch: 'other' }, { head_sha: 'bad' }].map((v): [unknown, string] => [page([{ ...a, workflow_run: { ...a.workflow_run, ...v } }], 4), 'qualified-association']),
      [page([{ ...a, digest: null }], 4), 'qualified-transport-metadata'],
    ];
    for (const [invalid, expected] of cases) {
      const { options } = fixture(invalid, page([a]));
      await expect(findQualified(main, options)).rejects.toThrow(new RegExp(`^qualified-list-inventory-invalid:${expected}$`));
      expect(options.read).toHaveBeenCalledTimes(1); expect(options.pause).not.toHaveBeenCalled();
    }
  });

  it('preserves exact qualified names and defers expired issuer checks until no match remains', async () => {
    const available = artifact(1, 11);
    const expired = { ...artifact(2, 12), expired: true, workflow_run: { id: 0 } };
    const unrelated = { ...artifact(3), name: 'qualified-pages-diagnostics' };
    const inspect = vi.fn((s: Selection) => result(s, main, 'QUALIFIED_ARTIFACT_DISCOVERED'));
    const verify = vi.fn((s: Selection) => result(s, main, 'QUALIFIED_ARTIFACT_VERIFIED'));
    const { options } = fixture(page([expired, unrelated, available]));
    expect(await findQualified(main, { ...options, inspect, verify })).toMatchObject({ artifactId: '1' });
    expect(inspect).toHaveBeenCalledTimes(1);
    const foreign = { ...expired, workflow_run: { id: 12, repository_id: repoId + 1 } };
    await expect(findQualified(main, { ...fixture(page([available, foreign])).options, inspect, verify }))
      .rejects.toThrow('artifact-repository-or-endpoint');
    await expect(findQualified(main, fixture(page([unrelated, expired])).options))
      .rejects.toThrow('reason=artifact-association-unverified');
  });

  it('rejects a duplicate across page boundaries without deduplicating or retrying', async () => {
    const { options } = fixture(page(hundred, 101), page([artifact(100)], 101));
    await expect(findQualified(main, options)).rejects.toThrow('duplicate-artifact-id');
    expect(options.pause).not.toHaveBeenCalled();
  });

  it('discards an exact offset-boundary repeat after one insertion and never merges its rows', async () => {
    const initial = [...hundred, artifact(101)];
    const afterInsertion = [artifact(102), ...initial];
    const torn = [page(initial.slice(0, 100), initial.length), page(afterInsertion.slice(100), afterInsertion.length)];
    const stable = [page(afterInsertion.slice(0, 100), afterInsertion.length), page(afterInsertion.slice(100), afterInsertion.length)];
    const f = fixture(...torn, ...stable);
    expect(await acquireQualifiedInventory(main, f.options)).toEqual(stable);
    expect(f.options.read.mock.calls.map(([p]) => p)).toEqual([1, 2, 1, 2].map(endpoint));
    expect(f.options.log.mock.calls.flat().join(' ')).toContain('repeated-offset-boundary');
    for (const duplicate of [{ ...artifact(100), expired: true }, artifact(99)]) {
      const bad = fixture(torn[0], page([duplicate, artifact(101)], 102), ...stable);
      await expect(acquireQualifiedInventory(main, bad.options)).rejects.toThrow('duplicate-artifact-id');
      expect(bad.options.pause).not.toHaveBeenCalled();
    }
    const persistent = fixture(...Array.from({ length: 4 }, () => torn).flat());
    await expect(acquireQualifiedInventory(main, persistent.options)).rejects.toThrow('exhausted=attempts:last_inconsistency=repeated-offset-boundary');
  });

  it('cannot erase concrete identity contradictions on reacquisition', async () => {
    const ordinary = artifact(2);
    const fork = { ...ordinary, workflow_run: { ...ordinary.workflow_run, head_repository_id: 456 } };
    const ordinaryConflict = fixture(page([fork], 2), page([ordinary]));
    await expect(findQualified(main, ordinaryConflict.options)).rejects.toThrow('artifact-identity-changed');
    const a = artifact(1, 11);
    for (const conflicting of [artifact(1, 12), artifact(1), { ...a, workflow_run: { ...a.workflow_run, head_sha: older } }, { ...a, digest: `sha256:${'c'.repeat(64)}` }]) {
      const { options } = fixture(page([a], 2), page([conflicting]));
      await expect(findQualified(main, options)).rejects.toThrow('artifact-identity-changed');
      expect(options.read).toHaveBeenCalledTimes(2);
    }
  });

  it('keeps all semantic qualification errors outside the observation loop', async () => {
    const a = artifact(1, 11);
    for (const failure of ['invalid-source', 'revoked', 'changed', 'unknown-profile']) {
      const { options } = fixture(page([a]), page([]));
      const inspect = (s: Selection) => {
        if (failure === 'unknown-profile') throw Error('qualification-source-profile-unknown');
        return result(s, failure === 'invalid-source' ? 'c'.repeat(40) : main, failure === 'revoked' ? 'QUALIFIED_ARTIFACT_REVOKED' : 'QUALIFIED_ARTIFACT_DISCOVERED');
      };
      const verify = (s: Selection) => ({ ...result(s, main, 'QUALIFIED_ARTIFACT_VERIFIED'), artifactId: '2' });
      const expected = { 'invalid-source': 'qualified-list-source-unverified', revoked: 'qualified-verifier-record-invalidated', changed: 'qualified-list-selected-identity-changed:artifactId', 'unknown-profile': 'qualification-source-profile-unknown' };
      await expect(findQualified(main, { ...options, inspect, verify })).rejects.toThrow(expected[failure as keyof typeof expected]);
      expect(options.read).toHaveBeenCalledTimes(1); expect(options.pause).not.toHaveBeenCalled();
    }
  });
});
