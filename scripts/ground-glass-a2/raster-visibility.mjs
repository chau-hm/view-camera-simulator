import { createHash } from "node:crypto";
import { Matrix4, Vector3 } from "three";
import { reconstructResetPositionFloat32Candidates } from "./optical-reference.mjs";
import { predictCoverage } from "./raster-coverage.mjs";
import {
  A2_TILTED_WITNESS_SELECTION, depth01IntervalFromBits,
  verifyFrame, rasterSurfaceDepthRange,
} from "./tilted-reference.mjs";

// Reproduced independently from the V1 factory by the qualification test.
// Never execute candidate scene code in the authority's assessment job.
export const GEOMETRY_SHA256 = "38976e0c51949103b61351dc1b0e39d43b9e0df49309248242f20c14cbf8762e";
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const requireProof = (condition, reason) => { if (!condition) throw Error(reason); };
const near = (a, b, tolerance = 1e-8) => Array.isArray(a) && a.length === b.length &&
  a.every((v, i) => Number.isFinite(v) && Math.abs(v - b[i]) <= tolerance);
const count = 80 * 64;
const decode = encoded => {
  const bytes = Buffer.from(encoded, "base64");
  requireProof(bytes.length === count * 4 && bytes.toString("base64") === encoded, "invalid-raster-channel");
  return bytes;
};

// In bottom-left window coordinates SwiftShader includes the left and
// bottom boundaries. Each seven-sample sweep crosses ±1/32 pixel.
const controls = [
  1,1,1,1,1,1,0, 1,1,1,1,1,1,0, 1,0,0,0,0,0,0, 1,0,0,0,0,0,0,
  0,0, 1,0,0,1, 1,2,0,1, 1,0,
];

function prepare(frame, meshes, state, policy) {
  const { observation: o, survey } = frame;
  const { camera, state: optics } = verifyFrame(o);
  const r = o.a2Raster, gpu = o.a2GpuObserver;
  requireProof(r?.profile === "a2-swiftshader-visibility/v1" && /SwiftShader/.test(o.adapter) &&
    o.launchArgs?.includes("--use-angle=swiftshader") && r.subpixelBits === 4 && o.subpixelBits === 4 &&
    same(r.controls, controls), "unsupported-or-unverified-raster-rule");
  requireProof(r.geometrySha256 === GEOMETRY_SHA256, "mounted-geometry-mismatch");
  requireProof(survey.rows.length === count && r.origin === "bottom-left" && same(r.size, [o.width, o.height]) &&
    r.tag === o.tag && o.tag === `tilted-${state}-${policy}` && r.policy === policy && o.a2Policy === policy &&
    r.frameId === o.frameId && same(r.request, o.request) && same(r.generation, o.completion.generation) &&
    Number.isInteger(r.subjectGeneration) && r.subjectGeneration === o.subjectGeneration &&
    same(r.cameraWorld, o.cameraWorld) && same(r.projection, o.projection) &&
    r.nearM === o.nearM && r.farM === o.farM && o.nearM === 0.01 &&
    Math.abs(o.farM - (policy === "legacy" ? 13.53 : 18)) < 1e-10, "raster-frame-mismatch");
  const ids = [r.sourceTargetId, r.sourceDepthId, r.replayTargetId, r.replayDepthId, r.secondTargetId, r.secondDepthId];
  requireProof(ids.every(id => typeof id === "string" && id.length > 0) && new Set(ids).size === ids.length &&
    r.originalColor === r.sourceTargetId && r.originalDepth === r.sourceDepthId, "raster-target-mismatch");

  requireProof(Array.isArray(r.drawOrder) && new Set(r.drawOrder).size === r.drawOrder.length &&
    r.drawOrder.every(i => Number.isInteger(i) && i >= 0 && i < meshes.length), "invalid-draw-order");
  const distance = 150 * optics.focus / (optics.focus - 150) * Math.cos(optics.tilt * Math.PI / 180);
  requireProof(near(o.cameraWorld, [-1,0,0,0, 0,1,0,0, 0,0,-1,0, 0,0.02,0,1]) &&
    near(o.projection, [2 * distance / 127,0,0,0, 0,2 * distance / 101.6,0,0,
      0,2 * optics.rise / 101.6,o.projection[10],-1, 0,0,o.projection[14],0]), "raster-camera-mismatch");
  requireProof(gpu?.observerKind === "test-owned-replay-of-production-physical-footprint-function" &&
    same(gpu.observedChannels, ["worldX","worldY","worldZ","signedCoCMm","majorRadiusMm","minorRadiusMm"]) &&
    digest(gpu.productionFragmentSource) === "7f9c812781fe7fbb9fb5e66f59b6a0349b6fa5f8dfb70a30c31c4886ca5c5f3e" &&
    gpu.sourceWidth === o.width && gpu.sourceHeight === o.height && gpu.origin === "bottom-left" &&
    gpu.sampling === "texelFetch-pixel-center" && gpu.encoding === "float32-bits-rgba8-le" &&
    gpu.width === 80 && gpu.height === 64 && r.observerSha256 === digest(JSON.stringify(gpu)), "observer-mismatch");
  return {
    o, camera, meshes, rows: survey.rows,
    inverse: new Matrix4().fromArray(o.projectionInverse), world: new Matrix4().fromArray(o.cameraWorld),
    predictions: predictCoverage(o, meshes),
    ids: decode(r.ids), source: decode(r.sourceDepth), replay: decode(r.replayDepth),
    secondIds:decode(r.secondIds), secondDepth:decode(r.secondDepth),
    xyz: [gpu.worldX, gpu.worldY, gpu.worldZ].map(decode),
  };
}

