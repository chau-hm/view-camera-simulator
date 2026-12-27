import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Matrix4, Vector3 } from "three";
import { predictCoverage } from "./raster-coverage.mjs";
import { A2_SWIFTSHADER_RASTER_CONTROLS } from "./raster-visibility.mjs";
import { depth01IntervalFromBits, rasterSurfaceDepthRange } from "./tilted-reference.mjs";
import { R188_GEOMETRY_SHA256, R188_RESET_PROFILE } from "./r188-raster-profile.mjs";

export const R188_RESET_TAGS = Object.freeze(["legacy-reset", "extended-reset", "legacy-return-reset"]);
const pair = [
  { id: 59364, mesh: 110, face: 1883, name: "courtyard-building-west-return-courtyard-moulded-stone" },
  { id: 56667, mesh: 108, face: 898, name: "courtyard-building-west-return-courtyard-limestone" },
];
const row = 29, col = 69, pixelX = 569, pixelY = 282, width = 655, height = 524;
const index = row * 80 + col, offset = ((63 - row) * 80 + col) * 4;
const epsilon = 1e-8;
const expectedM = 12.78737562686895;
const identityCamera = [-1,0,0,0, 0,1,0,0, 0,0,-1,0, 0,0,0,1];
const frameFiles = { raw: "raw.rgba", raw32: "raw32.rgba", final: "final.rgba", final32: "final32.rgba",
  depth: "depth80x64.rgba", coc: "coc.bin.gz" };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b) => Array.isArray(a) && a.length === b.length &&
  a.every((v, i) => Number.isFinite(v) && Math.abs(v - b[i]) <= epsilon);
const insist = (ok, reason) => { if (!ok) throw Error(reason); };
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const read = (root, path) => readFileSync(join(root, path));
const unpack = (encoded) => {
  insist(typeof encoded === "string" && encoded.length === Math.ceil((80 * 64 * 4) / 3) * 4, "reset-tie-raster-channel");
  const bytes = Buffer.from(encoded, "base64");
  insist(bytes.length === 80 * 64 * 4 && bytes.toString("base64") === encoded, "reset-tie-raster-channel");
  return bytes;
};

/** Scan all authored indexed triangles against the one canonical ray, with material-side culling. */
function independentlyIntersect(meshes, origin, direction, nearM, farM) {
  let base = 1;
  const hits = [];
  for (const [meshIndex, mesh] of meshes.entries()) {
    const world = new Matrix4().fromArray(mesh.world);
    const worldVertices = Array.from({ length: mesh.positions.length / 3 }, (_, v) =>
      new Vector3().fromArray(mesh.positions, v * 3).applyMatrix4(world));
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const triangle = mesh.indices.slice(i, i + 3).map(v => worldVertices[v]);
      const [a, b, c] = triangle;
      const e1 = b.clone().sub(a), e2 = c.clone().sub(a);
      const cross = new Vector3().crossVectors(direction, e2);
      const det = e1.dot(cross);
      if (Math.abs(det) < 1e-12 || (mesh.side === 0 && det < 0) || (mesh.side === 1 && det > 0)) continue;
      const fromA = origin.clone().sub(a), cross2 = fromA.clone().cross(e1);
      const u = fromA.dot(cross) / det, v = direction.dot(cross2) / det;
      const interior = Math.min(u, v, 1 - u - v);
      if (interior < -1e-9) continue;
      const point = origin.clone().addScaledVector(direction, e2.dot(cross2) / det);
      if (point.z >= nearM && point.z <= farM) hits.push({
        mesh: meshIndex, face: i / 3, id: base + i / 3, worldPoint: point.toArray(), depthM: point.z,
        side: mesh.side, name: mesh.name, kind: mesh.kind, interior, triangle: triangle.map(p => p.toArray()),
      });
    }
    base += mesh.indices.length / 3;
  }
  return hits.sort((a, b) => a.depthM - b.depthM);
}

