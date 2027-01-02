import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { browserProfile, SEEDED_EXTRA_SEEDS, verifyBrowserSource, verifySeededGatherEvidence } from './mirror-shift-run-evidence.mjs';

// Execute the existing focused browser contracts against the selected source.
// This is supplemental evidence, not a qualification or an issuer credential.
export function executeMirrorShiftSupplement({ source, tree }, { repositoryRoot = process.cwd(), run = spawnSync, tempRoot = tmpdir(), environment = process.env, lanes = { reflection: true, sharedGather: true } } = {}) {
  if (!/^[a-f0-9]{40}$/.test(source ?? '') || !/^[a-f0-9]{40}$/.test(tree ?? '')) throw new Error('mirror-supplement-invalid-source');
  if (typeof lanes?.reflection !== 'boolean' || typeof lanes?.sharedGather !== 'boolean' || (!lanes.reflection && !lanes.sharedGather)) throw new Error('mirror-supplement-invalid-lanes');
  const startedAt = Date.now();
  const root = resolve(repositoryRoot);
  const temp = mkdtempSync(join(tempRoot, 'vcs-mirror-supplement-'));
  const checkout = join(temp, 'source');
  let added = false;
  const call = (command, args, cwd, env) => {
    const r = run(command, args, { cwd, env, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 600_000 });
    if (r.error || r.status !== 0 || r.signal) {
      const detail = `${r.stdout ?? ''}\n${r.stderr ?? ''}`.slice(-6000);
      throw new Error(`mirror-supplement-command-failed:${command}:${r.error?.message ?? r.signal ?? r.status}\n${detail}`);
    }
    return (r.stdout ?? '').trim();
  };
  const git = (args, cwd = root) => call('git', args, cwd, environment);
  try {
    if (git(['rev-parse', `${source}^{tree}`]) !== tree) throw new Error('mirror-supplement-tree-mismatch');
    const selectedWorkflow = git(['rev-parse', `${source}:.github/workflows/mirror-shift-qualification.yml`]);
    if (!browserProfile(selectedWorkflow)) throw new Error('mirror-supplement-unreviewed-workflow');
    const seeded = browserProfile(selectedWorkflow) === 'seeded';
    if (seeded) verifyBrowserSource({ source, tree }, selectedWorkflow, {
      cwd: root, runCommand: (_command, args) => git(args),
    });
    git(['worktree', 'add', '--detach', checkout, source]);
    added = true;
    const verify = () => {
      if (git(['rev-parse', 'HEAD'], checkout) !== source || git(['rev-parse', 'HEAD^{tree}'], checkout) !== tree || git(['status', '--porcelain'], checkout)) throw new Error('mirror-supplement-source-mutated');
    };
    verify();
    // Do not pass workflow outputs, GitHub tokens, credentials, or the caller's
    // arbitrary environment to source-side install scripts or browser tests.
    const env = { PATH: environment.PATH ?? '', HOME: temp, CI: 'true', npm_config_userconfig: join(temp, 'npmrc') };
    for (const key of ['PLAYWRIGHT_BROWSERS_PATH', 'LANG', 'LC_ALL', 'TMPDIR']) if (environment[key]) env[key] = environment[key];
    call('npm', ['ci', '--no-audit', '--no-fund'], checkout, env);
    const { reflectionLog, gatherLog, controlsLog } = runMirrorLanes(call, checkout, env, lanes, seeded);
    verify();
    return { status: 'MIRROR_SHIFT_SUPPLEMENT_EXECUTED', source, tree, reflection: lanes.reflection ? 'EXECUTED' : 'NOT_RUN', sharedGather: lanes.sharedGather ? 'EXECUTED' : 'NOT_RUN', worktrees: 1, dependencyInstallations: 1, executionMs: Date.now() - startedAt, cleanup: 'REMOVED_ON_SUCCESS', details: { source, tree, reflectionLog, gatherLog, ...(seeded ? { controlsLog } : {}) } };
  } finally {
    try { if (added || existsSync(join(checkout, '.git'))) git(['worktree', 'remove', '--force', checkout]); }
    finally { rmSync(temp, { recursive: true, force: true }); }
  }
}

// Share the actual lane commands. Only historical supplementation owns an
// installation, workflow profile and disposable worktree.
export function runMirrorLanes(call, checkout, env, lanes, seeded) {
  const reflectionLog = lanes.reflection ? call('npm', ['run', 'ci:local:focused', '--', '--verbose', '--owner', 'mirror-shift-reflection',
    '--e2e-spec', 'src/tests/mirror-shift-reflection/mirror-shift-ground-glass-gather-depth.spec.ts',
    '--e2e-spec', 'src/tests/mirror-shift-reflection/mirror-shift-ground-glass-reflection-focus.spec.ts',
    '--e2e-spec', 'src/tests/mirror-shift-reflection/mirror-shift-planar-reflection.spec.ts'], checkout, env) : '';
  let gatherLog = '', controlsLog = '';
  if (lanes.sharedGather) {
    const spec = 'src/tests/e2e/ground-glass-dof-stability.spec.ts';
    const gatherEnv = { ...env, PLAYWRIGHT_SOFTWARE_RENDERER_STANDARD: '1' };
    gatherLog = call('npm', ['run', 'ci:local:focused', '--', '--verbose', '--e2e-spec', spec], checkout,
      seeded ? { ...gatherEnv, GROUND_GLASS_STABILITY_SEED: '2326068016' } : gatherEnv);
    if (seeded) {
      for (const seed of SEEDED_EXTRA_SEEDS) {
        gatherLog += '\n' + call('npx', ['playwright', 'test', '--config=playwright.config.ts', '--project=chromium',
          '--workers=1', '--retries=0', '--reporter=list', '--grep',
          'Architecture \\+ Foreground DOF regression stays finite across Raw RTT toggles', spec], checkout,
        { ...gatherEnv, GROUND_GLASS_STABILITY_SEED: seed });
      }
      controlsLog = call('npm', ['run', 'render-quality:rq3a:verify'], checkout, env);
      verifySeededGatherEvidence(gatherLog, controlsLog);
    }
  }
  return { reflectionLog, gatherLog, controlsLog };
}
