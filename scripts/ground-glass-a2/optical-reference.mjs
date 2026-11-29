const DEPTH_CHANNEL_MAX = 255;
const BINARY16_SUBNORMAL_ULP_MM = 2 ** -24;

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
  cocStorageFormat,
  cocStorageMaxMm,
  worldPositionUncertaintyMm = 0,
}) => {
  validateDepthDomain(nearMm, farMm);
  validateDepthBits(depthBits);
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
    fullCodeAllowance: 1,
  });
  const depthIntervalWithHit = {
    lowMm: Math.max(nearMm, Math.min(depthInterval.viewDepthLowMm, hitViewDepthMm) - worldPositionUncertaintyMm),
    highMm: Math.min(farMm, Math.max(depthInterval.viewDepthHighMm, hitViewDepthMm) + worldPositionUncertaintyMm),
  };
  const depthAccepted = hitViewDepthMm >= depthInterval.viewDepthLowMm - worldPositionUncertaintyMm &&
    hitViewDepthMm <= depthInterval.viewDepthHighMm + worldPositionUncertaintyMm;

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
  const cocEndpointValues = [
    cocAtViewDepth(depthIntervalWithHit.lowMm),
    expectedCocAtHitMm,
    cocAtViewDepth(depthIntervalWithHit.highMm),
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

  return {
    accepted: depthAccepted && cocAccepted,
    depthAccepted,
    cocAccepted,
    depthBits,
    sampleDepth01: depth01,
    sampleViewDepthMm,
    hitViewDepthMm,
    depthErrorMm: sampleViewDepthMm - hitViewDepthMm,
    depthIntervalMm: {
      min: depthInterval.viewDepthLowMm,
      max: depthInterval.viewDepthHighMm,
    },
    depthCodeAllowance: 1,
    rayHitResidualMm,
    hitObjectDistanceMm,
    expectedCocAtHitMm,
    expectedCocRangeMm,
    actualSignedCoCDiameterMm,
    cocStorageUlpMm: cocStorageUlp,
    allowedCocRangeMm,
  };
};
