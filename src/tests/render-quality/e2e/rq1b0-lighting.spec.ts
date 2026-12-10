import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chromium, expect, test, type Page, type TestInfo } from "@playwright/test";
import { REVISION } from "three";
import { directContribution, fixtureVersion, throughputCamera, throughputFixture, throughputRegion } from "../lighting/fixtures";
import { parseRun, referenceCanvas, validateRunArtifacts, type RunManifest } from "../lighting/manifest";

import { validateF06Resolution } from "../lighting/f06Resolution";

const fixturePath = "/src/tests/render-quality/lighting/index.html";
const direct = "direct-illumination-calibration";
const contact = "occlusion-contact-shadows";
const capabilities = [
  { metric: "scene-linear-rgb", status: "NOT_VERIFIED", reason: "Display readback provides no qualification of scene-linear acquisition." },
  { metric: "gpu-execution-ms", status: "UNSUPPORTED", reason: "This pilot has no qualified timer capture." },
] as const;

function pngBytes(dataUrl: string): Buffer {
  const prefix = "data:image/png;base64,";
  if (!dataUrl.startsWith(prefix)) throw new Error("Missing PNG from the acquired frame");
  return Buffer.from(dataUrl.slice(prefix.length), "base64");
}

async function retain(
  page: Page,
  attempt: TestInfo,
  png: Buffer,
  hardware: string,
  input: Omit<RunManifest, "schemaVersion" | "sourceCommit" | "sourceDirty" | "runId" | "environment" | "artifacts" | "visualEvidence">,
) {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const runId = randomUUID();
  const canvas = referenceCanvas(runId, png);
  const manifest: RunManifest = {
    ...input,
    schemaVersion: 2,
    sourceCommit: git("rev-parse", "HEAD"),
    sourceDirty: Boolean(git("status", "--porcelain")),
    runId,
    environment: {
      ...await page.evaluate(() => ({ browser: navigator.userAgent, platform: navigator.platform })),
      hardware,
    },
    artifacts: [canvas],
    visualEvidence: "captured",
  };
  const name = `rq1a-${runId}-manifest`;
  await attempt.attach(canvas.attachment, { body: png, contentType: canvas.contentType });
  await attempt.attach(name, { body: JSON.stringify(manifest), contentType: "application/json" });
  const serialized = attempt.attachments.find((entry) => entry.name === name)?.body;
  if (!serialized) throw new Error("Expected attempt-local manifest");
  const reloaded = parseRun(serialized.toString("utf8"));
  expect(reloaded).toEqual(manifest);
  validateRunArtifacts(reloaded, attempt.attachments);
  return runId;
}

