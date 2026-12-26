import {
  binary16UlpMm,
  conservativeDepthCodeIntervalMm,
  decodeFloat32DepthBits,
  depth01FromViewDepthMm,
  viewDepthMmFromDepth01,
} from "./optical-reference.mjs";

const FILM_WIDTH_MM = 127;
const FILM_HEIGHT_MM = 101.6;
const FILM_WIDTH_PX = 655;
const FILM_HEIGHT_PX = 524;
const FILM_PITCH_MM = Math.max(FILM_WIDTH_MM / FILM_WIDTH_PX, FILM_HEIGHT_MM / FILM_HEIGHT_PX);
const DIAMETER_ERROR_MM = FILM_PITCH_MM / 16;
const RADIUS_ERROR_MM = FILM_PITCH_MM / 32;
const D24_MAX = 0xffffff;
const D24_BITS = 24;
const BOUNDARY_SAMPLES = 128;
const CONSTANT_DEPTH_TRIANGLE_TOLERANCE_MM = 0.001;
const RAY_HIT_TOLERANCE_MM = 0.1;
const MINIMUM_BARYCENTRIC_INTERIOR = 0.15;
const PROJECTION_PAIR_TOLERANCE = 1e-8;
const F32_FLOOR = 2 ** -149;

const fail = (message) => { throw new RangeError(message); };
const finite = (value) => Number.isFinite(value);
const vec3 = (value) => value && finite(value.x) && finite(value.y) && finite(value.z);
const vadd = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const vsub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const vmul = (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const vdot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const vcross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const vlength = (a) => Math.hypot(a.x, a.y, a.z);
const normalized = (name, value) => {
  if (!vec3(value)) fail(`${name} must be a finite 3-vector`);
  const length = vlength(value);
  if (!(length > 1e-12)) fail(`${name} must be nonzero`);
  return vmul(value, 1 / length);
};
const arrayVec3 = (name, value, scale = 1) => {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(finite)) fail(`${name} must be three finite values`);
  return { x: value[0] * scale, y: value[1] * scale, z: value[2] * scale };
};
const close = (a, b, tolerance = 1e-8) => finite(a) && Math.abs(a - b) <= tolerance;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** Pixel coordinates were chosen from geometry/coverage/depth only, before CoC or observer data was decoded. */
export const A2_TILTED_WITNESS_SELECTION = Object.freeze({
  schema: "a2-tilted-geometric-selection/v1",
  survey: Object.freeze({ width: 80, height: 64 }),
  states: Object.freeze({
    stress: Object.freeze({
      commonNear: Object.freeze({ row: 41, col: 43, pixelX: 356, pixelY: 184, name: "architecture-foreground-building", faceIndex: 46 }),
      commonFar: Object.freeze({ row: 45, col: 69, pixelX: 569, pixelY: 151, name: "courtyard-building-west-return-courtyard-limestone", faceIndex: 449 }),
      recovered: Object.freeze({ row: 49, col: 8, pixelX: 69, pixelY: 118, name: "courtyard-building-east-return-courtyard-limestone", faceIndex: 6 }),
    }),
    calibrated: Object.freeze({
      commonNear: Object.freeze({ row: 41, col: 43, pixelX: 356, pixelY: 184, name: "architecture-foreground-building", faceIndex: 46 }),
      commonFar: Object.freeze({ row: 42, col: 76, pixelX: 626, pixelY: 176, name: "courtyard-building-west-return-courtyard-limestone", faceIndex: 501 }),
      recovered: Object.freeze({ row: 49, col: 8, pixelX: 69, pixelY: 118, name: "courtyard-building-east-return-courtyard-limestone", faceIndex: 6 }),
    }),
  }),
});

const toIntervalVec = (value) => ({ x: interval(value.x, value.x), y: interval(value.y, value.y), z: interval(value.z, value.z) });
const interval = (min, max) => {
  if (!finite(min) || !finite(max) || min > max) fail("invalid numeric interval");
  return { min, max, width: max - min, midpoint: (min + max) / 2 };
};
const float64View = new DataView(new ArrayBuffer(8));
const nextFloat64 = (value, direction) => {
  if (value === 0) return direction > 0 ? Number.MIN_VALUE : -Number.MIN_VALUE;
  float64View.setFloat64(0, value, false);
  const bits = float64View.getBigUint64(0, false);
  const towardGreaterBits = (value > 0) === (direction > 0);
  float64View.setBigUint64(0, towardGreaterBits ? bits + 1n : bits - 1n, false);
  return float64View.getFloat64(0, false);
};
const outward = (min, max) => interval(nextFloat64(min, -1), nextFloat64(max, 1));
const iadd = (a, b) => outward(a.min + b.min, a.max + b.max);
const isub = (a, b) => outward(a.min - b.max, a.max - b.min);
const imul = (a, b) => {
  const values = [a.min * b.min, a.min * b.max, a.max * b.min, a.max * b.max];
  return outward(Math.min(...values), Math.max(...values));
};
const idiv = (a, b) => {
  if (b.min <= 0 && b.max >= 0) fail("interval divisor crosses zero");
  return imul(a, outward(1 / b.max, 1 / b.min));
};
const isqrt = (a) => {
  if (a.max < 0) fail("square-root interval is negative");
  return outward(Math.sqrt(Math.max(0, a.min)), Math.sqrt(Math.max(0, a.max)));
};
const iscale = (a, k) => imul(a, typeof k === "number" ? interval(k, k) : k);
const iaddVec = (a, b) => ({ x: iadd(a.x, b.x), y: iadd(a.y, b.y), z: iadd(a.z, b.z) });
const isubVec = (a, b) => ({ x: isub(a.x, b.x), y: isub(a.y, b.y), z: isub(a.z, b.z) });
const iscaleVec = (a, k) => ({ x: iscale(a.x, k), y: iscale(a.y, k), z: iscale(a.z, k) });

const float32Bits = (value) => {
  const view = new DataView(new ArrayBuffer(4));
  view.setFloat32(0, value, true);
  return view.getUint32(0, true);
};
const float32FromBits = (bits) => {
  const view = new DataView(new ArrayBuffer(4));
  view.setUint32(0, bits >>> 0, true);
  return view.getFloat32(0, true);
};
const nextFloat32 = (value, direction) => {
  const rounded = Math.fround(value);
  if (!finite(rounded)) return rounded;
  if (rounded === 0) return float32FromBits(direction > 0 ? 1 : 0x80000001);
  const bits = float32Bits(rounded);
  return float32FromBits((rounded > 0) === (direction > 0) ? bits + 1 : bits - 1);
};
const f32Envelope = (min, max) => {
  const low = Math.fround(min);
  const high = Math.fround(max);
  if (!finite(low) || !finite(high)) fail("binary32 operation overflowed");
  return interval(nextFloat32(low, -1), nextFloat32(high, 1));
};
const f32Add = (a, b) => f32Envelope(a.min + b.min, a.max + b.max);
const f32Multiply = (a, b) => {
  const product = imul(a, b);
  return f32Envelope(product.min, product.max);
};
const f32Divide = (a, b) => {
  const quotient = idiv(a, b);
  return f32Envelope(quotient.min, quotient.max);
};
const permutations4 = [
  [0, 1, 2, 3], [0, 1, 3, 2], [0, 2, 1, 3], [0, 2, 3, 1], [0, 3, 1, 2], [0, 3, 2, 1],
  [1, 0, 2, 3], [1, 0, 3, 2], [1, 2, 0, 3], [1, 2, 3, 0], [1, 3, 0, 2], [1, 3, 2, 0],
  [2, 0, 1, 3], [2, 0, 3, 1], [2, 1, 0, 3], [2, 1, 3, 0], [2, 3, 0, 1], [2, 3, 1, 0],
  [3, 0, 1, 2], [3, 0, 2, 1], [3, 1, 0, 2], [3, 1, 2, 0], [3, 2, 0, 1], [3, 2, 1, 0],
];
const union = (values) => interval(Math.min(...values.map((v) => v.min)), Math.max(...values.map((v) => v.max)));
const f32MultiplyAccumulate = (accumulator, a, b) => {
  const product = f32Multiply(a, b);
  const separate = f32Add(accumulator, product);
  const exactProduct = imul(a, b);
  const fused = f32Add(accumulator, exactProduct);
  return union([separate, fused]);
};

// The full raster survey also intersects sloping surfaces. Project the
// clipped vertices independently, then interpolate their window depths at
// the covered centre. Use the same highp operation bounds as unprojection.
// The strict optical witnesses never use this interval.
export function rasterSurfaceDepthRange(raster, projection) {
  const { vertexDepthsM, weights, depth01 } = raster;
  if (Math.max(...vertexDepthsM) - Math.min(...vertexDepthsM) <= CONSTANT_DEPTH_TRIANGLE_TOLERANCE_MM / 1000) {
    return interval(depth01, depth01);
  }
  const uniform = x => interval(Math.fround(x), Math.fround(x));
  let result = uniform(0);
  for (const [index, w] of vertexDepthsM.entries()) {
    const clipZ = f32MultiplyAccumulate(uniform(projection[14]), uniform(-projection[10]), uniform(w));
    const ndc = f32Divide(clipZ, uniform(w));
    const windowZ = f32MultiplyAccumulate(uniform(0.5), ndc, uniform(0.5));
    result = f32MultiplyAccumulate(result, windowZ, uniform(weights[index]));
  }
  return result;
}

/** Conservative highp binary32 enclosure for the complete mat4 × vec4 shader path. */
const f32MatrixVector = (matrix, vector) => {
  if (!Array.isArray(matrix) || matrix.length !== 16 || !matrix.every(finite)) fail("reconstruction matrix must have 16 finite elements");
  if (!Array.isArray(vector) || vector.length !== 4) fail("reconstruction vector must have four intervals");
  const rows = [];
  for (let row = 0; row < 4; row += 1) {
    const coefficients = Array.from({ length: 4 }, (_, col) => interval(Math.fround(matrix[col * 4 + row]), Math.fround(matrix[col * 4 + row])));
    const alternatives = [];
    for (const order of permutations4) {
      let sum = interval(0, 0);
      for (const index of order) sum = f32MultiplyAccumulate(sum, coefficients[index], vector[index]);
      alternatives.push(sum);
    }
    rows.push(union(alternatives));
  }
  return rows;
};

