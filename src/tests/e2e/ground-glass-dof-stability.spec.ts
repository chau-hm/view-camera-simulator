import { isKnownFiberClockDeprecation } from "./helpers/threeCompatibility";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { NoColorSpace, RGBAFormat, UnsignedByteType } from "three";
import { readFocusDistributionScores } from "./helpers/focusDistribution";
import { evaluateGroundGlassA1Frame, type GroundGlassA1FrameEvidence } from "./helpers/groundGlassA1Frame";
import { setRangeDirect, setRangeDirectOnGrid } from "./helpers/rangeInput";
import { setStepRangeInput } from "./helpers/stepRangeInput";
import { startGroundGlassStabilityTapServer } from "./helpers/groundGlassStabilityTap";

const isAllowedEnvironmentConsoleMessage = (message: string) =>
  /GL Driver Message .*GPU stall due to ReadPixels/.test(message);

const softwareRenderer = process.env.PLAYWRIGHT_SOFTWARE_RENDERER_STANDARD === "1";
if (softwareRenderer) test.use({ viewport: { width: 1100, height: 740 } });

const stabilitySeed = process.env.GROUND_GLASS_STABILITY_SEED ?? "284719";
const extentPolicy = process.env.GROUND_GLASS_STABILITY_EXTENT_POLICY ?? "extended";
if (extentPolicy !== "legacy" && extentPolicy !== "extended") throw new Error("Unsupported stability extent policy");
const allowedStabilitySeeds = new Set([
  "284719",
  "2326068016",
  "1308956167",
  "2216828045",
  "2706139994",
]);
if (!allowedStabilitySeeds.has(stabilitySeed)) {
  throw new Error(`Unsupported Ground Glass stability reference seed: ${stabilitySeed}`);
}
let stabilityTapServer: Awaited<ReturnType<typeof startGroundGlassStabilityTapServer>> | null = null;
test.afterEach(async () => {
  if (!stabilityTapServer) return;
  const server = stabilityTapServer;
  stabilityTapServer = null;
  await server.close();
});

type StabilityTapResult = {
  tag: string;
  request: { requestId: string; sceneId: string; channelId: string; effectiveRenderExtentPolicyIdentity?: string };
  completion: {
    request: { requestId: string; sceneId: string; channelId: string; effectiveRenderExtentPolicyIdentity?: string };
    generation: { generationId: string; channelId: string };
    frameId: string;
    requiredOperations: string;
  };
  frameId: string;
  expectedSubjectGeneration: number;
  subjectGeneration: number;
  resourceGeneration: number;
  width: number;
  height: number;
  finalWidth: number;
  finalHeight: number;
  sourceStorage: { width: number; height: number; format: number; type: number; colorSpace: string };
  finalStorage: { width: number; height: number; format: number; type: number; colorSpace: string };
  readbackTypes: { source: string; final: string };
  rasterOrigin: string;
  raw: string;
  final: string;
  preparation: {
    optics: { focalLengthMm: number; apertureFNumber: number; imageDistanceMm: number };
    film: { widthMm: number; heightMm: number };
    render: { widthPx: number; heightPx: number };
  };
  preparationFinite: boolean;
  passes: readonly string[];
  rawDebug: boolean;
  stabilityCopyThroughFault: boolean;
  acceptedUi: Record<string, string | null>;
};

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

const waitForFreshCompletedRequest = async (
  rtt: import("@playwright/test").Locator,
  previousRequestId: string | null,
) => {
  expect(previousRequestId, "a prior semantic request exists before the control transition").toBeTruthy();
  await expect.poll(async () => rtt.evaluate((element, previous) => {
    const { frameRequestId, lastCompletedRequestId, frameResultStatus } = (element as HTMLElement).dataset;
    return Boolean(frameRequestId && frameRequestId !== previous &&
      frameRequestId === lastCompletedRequestId && frameResultStatus === "completed");
  }, previousRequestId), { timeout: 60_000 }).toBe(true);
  const requestId = await rtt.getAttribute("data-frame-request-id");
  expect(requestId).toBeTruthy();
  expect(requestId).not.toBe(previousRequestId);
  expect(await rtt.getAttribute("data-last-completed-request-id")).toBe(requestId);
  await expect(rtt).toHaveAttribute("data-frame-result-status", "completed");
  return requestId!;
};

