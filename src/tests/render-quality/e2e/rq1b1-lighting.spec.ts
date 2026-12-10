import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { assessStage, wrongKnownTexels } from "../lighting/e08Assess";
import { throughputCamera, throughputFixture, throughputRegion, fixtureVersion } from "../lighting/fixtures";
import { parseRun, referenceCanvas, validateRunArtifacts, type RunManifest } from "../lighting/manifest";
import { acceptedPair } from "../lighting/e08Transaction";
import { verifyStageResolution } from "../lighting/e08Assess";
import { matchesCompletion } from "../lighting/e08Reference";

const path = `/src/tests/render-quality/lighting/index.html?fixture=${throughputFixture.id}&rttDiagnostics=1&rq1b0=1`;
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
const sha = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");

async function acquire(page: Page, aperture: 11 | 22, variant: "f06" | "known" | "wrong-input") {
  const host = page.locator("#fixture");
  const prior = await host.getAttribute("data-pilot-ready");
  if (await page.getByLabel("Aperture").inputValue() === String(aperture)) {
    await page.getByRole("button", { name: "Repeat request" }).click();
  } else await page.getByLabel("Aperture").selectOption(String(aperture));
  await expect(host).toHaveAttribute("data-pilot-ready", new RegExp(`:f${aperture}$`));
  if (prior) await expect(host).not.toHaveAttribute("data-pilot-ready", prior);
  const token = randomUUID();
  const arm = await host.evaluate((element: HTMLElement, { token, variant }) => {
    const { pilotReady, pilotGeneration } = element.dataset;
    if (!pilotReady || !pilotGeneration) throw new Error("Missing accepted request");
    const receipt = window.beginE08?.(token, variant, pilotGeneration, pilotReady);
    if (!receipt) throw new Error("E08 parent arm rejected");
    return receipt;
  }, { token, variant });
  await page.waitForFunction(() => Boolean(window.e08Failure || (window.e08Observation && window.rq1b0ThroughputFrame)));
  const acquired = await page.evaluate(() => ({
    observation: window.e08Observation, completed: window.rq1b0ThroughputFrame, failure: window.e08Failure,
  }));
  if (acquired.failure || !acquired.completed || !acquired.observation) {
    throw new Error(acquired.failure ?? "Missing stage observation or accepted completion");
  }
  const { observation, completed } = acquired;
  expect(acceptedPair(observation, completed, arm)).toBe(true);
  expect(observation.inputFrameId).toBe(completed.frameId);
  expect(completed.aperture).toBe(aperture);
  expect(completed.canvasPng.startsWith("data:image/png;base64,")).toBe(true);
  const encoded = completed.canvasPng.split(",")[1];
  const png = Buffer.from(encoded, "base64");
  const decoded = await page.evaluate(async ({ encoded, locations }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${encoded}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d", { colorSpace: "srgb" })!;
    context.drawImage(image, 0, 0);
    return {
      size: [image.width, image.height] as const,
      values: locations.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data]),
    };
  }, { encoded, locations: observation.samples.map(s => s.topPixel) });
  expect(decoded.size).toEqual(observation.canvas);
  expect(decoded.values).toEqual(observation.samples.map(s => s.display));
  verifyStageResolution(observation, completed, decoded.size);
  const inconsistent = structuredClone(observation);
  inconsistent.buffers.source.size[0]++;
  expect(() => verifyStageResolution(inconsistent, completed, decoded.size)).toThrow("stage dimensions");
  const assessment = assessStage(observation);
  expect(assessment.issues).toEqual([]);
  expect(assessment.srgbMismatches).toBeGreaterThan(0);
  return { observation, png, encoded, completed, assessment, decoded, arm };
}

