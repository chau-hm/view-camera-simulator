import { mkdir, writeFile } from "node:fs/promises";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import {
  expectLearningFeedbackCompleted,
  getLearningOverlay,
  openLearningDrawer,
  openLearningFeedback,
} from "../e2e/helpers/learningOverlay";

const expectRenderer = expect.configure({ timeout: 30_000 });

type ReflectionDisposal = {
  surface: "observer" | "ground-glass";
  targetId: string;
};

type WindowWithReflectionDisposals = Window & {
  __mirrorShiftReflectionDisposals?: ReflectionDisposal[];
};

const parseWorldPosition = (value: string | null): number[] => {
  const parsed = value?.split(",").map(Number) ?? [];
  if (parsed.length !== 3 || parsed.some((coordinate) => !Number.isFinite(coordinate))) {
    throw new Error(`Invalid reflected camera world position: ${value}`);
  }
  return parsed;
};

const readObserverReflection = async (canvas: Locator, sceneRoot: Locator = canvas) => ({
  active: await canvas.getAttribute("data-mirror-shift-reflection-active"),
  status: await canvas.getAttribute("data-mirror-shift-reflection-status"),
  targetId: await canvas.getAttribute("data-mirror-shift-reflection-target-id"),
  width: Number(await canvas.getAttribute("data-mirror-shift-reflection-width")),
  height: Number(await canvas.getAttribute("data-mirror-shift-reflection-height")),
  captureCount: Number(await canvas.getAttribute("data-mirror-shift-reflection-capture-count")),
  source: await canvas.getAttribute("data-mirror-shift-reflection-source"),
  destination: await canvas.getAttribute("data-mirror-shift-reflection-destination"),
  sourceCameraId: await canvas.getAttribute("data-mirror-shift-reflection-source-camera-id"),
  sourcePosition: parseWorldPosition(
    await canvas.getAttribute("data-mirror-shift-reflection-source-camera-position"),
  ),
  orbitTarget: parseWorldPosition(await sceneRoot.getAttribute("data-orbit-target")),
  captureCameraId: await canvas.getAttribute("data-mirror-shift-reflection-capture-camera-id"),
  capturePosition: parseWorldPosition(
    await canvas.getAttribute("data-mirror-shift-reflection-capture-camera-position"),
  ),
});

const readGroundGlassReflection = async (rtt: Locator) => {
  const resourceChannel = rtt.locator("[data-rtt-resource-channel]").first();
  return {
    targetId: await resourceChannel.getAttribute("data-mirror-shift-rtt-capture-target"),
    size: await resourceChannel.getAttribute("data-mirror-shift-rtt-capture-size"),
    captureCount: Number(await resourceChannel.getAttribute("data-mirror-shift-rtt-capture-count")),
    submitMs: Number(await resourceChannel.getAttribute("data-mirror-shift-rtt-capture-submit-ms")),
    cameraPosition: parseWorldPosition(await rtt.getAttribute("data-rtt-camera-position")),
  };
};

const screenshotCanvas = async (locator: Locator, testInfo: TestInfo, name: string) => {
  const buffer = await locator.screenshot();
  await mkdir(testInfo.outputDir, { recursive: true });
  const path = testInfo.outputPath(`${name}.png`);
  await writeFile(path, buffer);
  await testInfo.attach(name, { path, contentType: "image/png" });
  return buffer;
};

const screenshotPage = async (page: Page, testInfo: TestInfo, name: string) => {
  const buffer = await page.screenshot({ animations: "disabled" });
  await mkdir(testInfo.outputDir, { recursive: true });
  const path = testInfo.outputPath(`${name}.png`);
  await writeFile(path, buffer);
  await testInfo.attach(name, { path, contentType: "image/png" });
  return buffer;
};

const saveJsonEvidence = async (testInfo: TestInfo, name: string, value: unknown) => {
  await mkdir(testInfo.outputDir, { recursive: true });
  const path = testInfo.outputPath(`${name}.json`);
  await writeFile(path, JSON.stringify(value, null, 2));
  await testInfo.attach(name, { path, contentType: "application/json" });
};

const expectReflectedObserverPosition = (reflection: Awaited<ReturnType<typeof readObserverReflection>>) => {
  expect(reflection.capturePosition[0]).toBeCloseTo(reflection.sourcePosition[0], 6);
  expect(reflection.capturePosition[1]).toBeCloseTo(reflection.sourcePosition[1], 6);
  expect(reflection.capturePosition[2]).toBeCloseTo(8.4 - reflection.sourcePosition[2], 6);
};

