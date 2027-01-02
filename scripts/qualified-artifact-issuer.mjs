import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { acceptedLocalReview, requireOwnerDispatch, verifyLocalReview } from './qualified-artifact-verify.mjs';
import { qualifyCandidate, localSourcePolicy } from './release-artifact-qualify.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = 'chau-hm/view-camera-simulator';
const hash = (data) => createHash('sha256').update(data).digest('hex');
const issuerWorkflow = '.github/workflows/release-single.yml';
const json = (data) => Buffer.from(`${JSON.stringify(data, null, 2)}\n`);
const id = (value) => /^[1-9][0-9]{0,15}$/.test(value ?? '');

export async function issueQualifiedArtifact(ids, { preflight, qualify = qualifyCandidate, proofSha256,
  download = (artifactId) => execFileSync('gh', ['api', `repos/${repo}/actions/artifacts/${artifactId}/zip`], { maxBuffer: 128 * 1024 * 1024 }),
  tempRoot = process.env.RUNNER_TEMP } = {}) {
  if (!Array.isArray(ids) || ids.length !== 6 || !/^[a-f0-9]{40}$/.test(ids[0] ?? '') || !ids.slice(1).every(id)) throw new Error('qualified-issuer-invalid-identifiers');
  requireOwnerDispatch(process.env);
  if (process.env.GITHUB_SHA !== ids[0] || ids[1] !== ids[3] || ids[2] !== ids[4])
    throw new Error('qualified-issuer-single-selection');
  // PC6 verifies Release B before this dynamic import.
  const { runPreflight, checkArchive } = await import('./release-artifact-preflight.mjs');
  const { verifyPinned } = await import('./pages-artifact.mjs');
  const candidate = await (preflight ?? runPreflight)(ids);
  if (candidate?.status !== 'RELEASE_PREFLIGHT_VERIFIED' || candidate.source !== ids[0] || candidate.artifact?.id !== ids[5]) throw new Error('qualified-issuer-preflight-mismatch');
  const localReview = acceptedLocalReview(candidate, proofSha256);
  const blobs = await localSourcePolicy(candidate.source);
  const stage = mkdtempSync(join(realpathSync(tempRoot), 'vcs-qualified-'));
  try {
    const archive = download(ids[5]);
    checkArchive({ size_in_bytes: candidate.artifact.transportSize, digest: candidate.artifact.transportDigest }, archive);
    const zip = join(stage, 'candidate.zip');
    writeFileSync(zip, archive, { flag: 'wx', mode: 0o600 });
    execFileSync('python3', [join(root, 'scripts/extract-pages-artifact.py'), zip, join(stage, 'candidate')]);
    rmSync(zip);
    verifyPinned(join(stage, 'candidate'), candidate.identity, { sourceCommit: candidate.source, sourceTree: candidate.tree }, true);
    const qualification = await qualify(ids, { preflight: async () => candidate, proofSha256 });
    if (qualification?.status !== 'RELEASE_HISTORICALLY_QUALIFIED' || qualification.deploymentAuthorization !== 'NOT_GRANTED' || qualification.deployment !== 'NOT_DEPLOYED' || qualification.candidate?.artifact?.id !== ids[5]) throw new Error('qualified-issuer-qualification-incomplete');
    verifyPinned(join(stage, 'candidate'), candidate.identity, { sourceCommit: candidate.source, sourceTree: candidate.tree }, true);
    const evidence = json(qualification);
    const record = { schemaVersion: 1, status: 'ARTIFACT_QUALIFIED', repository: repo, source: candidate.source, tree: candidate.tree,
      candidate: candidate.artifact, identity: candidate.identity, ci: candidate.ci, producer: candidate.producer, sourcePolicy: blobs,
      historicalDecision: qualification.historicalDecision, historicalEvidenceSha256: hash(evidence), localReview,
      issuer: { workflow: issuerWorkflow, source: process.env.GITHUB_SHA, runId: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT },
      qualifiedAt: new Date().toISOString(), deploymentAuthorization: 'NOT_GRANTED', deployment: 'NOT_DEPLOYED' };
    verifyLocalReview(record, qualification.qualification);
    writeFileSync(join(stage, 'qualification.json'), evidence, { flag: 'wx', mode: 0o600 });
    writeFileSync(join(stage, 'qualified.json'), json(record), { flag: 'wx', mode: 0o600 });
    return { stage, record };
  } catch (error) { rmSync(stage, { recursive: true, force: true }); throw error; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  throw Error('qualification-requires-owner-pc6-dispatch');
}
