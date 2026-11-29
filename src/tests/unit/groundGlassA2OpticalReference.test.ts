import { describe, expect, it } from "vitest";
import {
  binary16UlpMm,
  conservativeDepthCodeIntervalMm,
  decodeFloat32DepthBits,
  decodeRgb24Depth,
  depth01FromViewDepthMm,
  evaluateA2ParallelResetWitness,
  evaluateBoundedParallelOpticalAccuracy,
  float32MultiplyAddCandidates,
  inferD24CodeCandidatesFromSampledFloat32,
  parallelThinLensSignedCoCDiameterMm,
  reconstructResetPositionFloat32Candidates,
  viewDepthMmFromDepth01,
} from "../../../scripts/ground-glass-a2/optical-reference.mjs";

const D24_MAX = 0xffffff;

const rgb24 = (code: number): [number, number, number] => [
  (code >>> 16) & 0xff,
  (code >>> 8) & 0xff,
  code & 0xff,
];

const resetWitness = (objectDistanceMm: number, focusDistanceMm = 9500) => {
  const nearMm = 10;
  const farMm = 17_400;
  const rayLength = Math.hypot(0.25, 1);
  const ray = { x: 0.25 / rayLength, y: 0, z: 1 / rayLength };
  const hitWorldMm = { x: objectDistanceMm * 0.25, y: 0, z: objectDistanceMm };
  const expectedDepth01 = depth01FromViewDepthMm(objectDistanceMm, nearMm, farMm);
  const depthCode = Math.round(expectedDepth01 * D24_MAX);
  const coc = parallelThinLensSignedCoCDiameterMm({
    focalLengthMm: 150,
    apertureFNumber: 11,
    objectDistanceMm,
    focusDistanceMm,
  });
  return {
    depth01: decodeRgb24Depth(rgb24(depthCode)).depth01,
    depthBits: 24,
    nearMm,
    farMm,
    cameraOriginWorldMm: { x: 0, y: 0, z: 0 },
    cameraForwardWorldUnit: { x: 0, y: 0, z: 1 },
    pixelRayDirectionWorldUnit: ray,
    hitWorldMm,
    lensCenterWorldMm: { x: 0, y: 0, z: 0 },
    lensNormalWorldUnit: { x: 0, y: 0, z: 1 },
    focalLengthMm: 150,
    apertureFNumber: 11,
    focusDistanceMm,
    actualSignedCoCDiameterMm: coc,
    cocStorageFormat: "half-float-mm" as const,
    worldPositionUncertaintyMm: 0,
  };
};