const readMirrorApertureColorSample = async (canvas: Locator) => {
  const screenshot = await canvas.screenshot();
  return canvas.evaluate(async (_element, screenshotBase64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${screenshotBase64}`;
    await image.decode();
    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = image.width;
    sampleCanvas.height = image.height;
    const context = sampleCanvas.getContext("2d");
    if (!context) throw new Error("Could not sample the captured Observer frame");
    context.drawImage(image, 0, 0);
    const left = Math.floor(image.width * 0.32);
    const top = Math.floor(image.height * 0.35);
    const splitX = Math.floor(image.width * 0.405);
    const right = Math.floor(image.width * 0.54);
    const height = Math.floor(image.height * 0.17);
    const pixels = context.getImageData(left, top, right - left, height).data;
    let orangePixelsLeft = 0;
    let orangePixelsRight = 0;
    let bluePixels = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < right - left; x += 1) {
        const index = (y * (right - left) + x) * 4;
        const red = pixels[index] ?? 0;
        const green = pixels[index + 1] ?? 0;
        const blue = pixels[index + 2] ?? 0;
        if (red > 100 && red > green * 1.18 && green > blue * 1.12) {
          if (left + x < splitX) orangePixelsLeft += 1;
          else orangePixelsRight += 1;
        }
        if (blue > 90 && blue > red * 1.25 && blue > green * 1.08) bluePixels += 1;
      }
    }
    return {
      imageWidth: image.width,
      imageHeight: image.height,
      sample: { left, splitX, right, top, height },
      orangePixelsLeft,
      orangePixelsRight,
      bluePixels,
    };
  }, screenshot.toString("base64"));
};

const orbitObserver = async (page: Page, scene: Locator) => {
  const canvas = scene.locator("canvas");
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error("Observer canvas bounds are unavailable");
  const overlayBounds = await page.getByTestId("learning-overlay-drawer").boundingBox();
  const candidates = [
    { x: bounds.x + bounds.width * 0.58, y: bounds.y + bounds.height * 0.2 },
    { x: bounds.x + bounds.width * 0.8, y: bounds.y + bounds.height * 0.2 },
    { x: bounds.x + bounds.width * 0.2, y: bounds.y + bounds.height * 0.2 },
    { x: bounds.x + bounds.width * 0.58, y: bounds.y + bounds.height * 0.8 },
  ];
  const point = candidates.find(({ x, y }) =>
    !overlayBounds ||
    x < overlayBounds.x ||
    x > overlayBounds.x + overlayBounds.width ||
    y < overlayBounds.y ||
    y > overlayBounds.y + overlayBounds.height,
  );
  if (!point) throw new Error("No Scene orbit point available outside the learning overlay");
  const { x, y } = point;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 72, y - 36, { steps: 6 });
  await page.mouse.up();
};

const installReflectionDisposalObserver = async (page: Page) => {
  await page.addInitScript(() => {
    const target = window as WindowWithReflectionDisposals;
    target.__mirrorShiftReflectionDisposals = [];
    document.addEventListener("mirror-shift-reflection-disposed", (event) => {
      const detail = (event as CustomEvent<ReflectionDisposal>).detail;
      target.__mirrorShiftReflectionDisposals?.push(detail);
    });
  });
};

const readReflectionDisposals = async (page: Page) =>
  page.evaluate(
    () => (window as WindowWithReflectionDisposals).__mirrorShiftReflectionDisposals ?? [],
  );

test("Mirror Shift Observer captures the active public viewpoint into its own reflected target", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/simulator/free/mirror-shift?rttDiagnostics=1");

  const scene = page.getByTestId("scene-canvas");
  const canvas = scene.locator("canvas");
  await expect(scene).toHaveAttribute("data-observer-renderer-status", "active", {
    timeout: 60_000,
  });
  await expect(canvas).toHaveAttribute("data-mirror-shift-reflection-active", "true");
  await expect(canvas).toHaveAttribute("data-mirror-shift-reflection-status", "capturing");
  await expect(canvas).toHaveAttribute(
    "data-mirror-shift-reflection-source",
    "observer-perspective-camera",
  );
  await expect(canvas).toHaveAttribute(
    "data-mirror-shift-reflection-destination",
    "renderer-local-target",
  );

  const initial = await readObserverReflection(canvas, scene);
  expect(initial.targetId).toBeTruthy();
  expect(initial.width).toBeGreaterThan(0);
  expect(initial.height).toBeGreaterThan(0);
  expect(initial.captureCount).toBeGreaterThan(0);
  expect(initial.sourceCameraId).toBeTruthy();
  expect(initial.captureCameraId).toBeTruthy();
  expect(initial.captureCameraId).not.toBe(initial.sourceCameraId);
  expect(initial.capturePosition).not.toEqual(initial.sourcePosition);
  expectReflectedObserverPosition(initial);
  const cleanFrame = await screenshotCanvas(canvas, testInfo, "observer-clean-frame");
  const mirrorSample = await readMirrorApertureColorSample(canvas);
  await saveJsonEvidence(testInfo, "observer-mirror-aperture-color-sample", mirrorSample);
  expect(mirrorSample.orangePixelsLeft).toBeGreaterThan(25);
  expect(mirrorSample.orangePixelsLeft).toBeGreaterThan(mirrorSample.orangePixelsRight * 4);
  expect(mirrorSample.bluePixels).toBeGreaterThan(5);

  const initialObserverCameraPosition = await scene.getAttribute("data-observer-camera-position");
  await orbitObserver(page, scene);
  await expectRenderer.poll(() => scene.getAttribute("data-observer-camera-position")).not.toBe(
    initialObserverCameraPosition,
  );
  await expectRenderer.poll(async () => (await readObserverReflection(canvas, scene)).sourcePosition).not.toEqual(
    initial.sourcePosition,
  );
  await expectRenderer.poll(async () => (await readObserverReflection(canvas, scene)).capturePosition).not.toEqual(
    initial.capturePosition,
  );
  await expectRenderer.poll(async () => (await readObserverReflection(canvas, scene)).captureCount).toBeGreaterThan(
    initial.captureCount,
  );

  const oblique = await readObserverReflection(canvas, scene);
  expect(oblique.targetId).toBe(initial.targetId);
  expect(oblique.sourceCameraId).toBe(initial.sourceCameraId);
  expect(oblique.captureCameraId).toBe(initial.captureCameraId);
  expectReflectedObserverPosition(oblique);
  const viewingDirection = oblique.orbitTarget.map(
    (coordinate, index) => coordinate - oblique.sourcePosition[index],
  );
  const viewingLength = Math.hypot(...viewingDirection);
  expect(viewingLength).toBeGreaterThan(0);
  // The Mirror Shift plane normal is world +Z. This public orbit creates an
  // Observer incidence that is distinct from both normal-incidence directions.
  expect(Math.abs(viewingDirection[2] / viewingLength)).toBeLessThan(0.98);
  const obliqueFrame = await screenshotCanvas(canvas, testInfo, "observer-oblique-orbit-frame");
  expect(obliqueFrame.equals(cleanFrame)).toBe(false);
});

test("Mirror Shift lesson captures reflect live Ground Glass state and dispose over SPA scene replacement", async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  await installReflectionDisposalObserver(page);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/simulator/guided/mirror-shift/mirror-shift-01?rttDiagnostics=1");

  const observerScene = page.getByTestId("scene-canvas");
  const observerCanvas = observerScene.locator("canvas");
  const rtt = page.getByTestId("ground-glass-rtt").first();
  const position = page.getByRole("slider", { name: "Camera Position" });
  const frontShift = page.getByRole("slider", { name: "Front Shift" });
  const rttResourceChannel = rtt.locator("[data-rtt-resource-channel]").first();
  await expect(observerScene).toHaveAttribute("data-observer-renderer-status", "active", {
    timeout: 60_000,
  });
  await expect(observerCanvas).toHaveAttribute("data-mirror-shift-reflection-active", "true", {
    timeout: 30_000,
  });
  await expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true", { timeout: 60_000 });
  await expect(rttResourceChannel).toHaveAttribute("data-mirror-shift-rtt-capture-target", /.+/);
  await expect(rttResourceChannel).toHaveAttribute("data-mirror-shift-rtt-capture-size", /\d+x\d+/);
  await expectRenderer.poll(async () => (await readGroundGlassReflection(rtt)).captureCount).toBeGreaterThan(0);

  const originalObserver = await readObserverReflection(observerCanvas, observerScene);
  const originalRtt = await readGroundGlassReflection(rtt);
  expect(originalObserver.targetId).toBeTruthy();
  expect(originalObserver.captureCount).toBeGreaterThan(0);
  expect(originalRtt.targetId).toBeTruthy();
  expect(originalRtt.targetId).not.toBe(originalObserver.targetId);
  expect(originalRtt.captureCount).toBeGreaterThan(0);
  expect(Number.isFinite(originalRtt.submitMs)).toBe(true);
  expect(originalRtt.submitMs).toBeGreaterThanOrEqual(0);
  const observerStateA = await screenshotCanvas(observerCanvas, testInfo, "observer-state-a");
  const stateA = await screenshotCanvas(rtt, testInfo, "ground-glass-state-a");

  const taskDrawer = await openLearningDrawer(page);
  await expect(
    taskDrawer.getByRole("heading", { name: "Restore mirror framing after changing viewpoint" }),
  ).toBeVisible();
  await position.fill("2000");
  await expect(position).toHaveValue("2000");
  await expectRenderer.poll(async () => (await readObserverReflection(observerCanvas, observerScene)).captureCount).toBeGreaterThan(
    originalObserver.captureCount,
  );
  await expectRenderer.poll(async () => (await readGroundGlassReflection(rtt)).captureCount).toBeGreaterThan(
    originalRtt.captureCount,
  );
  const observerStateB = await screenshotCanvas(observerCanvas, testInfo, "observer-state-b-camera-translation");
  expect(observerStateB.equals(observerStateA)).toBe(false);
  const observerStateBInfo = await readObserverReflection(observerCanvas, observerScene);
  const stateBReflection = await readGroundGlassReflection(rtt);
  expect(stateBReflection.targetId).toBe(originalRtt.targetId);
  expect(stateBReflection.cameraPosition).not.toEqual(originalRtt.cameraPosition);
  const stateB = await screenshotCanvas(rtt, testInfo, "ground-glass-state-b");
  expect(stateB.equals(stateA)).toBe(false);

  const feedback = await openLearningFeedback(page);
  await expect(feedback).toContainText("Keep it in place and apply opposite Front Shift");
  await getLearningOverlay(page).getByRole("button", { name: "Task", exact: true }).click();
  await frontShift.fill("-55");
  await expect(frontShift).toHaveValue("-55");
  await expectLearningFeedbackCompleted(page);
  await expectRenderer.poll(async () => (await readObserverReflection(observerCanvas, observerScene)).captureCount).toBeGreaterThan(
    observerStateBInfo.captureCount,
  );
  const stateCReflection = await readGroundGlassReflection(rtt);
  expect(stateCReflection.targetId).toBe(originalRtt.targetId);
  expect(stateCReflection.captureCount).toBeGreaterThan(stateBReflection.captureCount);
  expect(stateCReflection.cameraPosition).not.toEqual(stateBReflection.cameraPosition);
  const stateC = await screenshotCanvas(rtt, testInfo, "ground-glass-state-c");
  expect(stateC.equals(stateB)).toBe(false);
  await screenshotCanvas(observerCanvas, testInfo, "observer-state-c-front-shift");

  await page.getByRole("radio", { name: "Upright Assist", exact: true }).check();
  await expect(rtt).toHaveAttribute("data-rtt-preview-mode", "upright");
  const uprightFrame = await screenshotCanvas(rtt, testInfo, "ground-glass-upright");
  await page.getByRole("radio", { name: "Raw Ground Glass", exact: true }).check();
  await expect(rtt).toHaveAttribute("data-rtt-preview-mode", "raw");
  const rawFrame = await screenshotCanvas(rtt, testInfo, "ground-glass-raw");
  expect(rawFrame.equals(uprightFrame)).toBe(false);

  const stage = page.getByLabel("GroundGlassViewport").locator("[data-zoomed]");
  const stageBounds = await stage.boundingBox();
  if (!stageBounds) throw new Error("Ground Glass stage bounds are unavailable");
  await stage.click({ position: { x: stageBounds.width * 0.54, y: stageBounds.height * 0.46 } });
  await expect(stage).toHaveAttribute("data-focus-loupe-active", "true");
  await expect(rtt).toHaveAttribute("data-rtt-inspection-window-active", "true");
  await expectRenderer.poll(async () => (await readGroundGlassReflection(rtt)).captureCount).toBeGreaterThan(
    stateCReflection.captureCount,
  );
  await screenshotPage(page, testInfo, "ground-glass-focus-loupe");

  const sizeBeforeResize = [originalObserver.width, originalObserver.height];
  await page.setViewportSize({ width: 1370, height: 860 });
  await expectRenderer.poll(async () => {
    const reflection = await readObserverReflection(observerCanvas, observerScene);
    return [reflection.width, reflection.height];
  }).not.toEqual(sizeBeforeResize);
  const resizedObserver = await readObserverReflection(observerCanvas, observerScene);
  expect(resizedObserver.targetId).toBe(originalObserver.targetId);
  expect(resizedObserver.width).toBeGreaterThan(0);
  expect(resizedObserver.height).toBeGreaterThan(0);
  const beforeNavigationObserverTarget = (await readObserverReflection(observerCanvas, observerScene)).targetId;
  const beforeNavigationRttTarget = (await readGroundGlassReflection(rtt)).targetId;

  await page.getByRole("link", { name: "All Scenes" }).click();
  const architectureCard = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Architecture Rise" }) });
  await architectureCard.getByRole("link", { name: "Open Scene" }).click();
  await expect(page).toHaveURL(/\/simulator\/free\/architecture-rise$/);
  const architectureCanvas = page.getByTestId("scene-canvas").locator("canvas");
  await expect(architectureCanvas).toBeVisible();
  await expect(architectureCanvas).not.toHaveAttribute("data-mirror-shift-reflection-active");
  await expect(page.getByTestId("ground-glass-rtt").first().locator("[data-rtt-resource-channel]").first()).not.toHaveAttribute(
    "data-mirror-shift-rtt-capture-target",
  );
  await expectRenderer.poll(async () => readReflectionDisposals(page)).toContainEqual({
    surface: "observer",
    targetId: beforeNavigationObserverTarget,
  });
  await expectRenderer.poll(async () => readReflectionDisposals(page)).toContainEqual({
    surface: "ground-glass",
    targetId: beforeNavigationRttTarget!,
  });

  await page.getByRole("link", { name: "All Scenes" }).click();
  const mirrorShiftCard = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Mirror Shift" }) });
  await mirrorShiftCard.getByRole("link", { name: "Open Scene" }).click();
  await expect(page).toHaveURL(/\/simulator\/free\/mirror-shift$/);
  const returnedObserverScene = page.getByTestId("scene-canvas");
  const returnedObserverCanvas = returnedObserverScene.locator("canvas");
  const returnedRtt = page.getByTestId("ground-glass-rtt").first();
  await expect(returnedObserverScene).toHaveAttribute("data-observer-renderer-status", "active", {
    timeout: 60_000,
  });
  await expect(returnedObserverCanvas).toHaveAttribute("data-mirror-shift-reflection-active", "true", {
    timeout: 30_000,
  });
  await expect(returnedRtt).toHaveAttribute("data-rtt-camera-ok", "true", { timeout: 60_000 });
  await expect(returnedRtt).toHaveAttribute("data-frame-result-status", "completed", {
    timeout: 60_000,
  });
  await expect(returnedRtt).toHaveAttribute("data-last-completed-request-id", /.+/);
  await expectRenderer.poll(async () => (await readObserverReflection(returnedObserverCanvas, returnedObserverScene)).captureCount).toBeGreaterThan(0);
  await expectRenderer.poll(async () => (await readGroundGlassReflection(returnedRtt)).captureCount).toBeGreaterThan(0);
  const returnedObserver = await readObserverReflection(returnedObserverCanvas, returnedObserverScene);
  const returnedGroundGlass = await readGroundGlassReflection(returnedRtt);
  expect(returnedObserver.targetId).not.toBe(beforeNavigationObserverTarget);
  expect(returnedGroundGlass.targetId).not.toBe(beforeNavigationRttTarget);
  expectReflectedObserverPosition(returnedObserver);
  await screenshotCanvas(returnedObserverCanvas, testInfo, "observer-after-spa-return");
  await screenshotCanvas(returnedRtt, testInfo, "ground-glass-after-spa-return");

  const returnedPosition = page.getByRole("slider", { name: "Camera Position" });
  await returnedPosition.fill("2000");
  await expect(returnedPosition).toHaveValue("2000");
  await expectRenderer.poll(async () => (await readObserverReflection(returnedObserverCanvas, returnedObserverScene)).captureCount).toBeGreaterThan(
    returnedObserver.captureCount,
  );
  const afterReturnMovement = await readObserverReflection(returnedObserverCanvas, returnedObserverScene);
  const resetMovements = page.getByRole("button", { name: "Reset movements" });
  await resetMovements.click();
  await expect(returnedPosition).toHaveValue("0");
  await expect(page.getByRole("slider", { name: "Front Shift" })).toHaveValue("0");
  await expectRenderer.poll(async () => (await readObserverReflection(returnedObserverCanvas, returnedObserverScene)).captureCount).toBeGreaterThan(
    afterReturnMovement.captureCount,
  );
});
