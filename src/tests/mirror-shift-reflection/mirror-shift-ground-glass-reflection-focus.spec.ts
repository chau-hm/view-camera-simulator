import { expect, test } from "@playwright/test";

type SampleEvidence = {
  objectId: "tall-marker" | "round-stool";
  sourceMesh: string;
  capturePixel: { x: number; yBottom: number };
  groundGlassPixel: { x: number; yBottom: number };
  captureNdc: readonly [number, number, number];
  directVirtualPointNdc: readonly [number, number, number];
  physicalRayHitMm: readonly [number, number, number];
  reflectedApparentPointMm: readonly [number, number, number];
  reconstructedGpuSourcePointM: readonly [number, number, number];
  gpuSourcePointErrorM: number;
  directMirrorPointMm: readonly [number, number, number];
  reconstructedDirectPointM: readonly [number, number, number];
  directMirrorDepthErrorM: number;
  directMirrorTagAlpha: number;
  reflectedRadiance: readonly [number, number, number, number];
  groundGlassMirrorRadiance: readonly [number, number, number, number];
  radianceDifferenceMax: number;
  reflectedDepth01: number;
  gpuSignedCocMm: number;
  cpuApparentSignedCocMm: number;
  cpuMirrorSurfaceSignedCocMm: number;
  cocStorageToleranceMm: number;
};

type DirectMirrorFrameEvidence = {
  sourceMesh: string;
  pixel: { x: number; yBottom: number };
  sourceTagAlpha: number;
  sourceRadiance: readonly [number, number, number, number];
  depth01: number;
  physicalRayHitMm: readonly [number, number, number];
  reconstructedGpuPointM: readonly [number, number, number];
  gpuPointErrorM: number;
  gpuSignedCocMm: number;
  cpuDirectSignedCocMm: number;
  cocStorageToleranceMm: number;
  farGatherRadiance: readonly [number, number, number, number];
  nearGatherRadiance: readonly [number, number, number, number];
  compositePixel: { x: number; yBottom: number };
  compositeRadiance: readonly [number, number, number, number];
  apertureNeighbor: {
    pixel: { x: number; yBottom: number };
    sourceRadiance: readonly [number, number, number, number];
    primaryDepth01: number;
    primaryPointErrorM: number;
    reflectedDepth01: number;
    gpuSignedCocMm: number;
    cpuSignedCocMm: number;
  };
};

type PhysicalCameraEvidence = {
  assemblyRoot: string;
  sourceMesh: string;
  capturePixel: { x: number; yBottom: number };
  groundGlassPixel: { x: number; yBottom: number };
  physicalRayHitM: readonly [number, number, number];
  reconstructedGpuPointM: readonly [number, number, number];
  gpuPointErrorM: number;
  reflectedRadiance: readonly [number, number, number, number];
  groundGlassMirrorRadiance: readonly [number, number, number, number];
  radianceDifferenceMax: number;
  directMirrorTagAlpha: number;
};

type ClippingSentinelEvidence = {
  name: string;
  wrongSideBoundsMm: readonly [number, number];
  rayHitM: readonly [number, number, number];
  rayDistanceM: number;
  markerRayDistanceM: number;
  sentinelColor: readonly [number, number, number, number];
  clippedSourceRadiance: readonly [number, number, number, number];
  sentinelColorDifferenceMax: number;
};

