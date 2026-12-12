// Run against an actual, clean tilted recapture. No fixture observations,
// source files or stored assessment decisions are modified by these controls.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { evaluateA2TiltedVisibilityRecovery, evaluateTiltedQualification } from "./assess-tilted.mjs";
import { evaluateRasterVisibility } from "./raster-visibility.mjs";
import { depth01FromViewDepthMm } from "./optical-reference.mjs";

const root = resolve(process.argv[2]);
const candidateSha = execFileSync("git", ["rev-parse","HEAD"], {encoding:"utf8"}).trim();
const baseline = evaluateTiltedQualification(root, { candidateSha, repositoryRoot:process.cwd() });
assert.equal(baseline.accepted, true, JSON.stringify(baseline.issues));
assert.equal(Object.values(baseline.witnessResults).filter(pair => pair.accepted).length, 6);
const geometry = () => readFileSync(join(root, "raster-geometry.json"));
const load = (policy, state = "calibrated") => {
  const tag = "tilted-" + state + "-" + policy;
  const helper = fileURLToPath(new URL("./witnesses.mjs", import.meta.url));
  return {
    observation:JSON.parse(readFileSync(join(root, tag + ".json"))),
    survey:JSON.parse(execFileSync(process.execPath, [helper, root, tag], {maxBuffer:128 * 1024 * 1024})),
  };
};
const legacy = load("legacy"), extended = load("extended");
const evaluate = () => evaluateRasterVisibility(legacy, extended, "calibrated", geometry);
const original = evaluateA2TiltedVisibilityRecovery(legacy, extended, "calibrated");
assert.equal(original.ledger.unexpectedFirstHitChanges, 38);
const affected = baseline.visibility.calibrated.explained.filter(cell => cell.col === 18);
assert.deepEqual(affected.map(cell => cell.row), Array.from({length:43}, (_,i) => i+15).filter(r => r !== 19 && r !== 47));
for (const cell of affected) {
  assert.equal(cell.legacy.kind, "hero");
  assert.equal(cell.extended.kind, "hero");
  assert.equal(cell.legacy.raster, cell.extended.raster);
  assert.notEqual(cell.legacy.ray, cell.legacy.raster);
}

// The measured stress tie is resolved by the actual opaque draw order.
// Reverse both lists together so matching policy metadata alone cannot pass.
const stress = [load("legacy","stress"), load("extended","stress")];
for (const frame of stress) frame.observation.a2Raster.drawOrder.reverse();
const reversed = evaluateRasterVisibility(...stress, "stress", geometry);
assert.ok(reversed.ledger.unexplained.some(c => c.reason === "wrong-lequal-depth-order"));
const r = legacy.observation.a2Raster;
const controls = [
  ["controls", r.controls.map(() => 0)], ["subpixelBits", 8], ["ids", undefined],
  ["geometrySha256", "0".repeat(64)], ["origin", "top-left"], ["size", [654,524]],
  ["request", extended.observation.request], ["frameId", "stale"], ["subjectGeneration", -1],
  ["generation", {}], ["policy", "extended"], ["projection", extended.observation.projection],
  ["originalDepth", r.replayDepthId], ["observerSha256", extended.observation.a2Raster.observerSha256],
];
for (const [key, value] of controls) {
  const saved = r[key];
  r[key] = value;
  assert.equal(evaluate().accepted, false, key);
  r[key] = saved;
}
const observer = legacy.observation.a2GpuObserver;
legacy.observation.a2GpuObserver = extended.observation.a2GpuObserver;
assert.ok(evaluate().issues.includes("calibrated:observer-mismatch"));
legacy.observation.a2GpuObserver = observer;
const rows = legacy.survey.rows;
const ids = Buffer.from(r.ids,"base64"), depth = Buffer.from(r.sourceDepth,"base64");
const offset = c => 4 * ((63 - c.row) * 80 + c.col);
function replaceDepth(c, value) {
  depth.writeFloatLE(value, offset(c));
  c.normalizedDepth = depth.readFloatLE(offset(c));
  c.sampledDepthBits = depth.readUInt32LE(offset(c));
}
// Substitute a mutually consistent farther primitive and finite depth for
// each formerly hidden finite/finite error, including both GPU depth reads.
for (const { row, col, legacy:before } of affected.filter(cell => cell.row >= 55)) {
  const c = rows[row * 80 + col];
  assert.ok(c.firstHit.depthM > 9.5);
  ids.writeUInt32LE(before.ray, offset(c));
  replaceDepth(c, depth01FromViewDepthMm(c.firstHit.depthM*1000, legacy.observation.nearM*1000, legacy.observation.farM*1000));
}
const ordinary = rows.filter(c => c.kind === "hero" && c.col !== 18);
replaceDepth(ordinary[0], 0.5);
ids.writeUInt32LE(affected[0].legacy.raster, offset(ordinary[1]));
ordinary[2].objectWorldMatrix[12] += 1;
ordinary[3].triangleWorldM[0][0] += 1;
ordinary[4].pixelX++;
ordinary[5].pixelY = 523 - ordinary[5].pixelY;
r.ids = ids.toString("base64");
r.sourceDepth = r.replayDepth = depth.toString("base64");
const failures = evaluate().ledger.unexplained;
assert.ok(reversed.accepted === false);
assert.equal(failures.length, 9, JSON.stringify(failures.slice(0,10)));
for (const row of [55,56,57]) assert.ok(failures.some(c => c.row === row && c.col === 18 && c.reason === "wrong-raster-primitive"));
for (const [index, reason] of ["wrong-surface-depth", "wrong-raster-primitive", "wrong-continuous-surface",
  "wrong-continuous-surface", "wrong-pixel-ray", "wrong-pixel-ray"].entries()) {
  assert.ok(failures.some(c => c.row === ordinary[index].row && c.col === ordinary[index].col && c.reason === reason));
}
console.log(JSON.stringify({candidateSha, formerRejections:38, affected:affected.length, rejectedOrder:reversed.ledger.unexplained, rejectedMetadata:controls.map(([key])=>key), failures}));
