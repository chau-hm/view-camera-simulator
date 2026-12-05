import { Buffer } from "node:buffer";
import { gunzipSync } from "node:zlib";

export const A2_GROUND_GLASS_CLEAR_EDGE_SCHEMA = "a2-ground-glass-clear-edge/v1" as const;

export const A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS = Object.freeze({
  fixtureHtml: "src/tests/e2e/fixtures/ground-glass-a2-clear-edge.html",
  fixtureHarness: "src/tests/e2e/fixtures/ground-glass-a2-clear-edge-harness.ts",
  playwrightSpec: "src/tests/render-quality/e2e/ground-glass-a2-clear-edge.spec.ts",
  assessment: "scripts/ground-glass-a2/clear-edge-assessment.ts",
  shaderSource: "src/render/groundGlassDofShaderSources.ts",
  shaderMath: "src/render/groundGlassDofShaders.ts",
  shaderBinding: "src/render/groundGlassShaderBindings.ts",
  basePlaywrightConfig: "playwright.config.ts",
  renderQualityPlaywrightConfig: "playwright.rq3a.config.ts",
  viteConfig: "vite.config.ts",
  packageManifest: "package.json",
  dependencyLock: "package-lock.json",
});

export const A2_GROUND_GLASS_CLEAR_EDGE_CONTRACT_PATH =
  "docs/architecture/environment-readiness/11-opt-in-courtyard-render-extent.md" as const;

export const A2_GROUND_GLASS_CLEAR_EDGE_POLICIES = Object.freeze({
  legacy: Object.freeze({ id: "legacy-0.01-13.53m", nearM: 0.01, farM: 13.53 }),
  extended: Object.freeze({ id: "extended-0.01-18m", nearM: 0.01, farM: 18 }),
});

export const A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES = Object.freeze({
  clearEdge: Object.freeze({ pixelX: 19, pixelY: 192 }),
  clearInterior: Object.freeze({ pixelX: 256, pixelY: 50 }),
  finiteInterior: Object.freeze({ pixelX: 256, pixelY: 192 }),
});

type MatrixElements = readonly number[];
type Rgba = readonly number[];
type Variant = "candidate" | "fault" | "restored";
type WitnessName = keyof typeof A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES;

export type A2GroundGlassClearEdgePolicyObservation = Readonly<{
  id: string;
  nearM: number;
  farM: number;
  camera: Readonly<{
    nearM: number;
    farM: number;
    fovDeg: number;
    aspect: number;
    projectionMatrixElements: MatrixElements;
    inverseProjectionMatrixElements: MatrixElements;
    worldMatrixElements: MatrixElements;
  }>;
  cocReconstructionUniforms: Readonly<{
    inverseProjectionMatrixElements: MatrixElements;
    cameraMatrixWorldElements: MatrixElements;
  }>;
  shaderClipUniforms: Readonly<{
    coc: Readonly<{ nearM: number; farM: number }>;
    gather: Readonly<Record<Variant, Readonly<{ nearM: number; farM: number }>>>;
  }>;
  depthAttachment: Readonly<{
    format: string;
    bits: number;
    witness: string;
    configuredType: string;
    objectType: string;
  }>;
  cocAttachment: Readonly<{
    format: string;
    componentType: string;
    redBits: number;
    greenBits: number;
    blueBits: number;
    alphaBits: number;
    witness: string;
    objectType: string;
  }>;
  renderer: Readonly<{
    backend: string;
    name: string;
    version: string;
    shadingLanguageVersion: string;
    browserUserAgent: string;
  }>;
  gatherUniforms: Readonly<Record<Variant, Readonly<{
    sampleCount: number;
    maximumCoCRadiusPx: number;
    cocStorageMaxMm: number;
    footprintStorageMaxMm: number;
    renderWidth: number;
    renderHeight: number;
  }>>>;
  fixture: Readonly<{
    widthPx: number;
    heightPx: number;
    filmWidthMm: number;
    filmHeightMm: number;
    focalLengthMm: number;
    focusDistanceMm: number;
    fNumber: number;
    imageDistanceMm: number;
    planeCenterXMm: number;
    planeWidthMm: number;
    planeHeightMm: number;
    planeDistanceMm: number;
    projectedEdgesPx: Readonly<{ left: number; right: number; bottom: number; top: number }>;
    cocStorageMaxMm: number;
    footprintStorageMaxMm: number;
    maximumGatherRadiusPx: number;
    sampleCount: number;
    clearValue: number;
    depthProbeEncoding: string;
    faultSetting: string;
    sourceFilter: string;
  }>;
  depthSamples: Readonly<Record<WitnessName, Readonly<{
    pixelX: number;
    pixelY: number;
    rgba: Rgba;
  }>>>;
  pixelReadbacks: Readonly<{
    encoding: "gzip-base64-rgba8";
    widthPx: number;
    heightPx: number;
    rasterOrigin: "webgl-bottom-left";
    source: string;
    coc: string;
    finalByVariant: Readonly<Record<Variant, string>>;
  }>;
}>;