/** Return a world-mm interval enclosing actual highp GLSL unprojection operations. */
export const reconstructTiltedWorldPositionFloat32Interval = ({
  depth01Range, pixelX, pixelY, width, height, inverseProjectionMatrixElements, cameraWorldMatrixElements,
}) => {
  if (![pixelX, pixelY, width, height].every(Number.isInteger) || width <= 0 || height <= 0 || pixelX < 0 || pixelX >= width || pixelY < 0 || pixelY >= height) {
    fail("pixel-centre and target dimensions are invalid");
  }
  for (const [name, value] of Object.entries(depth01Range ?? {})) if (!finite(value)) fail(`depth01Range.${name} must be finite`);
  if (depth01Range.min < 0 || depth01Range.max > 1 || depth01Range.min > depth01Range.max) fail("depth01Range must lie in [0,1]");
  // Fullscreen UV interpolation is enclosed by adjacent binary32 values on both sides.
  const uvX = f32Envelope((pixelX + 0.5) / width, (pixelX + 0.5) / width);
  const uvY = f32Envelope((pixelY + 0.5) / height, (pixelY + 0.5) / height);
  const two = interval(2, 2);
  const one = interval(1, 1);
  const clipX = f32Add(f32Multiply(uvX, two), interval(-1, -1));
  const clipY = f32Add(f32Multiply(uvY, two), interval(-1, -1));
  const depth = f32Envelope(depth01Range.min, depth01Range.max);
  const clipZ = f32Add(f32Multiply(depth, two), interval(-1, -1));
  const viewHomogeneous = f32MatrixVector(inverseProjectionMatrixElements, [clipX, clipY, clipZ, one]);
  if (viewHomogeneous[3].min <= 0 && viewHomogeneous[3].max >= 0) fail("inverse projection homogeneous divisor crosses zero");
  const view = viewHomogeneous.map((value) => f32Divide(value, viewHomogeneous[3]));
  const world = f32MatrixVector(cameraWorldMatrixElements, view);
  if (world[3].min <= 0 && world[3].max >= 0) fail("camera transform homogeneous divisor crosses zero");
  const xyz = world.slice(0, 3).map((value) => f32Divide(value, world[3]));
  return {
    x: iscale(xyz[0], 1000), y: iscale(xyz[1], 1000), z: iscale(xyz[2], 1000),
    operationModel: "highp-binary32-all-sum-orders-and-fused-or-separate-multiply-add",
  };
};

const matrixVector = (matrix, vector) => {
  if (!Array.isArray(matrix) || matrix.length !== 16 || !matrix.every(finite)) fail("matrix must contain 16 finite values");
  const output = [];
  for (let row = 0; row < 4; row += 1) {
    output.push(matrix[row] * vector[0] + matrix[4 + row] * vector[1] + matrix[8 + row] * vector[2] + matrix[12 + row] * vector[3]);
  }
  return output;
};
const matrixProduct = (left, right) => {
  const output = Array(16).fill(0);
  for (let row = 0; row < 4; row += 1) for (let col = 0; col < 4; col += 1) {
    for (let k = 0; k < 4; k += 1) output[col * 4 + row] += left[k * 4 + row] * right[col * 4 + k];
  }
  return output;
};
const invertMatrix = (elements) => {
  if (!Array.isArray(elements) || elements.length !== 16 || !elements.every(finite)) fail("camera matrix must contain 16 finite values");
  const rows = Array.from({ length: 4 }, (_, r) => [
    ...Array.from({ length: 4 }, (_, c) => elements[c * 4 + r]),
    ...Array.from({ length: 4 }, (_, c) => Number(c === r)),
  ]);
  for (let col = 0; col < 4; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < 4; row += 1) if (Math.abs(rows[row][col]) > Math.abs(rows[pivot][col])) pivot = row;
    if (Math.abs(rows[pivot][col]) <= 1e-14) fail("camera world matrix is singular");
    [rows[pivot], rows[col]] = [rows[col], rows[pivot]];
    const scale = rows[col][col];
    rows[col] = rows[col].map((value) => value / scale);
    for (let row = 0; row < 4; row += 1) if (row !== col) {
      const factor = rows[row][col];
      rows[row] = rows[row].map((value, index) => value - factor * rows[col][index]);
    }
  }
  const inverseRows = rows.map((row) => row.slice(4));
  return Array.from({ length: 16 }, (_, index) => inverseRows[index % 4][Math.floor(index / 4)]);
};

const orthogonalBasis = (label, normalInput, firstInput, secondInput) => {
  const normal = normalized(`${label}.normal`, normalInput);
  const firstProjected = vsub(firstInput, vmul(normal, vdot(firstInput, normal)));
  const first = normalized(`${label}.basisX`, firstProjected);
  const secondProjected = vsub(secondInput, vmul(normal, vdot(secondInput, normal)));
  const second = vsub(secondProjected, vmul(first, vdot(secondProjected, first)));
  const secondUnit = normalized(`${label}.basisY`, second);
  if (Math.abs(vdot(first, normal)) > 1e-10 || Math.abs(vdot(secondUnit, normal)) > 1e-10 || Math.abs(vdot(first, secondUnit)) > 1e-10) {
    fail(`${label} basis could not be orthogonalized`);
  }
  return { normal, x: first, y: secondUnit };
};

const pointFromPlane = (name, plane, millimetreScale = 1000) => {
  const point = plane?.planePointWorldM ?? plane?.centerWorldM;
  if (!vec3(point)) fail(`${name} point is missing or non-finite`);
  return vmul(point, millimetreScale);
};

const matrixPairResidual = (projection, inverse) => {
  const product = matrixProduct(projection, inverse);
  return Math.max(...product.map((value, index) => Math.abs(value - (index % 5 === 0 ? 1 : 0))));
};

const cameraData = (observation) => {
  const projection = observation?.projection;
  const inverseProjection = observation?.projectionInverse;
  const cameraWorld = observation?.cameraWorld;
  if (![projection, inverseProjection, cameraWorld].every((m) => Array.isArray(m) && m.length === 16 && m.every(finite))) {
    fail("actual projection, inverse projection, and camera-world matrices are required");
  }
  const pairResidual = matrixPairResidual(projection, inverseProjection);
  if (pairResidual > PROJECTION_PAIR_TOLERANCE) fail("projection and inverse-projection snapshots are contradictory");
  const nearMm = observation.nearM * 1000;
  const farMm = observation.farM * 1000;
  if (!(finite(nearMm) && finite(farMm) && nearMm > 0 && farMm > nearMm)) fail("actual camera clip range is malformed");
  const expected22 = -(farMm + nearMm) / (farMm - nearMm);
  const expected32 = -(2 * observation.farM * observation.nearM) / (observation.farM - observation.nearM);
  if (Math.abs(projection[10] - expected22) > 2e-6 || Math.abs(projection[14] - expected32) > 2e-8 ||
      Math.abs(projection[11] + 1) > 1e-8 || Math.abs(projection[15]) > 1e-10) {
    fail("actual projection does not use the declared conventional WebGL perspective clip interval");
  }
  const origin = { x: cameraWorld[12], y: cameraWorld[13], z: cameraWorld[14] };
  const forward = normalized("camera forward", { x: -cameraWorld[8], y: -cameraWorld[9], z: -cameraWorld[10] });
  const up = normalized("camera up", { x: cameraWorld[4], y: cameraWorld[5], z: cameraWorld[6] });
  const poseForward = normalized("captured pose forward", arrayVec3("pose.forwardWorld", observation.pose?.forwardWorld));
  if (vdot(forward, poseForward) < 1 - 1e-8) fail("camera matrix and captured forward pose disagree");
  const poseOrigin = arrayVec3("pose.positionWorld", observation.pose?.positionWorld);
  if (vlength(vsub(origin, poseOrigin)) > 1e-8) fail("camera matrix and captured position pose disagree");
  return { projection, inverseProjection, cameraWorld, cameraWorldInverse: invertMatrix(cameraWorld), pairResidual, nearMm, farMm, originM: origin, forward, up };
};

const expectedState = (tag) => {
  if (tag === "tilted-stress-legacy" || tag === "tilted-stress-extended") return { name: "stress", rise: 20, tilt: 6.6, focus: 7750 };
  if (tag === "tilted-calibrated-legacy" || tag === "tilted-calibrated-extended") return { name: "calibrated", rise: 20, tilt: 2, focus: 6830 };
  fail("unsupported or missing tilted capture tag");
};

