import { isKnownFiberClockDeprecation } from "./helpers/threeCompatibility";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  clickStageAt,
  readFreshElementBounds,
  readStageTransform,
} from "./helpers/groundGlass";
import { readFocusDistributionScores } from "./helpers/focusDistribution";
import {
  expectLearningFeedbackCompleted,
  expectLearningFeedbackNotCompleted,
  getLearningOverlay,
  openLearningDrawer,
  openPinnedLearningDrawer,
  openLearningFeedback,
} from "./helpers/learningOverlay";
import { setRangeDirect } from "./helpers/rangeInput";
import { setStepRangeInput } from "./helpers/stepRangeInput";

const shelfCard = (page: Page) =>
  page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Shelf Swing" }) });

// Chromium may emit this driver-only performance diagnostic around RTT readback.
// It is not a React, Three.js, feedback-loop, disposed-resource, or non-finite warning.
const isAllowedEnvironmentConsoleMessage = (message: string) =>
  /GL Driver Message .*GPU stall due to ReadPixels/.test(message);

const readSharpness = (page: Page) =>
  readFocusDistributionScores(page, ["shelf-front", "shelf-middle", "shelf-back"]);

const expectGuideLabelClearOfMiddleTarget = async (svg: Locator) => {
  const guideLabel = svg.getByTestId("shelf-swing-subject-trace-label");
  const middleTarget = svg.getByTestId("geometry-target-shelf-middle");
  const middleMarker = middleTarget.locator("rect").first();
  const middleLabel = middleTarget.getByText("Middle chart", { exact: true });
  const [svgBox, guideBox, markerBox, middleLabelBox] = await Promise.all([
    svg.boundingBox(),
    guideLabel.boundingBox(),
    middleMarker.boundingBox(),
    middleLabel.boundingBox(),
  ]);
  if (!svgBox || !guideBox || !markerBox || !middleLabelBox) {
    throw new Error("Shelf Swing geometry label bounds were unavailable");
  }

  const overlapsWithGap = (
    first: { x: number; y: number; width: number; height: number },
    second: { x: number; y: number; width: number; height: number },
    gapPx: number,
  ) =>
    !(
      first.x + first.width + gapPx <= second.x ||
      second.x + second.width + gapPx <= first.x ||
      first.y + first.height + gapPx <= second.y ||
      second.y + second.height + gapPx <= first.y
    );

  expect(overlapsWithGap(guideBox, markerBox, 4)).toBe(false);
  expect(overlapsWithGap(guideBox, middleLabelBox, 4)).toBe(false);
  expect(guideBox.x).toBeGreaterThanOrEqual(svgBox.x);
  expect(guideBox.y).toBeGreaterThanOrEqual(svgBox.y);
  expect(guideBox.x + guideBox.width).toBeLessThanOrEqual(svgBox.x + svgBox.width);
  expect(guideBox.y + guideBox.height).toBeLessThanOrEqual(svgBox.y + svgBox.height);
};

const waitForRttUpdate = async (rtt: Locator, previous: string | null) => {
  await expect.poll(async () => {
    const request = await rtt.getAttribute("data-frame-request-id");
    const completed = await rtt.getAttribute("data-last-completed-request-id");
    return Boolean(request && request !== previous && request === completed);
  }, { timeout: 60_000 }).toBe(true);
};

