// Opt-in, offline integration check. From a trusted installation run:
//   node scripts/local-ci/qualification-impact-replay.mjs
// The target checkout must already have the listed PR heads and trusted policies.
// Missing objects yield an incomplete result, never an exemption or a fetch.
// Each receipt points to the pull_request historical artifact for run/attempt,
// not the verdict of the surrounding workflow. The tool inspects the head tree;
// equality with the hosted merge tree is independently known only where recorded.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const entryPath = fileURLToPath(import.meta.url);
const cli = join(dirname(entryPath), 'qualification-impact.mjs');
const before428 = 'e582eb023498b9bdc4b9cf396d1a2f572cdd2774';
const after428 = '88d05dfc41df8f037b3799f2c8ce2fdd8b81316b';
const all14 = [...'EFGHIJKLMNOPQW'].map(letter => 'M7' + letter);
const receipts = [
  { pr: 418, run: 48438929309, attempt: 1, artifact: 16351520785,
    base: 'e582eb023498b9bdc4b9cf396d1a2f572cdd2774', head: 'fdeb56784999f09d5ec9924cd1bc6f07d1927c78',
    merge: 'c173eac92d2de5a2fadf25cc7309030a3f600557',
    zipSha256: '76938d3d3ca6881f0921212775032d43ccb07ce339ede4e59949b4cacc6100ae', jsonSha256: 'e86d53371c788e8657b308a369e4ebf05eb1fc42837c883fe18c997a5167ba73',
    families: all14, unresolved: ["scripts/dream-loop/capture.mjs","src/tests/e2e/dream-loop-capture.spec.ts","src/tests/helpers/dreamLoopCaptureReadiness.ts","src/tests/unit/dreamLoopCaptureReadiness.test.ts"] },
  { pr: 420, run: 48328457200, attempt: 1, artifact: 16295619574,
    base: '99f17a7e267a35be0d044086c5618606855f449a', head: 'ddb510053bb849277efa043ba194f80152f970fd',
    merge: 'beb08fcffe86372cb656bcc6b7287a1435d2ab56',
    zipSha256: '139e01914286f232d9d2d633dbd364aee02689e903254d9ca7f31ac02f6e8fb9', jsonSha256: '6d6bb5783e469397640ee939522d1f78ab9018a461a4c94f05913d4652daf97a',
    families: [], unresolved: [] },
  { pr: 422, run: 48340100020, attempt: 1, artifact: 16303307125,
    base: '17a313f3fccf7da0977330fd85fd28479637ee94', head: '08111f742359f6b81a08df762929cd88151b950d',
    merge: '429d9da950adc061f15ea85dba7a1bacb38b46ca',
    zipSha256: '4d91e57eed204d9d5144b27bed24dfaea2171e4dba353a7388ad260626512f33', jsonSha256: 'b099ef6814bff150d395df416b3bd9fa0b31f62236d6f621a756c8aaf9942b5d',
    families: all14, unresolved: [] },
  { pr: 425, run: 48341684347, attempt: 1, artifact: 16304345862,
    base: '08111f742359f6b81a08df762929cd88151b950d', head: 'ff75412c9e942a277e3ab7e32a87de0208eac395',
    merge: '20109e5d8193a37caf9560e0b17e23c78efc8c21',
    zipSha256: '201ae287852a73533bf8135a442601678c690e389a492361115f4b4461a7ce85', jsonSha256: 'b8a7008223124dce1b5e0ddd616922e3a24d05d69fddd883a0f00ecf898dca7b',
    families: [], unresolved: [] },
  { pr: 426, run: 48352922532, attempt: 1, artifact: 16307608765,
    base: 'ff75412c9e942a277e3ab7e32a87de0208eac395', head: 'ea06efb4068dba1df90c92f2e8dd8ad9e0e9aeb6',
    merge: '07ad43f20120ef2d8a9962661e4e9f9c536930ad',
    zipSha256: '78efaa7dae4ec5687b1e416d63e8fe7ecb97c10125c2a86423880aa07a595601', jsonSha256: '10d5b01edb38cbc564cfd5abb1bffa2e314f27dd31d1fd31de138ea04861f6d6',
    families: [], unresolved: [] },
  { pr: 427, run: 48354323348, attempt: 1, artifact: 16309673555,
    base: '08111f742359f6b81a08df762929cd88151b950d', head: '1097a81c6b71df32aa622679e5a7caf44d39bdbe',
    merge: '6c89c67b4f5c4e994864378703e7bb0094537836',
    zipSha256: '163ca675ceba91e420ad9d84a11c3ee07763a310665e1854def2e759fcfa90ce', jsonSha256: '5f26400b77e33a0c741845a0dcf3626ceed6d7ed8bb407b0b27ee980591da7b4',
    families: all14, unresolved: ["src/tests/render-quality/e2e/lightingEvidence.ts"] },
  { pr: 429, run: 48558650770, attempt: 1, artifact: 16413035399,
    base: '88d05dfc41df8f037b3799f2c8ce2fdd8b81316b', head: '46d83ad9e3450095c8269c77a57ef4cfd51113c2',
    merge: '9c36306976cfde9ab7339e33273b7f6362c978e2', mergeTree: '93211f50716518e763135eb53d6ec349130689db',
    zipSha256: 'e628ae3296a058d86a27cd2cc6a1151d3a1957e0272557b709ad2e5abf15c1d7', jsonSha256: '08e1c500136f0fb3dc5cd02c110bc21625aa18ac2b60d1dc885ad0962261e8fc',
    families: all14, unresolved: [] },
  { pr: 430, run: 48559519706, attempt: 1, artifact: 16412761380,
    base: '88d05dfc41df8f037b3799f2c8ce2fdd8b81316b', head: '60d998a8494255a92dc6934681262b00ebac5865',
    merge: '7faa5d4c2a18f53b5c7d77c6110b1b86494ea226', mergeTree: '9beeb82a49fdcd7c6ce0a8badced68cde3fae776',
    zipSha256: '36c5d98afd362fbf0e13fce8a770eab0a5369494d51051c135effcbecb53e3ac', jsonSha256: 'd1e666eaf547077a46fc15dd666b88058b53c079f4aabacfaad53e49997374d1',
    families: [], unresolved: [] },
];
// #429 adds both paths to its source-side sharedQualificationPaths. A trusted
// main projection must retain the unresolved result when inspecting that PR.
const mainOnlyUnknown = ['scripts/ground-glass-a2/historical-profile.d.mts', 'scripts/ground-glass-a2/historical-profile.mjs'];
const ordinary = ['Lint', 'Type-check', 'Unit and integration tests', 'Run ordinary Chromium application smoke',
  'Verify production preview WebGL isolation', 'Validate M7R broad E2E recovery evidence integrity',
  'Validate M7V E2E qualification lane and skip governance policy'];