function verifyResetFrame(o, tag, policy, candidateSha) {
  const r = o.a2Raster, ui = o.acceptedUi, webgl = o.a2ResetWebGL, state = o.cameraState;
  insist(o.source === candidateSha && o.trackedSourceClean === true &&
    o.tag === tag && state?.activeSceneId === "architecture-foreground" && o.seed === "284719" &&
    new URL(o.url).searchParams.get("sv") === "1" &&
    state.focusDistanceMm === 9490 && state.focalLengthMm === 150 && state.aperture === 11 &&
    o.width === width && o.height === height && o.profile?.devicePixelRatio === 1.5 &&
    o.attachmentDepthBits === 24 && o.depthEncoding === "float32-bits-rgba8-le" &&
    o.depthSampling === "texelFetch-pixel-center" && o.depthOrigin === "bottom-left" && o.nearM === .01 &&
    Math.abs(o.farM - (policy === "legacy" ? 13.53 : 18)) < 1e-10 &&
    same(o.cameraWorld, identityCamera), "reset-tie-source-camera-mismatch");

  insist(ui?.["data-actual-execution-api"] === "webgl2" &&
    /SwiftShader/.test(o.adapter) && o.launchArgs?.includes("--use-angle=swiftshader") &&
    webgl?.threeRevision === "188" && webgl.renderer === o.adapter &&
    /^WebGL 2\.0/.test(webgl.version) &&
    r?.subpixelBits === 4 && o.subpixelBits === 4 &&
    same(r.controls, A2_SWIFTSHADER_RASTER_CONTROLS), "reset-tie-unverified-swiftshader");

  const projection = new Matrix4().fromArray(o.projection);
  const focusedDistance = 150 * 9490 / (9490 - 150);
  const nearM = o.nearM, farM = o.farM;
  insist(near(o.projection, [2 * focusedDistance / 127,0,0,0, 0,2 * focusedDistance / 101.6,0,0,
    0,0,-(farM + nearM) / (farM - nearM),-1, 0,0,-2 * farM * nearM / (farM - nearM),0]) &&
    near(o.projectionInverse, projection.clone().invert().toArray()), "reset-tie-projection-mismatch");

  const gpu = o.a2GpuObserver;
  insist(o.a2CaptureEntrypoint === "capture-reset-r188.mjs" &&
    o.a2CaptureVariant === "r188-reset-same-transaction-v1" &&
    r?.profile === R188_RESET_PROFILE && r.geometrySha256 === R188_GEOMETRY_SHA256 &&
    gpu?.observerKind === "test-owned-replay-of-production-physical-footprint-function" &&
    gpu.encoding === "float32-bits-rgba8-le" && gpu.origin === "bottom-left" &&
    gpu.sampling === "texelFetch-pixel-center" && gpu.sourceWidth === width && gpu.sourceHeight === height &&
    gpu.width === 80 && gpu.height === 64 &&
    typeof gpu.productionFragmentSource === "string" &&
    hash(gpu.productionFragmentSource) === "7f9c812781fe7fbb9fb5e66f59b6a0349b6fa5f8dfb70a30c31c4886ca5c5f3e" &&
    r.observerSha256 === hash(JSON.stringify(gpu)) &&
    r.tag === tag && r.policy === policy && ui["data-rtt-render-extent-policy"] === policy &&
    typeof o.frameId === "string" && o.frameId.length > 0 && typeof o.request?.requestId === "string" &&
    o.request.requestId.length > 0 && typeof o.completion?.generation?.generationId === "string" &&
    o.completion.generation.generationId.length > 0 &&
    r.frameId === o.frameId && o.completion.frameId === o.frameId && o.completion.status === "completed" &&
    same(r.request, o.request) && same(o.request, o.completion.request) &&
    same(r.generation, o.completion.generation) &&
    ui["data-frame-request-id"] === o.request.requestId &&
    ui["data-last-completed-request-id"] === o.request.requestId &&
    ui["data-renderer-generation"] === o.completion.generation.generationId &&
    Number.isInteger(o.subjectGeneration) && r.subjectGeneration === o.subjectGeneration &&
    o.subjectGeneration === o.expectedSubjectGeneration && r.origin === o.depthOrigin &&
    same(r.size, [width, height]) && same(r.cameraWorld, o.cameraWorld) &&
    same(r.projection, o.projection) && r.nearM === o.nearM && r.farM === o.farM, "reset-tie-frame-link");

  const targets = [r.sourceTargetId, r.sourceDepthId, r.replayTargetId, r.replayDepthId, r.secondTargetId, r.secondDepthId];
  insist(targets.every(id => typeof id === "string" && id.length > 0) && new Set(targets).size === targets.length &&
    r.originalColor === r.sourceTargetId && r.originalDepth === r.sourceDepthId, "reset-tie-target-link");
  return { r, targets, projection };
}

function verifyFiles(root, tag, r) {
  const hashes = {}, full = {};
  for (const [mode, suffix] of Object.entries(frameFiles)) {
    const bytes = read(root, `${tag}-${suffix}`);
    hashes[mode] = hash(bytes);
    full[mode] = bytes;
  }
  insist(Object.keys(r.frameFileSha256 ?? {}).length === Object.keys(hashes).length &&
    Object.entries(hashes).every(([mode, sha]) => r.frameFileSha256[mode] === sha), "reset-tie-frame-files");
  insist(unpack(r.sourceDepth).equals(full.depth), "reset-tie-source-depth");
  const bits = full.depth.readUInt32LE(offset);
  insist(unpack(r.replayDepth).equals(full.depth) && full.depth.readFloatLE(offset) < 1, "reset-tie-replay-depth");
  return { hashes, bits, peeledBits: unpack(r.secondDepth).readUInt32LE(offset) };
}

