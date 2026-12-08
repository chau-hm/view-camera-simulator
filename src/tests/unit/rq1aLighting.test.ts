import { describe, expect, it } from "vitest";
import { getPublicSceneEntryById, publicSceneIds } from "../../app/publicScenes";
import { taskRegistry } from "../../core/tasks/taskRegistry";
import { fixtureIds, fixtures, resolveFixture } from "../render-quality/lighting/fixtures";
import { constructFixture, rasterSize } from "../render-quality/lighting/scene";
import {
  apertureThroughput, brightnessRatio, diffuseIncidence, inverseSquare,
  measureRegion, resolveRegion, type Image, type Provenance, type Region,
} from "../render-quality/lighting/measurement";
import { parseRun, referenceCanvas, validateRun, validateRunArtifacts, type RunManifest, type RunResult } from "../render-quality/lighting/manifest";

const provenance = {
  domain: "display-referred", encoding: "srgb", calibration: "none", units: "relative-display",
  surface: "fixture-webgl", orientation: "camera-upright", stage: "synthetic",
  transforms: [], acquisition: "test buffer", limitations: [],
} as const satisfies Provenance;
const roi = {
  id: "sample", subjectId: "fixture", surface: "fixture-webgl", orientation: "camera-upright",
  coordinates: "normalized-top-left", bounds: [0, 0, 1, 1], purpose: "test", exclusions: "opaque only",
} as const satisfies Region;

function image(rgba: number[], signal: Provenance = provenance): Image {
  return { subjectId: roi.subjectId, width: rgba.length / 4, height: 1, origin: "top-left", rgba, provenance: signal };
}

describe("lighting measurement integrity", () => {
  it("decodes encoded sRGB, preserves channel means, and reports luminance quantiles", () => {
    const grey = measureRegion(image([0.5, 0.5, 0.5, 1]), roi);
    expect(grey.status).toBe("SUPPORTED");
    if (grey.status === "SUPPORTED") {
      expect(grey.meanLuminance).toBeCloseTo(0.21404114, 7);
      expect(grey.luminanceSpace).toBe("display-linear-srgb");
    }

    const primaries = measureRegion(image([1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1]), roi);
    expect(primaries).toMatchObject({
      count: 3, meanRgb: [1 / 3, 1 / 3, 1 / 3], min: 0.0722, max: 0.7152, median: 0.2126,
      thresholdMeaning: "display-channel-saturation", thresholdFraction: 1,
    });
    if (primaries.status === "SUPPORTED") {
      expect(primaries.meanLuminance).toBeCloseTo(1 / 3);
      expect(primaries.p05).toBeCloseTo(0.08624);
      expect(primaries.p95).toBeCloseTo(0.66494);
    }
  });

  it("keeps linear scene samples separate, including signals above one", () => {
    const scene = { ...provenance, domain: "scene-linear-relative", units: "relative-scene", encoding: "linear-srgb" } as const;
    const result = measureRegion(image([2, 2, 2, 1, 0.5, 0.5, 0.5, 1], scene), roi, 1.8);
    expect(result).toMatchObject({
      luminanceSpace: "scene-linear-srgb", meanLuminance: 1.25,
      thresholdFraction: 0.5, thresholdMeaning: "input-channel-at-or-above-threshold",
    });
    expect(() => measureRegion(image([0.5, 0.5, 0.5, 1], { ...scene, encoding: "srgb" } as unknown as Provenance), roi)).toThrow();
    expect(() => measureRegion(image([0.5, 0.5, 0.5, 1], {
      ...scene, domain: "physically-calibrated", units: "cd/m²", calibration: "verified", reference: "test",
    }), roi)).toThrow();
  });

  it("resolves pixel-centre bounds and handles bottom-origin, orientation and invalid pixels", () => {
    const top = { ...roi, bounds: [0, 0, 1, 0.5] } as const;
    const input = image([1, 0, 0, 1, 0, 1, 0, 1]);
    expect(measureRegion({ ...input, width: 1, height: 2, origin: "bottom-left" }, top)).toMatchObject({ meanLuminance: 0.7152 });
    expect(measureRegion({ ...input, width: 1, height: 2 }, top)).toMatchObject({ meanLuminance: 0.2126 });
    expect(() => measureRegion(input, { ...roi, orientation: "raw" })).toThrow();
    expect(() => resolveRegion({ ...roi, bounds: [-0.01, 0, 1, 1] }, 5, 4)).toThrow();
    expect(() => resolveRegion({ ...roi, bounds: [0, 0, 0.01, 0.01] }, 5, 4)).toThrow();
    expect(() => resolveRegion(roi, 0, 4)).toThrow();
    expect(measureRegion(image([0, 0, 0, 0, -1, 0, 0, 1, Infinity, 0, 0, 1, NaN, 0, 0, 1]), roi))
      .toMatchObject({ status: "UNAVAILABLE", count: 0, excludedCount: 4 });
  });

  it("tests ideal references and rejects invalid ratios", () => {
    expect([1, 2, 3].map((distance) => inverseSquare(1, distance))).toEqual([1, 0.25, 1 / 9]);
    expect(diffuseIncidence(0)).toBe(1);
    expect(diffuseIncidence(60)).toBeCloseTo(0.5);
    expect(diffuseIncidence(135)).toBe(0);
    expect(apertureThroughput(8, 8 * Math.SQRT2)).toBeCloseTo(0.5);
    expect(apertureThroughput(8, 11)).toBeCloseTo(64 / 121);
    expect(brightnessRatio(0.8, 0.2)).toBe(4);
    for (const value of [0, 1e-12, -1, NaN, Infinity]) expect(brightnessRatio(1, value)).toBeNull();
    expect(() => inverseSquare(1, 0)).toThrow();
    expect(() => apertureThroughput(-1, 8)).toThrow();
    expect(() => diffuseIncidence(181)).toThrow();
  });

  it("constructs replayable internal fixtures outside public routes and resolves all raster ROIs", () => {
    expect(new Set(fixtureIds).size).toBe(6);
    for (const id of fixtureIds) {
      expect(publicSceneIds).not.toContain(id);
      expect(getPublicSceneEntryById(id)).toBeUndefined();
      expect(Object.values(taskRegistry).some((task) => task.sceneId === id)).toBe(false);
    }
    for (const [id, definition] of Object.entries(fixtures)) {
      for (const preset of definition.presets) {
        const fixture = resolveFixture(id, preset);
        expect(resolveFixture(id, preset)).toEqual(fixture);
        const constructed = constructFixture(fixture);
        try {
          expect(constructed.scene.children.length).toBe(fixture.shapes.length + 1);
          expect(constructed.camera.position.toArray()).toEqual(fixture.camera);
          constructed.regions.forEach((region) => expect(resolveRegion(region, ...rasterSize)).toHaveLength(4));
        } finally {
          constructed.dispose();
        }
      }
    }
    expect(() => resolveFixture("toString", "baseline")).toThrow();
    expect(() => resolveFixture("cornell-box", "invalid")).toThrow();
  });
});