const sorted = a => [...a].sort();

function compare(receipt, policy, newer418 = false) {
  const { base, head } = receipt;
  const start = performance.now();
  const child = spawnSync(process.execPath, [cli, '--base', base, '--head', head, '--policy', policy, '--json'],
    { encoding: 'utf8', maxBuffer: 48 * 1024 * 1024 });
  assert.ifError(child.error);
  const report = JSON.parse(child.stdout);
  return { ...checkProjection(receipt, policy, report, child.status, newer418), elapsedMs: Math.round(performance.now() - start) };
}

// Compare an observation to its named receipt. No Git lookup, dispatch or qualification.
export function checkProjection(receipt, policy, report, status, newer418 = false) {
  const { pr, base, head } = receipt;
  assert.equal(report.advisory, true);
  assert.equal(report.qualification, 'UNASSESSED');
  if (status === 2 && report.comparison === 'incomplete') {
    return { comparison: 'incomplete', detail: report.uncertainty ?? report.reasons ?? 'See the CLI report for these exact inputs.' };
  }
  assert.equal(status, 0);
  assert.equal(report.comparison, 'complete');
  assert.deepEqual([report.base, report.head, report.policy], [base, head, policy]);
  assert.notEqual(head, receipt.merge);
  if (receipt.mergeTree) assert.equal(report.tree, receipt.mergeTree, 'published merge object tree and inspected head tree');
  const families = sorted(report.historical.families);
  const unknown = sorted(report.historical.unresolved);
  assert.deepEqual(families, sorted(newer418 ? [] : receipt.families));
  assert.deepEqual(unknown, sorted(newer418 ? [] : pr === 429 ? mainOnlyUnknown : receipt.unresolved));
  if (pr === 420 || pr === 430) {
    for (const name of ordinary) assert.ok(report.ordinary.requiredSteps.includes(name), 'missing ordinary requirement ' + name);
  }
  if ([422, 425, 426, 427].includes(pr)) {
    const p = report.profiles.inputs.find(x => x.path === 'package.json');
    assert.ok(p);
    // These frozen policy revisions predate the RQ1-A build contract even
    // though the inspected candidates include its package and runner.
    assert.ok(report.profiles.inputs.every(row => !Object.hasOwn(row.declaredSourceEraOperands, 'rq1aBuild')));
    assert.ok(!report.profiles.inputs.some(row => row.path === 'scripts/ci-local.mjs'));
    assert.notEqual(p.policyBlob, p.headBlob);
    assert.equal(p.changedInPr, pr === 422);
    assert.equal(p.inherited, pr !== 422);
  }
  if (pr === 426) {
    assert.equal(report.profiles.mirror.sourceBytes, 'review-required-or-unavailable');
    assert.match(report.profiles.mirror.reason, /dependency:scripts\/local-ci\/owners\.json/);
    assert.match(JSON.stringify(report.profiles.notEvaluated), /mirror.*browser.*execution/i);
  }
  return { comparison: 'checked',
    families, unresolved: unknown, ...(pr === 426 ? { mirrorSource: report.profiles.mirror } : {}), hostedFamilies: receipt.families, hostedUnresolved: receipt.unresolved,
    interpretation: newer418 ? 'Later policy recognizes the exact Dream Loop inputs. The old receipt is unchanged.'
      : pr === 429 ? 'PR-side manifest adds the two shared paths. Trusted main retains both unresolved.'
      : 'Family and unresolved path sets agree with the frozen receipt.' };
}

if (process.argv[1] && resolve(process.argv[1]) === entryPath) {
  const observations = [];
  for (const receipt of receipts) {
    const policy = receipt.pr < 429 ? before428 : after428;
    for (const revision of receipt.pr === 418 ? [policy, after428] : [policy]) {
      const identity = { pr: receipt.pr, policy: revision, base: receipt.base, head: receipt.head, hostedMerge: receipt.merge,
        run: receipt.run, attempt: receipt.attempt, artifact: receipt.artifact,
        artifactZipSha256: receipt.zipSha256, artifactJsonSha256: receipt.jsonSha256 };
      try { observations.push({ ...identity, ...compare(receipt, revision, receipt.pr === 418 && revision === after428) }); }
      catch (error) { observations.push({ ...identity, comparison: 'mismatch-or-error', detail: String(error.message) }); }
    }
  }
  console.log(JSON.stringify({ advisory: true, qualification: 'UNASSESSED', observations }, null, 2));
  process.exitCode = observations.some(x => x.comparison === 'mismatch-or-error') ? 1
    : observations.some(x => x.comparison === 'incomplete') ? 2 : 0;
}