// Invert the normalized D24 → binary32 model only when the code is unique.
// The existing optical enclosure includes conversion uncertainty, so it
// cannot itself identify a code. Never use float bit distance as a code gap.
function readback(bits, o) {
  const { depth01, depth01Range } = depth01IntervalFromBits(bits, o.nearM * 1000, o.farM * 1000);
  const max = 0xffffff;
  const code = Math.round(depth01 * max);
  const matches = k => Object.is(Math.fround(k / max), depth01);
  insist(code > 0 && code < max && matches(code) && !matches(code - 1) && !matches(code + 1),
    "reset-tie-ambiguous-d24");
  return { bits, code, normalized: code / max, depth01Range };
}

function cellDescribes(cell, hit, origin, direction, mesh) {
  const w = cell?.[3], first = w?.firstHit;
  return cell?.[0] === "architecture" && cell[2] === hit.name && Number.isFinite(cell[1]) &&
    Math.abs(cell[1] - hit.depthM) <= epsilon && w.faceIndex === hit.face && w.pixelX === pixelX && w.pixelY === pixelY &&
    w.instanceId === null && w.instanceMatrix === null && same(w.objectWorldMatrix, mesh.world) &&
    near(w.rayOriginWorldM, origin.toArray()) && near(w.rayDirectionWorld, direction.toArray()) &&
    near(w.hitWorldM, hit.worldPoint) && first?.name === hit.name && first.faceIndex === hit.face &&
    near(first.hitWorldM, hit.worldPoint) && Math.abs(first.depthM - hit.depthM) < epsilon &&
    Array.isArray(w.triangleWorldM) && w.triangleWorldM.length === 3 &&
    hit.triangle.every((corner, i) => near(w.triangleWorldM[i], corner));
}

function verifyReviewedPair(o, meshes, projection, r, bits, peeledBits) {
  const world = new Matrix4().fromArray(o.cameraWorld);
  const inverse = new Matrix4().fromArray(o.projectionInverse);
  const origin = new Vector3().setFromMatrixPosition(world);
  const direction = new Vector3(2 * (pixelX + 0.5) / width - 1, 2 * (pixelY + 0.5) / height - 1, 0)
    .applyMatrix4(inverse).transformDirection(world);
  const hits = independentlyIntersect(meshes, origin, direction, o.nearM, o.farM);
  const matching = hits.filter(hit => Math.abs(hit.depthM - expectedM) < epsilon);
  insist(matching.length === 2 && hits[0] === matching[0], "reset-tie-first-depth");
  const exactPair = pair.map(expected => matching.find(hit => hit.id === expected.id && hit.mesh === expected.mesh && hit.face === expected.face &&
    hit.name === expected.name && hit.side === 0 && hit.interior > 0 && hit.kind === "architecture"));
  insist(exactPair.every(Boolean) && near(exactPair[0].worldPoint, exactPair[1].worldPoint), "reset-tie-unreviewed-surface");

  const winnerId = unpack(r.ids).readUInt32LE(offset);
  const runnerUpId = unpack(r.secondIds).readUInt32LE(offset);
  const winner = exactPair.find(hit => hit.id === winnerId);
  const runnerUp = exactPair.find(hit => hit.id === runnerUpId);
  insist(winner && runnerUp && winner.id !== runnerUp.id, "reset-tie-wrong-primitive");
  const drawOrder = r.drawOrder;
  // Exact opaque render list from the three reviewed Reset captures.
  insist(Array.isArray(drawOrder) && hash(JSON.stringify(drawOrder)) ===
    "ef686ca33a4ea0eb7b2f477e09d8b0b3f2f6dac3be4a74dd61c0cfe61acfdb6e", "reset-tie-draw-order");

  const first = readback(bits, o), peeled = readback(peeledBits, o);
  // raster-observer validates opaque LessEqualDepth writes and preserves
  // draw order. The second pass discards only the winning primitive ID.
  insist(first.code <= peeled.code, "reset-tie-inverted-depth");
  insist(peeled.code - first.code <= 1, "reset-tie-code-gap");
  if (first.code === peeled.code) {
    insist(drawOrder.indexOf(winner.mesh) > drawOrder.indexOf(runnerUp.mesh), "reset-tie-draw-order");
  }

  const view = world.clone().invert();
  const projectedDepth = hit => (1 + new Vector3(...hit.worldPoint).applyMatrix4(view).applyMatrix4(projection).z) / 2;
  const fixed = predictCoverage(o, meshes)[index];
  const fixedPair = [fixed.raster, fixed.contenders[0]];
  const measurements = [winner, runnerUp].map((hit, i) => {
    const sample = i === 0 ? first : peeled;
    const depth = projectedDepth(hit);
    insist(depth >= sample.depth01Range.min && depth <= sample.depth01Range.max, "reset-tie-d24-envelope");
    const candidate = fixedPair.find(item => item?.id === hit.id);
    insist(candidate?.withinClip && candidate.weights.every(w => w > 0), "reset-tie-fixed-point-coverage");
    const range = rasterSurfaceDepthRange(candidate, o.projection);
    insist(range.min <= sample.normalized && range.max >= sample.normalized, "reset-tie-fixed-point-envelope");
    return { id: hit.id, ...sample, projectedDepth01: depth, fixedPointRange: range };
  });
  const farthest = Math.max(...measurements.flatMap(m => [m.depth01Range.max, m.fixedPointRange.max]));
  insist(hits.slice(2).every(hit => projectedDepth(hit) > farthest) &&
    fixed.contenders.slice(1).every(candidate => rasterSurfaceDepthRange(candidate, o.projection).min > farthest),
    "reset-tie-third-surface");
  insist(exactPair.some(hit => cellDescribes(o.grid[index], hit, origin, direction, meshes[hit.mesh])), "reset-tie-surface-or-hit");

  const summarize = ({ name, mesh, face, id, depthM, interior }) => ({ name, mesh, face, id, depthM, interior });
  return { sourceRange: first.depth01Range, measurements, primitives: [summarize(winner), summarize(runnerUp)] };
}