describe("A2 independent neutral-reset depth and CoC reference", () => {
  it("round-trips conventional perspective depth and keeps a full D24 code interval", () => {
    const nearMm = 10;
    const farMm = 17_400;
    const viewDepthMm = 13_805.386;
    const depth01 = depth01FromViewDepthMm(viewDepthMm, nearMm, farMm);

    expect(viewDepthMmFromDepth01(depth01, nearMm, farMm)).toBeCloseTo(viewDepthMm, 7);

    const interval = conservativeDepthCodeIntervalMm({
      depth01,
      nearMm,
      farMm,
      depthBits: 24,
    });
    const localCodeIntervalMm = viewDepthMm ** 2 * (farMm - nearMm) /
      (farMm * nearMm * D24_MAX);
    expect(interval.fullCodeAllowance).toBe(1);
    expect(interval.depth01High - depth01).toBeCloseTo(1 / D24_MAX, 15);
    expect(interval.viewDepthHighMm - interval.viewDepthLowMm).toBeGreaterThan(localCodeIntervalMm);
    expect(interval.viewDepthHighMm - interval.viewDepthLowMm).toBeLessThan(2.01 * localCodeIntervalMm);
    expect(localCodeIntervalMm).toBeCloseTo(1.135, 2);
  });

  it("decodes the big-endian RGB24 readback code without discarding significant bits", () => {
    const code = 0xabcdef;
    expect(decodeRgb24Depth(rgb24(code))).toEqual({
      code,
      depthBits: 24,
      depth01: code / D24_MAX,
    });
    expect(decodeRgb24Depth([255, 255, 255]).depth01).toBe(1);
  });

  it("keeps sampled float depth distinct from conditionally inferred D24 codes", () => {
    const sampledDepthBits = 0x3f7fec01;
    const depth01 = decodeFloat32DepthBits(sampledDepthBits);
    expect(depth01).toBe(0.9996948838233948);
    expect(inferD24CodeCandidatesFromSampledFloat32(depth01)).toEqual([16772096]);
    expect(() => decodeFloat32DepthBits(0x7fc00000)).toThrow(/finite normalized/);
    expect(() => decodeFloat32DepthBits(-1)).toThrow(/unsigned 32-bit/);
  });

  it("includes both separate and contracted binary32 multiply-add outcomes", () => {
    const a = 1 + 2 ** -23;
    const b = 1 - 2 ** -23;
    const candidates = float32MultiplyAddCandidates(a, b, -1);
    expect(candidates.separate).toBe(0);
    expect(candidates.contracted).toBe(-(2 ** -46));
    expect(candidates.contracted).not.toBe(candidates.separate);
    expect(() => float32MultiplyAddCandidates(1, Number.NaN, 0)).toThrow(/finite/);
  });

  it("rejects nonpositive optical distances and malformed homogeneous reconstruction", () => {
    expect(() => depth01FromViewDepthMm(10, 0, 17_400)).toThrow(/nearMm/);
    expect(() => viewDepthMmFromDepth01(0.5, 10, 0)).toThrow(/farMm/);
    expect(() => parallelThinLensSignedCoCDiameterMm({
      focalLengthMm: 150,
      apertureFNumber: 11,
      objectDistanceMm: 0,
      focusDistanceMm: 9500,
    })).toThrow(/objectDistanceMm/);
    expect(() => reconstructResetPositionFloat32Candidates({
      depth01: 0.5,
      pixelX: 0,
      pixelY: 0,
      width: 1,
      height: 1,
      inverseProjectionMatrixElements: Array(16).fill(0),
      cameraWorldMatrixElements: Array(16).fill(0),
    })).toThrow(/homogeneous divisor/);
  });

  it("reports captured float depth, separate FMA reconstruction, measured CoC residual, and storage without claiming Stage 3", () => {
    const depth01 = 0.9996948838233948;
    const projection = [
      2.40014163111838, 0, 0, 0, 0, 3.0001770388979754, 0, 0,
      0, 0, -1.0014792899408285, -1, 0, 0, -0.020014792899408284, 0,
    ];
    const inverse = [
      0.4166420793818055, 0, 0, 0, 0, 0.3333136635054443, 0, 0,
      0, 0, 0, -49.96304508499631, 0, 0, -1, 50.0369549150037,
    ];
    const cameraWorld = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1];
    const hitWorldMm = { x: -48.74266957597602, y: -54.83550327297251, z: 9578.499794006348 };
    const input = {
      depth01,
      sampledDepthBits: 0x3f7fec01,
      depthEncoding: "float32-bits-rgba8-le",
      depthBits: 24,
      nearMm: 10,
      farMm: 13_530,
      cameraOriginWorldMm: { x: 0, y: 0, z: 0 },
      cameraForwardWorldUnit: { x: 0, y: 0, z: 1 },
      pixelRayDirectionWorldUnit: { x: -0.005088608950824257, y: -0.0057246850696772355, z: 0.9999706665896748 },
      hitWorldMm,
      triangleWorldMm: [
        { x: -14.000002294778824, y: -77.00000703334808, z: hitWorldMm.z },
        { x: -231.99999332427979, y: -77.00000703334808, z: hitWorldMm.z },
        { x: -231.99999332427979, y: 345.49999237060547, z: hitWorldMm.z },
      ],
      lensCenterWorldMm: { x: 0, y: 0, z: 0 },
      lensNormalWorldUnit: { x: 0, y: 0, z: 1 },
      focalLengthMm: 150,
      apertureFNumber: 11,
      focusDistanceMm: 9490,
      actualSignedCoCDiameterMm: 0.0020160675048828125,
      cocStorageFormat: "half-float-mm",
      projectionMatrixElements: projection,
      inverseProjectionMatrixElements: inverse,
      cameraWorldMatrixElements: cameraWorld,
      pixelX: 331,
      pixelY: 257,
      renderWidthPx: 655,
      renderHeightPx: 524,
      gpuObserver: {
        worldPositionM: { x: -0.04874167963862419, y: -0.05483436957001686, z: 9.578302383422852 },
        signedCoCDiameterMm: 0.002017346443608403,
      },
    } as const;
    const result = evaluateA2ParallelResetWitness(input);
    expect(result.sampleDepth01).toBe(depth01);
    expect(result.attachmentIntegerCodeDirectlyObserved).toBe(false);
    expect(result.inferredD24SourceCodeCandidates).toEqual([16772096]);
    expect(result.stage1Accepted).toBe(true);
    expect(result.projectionInversePairResidual).toBeLessThan(1e-8);
    expect(result.stage2CandidateCompatible).toBe(true);
    expect(result.stage3MeasuredResidualMm).toBeCloseTo(-0.0000016094869, 12);
    expect(result.stage3Accepted).toBeNull();
    expect(result.stage4StorageAccepted).toBe(true);
    expect(result.preStage3ChecksAccepted).toBe(true);
    expect(result.completeGpuChainAccepted).toBe(false);
    expect(result.accepted).toBe(false);
    // Synthetic control mutations, using the same captured geometry/reconstruction
    // and the same bounded evaluator as the candidate; these are not GPU faults.
    const radius = 0.002017346443608403 / 2;
    const qualifiedInput = {
      ...input, actualSignedCoCDiameterMm: input.gpuObserver.signedCoCDiameterMm,
      actualMajorRadiusMm: radius, actualMinorRadiusMm: radius,
      gpuObserver: { ...input.gpuObserver, majorRadiusMm: radius, minorRadiusMm: radius },
      boundedOpticalProfile: { widthPx: 655, heightPx: 524, filmWidthMm: 127, filmHeightMm: 101.6,
        executionApi: "webgl2", quality: "standard", fragmentHighPrecision: 23,
        storageFormat: "half-float-mm", focalLengthMm: 150, apertureFNumber: 11 },
    };
    expect(evaluateA2ParallelResetWitness(qualifiedInput).accepted).toBe(true);
    expect(() => evaluateA2ParallelResetWitness({ ...qualifiedInput, sampledDepthBits: 0x3f7fec02 })).toThrow(/contradict/);
    const wrongBits = 0x3f7feb00;
    expect(evaluateA2ParallelResetWitness({ ...qualifiedInput, sampledDepthBits: wrongBits, depth01: decodeFloat32DepthBits(wrongBits) }).accepted).toBe(false);
    const wrongProjection = [...projection]; wrongProjection[0] *= 1.01;
    expect(evaluateA2ParallelResetWitness({ ...qualifiedInput, projectionMatrixElements: wrongProjection }).accepted).toBe(false);
    expect(evaluateA2ParallelResetWitness({ ...qualifiedInput, hitWorldMm: { ...hitWorldMm, x: hitWorldMm.x + 1 } }).accepted).toBe(false);
  });

  it("accepts an off-axis interior hit when the captured D24 code and neutral CoC agree", () => {
    const result = evaluateA2ParallelResetWitness(resetWitness(10_000));

    expect(result.accepted).toBe(true);
    expect(result.depthAccepted).toBe(true);
    expect(result.cocAccepted).toBe(true);
    expect(result.depthBits).toBe(24);
    expect(result.depthCodeAllowance).toBe(1);
    expect(result.rayHitResidualMm).toBeLessThan(1e-9);
    expect(result.hitObjectDistanceMm).toBeCloseTo(10_000, 9);
    expect(result.expectedCocAtHitMm).toBeGreaterThan(0);
    expect(result.cocStorageUlpMm).toBe(binary16UlpMm(result.actualSignedCoCDiameterMm));
  });

  it("preserves near/far CoC sign and gives zero at the focused object distance", () => {
    const near = evaluateA2ParallelResetWitness(resetWitness(9400));
    const focused = evaluateA2ParallelResetWitness(resetWitness(9500));
    const far = evaluateA2ParallelResetWitness(resetWitness(9600));

    expect(near.expectedCocAtHitMm).toBeLessThan(0);
    expect(focused.expectedCocAtHitMm).toBeCloseTo(0, 12);
    expect(far.expectedCocAtHitMm).toBeGreaterThan(0);
    expect(near.accepted && focused.accepted && far.accepted).toBe(true);
  });

  it("rejects a depth sample whose full-code interval contradicts the independent hit", () => {
    const witness = resetWitness(10_000);
    const wrongDepth = depth01FromViewDepthMm(9500, witness.nearMm, witness.farMm);
    const wrongCode = Math.round(wrongDepth * D24_MAX);
    const result = evaluateA2ParallelResetWitness({
      ...witness,
      depth01: decodeRgb24Depth(rgb24(wrongCode)).depth01,
    });

    expect(result.depthAccepted).toBe(false);
    expect(result.accepted).toBe(false);
  });

  it("rejects contradictory CoC beyond the propagated depth interval and storage ULP", () => {
    const witness = resetWitness(10_000);
    const result = evaluateA2ParallelResetWitness({
      ...witness,
      actualSignedCoCDiameterMm: witness.actualSignedCoCDiameterMm + 0.05,
    });

    expect(result.depthAccepted).toBe(true);
    expect(result.cocAccepted).toBe(false);
    expect(result.accepted).toBe(false);
  });

  it("uses one full binary16 ULP at the recorded physical CoC value", () => {
    expect(binary16UlpMm(0.0176966)).toBe(2 ** -16);
    expect(binary16UlpMm(-0.3023706)).toBe(2 ** -12);
    expect(binary16UlpMm(0)).toBe(2 ** -24);
  });

  it("fails closed for clear-depth, a tilted lens, invalid depth precision, and invalid optical distances", () => {
    expect(() => evaluateA2ParallelResetWitness({
      ...resetWitness(10_000),
      depth01: 1,
    })).toThrow(/clear-depth/);
    expect(() => evaluateA2ParallelResetWitness({
      ...resetWitness(10_000),
      lensNormalWorldUnit: { x: 0, y: Math.sin(0.1), z: Math.cos(0.1) },
    })).toThrow(/aligned/);
    expect(() => conservativeDepthCodeIntervalMm({
      depth01: 0.5,
      nearMm: 10,
      farMm: 17_400,
      depthBits: 32,
    })).toThrow(/depthBits/);
    expect(() => parallelThinLensSignedCoCDiameterMm({
      focalLengthMm: 150,
      apertureFNumber: 11,
      objectDistanceMm: 140,
      focusDistanceMm: 9500,
    })).toThrow(/beyond the focal length/);
  });
});


