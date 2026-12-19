import { writeFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

const TARGET_COLUMNS = {
  raw: {
    "macro-depth-near": 0,
    "macro-depth-middle": 1,
    "macro-depth-far": 2,
  },
  upright: {
    "macro-depth-near": 2,
    "macro-depth-middle": 1,
    "macro-depth-far": 0,
  },
} as const;

const TARGET_IDS = [
  "macro-depth-near",
  "macro-depth-middle",
  "macro-depth-far",
] as const;

// Fixed independent Raw landmarks at 400 mm, with both axes asymmetric.
// First three are the wheel, flag and carrier centres on the 450 × 360 raster.
// Sample between pixel boundaries to avoid opposite rounding at exactly 0.5.
const MECHANISM_POINTS = [
  { u: 140.55 / 450, v: 145.11 / 360 },
  { u: 0.501, v: 0.501 },
  { u: 305.33 / 450, v: 188.30 / 360 },
  { u: 0.501, v: 0.4 }, // red indicator paint
  { u: 0.324, v: 0.54 }, // folded handle
  { u: 0.59, v: 0.56 }, // pierced magazine wheel
  { u: 0.67, v: 0.35 }, // frame dial
  { u: 0.45, v: 0.62 }, // movement plate
  { u: 0.8, v: 0.48 }, // clear of the rounded A12 edge
  ...[0.42, 0.44, 0.46, 0.48, 0.52, 0.54, 0.56, 0.58].map((v) => ({ u: 0.501, v })),
];

// These top-origin positions were selected against the actual Architecture
// Rise Ground Glass raster. They cover its one-sided side return, open
// street-side context, facade, and separately identifiable focus chart.
const ARCHITECTURE_RASTER_POINTS = [
  { id: "left-upper-context", u: 0.29, v: 0.48 },
  { id: "left-upper-facade", u: 0.37, v: 0.32 },
  { id: "facade-focus-chart", u: 0.51, v: 0.65 },
  { id: "middle-right-window", u: 0.62, v: 0.767 },
  { id: "left-side-context", u: 0.25, v: 0.54 },
  { id: "right-side-return", u: 0.70, v: 0.54 },
  { id: "left-lower-context", u: 0.29, v: 0.67 },
  { id: "right-lower-return", u: 0.76, v: 0.69 },
  { id: "lower-facade", u: 0.51, v: 0.81 },
] as const;

const captureGroundGlassOutput = async (page: Page, canvas: Locator, path: string) => {
  const hiddenSiblings = await canvas.evaluate((element) => {
    const imageLayer = document.querySelector('[data-testid="ground-glass-image-layer"]');
    const captureRoot = element.closest(".groundglass-viewport-frame")
      ?? imageLayer?.parentElement?.parentElement
      ?? imageLayer;
    const changed: HTMLElement[] = [];
    let current: Element | null = element;
    while (current && current !== captureRoot) {
      const parentElement: HTMLElement | null = current.parentElement;
      if (!parentElement) break;
      for (const sibling of Array.from(parentElement.children)) {
        if (sibling === current || !(sibling instanceof HTMLElement)) continue;
        sibling.dataset.rttCapturePreviousVisibility = sibling.style.visibility;
        sibling.style.visibility = "hidden";
        changed.push(sibling);
      }
      current = parentElement;
    }
    return changed.length;
  });
  expect(hiddenSiblings).toBeGreaterThan(0);
  try {
    // As in the RQ3D captures, clip to the painted CSS pixels. Locator
    // screenshots round outwards at fractional layout origins and can add a
    // row of frame below the canvas, shifting every mirrored sample by 1 px.
    const bounds = await canvas.boundingBox();
    if (!bounds) throw new Error("Ground Glass canvas is not visible");
    return await page.screenshot({
      animations: "disabled",
      path,
      scale: "css",
      clip: {
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
      },
    });
  } finally {
    await page.locator('[data-rtt-capture-previous-visibility]').evaluateAll((elements) => {
      for (const element of elements) {
        const htmlElement = element as HTMLElement;
        htmlElement.style.visibility = htmlElement.dataset.rttCapturePreviousVisibility ?? "";
        delete htmlElement.dataset.rttCapturePreviousVisibility;
      }
    });
  }
};

const readCanvasPatches = async (
  canvas: Locator,
  screenshotBase64: string,
  points: readonly { u: number; v: number }[],
) => {
  return canvas.evaluate(async (_element, input) => {
    const image = new Image();
    image.src = `data:image/png;base64,${input.screenshotBase64}`;
    await image.decode();
    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = image.width;
    sampleCanvas.height = image.height;
    const context = sampleCanvas.getContext("2d");
    if (!context) throw new Error("Unable to inspect the captured Ground Glass WebGL output");
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const radiusX = Math.max(2, Math.round(image.width * 0.01));
    const radiusY = Math.max(2, Math.round(image.height * 0.01));

    return input.points.map(({ u, v }) => {
      const centerX = Math.min(image.width - 1, Math.max(0, Math.round(u * (image.width - 1))));
      const centerY = Math.min(image.height - 1, Math.max(0, Math.round(v * (image.height - 1))));
      let red = 0;
      let green = 0;
      let blue = 0;
      let count = 0;
      for (let y = Math.max(0, centerY - radiusY); y <= Math.min(image.height - 1, centerY + radiusY); y += 1) {
        for (let x = Math.max(0, centerX - radiusX); x <= Math.min(image.width - 1, centerX + radiusX); x += 1) {
          const offset = (y * image.width + x) * 4;
          red += pixels[offset] ?? 0;
          green += pixels[offset + 1] ?? 0;
          blue += pixels[offset + 2] ?? 0;
          count += 1;
        }
      }
      return { red: red / count, green: green / count, blue: blue / count };
    });
  }, { screenshotBase64, points });
};

const readTargetCell = async (page: Page, targetId: string) =>
  page.getByTestId("focus-distribution-panel").locator(`[data-focus-target-id="${targetId}"]`)
    .evaluate((element) => {
      const cell = element.closest("td");
      const row = cell?.closest("tr");
      if (!cell || !row) throw new Error(`Target ${targetId} is not placed in the Focus Distribution grid`);
      return {
        rowIndex: Array.from(row.parentElement?.children ?? []).indexOf(row),
        columnIndex: Array.from(row.children).indexOf(cell),
      };
    });

const readTargetMarkerOffset = async (page: Page, targetId: string) =>
  page.getByTestId("focus-distribution-panel")
    .locator(`[data-focus-target-id="${targetId}"]`)
    .evaluate((element) => ({
      x: (element as HTMLElement).style.getPropertyValue("--focus-distribution-target-marker-x"),
      y: (element as HTMLElement).style.getPropertyValue("--focus-distribution-target-marker-y"),
    }));

const meanPatchDifference = (
  left: readonly { red: number; green: number; blue: number }[],
  right: readonly { red: number; green: number; blue: number }[],
) => {
  if (left.length !== right.length || left.length === 0) throw new Error("Raster comparison needs paired patches");
  const channelDifference = left.reduce((total, patch, index) => {
    const counterpart = right[index];
    if (!counterpart) throw new Error("Raster comparison patch is missing");
    return total + Math.abs(patch.red - counterpart.red)
      + Math.abs(patch.green - counterpart.green)
      + Math.abs(patch.blue - counterpart.blue);
  }, 0);
  return channelDifference / (left.length * 3);
};

test("Macro depth targets, Focus Distribution, and Raw/Upright raster stay aligned", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.goto("/simulator/free/macro-depth-of-field");

  const scene = page.getByTestId("scene-canvas");
  const rtt = page.getByTestId("ground-glass-rtt");
  const rttCanvas = rtt.locator("canvas");
  const distribution = page.getByTestId("focus-distribution-panel");
  await expect(scene.locator("canvas")).toHaveCount(1);
  await expect(rtt.locator("canvas")).toHaveCount(1);
  await expect(rtt).toHaveAttribute("data-rtt-camera-ok", "true", { timeout: 60_000 });
  await expect(rtt).toHaveAttribute("data-rtt-resource-generation", /\d+/, { timeout: 60_000 });
  await expect(distribution.locator("[data-focus-target-id]")).toHaveCount(3);

  const rawMarkerOffsets = new Map<string, { x: string; y: string }>();
  for (const targetId of TARGET_IDS) {
    await expect.poll(() => readTargetCell(page, targetId)).toEqual({
      rowIndex: 1,
      columnIndex: TARGET_COLUMNS.raw[targetId],
    });
    rawMarkerOffsets.set(targetId, await readTargetMarkerOffset(page, targetId));
  }
  const rawRttImage = await captureGroundGlassOutput(page,
    rttCanvas,
    testInfo.outputPath("macro-depth-of-field-raw-webgl-canvas.png"),
  );
  const rawPatches = await readCanvasPatches(
    rttCanvas,
    rawRttImage.toString("base64"),
    MECHANISM_POINTS,
  );
  await testInfo.attach("macro-depth-of-field-raw-webgl-output", { body: rawRttImage, contentType: "image/png" });
  await page.screenshot({ path: testInfo.outputPath("macro-depth-of-field-raw-rtt.png"), animations: "disabled" });

  await page.getByRole("radio", { name: "Upright Assist" }).check();
  await expect(page.getByTestId("focus-distribution-orientation")).toHaveText("Upright");
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  for (const targetId of TARGET_IDS) {
    await expect.poll(() => readTargetCell(page, targetId)).toEqual({
      rowIndex: 1,
      columnIndex: TARGET_COLUMNS.upright[targetId],
    });
    const rawOffset = rawMarkerOffsets.get(targetId);
    const uprightOffset = await readTargetMarkerOffset(page, targetId);
    expect(rawOffset).toBeDefined();
    expect(uprightOffset.x).toBe(rawOffset?.x === "-3px" ? "3px" : rawOffset?.x === "3px" ? "-3px" : "0px");
    expect(uprightOffset.y).toBe(rawOffset?.y === "-3px" ? "3px" : rawOffset?.y === "3px" ? "-3px" : "0px");
  }
  const uprightRttImage = await captureGroundGlassOutput(page,
    rttCanvas,
    testInfo.outputPath("macro-depth-of-field-upright-webgl-canvas.png"),
  );
  const uprightPatches = await readCanvasPatches(
    rttCanvas,
    uprightRttImage.toString("base64"),
    MECHANISM_POINTS.map(({ u, v }) => ({ u: 1 - u, v: 1 - v })),
  );
  const correct = meanPatchDifference(rawPatches, uprightPatches);
  for (const wrong of [
    MECHANISM_POINTS.map(({ u, v }) => ({ u, v: 1 - v })),
    MECHANISM_POINTS.map(({ u, v }) => ({ u: 1 - u, v })),
  ]) {
    const samples = await readCanvasPatches(rttCanvas, uprightRttImage.toString("base64"), wrong);
    expect(meanPatchDifference(rawPatches, samples)).toBeGreaterThan(correct + 8);
  }
  // Anchor orientation to an actual one-sided feature, even if both modes
  // were accidentally reversed together.
  expect(rawPatches[3]!.red).toBeGreaterThan(rawPatches[3]!.green + 25);
  await testInfo.attach("macro-depth-of-field-upright-webgl-output", { body: uprightRttImage, contentType: "image/png" });
  await page.screenshot({ path: testInfo.outputPath("macro-depth-of-field-upright-rtt.png"), animations: "disabled" });
  await testInfo.attach("macro-depth-of-field-orientation-samples", {
    body: JSON.stringify({ rawPatches, uprightPatches }, null, 2),
    contentType: "application/json",
  });
  const patchLuminance = [...rawPatches, ...uprightPatches]
    .map(({ red, green, blue }) => (red + green + blue) / 3);
  expect(Math.max(...patchLuminance) - Math.min(...patchLuminance)).toBeGreaterThan(20);
  for (let index = 0; index < rawPatches.length; index += 1) {
    const raw = rawPatches[index];
    const upright = uprightPatches[index];
    expect(raw).toBeDefined();
    expect(upright).toBeDefined();
    expect(Math.abs(raw!.red - upright!.red)).toBeLessThanOrEqual(8);
    expect(Math.abs(raw!.green - upright!.green)).toBeLessThanOrEqual(8);
    expect(Math.abs(raw!.blue - upright!.blue)).toBeLessThanOrEqual(8);
  }
});