export const verifyFrame = (observation) => {
  const state = expectedState(observation?.tag);
  const ui = observation?.acceptedUi;
  const policy = observation?.a2Policy;
  if (policy !== "legacy" && policy !== "extended") fail("effective A2 policy is missing or unsupported");
  if (ui?.["data-rtt-render-extent-policy"] !== policy) fail("accepted runtime policy contradicts capture policy");
  if (observation.request?.sceneId !== "architecture-foreground" || observation.request?.channelId !== "default" ||
      observation.completion?.request?.requestId !== observation.request?.requestId ||
      JSON.stringify(observation.completion?.request) !== JSON.stringify(observation.request)) {
    fail("completed request semantics do not match the accepted scene/channel request identity");
  }
  const extentIdentity = ui?.["data-rtt-render-extent-identity"];
  const effectivePolicyIdentity = observation.request?.effectiveRenderExtentPolicyIdentity;
  if (policy === "extended") {
    let decoded;
    try { decoded = JSON.parse(effectivePolicyIdentity); } catch { fail("extended request lacks a valid effective policy fingerprint"); }
    if (typeof extentIdentity !== "string" || extentIdentity.length === 0 ||
        JSON.stringify(decoded) !== JSON.stringify(["ground-glass-render-extent-policy-v1", "architecture-foreground", "extended", extentIdentity])) {
      fail("extended request fingerprint does not bind the accepted mounted extent identity");
    }
  } else if (extentIdentity !== undefined || effectivePolicyIdentity !== undefined) {
    fail("legacy request carries an extended extent identity");
  }
  if (ui?.["data-actual-execution-api"] !== "webgl2" || typeof observation.adapter !== "string" || observation.adapter.length === 0) fail("actual WebGL2 execution and adapter evidence are required");
  if (observation.attachmentDepthBits !== D24_BITS || observation.depthEncoding !== "float32-bits-rgba8-le" ||
      observation.depthSampling !== "texelFetch-pixel-center" || observation.depthOrigin !== "bottom-left") fail("actual sampled D24 binary32 depth witness is required");
  if (observation.fragmentHighFloat?.precision < 23) fail("fragment highp precision must be at least 23 bits");
  if (observation.cocPixelType !== "Uint16Array") fail("actual half-float physical CoC target is required");
  if (observation.renderQuality !== "standard" || observation.width !== FILM_WIDTH_PX || observation.height !== FILM_HEIGHT_PX ||
      observation.finalWidth !== FILM_WIDTH_PX || observation.finalHeight !== FILM_HEIGHT_PX) fail("unsupported render quality or internal dimensions");
  if (observation.cocWidth !== FILM_WIDTH_PX || observation.cocHeight !== FILM_HEIGHT_PX ||
      observation.depthTextureWidth !== FILM_WIDTH_PX || observation.depthTextureHeight !== FILM_HEIGHT_PX) fail("depth or CoC target dimensions do not match the qualified profile");
  if (observation.depthMinFilter !== 1003 || observation.depthMagFilter !== 1003) fail("D24 sampling must use the captured nearest-filtered pixel-centre depth contract");
  if (!finite(observation.cocStorageMaxMm) || observation.cocStorageMaxMm <= 0 || !finite(observation.footprintStorageMaxMm) || observation.footprintStorageMaxMm <= 0) {
    fail("actual CoC and footprint storage-range metadata is missing");
  }
  if (observation.a2CaptureEntrypoint !== "capture-tilted.mjs" || observation.a2CaptureVariant !== "matched-tilted-v1") fail("separately versioned tilted capture producer is required");
  if (ui?.["data-rtt-scene-id"] !== "architecture-foreground" || observation.cameraState?.activeSceneId !== "architecture-foreground" ||
      ui?.["data-rtt-channel"] !== "default" || ui?.["data-rtt-preview-mode"] !== "upright" || ui?.["data-rtt-raw-debug"] !== "false") fail("unsupported scene, channel, or Ground Glass display state");
  const stateData = observation.cameraState;
  if (stateData?.frontRiseMm !== state.rise || stateData?.frontTiltDeg !== state.tilt || stateData?.focusDistanceMm !== state.focus ||
      stateData?.focalLengthMm !== 150 || stateData?.aperture !== 11 || stateData?.focusMode !== "finite") fail("captured optical controls do not match the declared tilted reference");
  if (["frontShiftMm", "frontSwingDeg", "rearRiseMm", "rearShiftMm", "rearTiltDeg", "rearSwingDeg", "cameraBodyPitchDeg"].some((key) => stateData?.[key] !== 0)) {
    fail("unexpected camera movement is present in the fixed tilted reference");
  }
  if (observation.seed !== "284719" || !new URL(observation.url).pathname.endsWith("/simulator/free/architecture-foreground") ||
      new URL(observation.url).searchParams.get("sv") !== "1") fail("seeded Architecture + Foreground reset route is required");
  if (observation.preparationFinite !== true || observation.profile?.cocStorageFormat !== "half-float-mm" ||
      observation.profile?.footprintRepresentation !== "local-affine-ellipse") fail("physical CoC preparation or storage metadata is incomplete");
  if (observation.preparation?.film?.sampledWidthMm !== FILM_WIDTH_MM || observation.preparation?.film?.sampledHeightMm !== FILM_HEIGHT_MM) fail("sampled film dimensions differ from the qualified profile");
  const completion = observation.completion;
  const requestId = observation.request?.requestId;
  if (!requestId || completion?.status !== "completed" || completion?.frameId !== observation.frameId ||
      completion?.request?.requestId !== requestId || observation.acceptedUi?.["data-frame-request-id"] !== requestId ||
      observation.acceptedUi?.["data-last-completed-request-id"] !== requestId ||
      completion?.generation?.generationId !== observation.acceptedUi?.["data-renderer-generation"] ||
      observation.expectedSubjectGeneration !== observation.subjectGeneration ||
      completion.requiredOperations !== "all-completed" || completion.generation?.channelId !== observation.request?.channelId ||
      !["sceneRender", "cocFootprint", "farGather", "nearGather", "composite", "display"].every((pass) => observation.passes?.includes(pass))) {
    fail("frame request, subject/renderer generation, or completed production pass identity is contradictory");
  }
  if (policy === "extended" && !ui?.["data-rtt-render-extent-identity"]) fail("extended request lacks actual validated extent identity");
  if (observation.pose?.upWorld && vdot(normalized("pose up", arrayVec3("pose.upWorld", observation.pose.upWorld)), normalized("camera up", { x: observation.cameraWorld[4], y: observation.cameraWorld[5], z: observation.cameraWorld[6] })) < 1 - 1e-8) {
    fail("camera matrix and captured up pose disagree");
  }
  const camera = cameraData(observation);
  const lens = observation.preparation.lens;
  const film = observation.preparation.film;
  const lensBasis = orthogonalBasis("lens aperture", lens.planeNormal, lens.planeBasisX, lens.planeBasisY);
  const filmBasis = orthogonalBasis("film", film.planeNormal, film.planeBasisX, film.planeBasisY);
  const lensCenterMm = pointFromPlane("lens", lens);
  const filmPointMm = pointFromPlane("film", film);
  const expectedLensCenterM = {
    x: stateData.frontShiftMm / 1000,
    y: stateData.frontRiseMm / 1000,
    z: 0,
  };
  if (vlength(vsub(lensCenterMm, vmul(expectedLensCenterM, 1000))) > 1e-6 ||
      vlength(vsub(lensCenterMm, vmul(arrayVec3("camera position", observation.pose.positionWorld), 1000))) > 1e-6) {
    fail("mounted lens centre does not match the canonical front rise/shift and actual camera pose");
  }
  const normalDot = vdot(lensBasis.normal, camera.forward);
  const tiltAngleDeg = Math.acos(clamp(normalDot, -1, 1)) * 180 / Math.PI;
  if (normalDot <= 0 || vdot(lensBasis.normal, camera.up) >= 0 || Math.abs(tiltAngleDeg - state.tilt) > 0.03) {
    fail("actual lens normal contradicts the captured positive front-tilt convention");
  }
  if (vdot(vsub(lensCenterMm, filmPointMm), filmBasis.normal) <= 0) fail("film normal must point from film toward the lens");
  const optics = observation.preparation.optics;
  if (optics?.focalLengthMm !== 150 || optics?.apertureFNumber !== 11 || !close(observation.focalLengthMm, 150)) {
    fail("captured preparation disagrees with the fixed optical profile");
  }
  const focusImageDistanceMm = 150 * state.focus / (state.focus - 150);
  const expectedOnAxisImagePointMm = vsub(lensCenterMm, vmul(lensBasis.normal, focusImageDistanceMm));
  const canonicalFilmNormal = { x: 0, y: 0, z: 1 };
  const canonicalFilmX = { x: 1, y: 0, z: 0 };
  const canonicalFilmY = { x: 0, y: 1, z: 0 };
  const planeResidualMm = vdot(vsub(expectedOnAxisImagePointMm, filmPointMm), filmBasis.normal);
  const projectedFilmDistanceMm = Math.abs(vdot(vsub(filmPointMm, lensCenterMm), lensBasis.normal));
  if (Math.abs(planeResidualMm) > 1e-6 ||
      vlength(vsub(filmBasis.normal, canonicalFilmNormal)) > 1e-8 ||
      vlength(vsub(filmBasis.x, canonicalFilmX)) > 1e-8 ||
      vlength(vsub(filmBasis.y, canonicalFilmY)) > 1e-8 ||
      Math.abs(projectedFilmDistanceMm - optics.imageDistanceMm) > 1e-6) {
    fail("rear film plane is not the independently derived zero-movement conjugate for the captured focus state");
  }
  return { state, policy, camera, lensCenterMm, lensBasis, filmPointMm, filmBasis, optics };
};

const intersectRayAt = (origin, direction, distance) => vadd(origin, vmul(direction, distance));
const worldAtDepthInterval = ({ camera, originMm, direction, depthInterval }) => {
  const forwardDot = vdot(direction, camera.forward);
  if (!(forwardDot > 0)) fail("pixel-centre ray does not travel along camera forward");
  const zLow = depthInterval.viewDepthLowMm;
  const zHigh = depthInterval.viewDepthHighMm;
  const lowT = zLow / forwardDot;
  const highT = zHigh / forwardDot;
  const low = intersectRayAt(originMm, direction, lowT);
  const high = intersectRayAt(originMm, direction, highT);
  return {
    forwardDot,
    point: {
      x: interval(Math.min(low.x, high.x), Math.max(low.x, high.x)),
      y: interval(Math.min(low.y, high.y), Math.max(low.y, high.y)),
      z: interval(Math.min(low.z, high.z), Math.max(low.z, high.z)),
    },
    endpoints: [low, high],
  };
};

