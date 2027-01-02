// Private originals for independent review. No dispatch, installation or receipt.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, release } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { qualificationSource } from './ground-glass-a2/qualification-source.mjs';
import { runMirrorLanes } from './mirror-shift-supplement.mjs';
import { verifySeededGatherEvidence } from './mirror-shift-run-evidence.mjs';
import { verifyPinned } from './pages-artifact.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const git = (...args) => execFileSync('git', ['--no-replace-objects', ...args], { encoding: 'utf8' }).trim();

// Reuse only on the measured head or its exact reviewed normal merge.
// Callers independently authenticate the event, base and target from GitHub.
export function equivalentTarget(root, measured, target, base) {
  const original = qualificationSource(root, measured.source);
  if (original.tree !== measured.tree || JSON.stringify(original.parents) !== JSON.stringify(measured.parents)) throw Error('original-source-mismatch');
  if (target === original.source && base === undefined) return original;
  if (!base) throw Error('expected-merge-base-required');
  const merge = qualificationSource(root, target, { base, feature: original.source });
  if (merge.tree !== original.tree) throw Error('changed-content');
  return merge;
}

// Bind actual files including native tools, shims and executable modes. The
// reviewer must still establish provenance before running a changed graph.
export function installedDigest(root, modules = false) {
  const digest = createHash('sha256');
  if (!lstatSync(root).isDirectory()) throw Error('expected-real-directory');
  function walk(dir) {
    for (const name of readdirSync(join(root, dir)).sort()) {
      if (!dir && modules && ['.vite', '.vite-temp', '.tmp'].includes(name)) continue;
      const path = join(dir, name), file = join(root, path), stat = lstatSync(file);
      if (stat.isDirectory()) { walk(path); continue; }
      if (!stat.isFile() && !(stat.isSymbolicLink() && realpathSync(file).startsWith(realpathSync(root) + sep))) throw Error('unexpected-tool-path:' + path);
      digest.update(JSON.stringify([path, stat.mode, stat.isFile() ? hash(readFileSync(file)) : readlinkSync(file)]));
    }
  }
  walk('');
  return digest.digest('hex');
}

export function verifyInstall(root) {
  const locked = json(join(root, 'package-lock.json')).packages;
  const installed = json(join(root, 'node_modules/.package-lock.json')).packages;
  for (const path of new Set([...Object.keys(locked), ...Object.keys(installed)])) {
    if (!path || (!installed[path] && locked[path]?.optional)) continue;
    const wanted = locked[path], actual = installed[path];
    if (!wanted?.integrity || wanted.integrity !== actual?.integrity || wanted.version !== actual.version ||
        wanted.resolved !== actual.resolved || json(join(root, path, 'package.json')).version !== actual.version) {
      throw Error('unmatched-install:' + path);
    }
  }
  return installedDigest(join(root, 'node_modules'), true);
}

export function verifyCheckout(root) {
  // Exclude only the generated subtree before Git collapses it into .agents/output/.
  for (const path of ['.agents', '.agents/output', '.agents/output/ci-local']) {
    const entry = lstatSync(join(root, path), { throwIfNoEntry: false });
    if (entry && !entry.isDirectory()) throw Error('use-clean-isolated-checkout:' + path);
  }
  const ignored = execFileSync('git', ['--no-replace-objects', '-C', root, 'ls-files', '--others', '--ignored',
    '--exclude-standard', '--directory', '--no-empty-directory', '-z', '--', '.', ':(exclude,top,literal).agents/output/ci-local/'],
  { encoding: 'utf8' });
  if (git('-C', root, 'status', '--porcelain', '--untracked-files=all') || ignored.split('\0').some(p => p &&
      !['node_modules/', 'dist/', 'test-results/', 'playwright-report/'].includes(p))) {
    throw Error('use-clean-isolated-checkout:' + ignored.slice(0, 200));
  }
  if (git('-C', root, 'ls-files', '-v').split('\n').some(row => !row.startsWith('H '))) throw Error('hidden-index-state');
}

function inputs(cache) {
  verifyCheckout('.');
  const shell = json('node_modules/playwright-core/browsers.json').browsers.find(b => b.name === 'chromium-headless-shell');
  return { ...qualificationSource('.', git('rev-parse', 'HEAD')), platform: [process.platform, process.arch, release()],
    node: process.version, nodeSha256: hash(readFileSync(process.execPath)), lock: hash(readFileSync('package-lock.json')),
    installed: verifyInstall('.'), shell, shellDigest: installedDigest(join(cache, 'chromium_headless_shell-' + shell.revision)) };
}

export function checkLanes({ reflectionLog, gatherLog, controlsLog }) {
  for (const name of ['ground-glass-gather-depth', 'ground-glass-reflection-focus', 'planar-reflection']) {
    if (!stripVTControlCharacters(reflectionLog).includes('PASS: Playwright Mirror Shift WebGL: mirror-shift-' + name + '.spec.ts')) throw Error('missing-reflection:' + name);
  }
  verifySeededGatherEvidence(gatherLog, controlsLog);
}