const zero = {
  metric: "roi-statistics", roiId: roi.id, status: "SUPPORTED",
  bounds: [0, 0, 2, 2], count: 3, excludedCount: 1,
  meanRgb: [0, 0, 0], meanLuminance: 0, luminanceSpace: "display-linear-srgb",
  min: 0, max: 0, median: 0, p05: 0, p95: 0,
  threshold: 1, thresholdFraction: 0, thresholdMeaning: "display-channel-saturation",
  provenance,
} as const satisfies RunResult;

const example: RunManifest = {
  schemaVersion: 2, runId: "synthetic-test", sourceCommit: "0".repeat(40), sourceDirty: false,
  subject: { kind: "fixture", id: roi.subjectId, version: "1" }, experiment: "smoke", preset: "baseline",
  renderer: { implementation: "webgpu-renderer", api: "webgl2", fallback: "internal-webgl", revision: "187" },
  surface: roi.surface, camera: {}, lighting: {}, material: {}, contributions: [],
  resolution: { requested: [2, 2], image: [2, 2], target: null, dpr: 1 },
  environment: { browser: "synthetic", platform: "synthetic", hardware: null }, quality: "test",
  warmup: "none", sampling: "test buffer", regions: [roi], visualEvidence: "not-captured", artifacts: [], limitations: [],
  results: [zero, { metric: "gpu-ms", status: "UNSUPPORTED", reason: "no timer query" },
    { metric: "native-backend", status: "NOT_VERIFIED", reason: "no native run" }],
};

