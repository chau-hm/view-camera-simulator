const DEPTH_CHANNEL_MAX = 255;
const BINARY16_SUBNORMAL_ULP_MM = 2 ** -24;
const D24_MAX_CODE = 0xffffff;

const fail = (message) => {
  throw new RangeError(message);
};

const requireFinitePositive = (name, value) => {
  if (!Number.isFinite(value) || value <= 0) fail(`${name} must be finite and positive`);
};

const requireVec3 = (name, value) => {
  if (
    !value ||
    !Number.isFinite(value.x) ||
    !Number.isFinite(value.y) ||
    !Number.isFinite(value.z)
  ) {
    fail(`${name} must be a finite world-millimetre vector`);
  }
  return value;
};

const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const subtract = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const addScaled = (origin, direction, distance) => ({
  x: origin.x + direction.x * distance,
  y: origin.y + direction.y * distance,
  z: origin.z + direction.z * distance,
});

const normalize = (name, value) => {
  requireVec3(name, value);
  const length = Math.hypot(value.x, value.y, value.z);
  if (!Number.isFinite(length) || length <= Number.EPSILON) fail(`${name} must be nonzero`);
  return { x: value.x / length, y: value.y / length, z: value.z / length };
};

const validateDepthDomain = (nearMm, farMm) => {
  requireFinitePositive("nearMm", nearMm);
  requireFinitePositive("farMm", farMm);
  if (farMm <= nearMm) fail("farMm must exceed nearMm");
};

const validateDepthBits = (depthBits) => {
  if (!Number.isInteger(depthBits) || depthBits < 1 || depthBits > 24) {
    fail("depthBits must be an integer in [1, 24]");
  }
};

/** Decode the test-owned RGB24 normalized depth representation (big-endian RGB). */
export const decodeRgb24Depth = (rgb) => {
  if (!rgb || rgb.length < 3) fail("RGB24 depth requires three channel bytes");
  for (let index = 0; index < 3; index += 1) {
    if (!Number.isInteger(rgb[index]) || rgb[index] < 0 || rgb[index] > DEPTH_CHANNEL_MAX) {
      fail("RGB24 depth channels must be integer bytes");
    }
  }
  const code = rgb[0] * 65536 + rgb[1] * 256 + rgb[2];
  return { code, depthBits: 24, depth01: code / 0xffffff };
};

/** Decode a captured floatBitsToUint word; this is a sampled depth value, not a D24 code. */
export const decodeFloat32DepthBits = (bits) => {
  if (!Number.isInteger(bits) || bits < 0 || bits > 0xffffffff) fail("sampledDepthBits must be an unsigned 32-bit integer");
  const storage = new ArrayBuffer(4);
  const view = new DataView(storage);
  view.setUint32(0, bits, true);
  const depth01 = view.getFloat32(0, true);
  if (!Number.isFinite(depth01) || depth01 < 0 || depth01 > 1) fail("sampledDepthBits must encode a finite normalized depth value");
  return depth01;
};

/** Candidate D24 codes under the standard normalization mapping; conditional inference only. */
export const inferD24CodeCandidatesFromSampledFloat32 = (depth01) => {
  if (!Number.isFinite(depth01) || depth01 < 0 || depth01 > 1) fail("depth01 must be finite and in [0, 1]");
  const approximateCode = Math.round(depth01 * D24_MAX_CODE);
  const candidates = [];
  for (let code = Math.max(0, approximateCode - 3); code <= Math.min(D24_MAX_CODE, approximateCode + 3); code += 1) {
    if (Math.fround(code / D24_MAX_CODE) === depth01) candidates.push(code);
  }
  return candidates;
};

