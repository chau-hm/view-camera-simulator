import type { Page, TestInfo } from "@playwright/test";
import { attachRun } from "../render-quality/e2e/lightingEvidence";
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

  it("requires two verified clean commits even when both attestations match", () => {
    for (const patch of [
      { sourceDirty: true }, { sourceDirty: undefined }, { sourceCommit: undefined },
      { sourceCommit: "c".repeat(39) }, { sourceCommit: "g".repeat(40) },
    ]) {
      const a = { ...run("base", 1), ...patch } as RunManifest;
      const b = { ...run("other", 2), ...patch } as RunManifest;
      expect(() => compareRoi(a, b, "coupon")).toThrow();
    }
  });

  it("rejects incompatible statistics, coverage and metric identity", () => {
    const a = run("base", 0.25);
    const b = run("other", 0.5);
    const [result] = b.results;
    for (const patch of [
      { threshold: 0.5 }, { thresholdMeaning: "display-channel-saturation" }, { luminanceSpace: "display-linear-srgb" },
      { metric: "histogram" }, { count: 0 }, { excludedCount: 1 }, { bounds: [0, 0, 2, 1] },
    ]) {
      expect(() => compareRoi(a, { ...b, results: [{ ...result, ...patch }] } as RunManifest, "coupon")).toThrow();
    }
    // Equally malformed coverage on both sides is still invalid.
    const corrupt = { ...a, results: [{ ...result, count: 2 }] } as RunManifest;
    expect(() => compareRoi(corrupt, corrupt, "coupon")).toThrow(/coverage/);
  });

  it("permits environment activation, indexed scalar interventions and implicit shape defaults", () => {
    const a = { ...run("base", 0.5), lighting: { position: [1, 2, 3], environment: null },
      material: { shapes: [{}, {}] } };
    const b = { ...run("other", 2), lighting: { position: [1, 2, 4], environment: { intensity: 1 } },
      material: { shapes: [{}, { color: "#dddddd" }] } };
    const allowed = ["lighting.environment", "lighting.position.2", "material.shapes.1.color", "camera.aperture"];
    expect(compareRoi(a, b, "coupon", allowed)).toMatchObject({
      allowedChanges: allowed, observedChanges: allowed.slice(0, 3), selfReference: false,
      delta: 1.5, rgbDelta: [1.5, 1.5, 1.5],
    });
    expect(() => compareRoi(a, { ...b, material: { ...b.material, "shapes.1.color": "#ff0000" } },
      "coupon", allowed)).toThrow(/Unmatched evidence/);
    expect(() => compareRoi(b, { ...b, lighting: { ...b.lighting, environment: { intensity: 2 } } }, "coupon",
      ["lighting.environment"])).toThrow(/Overbroad/);
  });

  it("rejects invalid declarations even when no difference needs excusing", () => {
    const a = run("base", 1);
    for (const path of ["lighting", "lighting.intensitty", "lighting.*", "camera.", "environment.hardware",
      "lighting.position.02", "lighting.position.2", "material.shapes.1", "material.shapes.1.color",
      "lighting.environment", "material.__proto__", "camera.aperture.foo"]) {
      expect(() => compareRoi(a, a, "coupon", [path])).toThrow(/intervention/);
    }
    expect(() => compareRoi(a, { ...run("other", 2), camera: { focus: 5000 } }, "coupon", ["camera.aperture"]))
      .toThrow(/Missing intervention control/);
    // A dotted numeric key in an object is not an array index.
    const malformed = { ...a, lighting: { position: { "2": 7 } } };
    expect(() => compareRoi(malformed, malformed, "coupon", ["lighting.position.2"])).toThrow(/intervention/);
  });

  it("identifies arithmetic self-references and rejects conflicting reuse of a run ID", () => {
    const a = run("base", 0.25);
    expect(compareRoi(a, structuredClone(a), "coupon")).toMatchObject({ selfReference: true, observedChanges: [], delta: 0 });
    expect(() => compareRoi(a, run("base", 0.5), "coupon")).toThrow(/Conflicting run ID/);
  });

  it("keeps timing distribution and sample-count semantics explicit", () => {
    expect(summarizeTimes([4, 1, 3, 2, 5])).toEqual({ count: 5, p50: 3, p95: 5, min: 1, max: 5 });
    expect(() => summarizeTimes([5, -1])).toThrow(/finite nonnegative/);
  });
});

// Exercise the real serialization + retained-body verification boundary. The browser metadata and
// attachment storage are doubles here. Actual rendering, capture and browser storage need browser tests.
describe("RQ1-B evidence attachment round trip", () => {
  const page = { evaluate: async () => ({ browser: "synthetic", platform: "CPU" }) } as unknown as Page;
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/an8AAAAASUVORK5CYII=", "base64");
  function attempt(corrupt?: "png" | "manifest" | "missing") {
    const attachments: TestInfo["attachments"] = [];
    return {
      attachments,
      attach: async (name: string, options: { body: string | Buffer; contentType: string }) => {
        if (corrupt === "missing" && name.endsWith("-manifest")) return;
        let body = Buffer.from(options.body);
        if (corrupt === "png" && name.endsWith("-canvas")) body = Buffer.concat([body, Buffer.from([0])]);
        if (corrupt === "manifest" && name.endsWith("-manifest")) {
          body = Buffer.from(JSON.stringify({ ...JSON.parse(body.toString()), preset: "substituted" }));
        }
        attachments.push({ name, contentType: options.contentType, body });
      },
    } as unknown as TestInfo;
  }
  it("binds serialized run ID to retained canvas bytes and distinguishes numeric-only output", async () => {
    for (const bytes of [png, null]) {
      const sink = attempt();
      const record = await attachRun(page, sink, run("unused", 0.5), bytes);
      const manifest = sink.attachments.find(entry => entry.name === `rq1a-${record.runId}-manifest`);
      expect(JSON.parse(manifest!.body!.toString())).toEqual(record);
      expect(record.runId).not.toBe("unused");
      expect(record.visualEvidence).toBe(bytes ? "captured" : "not-captured");
      expect(sink.attachments).toHaveLength(bytes ? 2 : 1);
      if (bytes) expect(sink.attachments[0]).toMatchObject({ name: `rq1a-${record.runId}-canvas`, body: bytes });
    }
  });
  it("rejects a lost or substituted serialized manifest and different retained canvas bytes", async () => {
    for (const corruption of ["missing", "manifest", "png"] as const) {
      await expect(attachRun(page, attempt(corruption), run("unused", 1), png)).rejects.toThrow();
    }
  });
});