const requestStabilityTap = async (
  page: Page,
  tag: string,
  copyThroughFault = false,
): Promise<StabilityTapResult> => {
  await page.evaluate(({ tag: requestTag, copyThrough }) => {
    const target = globalThis as typeof globalThis & {
      __a0Request?: { tag: string; grid: boolean } | null;
      __a0Result?: unknown;
      __ggStabilityCopyThrough?: boolean;
    };
    target.__a0Result = null;
    target.__ggStabilityCopyThrough = copyThrough;
    target.__a0Request = { tag: requestTag, grid: false };
  }, { tag, copyThrough: copyThroughFault });
  await page.waitForFunction(() => Boolean(
    (globalThis as typeof globalThis & { __a0Result?: unknown }).__a0Result,
  ), null, { timeout: 35_000 });
  const result = await page.evaluate(() => {
    const target = globalThis as typeof globalThis & {
      __a0Request?: { tag: string; grid: boolean } | null;
      __a0Result?: Record<string, unknown> | null;
      __ggStabilityCopyThrough?: boolean;
    };
    const observed = target.__a0Result;
    if (!observed) throw new Error("The current Ground Glass stability frame was not captured");
    target.__a0Request = null;
    target.__ggStabilityCopyThrough = false;
    const rtt = document.querySelector<HTMLElement>(
      '[data-testid="ground-glass-rtt"][data-rtt-channel="default"]',
    );
    if (!rtt) throw new Error("The default Ground Glass observation host is missing");
    const acceptedUi = Object.fromEntries(
      [...rtt.attributes].filter((attribute) => attribute.name.startsWith("data-"))
        .map((attribute) => [attribute.name, attribute.value]),
    );
    const compactObservation = { ...observed };
    delete compactObservation.diagnostics;
    delete compactObservation.coc;
    delete compactObservation.depth;
    delete compactObservation.grid;
    return { ...compactObservation, acceptedUi };
  });
  return result as unknown as StabilityTapResult;
};

const toFrameEvidence = (observation: StabilityTapResult): GroundGlassA1FrameEvidence => {
  const { request, completion, finalWidth, finalHeight } = observation;
  return {
    request: {
      ...request,
      rendererGeneration: observation.acceptedUi["data-renderer-generation"] ?? "",
      subjectGeneration: observation.expectedSubjectGeneration,
    },
    completed: {
      ...completion.request,
      rendererGeneration: completion.generation.generationId,
      subjectGeneration: observation.subjectGeneration,
      frameId: completion.frameId,
      requiredOperations: completion.requiredOperations,
    },
    capture: {
      requestId: request.requestId,
      rendererGeneration: completion.generation.generationId,
      subjectGeneration: observation.subjectGeneration,
      frameId: completion.frameId,
      width: finalWidth,
      height: finalHeight,
      format: "rgba8",
      pixels: Buffer.from(observation.final, "base64"),
    },
    preparation: {
      requestId: request.requestId,
      rendererGeneration: completion.generation.generationId,
      subjectGeneration: observation.subjectGeneration,
      frameId: completion.frameId,
      focalLengthMm: observation.preparation.optics.focalLengthMm,
      apertureFNumber: observation.preparation.optics.apertureFNumber,
      imageDistanceMm: observation.preparation.optics.imageDistanceMm,
      filmWidthMm: observation.preparation.film.widthMm,
      filmHeightMm: observation.preparation.film.heightMm,
      renderWidthPx: observation.preparation.render.widthPx,
      renderHeightPx: observation.preparation.render.heightPx,
    },
    executedPasses: observation.passes,
  };
};

