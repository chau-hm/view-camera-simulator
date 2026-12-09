import { execFileSync } from 'node:child_process';

export function readReleaseEvidence(path, timeout = 30000) {
  return execFileSync('gh', ['api', '--method', 'GET', `repos/chau-hm/view-camera-simulator/${path}`], {
    maxBuffer: 128 * 1024 * 1024, timeout, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'],
  });
}

// GitHub CLI emits its HTTP status on stderr. Do not classify response bodies,
// JSON parse failures, validation exceptions or process failures as HTTP errors.
export function githubReadStatus(error) {
  if (error?.status !== 1 || error.signal || !error.stderr) return undefined;
  const line = String(error.stderr).trim().split('\n').at(-1);
  const match = /^gh: [^\r\n]+ \(HTTP ([1-5][0-9]{2})\)$/.exec(line);
  return match ? Number(match[1]) : undefined;
}

const delay = (ms) => new Promise((done) => setTimeout(done, ms));

// The caller must validate each observation before returning it. Only the
// explicit undefined sentinel means otherwise valid evidence is still incomplete.
export async function observeReleaseRead(read, { label, retryHttp = () => false, pause = delay, now = Date.now, deadline = Infinity, log = console.log }) {
  const waits = [2000, 5000, 10000];
  for (let i = 0; now() < deadline; i++) {
    let reason = 'incomplete evidence';
    try {
      const evidence = await read();
      if (evidence !== undefined && now() < deadline) return evidence;
    } catch (error) {
      const status = githubReadStatus(error);
      if (!retryHttp(status)) throw error;
      reason = `HTTP ${status}`;
    }
    if (i === waits.length || now() + waits[i] >= deadline) break;
    log(`Release evidence retry ${i + 1}/${waits.length}: ${label} (${reason})`);
    await pause(waits[i]);
  }
  throw Error(`release-evidence-unavailable:${label}`);
}