const readMiddleChartDifference = async (page: Page) => {
  const rtt = page.getByTestId("ground-glass-rtt");
  const film = rtt.locator("canvas");
  const rawToggle = page.getByLabel("Raw RTT — bypass DOF");
  const processed = await film.screenshot();
  const processedRequest = await rtt.getAttribute("data-frame-request-id");
  await rawToggle.check();
  await waitForRttUpdate(rtt, processedRequest);
  const raw = await film.screenshot();
  const rawRequest = await rtt.getAttribute("data-frame-request-id");
  await rawToggle.uncheck();
  await waitForRttUpdate(rtt, rawRequest);

  return film.evaluate(async (_element, screenshots) => {
    const [unprocessed, filtered] = await Promise.all(screenshots.map(async (base64) => {
      const image = new Image();
      image.src = "data:image/png;base64," + base64;
      await image.decode();
      return image;
    }));
    if (unprocessed.width !== filtered.width || unprocessed.height !== filtered.height) {
      throw new Error("Ground Glass film changed size between focus controls");
    }
    // Normalized film bounds inside the canonical middle chart's checkerboard,
    // clear of its frame. Furniture, storefront and guide labels lie outside.
    const x = Math.round(unprocessed.width * 0.48);
    const y = Math.round(unprocessed.height * 0.46);
    const width = Math.round(unprocessed.width * 0.045);
    const height = Math.round(unprocessed.height * 0.085);
    const sample = document.createElement("canvas");
    sample.width = width;
    sample.height = height;
    const context = sample.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Unable to read Ground Glass chart pixels");
    const readSample = (image: HTMLImageElement) => {
      context.drawImage(image, x, y, width, height, 0, 0, width, height);
      return context.getImageData(0, 0, width, height).data;
    };
    const rawPixels = readSample(unprocessed);
    const filteredPixels = readSample(filtered);
    let difference = 0;
    let darkest = 255;
    let lightest = 0;
    for (let index = 0; index < rawPixels.length; index += 4) {
      const rawGreen = rawPixels[index + 1];
      darkest = Math.min(darkest, rawGreen);
      lightest = Math.max(lightest, rawGreen);
      difference += Math.abs(rawGreen - filteredPixels[index + 1]);
    }
    return {
      meanDifference: difference / (width * height),
      rawContrast: lightest - darkest,
    };
  }, [raw.toString("base64"), processed.toString("base64")]);
};

const expectRttContent = async (page: Page) => {
  const rtt = page.getByTestId("ground-glass-rtt");
  await expect(rtt).toHaveAttribute("data-rtt-camera-ok", "true", { timeout: 120_000 });
  await expect(rtt).toHaveAttribute("data-rtt-depth-available", "true");
  await expect(rtt).toHaveAttribute("data-rtt-uniforms-finite", "true");
  await expect(rtt).toHaveAttribute("data-rtt-dof-mode", "derived-planes");
  await expect(rtt).toHaveAttribute("data-rtt-raw-contentful", "true");
  await expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true");
  expect(Number(await rtt.getAttribute("data-rtt-raw-variance"))).toBeGreaterThan(4);
  expect(Number(await rtt.getAttribute("data-rtt-final-variance"))).toBeGreaterThan(4);
  expect(Number(await rtt.getAttribute("data-rtt-raw-non-background"))).toBeGreaterThan(0);
  expect(Number(await rtt.getAttribute("data-rtt-final-non-background"))).toBeGreaterThan(0);
  await expect(rtt.locator("canvas")).toBeVisible();
  expect((await rtt.locator("canvas").screenshot()).byteLength).toBeGreaterThan(5_000);
};

