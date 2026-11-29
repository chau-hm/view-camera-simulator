import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verify, verifyPinned } from './pages-artifact.mjs';

// This is a local content rehearsal only. Neither the candidate nor the pin is
// authorization; a future trusted workflow must establish both independently.
export function rehearsePackage(candidate, pin) {
  const identity = verifyPinned(candidate, pin, { sourceCommit: pin.sourceCommit, sourceTree: pin.sourceTree }, true);
  const staging = mkdtempSync(join(tmpdir(), 'vcs-pages-package-'));
  try {
    const archive = join(staging, 'artifact.tar');
    const unpacked = join(staging, 'unpacked');
    execFileSync('python3', [join(dirname(fileURLToPath(import.meta.url)), 'release-pages-package.py'), join(candidate, 'payload'), join(candidate, 'manifest.json'), archive, unpacked], { stdio: ['ignore', 'ignore', 'pipe'] });
    const manifest = JSON.parse(readFileSync(join(candidate, 'manifest.json'), 'utf8'));
    const packaged = verify(unpacked, manifest, { sourceCommit: pin.sourceCommit, sourceTree: pin.sourceTree });
    const after = verifyPinned(candidate, pin, { sourceCommit: pin.sourceCommit, sourceTree: pin.sourceTree }, true);
    if (JSON.stringify(identity) !== JSON.stringify(after) || packaged.contentDigest !== identity.contentDigest) throw new Error('package identity changed');
    return { status: 'LOCAL_PACKAGE_REHEARSAL_VERIFIED', identity, package: packaged, packagingOperations: 1, applicationBuilds: 0, ordinaryCiReruns: 0, deploymentAuthorization: 'NOT_GRANTED', deployment: 'NOT_DEPLOYED' };
  } finally { rmSync(staging, { recursive: true, force: true }); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 4) throw new Error('Usage: node scripts/release-pages-rehearsal.mjs <candidate> <independent-pin.json>');
    console.log(JSON.stringify(rehearsePackage(resolve(process.argv[2]), JSON.parse(readFileSync(process.argv[3], 'utf8'))), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