const intervalOptics = ({ pointMm, objectDistanceMm, lensCenterMm, lensNormal, lensBasis, filmPointMm, filmBasis, focalLengthMm, apertureFNumber }) => {
  const delta = isubVec(pointMm, toIntervalVec(lensCenterMm));
  const u = objectDistanceMm ?? dotInterval(delta, lensNormal);
  if (u.min <= focalLengthMm + 1e-4) fail("object-distance interval intersects the focal-length singularity");
  // Algebraically combine v*n + (v/U)*q before interval evaluation:
  // v*n + (v/U)*(delta-U*n) = f/(U-f)*delta. Keeping this identity avoids
  // destroying the shared U dependency through interval subtraction/addition.
  const imageScale = idiv(interval(-focalLengthMm, -focalLengthMm), isub(u, interval(focalLengthMm, focalLengthMm)));
  const imageVector = iscaleVec(delta, imageScale);
  const exactImagePoint = iaddVec(toIntervalVec(lensCenterMm), imageVector);
  const side = dotInterval(isubVec(exactImagePoint, toIntervalVec(filmPointMm)), filmBasis.normal);

  const f0MinusLens = vsub(filmPointMm, lensCenterMm);
  const c = interval(vdot(f0MinusLens, filmBasis.normal), vdot(f0MinusLens, filmBasis.normal));
  const d = dotInterval(imageVector, filmBasis.normal);
  if (d.min <= 1e-6 && d.max >= -1e-6) fail("aperture-centre ray approaches the film-plane horizon");
  const t = idiv(c, d);
  const apertureRadius = focalLengthMm / (2 * apertureFNumber);
  const j = [];
  for (const apertureAxis of [lensBasis.x, lensBasis.y]) {
    const g = vdot(apertureAxis, filmBasis.normal);
    const tPrime = iscale(idiv(isub(c, d), imul(d, d)), g);
    // The affine coefficient (1-t) also varies over the interval.
    const exactMapped = iaddVec(iscaleVec(toIntervalVec(apertureAxis), isub(interval(1, 1), t)), iscaleVec(imageVector, tPrime));
    j.push([dotInterval(exactMapped, filmBasis.x), dotInterval(exactMapped, filmBasis.y)]);
  }
  const j00 = j[0][0], j10 = j[0][1], j01 = j[1][0], j11 = j[1][1];
  const c00 = iadd(imul(j00, j00), imul(j01, j01));
  const c01 = iadd(imul(j00, j10), imul(j01, j11));
  const c11 = iadd(imul(j10, j10), imul(j11, j11));
  const traceHalf = iscale(iadd(c00, c11), 0.5);
  const halfDiff = iscale(isub(c00, c11), 0.5);
  const discriminant = isqrt(iadd(imul(halfDiff, halfDiff), imul(c01, c01)));
  const majorSquared = iadd(traceHalf, discriminant);
  const minorSquared = isub(traceHalf, discriminant);
  const majorRadius = iscale(isqrt(majorSquared), apertureRadius);
  const minorRadius = iscale(isqrt(minorSquared), apertureRadius);
  const equivalentMagnitude = iscale(isqrt(imul(majorRadius, minorRadius)), 2);
  const signedDiameter = side.min > 0
    ? equivalentMagnitude
    : side.max < 0
      ? iscale(equivalentMagnitude, -1)
      : interval(-equivalentMagnitude.max, equivalentMagnitude.max);
  const orientation = intervalOrientation(c00, c01, c11);
  return {
    objectDistanceMm: u,
    imagePointMm: exactImagePoint,
    filmSideMm: side,
    signedCoCDiameterMm: signedDiameter,
    majorRadiusMm: majorRadius,
    minorRadiusMm: minorRadius,
    majorMinusMinorMinMm: majorRadius.min - minorRadius.max,
    orientation,
    jacobian: [[j00, j01], [j10, j11]],
    apertureRadiusMm: apertureRadius,
  };
};

const dotInterval = (a, b) => {
  let sum = interval(0, 0);
  for (const key of ["x", "y", "z"]) sum = iadd(sum, iscale(a[key], b[key]));
  return sum;
};

const minAbsolute = (range) => range.min <= 0 && range.max >= 0 ? 0 : Math.min(Math.abs(range.min), Math.abs(range.max));
const maxAbsolute = (range) => Math.max(Math.abs(range.min), Math.abs(range.max));
const vectorNormUpper = (vector) => Math.hypot(maxAbsolute(vector.x), maxAbsolute(vector.y), maxAbsolute(vector.z));

/** Analytic full-aperture bound for the nonlinear ray/plane remainder over the entire image-point interval. */
const boundIntervalBoundaryRemainder = (frame, optical) => {
  const { lensCenterMm: lens, lensBasis, filmPointMm: film, filmBasis } = frame;
  const imageFromLens = isubVec(optical.imagePointMm, toIntervalVec(lens));
  const d = dotInterval(imageFromLens, filmBasis.normal);
  const cValue = vdot(vsub(film, lens), filmBasis.normal);
  const c = interval(cValue, cValue);
  const k = isub(d, c);
  const apertureProjection = Math.hypot(vdot(lensBasis.x, filmBasis.normal), vdot(lensBasis.y, filmBasis.normal));
  const sMax = optical.apertureRadiusMm * apertureProjection;
  const denominatorMin = minAbsolute(d);
  const boundaryDenominatorMin = denominatorMin - sMax;
  if (!(denominatorMin > 1e-6 && boundaryDenominatorMin > 1e-6)) fail("accepted depth interval lets the aperture boundary cross the film-plane horizon");
  const kMax = maxAbsolute(k);
  const centerRayVector = isubVec(toIntervalVec(lens), optical.imagePointMm);
  const centerRayLengthMax = vectorNormUpper(centerRayVector);
  const firstOrderResidual = kMax * sMax * sMax * centerRayLengthMax /
    (denominatorMin * denominatorMin * boundaryDenominatorMin);
  const secondOrderResidual = kMax * sMax * optical.apertureRadiusMm /
    (denominatorMin * boundaryDenominatorMin);
  const bound = firstOrderResidual + secondOrderResidual;
  if (!finite(bound) || bound < 0) fail("analytic aperture boundary remainder bound is invalid");
  return bound;
};

const moduloPiDifference = (a, b) => {
  const raw = Math.abs(a - b) % Math.PI;
  return Math.min(raw, Math.PI - raw);
};
const intervalOrientation = (c00, c01, c11) => {
  const x = isub(c00, c11);
  const y = iscale(c01, 2);
  if (x.min <= 0 && x.max >= 0 && y.min <= 0 && y.max >= 0) return { resolved: false, centerRad: null, halfWidthRad: Math.PI / 2 };
  const angles = [
    Math.atan2(y.min, x.min) / 2, Math.atan2(y.min, x.max) / 2,
    Math.atan2(y.max, x.min) / 2, Math.atan2(y.max, x.max) / 2,
  ].map((angle) => ((angle % Math.PI) + Math.PI) % Math.PI);
  const center = angles[0];
  const distances = angles.map((angle) => {
    let diff = angle - center;
    while (diff > Math.PI / 2) diff -= Math.PI;
    while (diff < -Math.PI / 2) diff += Math.PI;
    return diff;
  });
  const min = Math.min(...distances), max = Math.max(...distances);
  if (max - min >= Math.PI / 2) return { resolved: false, centerRad: null, halfWidthRad: Math.PI / 2 };
  let centerRad = center + (min + max) / 2;
  centerRad = ((centerRad % Math.PI) + Math.PI) % Math.PI;
  return { resolved: true, centerRad, halfWidthRad: (max - min) / 2 };
};

