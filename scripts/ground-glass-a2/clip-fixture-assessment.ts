import {
  evaluateGroundGlassA1OpticalResponse,
  type GroundGlassA1OpticalMeasurement,
} from "../../src/tests/render-quality/groundGlassA1OpticalAcceptance.ts";
import { Buffer } from "node:buffer";
import { gunzipSync } from "node:zlib";

export const A2_GROUND_GLASS_CLIP_FIXTURE_SCHEMA = "a2-ground-glass-clip-fixture/v1" as const;

export const A2_GROUND_GLASS_CLIP_POLICIES = Object.freeze({
  legacy: Object.freeze({ id: "legacy-0.01-13.53m", nearM: 0.01, farM: 13.53 }),
  extended: Object.freeze({ id: "extended-0.01-18m", nearM: 0.01, farM: 18 }),
});

export const A2_GROUND_GLASS_A1_HISTORICAL_SOURCE_PINS = Object.freeze({
  fixtureSha256: "2982255f0110295824c6c0cf4022ce9d45ce7fbb8fb6f760b409920314493b14",
  evaluatorSha256: "aea190f37259ab1c174575034459e403b6b0e620f652a51bdc6d4875e8fb9f6f",
  shaderSourceSha256: "43d350050ca820771ae8fcdfd5d814e5dd65bc02b204b5011e82fa177a207aee",
  shaderBindingSha256: "a540af5375c259f065047aefd674efe08015f58f08e1ae29032088586b10a696",
});

export const A2_GROUND_GLASS_CLIP_FIXTURE_SOURCE_PATHS = Object.freeze({
  fixture: "src/tests/e2e/fixtures/ground-glass-dof-edge-harness.ts",
  evaluator: "src/tests/render-quality/groundGlassA1OpticalAcceptance.ts",
  shaderSource: "src/render/groundGlassDofShaderSources.ts",
  shaderBinding: "src/render/groundGlassShaderBindings.ts",
  a2Assessment: "scripts/ground-glass-a2/clip-fixture-assessment.ts",
  a2PlaywrightSpec: "src/tests/render-quality/e2e/ground-glass-a2-clip-fixture.spec.ts",
});

type VecMatrix = readonly number[];

export type A2GroundGlassClipOpticalMeasurement = GroundGlassA1OpticalMeasurement & Readonly<{
  minorRadiusMm: number;
  minorRadiusPx: number;
}>;

export type A2GroundGlassClipPolicyObservation = Readonly<{
  id: string;
  clip: Readonly<{ nearM: number; farM: number }>;
  camera: Readonly<{
    nearM: number;
    farM: number;
    projectionMatrixElements: VecMatrix;
    inverseProjectionMatrixElements: VecMatrix;
  }>;
  shaderClipUniforms: Readonly<{
    coc: Readonly<{ nearM: number; farM: number }>;
    gather: Readonly<{ nearM: number; farM: number }>;
  }>;
  depthAttachment: Readonly<{
    format: string;
    bits: number;
    witness: string;
    configuredType: string;
    objectType: string;
  }>;
  renderer: Readonly<{ backend: string; name: string }>;
  fixtureOptics: Readonly<{
    widthPx: number;
    heightPx: number;
    filmWidthMm: number;
    focalLengthMm: number;
    focusDistanceMm: number;
    fNumber: number;
    frontDistanceMm: number;
    backDistanceMm: number;
    samplePixelX: number;
    samplePixelY: number;
    backgroundPlaneWidthMm: number;
    backgroundPlaneHeightMm: number;
    openPixelX: number;
    openPixelY: number;
  }>;
  opticalSourceLuminanceRow: readonly number[];
  pixelReadbacks: Readonly<{
    encoding: "gzip-base64-rgba8";
    widthPx: number;
    heightPx: number;
    rasterOrigin: "webgl-bottom-left";
    source: string;
    finalByVariant: Readonly<Record<
      "candidate" | "wrongCoc" | "excessiveBlur" | "zeroBlur" | "legacy" | "restored",
      string
    >>;
    cocByVariant: Readonly<Record<
      "candidate" | "wrongCoc" | "excessiveBlur" | "zeroBlur" | "legacy" | "restored",
      string
    >>;
    depthSamples: Readonly<{
      open: Readonly<{ pixelX: number; pixelY: number; rgba: readonly number[] }>;
      background: Readonly<{ pixelX: number; pixelY: number; rgba: readonly number[] }>;
      foreground: Readonly<{ pixelX: number; pixelY: number; rgba: readonly number[] }>;
    }>;
    openSample: Readonly<{
      sourceRgba: readonly number[];
      candidateRgba: readonly number[];
      candidateCocRgba: readonly number[];
    }>;
  }>;
  faultSettings: Readonly<{
    wrongCoc: string;
    excessiveBlur: string;
    zeroBlur: string;
    legacyDepthTolerance: string;
  }>;
  transformedFixtureSha256: string;
}>;

