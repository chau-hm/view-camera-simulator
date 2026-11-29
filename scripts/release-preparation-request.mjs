import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// This creates a request, not trusted qualification or deployment authority.
export function dispatchRequest(report) {
  const selected = report?.selection?.candidate;
  const result = report?.result;
  const actual = result?.candidate;
  if (report?.selection?.state !== 'ELIGIBLE_FOR_PREFLIGHT' || result?.status !== 'RELEASE_HISTORICALLY_QUALIFIED' || actual?.status !== 'RELEASE_PREFLIGHT_VERIFIED' || result.deployment !== 'NOT_DEPLOYED' || result.deploymentAuthorization !== 'NOT_GRANTED') throw new Error('qualification-report-incomplete');
  const sha = selected?.source;
  const ids = [selected?.ciId, selected?.ciAttempt, selected?.producerId, selected?.producerAttempt, selected?.artifactId].map(String);
  if (!/^[a-f0-9]{40}$/.test(sha ?? '') || !ids.every((v) => /^[1-9][0-9]{0,15}$/.test(v)) || actual.source !== sha || actual.ci?.runId !== ids[0] || String(actual.ci?.attempt) !== ids[1] || actual.producer?.runId !== ids[2] || String(actual.producer?.attempt) !== ids[3] || actual.artifact?.id !== ids[4]) throw new Error('qualification-report-identity-mismatch');
  const names = ['source_sha', 'ci_run', 'ci_attempt', 'producer_run', 'producer_attempt', 'artifact_id'];
  return ['gh', 'workflow', 'run', 'release-preparation.yml', '--repo', 'chau-hm/view-camera-simulator', '--ref', 'main', ...[sha, ...ids].flatMap((value, index) => ['-f', `${names[index]}=${value}`])];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: node scripts/release-preparation-request.mjs <qualification-report.json>');
    console.log(dispatchRequest(JSON.parse(readFileSync(process.argv[2], 'utf8'))).join(' '));
    console.error('This is a candidate request only; hosted preparation independently verifies it and does not deploy.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