const normalizeBasis = (normal, axis1, axis2) => orthogonalBasis("captured plane", normal, axis1, axis2);
const pointReference = ({ pointWorldMm, lensCenterWorldMm, lensNormalWorldUnit, apertureBasisXWorldUnit, apertureBasisYWorldUnit,
  filmPointWorldMm, filmNormalWorldUnit, filmBasisXWorldUnit, filmBasisYWorldUnit, focalLengthMm, apertureFNumber }) => {
  if (!vec3(pointWorldMm) || !vec3(lensCenterWorldMm) || !vec3(filmPointWorldMm)) fail("tilted optical reference points must be finite world-mm vectors");
  if (!(finite(focalLengthMm) && focalLengthMm > 0 && finite(apertureFNumber) && apertureFNumber > 0)) fail("focal length and f-number must be finite and positive");
  const lensNormal = normalized("lens normal", lensNormalWorldUnit);
  const lensBasis = normalizeBasis(lensNormalWorldUnit, apertureBasisXWorldUnit, apertureBasisYWorldUnit);
  const filmBasis = normalizeBasis(filmNormalWorldUnit, filmBasisXWorldUnit, filmBasisYWorldUnit);
  const delta = vsub(pointWorldMm, lensCenterWorldMm);
  const objectDistanceMm = vdot(delta, lensNormal);
  if (!(finite(objectDistanceMm) && objectDistanceMm > focalLengthMm + 1e-4)) fail("object must be beyond the lens focal-length singularity");
  const lateral = vsub(delta, vmul(lensNormal, objectDistanceMm));
  const imageDistanceMm = focalLengthMm * objectDistanceMm / (objectDistanceMm - focalLengthMm);
  const imagePointMm = vsub(vsub(lensCenterWorldMm, vmul(lensNormal, imageDistanceMm)), vmul(lateral, imageDistanceMm / objectDistanceMm));
  const filmSideMm = vdot(vsub(imagePointMm, filmPointWorldMm), filmBasis.normal);
  const centerDelta = vsub(filmPointWorldMm, lensCenterWorldMm);
  const imageVector = vsub(imagePointMm, lensCenterWorldMm);
  const denominator = vdot(imageVector, filmBasis.normal);
  if (!finite(denominator) || Math.abs(denominator) <= 1e-6) fail("image point lies at the film-plane projection horizon");
  const centerNumerator = vdot(centerDelta, filmBasis.normal);
  const rayParameter = centerNumerator / denominator;
  if (!finite(rayParameter) || rayParameter <= 0) fail("central aperture ray does not reach the film plane forward");
  const apertureRadiusMm = focalLengthMm / (2 * apertureFNumber);
  const columns = [];
  for (const basis of [lensBasis.x, lensBasis.y]) {
    const axisNormal = vdot(basis, filmBasis.normal);
    const mapped = vmul(vsub(basis, vmul(imageVector, axisNormal / denominator)), 1 - rayParameter);
    columns.push({ x: vdot(mapped, filmBasis.x), y: vdot(mapped, filmBasis.y) });
  }
  const matrix00 = columns[0].x, matrix10 = columns[0].y;
  const matrix01 = columns[1].x, matrix11 = columns[1].y;
  const covariance00 = matrix00 * matrix00 + matrix01 * matrix01;
  const covariance01 = matrix00 * matrix10 + matrix01 * matrix11;
  const covariance11 = matrix10 * matrix10 + matrix11 * matrix11;
  const traceHalf = (covariance00 + covariance11) / 2;
  const discriminant = Math.hypot((covariance00 - covariance11) / 2, covariance01);
  const majorRadiusMm = apertureRadiusMm * Math.sqrt(Math.max(0, traceHalf + discriminant));
  const minorRadiusMm = apertureRadiusMm * Math.sqrt(Math.max(0, traceHalf - discriminant));
  if (!(finite(majorRadiusMm) && finite(minorRadiusMm) && majorRadiusMm >= minorRadiusMm && minorRadiusMm >= 0)) fail("physical aperture footprint axes are invalid");
  const orientationRad = majorRadiusMm - minorRadiusMm > 0
    ? ((0.5 * Math.atan2(2 * covariance01, covariance00 - covariance11)) % Math.PI + Math.PI) % Math.PI
    : 0;
  const sideSign = Math.abs(filmSideMm) <= 1e-12 ? 0 : Math.sign(filmSideMm);
  const signedCoCDiameterMm = sideSign * 2 * Math.sqrt(majorRadiusMm * minorRadiusMm);
  const equivalentFromDeterminant = sideSign * 2 * apertureRadiusMm * Math.sqrt(Math.abs(matrix00 * matrix11 - matrix01 * matrix10));
  if (Math.abs(signedCoCDiameterMm - equivalentFromDeterminant) > 1e-9 * Math.max(1, Math.abs(signedCoCDiameterMm))) {
    fail("ellipse area and aperture-projection equivalent diameters disagree");
  }
  let maximumAffineBoundaryResidualMm = 0;
  const centerAperture = lensCenterWorldMm;
  const centerNumerator2 = vdot(vsub(filmPointWorldMm, centerAperture), filmBasis.normal);
  const centerDenominator2 = vdot(vsub(imagePointMm, centerAperture), filmBasis.normal);
  const denominatorAmplitude = apertureRadiusMm * Math.hypot(vdot(lensBasis.x, filmBasis.normal), vdot(lensBasis.y, filmBasis.normal));
  if (Math.abs(centerDenominator2) - denominatorAmplitude <= 1e-6) fail("aperture boundary crosses the film-plane horizon");
  const centerT = centerNumerator2 / centerDenominator2;
  const centerHit = vadd(centerAperture, vmul(vsub(imagePointMm, centerAperture), centerT));
  const centerCoordinates = {
    x: vdot(vsub(centerHit, filmPointWorldMm), filmBasis.x),
    y: vdot(vsub(centerHit, filmPointWorldMm), filmBasis.y),
  };
  for (let index = 0; index < BOUNDARY_SAMPLES; index += 1) {
    const angle = 2 * Math.PI * index / BOUNDARY_SAMPLES;
    const a1 = apertureRadiusMm * Math.cos(angle);
    const a2 = apertureRadiusMm * Math.sin(angle);
    const aperturePoint = vadd(centerAperture, vadd(vmul(lensBasis.x, a1), vmul(lensBasis.y, a2)));
    const numerator = vdot(vsub(filmPointWorldMm, aperturePoint), filmBasis.normal);
    const rayDenominator = vdot(vsub(imagePointMm, aperturePoint), filmBasis.normal);
    if (!finite(rayDenominator) || Math.abs(rayDenominator) <= 1e-6) fail("aperture boundary ray is parallel to the film plane");
    const t = numerator / rayDenominator;
    if (!(finite(t) && t > 0)) fail("aperture boundary ray does not reach the film plane forward");
    const hit = vadd(aperturePoint, vmul(vsub(imagePointMm, aperturePoint), t));
    const actual = { x: vdot(vsub(hit, filmPointWorldMm), filmBasis.x), y: vdot(vsub(hit, filmPointWorldMm), filmBasis.y) };
    const affine = { x: centerCoordinates.x + matrix00 * a1 + matrix01 * a2, y: centerCoordinates.y + matrix10 * a1 + matrix11 * a2 };
    maximumAffineBoundaryResidualMm = Math.max(maximumAffineBoundaryResidualMm, Math.hypot(actual.x - affine.x, actual.y - affine.y));
  }
  const majorPixelVector = {
    x: Math.cos(orientationRad) * majorRadiusMm * FILM_WIDTH_PX / FILM_WIDTH_MM,
    y: -Math.sin(orientationRad) * majorRadiusMm * FILM_HEIGHT_PX / FILM_HEIGHT_MM,
  };
  const minorPixelVector = {
    x: -Math.sin(orientationRad) * minorRadiusMm * FILM_WIDTH_PX / FILM_WIDTH_MM,
    y: -Math.cos(orientationRad) * minorRadiusMm * FILM_HEIGHT_PX / FILM_HEIGHT_MM,
  };
  return {
    objectDistanceMm, imageDistanceMm, imagePointMm, filmSideMm, signedCoCDiameterMm,
    majorRadiusMm, minorRadiusMm, orientationRad, apertureRadiusMm, maximumAffineBoundaryResidualMm,
    majorPixelVector, minorPixelVector, areaEquivalentDiameterMm: equivalentFromDeterminant,
    boundarySampleCount: BOUNDARY_SAMPLES,
  };
};

/** Independent physical reference; does not call the production CoC/footprint implementation. */
export const deriveTiltedOpticalReference = (input) => pointReference(input);

export const depth01IntervalFromBits = (bits, nearMm, farMm) => {
  const depth01 = decodeFloat32DepthBits(bits);
  if (depth01 === 1) fail("clear depth is not a visible surface witness");
  const spacing = Math.max(Math.abs(nextFloat32(depth01, 1) - depth01), Math.abs(depth01 - nextFloat32(depth01, -1)));
  const conversionAllowance = Math.max(spacing, F32_FLOOR);
  const normalized = interval(Math.max(0, depth01 - 1 / D24_MAX - conversionAllowance), Math.min(1, depth01 + 1 / D24_MAX + conversionAllowance));
  const depthInterval = conservativeDepthCodeIntervalMm({
    depth01, nearMm, farMm, depthBits: D24_BITS, fullCodeAllowance: 1 + conversionAllowance * D24_MAX,
  });
  const expanded = {
    ...depthInterval,
    viewDepthLowMm: viewDepthMmFromDepth01(normalized.min, nearMm, farMm),
    viewDepthHighMm: viewDepthMmFromDepth01(normalized.max, nearMm, farMm),
    sampledFloat32NeighborAllowance01: conversionAllowance,
    depth01Low: normalized.min,
    depth01High: normalized.max,
  };
  return { depth01, depth01Range: normalized, depthInterval: expanded };
};

const projectedDepth01 = (pointWorldM, camera) => {
  const view = matrixVector(camera.cameraWorldInverse, [pointWorldM.x, pointWorldM.y, pointWorldM.z, 1]);
  const clip = matrixVector(camera.projection, view);
  if (!finite(clip[3]) || Math.abs(clip[3]) < 1e-12) fail("world first hit has an invalid projected W");
  return { ndcX: clip[0] / clip[3], ndcY: clip[1] / clip[3], depth01: clip[2] / clip[3] * 0.5 + 0.5, view };
};

const minimumBarycentricCoordinate = (point, triangle) => {
  const [a, b, c] = triangle;
  const v0 = vsub(b, a), v1 = vsub(c, a), v2 = vsub(point, a);
  const d00 = vdot(v0, v0), d01 = vdot(v0, v1), d11 = vdot(v1, v1);
  const d20 = vdot(v2, v0), d21 = vdot(v2, v1);
  const denominator = d00 * d11 - d01 * d01;
  if (!finite(denominator) || Math.abs(denominator) <= 1e-16) fail("selected witness triangle is degenerate");
  const b1 = (d11 * d20 - d01 * d21) / denominator;
  const b2 = (d00 * d21 - d01 * d20) / denominator;
  return Math.min(1 - b1 - b2, b1, b2);
};

