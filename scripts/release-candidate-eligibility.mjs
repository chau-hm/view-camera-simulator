import { RQ1A_VALIDATION_BLOBS } from "./rq1a-source-profile.mjs";
import { REPO, verifyRun, verifyArtifactMetadata } from './release-run-identity.mjs';
export { REPO, verifyRun, verifyArtifactMetadata, REPO_ID, MAX_ARCHIVE } from './release-run-identity.mjs';
// Updating trusted workflow definitions requires independent review of this policy.
export const WORKFLOWS = {
  '.github/workflows/pages.yml': '37490702733b5130bd9ec125e0d41102751ed004',
  '.github/workflows/historical-qualification.yml': '3a449d8f6f896c2cc38252209362daa0778dc6d6',
  '.github/workflows/pages-artifact-pilot.yml': '94b7feb1e0370ac020b24103f581dbc03a2f6643',
};
export const INTEGRATED_PAGES_BLOB = '1f2f97b115ec4baf1b18ab8f3777eabe6efaa81e';
export const RETRIEVAL_PAGES_BLOB = 'c0fad04adc0a77d29397c5c0d3a04f012d98a743';
// Exact historical A2 gate transition and its matching historical lane.
export const A2_PAGES_BLOB = '29e71a0044f32bc8d9000a34029e27d068dedc22';
// Only the legacy deploy job changed. Both producers require the same A2 lane.
export const RETIRED_DEPLOY_PAGES_BLOB = 'a54671efc7797b80a1e404fede05849d744fbd08';
const isA2Pages = (blob) => blob === A2_PAGES_BLOB || blob === RETIRED_DEPLOY_PAGES_BLOB;
export const A2_HISTORICAL_WORKFLOW_BLOB = 'ea4b003250471a26b3546f9ced1a4bb5492df2b2';
export const A2_QUALIFICATION_STEP = 'Require the A2 decision for current source';
export const LOCAL_PAGES_BLOB = 'f48654d560f282f9323cd35fd254befce1fc74d6';
export const LOCAL_HISTORICAL_WORKFLOW_BLOB = '0e5c52bc3773bdd389128b567ea3b9561eaa833e';
export const LOCAL_SOURCE_STEP = 'Verify CI event source and package inputs';
export const isIntegratedPagesBlob = (blob) => blob === INTEGRATED_PAGES_BLOB || hasRetrievalProfile(blob);
export const hasRetrievalProfile = (blob) => blob === RETRIEVAL_PAGES_BLOB || isA2Pages(blob) || blob === LOCAL_PAGES_BLOB;
export const RETRIEVAL_SOURCE_BLOBS = Object.freeze({ 'scripts/retrieve-ci-artifact.mjs': '905c6894b1e499be54e9025001c0308073fedd45', 'scripts/extract-pages-artifact.py': '716bdcc4e0f5ee7d74dbe68faf702672b9919914' });
// The integrated workflow calls source-side build and Preview code. Pin the
// reviewed profile independently of producer-declared manifest metadata.
export const SEEDED_NAVIGATION_SPEC = 'src/tests/scene-variation-e2e/architecture-rise-seeded-materials-subpath-production.spec.ts';
export const SPLIT_SEEDED_NAVIGATION_BLOB = '5cf5f9bc73340259cb599c49d178ed6e3603a854';
export const PAGES_ARTIFACT_SPEC = 'src/tests/scene-variation-e2e/pages-artifact.spec.ts';
export const RELOAD_BUDGET_BLOB = '5aeadf69264119bea346cc950b046b3e37bb367c';
export const INTEGRATED_SOURCE_BLOBS = Object.freeze({
  'scripts/pages-artifact.mjs': '2e5268c81b9ee0cc6ed9fe2b677b82aa1770667d',
  'scripts/pages-artifact-server.mjs': '6f65062056965afa7618696f1116b7fbe65b3956',
  'playwright.pages-artifact.config.ts': '53ded0849a0959728febc143baac6fb0651047cc',
  'package.json': '67632e46d4929703cfea38ebb7635f2f3bed58e0',
  'vite.config.ts': '2d5bd5682141657159e6b99c31f210729e2b62c2',
  'src/tests/e2e/architecture-rise-webgpu-production.spec.ts': '19ba2813a4e259a427dd606ae7a40e402ee17d42',
  [PAGES_ARTIFACT_SPEC]: 'f14aa0bcab77431e020ae2f72b6a667ee2487d3e',
  [SEEDED_NAVIGATION_SPEC]: '667d13eb3714272f98ff9e547491e8b90f7b8e3a',
});
export const RQ1A_BUILD_SOURCE_BLOBS = Object.freeze({
  ...INTEGRATED_SOURCE_BLOBS,
  ...RQ1A_VALIDATION_BLOBS,
  [SEEDED_NAVIGATION_SPEC]: SPLIT_SEEDED_NAVIGATION_BLOB,
  "package-lock.json": "c2c2b080d313809454c394ca3f4c2271443cc988",
});

