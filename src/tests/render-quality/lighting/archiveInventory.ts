import { isDeepStrictEqual } from "node:util";
import type { RunManifest } from "./manifest";
import { ratioFloor, roiResult, summarizeTimes } from "./comparison";
import { apertureThroughput, brightnessRatio, diffuseIncidence, inverseSquare } from "./measurement";

type Times = ReturnType<typeof summarizeTimes>;
type Row = {
  baselineRunId: string; interventionRunId: string; roiId: string; allowedChanges: string[];
  delta: number; rgbDelta: number[]; session?: number; tolerance?: number;
};
type Raster = {
  display: RunManifest; linear: RunManifest; generation: string; draw: number; knownRgb?: number[];
  capabilities: { nativeGpuEntryPoint: boolean; timerQueryExtension: boolean; floatColorAttachment: boolean };
  timing: { cpuSubmit: Times | null; readbackMs: number };
};
type Controlled = {
  repeat: Record<string, Raster[]>; retained: Record<string, Raster>; comparisons: Record<string, Row[]>;
  repeatability: Row[]; nominal: Record<string, number>; corrected: Record<string, number>; contrast: (number | null)[];
};
type Probe = { stage: string; storage: { width: number; height: number; type: number; format: number }; bounds: number[]; origin: string; rgba: number[] };
type Frame = {
  run: RunManifest; generationId: string; frameId: string; requestId: string; resourceGeneration: number;
  gain: number; encodedMean: number; aperture: number; target: number[]; completedLatencyMs: number | null;
  hdr: { frameId: string; requestId: string; resourceGeneration: number; camera: unknown; exposure: number; gain: number; stages: Probe[] } | null;
};
type Observation = Frame & { comparison: Row; ideal: number; gainRatio: number; encodedRatio: number; predictedLuminance: number };
type Group = { session: number; observations: Observation[]; cadence: Times; reference: Frame };
type Datasets = {
  controlled: Controlled; throughput: { groups: Group[]; confirmations: Row[]; changeLatency: Times };
  hdr: { captures: Frame[]; stageRatios: { stage: string; stoppedRatio: number }[]; changedDisplay: Row };
  E09: PublicBaseline; E10: PublicBaseline;
};
type PublicBaseline = { url: string; cadence: Times; runs: { run: RunManifest; screenshotMs: number }[] };
function check(condition: unknown, label: string): asserts condition {
  if (!condition) throw new RangeError(`Invalid RQ1-B inventory: ${label}`);
}
const same = (a: unknown, b: unknown, label: string) => check(isDeepStrictEqual(a, b), label);
const finite = (n: number) => Number.isFinite(n) && n >= 0;
const close = (a: number, b: number, label: string, tolerance = 1e-12) =>
  check(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance, label);
function timing(t: Times, count: number) {
  check(t.count === count && [t.min, t.p50, t.p95, t.max].every(finite) &&
    t.min <= t.p50 && t.p50 <= t.p95 && t.p95 <= t.max, "timing percentile summary");
}
const stages = ["linear", "display"] as const;
const direct = "direct-illumination-calibration", cornell = "cornell-box", windowRoom = "window-lit-interior";
const contact = "occlusion-contact-shadows", material = "material-response";
const conditions = [direct, cornell, windowRoom, cornell + "/environment", windowRoom + "/environment"];
const neutral = { kind: "constant-equirectangular-pmrem", size: [16, 8], linearRgb: [0.25, 0.25, 0.25], intensity: 1 };
const target = "target-centre";
const mean = (run: RunManifest, id: string) => roiResult(run, id).meanLuminance;
function keys(obj: object, names: string[], label: string) {
  same(Object.keys(obj).sort(), [...names].sort(), label);
}

type Link = { baseline: RunManifest; intervention: RunManifest; roi: string; allowed: string[]; session?: number; tolerance?: number };
const linkKey = (a: string, b: string, roi: string) => JSON.stringify([a, b, roi]);

