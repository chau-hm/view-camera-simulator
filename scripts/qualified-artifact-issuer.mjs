import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { qualifyCandidate, verifyReleaseBContract } from './release-artifact-qualify.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = 'chau-hm/view-camera-simulator';
const hash = (data) => createHash('sha256').update(data).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const json = (data) => Buffer.from(`${JSON.stringify(data, null, 2)}\n`);
const id = (value) => /^[1-9][0-9]{0,15}$/.test(value ?? '');

export async function issueQualifiedArtifact(ids, { preflight, qualify = qualifyCandidate, browser, findBrowserEvidence, issuerWorkflow = '.github/workflows/qualified-artifact.yml',
  download = (artifactId) => execFileSync('gh', ['api', `repos/${repo}/actions/artifacts/${artifactId}/zip`], { maxBuffer: 128 * 1024 * 1024 }),
  tempRoot = process.env.RUNNER_TEMP } = {}) {
  if (!Array.isArray(ids) || ids.length !== 6 || !/^[a-f0-9]{40}$/.test(ids[0] ?? '') || !ids.slice(1).every(id)) throw new Error('qualified-issuer-invalid-identifiers');
  if (issuerWorkflow === '.github/workflows/release-single.yml') {
    if (process.env.GITHUB_RUN_ATTEMPT !== '1' || process.env.GITHUB_SHA !== ids[0] ||
        ids[1] !== ids[3] || ids[2] !== ids[4]) throw new Error('qualified-issuer-single-selection');
  } else if (issuerWorkflow !== '.github/workflows/qualified-artifact.yml') throw new Error('qualified-issuer-workflow');
  // Both qualification entry points verify Release B before invoking this function. Keep the
  // profile-bearing dependency graph behind that gate.
  const { compatibleQualifiedArtifactPaths, reviewedOwnerPredecessors } = await import('./historical-source-execution.mjs');
  const { runPreflight, checkArchive } = await import('./release-artifact-preflight.mjs');
  const { verifyPinned } = await import('./pages-artifact.mjs');
  const { executeMirrorShiftSupplement } = await import('./mirror-shift-supplement.mjs');
  const { findExecutedMirrorShiftRun, browserProfile, verifyBrowserSource, verifySeededGatherEvidence } = await import('./mirror-shift-run-evidence.mjs');
  const candidate = await (preflight ?? runPreflight)(ids);
  if (candidate?.status !== 'RELEASE_PREFLIGHT_VERIFIED' || candidate.source !== ids[0] || candidate.artifact?.id !== ids[5]) throw new Error('qualified-issuer-preflight-mismatch');
  // This first issuer supports sources with the same source-era policy as the
  // reviewed issuer. Older sources remain on the existing D1 path. This is an
  // initial qualification condition, never a repeated verification check.
  const paths = ['scripts/historical-evidence-manifest.json', 'scripts/historical-evidence-routing.mjs', '.github/workflows/mirror-shift-qualification.yml'];
  const blobs = Object.fromEntries(paths.map((path) => [path, git('rev-parse', `${candidate.source}:${path}`)]));
  for (const path of paths) {
    if (blobs[path] === git('rev-parse', `HEAD:${path}`)) continue;
    if (path === paths[0]) {
      const trusted = readFileSync(join(root, path));
      const predecessors = reviewedOwnerPredecessors(trusted);
      if (predecessors.some(({ blob }) => blob === blobs[path])) continue;
      const selected = JSON.parse(execFileSync('git', ['show', `${candidate.source}:${path}`], { cwd: root }));
      if (compatibleQualifiedArtifactPaths(selected, predecessors.at(-1)?.manifest ?? JSON.parse(trusted))) continue;
    }
    if (path === paths[2] && browserProfile(blobs[path]) === 'legacy' && browserProfile(git('rev-parse', `HEAD:${path}`)) === 'seeded') continue;
    throw new Error(`qualified-issuer-source-policy-unreviewed:${path}`);
  }
  const profile = browserProfile(blobs[paths[2]]);
  if (profile === 'seeded') verifyBrowserSource(candidate, blobs[paths[2]], { cwd: root });
  const stage = mkdtempSync(join(realpathSync(tempRoot), 'vcs-qualified-'));
  try {
    const archive = download(ids[5]);
    checkArchive({ size_in_bytes: candidate.artifact.transportSize, digest: candidate.artifact.transportDigest }, archive);
    const zip = join(stage, 'candidate.zip');
    writeFileSync(zip, archive, { flag: 'wx', mode: 0o600 });
    execFileSync('python3', [join(root, 'scripts/extract-pages-artifact.py'), zip, join(stage, 'candidate')]);
    rmSync(zip);
    verifyPinned(join(stage, 'candidate'), candidate.identity, { sourceCommit: candidate.source, sourceTree: candidate.tree }, true);
    const reused = (findBrowserEvidence ?? findExecutedMirrorShiftRun)({ source: candidate.source, tree: candidate.tree, workflowBlob: blobs[paths[2]] });
    if (reused && (reused.status !== 'MIRROR_SHIFT_SOURCE_RUN_VERIFIED' || reused.source !== candidate.source || reused.tree !== candidate.tree || reused.reflection !== 'EXECUTED' || !['EXECUTED', 'NOT_APPLICABLE_TO_PUSH'].includes(reused.sharedGather))) throw new Error('qualified-issuer-browser-reuse-invalid');
    const missing = { reflection: reused?.reflection !== 'EXECUTED', sharedGather: reused?.sharedGather !== 'EXECUTED' };
    const supplement = missing.reflection || missing.sharedGather ? (browser ?? executeMirrorShiftSupplement)({ source: candidate.source, tree: candidate.tree }, { repositoryRoot: root, lanes: missing }) : null;
    if (supplement && (supplement.status !== 'MIRROR_SHIFT_SUPPLEMENT_EXECUTED' || supplement.source !== candidate.source || supplement.tree !== candidate.tree || supplement.reflection !== (missing.reflection ? 'EXECUTED' : 'NOT_RUN') || supplement.sharedGather !== (missing.sharedGather ? 'EXECUTED' : 'NOT_RUN'))) throw new Error('qualified-issuer-browser-supplement-invalid');
    let complete = reused ?? supplement;
    if (reused && supplement) complete = { ...reused, status: 'MIRROR_SHIFT_COMBINED_VERIFIED', reflection: 'EXECUTED', sharedGather: 'EXECUTED', supplementalExecutionMs: supplement.executionMs,
      details: { source: candidate.source, tree: candidate.tree, routeLog: reused.details.routeLog, reflectionLog: reused.details.reflectionLog || supplement.details.reflectionLog, gatherLog: reused.details.gatherLog || supplement.details.gatherLog, ...(profile === 'seeded' ? { controlsLog: reused.details.controlsLog || supplement.details.controlsLog } : {}) } };
    const { details, ...browserEvidence } = complete;
    if (details?.source !== candidate.source || details?.tree !== candidate.tree || typeof details.reflectionLog !== 'string' || !details.reflectionLog.trim() || typeof details.gatherLog !== 'string' || !details.gatherLog.trim()) throw new Error('qualified-issuer-browser-evidence-missing');
    if (profile === 'seeded') verifySeededGatherEvidence(details.gatherLog, details.controlsLog);
    const browserBytes = json(details);
    browserEvidence.detailsSha256 = hash(browserBytes);
    writeFileSync(join(stage, 'browser-evidence.json'), browserBytes, { flag: 'wx', mode: 0o600 });
    const qualification = await qualify(ids, { preflight: async () => candidate, sourceEra: async () => ({
      status: 'SOURCE_ERA_ORDINARY_CI_VERIFIED', currentOnlyOwnerStatus: reused ? (supplement ? 'SOURCE_RUN_AND_SUPPLEMENT' : 'SOURCE_RUN_EXECUTED') : 'SUPPLEMENT_EXECUTED', sourceManifest: blobs[paths[0]], sourceRouter: blobs[paths[1]], browserEvidence,
    }) });
    if (qualification?.status !== 'RELEASE_HISTORICALLY_QUALIFIED' || qualification.deploymentAuthorization !== 'NOT_GRANTED' || qualification.deployment !== 'NOT_DEPLOYED' || qualification.candidate?.artifact?.id !== ids[5]) throw new Error('qualified-issuer-qualification-incomplete');
    verifyPinned(join(stage, 'candidate'), candidate.identity, { sourceCommit: candidate.source, sourceTree: candidate.tree }, true);
    const evidence = json(qualification);
    const record = { schemaVersion: 1, status: 'ARTIFACT_QUALIFIED', repository: repo, source: candidate.source, tree: candidate.tree,
      candidate: candidate.artifact, identity: candidate.identity, ci: candidate.ci, producer: candidate.producer, sourcePolicy: blobs,
      historicalDecision: qualification.historicalDecision, historicalEvidenceSha256: hash(evidence), browserEvidence,
      issuer: { workflow: issuerWorkflow, source: process.env.GITHUB_SHA, runId: process.env.GITHUB_RUN_ID, attempt: process.env.GITHUB_RUN_ATTEMPT },
      qualifiedAt: new Date().toISOString(), deploymentAuthorization: 'NOT_GRANTED', deployment: 'NOT_DEPLOYED' };
    writeFileSync(join(stage, 'qualification.json'), evidence, { flag: 'wx', mode: 0o600 });
    writeFileSync(join(stage, 'qualified.json'), json(record), { flag: 'wx', mode: 0o600 });
    return { stage, record };
  } catch (error) { rmSync(stage, { recursive: true, force: true }); throw error; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.cwd() !== root || process.env.GITHUB_REPOSITORY !== repo || process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || process.env.GITHUB_REF !== 'refs/heads/main' || process.env.GITHUB_WORKFLOW_REF !== `${repo}/.github/workflows/qualified-artifact.yml@refs/heads/main` || process.env.GITHUB_WORKFLOW_SHA !== process.env.GITHUB_SHA || !id(process.env.GITHUB_RUN_ID) || !id(process.env.GITHUB_RUN_ATTEMPT) || git('rev-parse', 'HEAD') !== process.env.GITHUB_SHA || git('rev-parse', 'refs/remotes/origin/main') !== process.env.GITHUB_SHA) throw new Error('qualified-issuer-untrusted-invocation');
    await verifyReleaseBContract();
    const ids = ['SOURCE_SHA', 'CI_RUN', 'CI_ATTEMPT', 'PRODUCER_RUN', 'PRODUCER_ATTEMPT', 'ARTIFACT_ID'].map((name) => process.env[name]);
    const { stage } = await issueQualifiedArtifact(ids);
    try { appendFileSync(process.env.GITHUB_OUTPUT, `stage=${stage}\n`); }
    catch (error) { rmSync(stage, { recursive: true, force: true }); throw error; }
    console.log('Artifact qualified; deployment authorization NOT_GRANTED.');
  } catch (error) { console.error(`QUALIFICATION_FAILED: ${error.message}`); process.exitCode = 1; }
}