const evaluateStabilityObservation = (
  observation: StabilityTapResult,
  mode: "processed" | "bypass",
): string[] => {
  const issues = evaluateGroundGlassA1Frame(toFrameEvidence(observation), mode);
  const raw = Buffer.from(observation.raw, "base64");
  const final = Buffer.from(observation.final, "base64");
  const sourceStorage = observation.sourceStorage;
  const finalStorage = observation.finalStorage;
  if (
    observation.width !== observation.finalWidth || observation.height !== observation.finalHeight ||
    sourceStorage.width !== observation.width || sourceStorage.height !== observation.height ||
    finalStorage.width !== observation.finalWidth || finalStorage.height !== observation.finalHeight ||
    sourceStorage.format !== RGBAFormat || finalStorage.format !== RGBAFormat ||
    sourceStorage.type !== UnsignedByteType || finalStorage.type !== UnsignedByteType ||
    sourceStorage.colorSpace !== NoColorSpace || finalStorage.colorSpace !== NoColorSpace ||
    observation.readbackTypes.source !== "Uint8Array" || observation.readbackTypes.final !== "Uint8Array" ||
    observation.rasterOrigin !== "bottom-left" ||
    raw.length !== observation.width * observation.height * 4 ||
    final.length !== observation.finalWidth * observation.finalHeight * 4
  ) {
    issues.push("incompatible-or-incomplete-rgba8-observation");
  }
  if (
    observation.request.sceneId !== "architecture-foreground" ||
    observation.request.channelId !== "default" ||
    observation.completion.request.requestId !== observation.request.requestId ||
    observation.completion.request.sceneId !== observation.request.sceneId ||
    observation.completion.request.channelId !== observation.request.channelId ||
    observation.acceptedUi["data-frame-request-id"] !== observation.request.requestId ||
    observation.acceptedUi["data-last-completed-request-id"] !== observation.request.requestId ||
    observation.acceptedUi["data-frame-result-status"] !== "completed" ||
    observation.acceptedUi["data-frame-scene-id"] !== "architecture-foreground" ||
    observation.acceptedUi["data-frame-channel-id"] !== "default" ||
    observation.expectedSubjectGeneration !== observation.subjectGeneration ||
    Number(observation.acceptedUi["data-rtt-resource-generation"]) !== observation.resourceGeneration ||
    observation.frameId !== observation.completion.frameId
  ) {
    issues.push("application-host-frame-identity-mismatch");
  }
  if (observation.acceptedUi["data-rtt-render-extent-policy"] !== extentPolicy ||
      observation.request.effectiveRenderExtentPolicyIdentity !== observation.completion.request.effectiveRenderExtentPolicyIdentity ||
      (extentPolicy === "legacy" && observation.request.effectiveRenderExtentPolicyIdentity !== undefined) ||
      (extentPolicy === "extended" && (!observation.request.effectiveRenderExtentPolicyIdentity ||
        JSON.parse(observation.request.effectiveRenderExtentPolicyIdentity)[2] !== "extended"))) {
    issues.push("effective-extent-policy-mismatch");
  }
  if (observation.preparationFinite !== true) issues.push("nonfinite-optical-preparation");
  const hasOpaquePixels = (pixels: Buffer) => {
    if (pixels.length % 4 !== 0) return false;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 255) return false;
    return true;
  };
  const hasNonuniformRgb = (pixels: Buffer) => {
    if (pixels.length < 8) return false;
    for (let i = 4; i < pixels.length; i += 4) {
      if (pixels[i] !== pixels[0] || pixels[i + 1] !== pixels[1] || pixels[i + 2] !== pixels[2]) return true;
    }
    return false;
  };
  if (!hasOpaquePixels(raw) || !hasNonuniformRgb(raw)) issues.push("invalid-or-blank-source-pixels");
  if (!hasOpaquePixels(final) || !hasNonuniformRgb(final)) issues.push("invalid-or-blank-final-pixels");
  if (mode === "processed" && raw.equals(final)) issues.push("unexpected-source-copy-through");
  if (observation.rawDebug !== (mode === "bypass")) issues.push("unexpected-raw-bypass-mode");
  return issues;
};

