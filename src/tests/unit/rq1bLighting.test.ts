import { describe, expect, it } from "vitest";
import { compareRoi, summarizeTimes } from "../render-quality/lighting/comparison";
import { measureRegion, type Provenance, type Region } from "../render-quality/lighting/measurement";
import type { RunManifest } from "../render-quality/lighting/manifest";

const roi: Region = {
  id: "coupon", subjectId: "test-fixture", surface: "fixture-webgl", orientation: "camera-upright",
  coordinates: "normalized-top-left", bounds: [0, 0, 1, 1], purpose: "Test coupon", exclusions: "Opaque pixels",
};
const signal: Provenance = {
  surface: roi.surface, orientation: roi.orientation, domain: "scene-linear-relative", encoding: "linear-srgb",
  units: "relative-scene", calibration: "none", stage: "fixture-float", transforms: [],
  acquisition: "synthetic test", limitations: [],
};
function run(runId: string, level: number): RunManifest {
  const stats = measureRegion({
    subjectId: roi.subjectId, width: 1, height: 1, origin: "top-left",
    rgba: [level, level, level, 1], provenance: signal,
  }, roi);
  return {
    runId, schemaVersion: 2, sourceCommit: "c".repeat(40), sourceDirty: false,
    subject: { kind: "fixture", id: roi.subjectId, version: "1" },
    experiment: "test", preset: "baseline", renderer: {
      implementation: "webgl-renderer", api: "webgl2", fallback: "none", revision: "test",
    },
    surface: roi.surface, camera: { aperture: 11, focus: 5000 }, lighting: { intensity: 1 },
    material: {}, contributions: [], resolution: { requested: [1, 1], image: [1, 1], target: [1, 1], dpr: 1 },
    quality: "test", environment: { hardware: null, browser: "test", platform: "test" },
    warmup: "test", sampling: "test", visualEvidence: "not-captured", artifacts: [],
    regions: [roi], results: [{ metric: "roi-statistics", roiId: roi.id, ...stats }], limitations: [],
  };
}

describe("RQ1-B comparison evidence", () => {
  it("identifies both runs and preserves deltas when the denominator is below the measurement floor", () => {
    expect(compareRoi(run("base", 0), run("changed", 0.25), "coupon")).toMatchObject({
      baselineRunId: "base", interventionRunId: "changed", delta: 0.25,
      rgbDelta: [0.25, 0.25, 0.25], ratio: null,
    });
  });

  it("rejects mismatched capture stage, source, ROI, or resolution", () => {
    const baseline = run("base", 0.25);
    const sample = run("changed", 0.5);
    const [measurement] = sample.results;
    if (measurement.status !== "SUPPORTED") throw new Error("Synthetic sample unavailable");
    for (const mismatch of [
      { ...sample, sourceCommit: "a".repeat(40) },
      { ...sample, sourceDirty: true },
      { ...sample, results: [{ ...measurement, provenance: { ...signal, stage: "display" } }] },
      { ...sample, regions: [{ ...roi, bounds: [0, 0, 0.9, 1] as const }] },
      { ...sample, resolution: { ...sample.resolution, dpr: 2 } },
    ]) expect(() => compareRoi(baseline, mismatch, "coupon")).toThrow(/Unmatched evidence/);
  });

  it("permits the declared control change and rejects other changes in the same control group", () => {
    const baseline = run("base", 0.25);
    const sample = { ...run("changed", 0.5), camera: { aperture: 22, focus: 5000 } };
    expect(compareRoi(baseline, sample, "coupon", ["camera.aperture"]).ratio).toBeCloseTo(2, 12);
    expect(() => compareRoi(baseline, sample, "coupon")).toThrow(/Unmatched evidence/);
    expect(() => compareRoi(baseline, { ...sample, camera: { aperture: 22, focus: 5100 } },
      "coupon", ["camera.aperture"])).toThrow(/Unmatched evidence/);
  });

  it("keeps timing distribution and sample-count semantics explicit", () => {
    expect(summarizeTimes([4, 1, 3, 2, 5])).toEqual({ count: 5, p50: 3, p95: 5, min: 1, max: 5 });
    expect(() => summarizeTimes([5, -1])).toThrow(/finite nonnegative/);
  });
});
