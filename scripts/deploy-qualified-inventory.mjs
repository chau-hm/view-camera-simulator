// Parent-only acquisition. The reviewed qualification verifier still authenticates
// and orders artifacts after one whole repository inventory has passed.
import { isDeepStrictEqual } from 'node:util';
import { evidenceTimeout, githubReadStatus, observeReleaseRead, readReleaseEvidence } from './retained-release.mjs';

// Retained inventory is independent of candidate source policy.
const REPO = 'chau-hm/view-camera-simulator';
const REPO_ID = 1283640696;
const MAX_ARCHIVE = 128 * 1024 * 1024;
const waits = [2000, 5000, 10000];
const id = (v) => typeof v === 'number' ? Number.isSafeInteger(v) && v > 0 : typeof v === 'string' && /^[1-9][0-9]{0,15}$/.test(v);
const invalid = (reason) => { throw Error(`qualified-list-inventory-invalid:${reason}`); };

function artifactIdentity(artifact) {
  if (!id(artifact?.id)) invalid('artifact-id');
  if (typeof artifact.name !== 'string' || !artifact.name.trim() || typeof artifact.expired !== 'boolean') invalid('artifact-metadata');
  const url = `https://api.github.com/repos/${REPO}/actions/artifacts/${artifact.id}`;
  const run = artifact.workflow_run;
  // A supplied foreign repository contradicts the canonical endpoint for any
  // row. An absent issuer association on an expired artifact proves nothing.
  if (artifact.url !== url || artifact.archive_download_url !== `${url}/zip` || (run?.repository_id != null && run.repository_id !== REPO_ID)) invalid('artifact-repository-or-endpoint');
  // The existing selector considers only exact issuer names. It inspects expiry
  // provenance separately, and only when no matching qualification is available.
  const match = /^qualified-pages-([1-9][0-9]*)-([1-9][0-9]*)$/.exec(artifact.name);
  if (match && !artifact.expired) {
    if (!id(match[1]) || !id(match[2]) || !id(run?.id) || String(run.id) !== match[1] || run.head_branch !== 'main' || run.repository_id !== REPO_ID || run.head_repository_id !== REPO_ID || typeof run.head_sha !== 'string' || !/^[a-f0-9]{40}$/.test(run.head_sha)) invalid('qualified-association');
    if (typeof artifact.digest !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(artifact.digest) || !Number.isSafeInteger(artifact.size_in_bytes) || artifact.size_in_bytes < 1 || artifact.size_in_bytes > MAX_ARCHIVE) invalid('qualified-transport-metadata');
  }
  // Compare only populated immutable fields. Fork heads and artifacts without a
  // workflow association can legitimately occur among unrelated artifacts.
  if (!artifact.expired && run?.id != null && !id(run.id)) invalid('artifact-run-id');
  const identity = [artifact.name, id(run?.id) ? String(run.id) : null, run?.head_sha, run?.head_branch, run?.head_repository_id, artifact.digest, artifact.size_in_bytes];
  if (identity.some(v => v != null && typeof v !== 'string' && typeof v !== 'number')) invalid('artifact-metadata');
  return identity;
}

function readPage(path, timeout) {
  let bytes;
  try {
    bytes = readReleaseEvidence(path, timeout, ['--hostname', 'github.com']);
  } catch (error) {
    // Never propagate gh's command, response body or stderr. Preserve only the
    // timeout code used by #424 to distinguish a depleted absolute budget.
    const status = githubReadStatus(error);
    if (error.code === 'ETIMEDOUT') throw Object.assign(Error('qualified-list-inventory-request-timeout'), { code: 'ETIMEDOUT' });
    throw Error(`qualified-list-inventory-read-failed:${status ? `http-${status}` : 'process'}`);
  }
  try { return JSON.parse(bytes); } catch { invalid('page-json'); }
}

export async function acquireQualifiedInventory(source, { now = Date.now, parentDeadline = Infinity, read = readPage, pause, log = console.log } = {}) {
  if (typeof source !== 'string' || !/^[a-f0-9]{40}$/.test(source)) invalid('selected-source');
  const deadline = Math.min(parentDeadline, now() + 90000);
  const label = `qualified-inventory/source/${source}`;
  // Negative evidence only. A changed immutable identity is terminal even if a
  // previous pass had a count discrepancy. No prior row contributes to a result.
  const previousIdentities = new Map();
  let lastInconsistency;
  try {
    return await observeReleaseRead(() => {
      const pages = [], seen = new Set();
      let min = Infinity, max = 0, boundaryRepeat = false;
      for (let n = 1; ; n++) {
        // Construct every canonical page ourselves. Never follow an untrusted
        // next URL or stop early based on a possibly inconsistent total_count.
        const page = read(`actions/artifacts?per_page=100&page=${n}`, evidenceTimeout(deadline, now));
        if (!Array.isArray(page?.artifacts) || page.artifacts.length > 100) invalid('page-structure');
        if (!Number.isSafeInteger(page.total_count) || page.total_count < 0) invalid('page-total');
        for (const [index, artifact] of page.artifacts.entries()) {
          const identity = artifactIdentity(artifact);
          const key = String(artifact.id);
          if (seen.has(key)) {
            // A single insertion before the offset shifts the preceding page's
            // last row to the next page's first position. Discard the entire pass.
            const priorPage = pages.at(-1);
            const precedingRow = priorPage?.artifacts.at(-1);
            const conflict = index !== 0 || String(precedingRow?.id) !== key ? 'non-boundary'
              : !isDeepStrictEqual(precedingRow, artifact) ? 'changed-boundary-row'
              : page.total_count !== priorPage.total_count + 1 ? 'unexplained-total'
              : boundaryRepeat ? 'multiple-boundaries' : null;
            if (conflict) invalid(`duplicate-artifact-id:${conflict}:id=${key}:page=${n}:row=${index + 1}`);
            boundaryRepeat = true;
          }
          const previous = previousIdentities.get(key);
          if (previous && identity.some((v, i) => v != null && previous[i] != null && previous[i] !== v)) invalid('artifact-identity-changed');
          seen.add(key);
          previousIdentities.set(key, previous ? identity.map((v, i) => v ?? previous[i]) : identity);
        }
        pages.push(page);
        min = Math.min(min, page.total_count);
        max = Math.max(max, page.total_count);
        if (page.artifacts.length < 100) break;
        if (now() >= deadline) throw Object.assign(Error('qualified-list-inventory-request-timeout'), { code: 'ETIMEDOUT' });
      }
      if (!boundaryRepeat && min === max && seen.size === min) return pages;
      const reason = boundaryRepeat ? 'repeated-offset-boundary' : min !== max ? 'page-totals-differ' : seen.size < min ? 'count-below-total' : 'count-above-total';
      lastInconsistency = `${reason}:pages=${pages.length}:items=${seen.size}:min_total=${min}:max_total=${max}`;
      log(`Qualified inventory inconsistent: ${label} ${lastInconsistency}`);
      return undefined;
    }, { label, waits, incomplete: 'inventory-count-inconsistent', deadline, now, pause, log });
  } catch (error) {
    if (lastInconsistency && error.message.startsWith(`release-evidence-unavailable:${label}:`)) throw Error(`${error.message}:last_inconsistency=${lastInconsistency}`);
    throw error;
  }
}