test("Shelf Swing card exposes free and guided modes", async ({ page }) => {
  await page.goto("/scenes");
  const card = shelfCard(page);
  await expect(card).toBeVisible();
  const thumbnail = card.locator("img");
  await expect(thumbnail).toHaveAttribute("src", /assets\/shelf-swing\.webp$/);
  await expect.poll(() => thumbnail.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(card.getByRole("link", { name: "Open Scene" })).toHaveAttribute(
    "href",
    "/simulator/free/shelf-swing",
  );
  await expect(card.getByRole("link", { name: "Start Guided Task" })).toHaveAttribute(
    "href",
    "/simulator/guided/shelf-swing/swing-01",
  );
  await expect(card.getByText("In development")).toHaveCount(0);

  await card.getByRole("link", { name: "Open Scene" }).click();
  await expect(page).toHaveURL(/\/simulator\/free\/shelf-swing$/);
});

test("Shelf Swing routes reject mismatched and free-mode task IDs", async ({ page }) => {
  await page.goto("/simulator/guided/shelf-swing/tilt-01");
  await expect(page).toHaveURL(/\/scenes$/);
  await expect(page.getByText("Align the tabletop plane of sharp focus")).toHaveCount(0);

  await page.goto("/simulator/free/shelf-swing/swing-01");
  await expect(page).toHaveURL(/\/scenes$/);
  await expect(page.getByText("Align the diagonal plane of sharp focus")).toHaveCount(0);

  await page.goto("/simulator/guided/shelf-swing/swing-01");
  await expect(page).toHaveURL(/\/simulator\/guided\/shelf-swing\/swing-01$/);
  await openLearningDrawer(page);
  await expect(page.getByText("Align the diagonal plane of sharp focus")).toBeVisible();
});

test("Shelf Swing free and guided workflows stay accessible without console errors", async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleProblems: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (isKnownFiberClockDeprecation(message)) return;
    if (message.type() === "error" || message.type() === "warning") {
      if (!isAllowedEnvironmentConsoleMessage(message.text())) {
        consoleProblems.push(message.text());
      }
    }
  });

  await page.goto("/simulator/free/shelf-swing");
  for (const label of ["Rise", "Tilt", "Swing", "Focus distance"]) {
    await expect(page.getByLabel(label)).toBeEnabled();
  }

  await page.goto("/simulator/guided/shelf-swing/swing-01");
  await expect(page.getByLabel("Rise")).toBeDisabled();
  await expect(page.getByLabel("Tilt")).toBeDisabled();
  await expect(page.getByLabel("Rise").locator("..")).toContainText("Disabled for this guided task");
  await expect(page.getByLabel("Tilt").locator("..")).toContainText("Disabled for this guided task");
  await expect(page.getByRole("region", { name: "Guided lesson progress" })).toHaveCount(0);

  const overlayTrigger = page.getByRole("button", { name: "View overlays" }).first();
  await overlayTrigger.click();
  const focusPlaneToggle = page.getByRole("button", { name: /focus plane/i }).first();
  await expect(focusPlaneToggle).toHaveAttribute("aria-pressed", /true|false/);
  await expect(page.getByRole("button", { name: "Expand 2D Geometry" })).toBeVisible();
  await openLearningDrawer(page);
  await expect(page.getByText("Align the diagonal plane of sharp focus", { exact: true })).toBeVisible();

  expect(pageErrors, `Uncaught page errors: ${pageErrors.join("\n")}`).toEqual([]);
  expect(consoleProblems, `Console errors/warnings: ${consoleProblems.join("\n")}`).toEqual([]);
});