export type A2GroundGlassClipFixtureObservation = Readonly<{
  schema: typeof A2_GROUND_GLASS_CLIP_FIXTURE_SCHEMA;
  producer: Readonly<{
    sourceCommit: string;
    fixturePath: string;
    transformVersion: string;
    currentSourceSha256: Readonly<{
      fixture: string;
      evaluator: string;
      shaderSource: string;
      shaderBinding: string;
      a2Assessment: string;
      a2PlaywrightSpec: string;
    }>;
    historicalA1SourcePins: typeof A2_GROUND_GLASS_A1_HISTORICAL_SOURCE_PINS;
  }>;
  scene: Readonly<{
    frontDistanceMm: number;
    backDistanceMm: number;
    edgePixelX: number;
  }>;
  policies: Readonly<{
    legacy: A2GroundGlassClipPolicyObservation;
    extended: A2GroundGlassClipPolicyObservation;
  }>;
}>;

export type A2GroundGlassClipFixtureDecision = Readonly<{
  accepted: boolean;
  issues: readonly string[];
  policyDecisions: Readonly<Record<"legacy" | "extended", Readonly<{
    accepted: boolean;
    issues: readonly string[];
    expected: Readonly<{
      signedCoCDiameterMm: number;
      radiusMm: number;
      depthCodeDistanceErrorMm: number;
      depthCodeCoCErrorMm: number;
      signedCoCToleranceMm: number;
      radiusToleranceMm: number;
      filmPixelsPerMm: number;
    }>;
    candidateDecision: ReturnType<typeof evaluateGroundGlassA1OpticalResponse>;
    faultDecisions: Readonly<Record<"wrongCoc" | "excessiveBlur" | "zeroBlur" | "legacy" | "restored",
      ReturnType<typeof evaluateGroundGlassA1OpticalResponse>>>;
  }>>>;
}>;

const isSha256 = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

const approxEqual = (actual: number, expected: number, tolerance = 1e-10): boolean =>
  Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance;

const imageDistanceMm = (focalLengthMm: number, distanceMm: number): number =>
  focalLengthMm * distanceMm / (distanceMm - focalLengthMm);

const thinLensSignedCocMm = (
  focalLengthMm: number,
  focusDistanceMm: number,
  objectDistanceMm: number,
  fNumber: number,
): number => focalLengthMm / fNumber * (
  imageDistanceMm(focalLengthMm, focusDistanceMm) /
    imageDistanceMm(focalLengthMm, objectDistanceMm) - 1
);

const depth01 = (distanceMm: number, nearMm: number, farMm: number): number =>
  farMm / (farMm - nearMm) - farMm * nearMm / ((farMm - nearMm) * distanceMm);

const distanceAtDepth01 = (depth: number, nearMm: number, farMm: number): number =>
  farMm * nearMm / (farMm - depth * (farMm - nearMm));

const depthCodeDistanceErrorMm = (
  distanceMm: number,
  nearMm: number,
  farMm: number,
  depthBits: number,
): number => {
  const depthCodes = (2 ** depthBits) - 1;
  const codeDepth = depth01(distanceMm, nearMm, farMm);
  // Use a complete D16 code on each side. This does not assume rounding-to-nearest.
  const fullCode = 1 / depthCodes;
  return Math.max(
    Math.abs(distanceAtDepth01(codeDepth - fullCode, nearMm, farMm) - distanceMm),
    Math.abs(distanceAtDepth01(codeDepth + fullCode, nearMm, farMm) - distanceMm),
  );
};

