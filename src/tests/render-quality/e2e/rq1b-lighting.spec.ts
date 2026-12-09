import { writeFile } from "node:fs/promises";
import { chromium, expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { REVISION } from "three";
import {
  directContribution, fixtureVersion, throughputCamera, throughputFixture, throughputRegion,
} from "../lighting/fixtures";
import { compareRoi, ratioFloor, roiResult, summarizeTimes } from "../lighting/comparison";
import { apertureThroughput, brightnessRatio, diffuseIncidence, inverseSquare } from "../lighting/measurement";
import { tableTiltScene } from "../../../scenes/definitions/table-tilt";
import { interiorCornerScene } from "../../../scenes/definitions/interior-corner";
import { resolveSceneWorldIllumination } from "../../../scenes/illumination/sceneWorldIllumination";
import { TEACHING_PRESENTATION_LIGHTING_PROFILE } from "../../../render/presentationLightingContract";
import { DEFAULT_CAMERA_STATE } from "../../../utils/constants";
import type { Provenance, Region } from "../lighting/measurement";
import type { RunManifest } from "../lighting/manifest";
import { attachRun } from "./lightingEvidence";

const fixturePath = "/src/tests/render-quality/lighting/index.html";
const direct = "direct-illumination-calibration";
const contact = "occlusion-contact-shadows";
const cornell = "cornell-box";
const windowRoom = "window-lit-interior";
const material = "material-response";
const renderer = { implementation: "webgl-renderer", api: "webgl2", fallback: "none", revision: REVISION } as const;
type Options = NonNullable<Parameters<Window["captureLightingFixture"]>[2]>;

function pngBytes(dataUrl: string): Buffer {
  const prefix = "data:image/png;base64,";
  if (!dataUrl.startsWith(prefix)) throw new Error("Missing PNG from completed frame");
  return Buffer.from(dataUrl.slice(prefix.length), "base64");
}

async function report(attempt: TestInfo, name: string, data: unknown) {
  const json = JSON.stringify(data, null, 2);
  await writeFile(attempt.outputPath(`rq1b-${name}.json`), json);
  await attempt.attach(`rq1b-${name}`, { body: json, contentType: "application/json" });
}

async function attachRaster(page: Page, attempt: TestInfo, session: number, experiment: string,
  id: string, preset = "baseline", options: Options = {}) {
  const frame = await page.evaluate(({ id, preset, options }) => window.captureLightingFixture(id, preset, options),
    { id, preset, options });
  const capture = frame.research;
  if (!capture?.linear) throw new Error("Complete WebGL2 RGBA32F acquisition is required on the selected backend");
  const png = pngBytes(capture.canvasPng);
  expect(frame.backend).toEqual(renderer);
  expect(frame.draw.triangles).toBeGreaterThan(0);
  expect(frame.geometryDisposals).toBe(frame.config.shapes.length);
  expect(frame.materialDisposals).toBe(frame.config.shapes.length);
  if (frame.config.light.shadows) expect(frame.shadowDisposals).toBe(1);
  const [first] = frame.results;
  const decoded = await page.evaluate(({ bytes, id, regions, provenance }) =>
    window.measureLightingRasterPng(bytes, id, regions, provenance), {
    bytes: png.toString("base64"), id, regions: frame.regions, provenance: first.stats.provenance,
  });
  expect(decoded.image).toEqual(capture.size);
  expect(decoded.results).toEqual(frame.results);
  for (const { stats } of [...frame.results, ...capture.linear.results]) {
    expect(stats.status).toBe("SUPPORTED");
    expect(stats.excludedCount).toBe(0);
  }
  const environment = options.environment ? {
    kind: "constant-equirectangular-pmrem", size: [16, 8], linearRgb: [0.25, 0.25, 0.25], intensity: 1,
  } : null;
  const evidence = {
    subject: { kind: "fixture", id, version: frame.config.version },
    experiment, preset, renderer, surface: "fixture-webgl",
    camera: { position: frame.config.camera, target: frame.config.target, span: frame.config.span },
    lighting: { ...frame.config.light, environment, shadowMap: { type: "PCF", size: 1024, normalBias: 0.005 } },
    material: { shapes: frame.config.shapes, defaults: { color: "#999999", roughness: 1, metalness: 0 } },
    contributions: [environment ? {
      categories: ["direct", "environment", "material-response"], separation: "composite",
      notes: "Matched direct-only run isolates the effect of adding constant prefiltered environment illumination. This input has no scene-dependent light transport.",
    } : directContribution],
    resolution: { requested: capture.size, image: capture.size, target: null, dpr: 1 },
    quality: "fixture-default", warmup: "One explicit submit before the timed batch; each scene allocation is fresh.",
    sampling: `Session ${session}, WebGL context ${capture.generation}, draw ${capture.drawSequence}.`,
    regions: frame.regions,
    limitations: [
      "Relative renderer observations. Area ROIs have nine first-hit witnesses; pixels are spatial coverage.",
      `First-hit witnesses: ${JSON.stringify(capture.surfaces)}`,
      frame.config.limitations,
    ],
  } satisfies Omit<RunManifest, "schemaVersion" | "sourceCommit" | "sourceDirty" | "runId" | "environment" | "artifacts" | "visualEvidence" | "results">;
  const display = await attachRun(page, attempt, {
    ...evidence,
    contributions: [...evidence.contributions, {
      categories: ["display-transform"], separation: "composite", notes: "Quantized sRGB canvas presentation.",
    }],
    results: frame.results.map(({ id, stats }) => ({ roiId: id, metric: "roi-statistics", ...stats })),
  }, png, capture.device);
  const linear = await attachRun(page, attempt, {
    ...evidence, resolution: { ...evidence.resolution, target: capture.size },
    contributions: evidence.contributions.map(contribution => ({
      ...contribution, categories: contribution.categories.filter(category => category !== "display-transform"),
    })),
    results: capture.linear.results.map(({ id, stats }) => ({ roiId: id, metric: "roi-statistics", ...stats })),
  }, null, capture.device);
  return {
    display, linear, generation: capture.generation, draw: capture.drawSequence,
    witnesses: capture.surfaces, knownRgb: capture.linear.knownRgb,
    resources: { before: frame.before, during: frame.during, after: frame.after, draw: frame.draw },
    capabilities: capture.capabilities,
    timing: { cpuSubmit: capture.cpuSubmitMs.length ? summarizeTimes(capture.cpuSubmitMs) : null, readbackMs: capture.readbackMs },
  };
}

async function freshSession(baseURL: string | undefined, run: (page: Page) => Promise<void>) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await run(page);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}

