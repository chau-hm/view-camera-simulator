// @vitest-environment node
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { acquisitionCommit, acquisitionTree, archiveFile, decodeArchive, retainedSha256, verifyRecords } from "../render-quality/lighting/archiveVerification";
import { compareRoi } from "../render-quality/lighting/comparison";
import type { RunManifest } from "../render-quality/lighting/manifest";
import { measureRegion, type Region } from "../render-quality/lighting/measurement";

function run(runId: string, level: number): RunManifest {
  const region: Region = { id: "floor", subjectId: "test", surface: "fixture-webgl", orientation: "camera-upright",
    coordinates: "normalized-top-left", bounds: [0, 0, 1, 1], purpose: "test", exclusions: "none" };
  const stats = measureRegion({ subjectId: "test", width: 1, height: 1, origin: "top-left", rgba: [level, level, level, 1],
    provenance: { surface: region.surface, orientation: region.orientation, domain: "scene-linear-relative",
      encoding: "linear-srgb", units: "relative-scene", calibration: "none", stage: "float", transforms: [],
      acquisition: "synthetic", limitations: [] } }, region);
  return { runId, schemaVersion: 2, sourceCommit: acquisitionCommit, sourceDirty: false,
    subject: { kind: "fixture", id: "test", version: "1" }, experiment: "test", preset: "baseline",
    renderer: { implementation: "webgl-renderer", api: "webgl2", fallback: "none", revision: "test" },
    surface: region.surface, camera: {}, lighting: { intensity: level }, material: {}, contributions: [],
    resolution: { requested: [1, 1], image: [1, 1], target: [1, 1], dpr: 1 }, environment: { browser: "test", platform: "test", hardware: null },
    quality: "test", warmup: "none", sampling: "once", regions: [region], results: [{ metric: "roi-statistics", roiId: "floor", ...stats }],
    visualEvidence: "not-captured", artifacts: [], limitations: [] };
}
function example() {
  const base = run("base", 0.25), changed = run("candidate", 0.5);
  return { schemaVersion: 1, sourceCommit: acquisitionCommit, sourceTree: acquisitionTree, sourceDirty: false,
    uniqueRuns: 2, roiMeasurements: 2, verifiedPngReferences: 0, datasets: { base, repeated: structuredClone(base), changed,
      comparison: compareRoi(base, changed, "floor", ["lighting.intensity"]) } };
}
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const sums = (bytes: Buffer) => `${digest(bytes)}  ${archiveFile}\n`;

describe("offline archive transport", () => {
  it("authenticates compressed bytes and decodes the declared gzip JSON", () => {
    const bytes = gzipSync(JSON.stringify(example()));
    expect(decodeArchive(bytes, sums(bytes), digest(bytes)).archive).toEqual(example());
    // Replacing both an archive and its adjacent checksum cannot authenticate the original acquisition package.
    expect(() => decodeArchive(bytes, sums(bytes), retainedSha256)).toThrow(/CHECKSUM/);
    expect(() => decodeArchive(bytes, sums(gzipSync("different")), digest(bytes))).toThrow(/CHECKSUM/);
  });
  it.each([Buffer.from("not gzip"), gzipSync("not JSON"), gzipSync(" ".repeat(4 * 1024 * 1024 + 1))])(
    "rejects malformed or oversized checksummed input %#", bytes => expect(() => decodeArchive(bytes, sums(bytes), digest(bytes))).toThrow());
});

describe("manifest and comparison reconstruction", () => {
  it("counts repeated copies once and resolves a directed comparison", () => {
    expect(verifyRecords(example())).toMatchObject({ roiCount: 2, comparisons: 1, selfReferences: 0 });
  });
  it.each([
    ["unsupported archive", (x: ReturnType<typeof example>) => { x.schemaVersion++; }],
    ["unsupported run", x => { Object.assign(x.datasets.changed, { schemaVersion: 99 }); }],
    ["missing ROI result", x => { x.datasets.changed.results = []; }],
    ["conflicting repeated ID", x => { x.datasets.repeated.preset = "different"; }],
    ["wrong tree", x => { x.sourceTree = "0".repeat(40); }],
    ["wrong acquisition", x => { x.datasets.changed.sourceCommit = "0".repeat(40); }],
    ["dirty evidence", x => { x.datasets.changed.sourceDirty = true; }],
    ["missing baseline", x => { x.datasets.comparison.baselineRunId = "absent"; }],
    ["missing intervention", x => { x.datasets.comparison.interventionRunId = "absent"; }],
    ["unknown ROI", x => { x.datasets.comparison.roiId = "absent"; }],
    ["wrong delta", x => { x.datasets.comparison.delta += 0.01; }],
    ["wrong RGB delta", x => { x.datasets.comparison.rgbDelta[2] += 0.01; }],
    ["wrong ratio", x => { x.datasets.comparison.ratio = null; }],
    ["wrong comparison stage", x => { x.datasets.comparison.stage = "other"; }],
    ["undeclared change", x => { x.datasets.changed.camera = { focus: 42 }; }],
  ] satisfies [string, (x: ReturnType<typeof example>) => void][])("rejects %s", (_, mutate) => {
    const x = example(); mutate(x); expect(() => verifyRecords(x)).toThrow();
  });
});

it("verifies the actual committed numerical package through the documented offline CLI", () => {
  const result = spawnSync(process.execPath, ["node_modules/vite-node/vite-node.mjs", "scripts/verify-rq1b-archive.ts"],
    { encoding: "utf8" });
  expect(result.error).toBeUndefined();
  const summary = JSON.parse(result.stdout);
  expect(summary).toMatchObject({ numeric: "NUMERIC_ARCHIVE_VERIFIED", comparisonStatus: "COMPARISON_RECORDS_VERIFIED",
    runs: 148, roiCount: 660, comparisons: 643, visuals: { references: 85, verified: 0, byteStatus: "VISUAL_BYTES_NOT_AVAILABLE" } });
  // A checkout without acquisition ancestry can still verify the numbers, and must report that provenance gap.
  expect(result.status, result.stderr).toBe(summary.acquisition.status === "ACQUISITION_SOURCE_VERIFIED" ? 0 : 1);
});
