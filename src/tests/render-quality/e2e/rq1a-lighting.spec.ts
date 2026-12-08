import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { REVISION } from "three";
import { directContribution, fixtures, fixtureVersion, throughputCamera, throughputFixture, throughputRegion } from "../lighting/fixtures";
import { parseRun, referenceCanvas, validateRun, validateRunArtifacts, type RunManifest } from "../lighting/manifest";
import { rasterSize } from "../lighting/scene";

const path = "/src/tests/render-quality/lighting/index.html";

async function attachRun(
  page: Page,
  testInfo: TestInfo,
  input: Omit<RunManifest, "schemaVersion" | "sourceCommit" | "sourceDirty" | "runId" | "environment" | "artifacts" | "visualEvidence">,
  png: Buffer,
) {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const runId = randomUUID();
  const canvas = referenceCanvas(runId, png);
  const manifest: RunManifest = {
    ...input, schemaVersion: 2, runId,
    visualEvidence: "captured", artifacts: [canvas],
    sourceCommit: git("rev-parse", "HEAD"), sourceDirty: Boolean(git("status", "--porcelain")),
    environment: {
      ...await page.evaluate(() => ({ browser: navigator.userAgent, platform: navigator.platform })),
      hardware: null,
    },
  };
  validateRun(manifest);
  const json = JSON.stringify(manifest, null, 2);
  const name = `rq1a-${runId}-manifest`;
  await testInfo.attach(canvas.attachment, { body: png, contentType: canvas.contentType });
  await testInfo.attach(name, { body: json, contentType: "application/json" });
  const retained = testInfo.attachments.find((entry) => entry.name === name)?.body;
  if (!retained) throw new Error("Manifest attachment is missing");
  const reloaded = parseRun(retained.toString("utf8"));
  expect(reloaded).toEqual(manifest);
  validateRunArtifacts(reloaded, testInfo.attachments);
}

const unsupported = [
  { status: "UNSUPPORTED", metric: "gpu-execution-ms", reason: "Fixture smoke has no qualified timer acquisition" },
  { status: "UNSUPPORTED", metric: "scene-linear-rgb", reason: "This capture samples the display surface only" },
] as const;