describe("persisted RQ1-A evidence", () => {
  it("round-trips complete supported zero, unavailable coverage and rejected acquisition", () => {
    const roundTrip = (run: RunManifest) => expect(parseRun(JSON.stringify(run))).toEqual(run);
    roundTrip(example);
    roundTrip({ ...example, results: [{
      metric: "roi-statistics", roiId: roi.id, status: "UNAVAILABLE", reason: "no-valid-samples",
      bounds: [0, 0, 2, 2], count: 0, excludedCount: 4, provenance,
    }] });
    roundTrip({ ...example, regions: [{ ...roi, bounds: [0, 0, 0, 0] }],
      results: [{ metric: "roi-statistics", roiId: roi.id, status: "REJECTED", reason: "empty ROI" }] });
    roundTrip({ ...example, results: [{
      ...zero, meanRgb: [2, 2, 2] as number[], min: 2, max: 2, median: 2, p05: 2, p95: 2, meanLuminance: 2,
      thresholdFraction: 1, thresholdMeaning: "input-channel-at-or-above-threshold", luminanceSpace: "scene-linear-srgb",
      provenance: { ...provenance, domain: "scene-linear-relative", encoding: "linear-srgb", units: "relative-scene" },
    } as const] });
  });

  it.each([
    ["wrong run backend", { renderer: { ...example.renderer, api: "webgpu" } }],
    ["duplicate ROI", { regions: [roi, roi] }],
    ["blank ROI", { regions: [{ ...roi, id: " " }] }],
    ["wrong subject", { regions: [{ ...roi, subjectId: "wrong" }] }],
    ["wrong surface", { regions: [{ ...roi, surface: "observer" }] }],
    ["duplicate measurement", { results: [zero, zero] }],
    ["missing ROI measurement", { results: [] }],
    ["blank metric", { results: [{ ...zero, metric: " " }] }],
    ["unknown ROI", { results: [{ ...zero, roiId: "other" }] }],
    ["mismatched orientation", { results: [{ ...zero, provenance: { ...provenance, orientation: "raw" } }] }],
    ["wrong effective bounds", { results: [{ ...zero, bounds: [0, 0, 1, 2] }] }],
    ["negative counts", { results: [{ ...zero, count: -1, excludedCount: 5 }] }],
    ["wrong area", { results: [{ ...zero, excludedCount: 2 }] }],
    ["empty supported ROI", { results: [{ ...zero, count: 0, excludedCount: 4 }] }],
    ["missing statistic", { results: [{ ...zero, p05: undefined }] }],
    ["nonfinite statistic", { results: [{ ...zero, meanLuminance: Infinity }] }],
    ["invalid percentile order", { results: [{ ...zero, max: 0.5, p05: 0.4, p95: 0.5 }] }],
    ["invalid threshold fraction", { results: [{ ...zero, thresholdFraction: 1.1 }] }],
    ["RGB cardinality", { results: [{ ...zero, meanRgb: [0, 0] }] }],
    ["wrong domain encoding", { results: [{ ...zero, provenance: { ...provenance, domain: "scene-linear-relative" } }] }],
    ["wrong luminance space", { results: [{ ...zero, luminanceSpace: "scene-linear-srgb" }] }],
    ["legacy schema", { schemaVersion: 1 }],
    ["missing captured reference", { visualEvidence: "captured" }],
  ])("rejects %s after serialization", (_label, patch) => {
    expect(() => parseRun(JSON.stringify({ ...example, ...patch }))).toThrow();
  });

  it("resolves each visual by run-specific attachment name and exact bytes", () => {
    const png = Buffer.from("89504e470d0a1a0a0102", "hex"); // Synthetic attachment; no image decoding here.
    const reference = referenceCanvas(example.runId, png);
    const run: RunManifest = { ...example, visualEvidence: "captured", artifacts: [reference] };
    const attachment = { name: reference.attachment, contentType: reference.contentType, body: png };
    expect(() => validateRun(run)).not.toThrow();
    expect(() => validateRunArtifacts(run, [attachment])).not.toThrow();
    expect(() => validateRunArtifacts(run, [])).toThrow();
    expect(() => validateRunArtifacts(run, [attachment, attachment])).toThrow();
    expect(() => validateRunArtifacts(run, [{ ...attachment, body: Buffer.concat([png, Buffer.from([0])]) }])).toThrow();
    expect(() => validateRun({ ...run, runId: "another-run" })).toThrow();
    expect(() => validateRun({ ...run, artifacts: [reference, reference] })).toThrow();
  });
});