const kindOf = (hit, o, meshes) => !hit ? "open" : hit.depthM > o.farM ? "clipped" : meshes[hit.meshIndex].kind;

function checkCell(frame, i) {
  const { o, camera, meshes, rows, predictions, ids, source, replay, xyz } = frame;
  const row = Math.floor(i / 80), col = i % 80, offset = 4 * ((63 - row) * 80 + col);
  const pixelX = Math.floor((col + 0.5) * o.width / 80);
  const pixelY = Math.floor((63.5 - row) * o.height / 64);
  const cell = rows[i], { ray, raster, contenders } = predictions[i];
  const origin = o.cameraWorld.slice(12, 15);
  const direction = new Vector3(2 * (pixelX + 0.5) / o.width - 1, 2 * (pixelY + 0.5) / o.height - 1, 0)
    .applyMatrix4(frame.inverse).transformDirection(frame.world);
  requireProof(cell.row === row && cell.col === col && cell.pixelX === pixelX && cell.pixelY === pixelY &&
    near(cell.rayOriginWorldM, origin) && near(cell.rayDirectionWorld, direction.toArray()), "wrong-pixel-ray");
  const geometric = kindOf(ray, o, meshes), kind = kindOf(raster, o, meshes);
  requireProof(cell.kind === geometric, "geometric-kind");
  if (!ray) {
    requireProof(cell.name === null && !cell.firstHit && !cell.triangleWorldM && !cell.hitWorldM, "spurious-hit");
  } else {
    const mesh = meshes[ray.meshIndex];
    requireProof(cell.name === mesh.name && cell.faceIndex === ray.faceIndex && cell.instanceId === null &&
      cell.instanceMatrix === null && same(cell.objectWorldMatrix, mesh.world) && near(cell.hitWorldM, ray.hitWorldM) &&
      cell.triangleWorldM?.length === 3 && ray.triangleWorldM.every((v, j) => near(cell.triangleWorldM[j], v)) &&
      Math.abs(o.grid[i][1] - ray.depthM) < 1e-8, "wrong-continuous-surface");
    if (geometric !== "clipped") {
      requireProof(cell.firstHit?.name === mesh.name && cell.firstHit.faceIndex === ray.faceIndex &&
        near(cell.firstHit.hitWorldM, ray.hitWorldM) && Math.abs(cell.firstHit.depthM - ray.depthM) < 1e-8, "wrong-first-hit");
    }
  }

  const bits = source.readUInt32LE(offset), id = ids.readUInt32LE(offset);
  const depth = source.readFloatLE(offset);
  requireProof(bits === cell.sampledDepthBits && depth === cell.normalizedDepth &&
    bits === replay.readUInt32LE(offset), "source-replay-depth");
  const visible = kind !== "open" && kind !== "clipped";
  requireProof(id === (visible ? raster.id : 0), "wrong-raster-primitive");
  const secondId = frame.secondIds.readUInt32LE(offset), secondBits = frame.secondDepth.readUInt32LE(offset);
  const runnerUp = contenders[0];
  requireProof(secondId === (runnerUp?.id ?? 0) && secondBits >= bits, "wrong-depth-order");
  const draw = candidate => o.a2Raster.drawOrder.indexOf(candidate.meshIndex);
  const verifyDepth = (candidate, word) => {
    requireProof(draw(candidate) >= 0, "missing-source-draw");
    const { depth01Range } = depth01IntervalFromBits(word, camera.nearMm, camera.farMm);
    const expected = rasterSurfaceDepthRange(candidate, o.projection);
    requireProof(expected.min <= depth01Range.max && expected.max >= depth01Range.min, "wrong-surface-depth");
    return depth01Range;
  };
  if (visible) {
    const range = verifyDepth(raster, bits);
    // The isolated runner-up must corroborate the geometric order. If a
    // third primitive could win within the measured interval we lack proof.
    requireProof(contenders.slice(1).every(c => rasterSurfaceDepthRange(c, o.projection).min > range.max),
      "unresolved-third-surface");
  } else requireProof(depth === 1, "missing-clear-depth");
  if (runnerUp) {
    verifyDepth(runnerUp, secondBits);
    if (bits === secondBits) {
      requireProof(draw(raster) > draw(runnerUp) ||
        (draw(raster) === draw(runnerUp) && raster.faceIndex > runnerUp.faceIndex), "wrong-lequal-depth-order");
    }
  } else requireProof(secondBits === 0x3f800000, "missing-second-clear");

  // Check observation addressing independently of the geometry oracle.
  // These two tilted lenses keep the rear standard fixed. The sparse
  // unprojection helper rejects any matrix row with more than two terms.
  const { intervalsMm } = reconstructResetPositionFloat32Candidates({
    pixelX, pixelY, width:o.width, height:o.height, depth01:depth,
    inverseProjectionMatrixElements:o.projectionInverse, cameraWorldMatrixElements:o.cameraWorld,
  });
  for (const [j, range] of intervalsMm.entries()) {
    const mm = xyz[j].readFloatLE(offset) * 1000;
    requireProof(mm >= range.min && mm <= range.max, "wrong-observer-coordinate");
  }
  return { geometric, kind, ray:ray?.id ?? 0, raster:raster?.id ?? 0, bits, secondId, secondBits };
}