test("five controlled lighting fixtures render and release resources in one WebGL2 context", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(path);
  await page.waitForFunction(() => typeof window.captureLightingFixture === "function");
  const capture = (id: string, preset = "baseline") =>
    page.evaluate(([fixture, option]) => window.captureLightingFixture(fixture, option), [id, preset] as const);
  const screenshot = () => page.locator("canvas").screenshot({ scale: "css" });
  async function retain(frame: Awaited<ReturnType<typeof capture>>, png: Buffer) {
    const { id } = frame.config;
    await attachRun(page, testInfo, {
      subject: { kind: "fixture", id, version: frame.config.version },
      experiment: "fixture-smoke", preset: frame.config.preset, surface: "fixture-webgl", renderer: frame.backend,
      camera: { position: frame.config.camera, target: frame.config.target, span: frame.config.span },
      lighting: { ...frame.config.light, shadowType: "PCF", shadowSize: 1024, shadowNormalBias: 0.005 },
      material: { shapes: frame.config.shapes, standardDefaults: { color: "#999999", roughness: 1, metalness: 0 } },
      contributions: [directContribution],
      resolution: { requested: rasterSize, image: rasterSize, target: null, dpr: 1 },
      quality: "fixture-default", warmup: "single requested draw",
      sampling: "readPixels immediately after draw, opaque RGBA8",
      regions: frame.regions, limitations: [frame.config.limitations],
      results: [
        ...frame.results.map(({ id: roiId, stats }) => ({ roiId, metric: "roi-statistics" as const, ...stats })),
        ...unsupported,
      ],
    }, png);
  }
  async function captureIntervention(id: string, preset: string) {
    const frame = await capture(id, preset);
    await retain(frame, await screenshot());
    return frame;
  }
  const regions = new Map<string, Map<string, number>>();
  for (const id of Object.keys(fixtures)) {
    const frame = await capture(id);
    await retain(frame, await screenshot());
    const replay = await capture(id);
    expect(frame.backend).toMatchObject({ implementation: "webgl-renderer", api: "webgl2", fallback: "none" });
    expect(frame.draw.triangles).toBeGreaterThan(0);
    expect(frame.during.geometries).toBeGreaterThan(frame.before.geometries);
    expect(frame.after.geometries).toBe(frame.before.geometries);
    // Three r187 retains one renderer-owned texture after the first shadow draw.
    expect(frame.after.textures - frame.before.textures).toBeLessThanOrEqual(1);
    expect(replay.after).toEqual(frame.after);
    expect(frame.shadowDisposals).toBe(frame.config.light.shadows ? 1 : 0);
    expect(replay.shadowDisposals).toBe(frame.shadowDisposals);
    expect(frame.geometryDisposals).toBe(frame.config.shapes.length);
    expect(frame.materialDisposals).toBe(frame.config.shapes.length);
    expect(replay.results).toEqual(frame.results);
    const values = new Map<string, number>();
    for (const { id: roiId, stats } of frame.results) {
      expect(stats.excludedCount).toBe(0);
      if (stats.status !== "SUPPORTED") throw new Error(`Empty ROI: ${id}/${roiId}`);
      values.set(roiId, stats.meanLuminance);
    }
    regions.set(id, values);
  }

  const sample = (fixture: string, region: string) => regions.get(fixture)!.get(region)!;
  const luminance = (frame: Awaited<ReturnType<typeof capture>>, id: string) => {
    const stats = frame.results.find((result) => result.id === id)?.stats;
    if (stats?.status !== "SUPPORTED") throw new Error(`Missing sample: ${id}`);
    return stats.meanLuminance;
  };

  const direct = "direct-illumination-calibration";
  const baseline = sample(direct, "coupon");
  const far = await captureIntervention(direct, "distance-2m");
  const angled = await captureIntervention(direct, "incidence-60deg");
  expect(baseline).toBeGreaterThan(0.04);
  expect(luminance(far, "coupon")).toBeLessThan(baseline * 0.4);
  expect(luminance(far, "coupon")).toBeGreaterThan(baseline * 0.15);
  expect(luminance(angled, "coupon")).toBeLessThan(baseline * 0.8);

  const contact = "occlusion-contact-shadows";
  const noShadow = await captureIntervention(contact, "shadows-off");
  expect(sample(contact, "lit")).toBeGreaterThan(sample(contact, "shadow") + 0.04);
  expect(luminance(noShadow, "shadow")).toBeGreaterThan(sample(contact, "shadow") + 0.04);
  expect(sample("cornell-box", "direct")).toBeGreaterThan(sample("cornell-box", "occluded") + 0.04);
  expect(sample("cornell-box", "near-red")).toBeGreaterThan(0.02);
  expect(sample("cornell-box", "near-green")).toBeGreaterThan(0.02);
  expect(sample("window-lit-interior", "window-lit")).toBeGreaterThan(sample("window-lit-interior", "occluded") + 0.04);

  const material = "material-response";
  const darker = await captureIntervention(material, "dark-base");
  expect(luminance(darker, "test-material")).toBeLessThan(sample(material, "test-material") * 0.5);
  expect(luminance(darker, "left-reference")).toBe(sample(material, "left-reference"));
  expect(errors).toEqual([]);

});