// Arithmetic is replayed by the archive verifier. Bind each replayed row to the
// particular experimental group/ROI it claims to represent, exactly once.
function relationships(rows: Row[], expected: Link[], label: string) {
  const wanted = new Map(expected.map(link => [linkKey(link.baseline.runId, link.intervention.runId, link.roi), link]));
  check(wanted.size === expected.length && rows.length === wanted.size, label + " count or duplicate draws");
  const counts = { total: rows.length, self: 0, withinSession: 0, betweenSessions: 0, maxAbsDelta: 0, maxAbsRgbDelta: 0 };
  for (const row of rows) {
    const key = linkKey(row.baselineRunId, row.interventionRunId, row.roiId);
    const link = wanted.get(key);
    check(link, label + " run association");
    wanted.delete(key);
    same(row.allowedChanges, link.allowed, label + " intervention");
    if (link.session === undefined) continue;
    check(row.session === link.session && row.tolerance === link.tolerance, label + " session or tolerance");
    const delta = Math.abs(row.delta), rgb = Math.max(...row.rgbDelta.map(Math.abs));
    check(delta <= link.tolerance! && rgb <= link.tolerance!, label + " exceeds tolerance");
    counts.maxAbsDelta = Math.max(counts.maxAbsDelta, delta);
    counts.maxAbsRgbDelta = Math.max(counts.maxAbsRgbDelta, rgb);
    if (row.baselineRunId === row.interventionRunId) counts.self++;
    else if (row.session === 1) counts.withinSession++;
    else counts.betweenSessions++;
  }
  return counts;
}
const fixtureLinks = (a: Raster, b: Raster, allowed: string[], session?: number) =>
  stages.flatMap(stage => a[stage].regions.map(({ id }) => ({
    baseline: a[stage], intervention: b[stage], roi: id, allowed, session,
    tolerance: stage === "linear" ? 1e-5 : ratioFloor,
  })));
type Visit = (run: RunManifest, id: string, experiment: string, preset: string) => void;