export type A2GroundGlassClearEdgeObservation = Readonly<{
  schema: typeof A2_GROUND_GLASS_CLEAR_EDGE_SCHEMA;
  producer: Readonly<{
    sourceCommit: string;
    fixtureHtmlPath: string;
    fixtureHarnessPath: string;
    transformVersion: string;
    currentSourceSha256: Readonly<Record<keyof typeof A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS, string>>;
    contract: Readonly<{
      path: typeof A2_GROUND_GLASS_CLEAR_EDGE_CONTRACT_PATH;
      sourceCommit: string;
      sectionSha256: string;
    }>;
  }>;
  policies: Readonly<{
    legacy: A2GroundGlassClearEdgePolicyObservation;
    extended: A2GroundGlassClearEdgePolicyObservation;
  }>;
}>;

export type A2GroundGlassClearEdgePolicyDecision = Readonly<{
  accepted: boolean;
  issues: readonly string[];
  candidateEdgeMaxChannelDelta: number;
  faultEdgeMaxChannelDelta: number;
  restoredEdgeMaxChannelDelta: number;
  candidateRestoredBufferIdentical: boolean;
  variants: Readonly<Record<Variant, Readonly<{ accepted: boolean; issues: readonly string[] }>>>;
}>;

export type A2GroundGlassClearEdgeDecision = Readonly<{
  accepted: boolean;
  issues: readonly string[];
  policyDecisions: Readonly<Record<"legacy" | "extended", A2GroundGlassClearEdgePolicyDecision>>;
}>;

const SOURCE_SHA256 = /^[a-f0-9]{64}$/;
const GIT_SHA = /^[a-f0-9]{40}$/;
const WIDTH = 512;
const HEIGHT = 384;
const FILM_WIDTH_MM = 169.33333333333334;
const FILM_HEIGHT_MM = 127;
const FOCAL_LENGTH_MM = 150;
const FOCUS_DISTANCE_MM = 400;
const F_NUMBER = 2.8;
const IMAGE_DISTANCE_MM = 240;
const PLANE_CENTER_X_MM = 33.333;
const PLANE_WIDTH_MM = 200;
const PLANE_HEIGHT_MM = 120;
const PLANE_DISTANCE_MM = 410;
const COC_STORAGE_MAX_MM = 12;
const FOOTPRINT_STORAGE_MAX_MM = 6;
const MAXIMUM_GATHER_RADIUS_PX = 16;
const SAMPLE_COUNT = 32;
const DEPTH_BITS = 16;
const DEPTH_CODES = (2 ** DEPTH_BITS) - 1;
const MAX_RGB_EDGE_DELTA = 1;
const MIN_FAULT_RGB_EDGE_DELTA = 8;

const addIssue = (issues: string[], reason: string): void => {
  if (!issues.includes(reason)) issues.push(reason);
};

const approxEqual = (actual: number, expected: number, tolerance = 1e-8): boolean =>
  Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance;