const attachPixelObservation = async (
  testInfo: TestInfo,
  observation: StabilityTapResult,
  mode: "processed" | "bypass",
) => {
  const source = Buffer.from(observation.raw, "base64");
  const final = Buffer.from(observation.final, "base64");
  const digest = (pixels: Buffer) => createHash("sha256").update(pixels).digest("hex");
  const baseName = observation.tag.replace(/[^a-zA-Z0-9_-]/g, "_");
  await Promise.all([
    testInfo.attach(`${baseName}-source.rgba.gz`, {
      body: gzipSync(source),
      contentType: "application/gzip",
    }),
    testInfo.attach(`${baseName}-final.rgba.gz`, {
      body: gzipSync(final),
      contentType: "application/gzip",
    }),
    testInfo.attach(`${baseName}.json`, {
      body: Buffer.from(JSON.stringify({
        tag: observation.tag,
        seed: stabilitySeed,
        mode,
        request: observation.request,
        completion: observation.completion,
        frameId: observation.frameId,
        expectedSubjectGeneration: observation.expectedSubjectGeneration,
        subjectGeneration: observation.subjectGeneration,
        resourceGeneration: observation.resourceGeneration,
        sourceStorage: observation.sourceStorage,
        finalStorage: observation.finalStorage,
        readbackTypes: observation.readbackTypes,
        rasterOrigin: observation.rasterOrigin,
        sourceSha256: digest(source),
        finalSha256: digest(final),
        sourceEqualsFinal: source.equals(final),
        preparation: observation.preparation,
        preparationFinite: observation.preparationFinite,
        executedPasses: observation.passes,
        rawDebug: observation.rawDebug,
        stabilityCopyThroughFault: observation.stabilityCopyThroughFault,
        acceptedUi: observation.acceptedUi,
      }, null, 2) + "\n"),
      contentType: "application/json",
    }),
  ]);
};