const float32Bits = (value) => {
  const storage = new ArrayBuffer(4);
  const view = new DataView(storage);
  view.setFloat32(0, value, true);
  return view.getUint32(0, true);
};
const float32FromBits = (bits) => {
  const storage = new ArrayBuffer(4);
  const view = new DataView(storage);
  view.setUint32(0, bits, true);
  return view.getFloat32(0, true);
};
const nextFloat32 = (value, direction) => {
  const rounded = Math.fround(value);
  if (!Number.isFinite(rounded)) return rounded;
  if (rounded === 0) return float32FromBits(direction > 0 ? 1 : 0x80000001);
  const bits = float32Bits(rounded);
  return float32FromBits((rounded > 0) === (direction > 0) ? bits + 1 : bits - 1);
};
const uniqueSorted = (values) => [...new Set(values.filter(Number.isFinite))].sort((a, b) => a - b);
/** Return separate-round and fused-round binary32 multiply-add results. */
export const float32MultiplyAddCandidates = (a, b, c) => {
  if (![a, b, c].every(Number.isFinite)) fail("binary32 multiply-add inputs must be finite");
  const fa = Math.fround(a);
  const fb = Math.fround(b);
  const fc = Math.fround(c);
  return {
    separate: Math.fround(Math.fround(fa * fb) + fc),
    contracted: Math.fround(fa * fb + fc),
  };
};
const f32DotCandidates = (matrix, row, vectorCandidates) => {
  const terms = [];
  for (let column = 0; column < 4; column += 1) {
    const coefficient = Math.fround(matrix[column * 4 + row]);
    if (coefficient !== 0) terms.push({ coefficient, inputs: vectorCandidates[column] });
  }
  if (terms.length > 2) fail("neutral reset shader reference requires sparse projection and camera matrices");
  if (terms.length === 0) return [0];
  if (terms.length === 1) return uniqueSorted(terms[0].inputs.map((input) => Math.fround(terms[0].coefficient * input)));
  const results = [];
  for (const first of terms[0].inputs) for (const second of terms[1].inputs) {
    const p0 = Math.fround(terms[0].coefficient * first);
    const p1 = Math.fround(terms[1].coefficient * second);
    const firstFma = float32MultiplyAddCandidates(terms[0].coefficient, first, p1);
    const secondFma = float32MultiplyAddCandidates(terms[1].coefficient, second, p0);
    results.push(Math.fround(p0 + p1)); // separate multiply then add
    results.push(firstFma.contracted); // contraction of first term
    results.push(secondFma.contracted); // contraction of second term
  }
  return uniqueSorted(results);
};

/** Sparse neutral-reset binary32 reconstruction candidates; not a CoC shader emulator. */
export const reconstructResetPositionFloat32Candidates = ({
  depth01, pixelX, pixelY, width, height, inverseProjectionMatrixElements, cameraWorldMatrixElements,
}) => {
  if (!Number.isFinite(depth01) || depth01 < 0 || depth01 > 1) fail("depth01 must be finite and in [0, 1]");
  if (![pixelX, pixelY, width, height].every(Number.isInteger) || width <= 0 || height <= 0 || pixelX < 0 || pixelY < 0 || pixelX >= width || pixelY >= height) fail("reset shader pixel coordinates and dimensions are invalid");
  for (const [name, matrix] of [["inverseProjectionMatrixElements", inverseProjectionMatrixElements], ["cameraWorldMatrixElements", cameraWorldMatrixElements]]) {
    if (!Array.isArray(matrix) || matrix.length !== 16 || !matrix.every(Number.isFinite)) fail(`${name} must contain 16 finite elements`);
  }
  const uvCandidates = (pixel, extent) => {
    const center = Math.fround((pixel + 0.5) / extent);
    return [nextFloat32(center, -1), center, nextFloat32(center, 1)];
  };
  const clipNdc = (value) => Math.fround(Math.fround(value * 2) - 1);
  const clip = [uniqueSorted(uvCandidates(pixelX, width).map(clipNdc)), uniqueSorted(uvCandidates(pixelY, height).map(clipNdc)), [clipNdc(Math.fround(depth01))], [1]];
  const viewPosition = [0, 1, 2, 3].map((row) => f32DotCandidates(inverseProjectionMatrixElements, row, clip));
  const viewDivided = [0, 1, 2, 3].map((row) => {
    const values = [];
    for (const numerator of viewPosition[row]) for (const denominator of viewPosition[3]) {
      if (denominator === 0) continue;
      const result = Math.fround(numerator / denominator);
      values.push(nextFloat32(result, -1), result, nextFloat32(result, 1));
    }
    if (!values.length) fail("projection reconstruction has a zero homogeneous divisor");
    return uniqueSorted(values);
  });
  const worldPosition = [0, 1, 2].map((row) => f32DotCandidates(cameraWorldMatrixElements, row, viewDivided));
  const intervalsMm = worldPosition.map((values) => ({ min: Math.min(...values) * 1000, max: Math.max(...values) * 1000 }));
  if (!intervalsMm.every((interval) => Number.isFinite(interval.min) && Number.isFinite(interval.max))) fail("projection reconstruction produced a non-finite interval");
  return { intervalsMm };
};

