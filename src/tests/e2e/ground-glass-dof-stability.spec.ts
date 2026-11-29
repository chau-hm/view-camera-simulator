import { isKnownFiberClockDeprecation } from "./helpers/threeCompatibility";
import { expect, test, type Page } from "@playwright/test";
import { readFocusDistributionScores } from "./helpers/focusDistribution";
import { setRangeDirect, setRangeDirectOnGrid } from "./helpers/rangeInput";
import { setStepRangeInput } from "./helpers/stepRangeInput";

const isAllowedEnvironmentConsoleMessage = (message: string) =>
  /GL Driver Message .*GPU stall due to ReadPixels/.test(message);

const softwareRenderer = process.env.PLAYWRIGHT_SOFTWARE_RENDERER_STANDARD === "1";
if (softwareRenderer) test.use({ viewport: { width: 1100, height: 740 } });

const selectSoftwareRendererQuality = async (page: Page) => {
  if (softwareRenderer) {
    await page.getByRole("combobox", { name: "Render quality", exact: true }).selectOption("standard");
  }
};

const numericAttribute = async (
  locator: import("@playwright/test").Locator,
  name: string,
) => Number(await locator.getAttribute(name));

const expectFiniteFocusDiagnostics = async (
  page: import("@playwright/test").Page,
) => {
  const scores = await readFocusDistributionScores(page, [
    "foreground-near",
    "foreground-middle",
    "building-base",
    "building-middle",
  ]);
  for (const [targetId, value] of Object.entries(scores)) {
    expect(Number.isFinite(value), `${targetId} sharpness must be finite`).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(100);
  }
  await expect(page.locator("body")).not.toContainText(/NaN%|(?:^|\D)[+-]?Infinity(?:%|\D|$)/);
};

test("Architecture + Foreground DOF regression stays finite across Raw RTT toggles", async ({ page }) => {
  test.setTimeout(softwareRenderer ? 360_000 : 120_000);
  const pageErrors: string[] = [];
  const consoleProblems: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (isKnownFiberClockDeprecation(message)) return;
    if (
      (message.type() === "error" || message.type() === "warning") &&
      !isAllowedEnvironmentConsoleMessage(message.text())
    ) {
      consoleProblems.push(message.text());
    }
  });

  await page.goto("/simulator/free/architecture-foreground?rttDiagnostics=1");
  await selectSoftwareRendererQuality(page);
  const setMovement = softwareRenderer ? setRangeDirectOnGrid : setStepRangeInput;
  await setMovement(page, "Rise", 20);
  await setMovement(page, "Tilt", 6.6);
  await setRangeDirect(page, "Focus distance", 7750);
  await expect(page.getByLabel("Focus distance")).toHaveValue("7750");
  await page.getByRole("radiogroup", { name: "Aperture" }).getByRole("radio", { name: "f/11" }).check();

  const rtt = page.getByTestId("ground-glass-rtt");
  await expect(rtt).toHaveAttribute("data-rtt-scene-id", "architecture-foreground");
  await expect(rtt).toHaveAttribute("data-rtt-uniforms-finite", "true", { timeout: 60_000 });
  await expect(rtt).toHaveAttribute("data-rtt-raw-contentful", "true", { timeout: 60_000 });
  await expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true", { timeout: 60_000 });
  await expectFiniteFocusDiagnostics(page);

  const rawVariance = await numericAttribute(rtt, "data-rtt-raw-variance");
  const processedVariance = await numericAttribute(rtt, "data-rtt-final-variance");
  expect(Number.isFinite(rawVariance)).toBe(true);
  expect(Number.isFinite(processedVariance)).toBe(true);
  expect(rawVariance).toBeGreaterThan(4);
  expect(processedVariance).toBeGreaterThan(4);
  expect(processedVariance).toBeGreaterThan(rawVariance * 0.5);

  const rawToggle = page.getByLabel("Raw RTT — bypass DOF");
  for (const rawEnabled of [true, false, true, false]) {
    if (rawEnabled) {
      await rawToggle.check();
    } else {
      await rawToggle.uncheck();
    }
    await expect(rawToggle).toBeChecked({ checked: rawEnabled });
    await expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true", { timeout: 60_000 });
    await expectFiniteFocusDiagnostics(page);
    const currentVariance = await numericAttribute(rtt, "data-rtt-final-variance");
    expect(Number.isFinite(currentVariance)).toBe(true);
    expect(currentVariance).toBeGreaterThan(4);
  }

  await expect(page.getByLabel("Rise")).toHaveValue("20");
  await expect(page.getByLabel("Tilt")).toHaveValue("6.6");
  await expect(page.getByLabel("Focus distance")).toHaveValue("7750");
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toHaveAttribute("data-selected-aperture", "11");
  expect(pageErrors, `Uncaught page errors: ${pageErrors.join("\n")}`).toEqual([]);
  expect(consoleProblems, `Console errors/warnings: ${consoleProblems.join("\n")}`).toEqual([]);
});