function verifyControlled(d: Controlled, visit: Visit) {
  const ref = (key: string) => d.repeat["1/" + key][0];
  const { retained: r } = d;
  const draws = new Set<string>(), sessions = new Map<number, string>();
  function raster(f: Raster, id: string, exp: string, preset: string, env: boolean, session = 1) {
    check(typeof f.generation === "string" && f.generation.length > 0 && Number.isSafeInteger(f.draw) && f.draw > 0, "draw identity");
    for (const stage of stages) {
      const run = f[stage];
      visit(run, id, exp, preset);
      check(run.subject.kind === "fixture" && run.surface === "fixture-webgl" &&
        run.sampling === `Session ${session}, WebGL context ${f.generation}, draw ${f.draw}.`, "fixture draw/session association");
      same(run.lighting.environment, env ? neutral : null, "fixture environment");
      check(run.results.every(result => result.status === "SUPPORTED" && result.provenance.stage ===
        (stage === "linear" ? "fixture-linear-rgba32f" : "default-framebuffer")), "fixture signal stages");
    }
    for (const field of ["subject", "camera", "lighting", "material", "regions", "environment"] as const) {
      same(f.linear[field], f.display[field], "matched raster pair " + field);
    }
    same(f.capabilities, { nativeGpuEntryPoint: true, timerQueryExtension: false, floatColorAttachment: true }, "E11 WebGL2 capability declaration");
    check(finite(f.timing.readbackMs), "readback timing");
  }
  const repeatLinks: Link[] = [];
  keys(d.repeat, [1, 2, 3].flatMap(s => conditions.map(key => s + "/" + key)), "E12 repeat groups");
  for (const session of [1, 2, 3]) for (const condition of conditions) {
    const [id, env] = condition.split("/");
    const batch = d.repeat[session + "/" + condition];
    check(batch.length === 3, "E12 draws per session");
    const generation = sessions.get(session) ?? batch[0].generation;
    sessions.set(session, generation);
    for (const [i, frame] of batch.entries()) {
      raster(frame, id, env ? (id === cornell ? "E05/E12" : "E06/E12") : "E12", "baseline", !!env, session);
      const drawId = frame.generation + "/" + frame.draw;
      check(frame.generation === generation && !draws.has(drawId) && (!i || frame.draw > batch[i - 1].draw), "E12 distinct draw identity");
      draws.add(drawId);
      if (i === 0) timing(frame.timing.cpuSubmit!, 30);
      else same(frame.timing.cpuSubmit, null, "untimed draw");
      repeatLinks.push(...fixtureLinks(ref(condition), frame, [], session));
    }
  }
  check(new Set(sessions.values()).size === 3, "E12 independent fixture sessions");
  const repeats = relationships(d.repeatability, repeatLinks, "E12 fixture repeat");
  const baseline = ref(direct);
  const pairKeys: string[] = [];
  const pair = (key: string, from: Raster, to: Raster, property: string) => {
    pairKeys.push(key);
    relationships(d.comparisons[key], fixtureLinks(from, to, [property]), key);
  };
  const expected = [
    ["half", direct, "E01", "half-intensity", "lighting.intensity"],
    ["double", direct, "E01", "double-intensity", "lighting.intensity"],
    ["distance2", direct, "E02", "distance-2m", "lighting.position.2"],
    ["distance3", direct, "E02", "distance-3m", "lighting.position.2"],
    ["angle60", direct, "E03", "incidence-60deg", "material.shapes.0.rotationY"],
    ["contactOff", contact, "E04", "shadows-off", "lighting.shadows"],
  ];
  raster(r.contactOn, contact, "E04", "baseline", false);
  for (const [key, id, exp, preset, property] of expected) {
    raster(r[key], id, exp, preset, false);
    pair(key, id === contact ? r.contactOn : baseline, r[key], property);
  }
  const shapes = (run: RunManifest) => run.material.shapes as { size: number[]; rotationY?: number; color?: string; metalness?: number; roughness?: number }[];
  const lightZ = (f: Raster) => (f.linear.lighting.position as number[])[2];
  const intensity = (f: Raster) => f.linear.lighting.intensity as number;
  const theta = shapes(r.angle60.linear)[0].rotationY!;
  close(theta, Math.PI / 3, "60-degree intervention");
  same([lightZ(baseline), lightZ(r.distance2), lightZ(r.distance3)], [1, 2, 3], "distance interventions");
  const nominal = { half: intensity(r.half) / intensity(baseline), double: intensity(r.double) / intensity(baseline),
    distance2: inverseSquare(1, 2), distance3: inverseSquare(1, 3), angle60: diffuseIncidence(60) };
  same([nominal.half, nominal.double], [0.5, 2], "intensity interventions");
  const offset = shapes(baseline.linear)[0].size[2] / 2;
  const corrected = { ...nominal, distance2: inverseSquare(1-offset, 2-offset), distance3: inverseSquare(1-offset, 3-offset),
    angle60: nominal.angle60 * inverseSquare(1-offset, 1-offset / nominal.angle60) };
  for (const key of Object.keys(nominal) as (keyof typeof nominal)[]) {
    close(d.nominal[key], nominal[key], "nominal " + key);
    close(d.corrected[key], corrected[key], "geometry correction " + key);
    close(mean(r[key].linear, "coupon") / mean(baseline.linear, "coupon"), corrected[key], key + " coupon response", 0.0005);
  }
  same([r.contactOn.linear.lighting.shadows, r.contactOff.linear.lighting.shadows], [true, false], "shadow control");
  const contrast = [r.contactOn, r.contactOff].map(f => brightnessRatio(mean(f.linear, "area-lit-floor"), mean(f.linear, "area-shadow-floor"), ratioFloor));
  same(d.contrast, contrast, "E04 contrast with denominator floor");
  const controlMeans: Record<string, [number, number]> = {};
  for (const [fixture, key, probes] of [
    [cornell, "cornellEnvironment", [["direct", .15155, .24068], ["occluded", 0, .08913], ["near-red", .07256, .16169], ["near-green", .07256, .16169]]],
    [windowRoom, "windowEnvironment", [["window-lit", .13311, .22224], ["occluded", 0, .08913], ["sill-shadow", 0, .08913]]],
  ] as const) {
    for (const stage of stages) same(r[key][stage].runId, ref(fixture + "/environment")[stage].runId, key + " reference");
    pair(key, ref(fixture), r[key], "lighting.environment");
    for (const [id, a, b] of probes) {
      const values: [number, number] = [mean(ref(fixture).linear, id), mean(r[key].linear, id)];
      // Compare to the five-decimal published values at their actual reporting precision.
      close(values[0], a, key + "/" + id, .000005);
      close(values[1], b, key + "/" + id, .000005);
      controlMeans[fixture + "/" + id] = values;
    }
  }
  for (const env of [false, true]) {
    const prefix = env ? "material-environment/" : "material/";
    raster(r[prefix + "baseline"], material, "E07", "baseline", env);
    for (const [preset, prop, value] of [["dark-base", "color", "#444444"], ["glossy", "roughness", .2], ["metal", "metalness", 1]] as const) {
      const key = prefix + preset;
      raster(r[key], material, "E07", preset, env);
      same(shapes(r[key].linear)[1][prop], value, key + " material intervention");
      pair(key, r[prefix + "baseline"], r[key], "material.shapes.1." + prop);
    }
  }
  pair("material-environment/baseline", r["material/baseline"], r["material-environment/baseline"], "lighting.environment");
  pair("material-environment/metal/ibl-delta", r["material/metal"], r["material-environment/metal"], "lighting.environment");
  keys(d.comparisons, pairKeys, "directed experiment groups");
  raster(r.reinhard, direct, "acquisition-control", "baseline", false);
  raster(r.doubleRaster, direct, "ROI-resolution-sensitivity", "baseline", false);
  raster(r.contactDoubleRaster, contact, "ROI-resolution-sensitivity", "baseline", false);
  for (const frame of [baseline, r.reinhard]) same(frame.knownRgb, [1.75, .375, .0625, 1], "known float control");
  same(roiResult(r.reinhard.linear, "coupon").meanRgb, roiResult(baseline.linear, "coupon").meanRgb, "linear presentation control");
  check(mean(r.reinhard.display, "coupon") < mean(baseline.display, "coupon"), "display presentation intervention");
  return { fixtureRepeats: repeats, controlMeans };
}

