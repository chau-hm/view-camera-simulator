import { expect, test, type Page, type TestInfo } from "@playwright/test";

type LayerSample = {
  id: "far-background" | "far-foreground" | "near-foreground" | "near-background" | "mixed-neighbor";
  captureNdc: readonly [number, number, number];
  capturePixel: { x: number; yBottom: number };
  groundGlassPixel: { x: number; yBottom: number };
  capturedRadiance: readonly [number, number, number, number];
  sceneRadiance: readonly [number, number, number, number];
  reflectedDepth01: number;
  primaryDepth01: number;
  primaryViewDepthM: number;
  apparentDepthM: number;
  reflectedDepthReconstructionErrorM: number;
  signedCocMm: number;
  farGatherRadiance: readonly [number, number, number, number];
  nearGatherRadiance: readonly [number, number, number, number];
  compositeRadiance: readonly [number, number, number, number];
  compositePixel: { x: number; yBottom: number };
};
type DirectForegroundSample = {
  mesh: string;
  worldCenterM: readonly [number, number, number];
  pixel: { x: number; yBottom: number };
  compositePixel: { x: number; yBottom: number };
  sceneRadiance: readonly [number, number, number, number];
  primaryDepth01: number;
  primaryViewDepthM: number;
  reconstructedPointErrorM: number;
  signedCocMm: number;
  farGatherRadiance: readonly [number, number, number, number];
  nearGatherRadiance: readonly [number, number, number, number];
  compositeRadiance: readonly [number, number, number, number];
};

type Proof = {
  tone: "base" | "control" | "mixed-control";
  sceneId: string;
  optics: { focalLengthMm: number; apertureFNumber: number; focusDistanceMm: number };
  projection: { width: number; height: number; reflectedWidth: number; reflectedHeight: number };
  groundGlassIlluminanceGain: number;
  pairs: { sameSignFarDepths: readonly [number, number]; sameSignNearDepths: readonly [number, number] };
  samples: readonly LayerSample[];
  directForeground: DirectForegroundSample;
  mixedBoundary: { foreground: DirectForegroundSample; neighbor: LayerSample };
};

const maxRgbDifference = (
  left: readonly [number, number, number, number],
  right: readonly [number, number, number, number],
): number => Math.max(
  Math.abs(left[0] - right[0]),
  Math.abs(left[1] - right[1]),
  Math.abs(left[2] - right[2]),
);

const readProof = async (page: Page, tone: Proof["tone"], testInfo: TestInfo): Promise<Proof> => {
  await page.goto(`/src/tests/mirror-shift-reflection/mirror-shift-ground-glass-gather-depth.html?neighborTone=${tone}`);
  const body = page.locator("body");
  await expect.poll(async () =>
    (await body.getAttribute("data-proof-ready")) === "true" ||
    (await body.getAttribute("data-proof-error")) !== null,
  { timeout: 90_000 }).toBe(true);
  expect(await body.getAttribute("data-proof-error"), `The ${tone} production GPU proof must fail closed`).toBeNull();
  const proof = await page.evaluate(() => {
    const value = (window as Window & { __mirrorShiftGroundGlassGatherDepthProof?: Proof })
      .__mirrorShiftGroundGlassGatherDepthProof;
    if (!value) throw new Error("The production GPU gather depth proof did not publish readback values");
    return value;
  });
  await testInfo.attach(`mirror-shift-ground-glass-gather-depth-${tone}.json`, {
    body: JSON.stringify(proof, null, 2),
    contentType: "application/json",
  });
  return proof;
};