test("Architecture + Foreground DOF remains finite through a transition sequence", async ({ page }) => {
  test.setTimeout(softwareRenderer ? 360_000 : 120_000);
  const timed = async (label: string, action: () => Promise<unknown>) => {
    const start = Date.now();
    try {
      await action();
    } finally {
      console.info(`Ground Glass transition ${label}: ${Date.now() - start} ms`);
    }
  };
  await timed("route", () => page.goto("/simulator/free/architecture-foreground?rttDiagnostics=1"));
  await selectSoftwareRendererQuality(page);
  const rtt = page.getByTestId("ground-glass-rtt");
  const checkpoints = [
    { tilt: 2, focus: 6830, aperture: "11" },
    { tilt: 6, focus: 6830, aperture: "11" },
    { tilt: 6.6, focus: 7750, aperture: "11" },
    { tilt: 6.6, focus: 7750, aperture: "22" },
    { tilt: 6.6, focus: 7750, aperture: "11" },
    { tilt: 2, focus: 6830, aperture: "11" },
  ];

  await timed("rise", () => setRangeDirectOnGrid(page, "Rise", 20));
  await expect(page.getByLabel("Rise")).toHaveValue("20");
  await expect(rtt).toHaveAttribute("data-frame-result-status", "completed", { timeout: 60_000 });
  let previousCheckpoint: (typeof checkpoints)[number] | undefined;
  for (const checkpoint of checkpoints) {
    const previousRequest = await rtt.getAttribute("data-frame-request-id");
    expect(previousRequest).toBeTruthy();
    console.info("Ground Glass transition checkpoint", JSON.stringify(checkpoint));
    if (!previousCheckpoint || checkpoint.tilt !== previousCheckpoint.tilt) {
      await timed("tilt", () => setRangeDirectOnGrid(page, "Tilt", checkpoint.tilt));
    } else {
      await expect(page.getByLabel("Tilt")).toHaveValue(String(checkpoint.tilt));
    }
    if (!previousCheckpoint || checkpoint.focus !== previousCheckpoint.focus) {
      await timed("focus", () => setRangeDirectOnGrid(page, "Focus distance", checkpoint.focus));
    } else {
      await expect(page.getByLabel("Focus distance")).toHaveValue(String(checkpoint.focus));
    }
    const aperture = page.getByRole("radiogroup", { name: "Aperture" })
      .getByRole("radio", { name: `f/${checkpoint.aperture}` });
    await timed("aperture", () => aperture.check());
    await expect(aperture).toBeChecked();
    await timed("current-frame", () => expect.poll(async () => rtt.evaluate((element, previous) => {
      const { frameRequestId, lastCompletedRequestId, frameResultStatus } = (element as HTMLElement).dataset;
      return Boolean(frameRequestId && frameRequestId !== previous &&
        frameRequestId === lastCompletedRequestId && frameResultStatus === "completed");
    }, previousRequest), { timeout: 60_000 }).toBe(true));
    await timed("contentful", () => expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true", { timeout: 60_000 }));
    await timed("focus-diagnostics", () => expectFiniteFocusDiagnostics(page));
    expect(Number.isFinite(await numericAttribute(rtt, "data-rtt-final-variance"))).toBe(true);
    previousCheckpoint = checkpoint;
  }
});