function main([mode, path, expected, target, base, ...rest]) {
  const run = mode === 'run';
  if (!path || rest.length || (run ? expected !== undefined : mode !== 'verify' || !/^[a-f0-9]{64}$/.test(expected))) {
    throw Error('usage: run OUT | verify OUT REVIEWED_SHA256 [MERGE BASE]');
  }
  const root = process.cwd(), out = resolve(path);
  if (run) {
    if (readdirSync('node_modules').includes('.vite') && readdirSync('node_modules/.vite').some(p => p !== 'vitest')) {
      throw Error('use-fresh-vite-cache');
    }
    if (realpathSync(dirname(out)).startsWith(root + sep) || realpathSync(dirname(out)) === root) throw Error('external-output-required');
    mkdirSync(out, { mode: 0o700 });
  }
  if (realpathSync(out) === root || realpathSync(out).startsWith(root + sep)) throw Error('external-output-required');
  const cache = realpathSync(process.env.PLAYWRIGHT_BROWSERS_PATH);
  const before = inputs(cache);
  const { source, tree, lock } = before;
  const home = mkdtempSync(join(tmpdir(), 'review-browser-'));
  const env = { PATH: dirname(process.execPath) + ':/usr/bin:/bin:/usr/sbin:/sbin', CI: 'true', HOME: home,
    TMPDIR: home, PLAYWRIGHT_BROWSERS_PATH: cache, npm_config_offline: 'true' };
  const file = name => join(out, name);
  const cli = (name, args, settings = env, command = process.execPath) => {
    const fd = openSync(file(name), 'wx');
    try { execFileSync(command, args, { env: settings, stdio: ['ignore', fd, fd], timeout: 600_000 }); }
    finally { closeSync(fd); }
  };
  const science = action => ['--experimental-strip-types', 'scripts/ground-glass-a2/candidate-execution.mjs', action, root, source, file('raw')];
  const candidate = file('candidate'), report = file('assessment.json');
  const index = file('index.json');
  try {
    if (run) {
      cli('capture.log', [...science('capture'), file('fixtures')]);
      cli('assessment.log', [...science('assess'), report]);
      let step = 0;
      const lanes = runMirrorLanes((cmd, args, cwd, settings) => {
        const name = 'mirror-' + ++step + '.log';
        cli(name, args, settings, cmd);
        return readFileSync(file(name), 'utf8');
      }, root, env, { reflection: true, sharedGather: true }, true);
      checkLanes(lanes);
      cli('build.log', ['scripts/pages-artifact.mjs', 'prepare', candidate]);
      cli('pin.log', ['scripts/pages-artifact.mjs', 'pin', candidate, file('pin.json'), source, tree]);
      cli('prebuilt.log', ['node_modules/playwright/cli.js', 'test', '--config=playwright.pages-artifact.config.ts',
        '--project=chromium-pages-artifact', '--workers=1', '--retries=0', '--reporter=list,json'],
      { ...env, VCS_PAGES_ARTIFACT: join(candidate, 'payload'), PLAYWRIGHT_JSON_OUTPUT_FILE: file('prebuilt.json') });
    } else if (hash(readFileSync(index)) !== expected) throw Error('review-digest-mismatch');

    const scienceResult = JSON.parse(execFileSync(process.execPath, [...science('reassess'), report], { env, encoding: 'utf8' }));
    const payload = verifyPinned(candidate, json(file('pin.json')), { sourceCommit: source, sourceTree: tree, packageLockSha256: lock });
    const { expected: passed, unexpected, skipped, flaky } = json(file('prebuilt.json')).stats;
    if (!(passed > 0 && unexpected === 0 && skipped === 0 && flaky === 0)) throw Error('prebuilt-incomplete');
    const mirror = [1, 2, 3, 4, 5, 6].map(i => 'mirror-' + i + '.log');
    const logs = mirror.map(name => readFileSync(file(name), 'utf8'));
    checkLanes({ reflectionLog: logs[0], gatherLog: logs.slice(1, 5).join('\n'), controlsLog: logs[5] });
    if (JSON.stringify(inputs(cache)) !== JSON.stringify(before)) throw Error('measurement-inputs-changed');
    const evidence = [...mirror, 'capture.log', 'assessment.log', 'prebuilt.json', 'prebuilt.log', 'build.log', 'pin.log'];
    const bytes = JSON.stringify({ provenance: 'local', measured: before, scienceResult, payload,
      files: evidence.map(name => [name, hash(readFileSync(file(name)))]) }, null, 2) + '\n';
    if (run) writeFileSync(index, bytes, { flag: 'wx' });
    else if (hash(bytes) !== expected) throw Error('changed-review-inputs');
    console.log(JSON.stringify({ measured: source, target: equivalentTarget(root, before, target ?? source, base),
      contentDigest: payload.contentDigest, reviewSha256: hash(bytes), independentReviewRequired: true }));
  } finally { rmSync(home, { recursive: true, force: true }); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