test("Shelf Swing free scene uses canonical R3F and contentful RTT rendering", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/simulator/free/shelf-swing?rttDiagnostics=1");

  await expect(page.getByRole("heading", { name: "3D Scene", level: 2 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ground Glass", level: 2 })).toBeVisible();
  await expect(page.getByTestId("scene-canvas")).toHaveAttribute(
    "data-scene-subject-id",
    "shelf-swing",
  );
  await expect(page.getByText(/WebGL is unavailable/)).toHaveCount(0);
  await expect(page.getByTestId("ground-glass-rtt")).toHaveCount(1);
  await expectRttContent(page);
});

test("Shelf Swing physical focus becomes near-sharp and approaches the Raw RTT control", async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/simulator/free/shelf-swing?seed=0&sv=1&rttDiagnostics=1");
  await page.getByLabel("Render quality").selectOption("standard");
  await page.getByRole("radio", { name: "Raw Ground Glass", exact: true }).check();
  await page.getByRole("radiogroup", { name: "Aperture" }).getByRole("radio", { name: "f/11" }).check();
  await expectRttContent(page);
  const rtt = page.getByTestId("ground-glass-rtt");

  let previous = await rtt.getAttribute("data-frame-request-id");
  await setRangeDirect(page, "Swing", -3.961086726);
  await setRangeDirect(page, "Focus distance", 2000);
  await waitForRttUpdate(rtt, previous);
  await expect.poll(async () => Object.values(await readSharpness(page)).every((score) => score >= 80)).toBe(false);
  const wrongFocus = await readSharpness(page);
  const wrongChart = await readMiddleChartDifference(page);

  previous = await rtt.getAttribute("data-frame-request-id");
  await setRangeDirect(page, "Focus distance", 3397.409);
  await waitForRttUpdate(rtt, previous);
  await expect.poll(async () => Object.values(await readSharpness(page)).every((score) => score >= 80)).toBe(true);
  const calibrated = await readSharpness(page);
  await expectRttContent(page);
  const calibratedChart = await readMiddleChartDifference(page);
  expect(Math.min(...Object.values(calibrated))).toBeGreaterThan(
    Math.max(...Object.values(wrongFocus)),
  );
  await testInfo.attach("middle-chart-raw-comparison.json", {
    body: JSON.stringify({ wrongChart, calibratedChart }, null, 2),
    contentType: "application/json",
  });
  expect(wrongChart.rawContrast).toBeGreaterThan(40);
  expect(calibratedChart.rawContrast).toBeGreaterThan(40);
  expect(calibratedChart.meanDifference).toBeLessThan(wrongChart.meanDifference);

  previous = await rtt.getAttribute("data-frame-request-id");
  await setRangeDirect(page, "Swing", 3.802);
  await waitForRttUpdate(rtt, previous);
  await expect.poll(async () => Object.values(await readSharpness(page)).every((score) => score >= 80)).toBe(false);
  const opposite = await readSharpness(page);
  expect(Math.min(opposite["shelf-front"], opposite["shelf-back"])).toBeLessThan(
    Math.min(calibrated["shelf-front"], calibrated["shelf-back"]),
  );
  await expectRttContent(page);
});

test("Shelf Swing Ground Glass zoom, pan, reset, orientation, and quality stay live", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/simulator/free/shelf-swing?rttDiagnostics=1");
  await expectRttContent(page);
  const viewport = page.getByLabel("GroundGlassViewport");
  const stage = viewport.locator('[data-zoomed]');
  const layer = viewport.getByTestId("ground-glass-image-layer");

  await clickStageAt(page, stage, 0.25, 0.25);
  await expect(stage).toHaveAttribute("data-zoomed", "true");
  // RTT scenes keep the CSS image at identity and crop the physical render target.
  await expect(stage).toHaveAttribute("data-focus-loupe-scale", "4");
  await expect(stage).toHaveAttribute("data-presentation-css-scale", "1");
  await expect(stage).toHaveAttribute("data-scale", "1");
  await expect
    .poll(async () => Number(await stage.getAttribute("data-focus-loupe-window-width")))
    .toBeCloseTo(0.25, 2);
  const zoomedPan = {
    x: await stage.getAttribute("data-inspection-pan-x"),
    y: await stage.getAttribute("data-inspection-pan-y"),
  };

  const bounds = await readFreshElementBounds(stage);
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 45, bounds.y + bounds.height / 2 + 30, { steps: 4 });
  await page.mouse.up();
  const panned = {
    x: await stage.getAttribute("data-inspection-pan-x"),
    y: await stage.getAttribute("data-inspection-pan-y"),
  };
  expect(panned.x !== zoomedPan.x || panned.y !== zoomedPan.y).toBe(true);

  await viewport.getByRole("button", { name: "Reset Ground Glass view" }).click();
  await expect(stage).toHaveAttribute("data-zoomed", "false");
  expect(await readStageTransform(layer)).toEqual({
    translateX: 0,
    translateY: 0,
    scaleX: 1,
    scaleY: 1,
  });

  await page.getByText("Upright Assist").click();
  await expectRttContent(page);
  await page.getByText("Raw Ground Glass").click();
  await expectRttContent(page);
  await page.getByLabel("Render quality").selectOption("low");
  await expectRttContent(page);
  await page.getByLabel("Render quality").selectOption("high");
  await expectRttContent(page);
});