async function raster(
  page: Page, attempt: TestInfo, session: number, id: string,
  preset = "baseline", mode: "baseline" | "double" = "baseline",
) {
  const frame = await page.evaluate(({ id, preset, mode }) =>
    window.captureLightingFixture(id, preset, mode), { id, preset, mode });
  const pilot = frame.pilot;
  if (!pilot) throw new Error("Explicit completed pilot draw required");
  const png = pngBytes(pilot.canvasPng);
  const fromPng = await page.evaluate(({ bytes, id, regions }) =>
    window.measureLightingRasterPng(bytes, id, regions), {
    bytes: png.toString("base64"), id, regions: frame.regions,
  });
  expect(frame.backend).toMatchObject({ api: "webgl2", fallback: "none" });
  expect(frame.draw.triangles).toBeGreaterThan(0);
  expect(pilot.surfaces.length).toBeGreaterThan(0);
  for (const { id: roiId, stats } of frame.results) {
    const pngStats = fromPng.find(x => x.id === roiId)?.stats;
    if (!pngStats || stats.status !== "SUPPORTED" || pngStats.status !== "SUPPORTED") {
      throw new Error(`Unavailable acquisition in ${id}/${roiId}`);
    }
    expect(stats.excludedCount).toBe(0);
    expect(pngStats.bounds).toEqual(stats.bounds);
    expect(pngStats.count).toBe(stats.count);
    expect(pngStats.thresholdFraction).toBe(stats.thresholdFraction);
    for (const metric of ["meanLuminance", "median", "p05", "p95", "min", "max"] as const) {
      expect(pngStats[metric]).toBeCloseTo(stats[metric], 12);
    }
    for (const [channel, value] of stats.meanRgb.entries()) {
      expect(pngStats.meanRgb[channel]).toBeCloseTo(value, 12);
    }
  }
  await retain(page, attempt, png, pilot.device, {
    subject: { kind: "fixture", id, version: frame.config.version },
    experiment: (id === direct || id === contact) && preset === "baseline" && mode === "baseline"
      ? "E12-rq1b0" : "rq1b0-roi-pilot",
    preset, renderer: frame.backend, surface: "fixture-webgl",
    camera: { position: frame.config.camera, target: frame.config.target, span: frame.config.span },
    lighting: { ...frame.config.light, shadowType: "PCF", shadowSize: 1024, shadowNormalBias: 0.005 },
    material: { shapes: frame.config.shapes, defaults: { color: "#999999", roughness: 1, metalness: 0 } },
    contributions: [directContribution],
    resolution: { requested: pilot.size, image: pilot.size, target: null, dpr: 1 },
    quality: "fixture-default",
    warmup: "One non-retained draw per fixed fixture per browser session before selected draws.",
    sampling: `Session ${session}; renderer ${pilot.generation}; explicit completed draw ${pilot.drawSequence}; synchronous RGBA8 readPixels and canvas PNG; measured ROI statistics reproduce from the PNG.`,
    regions: frame.regions,
    results: [
      ...frame.results.map(({ id: roiId, stats }) => ({ roiId, metric: "roi-statistics" as const, ...stats })),
      ...capabilities,
    ],
    limitations: [
      frame.config.limitations,
      "Nine first-hit witnesses per area; contiguous pixels represent coverage, not independent observations.",
      `Area first-hit witnesses (fixture child indices): ${JSON.stringify(pilot.surfaces)}`,
      ...(mode === "double" ? ["Separate doubled raster observation; 1024² shadow map held constant."] : []),
    ],
  });
  return pilot;
}

test("RQ1-B.0 samples fixed raster fixtures across isolated browser launches", async ({ baseURL }, attempt) => {
  test.setTimeout(120_000);
  const generations = new Set<string>();
  for (const session of [1, 2, 3]) {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ baseURL, viewport: { width: 1100, height: 850 }, deviceScaleFactor: 1 });
      const errors: Error[] = [];
      page.on("pageerror", (error) => errors.push(error));
      await page.goto(fixturePath);
      await page.waitForFunction(() => typeof window.captureLightingFixture === "function");
      for (const id of [direct, contact]) {
        await page.evaluate(id => { window.captureLightingFixture(id); }, id);
        let prior = 0;
        for (const index of [0, 1, 2]) {
          const { generation, drawSequence } = await raster(page, attempt, session, id);
          expect(drawSequence).toBeGreaterThan(prior);
          if (id === direct && index === 0) {
            expect(generations.has(generation)).toBe(false);
            generations.add(generation);
          }
          prior = drawSequence;
        }
      }
      if (session === 1) {
        for (const id of ["cornell-box", "window-lit-interior", "material-response"]) {
          await page.evaluate(id => { window.captureLightingFixture(id); }, id);
          await raster(page, attempt, session, id);
        }
        await raster(page, attempt, session, contact, "shadows-off");
        await raster(page, attempt, session, "material-response", "glossy");
        await raster(page, attempt, session, direct, "baseline", "double");
        await raster(page, attempt, session, contact, "baseline", "double");
      }
      expect(errors).toEqual([]);
    } finally {
      await browser.close();
    }
  }
});