const expectedPhysicalReference = (
  policy: A2GroundGlassClipPolicyObservation,
) => {
  const optics = policy.fixtureOptics;
  const objectDistanceMm = optics.backDistanceMm;
  const { focalLengthMm, focusDistanceMm, fNumber, filmWidthMm, widthPx } = optics;
  const signedCoCDiameterMm = thinLensSignedCocMm(
    focalLengthMm,
    focusDistanceMm,
    objectDistanceMm,
    fNumber,
  );
  const focusedImageDistance = imageDistanceMm(focalLengthMm, focusDistanceMm);
  const objectImageDistance = imageDistanceMm(focalLengthMm, objectDistanceMm);
  const apertureRadiusMm = focalLengthMm / (2 * fNumber);
  const radiusMm = apertureRadiusMm * Math.abs(1 - focusedImageDistance / objectImageDistance);
  const depthErrorMm = depthCodeDistanceErrorMm(
    objectDistanceMm,
    policy.clip.nearM * 1000,
    policy.clip.farM * 1000,
    policy.depthAttachment.bits,
  );
  const referenceCoc = signedCoCDiameterMm;
  const depthCocErrorMm = Math.max(
    Math.abs(thinLensSignedCocMm(focalLengthMm, focusDistanceMm, objectDistanceMm - depthErrorMm, fNumber) - referenceCoc),
    Math.abs(thinLensSignedCocMm(focalLengthMm, focusDistanceMm, objectDistanceMm + depthErrorMm, fNumber) - referenceCoc),
  );
  const cocStorageHalfCodeMm = (referenceCoc < 0 ? 12 / 128 : 12 / 127) / 2;
  const footprintStorageHalfCodeMm = 6 / 255 / 2;
  return Object.freeze({
    signedCoCDiameterMm,
    radiusMm,
    depthCodeDistanceErrorMm: depthErrorMm,
    depthCodeCoCErrorMm: depthCocErrorMm,
    signedCoCToleranceMm: depthCocErrorMm + cocStorageHalfCodeMm,
    radiusToleranceMm: depthCocErrorMm / 2 + footprintStorageHalfCodeMm,
    filmPixelsPerMm: widthPx / filmWidthMm,
  });
};

const multiplyMatrices = (left: readonly number[], right: readonly number[]): number[] => {
  const result = Array.from({ length: 16 }, () => 0);
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      for (let index = 0; index < 4; index += 1) {
        result[column * 4 + row]! += left[index * 4 + row]! * right[column * 4 + index]!;
      }
    }
  }
  return result;
};

const addIssue = (issues: string[], reason: string): void => {
  if (!issues.includes(reason)) issues.push(reason);
};

const validateProducer = (
  observation: A2GroundGlassClipFixtureObservation,
  issues: string[],
): void => {
  const { producer } = observation;
  if (!/^[0-9a-f]{40}$/.test(producer.sourceCommit)) addIssue(issues, "invalid-source-commit");
  if (producer.fixturePath !== "src/tests/e2e/fixtures/ground-glass-dof-edge-harness.ts") {
    addIssue(issues, "unexpected-fixture-source-path");
  }
  if (producer.transformVersion !== "a2-clip-policy-transform/v2") {
    addIssue(issues, "unsupported-fixture-transform-version");
  }
  for (const [name, value] of Object.entries(producer.currentSourceSha256)) {
    if (!isSha256(value)) addIssue(issues, `invalid-current-source-hash:${name}`);
  }
  const pins = producer.historicalA1SourcePins;
  for (const [name, expected] of Object.entries(A2_GROUND_GLASS_A1_HISTORICAL_SOURCE_PINS)) {
    if (pins[name as keyof typeof pins] !== expected) {
      addIssue(issues, `historical-a1-source-pin-mismatch:${name}`);
    }
  }
  if (producer.currentSourceSha256.fixture !== pins.fixtureSha256) {
    addIssue(issues, "current-fixture-does-not-match-historical-a1-fixture-pin");
  }
  if (producer.currentSourceSha256.evaluator !== pins.evaluatorSha256) {
    addIssue(issues, "current-evaluator-does-not-match-historical-a1-evaluator-pin");
  }
  if (producer.currentSourceSha256.shaderBinding !== pins.shaderBindingSha256) {
    addIssue(issues, "current-shader-binding-does-not-match-historical-a1-pin");
  }
}