test("Mirror Shift Ground Glass focuses reflected sources from their reconstructed apparent positions", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/src/tests/mirror-shift-reflection/mirror-shift-ground-glass-reflection-focus.html");
  const body = page.locator("body");
  await expect.poll(async () =>
    (await body.getAttribute("data-proof-ready")) === "true" ||
    (await body.getAttribute("data-proof-error")) !== null,
  { timeout: 90_000 }).toBe(true);
  expect(await body.getAttribute("data-proof-error"), "The production GPU focus proof must fail closed").toBeNull();

  const proof = await page.evaluate(() => {
    const value = window.__mirrorShiftGroundGlassReflectionFocusProof;
    if (!value) throw new Error("The Mirror Shift production reflection focus proof did not publish its evidence");
    return value;
  });
  await testInfo.attach("mirror-shift-ground-glass-reflection-focus-proof.json", {
    body: JSON.stringify(proof, null, 2),
    contentType: "application/json",
  });
  expect(pageErrors).toEqual([]);
  expect(proof.sceneId).toBe("mirror-shift");
  expect(proof.backend).toMatchObject({ webgl2: true, colorBufferFloat: true });
  expect(proof.projection.captureWidth).toBeGreaterThan(100);
  expect(proof.projection.captureHeight).toBeGreaterThan(100);
  expect(proof.projection).toMatchObject({
    directWidth: proof.projection.captureWidth,
    directHeight: proof.projection.captureHeight,
  });
  expect(proof.sourceDepthAndFocus).toHaveLength(2);

  const marker = proof.sourceDepthAndFocus.find((sample: SampleEvidence) => sample.objectId === "tall-marker");
  const stool = proof.sourceDepthAndFocus.find((sample: SampleEvidence) => sample.objectId === "round-stool");
  expect(marker).toBeDefined();
  expect(stool).toBeDefined();

  for (const sample of [marker!, stool!] as SampleEvidence[]) {
    expect(sample.sourceMesh).toContain(`mirror-shift-real-${sample.objectId}`);
    expect(sample.capturePixel.x).toBeGreaterThanOrEqual(0);
    expect(sample.capturePixel.x).toBeLessThan(proof.projection.captureWidth);
    expect(sample.capturePixel.yBottom).toBeGreaterThanOrEqual(0);
    expect(sample.capturePixel.yBottom).toBeLessThan(proof.projection.captureHeight);
    expect(sample.groundGlassPixel.x).toBe(proof.projection.directWidth - 1 - sample.capturePixel.x);
    expect(sample.groundGlassPixel.yBottom).toBe(sample.capturePixel.yBottom);
    expect(sample.captureNdc.every(Number.isFinite)).toBe(true);
    expect(sample.directVirtualPointNdc.every(Number.isFinite)).toBe(true);
    expect(sample.physicalRayHitMm.every(Number.isFinite)).toBe(true);
    expect(sample.reflectedApparentPointMm.every(Number.isFinite)).toBe(true);
    expect(sample.gpuSourcePointErrorM, "reflected GPU depth must reconstruct the mounted physical source surface")
      .toBeLessThan(0.01);
    expect(sample.directMirrorDepthErrorM, "direct depth must remain the visible mirror aperture surface")
      .toBeLessThan(0.01);
    expect(sample.directMirrorTagAlpha, "the sampled direct pixel must be an optically visible mirror pixel")
      .toBeLessThan(0.5);
    expect(sample.reflectedDepth01).toBeGreaterThan(0);
    expect(sample.reflectedDepth01).toBeLessThan(1);
    expect(sample.reflectedRadiance.slice(0, 3).some((channel) => channel > 0.02))
      .toBe(true);
    expect(sample.radianceDifferenceMax, "mirror radiance must correspond to the same reflected source texel")
      .toBeLessThan(0.04);
    expect(sample.gpuSignedCocMm).toBeCloseTo(
      sample.cpuApparentSignedCocMm,
      sample.cocStorageToleranceMm >= 0.01 ? 1 : 2,
    );
    expect(Math.abs(sample.gpuSignedCocMm - sample.cpuApparentSignedCocMm))
      .toBeLessThanOrEqual(Math.max(0.01, sample.cocStorageToleranceMm * 2));
    expect(Math.abs(sample.gpuSignedCocMm - sample.cpuMirrorSurfaceSignedCocMm),
      "negative control: using direct mirror-surface depth must disagree with actual GPU reflected focus")
      .toBeGreaterThan(Math.max(0.02, sample.cocStorageToleranceMm * 4));
  }

  const directMirrorFrame = proof.directMirrorFrame as DirectMirrorFrameEvidence;
  expect(directMirrorFrame.sourceMesh).toBe("mirror-shift-mirror-frame-top");
  expect(directMirrorFrame.pixel.x).toBeGreaterThanOrEqual(0);
  expect(directMirrorFrame.pixel.x).toBeLessThan(proof.projection.directWidth);
  expect(directMirrorFrame.pixel.yBottom).toBeGreaterThanOrEqual(0);
  expect(directMirrorFrame.pixel.yBottom).toBeLessThan(proof.projection.directHeight);
  expect(directMirrorFrame.sourceTagAlpha, "opaque mirror-frame radiance must retain the direct surface tag")
    .toBeGreaterThan(0.5);
  expect(directMirrorFrame.sourceRadiance.slice(0, 3).some((channel) => channel > 0.02)).toBe(true);
  expect(directMirrorFrame.depth01).toBeGreaterThan(0);
  expect(directMirrorFrame.depth01).toBeLessThan(1);
  expect(directMirrorFrame.physicalRayHitMm.every(Number.isFinite)).toBe(true);
  expect(directMirrorFrame.gpuPointErrorM, "opaque direct depth must reconstruct to the physical frame surface")
    .toBeLessThan(0.01);
  expect(Math.abs(directMirrorFrame.gpuSignedCocMm - directMirrorFrame.cpuDirectSignedCocMm))
    .toBeLessThanOrEqual(Math.max(0.01, directMirrorFrame.cocStorageToleranceMm * 2));
  const adjacentAperture = directMirrorFrame.apertureNeighbor;
  expect(adjacentAperture.pixel.x).toBe(directMirrorFrame.pixel.x);
  expect(Math.abs(adjacentAperture.pixel.yBottom - directMirrorFrame.pixel.yBottom)).toBe(1);
  expect(adjacentAperture.sourceRadiance[3], "adjacent aperture radiance is in the reflected domain").toBeLessThan(0.5);
  expect(adjacentAperture.primaryPointErrorM, "the adjacent aperture's primary depth reconstructs to the real mirror")
    .toBeLessThan(0.01);
  expect(adjacentAperture.reflectedDepth01).toBeGreaterThan(0);
  expect(adjacentAperture.reflectedDepth01).toBeLessThanOrEqual(1);
  expect(Math.abs(adjacentAperture.gpuSignedCocMm - adjacentAperture.cpuSignedCocMm))
    .toBeLessThanOrEqual(Math.max(0.01, directMirrorFrame.cocStorageToleranceMm * 2));
  expect(directMirrorFrame.nearGatherRadiance[3]).toBeGreaterThan(0.95);
  expect(directMirrorFrame.compositePixel).toEqual({
    x: proof.projection.directWidth - 1 - directMirrorFrame.pixel.x,
    yBottom: proof.projection.directHeight - 1 - directMirrorFrame.pixel.yBottom,
  });
  const chromaticity = ([r, g, b]: readonly number[]) => {
    const total = r + g + b;
    expect(total).toBeGreaterThan(0.01);
    return [r / total, g / total, b / total];
  };
  const frameColor = chromaticity(directMirrorFrame.sourceRadiance);
  for (const output of [
    directMirrorFrame.farGatherRadiance,
    directMirrorFrame.nearGatherRadiance,
    directMirrorFrame.compositeRadiance,
  ]) {
    const outputColor = chromaticity(output);
    // Composite illumination changes gain. Frame color at the shared edge
    // still follows the direct surface through both gathers and composition.
    const maximumColorDifference = Math.max(...frameColor.map((channel, index) => Math.abs(channel - outputColor[index])));
    expect(maximumColorDifference, "the physical frame retains its color across the adjacent reflected texel")
      .toBeLessThan(0.025);
  }

  const camera = proof.physicalCameraReflection as PhysicalCameraEvidence;
  expect(camera.assemblyRoot).toBe("camera-rig-placement");
  expect(camera.sourceMesh.length).toBeGreaterThan(0);
  expect(camera.physicalRayHitM.every(Number.isFinite)).toBe(true);
  expect(camera.gpuPointErrorM, "reflected capture depth must land on actual current View Camera geometry")
    .toBeLessThan(0.01);
  expect(camera.directMirrorTagAlpha, "the reflected camera surface must appear through a visible mirror pixel")
    .toBeLessThan(0.5);
  expect(camera.reflectedRadiance.slice(0, 3).some((channel) => channel > 0.02)).toBe(true);
  expect(camera.radianceDifferenceMax, "the mirror must display the same camera-assembly source radiance")
    .toBeLessThan(0.04);

  const sentinel = proof.clippingSentinel as ClippingSentinelEvidence;
  expect(sentinel.name).toBe("mirror-shift-test-source-clipping-sentinel");
  expect(sentinel.wrongSideBoundsMm[0], "the sentinel must lie wholly behind the reflective plane")
    .toBeGreaterThan(4_300);
  expect(sentinel.rayDistanceM, "the sentinel must cover the marker sample if source clipping is bypassed")
    .toBeLessThan(sentinel.markerRayDistanceM);
  expect(sentinel.clippedSourceRadiance.slice(0, 3).some((channel) => channel > 0.02)).toBe(true);
  expect(sentinel.sentinelColorDifferenceMax, "the captured marker radiance must not be the un-clipped bright sentinel")
    .toBeGreaterThan(0.2);

  expect(Math.abs(marker!.physicalRayHitMm[2] - stool!.physicalRayHitMm[2]))
    .toBeGreaterThan(500);
  expect(Math.abs(marker!.cpuApparentSignedCocMm - stool!.cpuApparentSignedCocMm))
    .toBeGreaterThan(0.01);
  expect(Math.abs(marker!.cpuApparentSignedCocMm))
    .toBeLessThan(Math.abs(stool!.cpuApparentSignedCocMm));
});
