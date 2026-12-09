import { brightnessRatio } from "./measurement";
import type { RunManifest, RunResult } from "./manifest";

type Supported = Extract<RunResult, { status: "SUPPORTED" }>;
export const ratioFloor = 0.00031; // Approximately one 8-bit sRGB code step immediately above black.

export function roiResult(run: RunManifest, id: string): Supported {
  const result = run.results.find(entry => entry.roiId === id);
  if (!result || result.status !== "SUPPORTED") throw new RangeError(`Unavailable ROI ${id}`);
  return result;
}

function matchesControls(a: unknown, b: unknown, path: string, allowed: readonly string[]): boolean {
  if (allowed.includes(path) || Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object" ||
      Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every(key =>
    matchesControls(left[key], right[key], `${path}.${key}`, allowed));
}

/** Declared interventions may change only the listed settings. Pixel correspondence is always required. */
export function compareRoi(
  baseline: RunManifest, intervention: RunManifest, id: string,
  allowed: readonly string[] = [],
) {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const a = roiResult(baseline, id);
  const b = roiResult(intervention, id);
  const region = (run: RunManifest) => run.regions.find(entry => entry.id === id);
  const scopes = ["camera", "lighting", "material"] as const;
  if (baseline.sourceCommit !== intervention.sourceCommit || baseline.sourceDirty !== intervention.sourceDirty ||
      !same(baseline.subject, intervention.subject) || !same(baseline.renderer, intervention.renderer) ||
      !same(baseline.environment, intervention.environment) || baseline.quality !== intervention.quality ||
      !same(baseline.resolution, intervention.resolution) || !same(region(baseline), region(intervention)) ||
      !same(a.provenance, b.provenance) || !same(a.bounds, b.bounds) ||
      a.excludedCount !== 0 || b.excludedCount !== 0 ||
      scopes.some(key => !matchesControls(baseline[key], intervention[key], key, allowed))) {
    throw new RangeError(`Unmatched evidence for ${id}`);
  }
  return {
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