const verifyCellGeometry = ({ cell, observation, frame, camera, depth, selection }) => {
  if (!Number.isInteger(cell?.row) || !Number.isInteger(cell?.col) || cell.row < 0 || cell.row >= 64 || cell.col < 0 || cell.col >= 80) fail("cell must identify a selected 80 × 64 survey coordinate");
  const expected = Object.values(selection.states[frame.state.name])
    .find((selection) => selection.row === cell.row && selection.col === cell.col);
  if (!expected || cell.pixelX !== expected.pixelX || cell.pixelY !== expected.pixelY || cell.name !== expected.name || cell.faceIndex !== expected.faceIndex) {
    fail("cell does not match the predeclared geometry-only witness selection");
  }
  if (!Array.isArray(cell.triangleWorldM) || cell.triangleWorldM.length !== 3) fail("selected witness lacks its actual first-hit triangle");
  if (cell.kind === "open" || cell.kind === "clipped") fail("selected witness is not a visible surface in this policy");
  if (frame.policy === "extended" && cell.row === 49 && cell.col === 8 && cell.kind !== "architecture") fail("recovered witness is not actual courtyard architecture");
  if (cell.row === 49 && cell.col === 8 && !cell.name.startsWith("courtyard-building-")) fail("recovered witness is not on courtyard geometry");
  if (!Array.isArray(cell.cocRgbaHalfFloat) || cell.cocRgbaHalfFloat.length !== 4 || !cell.cocRgbaHalfFloat.every(finite)) fail("actual stored RGBA16F CoC target channels are missing");
  if (cell.sampledDepthBits === null || !Number.isInteger(cell.sampledDepthBits)) fail("actual sampled binary32 depth bits are missing");
  if (!finite(cell.normalizedDepth) || Math.fround(cell.normalizedDepth) !== depth.depth01) fail("decoded sampled depth contradicts the captured depth bits");
  const originM = arrayVec3("ray origin", cell.rayOriginWorldM);
  const direction = normalized("pixel-centre ray", arrayVec3("pixel-centre ray direction", cell.rayDirectionWorld));
  const hitM = arrayVec3("first hit", cell.hitWorldM);
  const hitMm = vmul(hitM, 1000);
  const originMm = vmul(originM, 1000);
  const rayDistanceMm = vdot(vsub(hitMm, originMm), direction);
  if (!(rayDistanceMm > 0)) fail("independent first hit lies behind the pixel-centre ray origin");
  const closest = vadd(originMm, vmul(direction, rayDistanceMm));
  const rayHitResidualMm = vlength(vsub(hitMm, closest));
  if (rayHitResidualMm > RAY_HIT_TOLERANCE_MM) fail("independent first hit contradicts the pixel-centre ray");
  const hitForwardDepthMm = vdot(vsub(hitMm, vmul(camera.originM, 1000)), camera.forward);
  if (expected.analyticDepthM !== undefined && Math.abs(hitForwardDepthMm / 1000 - expected.analyticDepthM) > 0.000002) fail("source-era geometric depth expectation mismatch");
  const triangleMm = cell.triangleWorldM.map((vertex, index) => {
    const result = vmul(arrayVec3(`triangleWorldM[${index}]`, vertex), 1000);
    return result;
  });
  const triangleDepths = triangleMm.map((vertex) => vdot(vsub(vertex, vmul(camera.originM, 1000)), camera.forward));
  const triangleDepthSpreadMm = Math.max(...triangleDepths) - Math.min(...triangleDepths);
  if (triangleDepthSpreadMm > CONSTANT_DEPTH_TRIANGLE_TOLERANCE_MM) fail("selected surface triangle is not constant camera-forward depth within the predeclared interior witness bound");
  const barycentricInterior = minimumBarycentricCoordinate(hitMm, triangleMm);
  if (barycentricInterior < MINIMUM_BARYCENTRIC_INTERIOR) fail("selected first hit is too close to its triangle boundary for an interior depth witness");
  const projectedHit = projectedDepth01(hitM, camera);
  const pixelNdcX = 2 * (cell.pixelX + 0.5) / observation.width - 1;
  const pixelNdcY = 2 * (cell.pixelY + 0.5) / observation.height - 1;
  if (Math.abs(projectedHit.ndcX - pixelNdcX) > 1e-5 || Math.abs(projectedHit.ndcY - pixelNdcY) > 1e-5) fail("captured hit does not correspond to the declared pixel-centre ray");
  if (projectedHit.depth01 < depth.depth01Range.min || projectedHit.depth01 > depth.depth01Range.max) fail("independent first-hit depth is outside the witnessed D24 and sampled-float envelope");
  const rayOriginExpectedM = { x: camera.originM.x, y: camera.originM.y, z: camera.originM.z };
  if (vlength(vsub(originM, rayOriginExpectedM)) > 1e-8) fail("pixel-centre ray origin differs from the actual camera position");
  if (hitForwardDepthMm < camera.nearMm || hitForwardDepthMm > camera.farMm) fail("selected first hit lies outside the actual frame clip interval");
  const cameraDirectionAtPixel = matrixVector(camera.inverseProjection, [pixelNdcX, pixelNdcY, 0, 1]);
  if (Math.abs(cameraDirectionAtPixel[3]) < 1e-12) fail("pixel-centre projection ray has an invalid homogeneous divisor");
  const viewRay = { x: cameraDirectionAtPixel[0] / cameraDirectionAtPixel[3], y: cameraDirectionAtPixel[1] / cameraDirectionAtPixel[3], z: cameraDirectionAtPixel[2] / cameraDirectionAtPixel[3] };
  const worldRay4 = matrixVector(camera.cameraWorld, [viewRay.x, viewRay.y, viewRay.z, 1]);
  const matrixRay = normalized("matrix pixel ray", { x: worldRay4[0] / worldRay4[3] - originM.x, y: worldRay4[1] / worldRay4[3] - originM.y, z: worldRay4[2] / worldRay4[3] - originM.z });
  if (vdot(matrixRay, direction) < 1 - 1e-8) fail("recorded pixel-centre ray contradicts the captured projection and camera matrices");
  const expectedDepth = depth01FromViewDepthMm(hitForwardDepthMm, camera.nearMm, camera.farMm);
  if (Math.abs(expectedDepth - projectedHit.depth01) > 2e-6) fail("camera-forward depth and actual projection depth disagree");
  const recoveredPosition = worldAtDepthInterval({ camera, originMm, direction, depthInterval: depth.depthInterval });
  const gpuObserver = decodeObserverCell(observation.a2GpuObserver, cell.row, cell.col);
  const reconstruction = reconstructTiltedWorldPositionFloat32Interval({
    depth01Range: depth.depth01Range,
    pixelX: cell.pixelX, pixelY: cell.pixelY, width: observation.width, height: observation.height,
    inverseProjectionMatrixElements: camera.inverseProjection, cameraWorldMatrixElements: camera.cameraWorld,
  });
  const observerPositionMm = vmul(gpuObserver.worldPositionM, 1000);
  for (const key of ["x", "y", "z"]) {
    if (observerPositionMm[key] < reconstruction[key].min || observerPositionMm[key] > reconstruction[key].max) fail(`observer ${key} position falls outside the independently bounded highp matrix reconstruction`);
    // The recorded world hit, D24 ray envelope, and test-owned replay must agree.
    const min = Math.min(recoveredPosition.point[key].min, reconstruction[key].min, hitMm[key]);
    const max = Math.max(recoveredPosition.point[key].max, reconstruction[key].max, hitMm[key]);
    if (observerPositionMm[key] < min || observerPositionMm[key] > max) fail(`observer ${key} position contradicts the independent depth/ray/geometry envelope`);
  }
  const geometryPosition = {
    // Keep the exact pixel-centre ray's D24 uncertainty correlated. Matrix
    // reconstruction arithmetic is retained and checked separately above.
    x: interval(Math.min(recoveredPosition.point.x.min, hitMm.x), Math.max(recoveredPosition.point.x.max, hitMm.x)),
    y: interval(Math.min(recoveredPosition.point.y.min, hitMm.y), Math.max(recoveredPosition.point.y.max, hitMm.y)),
    z: interval(Math.min(recoveredPosition.point.z.min, hitMm.z), Math.max(recoveredPosition.point.z.max, hitMm.z)),
  };
  const lensNormal = frame.lensBasis.normal;
  const lensCenter = frame.lensCenterMm;
  const endpointObjectDistances = recoveredPosition.endpoints.map((point) => vdot(vsub(point, lensCenter), lensNormal));
  const geometricLensNormalObjectDistanceMm = interval(Math.min(...endpointObjectDistances), Math.max(...endpointObjectDistances));
  return { expected, originM, direction, hitMm, hitForwardDepthMm, rayHitResidualMm, triangleDepthSpreadMm, barycentricInterior, projectedHit, recoveredPosition, gpuObserver, observerPositionMm, reconstruction, geometryPosition, geometricLensNormalObjectDistanceMm };
};

const verifyRecoveredHiddenCell = (observation, cell, expectedStateName, selection) => {
  const frame = verifyFrame(observation);
  if (frame.state.name !== expectedStateName) fail("legacy clipped witness belongs to a different tilted state");
  const expected = selection.states[expectedStateName].recovered;
  if (!cell || cell.kind !== "clipped" || cell.row !== expected.row || cell.col !== expected.col ||
      cell.pixelX !== expected.pixelX || cell.pixelY !== expected.pixelY ||
      cell.name !== expected.name || cell.faceIndex !== expected.faceIndex) {
    fail("legacy hidden witness does not match its predeclared coordinate/ray/triangle identity");
  }
  if (!Array.isArray(cell.triangleWorldM) || cell.triangleWorldM.length !== 3 ||
      !Array.isArray(cell.objectWorldMatrix) || cell.objectWorldMatrix.length !== 16 || !cell.objectWorldMatrix.every(finite)) {
    fail("legacy hidden witness lacks its actual triangle or object transform");
  }
  if (cell.firstHit && (cell.firstHit.name !== expected.name || cell.firstHit.faceIndex !== expected.faceIndex ||
      !Array.isArray(cell.firstHit.hitWorldM) || cell.firstHit.hitWorldM.length !== 3)) {
    fail("legacy hidden witness first-hit identity contradicts its selected courtyard surface");
  }
  const originM = arrayVec3("legacy hidden ray origin", cell.rayOriginWorldM);
  const direction = normalized("legacy hidden pixel-centre ray", arrayVec3("legacy hidden ray direction", cell.rayDirectionWorld));
  const hitM = arrayVec3("legacy hidden first hit", cell.hitWorldM);
  const originMm = vmul(originM, 1000), hitMm = vmul(hitM, 1000);
  if (vlength(vsub(originM, frame.camera.originM)) > 1e-8) fail("legacy hidden ray origin differs from the actual camera position");
  const alongRayMm = vdot(vsub(hitMm, originMm), direction);
  const rayResidualMm = vlength(vsub(hitMm, vadd(originMm, vmul(direction, alongRayMm))));
  if (!(alongRayMm > 0) || rayResidualMm > RAY_HIT_TOLERANCE_MM) fail("legacy hidden courtyard first hit contradicts its selected pixel-centre ray");
  const triangleMm = cell.triangleWorldM.map((point, index) => vmul(arrayVec3(`legacy hidden triangle[${index}]`, point), 1000));
  const depths = triangleMm.map((point) => vdot(vsub(point, vmul(frame.camera.originM, 1000)), frame.camera.forward));
  const hitForwardDepthMm = vdot(vsub(hitMm, vmul(frame.camera.originM, 1000)), frame.camera.forward);
  if (Math.max(...depths) - Math.min(...depths) > CONSTANT_DEPTH_TRIANGLE_TOLERANCE_MM ||
      minimumBarycentricCoordinate(hitMm, triangleMm) < MINIMUM_BARYCENTRIC_INTERIOR) {
    fail("legacy hidden courtyard witness is not an interior constant-depth triangle hit");
  }
  const projected = projectedDepth01(hitM, frame.camera);
  const pixelNdcX = 2 * (cell.pixelX + 0.5) / observation.width - 1;
  const pixelNdcY = 2 * (cell.pixelY + 0.5) / observation.height - 1;
  if (Math.abs(projected.ndcX - pixelNdcX) > 1e-5 || Math.abs(projected.ndcY - pixelNdcY) > 1e-5 ||
      !(hitForwardDepthMm > frame.camera.farMm) || !(projected.view[2] * -1000 > frame.camera.farMm)) {
    fail("legacy hidden courtyard first hit is not the selected pixel beyond the actual far plane");
  }
  if (cell.firstHit && vlength(vsub(arrayVec3("legacy actual first hit", cell.firstHit.hitWorldM), hitM)) > 1e-8) {
    fail("legacy hidden selected hit contradicts the retained actual raycaster first-hit point");
  }
  const ndcNear = matrixVector(frame.camera.inverseProjection, [pixelNdcX, pixelNdcY, 0, 1]);
  if (Math.abs(ndcNear[3]) < 1e-12) fail("legacy hidden projection ray has an invalid homogeneous divisor");
  const viewRay = { x: ndcNear[0] / ndcNear[3], y: ndcNear[1] / ndcNear[3], z: ndcNear[2] / ndcNear[3] };
  const worldRay = matrixVector(frame.camera.cameraWorld, [viewRay.x, viewRay.y, viewRay.z, 1]);
  const matrixRay = normalized("legacy hidden matrix ray", {
    x: worldRay[0] / worldRay[3] - originM.x,
    y: worldRay[1] / worldRay[3] - originM.y,
    z: worldRay[2] / worldRay[3] - originM.z,
  });
  if (vdot(matrixRay, direction) < 1 - 1e-8) fail("legacy hidden selected ray contradicts its actual projection and camera matrices");
  return { accepted: true, row: cell.row, col: cell.col, name: cell.name, faceIndex: cell.faceIndex,
    cameraForwardDepthMm: hitForwardDepthMm, actualFarMm: frame.camera.farMm, rayHitResidualMm: rayResidualMm };
};