test("E01–E07 controlled lighting and E12 isolated-fixture confirmation", async ({ baseURL }, attempt) => {
  test.setTimeout(240_000);
  type Capture = Awaited<ReturnType<typeof attachRaster>>;
  const retained: Record<string, Capture> = {};
  const comparisons: Record<string, ReturnType<typeof compareRoi>[]> = {};
  const repeat: Record<string, Capture[]> = {};
  const conditions = [
    { id: direct, key: direct, environment: false },
    { id: cornell, key: cornell, environment: false },
    { id: windowRoom, key: windowRoom, environment: false },
    { id: cornell, key: `${cornell}/environment`, environment: true },
    { id: windowRoom, key: `${windowRoom}/environment`, environment: true },
  ];
  for (const session of [1, 2, 3]) {
    await freshSession(baseURL, async (page) => {
      await page.goto(fixturePath);
      await page.waitForFunction(() => typeof window.captureLightingFixture === "function");
      const acquire = (experiment: string, id: string, preset?: string, options?: Options) =>
        attachRaster(page, attempt, session, experiment, id, preset, options);
      for (const { id, key, environment } of conditions) {
        const group = `${session}/${key}`;
        await page.evaluate(({ id, environment }) => {
          window.captureLightingFixture(id, "baseline", environment ? { environment } : undefined);
        }, { id, environment });
        repeat[group] = [];
        const experiment = environment ? (id === cornell ? "E05/E12" : "E06/E12") : "E12";
        for (let draw = 0; draw < 3; draw++) {
          repeat[group].push(await acquire(experiment, id, "baseline", {
            environment, timing: draw === 0, control: id === direct && draw === 0,
          }));
        }
      }
      if (session !== 1) return;
      retained.half = await acquire("E01", direct, "half-intensity");
      retained.double = await acquire("E01", direct, "double-intensity");
      retained.distance2 = await acquire("E02", direct, "distance-2m");
      retained.distance3 = await acquire("E02", direct, "distance-3m");
      retained.angle60 = await acquire("E03", direct, "incidence-60deg");
      retained.reinhard = await acquire("acquisition-control", direct, "baseline", { presentation: true, control: true });
      retained.doubleRaster = await acquire("ROI-resolution-sensitivity", direct, "baseline", { double: true });
      retained.contactOn = await acquire("E04", contact);
      retained.contactOff = await acquire("E04", contact, "shadows-off");
      retained.contactDoubleRaster = await acquire("ROI-resolution-sensitivity", contact, "baseline", { double: true });
      retained.cornellEnvironment = repeat[`1/${cornell}/environment`][0];
      retained.windowEnvironment = repeat[`1/${windowRoom}/environment`][0];
      for (const preset of ["baseline", "dark-base", "glossy", "metal"]) {
        retained[`material/${preset}`] = await acquire("E07", material, preset);
        retained[`material-environment/${preset}`] = await acquire("E07", material, preset, { environment: true });
      }
    });
  }
  const normal = repeat[`1/${direct}`][0];
  const pairs = [
    ["half", normal, ["lighting.intensity"]], ["double", normal, ["lighting.intensity"]],
    ["distance2", normal, ["lighting.position.2"]], ["distance3", normal, ["lighting.position.2"]],
    ["angle60", normal, ["material.shapes.0.rotationY"]], ["contactOff", retained.contactOn, ["lighting.shadows"]],
    ["cornellEnvironment", repeat[`1/${cornell}`][0], ["lighting.environment"]],
    ["windowEnvironment", repeat[`1/${windowRoom}`][0], ["lighting.environment"]],
    ...([["dark-base", "color"], ["glossy", "roughness"], ["metal", "metalness"]] as const).flatMap(([preset, property]) => [
      [`material/${preset}`, retained["material/baseline"], [`material.shapes.1.${property}`]] as const,
      [`material-environment/${preset}`, retained["material-environment/baseline"], [`material.shapes.1.${property}`]] as const,
    ]),
    ["material-environment/baseline", retained["material/baseline"], ["lighting.environment"]],
    ["material-environment/metal", retained["material/metal"], ["lighting.environment"]],
  ] as const;
  for (const [key, baseline, allowed] of pairs) {
    const candidate = retained[key];
    expect(candidate.witnesses).toEqual(baseline.witnesses);
    const outputKey = baseline === retained["material/metal"] ? `${key}/ibl-delta` : key;
    comparisons[outputKey] = (["linear", "display"] as const).flatMap(stage =>
      baseline[stage].regions.map(roi => compareRoi(baseline[stage], candidate[stage], roi.id, allowed)));
  }
  const nominal = { half: 0.5, double: 2, distance2: inverseSquare(1, 2), distance3: inverseSquare(1, 3), angle60: diffuseIncidence(60) };
  // The visible face is 10 mm forward. At 60 degrees its axial intercept is 20 mm forward.
  const faceOffset = normal.linear.material.shapes as { size: number[] }[];
  const halfThickness = faceOffset[0].size[2] / 2;
  const axialNormal = 1 - halfThickness;
  const corrected = {
    ...nominal,
    distance2: inverseSquare(axialNormal, 2 - halfThickness),
    distance3: inverseSquare(axialNormal, 3 - halfThickness),
    angle60: nominal.angle60 * inverseSquare(axialNormal, 1 - halfThickness / nominal.angle60),
  };
  for (const [key, expected] of Object.entries(corrected)) {
    expect(comparisons[key].find(row => row.roiId === "coupon")?.ratio).toBeCloseTo(expected, 3);
  }
  expect(normal.knownRgb).toEqual([1.75, 0.375, 0.0625, 1]);
  expect(retained.reinhard.knownRgb).toEqual(normal.knownRgb);
  expect(roiResult(retained.reinhard.linear, "coupon").meanRgb).toEqual(roiResult(normal.linear, "coupon").meanRgb);
  expect(roiResult(retained.reinhard.display, "coupon").meanLuminance)
    .toBeLessThan(roiResult(normal.display, "coupon").meanLuminance);
  for (const key of ["shadow", "area-shadow-floor", "area-contact-floor"]) {
    expect(roiResult(retained.contactOn.linear, key).meanLuminance)
      .toBeLessThan(roiResult(retained.contactOff.linear, key).meanLuminance);
  }
  for (const key of ["cornellEnvironment", "windowEnvironment"]) {
    expect(comparisons[key].find(row => row.roiId === "occluded")?.delta).toBeGreaterThan(0.01);
  }
  for (const [key, rows] of Object.entries(comparisons)) {
    if (!key.includes("material/") && !key.startsWith("material-environment/")) continue;
    if (key.endsWith("baseline") || key.endsWith("ibl-delta")) continue;
    for (const row of rows.filter(row => row.roiId.includes("reference"))) expect(Math.abs(row.delta)).toBeLessThan(1e-5);
  }
  const repeatability = [];
  for (const { key } of conditions) {
    const reference = repeat[`1/${key}`][0];
    const launches = new Set<string>();
    for (const session of [1, 2, 3]) {
      const batch = repeat[`${session}/${key}`];
      launches.add(batch[0].generation);
      expect(batch.every(frame => frame.generation === batch[0].generation)).toBe(true);
      expect(batch.map(frame => frame.draw)).toEqual([...new Set(batch.map(frame => frame.draw))].sort((a, b) => a - b));
      for (const frame of batch) for (const stage of ["linear", "display"] as const) {
        const tolerance = stage === "linear" ? 1e-5 : ratioFloor;
        for (const roi of frame[stage].regions) {
          const row = compareRoi(reference[stage], frame[stage], roi.id);
          expect(Math.abs(row.delta)).toBeLessThanOrEqual(tolerance);
          expect(Math.max(...row.rgbDelta.map(Math.abs))).toBeLessThanOrEqual(tolerance);
          repeatability.push({ ...row, session, tolerance });
        }
      }
    }
    expect(launches.size).toBe(3);
  }
  const contrast = (run: RunManifest) => brightnessRatio(
    roiResult(run, "area-lit-floor").meanLuminance, roiResult(run, "area-shadow-floor").meanLuminance, ratioFloor,
  );
  await report(attempt, "controlled", { nominal, corrected, comparisons, repeatability,
    contrast: [contrast(retained.contactOn.linear), contrast(retained.contactOff.linear)], retained, repeat });
});