const matrixProduct = (left: readonly number[], right: readonly number[]): number[] => {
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

const imageDistanceMm = (focalLengthMm: number, objectDistanceMm: number): number =>
  focalLengthMm * objectDistanceMm / (objectDistanceMm - focalLengthMm);

const signedCoCDiameterMm = (objectDistanceMm: number): number => {
  const focusedImageDistanceMm = imageDistanceMm(FOCAL_LENGTH_MM, FOCUS_DISTANCE_MM);
  const objectImageDistanceMm = imageDistanceMm(FOCAL_LENGTH_MM, objectDistanceMm);
  return (FOCAL_LENGTH_MM / F_NUMBER) * (focusedImageDistanceMm / objectImageDistanceMm - 1);
};

const depth01 = (distanceMm: number, nearMm: number, farMm: number): number =>
  farMm / (farMm - nearMm) - farMm * nearMm / ((farMm - nearMm) * distanceMm);

const distanceFromDepth01 = (depth: number, nearMm: number, farMm: number): number =>
  farMm * nearMm / (farMm - depth * (farMm - nearMm));

const cocAtDepth01 = (depth: number, nearMm: number, farMm: number): number => {
  const distanceMm = distanceFromDepth01(depth, nearMm, farMm);
  return signedCoCDiameterMm(distanceMm);
};

const unpackRgba = (encoded: unknown): Uint8Array => {
  if (typeof encoded !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new Error("Malformed base64 RGBA buffer");
  }
  const bytes = gunzipSync(Buffer.from(encoded, "base64"));
  if (bytes.byteLength !== WIDTH * HEIGHT * 4) throw new Error("RGBA readback has unexpected length");
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
};

const pixelOffset = (x: number, y: number): number => (y * WIDTH + x) * 4;

const rgbaAt = (pixels: Uint8Array, x: number, y: number): readonly number[] => {
  const offset = pixelOffset(x, y);
  return [pixels[offset]!, pixels[offset + 1]!, pixels[offset + 2]!, pixels[offset + 3]!];
};

const maxRgbDelta = (left: readonly number[], right: readonly number[]): number =>
  Math.max(Math.abs(left[0]! - right[0]!), Math.abs(left[1]! - right[1]!), Math.abs(left[2]! - right[2]!));

const decodeDepthProbe = (rgba: Rgba): Readonly<{ clear: boolean; depth01: number }> => {
  if (!Array.isArray(rgba) || rgba.length !== 4 ||
      !rgba.every((value) => Number.isInteger(value) && value >= 0 && value <= 255)) {
    return { clear: false, depth01: NaN };
  }
  if (rgba[0] === 255 && rgba[1] === 0 && rgba[2] === 0 && rgba[3] === 255) {
    return { clear: true, depth01: 1 };
  }
  const packed = rgba[0]! * 65536 + rgba[1]! * 256 + rgba[2]!;
  return { clear: false, depth01: packed / 16777216 };
};

const validateProducer = (observation: A2GroundGlassClearEdgeObservation, issues: string[]): void => {
  const producer = observation.producer;
  if (!GIT_SHA.test(producer.sourceCommit)) addIssue(issues, "invalid-clear-edge-source-commit");
  if (producer.fixtureHtmlPath !== A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS.fixtureHtml) {
    addIssue(issues, "unexpected-clear-edge-html-path");
  }
  if (producer.fixtureHarnessPath !== A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS.fixtureHarness) {
    addIssue(issues, "unexpected-clear-edge-harness-path");
  }
  if (producer.transformVersion !== "a2-clear-edge-policy-route/v1") {
    addIssue(issues, "unsupported-clear-edge-transform-version");
  }
  for (const [key, path] of Object.entries(A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS)) {
    if (!SOURCE_SHA256.test(producer.currentSourceSha256[key as keyof typeof A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS] ?? "")) {
      addIssue(issues, `invalid-clear-edge-source-hash:${key}`);
    }
    if (!path) addIssue(issues, `missing-clear-edge-source-path:${key}`);
  }
  if (producer.contract.path !== A2_GROUND_GLASS_CLEAR_EDGE_CONTRACT_PATH ||
      producer.contract.sourceCommit !== producer.sourceCommit ||
      !SOURCE_SHA256.test(producer.contract.sectionSha256)) {
    addIssue(issues, "invalid-predeclared-clear-edge-contract-identity");
  }
};

const validatePolicyMetadata = (
  policy: A2GroundGlassClearEdgePolicyObservation,
  key: "legacy" | "extended",
  issues: string[],
): void => {
  const expectedPolicy = A2_GROUND_GLASS_CLEAR_EDGE_POLICIES[key];
  if (policy.id !== expectedPolicy.id || !approxEqual(policy.nearM, expectedPolicy.nearM) ||
      !approxEqual(policy.farM, expectedPolicy.farM)) addIssue(issues, "clear-edge-policy-identity-mismatch");
  if (!approxEqual(policy.camera.nearM, expectedPolicy.nearM) ||
      !approxEqual(policy.camera.farM, expectedPolicy.farM)) addIssue(issues, "clear-edge-camera-clip-mismatch");
  if (!approxEqual(policy.camera.fovDeg, 2 * Math.atan(FILM_HEIGHT_MM / (2 * IMAGE_DISTANCE_MM)) * 180 / Math.PI) ||
      !approxEqual(policy.camera.aspect, WIDTH / HEIGHT)) addIssue(issues, "clear-edge-camera-geometry-mismatch");

  for (const [stage, clip] of Object.entries({
    coc: policy.shaderClipUniforms.coc,
    ...Object.fromEntries(Object.entries(policy.shaderClipUniforms.gather).map(([name, value]) => [`gather:${name}`, value])),
  })) {
    if (!approxEqual(clip.nearM, expectedPolicy.nearM) || !approxEqual(clip.farM, expectedPolicy.farM)) {
      addIssue(issues, `clear-edge-shader-clip-mismatch:${stage}`);
    }
  }

  const projection = policy.camera.projectionMatrixElements;
  const inverse = policy.camera.inverseProjectionMatrixElements;
  if (projection.length !== 16 || inverse.length !== 16 ||
      !projection.every(Number.isFinite) || !inverse.every(Number.isFinite)) {
    addIssue(issues, "clear-edge-projection-pair-malformed");
  } else {
    const product = matrixProduct(projection, inverse);
    if (product.some((value, index) => Math.abs(value - (index % 5 === 0 ? 1 : 0)) > 2e-6)) {
      addIssue(issues, "clear-edge-projection-inverse-inconsistent");
    }
    const near = expectedPolicy.nearM;
    const far = expectedPolicy.farM;
    if (!approxEqual(projection[10]!, -(far + near) / (far - near), 2e-7) ||
        !approxEqual(projection[14]!, -(2 * far * near) / (far - near), 2e-7) ||
        !approxEqual(projection[11]!, -1, 2e-7) || !approxEqual(projection[15]!, 0, 2e-7)) {
      addIssue(issues, "clear-edge-projection-does-not-encode-clip-policy");
    }
    const tangent = Math.tan(policy.camera.fovDeg * Math.PI / 360);
    if (!approxEqual(projection[0]!, 1 / (policy.camera.aspect * tangent), 2e-7) ||
        !approxEqual(projection[5]!, 1 / tangent, 2e-7)) {
      addIssue(issues, "clear-edge-projection-does-not-encode-fixed-film-geometry");
    }
  }

  if (policy.depthAttachment.format !== "DEPTH_COMPONENT16" || policy.depthAttachment.bits !== DEPTH_BITS ||
      policy.depthAttachment.witness !== "FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE" ||
      policy.depthAttachment.configuredType !== "THREE.UnsignedShortType" ||
      policy.depthAttachment.objectType !== "TEXTURE") {
    addIssue(issues, "clear-edge-depth-attachment-not-verified-d16");
  }
  if (policy.cocAttachment.format !== "RGBA8" || policy.cocAttachment.componentType !== "UNSIGNED_NORMALIZED" ||
      policy.cocAttachment.redBits !== 8 || policy.cocAttachment.greenBits !== 8 ||
      policy.cocAttachment.blueBits !== 8 || policy.cocAttachment.alphaBits !== 8 ||
      policy.cocAttachment.witness !== "FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE_AND_CHANNEL_SIZES" ||
      policy.cocAttachment.objectType !== "TEXTURE") {
    addIssue(issues, "clear-edge-coc-attachment-not-verified-rgba8");
  }
  if (policy.renderer.backend !== "webgl2") addIssue(issues, "clear-edge-actual-execution-api-not-webgl2");
  if (!policy.renderer.name || !policy.renderer.version.startsWith("WebGL 2") ||
      !policy.renderer.shadingLanguageVersion.startsWith("WebGL GLSL ES") ||
      !policy.renderer.browserUserAgent.includes("Chrome")) {
    addIssue(issues, "clear-edge-webgl2-runtime-witness-missing");
  }

  if (policy.camera.worldMatrixElements.length !== 16 ||
      !policy.camera.worldMatrixElements.every(Number.isFinite) ||
      policy.cocReconstructionUniforms.inverseProjectionMatrixElements.length !== 16 ||
      policy.cocReconstructionUniforms.cameraMatrixWorldElements.length !== 16 ||
      policy.cocReconstructionUniforms.inverseProjectionMatrixElements.some((value, index) =>
        !approxEqual(value, policy.camera.inverseProjectionMatrixElements[index]!, 1e-10)) ||
      policy.cocReconstructionUniforms.cameraMatrixWorldElements.some((value, index) =>
        !approxEqual(value, policy.camera.worldMatrixElements[index]!, 1e-10))) {
    addIssue(issues, "clear-edge-coc-reconstruction-uniforms-contradict-camera");
  }
  for (const [variant, uniforms] of Object.entries(policy.gatherUniforms)) {
    if (uniforms.sampleCount !== SAMPLE_COUNT || uniforms.maximumCoCRadiusPx !== MAXIMUM_GATHER_RADIUS_PX ||
        uniforms.cocStorageMaxMm !== COC_STORAGE_MAX_MM ||
        uniforms.footprintStorageMaxMm !== FOOTPRINT_STORAGE_MAX_MM ||
        uniforms.renderWidth !== WIDTH || uniforms.renderHeight !== HEIGHT) {
      addIssue(issues, `clear-edge-gather-uniforms-mismatch:${variant}`);
    }
  }

  const fixture = policy.fixture;
  if (fixture.widthPx !== WIDTH || fixture.heightPx !== HEIGHT || fixture.filmWidthMm !== FILM_WIDTH_MM ||
      fixture.filmHeightMm !== FILM_HEIGHT_MM || fixture.focalLengthMm !== FOCAL_LENGTH_MM ||
      fixture.focusDistanceMm !== FOCUS_DISTANCE_MM || fixture.fNumber !== F_NUMBER ||
      fixture.imageDistanceMm !== IMAGE_DISTANCE_MM || fixture.planeCenterXMm !== PLANE_CENTER_X_MM ||
      fixture.planeWidthMm !== PLANE_WIDTH_MM || fixture.planeHeightMm !== PLANE_HEIGHT_MM ||
      fixture.planeDistanceMm !== PLANE_DISTANCE_MM || fixture.cocStorageMaxMm !== COC_STORAGE_MAX_MM ||
      fixture.footprintStorageMaxMm !== FOOTPRINT_STORAGE_MAX_MM ||
      fixture.maximumGatherRadiusPx !== MAXIMUM_GATHER_RADIUS_PX || fixture.sampleCount !== SAMPLE_COUNT ||
      fixture.clearValue !== 1 || fixture.depthProbeEncoding !== "clear-red-marker;otherwise-rgb24-big-endian-floor" ||
      fixture.faultSetting !== "remove-far-sample-nearer-than-center-depth-rejection" ||
      fixture.sourceFilter !== "THREE.NearestFilter") {
    addIssue(issues, "clear-edge-fixed-fixture-metadata-mismatch");
  }
  const projected = fixture.projectedEdgesPx;
  if (!approxEqual(projected.left, 20.01, 0.2) || !approxEqual(projected.right, 373.99, 0.2) ||
      !approxEqual(projected.bottom, 85.8, 0.3) || !approxEqual(projected.top, 298.2, 0.3)) {
    addIssue(issues, "clear-edge-projected-plane-bounds-mismatch");
  }
  const edgeCenterX = A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES.clearEdge.pixelX + 0.5;
  if (!(edgeCenterX < projected.left && projected.left - edgeCenterX < MAXIMUM_GATHER_RADIUS_PX)) {
    addIssue(issues, "clear-edge-witness-not-adjacent-within-gather-cap");
  }
};

const expectedFiniteOptics = (nearM: number, farM: number) => {
  const expectedDepth = depth01(PLANE_DISTANCE_MM, nearM * 1000, farM * 1000);
  const packedDepthError = 1 / 16777216;
  const fullD16Code = 1 / DEPTH_CODES;
  const lowDepth = Math.max(0, expectedDepth - fullD16Code - packedDepthError);
  const highDepth = Math.min(1, expectedDepth + fullD16Code + packedDepthError);
  const referenceCoc = signedCoCDiameterMm(PLANE_DISTANCE_MM);
  const depthCocError = Math.max(
    Math.abs(cocAtDepth01(lowDepth, nearM * 1000, farM * 1000) - referenceCoc),
    Math.abs(cocAtDepth01(highDepth, nearM * 1000, farM * 1000) - referenceCoc),
  );
  const cocByteHalfStep = (COC_STORAGE_MAX_MM / 127) / 2;
  const footprintByteHalfStep = (FOOTPRINT_STORAGE_MAX_MM / 255) / 2;
  return {
    depth01: expectedDepth,
    depthTolerance: fullD16Code + packedDepthError,
    signedCocMm: referenceCoc,
    radiusMm: referenceCoc / 2,
    cocToleranceMm: depthCocError + cocByteHalfStep,
    radiusToleranceMm: depthCocError / 2 + footprintByteHalfStep,
  };
};

const evaluateVariant = (
  variant: Variant,
  source: Uint8Array,
  coc: Uint8Array,
  output: Uint8Array,
  depthSamples: A2GroundGlassClearEdgePolicyObservation["depthSamples"],
  nearM: number,
  farM: number,
  issues: string[],
): Readonly<{ accepted: boolean; issues: readonly string[]; edgeDelta: number }> => {
  const variantIssues: string[] = [];
  const clearNames = ["clearEdge", "clearInterior"] as const;
  for (const name of clearNames) {
    const witness = A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES[name];
    const sourcePixel = rgbaAt(source, witness.pixelX, witness.pixelY);
    const outputPixel = rgbaAt(output, witness.pixelX, witness.pixelY);
    const delta = maxRgbDelta(sourcePixel, outputPixel);
    if (delta > MAX_RGB_EDGE_DELTA) {
      addIssue(variantIssues, name === "clearEdge"
        ? `${variant}-clear-edge-contaminated`
        : `${variant}-clear-interior-contaminated`);
    }
  }
  if (variant === "candidate") variantIssues.forEach((issue) => addIssue(issues, issue));
  const edge = A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES.clearEdge;
  const edgeDelta = maxRgbDelta(
    rgbaAt(source, edge.pixelX, edge.pixelY),
    rgbaAt(output, edge.pixelX, edge.pixelY),
  );
  const edgeDepth = decodeDepthProbe(depthSamples.clearEdge.rgba);
  const interiorDepth = decodeDepthProbe(depthSamples.clearInterior.rgba);
  const finiteDepth = decodeDepthProbe(depthSamples.finiteInterior.rgba);
  const finite = A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES.finiteInterior;
  const cocPixel = rgbaAt(coc, finite.pixelX, finite.pixelY);
  const measuredCocMm = cocPixel[0]! > 128
    ? ((cocPixel[0]! - 128) / 127) * COC_STORAGE_MAX_MM
    : cocPixel[0]! < 128
      ? ((cocPixel[0]! - 128) / 128) * COC_STORAGE_MAX_MM
      : 0;
  const measuredMajorRadiusMm = Math.max(cocPixel[1]!, cocPixel[2]!) / 255 * FOOTPRINT_STORAGE_MAX_MM;
  const measuredMinorRadiusMm = Math.min(cocPixel[1]!, cocPixel[2]!) / 255 * FOOTPRINT_STORAGE_MAX_MM;
  if (!Number.isFinite(nearM) || !Number.isFinite(farM)) {
    addIssue(variantIssues, "clear-edge-clip-context-missing");
  } else {
    const expected = expectedFiniteOptics(nearM, farM);
    const expectedPlaneDepth = expected.depth01;
    if (edgeDepth.depth01 !== 1 || interiorDepth.depth01 !== 1 || edgeDepth.clear !== true || interiorDepth.clear !== true) {
      addIssue(variantIssues, "clear-witness-has-finite-depth-or-source");
    }
    if (finiteDepth.clear || !Number.isFinite(finiteDepth.depth01) ||
        Math.abs(finiteDepth.depth01 - expectedPlaneDepth) > expected.depthTolerance) {
      addIssue(variantIssues, "finite-depth-witness-outside-d16-projection-code-bound");
    }
    const clearEdgeSource = rgbaAt(source, edge.pixelX, edge.pixelY);
    const clearInteriorSource = rgbaAt(source,
      A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES.clearInterior.pixelX,
      A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES.clearInterior.pixelY);
    if (clearEdgeSource.some((value) => value !== 0) || clearInteriorSource.some((value) => value !== 0)) {
      addIssue(variantIssues, "clear-witness-has-finite-depth-or-source");
    }
    const finiteSource = rgbaAt(source, finite.pixelX, finite.pixelY);
    if (finiteSource[3]! < 250 || finiteSource[2]! < 168) {
      addIssue(variantIssues, "finite-interior-source-color-not-distinguishable");
    }

    const expectedClearCoc = signedCoCDiameterMm(farM * 1000);
    if (expectedClearCoc <= COC_STORAGE_MAX_MM || expectedClearCoc / 2 <= FOOTPRINT_STORAGE_MAX_MM) {
      addIssue(variantIssues, "clear-far-plane-reference-does-not-saturate-declared-storage");
    }
    for (const name of clearNames) {
      const witness = A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES[name];
      const clearCoc = rgbaAt(coc, witness.pixelX, witness.pixelY);
      if (clearCoc[0] !== 255 || clearCoc[1] !== 255 || clearCoc[2] !== 255) {
        addIssue(variantIssues, "clear-far-plane-coc-or-footprint-storage-mismatch");
      }
    }

    const cocDifference = Math.abs(measuredCocMm - expected.signedCocMm);
    if (cocPixel[0]! <= 128 || cocDifference > expected.cocToleranceMm) {
      addIssue(variantIssues, "finite-interior-signed-coc-outside-d16-storage-bound");
    }
    if (Math.abs(measuredMajorRadiusMm - expected.radiusMm) > expected.radiusToleranceMm ||
        Math.abs(measuredMinorRadiusMm - expected.radiusMm) > expected.radiusToleranceMm ||
        Math.abs(measuredMajorRadiusMm - measuredMinorRadiusMm) > FOOTPRINT_STORAGE_MAX_MM / 255) {
      addIssue(variantIssues, "finite-interior-footprint-outside-d16-storage-bound");
    }
  }
  return Object.freeze({ accepted: variantIssues.length === 0, issues: Object.freeze(variantIssues), edgeDelta });
};

const evaluatePolicy = (
  policy: A2GroundGlassClearEdgePolicyObservation,
  key: "legacy" | "extended",
): A2GroundGlassClearEdgePolicyDecision => {
  const issues: string[] = [];
  validatePolicyMetadata(policy, key, issues);
  const readbacks = policy.pixelReadbacks;
  if (readbacks.encoding !== "gzip-base64-rgba8" || readbacks.widthPx !== WIDTH ||
      readbacks.heightPx !== HEIGHT || readbacks.rasterOrigin !== "webgl-bottom-left") {
    addIssue(issues, "clear-edge-pixel-readback-metadata-invalid");
  }
  for (const [name, expected] of Object.entries(A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES)) {
    const sample = policy.depthSamples?.[name as WitnessName];
    if (!sample || sample.pixelX !== expected.pixelX || sample.pixelY !== expected.pixelY ||
        !Array.isArray(sample.rgba) || sample.rgba.length !== 4) {
      addIssue(issues, `clear-edge-depth-probe-invalid:${name}`);
    }
  }

  let source: Uint8Array;
  let coc: Uint8Array;
  let finalPixels: Record<Variant, Uint8Array>;
  try {
    source = unpackRgba(readbacks.source);
    coc = unpackRgba(readbacks.coc);
    finalPixels = Object.fromEntries(
      (Object.keys(readbacks.finalByVariant) as Variant[]).map((variant) => [
        variant,
        unpackRgba(readbacks.finalByVariant[variant]),
      ]),
    ) as Record<Variant, Uint8Array>;
    for (const name of ["candidate", "fault", "restored"] as const) {
      if (!finalPixels[name]) throw new Error(`Missing ${name} final buffer`);
    }
  } catch (error) {
    addIssue(issues, `clear-edge-raw-pixel-readback-failed:${error instanceof Error ? error.message : String(error)}`);
    const failedVariant = Object.freeze({ accepted: false, issues: Object.freeze(["raw-pixel-readback-failed"]) });
    return Object.freeze({
      accepted: false,
      issues: Object.freeze([...issues]),
      candidateEdgeMaxChannelDelta: NaN,
      faultEdgeMaxChannelDelta: NaN,
      restoredEdgeMaxChannelDelta: NaN,
      candidateRestoredBufferIdentical: false,
      variants: Object.freeze({ candidate: failedVariant, fault: failedVariant, restored: failedVariant }),
    });
  }

  const invalidDepthProbe = Object.freeze({ pixelX: -1, pixelY: -1, rgba: Object.freeze([]) });
  const safeDepthSamples = Object.fromEntries(
    (Object.keys(A2_GROUND_GLASS_CLEAR_EDGE_WITNESSES) as WitnessName[]).map((name) => {
      const sample = policy.depthSamples?.[name];
      return [name, sample && Array.isArray(sample.rgba) ? sample : invalidDepthProbe];
    }),
  ) as A2GroundGlassClearEdgePolicyObservation["depthSamples"];
  const variants = {
    candidate: evaluateVariant("candidate", source, coc, finalPixels.candidate, safeDepthSamples,
      policy.nearM, policy.farM, issues),
    fault: evaluateVariant("fault", source, coc, finalPixels.fault, safeDepthSamples,
      policy.nearM, policy.farM, issues),
    restored: evaluateVariant("restored", source, coc, finalPixels.restored, safeDepthSamples,
      policy.nearM, policy.farM, issues),
  };
  if (variants.candidate.accepted !== true) addIssue(issues, "clear-edge-candidate-not-qualified");
  if (variants.fault.accepted ||
      !variants.fault.issues.includes("fault-clear-edge-contaminated") ||
      variants.fault.edgeDelta < MIN_FAULT_RGB_EDGE_DELTA) {
    addIssue(issues, "clear-edge-gpu-fault-not-detected");
  }
  if (variants.restored.accepted !== true) addIssue(issues, "clear-edge-restored-candidate-not-qualified");
  const candidateRestoredBufferIdentical = Buffer.from(finalPixels.candidate).equals(Buffer.from(finalPixels.restored));
  if (!candidateRestoredBufferIdentical) addIssue(issues, "clear-edge-restored-buffer-differs-from-candidate");
  const accepted = issues.length === 0 && variants.candidate.accepted && !variants.fault.accepted &&
    variants.restored.accepted && candidateRestoredBufferIdentical;
  return Object.freeze({
    accepted,
    issues: Object.freeze([...issues]),
    candidateEdgeMaxChannelDelta: variants.candidate.edgeDelta,
    faultEdgeMaxChannelDelta: variants.fault.edgeDelta,
    restoredEdgeMaxChannelDelta: variants.restored.edgeDelta,
    candidateRestoredBufferIdentical,
    variants: Object.freeze({
      candidate: Object.freeze({ accepted: variants.candidate.accepted, issues: variants.candidate.issues }),
      fault: Object.freeze({ accepted: variants.fault.accepted, issues: variants.fault.issues }),
      restored: Object.freeze({ accepted: variants.restored.accepted, issues: variants.restored.issues }),
    }),
  });
};

/** Recompute the fixed clear-edge contract from clip metadata and actual raw GPU buffers. */
export const evaluateA2GroundGlassClearEdgeObservation = (
  observation: A2GroundGlassClearEdgeObservation,
): A2GroundGlassClearEdgeDecision => {
  if (!observation || observation.schema !== A2_GROUND_GLASS_CLEAR_EDGE_SCHEMA) {
    const rejected = Object.freeze({
      accepted: false,
      issues: Object.freeze(["unsupported-clear-edge-observation-schema"]),
      candidateEdgeMaxChannelDelta: NaN,
      faultEdgeMaxChannelDelta: NaN,
      restoredEdgeMaxChannelDelta: NaN,
      candidateRestoredBufferIdentical: false,
      variants: Object.freeze({
        candidate: Object.freeze({ accepted: false, issues: Object.freeze(["unsupported-schema"]) }),
        fault: Object.freeze({ accepted: false, issues: Object.freeze(["unsupported-schema"]) }),
        restored: Object.freeze({ accepted: false, issues: Object.freeze(["unsupported-schema"]) }),
      }),
    }) as A2GroundGlassClearEdgePolicyDecision;
    return Object.freeze({
      accepted: false,
      issues: Object.freeze(["unsupported-clear-edge-observation-schema"]),
      policyDecisions: Object.freeze({ legacy: rejected, extended: rejected }),
    });
  }
  const issues: string[] = [];
  validateProducer(observation, issues);
  const legacy = evaluatePolicy(observation.policies.legacy, "legacy");
  const extended = evaluatePolicy(observation.policies.extended, "extended");
  legacy.issues.forEach((issue) => addIssue(issues, `legacy:${issue}`));
  extended.issues.forEach((issue) => addIssue(issues, `extended:${issue}`));
  try {
    const legacySource = unpackRgba(observation.policies.legacy.pixelReadbacks.source);
    const extendedSource = unpackRgba(observation.policies.extended.pixelReadbacks.source);
    if (!Buffer.from(legacySource).equals(Buffer.from(extendedSource))) addIssue(issues, "clip-policy-source-buffers-differ");
  } catch {
    // Per-policy readback issues carry the actionable malformed-buffer result.
  }
  return Object.freeze({
    accepted: issues.length === 0 && legacy.accepted && extended.accepted,
    issues: Object.freeze([...issues]),
    policyDecisions: Object.freeze({ legacy, extended }),
  });
};