const decodeObserverCell = (observer, row, col) => {
  if (!observer || observer.encoding !== "float32-bits-rgba8-le" || observer.width !== 80 || observer.height !== 64 ||
      observer.origin !== "bottom-left" || observer.sampling !== "texelFetch-pixel-center") fail("test-owned highp physical-CoC replay is missing or unsupported");
  const count = 80 * 64;
  const decode = (name) => {
    if (typeof observer[name] !== "string") fail(`GPU observer ${name} channel is missing`);
    const bytes = Buffer.from(observer[name], "base64");
    if (bytes.length !== count * 4) fail(`GPU observer ${name} channel has an invalid size`);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const result = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      result[i] = view.getFloat32(i * 4, true);
      if (!finite(result[i])) fail(`GPU observer ${name}[${i}] is non-finite`);
    }
    return result;
  };
  const x = decode("worldX"), y = decode("worldY"), z = decode("worldZ");
  const coc = decode("signedCoCMm"), major = decode("majorRadiusMm"), minor = decode("minorRadiusMm");
  const index = (63 - row) * 80 + col;
  return { worldPositionM: { x: x[index], y: y[index], z: z[index] }, signedCoCDiameterMm: coc[index], majorRadiusMm: major[index], minorRadiusMm: minor[index] };
};

const evaluateAtPosition = (frame, pointMm) => pointReference({
  pointWorldMm: pointMm,
  lensCenterWorldMm: frame.lensCenterMm,
  lensNormalWorldUnit: frame.lensBasis.normal,
  apertureBasisXWorldUnit: frame.lensBasis.x,
  apertureBasisYWorldUnit: frame.lensBasis.y,
  filmPointWorldMm: frame.filmPointMm,
  filmNormalWorldUnit: frame.filmBasis.normal,
  filmBasisXWorldUnit: frame.filmBasis.x,
  filmBasisYWorldUnit: frame.filmBasis.y,
  focalLengthMm: 150,
  apertureFNumber: 11,
});

const compareIntervalValue = (actual, range, tolerance, name) => {
  if (!finite(actual) || actual < range.min - tolerance || actual > range.max + tolerance) fail(`${name} is outside the independently propagated physical interval and predeclared accuracy allowance`);
  return { actual, expectedRange: range, toleranceMm: tolerance, residualFromMidpointMm: actual - (range.min + range.max) / 2 };
};

const evaluatedIntervalOptics = (frame, cellGeometry) => intervalOptics({
  pointMm: cellGeometry.geometryPosition,
  objectDistanceMm: cellGeometry.geometricLensNormalObjectDistanceMm,
  lensCenterMm: frame.lensCenterMm,
  lensNormal: frame.lensBasis.normal,
  lensBasis: frame.lensBasis,
  filmPointMm: frame.filmPointMm,
  filmBasis: frame.filmBasis,
  focalLengthMm: 150,
  apertureFNumber: 11,
});

const angleIntervalContains = (angle, center, halfWidth) => moduloPiDifference(angle, center) <= halfWidth;

const widenOpticsForBoundaryRemainder = (optical, boundaryRemainderMm) => {
  const widenRadius = (range) => interval(Math.max(0, range.min - boundaryRemainderMm), range.max + boundaryRemainderMm);
  const majorRadiusMm = widenRadius(optical.majorRadiusMm);
  const minorRadiusMm = widenRadius(optical.minorRadiusMm);
  const magnitude = interval(2 * Math.sqrt(majorRadiusMm.min * minorRadiusMm.min), 2 * Math.sqrt(majorRadiusMm.max * minorRadiusMm.max));
  const signedCoCDiameterMm = optical.filmSideMm.min > 0
    ? magnitude
    : optical.filmSideMm.max < 0
      ? interval(-magnitude.max, -magnitude.min)
      : interval(-magnitude.max, magnitude.max);
  const boundaryAngleWidthRad = majorRadiusMm.min > 0
    ? 2 * Math.asin(Math.min(1, boundaryRemainderMm / (2 * majorRadiusMm.min)))
    : Math.PI / 2;
  const orientation = optical.orientation.resolved
    ? { ...optical.orientation, halfWidthRad: Math.min(Math.PI / 2, optical.orientation.halfWidthRad + boundaryAngleWidthRad) }
    : optical.orientation;
  return {
    ...optical,
    signedCoCDiameterMm,
    majorRadiusMm,
    minorRadiusMm,
    majorMinusMinorMinMm: majorRadiusMm.min - minorRadiusMm.max,
    orientation,
    boundaryRemainderMm,
    boundaryAngleWidthRad,
  };
};