test("Shelf Swing guided task teaches negative swing and restores its initial state", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/scenes");
  await shelfCard(page).getByRole("link", { name: "Start Guided Task" }).click();
  await expect(page).toHaveURL(/\/simulator\/guided\/shelf-swing\/swing-01$/);
  await openPinnedLearningDrawer(page);
  await expect(
    page.getByText("Align the diagonal plane of sharp focus"),
  ).toBeVisible();
  await expect(
    page.getByText(/Use negative Front Swing and Focus to align the plane of sharp focus/),
  ).toBeVisible();
  await page.getByLabel("Render quality").selectOption("low");

  await expect(page.getByLabel("Rise")).toBeDisabled();
  await expect(page.getByLabel("Tilt")).toBeDisabled();
  await expect(page.getByLabel("Swing")).toBeEnabled();
  await expect(page.getByLabel("Focus distance")).toBeEnabled();
  await expect(page.getByLabel("Swing")).toHaveAttribute("step", "0.1");
  await expect(page.getByLabel("Focus distance")).toHaveAttribute("step", "10");
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toBeEnabled();
  await expect(page.getByLabel("Swing")).toHaveValue("0");
  await expect(page.getByLabel("Focus distance")).toHaveValue("3800");
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toHaveAttribute("data-selected-aperture", "11");
  await expectLearningFeedbackNotCompleted(page);

  await setStepRangeInput(page, "Swing", 3.8);
  await setStepRangeInput(page, "Focus distance", 3410);
  await expectLearningFeedbackNotCompleted(page);
  const feedback = await openLearningFeedback(page);
  await expect(feedback).toContainText(/Use negative Front Swing near -4\.0°/);

  await setStepRangeInput(page, "Swing", -3.8);
  await expect
    .poll(async () => Object.values(await readSharpness(page)).every((score) => score >= 80))
    .toBe(true);
  await expectLearningFeedbackCompleted(page);
  await expect(feedback.getByRole("heading", { name: "Task completed" })).toBeVisible();
  await expect(feedback).toContainText("Negative Front Swing rotated the plane of sharp focus");
  await page.getByRole("radiogroup", { name: "Aperture" }).getByRole("radio", { name: "f/22" }).check();
  await expect(feedback.getByRole("heading", { name: "Task completed" })).toBeVisible();
  await page.getByRole("radiogroup", { name: "Aperture" }).getByRole("radio", { name: "f/11" }).check();
  await getLearningOverlay(page).getByRole("button", { name: "Task", exact: true }).click();

  await page.getByRole("button", { name: "Restart task" }).click();
  await expect(page.getByLabel("Swing")).toHaveValue("0");
  await expect(page.getByLabel("Focus distance")).toHaveValue("3800");
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toHaveAttribute("data-selected-aperture", "11");
  await expectLearningFeedbackNotCompleted(page);
  const resetFeedback = await openLearningFeedback(page);
  await expect(resetFeedback.getByRole("heading", { name: "Task completed" })).not.toBeVisible();
});

test("Shelf Swing geometry limits projected depth planes to the movement-relevant Top view", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/simulator/free/shelf-swing");
  await setStepRangeInput(page, "Swing", -3.8);
  await setStepRangeInput(page, "Focus distance", 3410);

  const trigger = page.getByRole("button", { name: "Expand 2D Geometry" });
  await trigger.click();
  await page.getByRole("button", { name: "Side", exact: true }).click();
  const side = page.getByTestId("geometry-svg-side");
  for (const locator of [
    side.getByTestId("plane-line-focus"),
    side.locator('line[aria-label="nearDof plane"]'),
    side.locator('line[aria-label="farDof plane"]'),
    side.getByTestId("dof-region"),
  ]) {
    await expect(locator).toHaveCount(0);
  }
  for (const testId of ["physical-film-segment", "physical-lens-segment"]) {
    await expect(side.getByTestId(testId)).toHaveCount(1);
  }
  for (const testId of [
    "geometry-target-shelf-front",
    "geometry-target-shelf-middle",
    "geometry-target-shelf-back",
  ]) {
    await expect(side.getByTestId(testId)).toBeVisible();
  }

  await page.getByRole("button", { name: "Top", exact: true }).click();
  const top = page.getByTestId("geometry-svg-top");
  for (const locator of [
    top.getByTestId("plane-line-focus"),
    top.locator('line[aria-label="nearDof plane"]'),
    top.locator('line[aria-label="farDof plane"]'),
    top.getByTestId("dof-region"),
  ]) {
    await expect(locator).toBeVisible();
  }

  await page.getByRole("button", { name: "Restore 2D Geometry" }).click();
  await expect(page.locator("section.geometry-viewport")).toHaveCount(1);
  await expect(trigger).toBeFocused();
});