test("photographic throughput responds to aperture on the real Ground Glass RTT", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${path}?fixture=${throughputFixture.id}&rttDiagnostics=1`);
  const canvas = page.locator("canvas");
  const host = page.locator("#fixture");
  const aperture = page.getByLabel("Aperture");
  const region = throughputRegion;
  async function sample() {
    const screenshot = await canvas.screenshot({ scale: "css" });
    const { stats, width, height } = await page.evaluate(
      (encoded) => window.measureLightingThroughput(encoded), screenshot.toString("base64"),
    );
    if (stats.status !== "SUPPORTED") throw new Error("Missing Ground Glass target samples");
    const target = (await host.getAttribute("data-target"))!.split("x").map(Number);
    return { stats, screenshot, width, height, target, relativeIlluminanceGain: await gain() };
  }

  await expect(canvas).toBeVisible();
  expect(await canvas.evaluate((element: HTMLCanvasElement) =>
    element.getContext("webgl2") instanceof WebGL2RenderingContext)).toBe(true);
  const gain = async () => Number(await host.getAttribute("data-gain"));
  await expect.poll(gain).toBeGreaterThan(0);
  const referenceGain = await gain();
  await expect.poll(async () => (await sample()).stats.meanLuminance, { timeout: 20_000 }).toBeGreaterThan(0.01);
  const reference = await sample();
  const { meanLuminance, meanRgb, min, max } = reference.stats;
  expect(meanLuminance).toBeGreaterThan(0.01);
  expect(max - min).toBeLessThan(0.025);
  expect(Math.max(...meanRgb) - Math.min(...meanRgb)).toBeLessThan(0.05);
  await aperture.selectOption("22");
  await expect.poll(gain).toBeCloseTo(referenceGain / 4, 5);
  await expect.poll(async () => (await sample()).stats.meanLuminance, { timeout: 20_000 }).toBeLessThan(meanLuminance * 0.6);
  const stopped = await sample();
  expect(stopped.stats.meanLuminance).toBeGreaterThan(0);
  for (const [value, capture] of [[11, reference], [22, stopped]] as const) {
    await attachRun(page, testInfo, {
      subject: { kind: "fixture", id: throughputFixture.id, version: fixtureVersion },
      experiment: "fixture-smoke", preset: `f${value}`, surface: "ground-glass",
      renderer: { implementation: "webgl-renderer", api: "webgl2", fallback: "none", revision: REVISION },
      camera: throughputCamera(value),
      lighting: { profileSource: throughputFixture.cameraReference, profile: "inherited world and teaching rigs" },
      material: { dimensionsMm: throughputFixture.sizeMm, color: throughputFixture.color, model: "Lambert" },
      contributions: [{
        categories: ["direct", "environment", "teaching", "material-response", "optical-throughput", "display-transform"],
        separation: "composite", notes: "Inherited lighting stays fixed across the aperture intervention.",
      }],
      resolution: { requested: [500, 400], image: [capture.width, capture.height], target: [capture.target[0], capture.target[1]],
        dpr: await page.evaluate(() => devicePixelRatio) },
      quality: "standard", warmup: "wait for finite gain and contentful centre ROI",
      sampling: "one CSS-scale PNG screenshot of the processed canvas after pixel readiness",
      regions: [region], limitations: [throughputFixture.limitations],
      results: [{ roiId: region.id, metric: "roi-statistics", ...capture.stats }, ...unsupported],
      diagnostics: { relativeIlluminanceGain: capture.relativeIlluminanceGain },
    }, capture.screenshot);
  }

  await page.getByRole("button", { name: "Unmount target" }).click();
  await expect(canvas).toHaveCount(0);
  const disposals = Number(await host.getAttribute("data-subject-disposals"));
  expect(disposals).toBeGreaterThanOrEqual(2);
  await page.getByRole("button", { name: "Mount target" }).click();
  await expect(canvas).toBeVisible();
  await expect.poll(async () => (await sample()).stats.meanLuminance, { timeout: 20_000 }).toBeCloseTo(stopped.stats.meanLuminance, 3);
  await page.getByRole("button", { name: "Unmount target" }).click();
  await expect(host).toHaveAttribute("data-subject-disposals", String(disposals + 2));
  expect(errors).toEqual([]);
});