const validatePolicyRecord = (
  policy: A2GroundGlassClipPolicyObservation,
  key: "legacy" | "extended",
  scene: A2GroundGlassClipFixtureObservation["scene"],
): string[] => {
  const issues: string[] = [];
  const expectedPolicy = A2_GROUND_GLASS_CLIP_POLICIES[key];
  if (policy.id !== expectedPolicy.id) addIssue(issues, "wrong-policy-identity");
  if (!approxEqual(policy.clip.nearM, expectedPolicy.nearM)) addIssue(issues, "wrong-near-clip");
  if (!approxEqual(policy.clip.farM, expectedPolicy.farM)) addIssue(issues, "wrong-far-clip");
  if (!approxEqual(policy.camera.nearM, expectedPolicy.nearM) ||
      !approxEqual(policy.camera.farM, expectedPolicy.farM)) {
    addIssue(issues, "camera-clip-does-not-match-policy");
  }
  for (const [name, uniforms] of Object.entries(policy.shaderClipUniforms)) {
    if (!approxEqual(uniforms.nearM, expectedPolicy.nearM) ||
        !approxEqual(uniforms.farM, expectedPolicy.farM)) {
      addIssue(issues, `shader-clip-uniform-mismatch:${name}`);
    }
  }
  if (policy.renderer.backend !== "webgl2") addIssue(issues, "actual-execution-api-is-not-webgl2");
  if (policy.depthAttachment.format !== "DEPTH_COMPONENT16" ||
      policy.depthAttachment.bits !== 16 ||
      policy.depthAttachment.witness !== "FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE" ||
      policy.depthAttachment.configuredType !== "THREE.UnsignedShortType" ||
      policy.depthAttachment.objectType !== "TEXTURE") {
    addIssue(issues, "actual-depth-attachment-is-not-verified-d16");
  }
  if (!isSha256(policy.transformedFixtureSha256)) addIssue(issues, "missing-transformed-fixture-hash");
  const { projectionMatrixElements: projection, inverseProjectionMatrixElements: inverse } = policy.camera;
  if (projection.length !== 16 || inverse.length !== 16 ||
      !projection.every(Number.isFinite) || !inverse.every(Number.isFinite)) {
    addIssue(issues, "invalid-projection-matrix-pair");
  } else {
    const product = multiplyMatrices(projection, inverse);
    if (product.some((value, index) => Math.abs(value - (index % 5 === 0 ? 1 : 0)) > 2e-6)) {
      addIssue(issues, "projection-inverse-pair-is-inconsistent");
    }
    const near = expectedPolicy.nearM;
    const far = expectedPolicy.farM;
    if (!approxEqual(projection[10]!, -(far + near) / (far - near), 2e-7) ||
        !approxEqual(projection[14]!, -(2 * far * near) / (far - near), 2e-7) ||
        !approxEqual(projection[11]!, -1, 2e-7) ||
        !approxEqual(projection[15]!, 0, 2e-7)) {
      addIssue(issues, "projection-matrix-does-not-encode-policy-clip");
    }
  }
  if (!approxEqual(scene.frontDistanceMm, 400) ||
      !approxEqual(scene.backDistanceMm, 410) ||
      !approxEqual(scene.edgePixelX, 256)) {
    addIssue(issues, "fixture-scene-geometry-mismatch");
  }
  const optics = policy.fixtureOptics;
  if (optics.widthPx !== 512 || optics.heightPx !== 384 || optics.filmWidthMm !== 127 ||
      optics.focalLengthMm !== 150 || optics.focusDistanceMm !== 400 || optics.fNumber !== 2.8 ||
      optics.frontDistanceMm !== scene.frontDistanceMm || optics.backDistanceMm !== scene.backDistanceMm ||
      optics.samplePixelX !== 232 || optics.samplePixelY !== 192 ||
      optics.backgroundPlaneWidthMm !== 160 || optics.backgroundPlaneHeightMm !== 120 ||
      optics.openPixelX !== 0 || optics.openPixelY !== 0) {
    addIssue(issues, "fixture-optics-or-sample-metadata-mismatch");
  }
  const expectedFaultSettings = {
    wrongCoc: "production-CoC-signed-diameter-negated",
    excessiveBlur: "production-CoC-major-and-minor-radii-multiplied-by-3",
    zeroBlur: "production-gather-returns-sharp-source",
    legacyDepthTolerance: "max(20mm,centerDistanceMm*0.015)",
  };
  for (const [name, expected] of Object.entries(expectedFaultSettings)) {
    if (policy.faultSettings[name as keyof typeof policy.faultSettings] !== expected) {
      addIssue(issues, `unsupported-fault-configuration:${name}`);
    }
  }

  const measurementNames = ["candidate", "wrongCoc", "excessiveBlur", "zeroBlur", "legacy", "restored"] as const;
  const sourceRow = policy.opticalSourceLuminanceRow;
  if (sourceRow.length !== optics.widthPx || !sourceRow.every(Number.isFinite)) {
    addIssue(issues, "invalid-source-luminance-row");
  }
  const pixels = policy.pixelReadbacks;
  if (pixels.encoding !== "gzip-base64-rgba8" || pixels.widthPx !== 512 || pixels.heightPx !== 384 ||
      pixels.rasterOrigin !== "webgl-bottom-left") {
    addIssue(issues, "unsupported-or-missing-raw-pixel-buffer-metadata");
  }
  for (const name of measurementNames) {
    for (const group of ["finalByVariant", "cocByVariant"] as const) {
      const encoded = pixels[group]?.[name];
      if (typeof encoded !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
        addIssue(issues, `missing-raw-pixel-buffer:${group}:${name}`);
      }
    }
  }
  for (const sample of Object.values(pixels.depthSamples)) {
    if (sample.rgba.length !== 4 || !sample.rgba.every((value) => Number.isInteger(value) && value >= 0 && value <= 255)) {
      addIssue(issues, "invalid-raw-depth-probe-bytes");
    }
  }
  if (pixels.depthSamples.open.pixelX !== 0 || pixels.depthSamples.open.pixelY !== 0 ||
      pixels.depthSamples.background.pixelX !== 232 || pixels.depthSamples.background.pixelY !== 192 ||
      pixels.depthSamples.foreground.pixelX !== 288 || pixels.depthSamples.foreground.pixelY !== 192) {
    addIssue(issues, "unexpected-depth-probe-pixel-coordinates");
  }
  if (pixels.openSample.sourceRgba.length !== 4 || pixels.openSample.candidateRgba.length !== 4 ||
      pixels.openSample.candidateCocRgba.length !== 4) {
    addIssue(issues, "invalid-clear-depth-pixel-witness");
  }
  return issues;
};