test("Shelf Swing solved geometry and RTT remain coherent at the public solution", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/simulator/guided/shelf-swing/swing-01?rttDiagnostics=1");
  await setStepRangeInput(page, "Swing", -4);
  await setStepRangeInput(page, "Focus distance", 3400);
  await expectLearningFeedbackCompleted(page);
  const feedback = await openLearningFeedback(page);
  await expect(feedback.getByRole("heading", { name: "Task completed" })).toBeVisible();
  await expectRttContent(page);

  const sceneCanvas = page.getByTestId("scene-canvas");
  for (const attribute of [
    "data-focus-overlay-vertices",
    "data-near-dof-overlay-vertices",
    "data-far-dof-overlay-vertices",
  ]) {
    await expect.poll(async () => Number(await sceneCanvas.getAttribute(attribute))).toBeGreaterThanOrEqual(4);
  }

  await page.getByRole("button", { name: "Expand 2D Geometry" }).click();
  const calibratedTop = page.getByTestId("geometry-svg-top");
  await expectGuideLabelClearOfMiddleTarget(calibratedTop);
  const subjectLine = calibratedTop.getByTestId("shelf-swing-subject-trace").locator("line");
  const focusLine = calibratedTop.getByTestId("plane-line-focus");
  const residual = await Promise.all([subjectLine, focusLine].map(async (line) =>
    line.evaluate((element) => ({
      x1: Number(element.getAttribute("x1")),
      y1: Number(element.getAttribute("y1")),
      x2: Number(element.getAttribute("x2")),
      y2: Number(element.getAttribute("y2")),
    })),
  )).then(([subject, focus]) => {
    const a = { x: subject.x2 - subject.x1, y: subject.y2 - subject.y1 };
    const b = { x: focus.x2 - focus.x1, y: focus.y2 - focus.y1 };
    return Math.abs(a.x * b.y - a.y * b.x) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y));
  });
  // The public 0.1° / 10 mm controls quantize the continuous physical
  // calibration. The CPU regression covers the exact zero-footprint state;
  // this browser assertion protects the rounded public geometry contract.
  expect(residual).toBeLessThan(0.01);
  await expect(page.getByRole("button", { name: "Fit Construction" })).toBeEnabled();
  await page.getByRole("button", { name: "Fit Construction" }).click();
  const subjectField = page.getByTestId("subject-field-region");
  await expect(subjectField.getByTestId("shelf-swing-subject-trace")).toBeVisible();
  await expectGuideLabelClearOfMiddleTarget(subjectField.getByTestId("geometry-svg-top"));
  await expect(
    page.getByTestId("camera-construction-region").getByTestId("shelf-swing-subject-trace"),
  ).toHaveCount(0);
  for (const targetId of ["shelf-front", "shelf-middle", "shelf-back"]) {
    await expect(subjectField.getByTestId(`geometry-target-${targetId}`)).toBeVisible();
  }
  await page.getByRole("button", { name: "Fit Scene" }).click();
  await expect(page.getByTestId("geometry-svg-top")).toBeVisible();
});