function verifyThroughput(data: Datasets, visit: Visit) {
  const { groups, confirmations, changeLatency } = data.throughput;
  const apertures = [5.6, 8, 11, 16, 22, 32], latencies: number[] = [], repeatLinks: Link[] = [];
  const generations = new Set<string>(), identities = new Set<string>();
  function frame(f: Frame, aperture: number, session: number, exposure?: number) {
    const hdr = exposure !== undefined;
    const preset = "f" + aperture + (hdr ? "-exposure-" + exposure : "");
    visit(f.run, "photographic-throughput", hdr ? "E08-development-HDR" : "E08/E12", preset);
    const ordinal = Number(f.frameId.split(":").at(-1));
    check(f.run.subject.kind === "fixture" && f.run.surface === "ground-glass" &&
      f.aperture === aperture && f.run.camera.aperture === aperture && f.run.lighting.displayExposure === (exposure ?? null) &&
      f.frameId === f.generationId + ":frame:" + ordinal && Number.isSafeInteger(ordinal) && ordinal > 0 &&
      f.requestId === f.generationId + ":f" + aperture + (hdr ? ":exposure" + exposure : "") &&
      Number.isSafeInteger(f.resourceGeneration) && f.resourceGeneration > 0 &&
      f.run.sampling === `Session ${session}; completed frame ${f.frameId}; request ${f.requestId}; resource generation ${f.resourceGeneration}.` &&
      f.gain > 0 && f.gain === f.run.diagnostics?.relativeIlluminanceGain && finite(f.encodedMean) && f.encodedMean <= 1 &&
      !identities.has(f.frameId), "E08 frame, request, and session identity");
    identities.add(f.frameId);
    same(f.run.resolution.target, f.target, "Ground Glass target size");
    const result = roiResult(f.run, target);
    check(result.provenance.stage === "processed-ground-glass-canvas" && result.provenance.orientation === "raw", "Ground Glass display reference");
    if (!hdr) {
      check(f.hdr === null && f.run.results.some(r => r.metric === "matched-intermediate-rgb" && r.status === "NOT_VERIFIED"),
        "standard intermediate remains unverified");
    }
    return ordinal;
  }
  same(groups.map(g => g.session), [1, 2, 3], "E08 session inventory");
  const standardSweep: Record<string, { gain: number; displayLinear: number; encodedRatio: number }> = {};
  for (const { session, reference, observations, cadence } of groups) {
    timing(cadence, 30);
    let prior = frame(reference, 11, session), previousAperture = 11;
    check(reference.encodedMean > 0 && !generations.has(reference.generationId), "E12 independent Ground Glass sessions");
    generations.add(reference.generationId);
    same(observations.map(f => f.aperture), session === 1 ? apertures : [11, 22, 11], "E08 sweep");
    for (const f of observations) {
      const ordinal = frame(f, f.aperture, session);
      check(ordinal > prior && f.generationId === reference.generationId && f.resourceGeneration === reference.resourceGeneration,
        "E08 ordered matched frames");
      prior = ordinal;
      if (f.aperture !== previousAperture) {
        check(f.completedLatencyMs !== null && finite(f.completedLatencyMs) && f.completedLatencyMs > 0, "changed-aperture latency");
        latencies.push(f.completedLatencyMs);
      } else same(f.completedLatencyMs, null, "unchanged-aperture latency");
      previousAperture = f.aperture;
      relationships([f.comparison], [{ baseline: reference.run, intervention: f.run, roi: target, allowed: ["camera.aperture"] }], "E08 aperture comparison");
      close(f.ideal, apertureThroughput(11, f.aperture), "ideal aperture response");
      close(f.gainRatio, f.gain / reference.gain, "measured gain response");
      close(f.gainRatio, f.ideal, "gain follows aperture");
      close(f.encodedRatio, f.encodedMean / reference.encodedMean, "encoded response");
      const predictedCode = Math.round(reference.encodedMean * 255 * f.gainRatio) / 255;
      close(f.predictedLuminance, predictedCode <= .04045 ? predictedCode / 12.92 : ((predictedCode + .055) / 1.055) ** 2.4, "quantized prediction");
      if (session === 1) standardSweep["f" + f.aperture] = { gain: f.gainRatio, displayLinear: mean(f.run, target), encodedRatio: f.encodedRatio };
      if (f.aperture === 11 || f.aperture === 22) {
        const baseline = groups[0].observations.find(first => first.aperture === f.aperture)!;
        repeatLinks.push({ baseline: baseline.run, intervention: f.run, roi: target, allowed: [], session, tolerance: ratioFloor });
      }
    }
  }
  same(changeLatency, summarizeTimes(latencies), "changed-aperture latency summary");
  const published = [.29928790, .06636488, .02022314, .00604883, .00301336, .00149572];
  apertures.forEach((n, i) => close(standardSweep["f" + n].displayLinear, published[i], "published standard sweep", .000000005));
  close(standardSweep.f22.encodedRatio, .25, "f/22 encoded response");
  const groundGlassRepeats = relationships(confirmations, repeatLinks, "E12 Ground Glass confirmation");
  const { captures, stageRatios, changedDisplay } = data.hdr;
  check(captures.length === 3, "HDR capture inventory");
  const [normal, stopped, exposed] = captures;
  const stageNames = ["scene", "far", "composite"];
  const probeMeans = captures.map((f, i) => {
    const exposure = i === 2 ? 2 : 1;
    frame(f, i === 1 ? 22 : 11, 1, exposure);
    const probe = f.hdr;
    check(probe && probe.frameId === f.frameId && probe.requestId === f.requestId &&
      probe.resourceGeneration === f.resourceGeneration && probe.gain === f.gain && probe.exposure === exposure &&
      f.generationId === normal.generationId && f.resourceGeneration === normal.resourceGeneration, "matched HDR probe");
    same(probe.camera, normal.hdr!.camera, "matched HDR camera");
    same(probe.stages.map(p => p.stage), stageNames, "HDR stages");
    return probe.stages.map((p, index) => {
      const { width, height, type, format } = p.storage;
      same([width, height], f.target, "HDR storage dimensions");
      const x = Math.floor(width / 2), y = Math.floor(height / 2);
      same(p.bounds, [x - 1, y - 1, x + 1, y + 1], "HDR central patch");
      check(format === 1023 && type === 1016 && p.origin === "bottom-left" && p.rgba.length === 16 && p.rgba.every(finite), "HDR half-float RGBA samples");
      if (i === 2) same(p, normal.hdr!.stages[index], "matched HDR exposure control");
      return p.rgba.reduce((sum, value, j) => j % 4 === 3 ? sum : sum + value, 0) / 12;
    });
  });
  same(stageRatios.map(p => p.stage), stageNames, "reported HDR stages");
  stageRatios.forEach(({ stoppedRatio }, i) => {
    close(stoppedRatio, probeMeans[1][i] / probeMeans[0][i], "HDR stage ratio");
    close(stoppedRatio, i === 2 ? .25 : 1, "HDR f/22 response", .0005);
  });
  close(stopped.gain / normal.gain, .25, "HDR f/22 gain");
  relationships([changedDisplay], [{ baseline: normal.run, intervention: exposed.run, roi: target, allowed: ["lighting.displayExposure"] }], "HDR exposure comparison");
  check(changedDisplay.delta > .01, "HDR exposure response");
  return { standardSweep, hdrStageRatios: stageRatios, groundGlassRepeats };
}

