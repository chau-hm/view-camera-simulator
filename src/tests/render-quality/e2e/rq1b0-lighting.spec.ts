import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chromium, expect, test, type Page, type TestInfo } from "@playwright/test";
import { REVISION } from "three";
import { directContribution, fixtureVersion, throughputCamera, throughputFixture, throughputRegion } from "../lighting/fixtures";
import { parseRun, referenceCanvas, validateRunArtifacts, type RunManifest } from "../lighting/manifest";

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
  let baseline: { frameId: string; generationId: string; gain: number } | undefined;
  for (const aperture of [11, 22] as const) {
    await page.getByLabel("Aperture").selectOption(String(aperture));
    await expect(host).toHaveAttribute("data-pilot-ready", new RegExp(`:f${aperture}$`));
    await host.evaluate((element: HTMLElement) => {
      delete window.rq1b0ThroughputFrame;
      element.dataset.pilotArm = element.dataset.pilotReady;
    });
    await page.waitForFunction(aperture => window.rq1b0ThroughputFrame?.aperture === aperture, aperture);
    const frame = await page.evaluate(() => window.rq1b0ThroughputFrame!);
    expect(frame.resourceGeneration).toBeGreaterThan(0);
    expect(frame.target.every(n => n > 0)).toBe(true);
    expect(frame.gain).toBeGreaterThan(0);
    if (baseline) {
      expect(frame.generationId).toBe(baseline.generationId);
      const ordinal = (frameId: string) => Number(frameId.split(":").at(-1));
      expect(ordinal(frame.frameId)).toBeGreaterThan(ordinal(baseline.frameId));
      expect(frame.gain / baseline.gain).toBeCloseTo(1 / 4, 8);
    } else {
      baseline = frame;
    }
    const png = pngBytes(frame.canvasPng);
    const { stats, width, height } = await page.evaluate(bytes =>
      window.measureLightingThroughput(bytes, "PNG serialized synchronously after the completed WebGL2 blit; decoded through sRGB Canvas2D"),
    png.toString("base64"));
    expect(stats.status).toBe("SUPPORTED");
    if (stats.status !== "SUPPORTED") throw new Error("F06 acquired no opaque samples");
    expect(stats.meanLuminance).toBeGreaterThan(0);
    await retain(page, attempt, png, frame.device, {
      subject: { kind: "fixture", id: throughputFixture.id, version: fixtureVersion },
      experiment: "E08-rq1b0-display-pair", preset: `f${aperture}`, surface: "ground-glass",
      renderer: { implementation: "webgl-renderer", api: "webgl2", fallback: "none", revision: REVISION },
      camera: throughputCamera(aperture),
      lighting: { profileSource: throughputFixture.cameraReference, profile: "inherited world and teaching rigs" },
      material: { dimensionsMm: throughputFixture.sizeMm, color: throughputFixture.color, model: "Lambert" },
      contributions: [{
        categories: ["direct", "environment", "teaching", "material-response", "optical-throughput", "display-transform"],
        separation: "composite", notes: "Only aperture changes between the two observations.",
      }],
      resolution: { requested: [500, 400], image: [width, height], target: frame.target, dpr: await page.evaluate(() => devicePixelRatio) },
      quality: "standard", warmup: "One or more completed frames of the selected request before arming the next frame.",
      sampling: `Completed display blit ${frame.frameId}; request ${frame.requestId}; renderer ${frame.generationId}; resource generation ${frame.resourceGeneration}; backing-buffer PNG.`,
      regions: [throughputRegion],
      results: [{ roiId: throughputRegion.id, metric: "roi-statistics", ...stats }, ...capabilities],
      diagnostics: { relativeIlluminanceGain: frame.gain },
      limitations: [throughputFixture.limitations, "Scalar gain is a runtime diagnostic for the selected preset. This is a display pair with no matched intermediate RGB acquisition."],
    });
  }
  expect(errors).toEqual([]);
});