describe("predeclared bounded optical accuracy", () => {
  const profile = { widthPx: 655, heightPx: 524, filmWidthMm: 127, filmHeightMm: 101.6,
    executionApi: "webgl2", quality: "standard", fragmentHighPrecision: 23, storageFormat: "half-float-mm",
    focalLengthMm: 150, apertureFNumber: 11 };
  const specimen = (diameter: number) => {
    const axes = { signedCoCDiameterMm: diameter, majorRadiusMm: Math.abs(diameter)/2, minorRadiusMm: Math.abs(diameter)/2 };
    return { expectedCocRangeMm: { min: diameter, max: diameter }, independentCocAtObservedPositionMm: diameter,
      stored: { ...axes }, diagnostic: { ...axes }, profile };
  };
  it("accepts positive, negative and near-focus physical responses and reports independent pixel limits", () => {
    for (const d of [0.38747523, -0.27486511, 0.00202343]) {
      const result = evaluateBoundedParallelOpticalAccuracy(specimen(d));
      expect(result.accepted).toBe(true);
      expect(result.diameterTolerancePx).toBe(1 / 16);
      expect(result.radiusToleranceMm).toBeCloseTo(127 / 655 / 32, 14);
    }
    expect(evaluateBoundedParallelOpticalAccuracy(specimen(0.002)).signAmbiguous).toBe(true);
  });
  it("rejects sign inversion, collapsed blur, excess and contradictory radii using the same evaluator", () => {
    for (const d of [0.38747523, -0.27486511]) {
      const x = specimen(d);
      const evaluate = (stored: typeof x.stored) => evaluateBoundedParallelOpticalAccuracy({ ...x, stored, diagnostic: stored });
      expect(evaluate({ ...x.stored, signedCoCDiameterMm: -d }).accepted).toBe(false);
      expect(evaluate({ signedCoCDiameterMm: 0, majorRadiusMm: 0, minorRadiusMm: 0 }).accepted).toBe(false);
      expect(evaluate({ ...x.stored, majorRadiusMm: Math.abs(d), minorRadiusMm: Math.abs(d) }).accepted).toBe(false);
      expect(evaluate({ ...x.stored, minorRadiusMm: 0 }).accepted).toBe(false);
    }
  });
  it("fails closed for missing diagnostic axes, unsupported API, and storage mismatch", () => {
    const x = specimen(0.38747523);
    expect(evaluateBoundedParallelOpticalAccuracy({ ...x, diagnostic: { ...x.diagnostic, majorRadiusMm: NaN } }).accepted).toBe(false);
    expect(evaluateBoundedParallelOpticalAccuracy({ ...x, profile: { ...profile, executionApi: "webgpu" } }).accepted).toBe(false);
    expect(evaluateBoundedParallelOpticalAccuracy({ ...x, stored: { ...x.stored, majorRadiusMm: x.stored.majorRadiusMm + 0.001 } }).storageAccepted).toBe(false);
  });
});