type ClipFixtureVariant = "candidate" | "wrongCoc" | "excessiveBlur" | "zeroBlur" | "legacy" | "restored";

const unpackRgba = (encoded: string): Uint8Array => {
  const bytes = gunzipSync(Buffer.from(encoded, "base64"));
  if (bytes.byteLength !== 512 * 384 * 4) throw new Error("A2 raw RGBA8 readback has an unexpected length");
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
};

const pixelOffset = (x: number, y: number): number => (y * 512 + x) * 4;

const pixelLuminance = (pixels: Uint8Array, offset: number): number =>
  0.2126 * pixels[offset]! + 0.7152 * pixels[offset + 1]! + 0.0722 * pixels[offset + 2]!;

const readContrast = (
  pixels: Uint8Array,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
): number => {
  let sum = 0;
  let squaredSum = 0;
  let count = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const value = pixelLuminance(pixels, pixelOffset(x, y));
      sum += value;
      squaredSum += value * value;
      count += 1;
    }
  }
  const mean = sum / count;
  return Math.sqrt(Math.max(0, squaredSum / count - mean * mean));
};

const readEdgeRedIncrease = (source: Uint8Array, output: Uint8Array): number => {
  let sum = 0;
  let count = 0;
  for (let y = 144; y < 240; y += 1) {
    const offset = pixelOffset(255, y);
    sum += Math.max(0, output[offset]! - source[offset]!);
    count += 1;
  }
  return sum / count;
};

const decodeCoc = (pixels: Uint8Array, x: number, y: number): number => {
  const code = pixels[pixelOffset(x, y)]!;
  return code < 128 ? ((code - 128) / 128) * 12 : code > 128 ? ((code - 128) / 127) * 12 : 0;
};

const decodeRadius = (pixels: Uint8Array, channel: 1 | 2, x: number, y: number): number =>
  pixels[pixelOffset(x, y) + channel]! / 255 * 6;

