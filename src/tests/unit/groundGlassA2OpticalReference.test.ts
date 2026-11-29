import { describe, expect, it } from "vitest";
import {
  binary16UlpMm,
  conservativeDepthCodeIntervalMm,
  decodeRgb24Depth,
  depth01FromViewDepthMm,
  evaluateA2ParallelResetWitness,
  parallelThinLensSignedCoCDiameterMm,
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
