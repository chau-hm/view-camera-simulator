import { brightnessRatio } from "./measurement";
import { isDeepStrictEqual as same } from "node:util";
import { validateRun, type RunManifest, type RunResult } from "./manifest";

type Supported = Extract<RunResult, { status: "SUPPORTED" }>;
export const ratioFloor = 0.00031; // Approximately one 8-bit sRGB code step immediately above black.

export function roiResult(run: RunManifest, id: string): Supported {
  const result = run.results.find(entry => entry.roiId === id);
  if (!result || result.status !== "SUPPORTED") throw new RangeError(`Unavailable ROI ${id}`);
  return result;
}

// Only interventions used by the controlled RQ1-B experiments are qualified.
const interventionPaths = new Set([
  "lighting.intensity", "lighting.position.2", "lighting.shadows", "lighting.environment",
  "material.shapes.0.rotationY", "material.shapes.1.color", "material.shapes.1.roughness",
  "material.shapes.1.metalness", "camera.aperture", "lighting.displayExposure",
]);

function interventionValue(run: RunManifest, path: string): unknown {
  let value: unknown = run;
  const parts = path.split(".");
  for (const [index, key] of parts.entries()) {
    if (!value || typeof value !== "object" ||
        Array.isArray(value) !== /^(0|[1-9]\d*)$/.test(key)) throw new RangeError(`Invalid intervention path ${path}`);
    if (!Object.hasOwn(value, key)) {
      // Shape defaults can be implicit on one side. All ancestors must exist on both.
      if (index === parts.length - 1 && path.startsWith("material.shapes.") && interventionPaths.has(path)) return undefined;
      throw new RangeError(`Missing intervention control for ${path}`);
    }
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

function matchesControls(a: unknown, b: unknown, path: string, allowed: readonly string[]): boolean {
  if (allowed.includes(path) || same(a, b)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object" ||
      Array.isArray(a) !== Array.isArray(b) ||
      (Array.isArray(a) && a.length !== (b as unknown[]).length)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every(key =>
    key.includes(".") ? same(left[key], right[key]) : matchesControls(left[key], right[key], `${path}.${key}`, allowed));
}

/** Declared interventions may change only the listed settings. Pixel correspondence is always required. */
export function compareRoi(
  baseline: RunManifest, intervention: RunManifest, id: string,
  allowed: readonly string[] = [],
) {
  const observedChanges: string[] = [];
  for (const path of allowed) {
    if (!interventionPaths.has(path) || allowed.indexOf(path) !== allowed.lastIndexOf(path)) {
      throw new RangeError(`Invalid or duplicate intervention path ${path}`);
    }
    const left = interventionValue(baseline, path);
    const right = interventionValue(intervention, path);
    if (left === undefined && right === undefined) throw new RangeError(`Missing intervention property ${path}`);
    if (!same(left, right)) {
      const structured = (x: unknown) => x !== null && typeof x === "object";
      // Only enabling/disabling the controlled environment may replace an entire setting object.
      if ((structured(left) || structured(right)) &&
          !(path === "lighting.environment" && (left === null || right === null))) {
        throw new RangeError(`Overbroad intervention at ${path}`);
      }
      observedChanges.push(path);
    }
  }
  const a = roiResult(baseline, id);
  const b = roiResult(intervention, id);
  const region = (run: RunManifest) => run.regions.find(entry => entry.id === id);
  const scopes = ["camera", "lighting", "material"] as const;
  if (typeof baseline.sourceCommit !== "string" || baseline.sourceCommit !== intervention.sourceCommit ||
      baseline.sourceDirty !== false || intervention.sourceDirty !== false ||
      !same(baseline.subject, intervention.subject) || !same(baseline.renderer, intervention.renderer) ||
      !same(baseline.environment, intervention.environment) || baseline.quality !== intervention.quality ||
      !same(baseline.resolution, intervention.resolution) || !same(region(baseline), region(intervention)) ||
      !same(a.provenance, b.provenance) || !same(a.bounds, b.bounds) ||
      a.metric !== b.metric || a.luminanceSpace !== b.luminanceSpace ||
      a.threshold !== b.threshold || a.thresholdMeaning !== b.thresholdMeaning || a.count !== b.count ||
      a.excludedCount !== 0 || b.excludedCount !== 0 ||
      scopes.some(key => !matchesControls(baseline[key], intervention[key], key, allowed))) {
    throw new RangeError(`Unmatched evidence for ${id}`);
  }
  // Includes absolute source/ROI/metric validity and count + excludedCount == effective area.
  validateRun(baseline);
  validateRun(intervention);
  const selfReference = baseline.runId === intervention.runId;
  if (selfReference && !same(baseline, intervention)) throw new RangeError(`Conflicting run ID ${baseline.runId}`);
  return {
    selfReference, observedChanges,
    baselineRunId: baseline.runId, interventionRunId: intervention.runId, roiId: id,
    stage: a.provenance.stage, allowedChanges: allowed,
    delta: b.meanLuminance - a.meanLuminance,
    rgbDelta: b.meanRgb.map((value, index) => value - a.meanRgb[index]),
    ratio: brightnessRatio(b.meanLuminance, a.meanLuminance, ratioFloor),
  };
}

export function summarizeTimes(samples: readonly number[]) {
  if (!samples.length || samples.some(value => !Number.isFinite(value) || value < 0)) {
    throw new RangeError("Expected finite nonnegative timing samples");
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const percentile = (p: number) => sorted[Math.ceil(p * sorted.length) - 1];
  return { count: samples.length, p50: percentile(0.5), p95: percentile(0.95), min: sorted[0], max: sorted[sorted.length - 1] };
}