async function captureThroughput(page: Page, attempt: TestInfo, session: number, aperture: typeof throughputFixture.apertures[number], exposure?: 1 | 2) {
  const host = page.locator("#fixture");
  await page.getByLabel("Aperture").selectOption(String(aperture));
  if (exposure !== undefined) await page.getByLabel("HDR display exposure").selectOption(String(exposure));
  const requestSuffix = exposure === undefined ? `:f${aperture}` : `:f${aperture}:exposure${exposure}`;
  await expect(host).toHaveAttribute("data-research-ready", new RegExp(`${requestSuffix}$`));
  await host.evaluate((element: HTMLElement) => {
    delete window.rq1bThroughputFrame;
    element.dataset.researchArm = element.dataset.researchReady;
  });
  await page.waitForFunction(aperture => window.rq1bThroughputFrame?.aperture === aperture, aperture);
  const frame = await page.evaluate(() => window.rq1bThroughputFrame!);
  const png = pngBytes(frame.canvasPng);
  const { stats, width, height, encodedMean } = await page.evaluate(({ bytes, hdr }) =>
    window.measureLightingThroughput(bytes, "PNG serialized in the accepted completed WebGL2 blit callback; decoded through sRGB Canvas2D", hdr),
  { bytes: png.toString("base64"), hdr: exposure !== undefined });
  expect(frame.resourceGeneration).toBeGreaterThan(0);
  expect(frame.target.every(n => n > 0)).toBe(true);
  expect(frame.gain).toBeGreaterThan(0);
  expect(stats.status).toBe("SUPPORTED");
  expect(stats.excludedCount).toBe(0);
  const run = await attachRun(page, attempt, {
    subject: { kind: "fixture", id: throughputFixture.id, version: fixtureVersion },
    experiment: exposure === undefined ? "E08/E12" : "E08-development-HDR",
    preset: exposure === undefined ? `f${aperture}` : `f${aperture}-exposure-${exposure}`, surface: "ground-glass", renderer,
    camera: throughputCamera(aperture),
    lighting: { profileSource: throughputFixture.cameraReference, profile: "Inherited world and teaching rigs",
      displayExposure: exposure ?? null },
    material: { dimensionsMm: throughputFixture.sizeMm, color: throughputFixture.color, model: "Lambert" },
    contributions: [{
      categories: ["direct", "environment", "teaching", "material-response", "optical-throughput", "display-transform"],
      separation: "composite", notes: "Aperture is the only changed control within a sweep.",
    }],
    resolution: { requested: [500, 400], image: [width, height], target: frame.target, dpr: 1 },
    quality: "standard", warmup: "One accepted completed blit before arming the next completed frame.",
    sampling: `Session ${session}; completed frame ${frame.frameId}; request ${frame.requestId}; resource generation ${frame.resourceGeneration}.`,
    regions: [throughputRegion],
    results: [{ roiId: throughputRegion.id, metric: "roi-statistics", ...stats }, ...(exposure === undefined ? [{
      metric: "matched-intermediate-rgb", status: "NOT_VERIFIED" as const,
      reason: "No qualified corresponding standard-pipeline intermediate sample is captured.",
    }] : [])],
    diagnostics: { relativeIlluminanceGain: frame.gain },
    limitations: [throughputFixture.limitations, "Relative gain is a scalar diagnostic, separate from the RGB acquisition."],
  }, png, frame.device);
  const { canvasPng: _png, ...identity } = frame;
  return { run, ...identity, encodedMean };
}