test("RQ1-B.0 F06 retains PNGs from matched completed WebGL2 frames", async ({ page }, attempt) => {
  test.setTimeout(90_000);
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto(`${fixturePath}?fixture=${throughputFixture.id}&rttDiagnostics=1&rq1b0=1`);
  const host = page.locator("#fixture");
  const documentId = await host.evaluate((element: HTMLElement) => element.dataset.documentWitness = crypto.randomUUID());
  await expect(page.locator("canvas")).toBeVisible();
  const originalCanvas = await page.locator("canvas").elementHandle();
  if (!originalCanvas) throw new Error("Missing original canvas");
  type Frame = NonNullable<Window["rq1b0ThroughputFrame"]>;
  const frames: Frame[] = [];
  let priorRequest = "";
  const ordinal = (frameId: string) => Number(frameId.split(":").at(-1));
  const capture = async (step: "initial" | "stopped" | "restored" | "remounted", aperture: 11 | 22) => {
    await page.getByLabel("Aperture").selectOption(String(aperture));
    await expect(host).toHaveAttribute("data-pilot-ready", new RegExp(`:f${aperture}$`));
    const intended = await host.evaluate((element: HTMLElement) => {
      const { pilotReady, pilotGeneration } = element.dataset;
      if (!pilotReady || !pilotGeneration || !window.armF06Capture?.(pilotGeneration, pilotReady)) {
        throw new Error("Could not arm the accepted F06 request");
      }
      return { requestId: pilotReady, generationId: pilotGeneration };
    });
    expect(intended.requestId).not.toBe(priorRequest);
    priorRequest = intended.requestId;
    await page.waitForFunction(id => window.rq1b0ThroughputFrame?.requestId === id, intended.requestId);
    const frame = await page.evaluate(() => window.rq1b0ThroughputFrame!);
    expect(frame).toMatchObject({ ...intended, aperture });
    expect(frame.resourceGeneration).toBeGreaterThan(0);
    expect(frame.gain).toBeGreaterThan(0);
    const previous = frames.at(-1);
    if (previous && step !== "remounted") {
      expect(frame.generationId).toBe(previous.generationId);
      expect(frame.resourceGeneration).toBe(previous.resourceGeneration);
      expect(frame.target).toEqual(previous.target);
      expect(ordinal(frame.frameId)).toBeGreaterThan(ordinal(previous.frameId));
    }
    if (step === "stopped") expect(frame.gain / frames[0].gain).toBeCloseTo(1 / 4, 8);
    if (step === "restored" || step === "remounted") {
      expect(frame.gain).toBe(frames[0].gain);
      expect(pngBytes(frame.canvasPng).equals(pngBytes(frames[0].canvasPng))).toBe(true);
    }
    frames.push(frame);
    const { canvasPng, ...observation } = frame;
    const png = pngBytes(canvasPng);
    const { stats, width, height } = await page.evaluate(bytes =>
      window.measureLightingThroughput(bytes, "PNG serialized synchronously after the completed WebGL2 blit; decoded through sRGB Canvas2D"),
    png.toString("base64"));
    expect(stats.status).toBe("SUPPORTED");
    if (stats.status !== "SUPPORTED") throw new Error("F06 acquired no opaque samples");
    expect(stats.meanLuminance).toBeGreaterThan(0);
    const resolution: RunManifest["resolution"] = {
      requested: [500, 400], image: [width, height], target: frame.target, dpr: await page.evaluate(() => devicePixelRatio),
    };
    validateF06Resolution(frame.resolutionProvenance, resolution, [width, height]);
    const runId = await retain(page, attempt, png, frame.device, {
      subject: { kind: "fixture", id: throughputFixture.id, version: fixtureVersion },
      experiment: "E08-rq1b0-f06-restoration", preset: `f${aperture}`, surface: "ground-glass",
      renderer: { implementation: "webgl-renderer", api: "webgl2", fallback: "none", revision: REVISION },
      camera: throughputCamera(aperture),
      lighting: { profileSource: throughputFixture.cameraReference, profile: "inherited world and teaching rigs" },
      material: { dimensionsMm: throughputFixture.sizeMm, color: throughputFixture.color, model: "Lambert" },
      contributions: [{
        categories: ["direct", "environment", "teaching", "material-response", "optical-throughput", "display-transform"],
        separation: "composite", notes: "Aperture intervention and restoration with fixed camera geometry, material and lighting.",
      }],
      resolution,
      quality: "standard", warmup: "One or more completed frames of the selected request before arming the next frame.",
      sampling: `Completed display blit ${frame.frameId}; request ${frame.requestId}; renderer ${frame.generationId}; resource generation ${frame.resourceGeneration}; backing-buffer PNG.`,
      regions: [throughputRegion],
      results: [{ roiId: throughputRegion.id, metric: "roi-statistics", ...stats }, ...capabilities],
      diagnostics: { relativeIlluminanceGain: frame.gain },
      limitations: [throughputFixture.limitations, "Scalar gain is a runtime diagnostic for the selected preset. Only the processed display PNG is sampled."],
    });
    await attempt.attach(`rq1b0-${runId}-observation`, {
      body: JSON.stringify({ step, runId, ...observation }), contentType: "application/json",
    });
  };
  await capture("initial", 11);
  await capture("stopped", 22);
  await capture("restored", 11);
  const restored = frames[2];

  // Issue the same preset again and unmount with its arm still pending in
  // this browser task. No animation frame can intervene before the click.
  await page.getByRole("button", { name: "Repeat request" }).click();
  await expect(host).toHaveAttribute("data-pilot-ready", /:f11$/);
  await expect(host).not.toHaveAttribute("data-pilot-ready", restored.requestId);
  const pending = await host.evaluate((element: HTMLElement) => {
    const { pilotReady: requestId, pilotGeneration, subjectDisposals } = element.dataset;
    if (!requestId || !pilotGeneration || !window.armF06Capture?.(pilotGeneration, requestId)) {
      throw new Error("Expected a fresh same-aperture arm");
    }
    const button = Array.from(element.querySelectorAll("button")).find(b => b.textContent === "Unmount target");
    if (!button) throw new Error("Missing unmount action");
    button.click();
    return { requestId, subjectDisposals: Number(subjectDisposals ?? 0) };
  });
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(host).toHaveAttribute("data-pilot-disposed-generation", restored.generationId);
  await expect(host).toHaveAttribute("data-pilot-disposal-outcome", "confirmed");
  const disposalOutcome = await host.getAttribute("data-pilot-disposal-outcome");
  const oldCanvasDisconnected = await originalCanvas.evaluate(canvas => !canvas.isConnected);
  expect(oldCanvasDisconnected).toBe(true);
  const subjectDisposalsAfter = Number(await host.getAttribute("data-subject-disposals"));
  expect(subjectDisposalsAfter).toBe(pending.subjectDisposals + 2);
  await page.getByRole("button", { name: "Mount target" }).click();
  await expect(page.locator("canvas")).toBeVisible();
  await expect(host).toHaveAttribute("data-pilot-ready", /:f11$/);
  const noCaptureBeforeRearm = await page.evaluate(() => !window.rq1b0ThroughputFrame);
  expect(noCaptureBeforeRearm).toBe(true);
  const newCanvasMounted = await originalCanvas.evaluate(old => old !== document.querySelector("#fixture canvas"));
  expect(newCanvasMounted).toBe(true);
  const afterRemountDocumentId = await host.getAttribute("data-document-witness");
  expect(afterRemountDocumentId).toBe(documentId);
  await capture("remounted", 11);
  expect(frames[3].generationId).not.toBe(restored.generationId);
  expect(new Set([...frames.map(frame => frame.requestId), pending.requestId]).size).toBe(5);
  await attempt.attach("rq1b0-remount", {
    body: JSON.stringify({ documentId, afterRemountDocumentId, abandonedRequestId: pending.requestId,
      disposedGenerationId: restored.generationId, disposalOutcome,
      subjectDisposalsBefore: pending.subjectDisposals, subjectDisposalsAfter,
      oldCanvasDisconnected, newCanvasMounted, noCaptureBeforeRearm }),
    contentType: "application/json",
  });
  expect(errors).toEqual([]);
});