test("Architecture + Foreground DOF regression stays finite across Raw RTT toggles", async ({ page }, testInfo) => {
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

  stabilityTapServer = await startGroundGlassStabilityTapServer();
  await page.goto(`${stabilityTapServer.baseUrl}/simulator/free/architecture-foreground?rttDiagnostics=1&seed=${stabilitySeed}&sv=1${extentPolicy === "legacy" ? "&a2Extent=legacy" : ""}`);
  await selectSoftwareRendererQuality(page);
  const setMovement = softwareRenderer ? setRangeDirectOnGrid : setStepRangeInput;
  await setMovement(page, "Rise", 20);
  await setMovement(page, "Tilt", 6.6);
  await page.getByRole("radiogroup", { name: "Aperture" }).getByRole("radio", { name: "f/11" }).check();
  const focus = page.getByLabel("Focus distance");
  if (await focus.inputValue() === "7750") await setRangeDirect(page, "Focus distance", 7740);
  const previousFocusRequest = await page.getByTestId("ground-glass-rtt").getAttribute("data-frame-request-id");
  await setRangeDirect(page, "Focus distance", 7750);
  await expect(focus).toHaveValue("7750");

  const rtt = page.getByTestId("ground-glass-rtt");
  await expect(rtt).toHaveAttribute("data-rtt-scene-id", "architecture-foreground");
  const acceptedOpticalRequest = await waitForFreshCompletedRequest(rtt, previousFocusRequest);
  const variation = page.getByTestId("scene-variation-controls");
  await expect(variation).toHaveAttribute("data-active-seed", stabilitySeed);
  await expect(variation).toHaveAttribute("data-active-schema", "1");
  await expect(rtt).toHaveAttribute("data-rtt-uniforms-finite", "true", { timeout: 60_000 });
  await expect(rtt).toHaveAttribute("data-rtt-raw-contentful", "true", { timeout: 60_000 });
  await expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true", { timeout: 60_000 });
  await expectFiniteFocusDiagnostics(page);
  const rawToggle = page.getByLabel("Raw RTT — bypass DOF");
  await expect(rawToggle).not.toBeChecked();

  const rawVariance = await numericAttribute(rtt, "data-rtt-raw-variance");
  const processedVariance = await numericAttribute(rtt, "data-rtt-final-variance");
  expect(Number.isFinite(rawVariance)).toBe(true);
  expect(Number.isFinite(processedVariance)).toBe(true);
  expect(rawVariance).toBeGreaterThan(4);
  expect(processedVariance).toBeGreaterThan(4);
  const initialProcessed = await requestStabilityTap(page, `seed-${stabilitySeed}-processed-initial`);
  await attachPixelObservation(testInfo, initialProcessed, "processed");
  expect(initialProcessed.request.requestId).toBe(acceptedOpticalRequest);
  expect(initialProcessed.stabilityCopyThroughFault).toBe(false);
  expect(evaluateStabilityObservation(initialProcessed, "processed"), "processed frame is current, populated, compatible RGBA8, and not source copy-through")
    .toEqual([]);
  if (extentPolicy === "extended") {
    const wrongPolicy = {
      ...initialProcessed,
      completion: {
        ...initialProcessed.completion,
        request: { ...initialProcessed.completion.request, effectiveRenderExtentPolicyIdentity: "wrong-policy" },
      },
    };
    expect(evaluateStabilityObservation(wrongPolicy, "processed")).toContain("effective-extent-policy-mismatch");
  }
  const initialFrameEvidence = toFrameEvidence(initialProcessed);
  const staleFrame = {
    ...initialFrameEvidence,
    request: { ...initialFrameEvidence.request, requestId: `${initialProcessed.request.requestId}-stale` },
  };
  expect(evaluateGroundGlassA1Frame(staleFrame, "processed")).toContain("incomplete-current-frame");
  const staleObservation = {
    ...initialProcessed,
    request: { ...initialProcessed.request, requestId: `${initialProcessed.request.requestId}-stale` },
  };
  expect(evaluateStabilityObservation(staleObservation, "processed"))
    .toContain("application-host-frame-identity-mismatch");
  const blankFrame = {
    ...initialFrameEvidence,
    capture: {
      ...initialFrameEvidence.capture,
      pixels: Buffer.alloc(initialFrameEvidence.capture.pixels.length),
    },
  };
  expect(evaluateGroundGlassA1Frame(blankFrame, "processed")).toContain("uniform-buffer");
  const blankObservation = {
    ...initialProcessed,
    final: Buffer.alloc(Buffer.from(initialProcessed.final, "base64").length).toString("base64"),
  };
  expect(evaluateStabilityObservation(blankObservation, "processed")).toContain("invalid-or-blank-final-pixels");

  const toggleEvidence: Array<{
    mode: "processed" | "bypass";
    tag: string;
    variance: number;
    issues: string[];
    sourceEqualsFinal: boolean;
  }> = [];
  for (const [toggleIndex, rawEnabled] of [true, false, true, false].entries()) {
    const previousRequestId = await rtt.getAttribute("data-frame-request-id");
    if (rawEnabled) {
      await rawToggle.check();
    } else {
      await rawToggle.uncheck();
    }
    await expect(rawToggle).toBeChecked({ checked: rawEnabled });
    const completedRequestId = await waitForFreshCompletedRequest(rtt, previousRequestId);
    await expect(rtt).toHaveAttribute("data-rtt-scene-id", "architecture-foreground");
    await expect(rtt).toHaveAttribute("data-rtt-uniforms-finite", "true", { timeout: 60_000 });
    await expect(rtt).toHaveAttribute("data-rtt-raw-contentful", "true", { timeout: 60_000 });
    await expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true", { timeout: 60_000 });
    await expectFiniteFocusDiagnostics(page);
    const currentVariance = await numericAttribute(rtt, "data-rtt-final-variance");
    expect(Number.isFinite(currentVariance)).toBe(true);
    expect(currentVariance).toBeGreaterThan(4);

    const mode = rawEnabled ? "bypass" : "processed";
    // Toggle 2 runs an actual GPU texture copy from this frame's sharp source
    // target into the processed target. The exact same pixel comparator must
    // reject that rendered output while the subsequent restored candidate passes.
    const copyThroughFault = toggleIndex === 1;
    const observation = await requestStabilityTap(
      page,
      `seed-${stabilitySeed}-toggle-${toggleIndex + 1}-${mode}${copyThroughFault ? "-copy-through-fault" : ""}`,
      copyThroughFault,
    );
    await attachPixelObservation(testInfo, observation, mode);
    expect(observation.request.requestId).toBe(completedRequestId);
    const issues = evaluateStabilityObservation(observation, mode);
    const sourceEqualsFinal = Buffer.from(observation.raw, "base64")
      .equals(Buffer.from(observation.final, "base64"));
    if (copyThroughFault) {
      expect(observation.stabilityCopyThroughFault).toBe(true);
      expect(sourceEqualsFinal, "the GPU source-copy fault produces an exact source/final copy").toBe(true);
      expect(issues).toEqual(["unexpected-source-copy-through"]);
    } else {
      expect(observation.stabilityCopyThroughFault).toBe(false);
      expect(issues, `${mode} observation must satisfy the application frame contract`).toEqual([]);
    }
    if (rawEnabled) {
      expect(evaluateGroundGlassA1Frame(toFrameEvidence(observation), "processed"))
        .toContain("unexpected-pass-execution");
    }
    toggleEvidence.push({ mode, tag: observation.tag, variance: currentVariance, issues, sourceEqualsFinal });
  }

  await expect(page.getByLabel("Rise")).toHaveValue("20");
  await expect(page.getByLabel("Tilt")).toHaveValue("6.6");
  await expect(page.getByLabel("Focus distance")).toHaveValue("7750");
  await expect(page.getByRole("radiogroup", { name: "Aperture" })).toHaveAttribute("data-selected-aperture", "11");
  console.info("Ground Glass seeded stability evidence", JSON.stringify({
    seed: stabilitySeed,
    requestId: acceptedOpticalRequest,
    rawVariance,
    processedVariance,
    descriptiveVarianceRatio: processedVariance / rawVariance,
    initialProcessedCopyThrough: false,
    toggles: toggleEvidence,
  }));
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
  await timed("route", () => page.goto(`/simulator/free/architecture-foreground?rttDiagnostics=1&seed=${stabilitySeed}&sv=1${extentPolicy === "legacy" ? "&a2Extent=legacy" : ""}`));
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
  const variation = page.getByTestId("scene-variation-controls");
  await expect(variation).toHaveAttribute("data-active-seed", stabilitySeed);
  await expect(variation).toHaveAttribute("data-active-schema", "1");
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
    await expect(rtt).toHaveAttribute("data-rtt-render-extent-policy", extentPolicy);
    await timed("contentful", () => expect(rtt).toHaveAttribute("data-rtt-final-contentful", "true", { timeout: 60_000 }));
    await timed("focus-diagnostics", () => expectFiniteFocusDiagnostics(page));
    expect(Number.isFinite(await numericAttribute(rtt, "data-rtt-final-variance"))).toBe(true);
    previousCheckpoint = checkpoint;
  }
});
