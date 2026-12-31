import { RQ1A_VALIDATION_BLOBS } from "./rq1a-source-profile.mjs";
import { execFileSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';

// Interpret one reviewed, source-bound Mirror Shift push run. This establishes
// only that push's browser evidence; it is not cumulative qualification or
// issuer authentication. The caller must obtain metadata and step logs from
// GitHub and verify the source workflow and routing dependency blobs from Git.
// The returned decision is not an authenticated issuer result.
const REPOSITORY = 'chau-hm/view-camera-simulator';
const WORKFLOW = '.github/workflows/mirror-shift-qualification.yml';
const REVIEWED_WORKFLOW = '28afdd9eed1d88749cf3956233ffdb04f30090a9';
const SHA = /^[a-f0-9]{40}$/;
const ID = /^[1-9][0-9]*$/;
const validId = (value) => typeof value === 'number' ? Number.isSafeInteger(value) && value > 0 : typeof value === 'string' && ID.test(value);
const ROUTE = 'Select current-head browser contracts';
const SETUP = 'Install dependencies and Chromium';
const REFLECTION = 'Run Mirror Shift WebGL reflection qualification';
const GATHER = 'Run ordinary Ground Glass gather qualification';

const SEEDED_WORKFLOW = '28cdb0cd1ba372f3ddb357851374fa2dfe610ac2';
const CONTROLS = 'Run Ground Glass optical-response fault controls';
const SEEDED_DEPENDENCIES = {
  'scripts/local-ci/mirror-shift-browser.mjs': 'c8a52bab59c41aa49bc138bc6e01163438c12175',
  'scripts/local-ci/owners.json': 'f67d3f8ed08756771e4226d7acd7be3d11a6852f',
  'scripts/local-ci/selection.mjs': '2fd4b14556e27f3818ae7c77419cd2117626ce06',
  'scripts/local-ci/reporting.mjs': '4eee685234a6eab396000d9031fc9f1ce9f22da3',
  'scripts/local-ci/source-state.mjs': '3077b4e419402e085c09cd942d043a749686a8bd',
  'scripts/e2e-spec-policy.mjs': 'e9280e9b9082c80aca0165531f432c5b8cfb2764',
  'scripts/ci-local.mjs': '7d9bd70b109309c12f534e701c4d95a7aa1e07b4',
  'package.json': '67632e46d4929703cfea38ebb7635f2f3bed58e0',
  'package-lock.json': 'c2c2b080d313809454c394ca3f4c2271443cc988',
  'playwright.config.ts': 'f9b9a508b08748b9d20cc8774a5637305db69c82',
  'playwright.rq3a.config.ts': '4bebff5667e8349f7e0ea26a70afe2c83ef60c35',
  'src/tests/e2e/ground-glass-dof-stability.spec.ts': '5b981ddc5c02edb21c05c518aee0e79961d9c52e',
  'src/tests/e2e/helpers/groundGlassStabilityTap.ts': '67e3985506867a6f50738ec46f960b251547130a',
  'src/tests/render-quality/groundGlassA1OpticalAcceptance.ts': '562e5b172c3b923446137e8475e7f0eb427301dd',
  'src/tests/render-quality/e2e/ground-glass-dof-edge.spec.ts': '22e430c820f6f277d4d36dfedd16f85ca46d04e5',
};
// Exact A2 production-default variant of the seeded workflow. All other
// seeded dependencies retain their canonical #416 identities.
const A2_STABILITY_SPEC = '5fdb4efe9fd5fef2310a0ea951d595f61ecbc1f9';
const A2_SEEDED_DEPENDENCIES = {
  ...SEEDED_DEPENDENCIES,
  'src/tests/e2e/ground-glass-dof-stability.spec.ts': A2_STABILITY_SPEC,
  'src/tests/e2e/helpers/groundGlassStabilityTap.ts': '5facf88ab9c8490750e14a1d20639a4603587519',
  'src/render/GroundGlassRenderSurface.tsx': 'c781b01a618b9587e2ca7886a1af7e24c2b0bfe0',
  'src/render/GroundGlassRTT.tsx': '9fa26c68e6e6fdbd9026fb9a6410fa07c25eb892',
  'src/render/GroundGlassRenderHost.tsx': '7829d042259d5f741d34b1854813c759b3d861db',
  'src/render/groundGlassSceneProfiles.ts': '9c470715c65b786b3cd32ff31fa388d093e4c56e',
  'src/render/groundGlassFrameRequest.ts': 'e4af0484a4c6e6a126ded62b67b25f5cb08e92e0',
  'src/render/sceneSubjectRegistry.tsx': '7c26526ffb7b4b18c950e5f0ffeed5fcb4bad064',
  'src/scenes/presentation/architectureForeground.ts': 'a97f9e327efee7d4ab47b2f0b5dbcc7dfa039fee',
};
const A2_OBLIQUE_VARIATION_DEPENDENCIES = { ...A2_SEEDED_DEPENDENCIES,
  'src/render/sceneSubjectRegistry.tsx': '0437d9e0da732841a3cd591a0ae4764122dcf134',
};
const RQ1A_SEEDED_DEPENDENCIES = Object.freeze({ ...A2_OBLIQUE_VARIATION_DEPENDENCIES, ...RQ1A_VALIDATION_BLOBS });
// One exact successor to the oblique profile. Never mix runner generations.
const SPECIALTY_DEPENDENCIES = Object.freeze({
  ...A2_OBLIQUE_VARIATION_DEPENDENCIES,
  "scripts/ci-local.mjs": "78c7fcb4e0a9dda057a978e66478d548c9141d79",
  "scripts/local-ci/selection.mjs": "164e90b64fc7c55f3d595a1da3298ab99a15c4b3",
  "scripts/local-ci/reporting.mjs": "71e6d8594012583fa11bb97ceb54435845839c27",
});
// PR #444 changes only the macro-depth-of-field lighting in the registry.
// This registry requires the entire specialty tuple, even on older runners.
const HASSELBLAD_DEPENDENCIES = Object.freeze({
  ...SPECIALTY_DEPENDENCIES,
  'src/render/sceneSubjectRegistry.tsx': '7b019d78ad2204e3439c10a3ad03326ab2fdab9e',
});
export const SEEDED_EXTRA_SEEDS = ['1308956167', '2216828045', '2706139994'];
export function browserProfile(blob) {
  if (blob === REVIEWED_WORKFLOW) return 'legacy';
  if (blob === SEEDED_WORKFLOW) return 'seeded';
  return null;
}

// The release owner adds unit tests only. Bind that exact registry to the
// corresponding manifest and the complete existing oblique runner profile.
const releaseOwners = '6d13bb9468cd1b32129afdcb1be0dd7e5f30bb0c';
const RELEASE_DEPENDENCIES = Object.freeze({
  ...A2_OBLIQUE_VARIATION_DEPENDENCIES,
  'scripts/local-ci/owners.json': releaseOwners,
  'scripts/historical-evidence-manifest.json': 'd35124757b9fa617fe47f6e5c08c3409bf6bfceb',
  'scripts/historical-evidence-routing.mjs': '19d87bdc45e8594cbe12990358411ce34b15bc25',
});

// The integrated owner registry is valid only with the activated capture
// router and all of #444's registry and specialty runner dependencies.
const INTEGRATED_RELEASE_DEPENDENCIES = Object.freeze({
  ...HASSELBLAD_DEPENDENCIES,
  'scripts/local-ci/owners.json': '01790f6d60aaa3668b9537bb6c17e226e7018fae',
  'scripts/historical-evidence-manifest.json': RELEASE_DEPENDENCIES['scripts/historical-evidence-manifest.json'],
  'scripts/historical-evidence-routing.mjs': '992bb8f1c27a3034ee506797f959cbb4a1504d85',
});

// The r187 A2 bridge adds exact ownership entries to the activated router.
// Its Mirror runner and remaining release tuple stay on the integrated era.
export const A2_R188_BRIDGE_OWNER_MANIFEST = "cf0c4031ab39d80f38d24b5ce05ff2afe146f371";
const A2_R188_BRIDGE_DEPENDENCIES = Object.freeze({
  ...INTEGRATED_RELEASE_DEPENDENCIES,
  'scripts/historical-evidence-manifest.json': A2_R188_BRIDGE_OWNER_MANIFEST,
});

export function verifyBrowserSource({ source, tree }, workflowBlob, { cwd = process.cwd(), runCommand = execFileSync } = {}) {
  const git = (ref) => runCommand('git', ['rev-parse', '--verify', ref], { cwd, encoding: 'utf8' }).toString().trim();
  if (!SHA.test(source ?? '') || !SHA.test(tree ?? '') || !browserProfile(workflowBlob) ||
      git(`${source}^{tree}`) !== tree || git(`${source}:${WORKFLOW}`) !== workflowBlob) throw new Error('mirror-shift-evidence-unverified:source-profile');
  if (browserProfile(workflowBlob) === 'seeded') {
    const spec = git(`${source}:src/tests/e2e/ground-glass-dof-stability.spec.ts`);
    let dependencies = SEEDED_DEPENDENCIES;
    const owners = git(`${source}:scripts/local-ci/owners.json`);
    const manifest = git(`${source}:scripts/historical-evidence-manifest.json`);
    if (manifest === A2_R188_BRIDGE_OWNER_MANIFEST) {
      dependencies = A2_R188_BRIDGE_DEPENDENCIES;
    } else if (owners === releaseOwners) {
      dependencies = RELEASE_DEPENDENCIES;
    } else if (owners === INTEGRATED_RELEASE_DEPENDENCIES['scripts/local-ci/owners.json']) {
      dependencies = INTEGRATED_RELEASE_DEPENDENCIES;
    } else if (manifest === RELEASE_DEPENDENCIES['scripts/historical-evidence-manifest.json']) {
      throw new Error('mirror-shift-evidence-unverified:dependency:scripts/local-ci/owners.json');
    } else if (spec === A2_STABILITY_SPEC) {
      const registry = git(`${source}:src/render/sceneSubjectRegistry.tsx`);
      if (registry === HASSELBLAD_DEPENDENCIES['src/render/sceneSubjectRegistry.tsx']) {
        dependencies = HASSELBLAD_DEPENDENCIES;
      } else if (registry === A2_OBLIQUE_VARIATION_DEPENDENCIES['src/render/sceneSubjectRegistry.tsx']) {
        if (git(`${source}:scripts/ci-local.mjs`) === SPECIALTY_DEPENDENCIES['scripts/ci-local.mjs']) {
          dependencies = SPECIALTY_DEPENDENCIES;
        } else {
          dependencies = git(`${source}:package.json`) === RQ1A_VALIDATION_BLOBS['package.json']
            ? RQ1A_SEEDED_DEPENDENCIES : A2_OBLIQUE_VARIATION_DEPENDENCIES;
        }
      } else {
        dependencies = A2_SEEDED_DEPENDENCIES;
      }
    }
    for (const [path, expected] of Object.entries(dependencies)) {
      if (git(`${source}:${path}`) !== expected) throw new Error(`mirror-shift-evidence-unverified:dependency:${path}`);
    }
  }
}

export function verifySeededGatherEvidence(gatherLog, controlsLog) {
  const gather = stripVTControlCharacters(gatherLog ?? '');
  const controls = stripVTControlCharacters(controlsLog ?? '');
  // The pinned step runs the first seed via Local CI, whose successful output
  // summarizes the nested runner. The other seeds emit their own evidence.
  if (!gather.includes('PASS: Playwright Chromium: ground-glass-dof-stability.spec.ts') ||
      SEEDED_EXTRA_SEEDS.some((seed) => !gather.includes(`Ground Glass seeded stability evidence {"seed":"${seed}",`))) {
    throw new Error('mirror-shift-evidence-unverified:seeded-gather');
  }
  if (!controls.includes('Ground Glass DOF depth-edge fixture:') || !/\b1 passed\b/.test(controls)) {
    throw new Error('mirror-shift-evidence-unverified:optical-response-controls');
  }
}

export function assessMirrorShiftRun({ source, workflowBlob, run, attempt, jobs, routeLog }) {
  const fail = (reason) => { throw new Error(`mirror-shift-evidence-unverified:${reason}`); };
  if (!SHA.test(source ?? '') || !browserProfile(workflowBlob) || !validId(run?.id) ||
      !Number.isSafeInteger(attempt) || attempt < 1 || run.run_attempt !== attempt || run.path !== WORKFLOW ||
      run.event !== 'push' || run.head_branch !== 'main' || run.head_sha !== source ||
      run.repository?.full_name !== REPOSITORY || run.head_repository?.full_name !== REPOSITORY ||
      run.status !== 'completed' || run.conclusion !== 'success') fail('run');
  if (!Array.isArray(jobs?.jobs) || jobs.total_count !== jobs.jobs.length || jobs.jobs.some((job) =>
    !validId(job.id) || !validId(job.run_id) || String(job.run_id) !== String(run.id) || job.run_attempt !== attempt || job.head_sha !== source) ||
      new Set(jobs.jobs.map((job) => String(job.id))).size !== jobs.jobs.length) fail('job-inventory');
  const matches = jobs.jobs.filter((job) => job.name === 'reflection');
  if (matches.length !== 1 || matches[0].status !== 'completed' || matches[0].conclusion !== 'success' || !Array.isArray(matches[0].steps)) fail('job');
  const numbers = matches[0].steps.map((entry) => entry.number);
  if (numbers.some((number) => !Number.isSafeInteger(number) || number < 1) || new Set(numbers).size !== numbers.length) fail('step-inventory');
  const step = (name, expected) => {
    const entries = matches[0].steps.filter((item) => item.name === name);
    if (entries.length !== 1 || entries[0].status !== 'completed' || entries[0].conclusion !== expected ||
        !Number.isSafeInteger(entries[0].number) || entries[0].number < 1) fail(`step:${name}`);
    return entries[0];
  };
  step('Checkout reviewed head', 'success');
  step('Set up Node.js', 'success');
  const routeStep = step(ROUTE, 'success');
  if (typeof routeLog !== 'string') fail('route-log');
  const decisions = [...routeLog.matchAll(/(?:^|\n)[^\n]*?Inspected ([0-9]+) changed paths\. Mirror Shift reflection: (true|false)\. Shared gather: (true|false)\.(?:\r?$)/gm)];
  if (decisions.length !== 1) fail('route-decision');
  const reflection = decisions[0][2] === 'true', sharedGather = decisions[0][3] === 'true';
  if (sharedGather && !reflection) fail('inconsistent-route');
  step(SETUP, reflection ? 'success' : 'skipped');
  step(REFLECTION, reflection ? 'success' : 'skipped');
  step(GATHER, sharedGather ? 'success' : 'skipped');
  if (browserProfile(workflowBlob) === 'seeded') step(CONTROLS, sharedGather ? 'success' : 'skipped');
  return { status: 'PUSH_BROWSER_EVIDENCE_CONSISTENT', source, runId: String(run.id), attempt, jobId: String(matches[0].id), routeStep: routeStep.number,
    changedPathCount: Number(decisions[0][1]), reflection: reflection ? 'EXECUTED' : 'NOT_APPLICABLE_TO_PUSH',
    sharedGather: sharedGather ? 'EXECUTED' : 'NOT_APPLICABLE_TO_PUSH', cumulativeQualification: 'NOT_ESTABLISHED' };
}

// Reuse only lanes actually executed for this exact source. A skipped lane is
// not cumulative proof and must be supplemented; no older candidate is selected.
export function findExecutedMirrorShiftRun({ source, tree, workflowBlob }, { runCommand = execFileSync } = {}) {
  if (!SHA.test(source ?? '') || !SHA.test(tree ?? '') || !browserProfile(workflowBlob)) return null;
  const gh = (...args) => runCommand('gh', args, { maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).toString('utf8');
  try {
    if (browserProfile(workflowBlob) === 'seeded') verifyBrowserSource({ source, tree }, workflowBlob, { runCommand });
    const pages = JSON.parse(gh('api', '--paginate', '--slurp', `repos/${REPOSITORY}/actions/workflows/mirror-shift-qualification.yml/runs?branch=main&event=push&head_sha=${source}&per_page=100`));
    if (!Array.isArray(pages) || !pages.length || pages.some((page) => !Array.isArray(page?.workflow_runs) || !Number.isSafeInteger(page.total_count))) return null;
    const runs = pages.flatMap((page) => page.workflow_runs);
    if (pages.some((page) => page.total_count !== runs.length) || runs.some((run) => !Number.isSafeInteger(run?.id) || run.id < 1) || new Set(runs.map((run) => run.id)).size !== runs.length) return null;
    runs.sort((a, b) => b.id - a.id);
    for (const listed of runs) {
      if (listed.head_sha !== source || listed.status !== 'completed' || listed.conclusion !== 'success' || !Number.isSafeInteger(listed.run_attempt) || listed.run_attempt < 1) return null;
      const run = JSON.parse(gh('api', `repos/${REPOSITORY}/actions/runs/${listed.id}/attempts/${listed.run_attempt}`));
      if (String(run.id) !== String(listed.id)) return null;
      const jobs = JSON.parse(gh('api', `repos/${REPOSITORY}/actions/runs/${listed.id}/attempts/${listed.run_attempt}/jobs?per_page=100`));
      const job = jobs.jobs?.find((entry) => entry.name === 'reflection');
      const getStep = (name) => {
        const steps = job?.steps?.filter((entry) => entry.name === name);
        if (!validId(job?.id) || steps?.length !== 1 || !Number.isSafeInteger(steps[0].number) || steps[0].number < 1) throw new Error('browser-step-unavailable');
        return gh('api', '--allow-escape-sequences', '-H', 'X-GitHub-Api-Version: 2026-03-10', `repos/${REPOSITORY}/actions/jobs/${job.id}/steps/${steps[0].number}/logs`);
      };
      const routeLog = getStep(ROUTE);
      const result = assessMirrorShiftRun({ source, workflowBlob, run, attempt: listed.run_attempt, jobs, routeLog });
      if (result.reflection !== 'EXECUTED') continue;
      const reflectionLog = getStep(REFLECTION);
      const gatherLog = result.sharedGather === 'EXECUTED' ? getStep(GATHER) : '';
      const seeded = browserProfile(workflowBlob) === 'seeded';
      const controlsLog = seeded && result.sharedGather === 'EXECUTED' ? getStep(CONTROLS) : '';
      if (seeded && result.sharedGather === 'EXECUTED') verifySeededGatherEvidence(gatherLog, controlsLog);
      if (!reflectionLog.trim() || (result.sharedGather === 'EXECUTED' && !gatherLog.trim())) continue;
      return { status: 'MIRROR_SHIFT_SOURCE_RUN_VERIFIED', source, tree, reflection: result.reflection, sharedGather: result.sharedGather, runId: result.runId, attempt: result.attempt, jobId: result.jobId, details: { source, tree, routeLog, reflectionLog, gatherLog, ...(seeded ? { controlsLog } : {}) } };
    }
  } catch { /* Supplemental execution supplies the missing evidence. */ }
  return null;
}
