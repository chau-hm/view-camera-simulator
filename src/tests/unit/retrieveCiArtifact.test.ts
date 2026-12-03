import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
// @ts-expect-error JavaScript module has no declaration
import { retrieve } from '../../../scripts/retrieve-ci-artifact.mjs';

const source = 'a'.repeat(40);
function fixture() {
  const temp = mkdtempSync(join(tmpdir(), 'vcs-retrieval-test-'));
  const zip = join(temp, 'source.zip');
  execFileSync('python3', ['-c', 'import sys,zipfile\nwith zipfile.ZipFile(sys.argv[1],"w") as z: z.writestr("payload/index.html", "known bytes")', zip]);
  const bytes = readFileSync(zip);
  const digest = createHash('sha256').update(bytes).digest('hex');
  const metadata = { id: 123, name: 'pages-candidate-456-2', expired: false, digest: `sha256:${digest}`, size_in_bytes: bytes.length, created_at: '2026-01-01T00:00:00Z', expires_at: '2099-01-01T00:00:00Z', workflow_run: { id: 456, head_sha: source, head_branch: 'main', repository_id: 1283640696, head_repository_id: 1283640696 } };
  const request = { artifactId: '123', runId: '456', attempt: '2', source, uploadDigest: digest, destination: join(temp, 'retained') };
  const calls: string[] = [];
  const options = { api: (path: string) => { calls.push(path); return path.endsWith('/zip') ? bytes : Buffer.from(JSON.stringify(metadata)); }, delay: async () => {} };
  return { temp, metadata, bytes, request, calls, options, clean: () => rmSync(temp, { recursive: true, force: true }) };
}

describe('exact CI artifact retrieval', () => {
  it('retrieves the exact uploaded bytes into a fresh directory', async () => {
    const f = fixture(); try {
      await retrieve(f.request, f.options);
      expect(readFileSync(join(f.request.destination, 'payload/index.html'), 'utf8')).toBe('known bytes');
      expect(f.calls).toEqual(['actions/artifacts/123', 'actions/artifacts/123/zip']);
      await expect(retrieve(f.request, f.options)).rejects.toThrow();
    } finally { f.clean(); }
  });
  it('retries only unavailable exact-ID metadata within a bounded budget', async () => {
    const f = fixture(); try {
      let n = 0; const delays: number[] = [];
      await retrieve(f.request, { ...f.options, api: (p: string) => p.endsWith('/zip') ? f.bytes : ++n < 3 ? null : Buffer.from(JSON.stringify(f.metadata)), delay: async (ms: number) => { delays.push(ms); } });
      expect(delays).toEqual([2000, 5000]);
      n = 0;
      await expect(retrieve(f.request, { ...f.options, api: () => { n++; return null; } })).rejects.toThrow('artifact-metadata-unavailable');
      expect(n).toBe(4);
    } finally { f.clean(); }
  });
  it('rejects wrong ID, attempt, source, repository, expiry and digest before download', async () => {
    const mutations = [
      (m: ReturnType<typeof fixture>['metadata']) => { m.id = 124; },
      (m: ReturnType<typeof fixture>['metadata']) => { m.name = 'pages-candidate-456-1'; },
      (m: ReturnType<typeof fixture>['metadata']) => { m.workflow_run.head_sha = 'b'.repeat(40); },
      (m: ReturnType<typeof fixture>['metadata']) => { m.workflow_run.repository_id = 1; },
      (m: ReturnType<typeof fixture>['metadata']) => { m.expired = true; },
      (m: ReturnType<typeof fixture>['metadata']) => { m.digest = `sha256:${'0'.repeat(64)}`; },
    ];
    for (const mutate of mutations) {
      const f = fixture(); try { mutate(f.metadata); await expect(retrieve(f.request, f.options)).rejects.toThrow('artifact-metadata-mismatch'); expect(f.calls).toHaveLength(1); } finally { f.clean(); }
    }
  });
  it('rejects corrupt transport without extraction or retry', async () => {
    const f = fixture(); try {
      await expect(retrieve(f.request, { ...f.options, api: (p: string) => p.endsWith('/zip') ? Buffer.from('bad') : Buffer.from(JSON.stringify(f.metadata)) })).rejects.toThrow('artifact-transport-mismatch');
    } finally { f.clean(); }
  });
});