/** Evaluate one preselected actual pixel using independent lens-normal and aperture/film geometry. */
export const evaluateTiltedReferenceWitness = (observation, cell, selection = A2_TILTED_WITNESS_SELECTION) => {
  try {
    const frame = verifyFrame(observation);
    const depth = depth01IntervalFromBits(cell?.sampledDepthBits, frame.camera.nearMm, frame.camera.farMm);
    if (cell.normalizedDepth !== undefined && Math.fround(cell.normalizedDepth) !== depth.depth01) fail("sampled depth float contradicts its retained bit pattern");
    const geometry = verifyCellGeometry({ cell, observation, frame, camera: frame.camera, depth, selection });
    const geometricRange = evaluatedIntervalOptics(frame, geometry);
    const atHit = evaluateAtPosition(frame, geometry.hitMm);
    const atObserver = evaluateAtPosition(frame, geometry.observerPositionMm);
    const boundaryResidualUpperMm = boundIntervalBoundaryRemainder(frame, geometricRange);
    if (atHit.maximumAffineBoundaryResidualMm > boundaryResidualUpperMm + 1e-9 ||
        atObserver.maximumAffineBoundaryResidualMm > boundaryResidualUpperMm + 1e-9) {
      fail("analytic aperture remainder bound failed its independent pointwise cross-check");
    }
    const qualifiedGeometryRange = widenOpticsForBoundaryRemainder(geometricRange, boundaryResidualUpperMm);
    const observer = geometry.gpuObserver;
    const stored = {
      signedCoCDiameterMm: cell.cocRgbaHalfFloat[0],
      majorRadiusMm: cell.cocRgbaHalfFloat[1],
      minorRadiusMm: cell.cocRgbaHalfFloat[2],
      encodedOrientation: cell.cocRgbaHalfFloat[3],
    };
    if (!(stored.majorRadiusMm >= stored.minorRadiusMm && stored.minorRadiusMm >= 0 && stored.encodedOrientation >= 0 && stored.encodedOrientation <= 1)) {
      fail("stored physical footprint axes or encoded orientation are invalid");
    }
    for (const key of ["signedCoCDiameterMm", "majorRadiusMm", "minorRadiusMm"]) if (!finite(observer[key])) fail(`observer ${key} is missing`);
    if (observer.majorRadiusMm < observer.minorRadiusMm || observer.minorRadiusMm < 0) fail("test-owned replay footprint axes are collapsed or contradictory");
    const signedAreaEquivalent = (signedDiameter, major, minor) => Math.sign(signedDiameter) * 2 * Math.sqrt(major * minor);
    const replayAreaEquivalentMm = signedAreaEquivalent(observer.signedCoCDiameterMm, observer.majorRadiusMm, observer.minorRadiusMm);
    const replayAreaToleranceMm = Math.max(1e-7, Math.abs(observer.signedCoCDiameterMm) * 2 ** -20);
    if (Math.abs(observer.signedCoCDiameterMm - replayAreaEquivalentMm) > replayAreaToleranceMm) {
      fail("test-owned replay CoC is inconsistent with its major/minor area-equivalent axes");
    }
    const targetAreaEquivalentMm = signedAreaEquivalent(stored.signedCoCDiameterMm, stored.majorRadiusMm, stored.minorRadiusMm);
    const targetAreaToleranceMm = DIAMETER_ERROR_MM + binary16UlpMm(stored.signedCoCDiameterMm) +
      Math.abs(targetAreaEquivalentMm - signedAreaEquivalent(stored.signedCoCDiameterMm,
        stored.majorRadiusMm + binary16UlpMm(stored.majorRadiusMm),
        stored.minorRadiusMm + binary16UlpMm(stored.minorRadiusMm)));
    if (Math.abs(stored.signedCoCDiameterMm - targetAreaEquivalentMm) > targetAreaToleranceMm) {
      fail("stored CoC is inconsistent with its major/minor area-equivalent axes");
    }

    const diagnostic = {
      signedCoCDiameter: compareIntervalValue(observer.signedCoCDiameterMm, {
        min: atObserver.signedCoCDiameterMm, max: atObserver.signedCoCDiameterMm,
      }, DIAMETER_ERROR_MM, "replay signed CoC diameter"),
      majorRadius: compareIntervalValue(observer.majorRadiusMm, { min: atObserver.majorRadiusMm, max: atObserver.majorRadiusMm }, RADIUS_ERROR_MM, "replay major footprint radius"),
      minorRadius: compareIntervalValue(observer.minorRadiusMm, { min: atObserver.minorRadiusMm, max: atObserver.minorRadiusMm }, RADIUS_ERROR_MM, "replay minor footprint radius"),
    };
    const storedOptics = {
      signedCoCDiameter: compareIntervalValue(stored.signedCoCDiameterMm, qualifiedGeometryRange.signedCoCDiameterMm,
        DIAMETER_ERROR_MM + binary16UlpMm(stored.signedCoCDiameterMm), "stored signed CoC diameter"),
      majorRadius: compareIntervalValue(stored.majorRadiusMm, qualifiedGeometryRange.majorRadiusMm,
        RADIUS_ERROR_MM + binary16UlpMm(stored.majorRadiusMm), "stored major footprint radius"),
      minorRadius: compareIntervalValue(stored.minorRadiusMm, qualifiedGeometryRange.minorRadiusMm,
        RADIUS_ERROR_MM + binary16UlpMm(stored.minorRadiusMm), "stored minor footprint radius"),
    };
    const storage = {
      signedCoCDeltaMm: stored.signedCoCDiameterMm - observer.signedCoCDiameterMm,
      majorRadiusDeltaMm: stored.majorRadiusMm - observer.majorRadiusMm,
      minorRadiusDeltaMm: stored.minorRadiusMm - observer.minorRadiusMm,
      signedCoCUlpMm: binary16UlpMm(stored.signedCoCDiameterMm),
      majorRadiusUlpMm: binary16UlpMm(stored.majorRadiusMm),
      minorRadiusUlpMm: binary16UlpMm(stored.minorRadiusMm),
    };
    storage.accepted = Math.abs(storage.signedCoCDeltaMm) <= storage.signedCoCUlpMm &&
      Math.abs(storage.majorRadiusDeltaMm) <= storage.majorRadiusUlpMm && Math.abs(storage.minorRadiusDeltaMm) <= storage.minorRadiusUlpMm;

    const orientationResolutionAllowance = 2 * RADIUS_ERROR_MM + qualifiedGeometryRange.majorRadiusMm.width + qualifiedGeometryRange.minorRadiusMm.width;
    const orientationResolved = qualifiedGeometryRange.majorMinusMinorMinMm > orientationResolutionAllowance && qualifiedGeometryRange.orientation.resolved;
    const encodedAlpha = stored.encodedOrientation;
    const orientationRad = encodedAlpha * Math.PI;
    const orientationUlpRad = binary16UlpMm(encodedAlpha) * Math.PI;
    let orientation = { resolved: orientationResolved, actualRad: orientationRad, expectedRad: qualifiedGeometryRange.orientation.centerRad,
      referenceHalfWidthRad: qualifiedGeometryRange.orientation.halfWidthRad, accuracyLimitRad: null, storageUlpAllowanceRad: orientationUlpRad, accepted: null };
    if (orientationResolved) {
      const minimumMajor = qualifiedGeometryRange.majorRadiusMm.min;
      if (!(minimumMajor > 0)) fail("resolved orientation has no positive major radius lower bound");
      const endpointLimit = 2 * Math.asin(Math.min(1, RADIUS_ERROR_MM / (2 * minimumMajor)));
      const totalTolerance = qualifiedGeometryRange.orientation.halfWidthRad + endpointLimit + orientationUlpRad;
      orientation.accuracyLimitRad = endpointLimit;
      orientation.accepted = angleIntervalContains(orientationRad, qualifiedGeometryRange.orientation.centerRad, totalTolerance);
      if (!orientation.accepted) fail("stored orientation contradicts the independent anisotropic footprint orientation");
    }
    const signAmbiguous = qualifiedGeometryRange.signedCoCDiameterMm.min <= DIAMETER_ERROR_MM && qualifiedGeometryRange.signedCoCDiameterMm.max >= -DIAMETER_ERROR_MM;
    const sign = signAmbiguous ? "ambiguous-within-accuracy-band" : qualifiedGeometryRange.signedCoCDiameterMm.min > 0 ? "background-positive" : "foreground-negative";
    if (!signAmbiguous && Math.sign(stored.signedCoCDiameterMm) !== Math.sign(atObserver.signedCoCDiameterMm)) fail("stored signed CoC has the wrong foreground/background sign");
    const boundaryResidualAccepted = boundaryResidualUpperMm <= RADIUS_ERROR_MM;
    if (!boundaryResidualAccepted) fail(`aperture-boundary residual exceeds the predeclared radius error over the accepted depth/reconstruction envelope (${atHit.maximumAffineBoundaryResidualMm} mm nominal; ${boundaryResidualUpperMm} mm interval upper bound)`);
    const areaEquivalentConsistent = Math.abs(atHit.signedCoCDiameterMm - atHit.areaEquivalentDiameterMm) <= 1e-9 * Math.max(1, Math.abs(atHit.signedCoCDiameterMm));
    if (!areaEquivalentConsistent) fail("physical CoC diameter disagrees with independent aperture area projection");
    const accepted = Object.values(diagnostic).every((v) => finite(v.actual)) && storage.accepted && orientation.accepted !== false && boundaryResidualAccepted && areaEquivalentConsistent;
    return {
      accepted,
      state: frame.state.name,
      policy: frame.policy,
      witness: { row: cell.row, col: cell.col, pixelX: cell.pixelX, pixelY: cell.pixelY, name: cell.name, faceIndex: cell.faceIndex },
      cameraForwardDepthMm: geometry.hitForwardDepthMm,
      lensNormalObjectDistanceMm: atHit.objectDistanceMm,
      clipMm: { near: frame.camera.nearMm, far: frame.camera.farMm },
      depth: { bits: D24_BITS, sampledFloat32Bits: cell.sampledDepthBits, sampleDepth01: depth.depth01,
        depth01Interval: depth.depth01Range, viewDepthIntervalMm: { min: depth.depthInterval.viewDepthLowMm, max: depth.depthInterval.viewDepthHighMm },
        sampledFloat32NeighborAllowance01: depth.depthInterval.sampledFloat32NeighborAllowance01,
        depthErrorMm: viewDepthMmFromDepth01(depth.depth01, frame.camera.nearMm, frame.camera.farMm) - geometry.hitForwardDepthMm,
        constantDepthTriangleSpreadMm: geometry.triangleDepthSpreadMm,
        triangleBarycentricInterior: geometry.barycentricInterior,
        hitRayResidualMm: geometry.rayHitResidualMm, projectedHitDepth01: geometry.projectedHit.depth01 },
      reconstruction: { projectionInversePairResidual: frame.camera.pairResidual, operationModel: geometry.reconstruction.operationModel,
        observerWorldPositionM: observer.worldPositionM },
      referenceAtFirstHit: atHit,
      referenceAtObserverPosition: atObserver,
      propagatedGeometryOptics: { signedCoCDiameterMm: qualifiedGeometryRange.signedCoCDiameterMm,
        majorRadiusMm: qualifiedGeometryRange.majorRadiusMm, minorRadiusMm: qualifiedGeometryRange.minorRadiusMm,
        filmSideMm: qualifiedGeometryRange.filmSideMm, sign, orientation: qualifiedGeometryRange.orientation,
        boundaryRemainderMm: boundaryResidualUpperMm },
      replayComparison: diagnostic,
      storedComparison: storedOptics,
      targetStorage: storage,
      orientation,
      acceptance: { signedCoCDiameterErrorMm: DIAMETER_ERROR_MM, radiusErrorMm: RADIUS_ERROR_MM,
        signedCoCDiameterErrorSourcePixels: 1 / 16, radiusErrorSourcePixels: 1 / 32,
        boundaryResidualMm: atHit.maximumAffineBoundaryResidualMm, boundaryResidualEnvelopeUpperMm: boundaryResidualUpperMm, boundarySampleCount: atHit.boundarySampleCount,
        boundaryResidualAccepted, signAmbiguous, orientationResolved, storageAccepted: storage.accepted },
      failureReason: null,
    };
  } catch (error) {
    return { accepted: false, issues: [error instanceof Error ? error.message : String(error)] };
  }
};

export const evaluateTiltedReferencePair = ({ legacy, extended, role }, selection = A2_TILTED_WITNESS_SELECTION) => {
  const legacyResult = role === "recovered"
    ? (() => {
      try {
        const hidden = verifyRecoveredHiddenCell(legacy?.observation, legacy?.cell, expectedState(legacy?.observation?.tag).name, selection);
        return { accepted: hidden.accepted, hidden, issues: [] };
      } catch (error) {
        return { accepted: false, issues: [error instanceof Error ? error.message : String(error)] };
      }
    })()
    : evaluateTiltedReferenceWitness(legacy.observation, legacy.cell, selection);
  const extendedResult = evaluateTiltedReferenceWitness(extended.observation, extended.cell, selection);
  const issues = [];
  try {
    const legacyFrame = verifyFrame(legacy.observation), extendedFrame = verifyFrame(extended.observation);
    if (legacyFrame.policy !== "legacy" || extendedFrame.policy !== "extended") issues.push("pair-does-not-contain-the-required-distinct-legacy-and-extended-policies");
    if (legacyFrame.state.name !== extendedFrame.state.name) issues.push("pair-contains-different-tilted-reference-states");
  } catch (error) {
    issues.push(`pair-request-semantics-invalid:${error instanceof Error ? error.message : String(error)}`);
  }
  if (!legacyResult.accepted) issues.push(`legacy:${legacyResult.issues?.join(";") ?? "rejected"}`);
  if (!extendedResult.accepted) issues.push(`extended:${extendedResult.issues?.join(";") ?? "rejected"}`);
  if (legacyResult.accepted && extendedResult.accepted) {
    const a = legacy.cell, b = extended.cell;
    if (role !== "recovered" && (a.name !== b.name || a.faceIndex !== b.faceIndex ||
        !Array.isArray(a.hitWorldM) || a.hitWorldM.length !== 3 || !a.hitWorldM.every(finite) ||
        !Array.isArray(b.hitWorldM) || b.hitWorldM.length !== 3 || !b.hitWorldM.every(finite) ||
        vlength(vsub(arrayVec3("legacy hit", a.hitWorldM), arrayVec3("extended hit", b.hitWorldM))) > 1e-5)) {
      issues.push("common-policy-first-hit-identity-or-position-mismatch");
    }
    if (role === "recovered" && (legacy.cell.kind !== "clipped" || extended.cell.kind !== "architecture" ||
        extended.cell.name !== legacy.cell.name || extended.cell.faceIndex !== legacy.cell.faceIndex)) {
      issues.push("extended-only-recovered-surface-transition-mismatch");
    }
  }
  return { accepted: issues.length === 0 && legacyResult.accepted && extendedResult.accepted, role, issues, legacy: legacyResult, extended: extendedResult };
};