test("Architecture Rise WebGL raster distinguishes the Raw/Upright X and Y mapping", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.goto("/simulator/free/architecture-rise?rttDiagnostics=1");

  const rtt = page.getByTestId("ground-glass-rtt").first();
  const canvas = rtt.locator("canvas");
  await expect(canvas).toHaveCount(1, { timeout: 60_000 });
  await expect(rtt).toHaveAttribute("data-rtt-camera-ok", "true", { timeout: 60_000 });
  await expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true", { timeout: 60_000 });

  const rawImage = await captureGroundGlassOutput(
    page,
    canvas,
    testInfo.outputPath("architecture-rise-raw-webgl-raster.png"),
  );
  const rawPatches = await readCanvasPatches(
    canvas,
    rawImage.toString("base64"),
    ARCHITECTURE_RASTER_POINTS,
  );
  await testInfo.attach("architecture-rise-raw-webgl-raster", { body: rawImage, contentType: "image/png" });

  await page.getByRole("radio", { name: "Upright Assist" }).check();
  await expect(page.getByTestId("focus-distribution-orientation")).toHaveText("Upright");
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  const uprightImage = await captureGroundGlassOutput(
    page,
    canvas,
    testInfo.outputPath("architecture-rise-upright-webgl-raster.png"),
  );
  const uprightPoints = await readCanvasPatches(
    canvas,
    uprightImage.toString("base64"),
    ARCHITECTURE_RASTER_POINTS.map(({ u, v }) => ({ u: 1 - u, v: 1 - v })),
  );
  const incorrectHorizontalPoints = await readCanvasPatches(
    canvas,
    uprightImage.toString("base64"),
    ARCHITECTURE_RASTER_POINTS.map(({ u, v }) => ({ u, v: 1 - v })),
  );
  const incorrectVerticalPoints = await readCanvasPatches(
    canvas,
    uprightImage.toString("base64"),
    ARCHITECTURE_RASTER_POINTS.map(({ u, v }) => ({ u: 1 - u, v })),
  );
  const correctDifference = meanPatchDifference(rawPatches, uprightPoints);
  const incorrectHorizontalDifference = meanPatchDifference(rawPatches, incorrectHorizontalPoints);
  const incorrectVerticalDifference = meanPatchDifference(rawPatches, incorrectVerticalPoints);
  await testInfo.attach("architecture-rise-upright-webgl-raster", { body: uprightImage, contentType: "image/png" });
  const rasterEvidence = JSON.stringify({
    points: ARCHITECTURE_RASTER_POINTS,
    rawPatches,
    uprightPatches: uprightPoints,
    incorrectHorizontalPoints,
    incorrectVerticalPoints,
    meanChannelDifference: {
      correct: correctDifference,
      incorrectHorizontal: incorrectHorizontalDifference,
      incorrectVertical: incorrectVerticalDifference,
    },
  }, null, 2);
  await testInfo.attach("architecture-rise-raster-mapping-differences", {
    body: rasterEvidence,
    contentType: "application/json",
  });
  await writeFile(testInfo.outputPath("architecture-rise-raster-mapping-differences.json"), rasterEvidence);
  const luminance = ({ red, green, blue }: { red: number; green: number; blue: number }) =>
    (red * 0.2126) + (green * 0.7152) + (blue * 0.0722);
  const sideContextIndex = ARCHITECTURE_RASTER_POINTS.findIndex(({ id }) => id === "left-side-context");
  const sideReturnIndex = ARCHITECTURE_RASTER_POINTS.findIndex(({ id }) => id === "right-side-return");
  const rawSideContext = rawPatches[sideContextIndex];
  const rawSideReturn = rawPatches[sideReturnIndex];
  expect(rawSideContext).toBeDefined();
  expect(rawSideReturn).toBeDefined();
  // Architecture Rise has a one-sided side-return mass at +X (the subject
  // factory places it at x=1900 mm). In Raw screen coordinates it occupies
  // this independently selected patch on the east edge of the facade; the opposite patch is open
  // context. This absolute landmark catches a shared wrong transform in both
  // preview modes, which cross-mode comparison alone cannot expose.
  expect(luminance(rawSideReturn!) + 20, "one-sided Architecture Rise return must occupy the fixed Raw-side patch").toBeLessThan(luminance(rawSideContext!));
  expect(Math.max(...rawPatches.map(luminance)) - Math.min(...rawPatches.map(luminance)), "fixed samples must span real raster contrast").toBeGreaterThan(20);
  expect(correctDifference, "Raw and Upright counterpart patches should match").toBeLessThan(8);
  expect(incorrectHorizontalDifference, "omitting horizontal reflection must worsen raster agreement").toBeGreaterThan(correctDifference + 8);
  expect(incorrectVerticalDifference, "omitting vertical reflection must worsen raster agreement").toBeGreaterThan(correctDifference + 8);
});