// These are whole reviewed build inventories, not independent file allowlists.
export const SPLIT_BUILD_SOURCE_BLOBS = Object.freeze({
  ...INTEGRATED_SOURCE_BLOBS,
  [SEEDED_NAVIGATION_SPEC]: SPLIT_SEEDED_NAVIGATION_BLOB,
});
export const RELOAD_BUDGET_BUILD_SOURCE_BLOBS = Object.freeze({
  ...SPLIT_BUILD_SOURCE_BLOBS,
  [PAGES_ARTIFACT_SPEC]: RELOAD_BUDGET_BLOB,
});
export const RQ1A_RELOAD_BUDGET_BUILD_SOURCE_BLOBS = Object.freeze({
  ...RQ1A_BUILD_SOURCE_BLOBS,
  [PAGES_ARTIFACT_SPEC]: RELOAD_BUDGET_BLOB,
});

// Callers first collect the integrated inventory, including workflow, package,
// seeded journey and Pages spec. The selected inventory then supplies any
// additional required inputs (the RQ1-A lock and Local CI tuple).
export function integratedBuildProfile(blobs) {
  const pages = blobs['.github/workflows/pages.yml'];
  if (pages === INTEGRATED_PAGES_BLOB) return INTEGRATED_SOURCE_BLOBS;
  // CI verifies the package scripts and settings at this source. Preflight
  // binds the complete tree and checks the actual lock against the pinned
  // artifact manifest. Neither package blob is a standing grant of trust.
  if (pages === LOCAL_PAGES_BLOB) return {
    ...RELOAD_BUDGET_BUILD_SOURCE_BLOBS,
    'package.json': null,
    'package-lock.json': null,
    'scripts/ground-glass-a2/qualification-source.mjs': '151da53f23f7bbf209dba23fa57c77820d248fd7',
  };
  // The A2 transition was reviewed only with the split journey, reload
  // budget and original package. Never infer another era from individual files.
  if (isA2Pages(pages)) return {
    ...RELOAD_BUDGET_BUILD_SOURCE_BLOBS,
    'scripts/require-a2-qualification.mjs': 'd3f6c33d12b461e71afcdac14b97900a58ce15b0',
  };
  if (pages !== RETRIEVAL_PAGES_BLOB) return null;
  if (blobs['package.json'] === RQ1A_VALIDATION_BLOBS['package.json']) {
    return blobs[PAGES_ARTIFACT_SPEC] === RELOAD_BUDGET_BLOB
      ? RQ1A_RELOAD_BUDGET_BUILD_SOURCE_BLOBS : RQ1A_BUILD_SOURCE_BLOBS;
  }
  if (blobs[SEEDED_NAVIGATION_SPEC] === SPLIT_SEEDED_NAVIGATION_BLOB) {
    return blobs[PAGES_ARTIFACT_SPEC] === RELOAD_BUDGET_BLOB
      ? RELOAD_BUDGET_BUILD_SOURCE_BLOBS : SPLIT_BUILD_SOURCE_BLOBS;
  }
  return INTEGRATED_SOURCE_BLOBS;
}