/** Accept the one predeclared tie using originals and replays from one completed Reset transaction each. */
export function verifyR188ResetTie(root, observations, candidateSha) {
  insist(Array.isArray(observations) && observations.length === R188_RESET_TAGS.length &&
    typeof candidateSha === "string" && /^[a-f0-9]{40}$/.test(candidateSha), "reset-tie-source-selection");
  const inventory = read(root, "raster-geometry.json");
  insist(hash(inventory) === R188_GEOMETRY_SHA256, "reset-tie-unqualified-inventory");
  const meshes = JSON.parse(inventory);

  const frames = observations.map((o, i) => verifyResetFrame(o, R188_RESET_TAGS[i], i === 1 ? "extended" : "legacy", candidateSha));
  const requests = frames.map(({ r }) => r.request.requestId), ids = frames.map(({ r }) => r.frameId);
  const first = frames[0];
  insist(new Set(requests).size === 3 && new Set(ids).size === 3 &&
    frames.every(({ r, targets }) => same(r.generation, first.r.generation) &&
      r.subjectGeneration === first.r.subjectGeneration && same(r.drawOrder, first.r.drawOrder) &&
      same(targets.slice(0, 2), first.targets.slice(0, 2))) &&
    new Set(frames.flatMap(({ targets }) => targets.slice(2))).size === 12, "reset-tie-stale-or-separate-session");

  const generation = first.r.generation.generationId;
  const prefix = generation.match(/^(.+-default)-generation-[1-9]\d*$/)?.[1];
  const increasing = (values, start) => {
    const numbers = values.map(value => Number(value.slice(start.length)));
    return numbers.every((n, i) => Number.isSafeInteger(n) && values[i] === start + n && n > (numbers[i - 1] ?? 0));
  };
  insist(prefix && increasing(ids, generation + ":frame:") && increasing(requests, prefix + "-request-") &&
    frames.every(({ r }) => r.request.sceneId === "architecture-foreground" &&
      r.request.channelId === "default" && r.generation.channelId === "default"), "reset-tie-lineage");

  const records = frames.map(({ r, projection, targets }, i) => {
    const { hashes, bits, peeledBits } = verifyFiles(root, r.tag, r);
    const { sourceRange, measurements, primitives } = verifyReviewedPair(observations[i], meshes, projection, r, bits, peeledBits);
    return { tag: r.tag, sourceFrameId: r.frameId, sourceRequestId: r.request.requestId,
      rendererGeneration: r.generation.generationId, subjectGeneration: r.subjectGeneration, targets,
      depthBits: bits, peeledBits, measurements, depth01Range: sourceRange, primitives, digests: hashes };
  });
  insist(records[0].depthBits === records[2].depthBits &&
    records[0].peeledBits === records[2].peeledBits && same(records[0].digests, records[2].digests) &&
    same(records[0].primitives.map(hit => hit.id), records[2].primitives.map(hit => hit.id)),
    "reset-tie-winner-rollback");
  return { accepted: true, index, records };
}