test("Mirror Shift gathers use reflected window depth for independent same-sign layers", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const base = await readProof(page, "base", testInfo);
  const control = await readProof(page, "control", testInfo);
  expect(pageErrors).toEqual([]);
  expect(base.tone).toBe("base");
  expect(control.tone).toBe("control");
  for (const proof of [base, control]) {
    expect(proof.sceneId).toBe("mirror-shift");
    expect(proof.optics).toMatchObject({ focalLengthMm: 300, apertureFNumber: 1.4, focusDistanceMm: 5500 });
    expect(proof.projection.width).toBeGreaterThan(100);
    expect(proof.projection.height).toBeGreaterThan(100);
    expect(proof.projection).toMatchObject({
      reflectedWidth: proof.projection.width,
      reflectedHeight: proof.projection.height,
    });
    expect(proof.samples).toHaveLength(4);
    expect(proof.directForeground.mesh).toBe("mirror-shift-gather-reference-direct-foreground");
    expect(proof.directForeground.pixel.x).toBeGreaterThanOrEqual(0);
    expect(proof.directForeground.pixel.x).toBeLessThan(proof.projection.width);
    expect(proof.directForeground.pixel.yBottom).toBeGreaterThanOrEqual(0);
    expect(proof.directForeground.pixel.yBottom).toBeLessThan(proof.projection.height);
    expect(proof.directForeground.compositePixel).toEqual({
      x: proof.projection.width - 1 - proof.directForeground.pixel.x,
      yBottom: proof.projection.height - 1 - proof.directForeground.pixel.yBottom,
    });
    expect(proof.directForeground.sceneRadiance[3], "the direct foreground keeps its opaque primary tag")
      .toBeGreaterThan(0.5);
    expect(proof.directForeground.primaryDepth01).toBeGreaterThan(0);
    expect(proof.directForeground.primaryDepth01).toBeLessThan(1);
    expect(proof.directForeground.reconstructedPointErrorM).toBeLessThan(0.04);
    expect(proof.directForeground.signedCocMm).toBeLessThan(-0.1);
    for (const output of [
      proof.directForeground.farGatherRadiance,
      proof.directForeground.nearGatherRadiance,
      proof.directForeground.compositeRadiance,
    ]) {
      expect(output.every(Number.isFinite)).toBe(true);
    }
    expect(proof.directForeground.compositeRadiance.slice(0, 3).some((channel) => channel > 0.1)).toBe(true);
  }

  const baseSamples = base.samples;
  const controlSamples = control.samples;
  expect(control.directForeground.pixel).toEqual(base.directForeground.pixel);
  expect(control.directForeground.primaryDepth01).toBeCloseTo(base.directForeground.primaryDepth01, 6);
  expect(control.directForeground.signedCocMm).toBeCloseTo(base.directForeground.signedCocMm, 2);
  expect(maxRgbDifference(base.directForeground.sceneRadiance, control.directForeground.sceneRadiance)).toBeLessThan(0.03);
  expect(maxRgbDifference(base.directForeground.farGatherRadiance, base.directForeground.sceneRadiance),
    "the direct foreground remains sharp in the far gather")
    .toBeLessThan(0.003);

  for (const sample of baseSamples) {
    expect(sample.capturePixel.x).toBeGreaterThanOrEqual(0);
    expect(sample.capturePixel.x).toBeLessThan(base.projection.reflectedWidth);
    expect(sample.capturePixel.yBottom).toBeGreaterThanOrEqual(0);
    expect(sample.capturePixel.yBottom).toBeLessThan(base.projection.reflectedHeight);
    expect(sample.groundGlassPixel.x).toBe(base.projection.width - 1 - sample.capturePixel.x);
    expect(sample.groundGlassPixel.yBottom).toBe(sample.capturePixel.yBottom);
    expect(sample.reflectedDepth01).toBeGreaterThan(0);
    expect(sample.reflectedDepth01).toBeLessThan(1);
    expect(sample.primaryDepth01).toBeGreaterThan(0);
    expect(sample.primaryDepth01).toBeLessThan(1);
    expect(sample.reflectedDepthReconstructionErrorM).toBeLessThan(0.04);
    expect(sample.capturedRadiance.slice(0, 3).some((channel) => channel > 0.1)).toBe(true);
    expect(sample.sceneRadiance.slice(0, 3).some((channel) => channel > 0.1)).toBe(true);
    for (const output of [sample.farGatherRadiance, sample.nearGatherRadiance, sample.compositeRadiance]) {
      expect(output.every(Number.isFinite)).toBe(true);
    }
  }

  const byId = (samples: readonly LayerSample[], id: LayerSample["id"]): LayerSample => {
    const sample = samples.find((entry) => entry.id === id);
    if (!sample) throw new Error(`Missing ${id} readback`);
    return sample;
  };
  const farBackground = byId(baseSamples, "far-background");
  const farForeground = byId(baseSamples, "far-foreground");
  const nearForeground = byId(baseSamples, "near-foreground");
  const nearBackground = byId(baseSamples, "near-background");
  expect(base.directForeground.primaryDepth01).toBeLessThan(farBackground.primaryDepth01);
  expect(Math.abs(farBackground.apparentDepthM - farForeground.apparentDepthM)).toBeGreaterThan(0.2);
  expect(Math.abs(nearForeground.apparentDepthM - nearBackground.apparentDepthM)).toBeGreaterThan(0.1);
  expect(farBackground.primaryDepth01).toBeCloseTo(farForeground.primaryDepth01, 6);
  expect(nearForeground.primaryDepth01).toBeCloseTo(nearBackground.primaryDepth01, 6);
  expect(farBackground.reflectedDepth01).toBeGreaterThan(farForeground.reflectedDepth01);
  expect(nearForeground.reflectedDepth01).toBeGreaterThan(nearBackground.reflectedDepth01);
  expect(farBackground.signedCocMm).toBeGreaterThan(0);
  expect(farForeground.signedCocMm).toBeGreaterThan(0);
  expect(nearForeground.signedCocMm).toBeLessThan(0);
  expect(nearBackground.signedCocMm).toBeLessThan(0);
  expect(Math.abs(farBackground.signedCocMm)).toBeGreaterThan(0.1);
  expect(Math.abs(nearForeground.signedCocMm)).toBeGreaterThan(0.1);
  expect(farBackground.capturedRadiance[2]).toBeGreaterThan(0.9);
  expect(farForeground.capturedRadiance[0]).toBeGreaterThan(0.9);
  expect(nearForeground.capturedRadiance[0]).toBeGreaterThan(0.9);
  expect(nearBackground.capturedRadiance[2]).toBeGreaterThan(0.9);

  const pairs = [
    { centerId: "far-background" as const, neighborId: "far-foreground" as const },
    { centerId: "near-background" as const, neighborId: "near-foreground" as const },
  ];
  for (const { centerId, neighborId } of pairs) {
    const baseCenter = byId(baseSamples, centerId);
    const controlCenter = byId(controlSamples, centerId);
    const baseNeighbor = byId(baseSamples, neighborId);
    const controlNeighbor = byId(controlSamples, neighborId);

    expect(baseCenter.groundGlassPixel).toEqual(controlCenter.groundGlassPixel);
    expect(controlCenter.reflectedDepth01).toBeCloseTo(baseCenter.reflectedDepth01, 6);
    expect(controlCenter.primaryDepth01).toBeCloseTo(baseCenter.primaryDepth01, 6);
    expect(controlCenter.signedCocMm).toBeCloseTo(baseCenter.signedCocMm, 2);
    expect(maxRgbDifference(baseCenter.sceneRadiance, controlCenter.sceneRadiance)).toBeLessThan(0.03);
    expect(maxRgbDifference(baseNeighbor.capturedRadiance, controlNeighbor.capturedRadiance),
      "the neighbor-only color control must change actual reflected-source radiance")
      .toBeGreaterThan(0.35);
    expect(maxRgbDifference(baseNeighbor.sceneRadiance, controlNeighbor.sceneRadiance),
      "the color control must also be visible at the reflected mirror pixel")
      .toBeGreaterThan(0.35);

    expect(maxRgbDifference(baseCenter.farGatherRadiance, controlCenter.farGatherRadiance),
      "a same-sign reflected neighbor rejected by apparent depth must not alter far gather")
      .toBeLessThan(0.003);
    expect(maxRgbDifference(baseCenter.nearGatherRadiance, controlCenter.nearGatherRadiance),
      "a farther near-layer neighbor rejected by apparent depth must not alter near gather")
      .toBeLessThan(0.003);
    expect(maxRgbDifference(baseCenter.compositeRadiance, controlCenter.compositeRadiance) /
      Math.max(base.groundGlassIlluminanceGain, 1),
    "the Raw 180-degree composite must preserve the corrected gather output")
      .toBeLessThan(0.003);
  }
});