function pageCadence(page: Page) {
  return page.evaluate(async () => {
    const times: number[] = [];
    await new Promise<void>(resolve => {
      function frame(timestamp: number) {
        times.push(timestamp);
        if (times.length === 31) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    return times.slice(1).map((timestamp, i) => timestamp - times[i]);
  });
}

test("E08 Ground Glass aperture sweep and E12 fresh-process confirmation", async ({ baseURL }, attempt) => {
  test.setTimeout(180_000);
  type Throughput = Awaited<ReturnType<typeof captureThroughput>>;
  type Observation = Throughput & {
    ideal: number; gainRatio: number; comparison: ReturnType<typeof compareRoi>;
    encodedRatio: number; predictedLuminance: number;
  };
  const groups: { session: number; reference: Throughput; cadence: ReturnType<typeof summarizeTimes>; observations: Observation[] }[] = [];
  for (const session of [1, 2, 3]) {
    await freshSession(baseURL, async page => {
      await page.goto(`${fixturePath}?fixture=${throughputFixture.id}&rttDiagnostics=1&rq1b=1`);
      const reference = await captureThroughput(page, attempt, session, 11);
      const cadence = summarizeTimes(await pageCadence(page));
      const observations = [];
      const apertures = session === 1 ? throughputFixture.apertures : [11, 22, 11] as const;
      let prior = Number(reference.frameId.split(":").at(-1));
      let priorAperture: number = reference.aperture;
      for (const aperture of apertures) {
        const observation = await captureThroughput(page, attempt, session, aperture);
        const ordinal = Number(observation.frameId.split(":").at(-1));
        expect(ordinal).toBeGreaterThan(prior);
        prior = ordinal;
        expect(observation.generationId).toBe(reference.generationId);
        expect(observation.resourceGeneration).toBe(reference.resourceGeneration);
        const ideal = apertureThroughput(11, aperture);
        const gainRatio = observation.gain / reference.gain;
        expect(gainRatio).toBeCloseTo(ideal, 8);
        const comparison = compareRoi(reference.run, observation.run, throughputRegion.id, ["camera.aperture"]);
        if (aperture === 11) expect(Math.abs(comparison.delta)).toBeLessThanOrEqual(ratioFloor);
        const encodedRatio = observation.encodedMean / reference.encodedMean;
        const quantizedPrediction = Math.round(reference.encodedMean * 255 * gainRatio) / 255;
        const predictedLuminance = quantizedPrediction <= 0.04045 ? quantizedPrediction / 12.92
          : ((quantizedPrediction + 0.055) / 1.055) ** 2.4;
        const completedLatencyMs = priorAperture === aperture ? null : observation.completedLatencyMs;
        if (priorAperture !== aperture) expect(completedLatencyMs).toBeGreaterThan(0);
        priorAperture = aperture;
        observations.push({ ...observation, completedLatencyMs, ideal, gainRatio, comparison, encodedRatio, predictedLuminance });
      }
      groups.push({ session, reference, cadence, observations });
    });
  }
  const [primary] = groups;
  expect(new Set(groups.map(group => group.reference.generationId)).size).toBe(3);
  const confirmations = groups.flatMap(({ observations, session }) => observations.filter(row => row.aperture === 11 || row.aperture === 22)
    .map(row => {
      const baseline = primary.observations.find(first => first.aperture === row.aperture);
      if (!baseline) throw new Error("Missing primary repeatability observation");
      const matched = compareRoi(baseline.run, row.run, throughputRegion.id);
      expect(Math.abs(matched.delta)).toBeLessThanOrEqual(ratioFloor);
      return { ...matched, session, tolerance: ratioFloor };
    }));
  const changeLatencies = groups.flatMap(group => group.observations.flatMap(row =>
    row.completedLatencyMs === null ? [] : [row.completedLatencyMs]));
  await report(attempt, "throughput", { groups, confirmations, changeLatency: summarizeTimes(changeLatencies) });
});

test("E08 development HDR matched stage and display-exposure controls", async ({ page }, attempt) => {
  test.setTimeout(100_000);
  await page.goto(`${fixturePath}?fixture=${throughputFixture.id}&rttDiagnostics=1&rq1b=1&hdr=1`);
  const captures = [
    await captureThroughput(page, attempt, 1, 11, 1),
    await captureThroughput(page, attempt, 1, 22, 1),
    await captureThroughput(page, attempt, 1, 11, 2),
  ];
  const [normal, stopped, exposed] = captures;
  const [normalProbe, stoppedProbe, exposedProbe] = captures.map(capture => capture.hdr);
  if (!normalProbe || !stoppedProbe || !exposedProbe) throw new Error("Missing matched HDR stage probes");
  for (const capture of captures) {
    expect(capture.hdr?.requestId).toBe(capture.requestId);
    expect(capture.hdr?.frameId).toBe(capture.frameId);
    expect(capture.hdr?.resourceGeneration).toBe(capture.resourceGeneration);
    expect(capture.hdr?.camera).toEqual(normalProbe.camera);
  }
  const mean = (values: readonly number[]) => values.reduce((sum, value, index) =>
    index % 4 === 3 ? sum : sum + value, 0) / 12;
  const stageRatios = normalProbe.stages.map((stage, i) => {
    const baseline = mean(stage.rgba);
    expect(baseline).toBeGreaterThan(0.01);
    const stoppedRatio = mean(stoppedProbe.stages[i].rgba) / baseline;
    expect(exposedProbe.stages[i]).toEqual(stage);
    expect(stoppedRatio).toBeCloseTo(stage.stage === "composite" ? 0.25 : 1, 3);
    return { stage: stage.stage, stoppedRatio };
  });
  expect(stopped.hdr?.gain).toBeCloseTo(normalProbe.gain / 4, 9);
  const changedDisplay = compareRoi(normal.run, exposed.run, throughputRegion.id, ["lighting.displayExposure"]);
  expect(changedDisplay.delta).toBeGreaterThan(0.01);
  await report(attempt, "hdr", { captures, stageRatios, changedDisplay,
    scope: "Development RGBA16F branch. The centered 2×2 RGB patch is symmetric under the Raw-axis reversal on the neutral planar target." });
});

async function attributes(locator: Locator) {
  return locator.evaluate(node => Object.fromEntries(
    [...node.attributes].filter(attr => attr.name.startsWith("data-")).map(attr => [attr.name, attr.value]),
  ));
}

const routeCases = [
  {
    scene: tableTiltScene, experiment: "E09", schema: 1,
    teaching: {
      ...TEACHING_PRESENTATION_LIGHTING_PROFILE, id: "table-tilt-studio-daylight",
      fill: { skyColor: "#fffbf3", groundColor: "#b3a090", intensity: 1.14 },
      key: { ...TEACHING_PRESENTATION_LIGHTING_PROFILE.key, color: "#ffe7c8", intensity: 1.07 },
    },
    materialState: "Seeded tabletop, cards, props and room materials",
    observer: [
      ["table-field", [0.665, 0.54, 0.705, 0.575], "Exposed tabletop finish clear of cards"],
      ["floor-field", [0.11, 0.716, 0.151, 0.748], "Low floor field beside the table"],
    ],
    groundGlass: [
      ["table-field", [0.44, 0.20, 0.49, 0.23], "Raw tabletop field between props"],
      ["wall-field", [0.72, 0.56, 0.78, 0.62], "Raw wall field below the tabletop projection"],
    ],
  },
  {
    scene: interiorCornerScene, experiment: "E10", schema: 2,
    teaching: TEACHING_PRESENTATION_LIGHTING_PROFILE,
    materialState: "Seeded plaster, floor and room finishes",
    observer: [
      ["side-wall", [0.235, 0.35, 0.29, 0.40], "Side wall away from frames and door"],
      ["floor-field", [0.50, 0.77, 0.56, 0.83], "Foreground floor in the open room"],
    ],
    groundGlass: [
      ["dark-cabinet", [0.27, 0.36, 0.33, 0.44], "Raw dark cabinet front below handle"],
      ["lit-wall", [0.60, 0.46, 0.66, 0.51], "Raw bright wall beside pendant"],
    ],
  },
] as const;

for (const route of routeCases) test(`${route.experiment} public ${route.scene.id} Observer and Ground Glass`, async ({ page }, attempt) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const url = `/simulator/free/${route.scene.id}?seed=20261210&sv=${route.schema}&rttDiagnostics=1`;
  await page.goto(url);
  const observer = page.getByTestId("scene-canvas");
  const groundGlass = page.getByTestId("ground-glass-rtt");
  const variation = page.getByTestId("scene-variation-controls");
  const aperture = page.locator("[data-selected-aperture]");
  await expect(observer).toHaveAttribute("data-observer-renderer-status", "active", { timeout: 90_000 });
  await expect(variation).toHaveAttribute("data-active-seed", "20261210");
  await expect(variation).toHaveAttribute("data-active-schema", String(route.schema));
  await expect(aperture).toHaveAttribute("data-selected-aperture", String(route.scene.cameraPreset.aperture));
  await expect(observer).toHaveAttribute("data-observer-execution-backend", "webgl2");
  await expect(groundGlass).toHaveAttribute("data-rtt-scene-id", route.scene.id);
  await expect(groundGlass).toHaveAttribute("data-rtt-final-contentful", "true", { timeout: 60_000 });
  await expect(page.getByRole("radio", { name: "Raw Ground Glass", exact: true })).toBeChecked();

  const quality = await page.getByRole("combobox", { name: "Render quality", exact: true }).inputValue();
  const overlayTrigger = page.getByRole("button", { name: "View overlays", exact: true });
  await overlayTrigger.click();
  const overlays = page.getByTestId("scene-overlay-collapsed");
  const active = overlays.locator('button[aria-pressed="true"]');
  for (let count = await active.count(); count > 0; count--) {
    await active.first().click();
    await expect(active).toHaveCount(count - 1);
  }
  await overlayTrigger.click();
  const cadence = summarizeTimes(await pageCadence(page));
  const decoder = await page.context().newPage();
  await decoder.goto(fixturePath);
  await decoder.waitForFunction(() => typeof window.measureLightingRasterPng === "function");
  await page.bringToFront();
  const runs = [];
  for (const surface of ["observer", "ground-glass"] as const) {
    const isObserver = surface === "observer";
    const host = isObserver ? observer : groundGlass;
    const definitions = isObserver ? route.observer : route.groundGlass;
    const canvas = host.locator("canvas");
    await expect(canvas).toHaveCount(1);
    const backing = await canvas.evaluate((element: HTMLCanvasElement) => {
      const gl = element.getContext("webgl2");
      if (!gl || gl.isContextLost()) throw new Error("Public capture requires active WebGL2");
      const debug = gl.getExtension("WEBGL_debug_renderer_info");
      return { size: [element.width, element.height] as const, dpr: devicePixelRatio,
        hardware: [gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER), gl.getParameter(gl.VERSION)].join(" | ") };
    });
    const before = await attributes(host);
    const start = performance.now();
    const png = await canvas.screenshot({
      animations: "disabled", scale: "css",
      style: "body * { visibility: hidden !important; } body :is([data-testid='scene-canvas'], [data-testid='ground-glass-rtt']) canvas { visibility: visible !important; }",
    });
    const screenshotMs = performance.now() - start;
    const after = await attributes(host);
    const identityKeys = isObserver
      ? ["data-observer-renderer-generation", "data-observer-camera-position", "data-orbit-target"]
      : ["data-renderer-generation", "data-frame-request-id", "data-rtt-resource-generation", "data-rtt-camera-position", "data-rtt-sanity-state"];
    for (const key of identityKeys) expect(after[key]).toBe(before[key]);
    const orientation = isObserver ? "camera-upright" : "raw";
    const provenance: Provenance = {
      surface, orientation, domain: "display-referred", encoding: "srgb", units: "relative-display", calibration: "none",
      stage: isObserver ? "public-observer-canvas" : "public-ground-glass-canvas",
      transforms: [isObserver ? "Observer presentation" : "Ground Glass processing and presentation", "Browser screenshot in sRGB"],
      acquisition: "Playwright clipped canvas PNG after renderer/RTT readiness, decoded with Canvas2D",
      limitations: ["Surface-specific projected rectangles. No cross-surface point correspondence."],
    };
    const regions: Region[] = definitions.map(([id, bounds, purpose]) => ({
      id, bounds, purpose, subjectId: route.scene.id, surface, orientation,
      coordinates: "normalized-top-left", exclusions: "Fixed viewport, view, seed, and presentation. Compare on this surface only.",
    }));
    const decoded = await decoder.evaluate(({ bytes, id, regions, provenance }) =>
      window.measureLightingRasterPng(bytes, id, regions, provenance),
    { bytes: png.toString("base64"), id: route.scene.id, regions, provenance });
    for (const { stats } of decoded.results) {
      expect(stats.status).toBe("SUPPORTED");
      expect(stats.excludedCount).toBe(0);
    }
    const run = await attachRun(page, attempt, {
      subject: { kind: "production-scene", id: route.scene.id, version: `variation-schema-${route.schema}` },
      experiment: route.experiment, preset: "initial-public-free-mode", surface, renderer,
      camera: { ...DEFAULT_CAMERA_STATE, ...route.scene.cameraPreset, activeSceneId: route.scene.id,
        projectionWitness: Object.fromEntries(identityKeys.map(key => [key, before[key] ?? null])) },
      lighting: { world: resolveSceneWorldIllumination(route.scene.id), teachingProfile: route.teaching,
        observerEnvironmentStatus: isObserver ? before["data-observer-environment-status"] ?? null : null },
      material: { description: route.materialState, seed: 20261210, schema: route.schema, assets: route.scene.assets.map(asset => asset.id) },
      contributions: [{
        categories: isObserver ? ["direct", "environment", "teaching", "material-response", "display-transform"]
          : ["direct", "environment", "teaching", "material-response", "optical-throughput", "display-transform"],
        separation: "composite", notes: "Default public profile without a light-isolation intervention.",
      }],
      resolution: { requested: backing.size, image: decoded.image, target: isObserver ? null
        : [Number(before["data-rtt-internal-width"]), Number(before["data-rtt-internal-height"])], dpr: backing.dpr },
      quality, warmup: "Runtime ready and 30 animation-frame intervals before screenshot acquisition.",
      sampling: "One unobscured canvas PNG with stable renderer and camera diagnostics bracketing capture. Observer overlays disabled using public controls.",
      regions, results: decoded.results.map(({ id, stats }) => ({ roiId: id, metric: "roi-statistics", ...stats })),
      limitations: provenance.limitations,
    }, png, backing.hardware);
    await writeFile(attempt.outputPath(`${route.scene.id}-${surface}.png`), png);
    runs.push({ run, before, screenshotMs });
  }
  await expect(aperture).toHaveAttribute("data-selected-aperture", String(route.scene.cameraPreset.aperture));
  await expect(variation).toHaveAttribute("data-active-seed", "20261210");
  await report(attempt, route.experiment, { url, cadence, runs });
});