async function evidence(
  page: Page, attempt: TestInfo, result: Awaited<ReturnType<typeof acquire>>,
  controls: Readonly<Record<string, number | boolean>>,
) {
  const { observation: o, png, encoded } = result;
  const runId = randomUUID();
  const name = `rq1b1-${runId}-stages`;
  const source = git("rev-parse", "HEAD");
  const dirty = Boolean(git("status", "--porcelain"));
  const environment = {
    ...await page.evaluate(() => ({ browser: navigator.userAgent, platform: navigator.platform, viewport: [innerWidth, innerHeight], dpr: devicePixelRatio })),
    hardware: o.webgl.device,
  };
  const image = referenceCanvas(runId, png);
  const { canvasPng, ...completion } = result.completed;
  expect(canvasPng.endsWith(encoded)).toBe(true);
  const record = {
    sourceCommit: source, sourceDirty: dirty, runId, fixture: throughputFixture.id,
    region: o.variant === "f06" ? throughputRegion : null,
    stageRegion: o.variant === "f06" ? "e08-f06-centre-stage-witnesses" : "e08-asymmetric-quadrant-stage-witnesses",
    sourceDigests: Object.fromEntries([
      "src/render/GroundGlassRTT.tsx", "src/render/groundGlassDofShaderSources.ts",
      "src/render/groundGlassRttResources.ts", "src/tests/render-quality/lighting/harness.tsx",
      "src/tests/render-quality/lighting/e08Probe.ts", "src/tests/render-quality/lighting/e08Reference.ts",
      "src/tests/render-quality/lighting/e08Server.mjs", "src/tests/render-quality/lighting/e08Assess.ts",
      ...["e08Transaction", "f06Resolution", "f06Identity", "measurement", "manifest", "fixtures"].map(f => `src/tests/render-quality/lighting/${f}.ts`),
      "src/tests/render-quality/e2e/rq1b1-lighting.spec.ts",
    ].map(path => [path, sha(readFileSync(path))])),
    environment, image, arm: result.arm, frame: o, completion,
    assessment: result.assessment, controls: { ...controls, contradictoryStageSizeRejected: true }, pngSamples: result.decoded, rgbaOrigin: "bottom-left except topPixel/PNG",
  };
  await attempt.attach(image.attachment, { body: png, contentType: image.contentType });
  await attempt.attach(name, { body: JSON.stringify(record), contentType: "application/json" });
  const reloaded = JSON.parse(attempt.attachments.find(a => a.name === name)!.body!.toString());
  expect(reloaded).toEqual(record);
  expect(acceptedPair(reloaded.frame, reloaded.completion, reloaded.arm)).toBe(true);
  const [attachedPng] = attempt.attachments.filter(a => a.name === reloaded.image.attachment);
  expect(attempt.attachments.filter(a => a.name === reloaded.image.attachment)).toHaveLength(1);
  expect(attachedPng.contentType).toBe("image/png");
  expect(sha(attachedPng.body!)).toBe(reloaded.image.sha256);
  if (o.variant !== "f06") return;
  const { stats, width, height } = await page.evaluate(bytes =>
    window.measureLightingThroughput(bytes, "PNG owned by the completed frame paired with standard-path WebGL readback"), encoded);
  expect(stats.status).toBe("SUPPORTED");
  const manifest: RunManifest = {
    schemaVersion: 2, sourceCommit: source, sourceDirty: dirty, runId,
    subject: { kind: "fixture", id: throughputFixture.id, version: fixtureVersion },
    preset: `f${o.aperture}`, experiment: "E08-rq1b1-stage-correspondence", surface: "ground-glass",
    renderer: { revision: o.webgl.revision, implementation: "webgl-renderer", api: "webgl2", fallback: "none" },
    camera: throughputCamera(o.aperture as 11 | 22),
    lighting: { profileSource: throughputFixture.cameraReference }, material: { model: "Lambert", color: throughputFixture.color },
    contributions: [{ categories: ["direct", "environment", "teaching", "material-response", "optical-throughput", "display-transform"],
      separation: "composite", notes: "Matched fixed F06 with only aperture changed" }],
    resolution: { requested: [500, 400], image: [width, height], target: o.raster, dpr: environment.dpr },
    environment: { browser: environment.browser, platform: environment.platform, hardware: environment.hardware },
    quality: "standard", warmup: "One completed frame of the indicated request before arming the next",
    sampling: `${o.frameId}, ${o.requestId}, ${o.generationId}, resource ${o.resourceGeneration}. Linked stage record ${name}.`,
    regions: [throughputRegion],
    results: [{ metric: "roi-statistics", roiId: throughputRegion.id, ...stats }],
    visualEvidence: "captured", artifacts: [image],
    diagnostics: { relativeIlluminanceGain: o.relativeGain },
    limitations: ["PNG stats are display-referred sRGB interpretation. Numeric target values are retained separately."],
  };
  const manifestName = `rq1a-${runId}-manifest`;
  await attempt.attach(manifestName, { body: JSON.stringify(manifest), contentType: "application/json" });
  const parsed = parseRun(attempt.attachments.find(a => a.name === manifestName)!.body!.toString());
  validateRunArtifacts(parsed, attempt.attachments);
}