test("Mirror Shift rejects a reflected near tap behind a direct foreground texel", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const base = await readProof(page, "base", testInfo);
  const control = await readProof(page, "mixed-control", testInfo);
  expect(pageErrors).toEqual([]);
  expect(base.tone).toBe("base");
  expect(control.tone).toBe("mixed-control");
  expect(control.optics).toEqual(base.optics);
  expect(control.projection).toEqual(base.projection);
  for (const [index, sample] of base.samples.entries()) {
    expect(maxRgbDifference(sample.capturedRadiance, control.samples[index]!.capturedRadiance)).toBeLessThan(0.003);
  }

  const { foreground, neighbor } = base.mixedBoundary;
  const changed = control.mixedBoundary;
  expect(changed.foreground.pixel).toEqual(foreground.pixel);
  expect(changed.neighbor.groundGlassPixel).toEqual(neighbor.groundGlassPixel);
  expect(neighbor.groundGlassPixel.x - foreground.pixel.x).toBe(3);
  expect(neighbor.groundGlassPixel.yBottom - foreground.pixel.yBottom).toBe(7);
  for (const proof of [base.mixedBoundary, changed]) {
    expect(proof.foreground.sceneRadiance[3]).toBeGreaterThan(0.5);
    expect(proof.neighbor.sceneRadiance[3]).toBeLessThan(0.5);
    expect(proof.foreground.reconstructedPointErrorM).toBeLessThan(0.005);
    expect(proof.neighbor.reflectedDepthReconstructionErrorM).toBeLessThan(0.005);
    expect(proof.foreground.signedCocMm).toBeLessThan(-0.1);
    expect(proof.neighbor.signedCocMm).toBeLessThan(-0.1);
    const gapM = proof.neighbor.primaryViewDepthM - proof.foreground.primaryViewDepthM;
    expect(gapM).toBeGreaterThan(0.015);
    // The ordinary near-layer depth tolerance is 1.5% here. The mixed guard
    // must reject the reflected tap even though that tolerance admits it.
    expect(gapM).toBeLessThan(proof.foreground.primaryViewDepthM * 0.015);
    expect(maxRgbDifference(proof.neighbor.capturedRadiance, proof.neighbor.sceneRadiance))
      .toBeLessThan(0.03);
  }
  expect(changed.foreground.primaryDepth01).toBeCloseTo(foreground.primaryDepth01, 6);
  expect(changed.foreground.signedCocMm).toBeCloseTo(foreground.signedCocMm, 2);
  expect(changed.neighbor.primaryDepth01).toBeCloseTo(neighbor.primaryDepth01, 6);
  expect(changed.neighbor.reflectedDepth01).toBeCloseTo(neighbor.reflectedDepth01, 6);
  expect(changed.neighbor.signedCocMm).toBeCloseTo(neighbor.signedCocMm, 2);
  expect(maxRgbDifference(changed.neighbor.capturedRadiance, neighbor.capturedRadiance)).toBeGreaterThan(0.35);
  expect(maxRgbDifference(changed.neighbor.sceneRadiance, neighbor.sceneRadiance)).toBeGreaterThan(0.35);
  expect(maxRgbDifference(changed.foreground.sceneRadiance, foreground.sceneRadiance)).toBeLessThan(0.003);
  expect(maxRgbDifference(changed.foreground.farGatherRadiance, foreground.farGatherRadiance)).toBeLessThan(0.003);
  expect(maxRgbDifference(changed.foreground.nearGatherRadiance, foreground.nearGatherRadiance),
    "the rejected reflected neighbor must not contaminate direct foreground near gather").toBeLessThan(0.003);
  expect(maxRgbDifference(changed.foreground.compositeRadiance, foreground.compositeRadiance) /
    Math.max(base.groundGlassIlluminanceGain, 1),
  "the rejected reflected neighbor must not contaminate the direct foreground composite").toBeLessThan(0.003);
});