const evaluatePolicy = (
  policy: A2GroundGlassClipPolicyObservation,
  key: "legacy" | "extended",
  scene: A2GroundGlassClipFixtureObservation["scene"],
): A2GroundGlassClipFixtureDecision["policyDecisions"]["legacy"] => {
  const issues = validatePolicyRecord(policy, key, scene);
  let opticalMeasurements: Record<ClipFixtureVariant, A2GroundGlassClipOpticalMeasurement>;
  let sourcePixels: Uint8Array | undefined;
  let finalPixels: Record<ClipFixtureVariant, Uint8Array> | undefined;
  let cocPixels: Record<ClipFixtureVariant, Uint8Array> | undefined;
  try {
    sourcePixels = unpackRgba(policy.pixelReadbacks.source);
    finalPixels = Object.fromEntries(
      Object.entries(policy.pixelReadbacks.finalByVariant).map(([name, bytes]) => [name, unpackRgba(bytes)]),
    ) as Record<ClipFixtureVariant, Uint8Array>;
    cocPixels = Object.fromEntries(
      Object.entries(policy.pixelReadbacks.cocByVariant).map(([name, bytes]) => [name, unpackRgba(bytes)]),
    ) as Record<ClipFixtureVariant, Uint8Array>;
    const recomputedSourceRow = Array.from({ length: 512 }, (_, x) => pixelLuminance(sourcePixels!, pixelOffset(x, 192)));
    if (recomputedSourceRow.some((value, index) =>
      Math.abs(value - policy.opticalSourceLuminanceRow[index]!) > 1e-5)) {
      addIssue(issues, "source-luminance-row-disagrees-with-raw-source-pixels");
    }
    opticalMeasurements = {} as Record<ClipFixtureVariant, A2GroundGlassClipOpticalMeasurement>;
    for (const name of ["candidate", "wrongCoc", "excessiveBlur", "zeroBlur", "legacy", "restored"] as const) {
      const cocVariant = name === "legacy" || name === "zeroBlur" ? "candidate" : name;
      const coc = cocPixels[cocVariant];
      const output = finalPixels[name];
      const channel1 = decodeRadius(coc, 1, 232, 192);
      const channel2 = decodeRadius(coc, 2, 232, 192);
      const majorRadiusMm = Math.max(channel1, channel2);
      const minorRadiusMm = Math.min(channel1, channel2);
      opticalMeasurements[name] = Object.freeze({
        signedCoCDiameterMm: decodeCoc(coc, 232, 192),
        majorRadiusMm,
        minorRadiusMm,
        majorRadiusPx: majorRadiusMm * 512 / 127,
        minorRadiusPx: minorRadiusMm * 512 / 127,
        sourceDefocusedContrast: readContrast(sourcePixels, 84, 212, 150, 234),
        processedDefocusedContrast: readContrast(output, 84, 212, 150, 234),
        sourceFocusedContrast: readContrast(sourcePixels, 300, 420, 150, 234),
        processedFocusedContrast: readContrast(output, 300, 420, 150, 234),
        edgeRedIncrease: readEdgeRedIncrease(sourcePixels, output),
      });
    }
  } catch (error) {
    addIssue(issues, `raw-gpu-pixel-recomputation-failed:${error instanceof Error ? error.message : String(error)}`);
    opticalMeasurements = {} as Record<ClipFixtureVariant, A2GroundGlassClipOpticalMeasurement>;
  }
  const candidate = opticalMeasurements.candidate;
  const expected = expectedPhysicalReference(policy);
  const candidateDecision = evaluateGroundGlassA1OpticalResponse(candidate, policy.opticalSourceLuminanceRow);
  const faultDecisions = Object.fromEntries(
    (["wrongCoc", "excessiveBlur", "zeroBlur", "legacy", "restored"] as const).map((name) => [
      name,
      evaluateGroundGlassA1OpticalResponse(opticalMeasurements[name], policy.opticalSourceLuminanceRow),
    ]),
  ) as A2GroundGlassClipFixtureDecision["policyDecisions"]["legacy"]["faultDecisions"];
  const measuredCoc = candidate.signedCoCDiameterMm;
  const measuredMajorRadius = candidate.majorRadiusMm;
  const measuredMinorRadius = candidate.minorRadiusMm;
  if (!Number.isFinite(measuredCoc) ||
      Math.abs(measuredCoc - expected.signedCoCDiameterMm) > expected.signedCoCToleranceMm) {
    addIssue(issues, "candidate-signed-coc-outside-actual-clip-d24-bound");
  }
  if (!Number.isFinite(measuredMajorRadius) ||
      Math.abs(measuredMajorRadius - expected.radiusMm) > expected.radiusToleranceMm) {
    addIssue(issues, "candidate-major-radius-outside-actual-clip-d16-bound");
  }
  if (!Number.isFinite(measuredMinorRadius) ||
      Math.abs(measuredMinorRadius - expected.radiusMm) > expected.radiusToleranceMm) {
    addIssue(issues, "candidate-minor-radius-outside-actual-clip-d16-bound");
  }
  if (Math.abs(measuredMajorRadius - measuredMinorRadius) > 6 / 255) {
    addIssue(issues, "candidate-footprint-is-not-circular-within-storage-resolution");
  }
  const projectedRadiusPx = expected.radiusMm * expected.filmPixelsPerMm;
  if (!approxEqual(candidate.majorRadiusPx, measuredMajorRadius * expected.filmPixelsPerMm, 1e-8) ||
      !approxEqual(candidate.minorRadiusPx, measuredMinorRadius * expected.filmPixelsPerMm, 1e-8) ||
      !Number.isFinite(projectedRadiusPx) || projectedRadiusPx <= 0) {
    addIssue(issues, "film-to-render-pixel-footprint-conversion-invalid");
  }
  if (!candidateDecision.accepted) addIssue(issues, "candidate-fails-shared-a1-optical-evaluator");
  if (!faultDecisions.wrongCoc.failureReasons.includes("signed-coc-mismatch")) {
    addIssue(issues, "wrong-sign-gpu-control-was-not-rejected");
  }
  if (!faultDecisions.excessiveBlur.failureReasons.includes("optical-footprint-mismatch") ||
      !faultDecisions.excessiveBlur.failureReasons.includes("excessive-blur")) {
    addIssue(issues, "excessive-footprint-gpu-control-was-not-rejected");
  }
  if (!faultDecisions.zeroBlur.failureReasons.includes("insufficient-defocus")) {
    addIssue(issues, "zero-blur-gpu-control-was-not-rejected");
  }
  if (!faultDecisions.legacy.failureReasons.includes("depth-rejection-contamination")) {
    addIssue(issues, "incorrect-depth-rejection-gpu-control-was-not-rejected");
  }
  if (!faultDecisions.restored.accepted) addIssue(issues, "restored-production-gpu-control-failed");
  if (sourcePixels && finalPixels && cocPixels) {
    const open = policy.pixelReadbacks.depthSamples.open;
    if (open.rgba[0] !== 255 || open.rgba[1] !== 0 || open.rgba[2] !== 0 || open.rgba[3] !== 255) {
      addIssue(issues, "open-pixel-depth-probe-is-not-clear-depth-one");
    }
    const openOffset = pixelOffset(open.pixelX, open.pixelY);
    const rawSourceOpen = Array.from(sourcePixels.slice(openOffset, openOffset + 4));
    const rawCandidateOpen = Array.from(finalPixels.candidate.slice(openOffset, openOffset + 4));
    const rawCandidateCocOpen = Array.from(cocPixels.candidate.slice(openOffset, openOffset + 4));
    if (rawSourceOpen.slice(0, 3).some((value, index) => value !== rawCandidateOpen[index])) {
      addIssue(issues, "clear-depth-pixel-output-does-not-preserve-source-color");
    }
    if (rawSourceOpen.some((value, index) => value !== policy.pixelReadbacks.openSample.sourceRgba[index]) ||
        rawCandidateOpen.some((value, index) => value !== policy.pixelReadbacks.openSample.candidateRgba[index]) ||
        rawCandidateCocOpen.some((value, index) => value !== policy.pixelReadbacks.openSample.candidateCocRgba[index])) {
      addIssue(issues, "reported-clear-depth-pixels-disagree-with-raw-buffer");
    }
    if (decodeCoc(cocPixels.candidate, open.pixelX, open.pixelY) !== 0 ||
        decodeRadius(cocPixels.candidate, 1, open.pixelX, open.pixelY) !== 0 ||
        decodeRadius(cocPixels.candidate, 2, open.pixelX, open.pixelY) !== 0) {
      addIssue(issues, "production-coc-does-not-neutralize-clear-depth");
    }
    const depthCodeCount = (2 ** policy.depthAttachment.bits) - 1;
    const depthPackTolerance = 1 / depthCodeCount + 1 / (2 ** 24);
    for (const sample of [
      { key: "background", distanceMm: policy.fixtureOptics.backDistanceMm },
      { key: "foreground", distanceMm: policy.fixtureOptics.frontDistanceMm },
    ] as const) {
      const measuredDepth = policy.pixelReadbacks.depthSamples[sample.key].rgba;
      const packedDepth = measuredDepth[0]! / 256 + measuredDepth[1]! / 65536 + measuredDepth[2]! / (2 ** 24);
      const expectedDepth = depth01(
        sample.distanceMm,
        policy.clip.nearM * 1000,
        policy.clip.farM * 1000,
      );
      if (Math.abs(packedDepth - expectedDepth) > depthPackTolerance) {
        addIssue(issues, `actual-${sample.key}-surface-depth-outside-d16-code-bound`);
      }
    }
  }
  const resultIssues = Object.freeze([...issues]);
  return Object.freeze({
    accepted: resultIssues.length === 0,
    issues: resultIssues,
    expected: Object.freeze({ ...expected }),
    candidateDecision,
    faultDecisions,
  });
};