export function verifyIntegratedBuildProfile(blobs) {
  const profile = integratedBuildProfile(blobs);
  if (!profile) {
    const pages = blobs['.github/workflows/pages.yml'];
    if (pages === WORKFLOWS['.github/workflows/pages.yml']) return;
    if (typeof pages !== 'string') throw new Error('UNVERIFIED:source workflow unavailable');
    fail('unreviewed pages workflow');
  }
  for (const [path, expected] of Object.entries(profile)) {
    if (typeof blobs[path] !== 'string') throw new Error('UNVERIFIED:source build profile unavailable');
    if (expected === null ? !/^[a-f0-9]{40}$/.test(blobs[path]) : blobs[path] !== expected) fail(`unreviewed integrated build profile: ${path}`);
  }
}

export const CI_STEPS = ['Checkout', 'Require successful historical qualification and fail-open routing', 'Lint', 'Type-check', 'Unit and integration tests', 'Run ordinary Chromium application smoke', 'Verify production preview WebGL isolation', 'Validate M7R broad E2E recovery evidence integrity', 'Validate M7V E2E qualification lane and skip governance policy'];
export const PRODUCER_STEPS = ['Test artifact and workflow contracts', 'Build and identify candidate', 'Pin original identity outside the candidate', 'Test prebuilt candidate', 'Verify unchanged payload', 'Retain candidate and identity', 'Retrieve retained candidate into a fresh directory', 'Verify retained candidate'];
const fail = (message) => { throw new Error(message.startsWith('UNVERIFIED:') ? message : `INELIGIBLE:${message}`); };

export function validateJobInventory(response, run, attempt, source) {
  if (!Array.isArray(response?.jobs) || response.total_count !== response.jobs.length || response.jobs.some((job) => !job || typeof job !== 'object' || String(job.run_id) !== String(run) || job.run_attempt !== Number(attempt) || job.head_sha !== source)) throw new Error('UNVERIFIED:Incomplete or mismatched attempt job list');
  return response.jobs;
}

export function requireJob(jobs, name, steps) {
  const selected = jobs.filter((job) => job.name === name);
  if (selected.length !== 1) fail(`UNVERIFIED:Required job missing or ambiguous: ${name}`);
  if (selected[0].status !== 'completed' || !selected[0].conclusion || !Array.isArray(selected[0].steps)) fail(`UNVERIFIED:Required job incomplete: ${name}`);
  if (selected[0].conclusion !== 'success') fail(`Required job failed: ${name}`);
  for (const name of steps) {
    const matches = selected[0].steps.filter((step) => step.name === name);
    if (matches.length !== 1 || matches[0].status !== 'completed' || !matches[0].conclusion) fail(`UNVERIFIED:Required step missing, ambiguous or incomplete: ${name}`);
    if (matches[0].conclusion !== 'success') fail(`Required step failed: ${name}`);
  }
  return selected[0];
}