export function evaluateRasterVisibility(legacy, extended, state, geometryBytes) {
  const issues = [];
  const ledger = {
    profile:"a2-swiftshader-visibility/v1", sampleCount:0, openSamples:0, preservedByKind:{},
    newlyVisibleByKind:{}, stillClipped:0, unexpectedFirstHitChanges:0, transitions:{},
    geometricTransitions:{}, explained:[], unexplained:[],
  };
  const increment = (map, key) => { map[key] = (map[key] ?? 0) + 1; };
  try {
    const bytes = geometryBytes();
    requireProof(digest(bytes) === GEOMETRY_SHA256, "unverified-scene-inventory");
    const meshes = JSON.parse(bytes);
    const left = prepare(legacy, meshes, state, "legacy"), right = prepare(extended, meshes, state, "extended");
    requireProof(same(left.o.a2Raster.drawOrder, right.o.a2Raster.drawOrder), "mismatched-draw-order");
    const strict = Object.values(A2_TILTED_WITNESS_SELECTION.states[state]);
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / 80), col = i % 80;
      ledger.sampleCount++;
      try {
        const a = checkCell(left, i), b = checkCell(right, i);
        requireProof(a.ray === b.ray && a.raster === b.raster, "policy-surface-change");
        if (a.ray !== a.raster) {
          requireProof(!strict.some(c => c.row === row && c.col === col), "strict-witness-edge");
          ledger.explained.push({ row, col, legacy:a, extended:b });
        }
        increment(ledger.geometricTransitions, a.geometric + "->" + b.geometric);
        increment(ledger.transitions, a.kind + "->" + b.kind);
        if (a.kind === "open" && b.kind === "open") ledger.openSamples++;
        else if (a.kind === "clipped" && b.kind === "clipped") ledger.stillClipped++;
        else if (a.kind === "clipped" && ["architecture","added-ground"].includes(b.kind)) increment(ledger.newlyVisibleByKind, b.kind);
        else if (a.kind === b.kind && ["architecture","hero","ground","forecourt","added-ground"].includes(a.kind)) increment(ledger.preservedByKind, a.kind);
        else throw Error("unsupported-transition");
      } catch (error) {
        ledger.unexpectedFirstHitChanges++;
        ledger.unexplained.push({ row, col, reason:error.message });
      }
    }
    const sum = map => Object.values(map).reduce((a, b) => a + b, 0);
    requireProof(!ledger.unexpectedFirstHitChanges && sum(ledger.newlyVisibleByKind) > 0 &&
      sum(ledger.newlyVisibleByKind) + sum(ledger.preservedByKind) + ledger.openSamples + ledger.stillClipped === count,
    "visibility-transition-ledger-unqualified");
  } catch (error) {
    issues.push(state + ":" + error.message);
  }
  return { accepted: !issues.length, issues, ledger };
}