/**
 * Re-evaluate captured A2 observations using actual clip/projection/depth
 * metadata and the unchanged A1 shared optical response evaluator. This
 * accepts measured observations, never caller-supplied pass flags.
 */
export const evaluateA2GroundGlassClipFixtureObservation = (
  observation: A2GroundGlassClipFixtureObservation,
): A2GroundGlassClipFixtureDecision => {
  const issues: string[] = [];
  if (!observation || observation.schema !== A2_GROUND_GLASS_CLIP_FIXTURE_SCHEMA) {
    return Object.freeze({
      accepted: false,
      issues: Object.freeze(["unsupported-observation-schema"]),
      policyDecisions: Object.freeze({
        legacy: Object.freeze({ accepted: false, issues: Object.freeze(["unsupported-observation-schema"]),
          expected: Object.freeze({ signedCoCDiameterMm: NaN, radiusMm: NaN, depthCodeDistanceErrorMm: NaN,
            depthCodeCoCErrorMm: NaN, signedCoCToleranceMm: NaN, radiusToleranceMm: NaN, filmPixelsPerMm: NaN }),
          candidateDecision: { accepted: false, failureReasons: ["signed-coc-mismatch" as const], expected: {} as never,
            observed: { localContrastRatio: NaN } }, faultDecisions: {} as never }),
        extended: Object.freeze({ accepted: false, issues: Object.freeze(["unsupported-observation-schema"]),
          expected: Object.freeze({ signedCoCDiameterMm: NaN, radiusMm: NaN, depthCodeDistanceErrorMm: NaN,
            depthCodeCoCErrorMm: NaN, signedCoCToleranceMm: NaN, radiusToleranceMm: NaN, filmPixelsPerMm: NaN }),
          candidateDecision: { accepted: false, failureReasons: ["signed-coc-mismatch" as const], expected: {} as never,
            observed: { localContrastRatio: NaN } }, faultDecisions: {} as never }),
      }),
    });
  }
  validateProducer(observation, issues);
  const legacy = evaluatePolicy(observation.policies.legacy, "legacy", observation.scene);
  const extended = evaluatePolicy(observation.policies.extended, "extended", observation.scene);
  legacy.issues.forEach((issue) => addIssue(issues, `legacy:${issue}`));
  extended.issues.forEach((issue) => addIssue(issues, `extended:${issue}`));
  if (!approxEqual(observation.policies.legacy.camera.projectionMatrixElements[0]!,
    observation.policies.extended.camera.projectionMatrixElements[0]!, 1e-10) ||
      !approxEqual(observation.policies.legacy.camera.projectionMatrixElements[5]!,
        observation.policies.extended.camera.projectionMatrixElements[5]!, 1e-10)) {
    addIssue(issues, "clip-policy-change-altered-canonical-field-of-view");
  }
  const finalIssues = Object.freeze([...issues]);
  return Object.freeze({
    accepted: finalIssues.length === 0 && legacy.accepted && extended.accepted,
    issues: finalIssues,
    policyDecisions: Object.freeze({ legacy, extended }),
  });
};