// Metadata-only decision; transport, logs and contents are verified later.
export function assessCandidateMetadata({ source, ciId, ciAttempt, producerId, producerAttempt, artifactId, blobs, ciRun, ciJobs, producerRun, producerJobs, artifact, now = Date.now() }) {
  try {
    if (![source, ciId, ciAttempt, producerId, producerAttempt, artifactId].every((v) => typeof v === 'string' && v.length) || !blobs || !ciRun || !Array.isArray(ciJobs) || !artifact) throw new Error('UNVERIFIED:missing metadata');
    if (!/^[a-f0-9]{40}$/.test(source) || ![ciId, ciAttempt, producerId, producerAttempt, artifactId].every((id) => /^[1-9][0-9]{0,15}$/.test(id))) throw new Error('UNVERIFIED:invalid metadata identifiers');
    for (const path of Object.keys(WORKFLOWS)) if (typeof blobs[path] !== 'string') throw new Error('UNVERIFIED:source workflow unavailable');
    const pagesBlob = blobs['.github/workflows/pages.yml'];
    if (pagesBlob !== WORKFLOWS['.github/workflows/pages.yml'] && !isIntegratedPagesBlob(pagesBlob)) fail('unreviewed pages workflow');
    const integratedCI = isIntegratedPagesBlob(pagesBlob);
    const local = pagesBlob === LOCAL_PAGES_BLOB;
    const a2Gated = isA2Pages(pagesBlob);
    if (hasRetrievalProfile(pagesBlob)) for (const [path, expected] of Object.entries(RETRIEVAL_SOURCE_BLOBS)) {
      if (typeof blobs[path] !== 'string') throw new Error('UNVERIFIED:retrieval profile unavailable');
      if (blobs[path] !== expected) fail(`unreviewed retrieval profile: ${path}`);
    }
    // The old Pages workflow used the separately verified two-run producer and
    // did not impose the integrated source build inventory.
    if (integratedCI) verifyIntegratedBuildProfile(blobs);
    for (const [path, expected] of Object.entries(WORKFLOWS)) {
      if (path === '.github/workflows/pages.yml') continue;
      const reviewedBlob = path !== '.github/workflows/historical-qualification.yml' ? expected
        : local ? LOCAL_HISTORICAL_WORKFLOW_BLOB : a2Gated ? A2_HISTORICAL_WORKFLOW_BLOB : expected;
      if (blobs[path] !== reviewedBlob) fail(`unreviewed workflow: ${path}`);
    }
    const policy = integratedCI && ciId === producerId && ciAttempt === producerAttempt ? 'main-ci-integrated-v1' : 'historical-two-run-v1';
    if (local && policy !== 'main-ci-integrated-v1') fail('local-first policy requires the exact integrated producer');
    if (!artifact.workflow_run || artifact.workflow_run.id == null || !artifact.workflow_run.head_sha || !artifact.workflow_run.head_branch || artifact.workflow_run.repository_id == null || artifact.workflow_run.head_repository_id == null || artifact.id == null || !artifact.name || artifact.expired == null || !artifact.digest || artifact.size_in_bytes == null || !artifact.created_at || !artifact.expires_at) throw new Error('UNVERIFIED:incomplete artifact metadata');
    verifyArtifactMetadata(artifact, { artifactId, producerId, attempt: producerAttempt, source, now });
    if (ciRun.id == null || ciRun.run_attempt == null || !ciRun.path || ciRun.workflow_id == null || !ciRun.event || !ciRun.head_sha || !ciRun.head_branch || ciRun.status !== 'completed' || !ciRun.conclusion || !ciRun.repository?.full_name || !ciRun.head_repository?.full_name) throw new Error('UNVERIFIED:incomplete CI metadata');
    verifyRun(ciRun, { id: ciId, attempt: ciAttempt, source, path: '.github/workflows/pages.yml', event: 'push', workflowId: 304398257 });
    requireJob(ciJobs, 'feature-push-routing', ['Allow full CI for non-feature-push events']);
    requireJob(ciJobs, 'feature-push-validation-gate', ['Allow full CI unless exact PR validation covers this push']);
    const ciJob = requireJob(ciJobs, 'ci', integratedCI ? [...CI_STEPS, ...PRODUCER_STEPS.filter((s) => s !== 'Test artifact and workflow contracts')] : CI_STEPS);
    const historicalSteps = ['Classify changes and run required historical qualification', 'Preserve machine-readable qualification result'];
    if (a2Gated) historicalSteps.push(A2_QUALIFICATION_STEP);
    if (local) historicalSteps.push(LOCAL_SOURCE_STEP);
    requireJob(ciJobs, 'historical-qualification / Historical evidence decision', historicalSteps);
    let producerJob = ciJob;
    if (policy !== 'main-ci-integrated-v1') {
      if (!producerRun || !Array.isArray(producerJobs) || producerRun.id == null || producerRun.run_attempt == null || !producerRun.path || producerRun.workflow_id == null || !producerRun.event || !producerRun.head_sha || !producerRun.head_branch || !producerRun.repository?.full_name || !producerRun.head_repository?.full_name || producerRun.status !== 'completed' || !producerRun.conclusion) throw new Error('UNVERIFIED:incomplete producer metadata');
      verifyRun(producerRun, { id: producerId, attempt: producerAttempt, source, path: '.github/workflows/pages-artifact-pilot.yml', event: 'workflow_dispatch', workflowId: 432187587 });
      producerJob = requireJob(producerJobs, 'prepare', PRODUCER_STEPS);
    }
    return { state: 'ELIGIBLE_FOR_PREFLIGHT', policy, producerJob };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    // Missing/duplicate jobs and missing steps are ambiguous, not evidence of failure.
    const ineligible = reason.startsWith('INELIGIBLE:');
    return { state: ineligible ? 'INELIGIBLE' : 'UNVERIFIED', reason };
  }
}