test("E08 qualifies known linear levels, Raw mapping and transfer on the standard WebGL2 path", async ({ page }, attempt) => {
  test.setTimeout(100_000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(path);
  for (const aperture of [11, 22] as const) {
    const item = await acquire(page, aperture, "known");
    expect(wrongKnownTexels(item.observation)).toBe(0);
    expect(item.assessment.srgbMismatches).toBe(item.observation.samples.length * 3);
    const wrongMappings = Object.fromEntries((["upright", "x-only", "y-only"] as const)
      .map(orientation => [orientation, wrongKnownTexels(item.observation, orientation)]));
    for (const count of Object.values(wrongMappings)) expect(count).toBeGreaterThan(0);
    const swapped = structuredClone(item.observation);
    for (const texel of swapped.texels) [texel.source[0], texel.source[2]] = [texel.source[2], texel.source[0]];
    expect(wrongKnownTexels(swapped)).toBeGreaterThan(0);
    await evidence(page, attempt, item, { ...wrongMappings, swappedChannels: wrongKnownTexels(swapped) });
  }
  const fault = await acquire(page, 22, "wrong-input");
  expect(wrongKnownTexels(fault.observation)).toBeGreaterThan(0);
  await evidence(page, attempt, fault, { wrongInputRejectedTexels: wrongKnownTexels(fault.observation) });
  expect(errors).toEqual([]);
});

test("E08 binds fixed F06 apertures to independently completed standard frames", async ({ page }, attempt) => {
  test.setTimeout(100_000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(path);
  const a = await acquire(page, 11, "f06");
  const b = await acquire(page, 22, "f06");
  const x = a.observation;
  const y = b.observation;
  for (const key of ["generationId", "resourceGeneration", "subjectGeneration", "focalLengthMm", "cameraWorld", "projection",
    "projectionInverse", "film", "natural", "coverage", "raster", "canvas", "clip", "renderQuality", "previewMode"] as const) {
    expect(y[key], key).toEqual(x[key]);
  }
  expect(y.requestId).not.toBe(x.requestId);
  expect(Number(y.frameId.split(":").at(-1))).toBeGreaterThan(Number(x.frameId.split(":").at(-1)));
  expect(matchesCompletion(x, b.completed, x.token)).toBe(false);
  expect(matchesCompletion(y, a.completed, y.token)).toBe(false);
  expect(y.relativeGain / x.relativeGain).toBeCloseTo(0.25, 9);
  expect(y.texels.map(t => t.source)).toEqual(x.texels.map(t => t.source));
  expect(y.texels.map(t => t.depthWord)).toEqual(x.texels.map(t => t.depthWord));

  const restored = await acquire(page, 11, "f06");
  expect(restored.png.equals(a.png)).toBe(true);
  expect(restored.observation.texels).toEqual(x.texels);
  expect(restored.observation.subjectId).toBe(x.subjectId);
  expect(restored.completed.runtimeOwnerId).toBe(a.completed.runtimeOwnerId);
  expect(restored.completed.generationId).toBe(x.generationId);
  expect(restored.completed.resourceGeneration).toBe(x.resourceGeneration);
  expect(new Set([x.requestId, y.requestId, restored.observation.requestId]).size).toBe(3);
  expect(acceptedPair(x, restored.completed, restored.arm)).toBe(false);

  // An old known-input request is presented while a new f/11 Lambert request
  // draws. Capture the unprobed current parent PNG to detect actual substitution.
  const host = page.locator("#fixture");
  await page.getByRole("button", { name: "Repeat request" }).click();
  await expect(host).toHaveAttribute("data-pilot-ready", /:f11$/);
  await expect(host).not.toHaveAttribute("data-pilot-ready", restored.arm.requestId);
  const control = await host.evaluate((element: HTMLElement, stale) => {
    const generation = element.dataset.pilotGeneration!, request = element.dataset.pilotReady!;
    const denied = window.beginE08?.(crypto.randomUUID(), "known", generation, stale) === false;
    if (!denied || !window.armF06Capture?.(generation, request)) throw new Error("Invalid stale control");
    return request;
  }, x.requestId);
  await page.waitForFunction(id => window.rq1b0ThroughputFrame?.requestId === id, control);
  const untouched = await page.evaluate(() => window.rq1b0ThroughputFrame!.canvasPng);
  expect(untouched).toBe(restored.completed.canvasPng);
  await evidence(page, attempt, a, { substitutedCompletionRejected: true });
  await evidence(page, attempt, b, { substitutedCompletionRejected: true });
  await evidence(page, attempt, restored, { restored: true, staleKnownArmRejected: true,
    unprobedPixelsMatched: true });
  await attempt.attach("e08-unprobed-control", { body: JSON.stringify({
    rejectedRequest: x.requestId, currentRequest: control, expectedToken: restored.arm.token,
    pngSha256: sha(Buffer.from(untouched.split(",")[1], "base64")),
  }), contentType: "application/json" });
  expect(errors).toEqual([]);
});