/** Conventional WebGL [0,1] perspective depth from positive forward view depth. */
export const depth01FromViewDepthMm = (viewDepthMm, nearMm, farMm) => {
  validateDepthDomain(nearMm, farMm);
  requireFinitePositive("viewDepthMm", viewDepthMm);
  if (viewDepthMm < nearMm || viewDepthMm > farMm) {
    fail("viewDepthMm must be inside the supplied clip range");
  }
  return farMm / (farMm - nearMm) - (farMm * nearMm) / ((farMm - nearMm) * viewDepthMm);
};

/** Inverse conventional WebGL [0,1] perspective depth to positive view depth. */
export const viewDepthMmFromDepth01 = (depth01, nearMm, farMm) => {
  validateDepthDomain(nearMm, farMm);
  if (!Number.isFinite(depth01) || depth01 < 0 || depth01 > 1) {
    fail("depth01 must be finite and in [0, 1]");
  }
  const denominator = farMm - depth01 * (farMm - nearMm);
  if (denominator <= 0) fail("depth01 has no finite view-depth reconstruction");
  return (farMm * nearMm) / denominator;
};

/**
 * Return a conservative fixed-point code envelope around the sampled code.
 * One full code on either side is intentional: no half-code rounding claim is
 * made by this offline reference.
 */
export const conservativeDepthCodeIntervalMm = ({
  depth01,
  nearMm,
  farMm,
  depthBits = 24,
  fullCodeAllowance = 1,
}) => {
  validateDepthDomain(nearMm, farMm);
  validateDepthBits(depthBits);
  if (!Number.isFinite(depth01) || depth01 < 0 || depth01 > 1) {
    fail("depth01 must be finite and in [0, 1]");
  }
  if (!Number.isFinite(fullCodeAllowance) || fullCodeAllowance < 1) {
    fail("fullCodeAllowance must retain at least one full code");
  }
  const maxCode = 2 ** depthBits - 1;
  const depth01Low = Math.max(0, depth01 - fullCodeAllowance / maxCode);
  const depth01High = Math.min(1, depth01 + fullCodeAllowance / maxCode);
  return {
    depth01Low,
    depth01High,
    viewDepthLowMm: viewDepthMmFromDepth01(depth01Low, nearMm, farMm),
    viewDepthHighMm: viewDepthMmFromDepth01(depth01High, nearMm, farMm),
    fullCodeAllowance,
    depthBits,
  };
};

/** One full binary16 storage ULP at an absolute signed-CoC value in millimetres. */
export const binary16UlpMm = (valueMm) => {
  if (!Number.isFinite(valueMm)) fail("valueMm must be finite");
  const magnitude = Math.abs(valueMm);
  if (magnitude < 2 ** -14) return BINARY16_SUBNORMAL_ULP_MM;
  return 2 ** (Math.floor(Math.log2(magnitude)) - 10);
};

/**
 * Independent neutral thin-lens signed diameter. Object and focus distances
 * are axial lens-normal distances in mm; far/background blur is positive and
 * near/foreground blur is negative. The film is assumed parallel and focused
 * at focusDistanceMm, so the expected film distance is v(focusDistanceMm).
 */
export const parallelThinLensSignedCoCDiameterMm = ({
  focalLengthMm,
  apertureFNumber,
  objectDistanceMm,
  focusDistanceMm,
}) => {
  requireFinitePositive("focalLengthMm", focalLengthMm);
  requireFinitePositive("apertureFNumber", apertureFNumber);
  requireFinitePositive("objectDistanceMm", objectDistanceMm);
  requireFinitePositive("focusDistanceMm", focusDistanceMm);
  if (objectDistanceMm <= focalLengthMm || focusDistanceMm <= focalLengthMm) {
    fail("parallel thin-lens reference requires object and focus beyond the focal length");
  }
  const focusedImageDistanceMm = (focalLengthMm * focusDistanceMm) /
    (focusDistanceMm - focalLengthMm);
  const objectImageDistanceMm = (focalLengthMm * objectDistanceMm) /
    (objectDistanceMm - focalLengthMm);
  return (focalLengthMm / apertureFNumber) *
    (focusedImageDistanceMm / objectImageDistanceMm - 1);
};