/** Verify the relationships specific to the original RQ1-B experiment design.
 * The caller has independently validated and deduplicated the embedded v2 manifests. */
export function verifyInventory(archive: unknown, runs: ReadonlyMap<string, RunManifest>) {
  const { datasets } = archive as { datasets: Datasets };
  keys(datasets, ["controlled", "throughput", "hdr", "E09", "E10"], "five retained reports");
  const seen = new Set<string>();
  const visit: Visit = (embedded, id, exp, preset) => {
    const run = runs.get(embedded.runId);
    check(run && (run === embedded || isDeepStrictEqual(run, embedded)), "canonical run");
    check(run.subject.id === id && run.experiment === exp && run.preset === preset, exp + " condition");
    check(run.renderer.api === "webgl2" && run.renderer.implementation === "webgl-renderer" && run.renderer.fallback === "none" &&
      run.renderer.revision === "187" && run.environment.hardware?.includes("SwiftShader"), "E11 software WebGL2 scope");
    seen.add(run.runId);
  };
  const controlled = verifyControlled(datasets.controlled, visit);
  const glass = verifyThroughput(datasets, visit);
  for (const [exp, id, schema] of [["E09", "table-tilt", 1], ["E10", "interior-corner", 2]] as const) {
    const { url, cadence, runs: surfaces } = datasets[exp];
    same(url, `/simulator/free/${id}?seed=20261210&sv=${schema}&rttDiagnostics=1`, "public route/seed");
    timing(cadence, 30);
    same(surfaces.map(s => s.run.surface).sort(), ["ground-glass", "observer"], "public surfaces");
    for (const { run, screenshotMs } of surfaces) {
      visit(run, id, exp, "initial-public-free-mode");
      check(run.subject.kind === "production-scene" && run.material.seed === 20261210 && run.material.schema === schema &&
        finite(screenshotMs) && screenshotMs > 0 && run.results.every(r => r.status === "SUPPORTED" &&
        r.provenance.stage === (run.surface === "observer" ? "public-observer-canvas" : "public-ground-glass-canvas")), "public surface acquisition");
    }
  }
  check(seen.size === runs.size, "runs outside verified experiment design");
  return { experiments: ["E01", "E02", "E03", "E04", "E05", "E06", "E07", "E08", "E09", "E10", "E11", "E12"],
    backend: { measured: "SwiftShader WebGL2", nativeWebGPU: "NOT_VERIFIED", gpuTimerQuery: "UNSUPPORTED" },
    ...controlled, ...glass };
}