test("Shelf Swing expanded Geometry keeps controls interactive and restores the normal layout", async ({ page }) => {
  test.setTimeout(120_000);
  for (const height of [768, 900]) {
    await page.setViewportSize({ width: 1024, height });
    await page.goto("/simulator/guided/shelf-swing/swing-01");

    await expect(page.getByRole("heading", { name: "3D Scene", level: 2 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ground Glass", level: 2 })).toBeVisible();
    await expect(page.getByLabel("Camera Controls")).toBeVisible();
    await expect(page.locator("[data-overlay-presentation='collapsed']").first()).toBeVisible();
    expect(
      await page.evaluate(() => ({
        main: getComputedStyle(document.querySelector(".simulator-main")!).overflowY,
        aside: getComputedStyle(document.querySelector(".simulator-aside")!).overflowY,
      })),
    ).toEqual({ main: "auto", aside: "auto" });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    ).toBe(true);

    const overlayTrigger = page.getByRole("button", { name: "View overlays" }).first();
    await expect(page.getByTestId("scene-canvas")).toBeVisible({ timeout: 60_000 });
    await overlayTrigger.click();
    const [overlayBounds, sceneBounds] = await Promise.all([
      page.locator(".scene-overlay-menu__panel").first().boundingBox(),
      page.getByTestId("scene-canvas").boundingBox(),
    ]);
    if (!overlayBounds || !sceneBounds) throw new Error("Overlay or scene bounds were unavailable");
    expect(overlayBounds.width * overlayBounds.height).toBeLessThan(
      sceneBounds.width * sceneBounds.height,
    );
    await overlayTrigger.click();

    const trigger = page.getByRole("button", { name: "Expand 2D Geometry" });
    await trigger.click();
    const geometry = page.locator("section.geometry-viewport");
    await expect(geometry).toBeVisible();
    await expect(page.getByRole("dialog", { name: "2D Geometry" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "3D Scene" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Ground Glass" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Restore 2D Geometry" })).toBeFocused();
    await expect(page.getByRole("button", { name: "Fit Scene" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Fit Construction" })).toBeVisible();
    const geometryLayout = await page.evaluate(() => {
      const main = document.querySelector<HTMLElement>(".simulator-main");
      const aside = document.querySelector<HTMLElement>(".simulator-aside");
      const card = document.querySelector<HTMLElement>(".simulator-card--expanded");
      const diagram = document.querySelector<HTMLElement>(".geometry-diagram-container");
      if (!main || !aside || !card || !diagram) throw new Error("Expanded Geometry layout is incomplete");
      const mainRect = main.getBoundingClientRect();
      const asideRect = aside.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const diagramRect = diagram.getBoundingClientRect();
      return {
        main: { left: mainRect.left, right: mainRect.right, overflowY: getComputedStyle(main).overflowY },
        aside: { left: asideRect.left, overflowY: getComputedStyle(aside).overflowY },
        card: { left: cardRect.left, right: cardRect.right, height: cardRect.height },
        diagram: { width: diagramRect.width, height: diagramRect.height },
      };
    });
    expect(geometryLayout.card.left).toBeGreaterThanOrEqual(geometryLayout.main.left - 1);
    expect(geometryLayout.card.right).toBeLessThanOrEqual(geometryLayout.main.right + 1);
    expect(geometryLayout.card.right).toBeLessThan(geometryLayout.aside.left);
    expect(geometryLayout.card.height).toBeGreaterThan(0);
    expect(geometryLayout.diagram.width).toBeGreaterThan(0);
    expect(geometryLayout.diagram.height).toBeGreaterThan(0);
    expect(geometryLayout.main.overflowY).toBe("hidden");
    expect(geometryLayout.aside.overflowY).toBe("auto");
    const swing = page.getByLabel("Swing");
    await swing.focus();
    const beforeSwing = await swing.inputValue();
    await swing.press("ArrowRight");
    await expect(swing).not.toHaveValue(beforeSwing);
    await expect(page.getByRole("region", { name: "Camera Controls" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    await page.getByRole("button", { name: "Restore 2D Geometry" }).click();
    await expect(geometry).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "3D Scene" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ground Glass" })).toBeVisible();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await page.keyboard.press("Escape");
    await expect(geometry).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
});