const cocStorageUlpMm = ({ format, valueMm, cocStorageMaxMm }) => {
  if (format === "half-float-mm") return binary16UlpMm(valueMm);
  if (format === "encoded-byte") {
    requireFinitePositive("cocStorageMaxMm", cocStorageMaxMm);
    return cocStorageMaxMm / (valueMm < 0 ? 128 : 127);
  }
  fail(`unsupported CoC storage format: ${format}`);
};

/** Predeclared, source-resolution-limited neutral parallel optical contract.
 * This assesses an actual stored target and a separate diagnostic shader draw;
 * it is neither a formal GPU arithmetic bound nor evidence of production registers.
 */
export const evaluateBoundedParallelOpticalAccuracy = ({
  expectedCocRangeMm, independentCocAtObservedPositionMm, stored, diagnostic, profile,
}) => {
  const missing = { accepted: false, diagnosticAccepted: null, storedAccepted: false, storageAccepted: null,
    reason: "required bounded optical evidence unavailable" };
  const supported = profile?.widthPx === 655 && profile?.heightPx === 524 &&
    profile?.filmWidthMm === 127 && profile?.filmHeightMm === 101.6 &&
    profile?.executionApi === "webgl2" && profile?.quality === "standard" &&
    Number.isFinite(profile?.fragmentHighPrecision) && profile.fragmentHighPrecision >= 23 &&
    profile?.storageFormat === "half-float-mm" && profile?.focalLengthMm === 150 && profile?.apertureFNumber === 11;
  if (!supported || !expectedCocRangeMm || !Number.isFinite(expectedCocRangeMm.min) ||
      !Number.isFinite(expectedCocRangeMm.max) || expectedCocRangeMm.min > expectedCocRangeMm.max ||
      !Number.isFinite(independentCocAtObservedPositionMm)) return missing;
  const pitchMm = Math.max(127 / 655, 101.6 / 524);
  const diameterToleranceMm = pitchMm / 16;
  const radiusToleranceMm = pitchMm / 32;
  const valid = (value) => value && [value.signedCoCDiameterMm, value.majorRadiusMm, value.minorRadiusMm].every(Number.isFinite) &&
    value.majorRadiusMm >= 0 && value.minorRadiusMm >= 0 && value.majorRadiusMm >= value.minorRadiusMm;
  const intervalContains = (value, low, high, margin) => value >= low - margin && value <= high + margin;
  const minRadius = expectedCocRangeMm.min <= 0 && expectedCocRangeMm.max >= 0
    ? 0 : Math.min(Math.abs(expectedCocRangeMm.min), Math.abs(expectedCocRangeMm.max)) / 2;
  const maxRadius = Math.max(Math.abs(expectedCocRangeMm.min), Math.abs(expectedCocRangeMm.max)) / 2;
  const consistentSign = (value) => expectedCocRangeMm.min > diameterToleranceMm ? value > 0 :
    expectedCocRangeMm.max < -diameterToleranceMm ? value < 0 : true;
  const check = (value, diameterLow, diameterHigh, radiusLow, radiusHigh, storage) => {
    if (!valid(value)) return false;
    const diameterUlp = storage ? binary16UlpMm(value.signedCoCDiameterMm) : 0;
    const majorUlp = storage ? binary16UlpMm(value.majorRadiusMm) : 0;
    const minorUlp = storage ? binary16UlpMm(value.minorRadiusMm) : 0;
    return consistentSign(value.signedCoCDiameterMm) &&
      intervalContains(value.signedCoCDiameterMm, diameterLow, diameterHigh, diameterToleranceMm + diameterUlp) &&
      intervalContains(value.majorRadiusMm, radiusLow, radiusHigh, radiusToleranceMm + majorUlp) &&
      intervalContains(value.minorRadiusMm, radiusLow, radiusHigh, radiusToleranceMm + minorUlp) &&
      value.majorRadiusMm - value.minorRadiusMm <= 2 * radiusToleranceMm + majorUlp + minorUlp &&
      Math.abs(2 * Math.sqrt(value.majorRadiusMm * value.minorRadiusMm) - Math.abs(value.signedCoCDiameterMm)) <=
        2 * radiusToleranceMm + diameterToleranceMm + majorUlp + minorUlp + diameterUlp;
  };
  const diagnosticAvailable = valid(diagnostic);
  const referenceRadius = Math.abs(independentCocAtObservedPositionMm) / 2;
  const diagnosticAccepted = diagnosticAvailable ? check(diagnostic, independentCocAtObservedPositionMm,
    independentCocAtObservedPositionMm, referenceRadius, referenceRadius, false) : null;
  const storedAccepted = check(stored, expectedCocRangeMm.min, expectedCocRangeMm.max, minRadius, maxRadius, true);
  const storageAccepted = diagnosticAvailable && valid(stored) ?
    ["signedCoCDiameterMm", "majorRadiusMm", "minorRadiusMm"].every((key) =>
      Math.abs(stored[key] - diagnostic[key]) <= binary16UlpMm(stored[key])) : null;
  return { accepted: diagnosticAccepted === true && storedAccepted && storageAccepted === true,
    diagnosticAccepted, storedAccepted, storageAccepted, diameterToleranceMm, radiusToleranceMm,
    diameterTolerancePx: 1 / 16, radiusTolerancePx: 1 / 32,
    signAmbiguous: expectedCocRangeMm.min <= diameterToleranceMm && expectedCocRangeMm.max >= -diameterToleranceMm,
    reason: diagnosticAccepted === null ? "missing or malformed pre-storage footprint observation" : null };
};

/**
 * Evaluate one current-frame neutral/parallel reset witness independently.
 * All world points and clip distances are millimetres, directions are unitless,
 * and depth01 must be decoded from the observed attachment readback. The
 * evaluator compares the actual sample with an independent first-hit point,
 * then carries the measured full-code depth envelope through the pixel-centre
 * ray into the thin-lens CoC interval. This function is offline evidence only.
 */
export const evaluateA2ParallelResetWitness = ({
  depth01,
  sampledDepthBits,
  depthEncoding = "rgb24-normalized",
  depthBits = 24,
  nearMm,
  farMm,
  cameraOriginWorldMm,
  cameraForwardWorldUnit,
  pixelRayDirectionWorldUnit,
  hitWorldMm,
  lensCenterWorldMm,
  lensNormalWorldUnit,
  focalLengthMm,
  apertureFNumber,
  focusDistanceMm,
  actualSignedCoCDiameterMm,
  actualMajorRadiusMm,
  actualMinorRadiusMm,
  boundedOpticalProfile,
  cocStorageFormat,
  cocStorageMaxMm,
  worldPositionUncertaintyMm = 0,
  triangleWorldMm,
  inverseProjectionMatrixElements,
  projectionMatrixElements,
  cameraWorldMatrixElements,
  pixelX,
  pixelY,
  renderWidthPx,
  renderHeightPx,
  gpuObserver,
  fullCodeAllowance = 1,
}) => {
  validateDepthDomain(nearMm, farMm);
  validateDepthBits(depthBits);
  if (depthEncoding === "float32-bits-rgba8-le") {
    if (!Number.isInteger(sampledDepthBits)) fail("float32 depth observation requires sampledDepthBits");
    if (depthBits !== 24) fail("float32 A2 observations require the witnessed D24 attachment");
    const decoded = decodeFloat32DepthBits(sampledDepthBits);
    if (depth01 !== undefined && Math.fround(depth01) !== decoded) fail("sampledDepthBits contradict the supplied normalized depth value");
    depth01 = decoded;
  } else if (depthEncoding !== "rgb24-normalized") {
    fail(`unsupported sampled depth encoding: ${depthEncoding}`);
  }
  if (!Number.isFinite(depth01) || depth01 < 0 || depth01 > 1) fail("depth01 must be finite and in [0, 1]");
  if (!Number.isFinite(fullCodeAllowance) || fullCodeAllowance < 1) fail("fullCodeAllowance must retain at least one whole D24 code");
  if (depth01 === 1) fail("clear-depth samples do not provide a surface witness");
  if (!Number.isFinite(worldPositionUncertaintyMm) || worldPositionUncertaintyMm < 0) {
    fail("worldPositionUncertaintyMm must be finite and nonnegative");
  }
  if (!Number.isFinite(actualSignedCoCDiameterMm)) {
    fail("actualSignedCoCDiameterMm must be finite");
  }
  requireFinitePositive("focalLengthMm", focalLengthMm);
  requireFinitePositive("apertureFNumber", apertureFNumber);
  requireFinitePositive("focusDistanceMm", focusDistanceMm);

  const cameraOrigin = requireVec3("cameraOriginWorldMm", cameraOriginWorldMm);
  const cameraForward = normalize("cameraForwardWorldUnit", cameraForwardWorldUnit);
  const pixelRay = normalize("pixelRayDirectionWorldUnit", pixelRayDirectionWorldUnit);
  const hit = requireVec3("hitWorldMm", hitWorldMm);
  const lensCenter = requireVec3("lensCenterWorldMm", lensCenterWorldMm);
  const lensNormal = normalize("lensNormalWorldUnit", lensNormalWorldUnit);
  const axisAlignment = dot(cameraForward, lensNormal);
  if (axisAlignment < 1 - 1e-8) {
    fail("parallel reset witness requires lens normal aligned with camera forward");
  }
  const rayForwardCosine = dot(pixelRay, cameraForward);
  if (rayForwardCosine <= 0) fail("pixel-centre ray must point along camera forward");

  const hitViewDepthMm = dot(subtract(hit, cameraOrigin), cameraForward);
  if (hitViewDepthMm < nearMm || hitViewDepthMm > farMm) {
    fail("independent hit must lie inside the supplied clip range");
  }
  const sampleViewDepthMm = viewDepthMmFromDepth01(depth01, nearMm, farMm);
  const depthInterval = conservativeDepthCodeIntervalMm({
    depth01,
    nearMm,
    farMm,
    depthBits,
    fullCodeAllowance,
  });
  const depthIntervalWithHit = {
    lowMm: Math.max(nearMm, Math.min(depthInterval.viewDepthLowMm, hitViewDepthMm) - worldPositionUncertaintyMm),
    highMm: Math.min(farMm, Math.max(depthInterval.viewDepthHighMm, hitViewDepthMm) + worldPositionUncertaintyMm),
  };
  const depthAccepted = hitViewDepthMm >= depthInterval.viewDepthLowMm - worldPositionUncertaintyMm &&
    hitViewDepthMm <= depthInterval.viewDepthHighMm + worldPositionUncertaintyMm;
  const hitProjectionDepth01 = depth01FromViewDepthMm(hitViewDepthMm, nearMm, farMm);
  const depthErrorCodeUnits = (depth01 - hitProjectionDepth01) * D24_MAX_CODE;
  const float32Spacing = depthEncoding === "float32-bits-rgba8-le"
    ? Math.max(Math.abs(nextFloat32(depth01, 1) - depth01), Math.abs(depth01 - nextFloat32(depth01, -1)))
    : 0;
  const sampledFloatRoundoffAllowanceCodes = depthEncoding === "float32-bits-rgba8-le"
    ? float32Spacing * D24_MAX_CODE * 0.5
    : 0;
  let constantDepthTriangleVerified = false;
  if (Array.isArray(triangleWorldMm) && triangleWorldMm.length === 3) {
    const triangleDepths = triangleWorldMm.map((vertex, index) =>
      dot(subtract(requireVec3(`triangleWorldMm[${index}]`, vertex), cameraOrigin), cameraForward));
    constantDepthTriangleVerified = Math.max(...triangleDepths) - Math.min(...triangleDepths) <= 1e-7;
  }
  const stage1Accepted = depthEncoding === "float32-bits-rgba8-le"
    ? constantDepthTriangleVerified && Math.abs(depthErrorCodeUnits) <= fullCodeAllowance + sampledFloatRoundoffAllowanceCodes
    : depthAccepted;

  const hitRayParameterMm = dot(subtract(hit, cameraOrigin), pixelRay);
  const closestRayPoint = addScaled(cameraOrigin, pixelRay, hitRayParameterMm);
  const rayHitResidualMm = Math.hypot(
    hit.x - closestRayPoint.x,
    hit.y - closestRayPoint.y,
    hit.z - closestRayPoint.z,
  );
  const hitObjectDistanceMm = dot(subtract(hit, lensCenter), lensNormal);

  const cocAtViewDepth = (viewDepthMm) => {
    const rayParameterMm = viewDepthMm / rayForwardCosine;
    const worldPoint = addScaled(cameraOrigin, pixelRay, rayParameterMm);
    const objectDistanceMm = dot(subtract(worldPoint, lensCenter), lensNormal);
    return parallelThinLensSignedCoCDiameterMm({
      focalLengthMm,
      apertureFNumber,
      objectDistanceMm,
      focusDistanceMm,
    });
  };

  const expectedCocAtHitMm = parallelThinLensSignedCoCDiameterMm({
    focalLengthMm,
    apertureFNumber,
    objectDistanceMm: hitObjectDistanceMm,
    focusDistanceMm,
  });
  const boundedDepthInterval = depthEncoding === "float32-bits-rgba8-le"
    ? conservativeDepthCodeIntervalMm({ depth01, nearMm, farMm, depthBits, fullCodeAllowance: fullCodeAllowance + sampledFloatRoundoffAllowanceCodes })
    : depthInterval;
  const cocEndpointValues = [
    cocAtViewDepth(Math.min(boundedDepthInterval.viewDepthLowMm, depthIntervalWithHit.lowMm)),
    expectedCocAtHitMm,
    cocAtViewDepth(Math.max(boundedDepthInterval.viewDepthHighMm, depthIntervalWithHit.highMm)),
  ];
  const cocStorageUlp = cocStorageUlpMm({
    format: cocStorageFormat,
    valueMm: actualSignedCoCDiameterMm,
    cocStorageMaxMm,
  });
  const expectedCocRangeMm = {
    min: Math.min(...cocEndpointValues),
    max: Math.max(...cocEndpointValues),
  };
  const allowedCocRangeMm = {
    min: expectedCocRangeMm.min - cocStorageUlp,
    max: expectedCocRangeMm.max + cocStorageUlp,
  };
  const cocAccepted = actualSignedCoCDiameterMm >= allowedCocRangeMm.min &&
    actualSignedCoCDiameterMm <= allowedCocRangeMm.max;

  let projectionInversePairResidual = null;
  if (projectionMatrixElements || inverseProjectionMatrixElements) {
    if (!Array.isArray(projectionMatrixElements) || projectionMatrixElements.length !== 16 ||
        !Array.isArray(inverseProjectionMatrixElements) || inverseProjectionMatrixElements.length !== 16 ||
        !projectionMatrixElements.every(Number.isFinite) || !inverseProjectionMatrixElements.every(Number.isFinite)) {
      fail("projection and inverse-projection snapshots must each contain 16 finite values");
    }
    projectionInversePairResidual = 0;
    for (let row = 0; row < 4; row += 1) for (let column = 0; column < 4; column += 1) {
      let value = 0;
      for (let index = 0; index < 4; index += 1) value += projectionMatrixElements[index * 4 + row] * inverseProjectionMatrixElements[column * 4 + index];
      projectionInversePairResidual = Math.max(projectionInversePairResidual, Math.abs(value - (row === column ? 1 : 0)));
    }
  }

  let reconstruction = null;
  let stage2CandidateCompatible = null;
  if (gpuObserver) {
    if (!gpuObserver.worldPositionM || ![gpuObserver.worldPositionM.x, gpuObserver.worldPositionM.y, gpuObserver.worldPositionM.z].every(Number.isFinite) ||
        !Number.isFinite(gpuObserver.signedCoCDiameterMm)) fail("GPU precision observer is malformed");
    if (!Number.isInteger(pixelX) || !Number.isInteger(pixelY) || !Number.isInteger(renderWidthPx) || !Number.isInteger(renderHeightPx) ||
        !Array.isArray(inverseProjectionMatrixElements) || !Array.isArray(cameraWorldMatrixElements)) fail("GPU observer requires pixel and matrix metadata");
    reconstruction = reconstructResetPositionFloat32Candidates({
      depth01, pixelX, pixelY, width: renderWidthPx, height: renderHeightPx,
      inverseProjectionMatrixElements, cameraWorldMatrixElements,
    });
    const measuredMm = [gpuObserver.worldPositionM.x, gpuObserver.worldPositionM.y, gpuObserver.worldPositionM.z].map((value) => value * 1000);
    stage2CandidateCompatible = measuredMm.every((value, index) =>
      value >= reconstruction.intervalsMm[index].min && value <= reconstruction.intervalsMm[index].max);
  }

  const observerObjectDistanceMm = gpuObserver
    ? dot(subtract({ x: gpuObserver.worldPositionM.x * 1000, y: gpuObserver.worldPositionM.y * 1000, z: gpuObserver.worldPositionM.z * 1000 }, lensCenter), lensNormal)
    : null;
  const independentCoCAtObservedPositionMm = gpuObserver ? parallelThinLensSignedCoCDiameterMm({
    focalLengthMm, apertureFNumber, objectDistanceMm: observerObjectDistanceMm, focusDistanceMm,
  }) : null;
  const stage3MeasuredResidualMm = gpuObserver
    ? gpuObserver.signedCoCDiameterMm - independentCoCAtObservedPositionMm
    : null;
  const storageDeltaMm = gpuObserver ? actualSignedCoCDiameterMm - gpuObserver.signedCoCDiameterMm : null;
  const storageUlpAllowanceMm = gpuObserver && cocStorageFormat === "half-float-mm"
    ? binary16UlpMm(actualSignedCoCDiameterMm)
    : null;
  const stage4StorageAccepted = gpuObserver
    ? storageUlpAllowanceMm !== null && Math.abs(storageDeltaMm) <= storageUlpAllowanceMm
    : null;
  // Include the independently reconstructed position in the geometry-derived
  // interval; the predeclared optical and storage allowances remain separate.
  const boundedExpectedCocRangeMm = gpuObserver ? {
    min: Math.min(expectedCocRangeMm.min, independentCoCAtObservedPositionMm),
    max: Math.max(expectedCocRangeMm.max, independentCoCAtObservedPositionMm),
  } : null;
  const boundedOptical = gpuObserver ? evaluateBoundedParallelOpticalAccuracy({
    expectedCocRangeMm: boundedExpectedCocRangeMm,
    independentCocAtObservedPositionMm: independentCoCAtObservedPositionMm,
    stored: { signedCoCDiameterMm: actualSignedCoCDiameterMm, majorRadiusMm: actualMajorRadiusMm, minorRadiusMm: actualMinorRadiusMm },
    diagnostic: gpuObserver,
    profile: boundedOpticalProfile,
  }) : null;
  const preStage3ChecksAccepted = gpuObserver
    ? stage1Accepted && rayHitResidualMm <= 1e-4 && projectionInversePairResidual !== null && projectionInversePairResidual <= 1e-8 && stage2CandidateCompatible === true
    : null;
  const completeGpuChainAccepted = gpuObserver
    ? preStage3ChecksAccepted && boundedOptical.accepted
    : null;

  return {
    accepted: gpuObserver ? completeGpuChainAccepted : depthAccepted && cocAccepted,
    qualificationBlockedStages: gpuObserver && !completeGpuChainAccepted ? [boundedOptical.reason ?? "bounded-optical-contract-or-prerequisite-failed"] : [],
    depthAccepted,
    cocAccepted,
    depthBits,
    depthEncoding,
    sampledDepthBits: sampledDepthBits ?? null,
    sampleDepth01: depth01,
    attachmentIntegerCodeDirectlyObserved: false,
    inferredD24SourceCodeCandidates: depthEncoding === "float32-bits-rgba8-le"
      ? inferD24CodeCandidatesFromSampledFloat32(depth01)
      : null,
    hitProjectionDepth01,
    depthErrorCodeUnits,
    fullCodeAllowance,
    sampledFloatRoundoffAllowanceCodes,
    constantDepthTriangleVerified,
    stage1Accepted,
    sampleDepth01: depth01,
    sampleViewDepthMm,
    hitViewDepthMm,
    depthErrorMm: sampleViewDepthMm - hitViewDepthMm,
    depthIntervalMm: {
      min: depthInterval.viewDepthLowMm,
      max: depthInterval.viewDepthHighMm,
    },
    depthCodeAllowance: fullCodeAllowance,
    projectionInversePairResidual,
    reconstruction,
    stage2CandidateCompatible,
    gpuObservedWorldPositionM: gpuObserver?.worldPositionM ?? null,
    stage3IndependentCoCAtObservedPositionMm: independentCoCAtObservedPositionMm,
    stage3GpuPreStorageCoCMm: gpuObserver?.signedCoCDiameterMm ?? null,
    stage3MeasuredResidualMm,
    stage3Accepted: boundedOptical?.diagnosticAccepted ?? null,
    boundedOptical,
    boundedExpectedCocRangeMm,
    stage4StorageDeltaMm: storageDeltaMm,
    stage4StorageUlpAllowanceMm: storageUlpAllowanceMm,
    stage4StorageAccepted,
    preStage3ChecksAccepted,
    completeGpuChainAccepted,
    rayHitResidualMm,
    hitObjectDistanceMm,
    expectedCocAtHitMm,
    expectedCocRangeMm,
    actualSignedCoCDiameterMm,
    cocStorageUlpMm: cocStorageUlp,
    allowedCocRangeMm,
  };
};
