import { createHash } from "node:crypto";
import { isRelativeSignal, resolveRegion, type measureRegion, type Contribution, type Region, type Surface } from "./measurement";

export type RendererIdentity = {
  revision: string;
} & (
  | { implementation: "webgl-renderer"; api: "webgl2"; fallback: "none" }
  | { implementation: "webgpu-renderer"; api: "webgpu"; fallback: "none" }
  | { implementation: "webgpu-renderer"; api: "webgl2"; fallback: "internal-webgl" }
);

type Resolution = readonly [width: number, height: number];

export type RunManifest = {
  schemaVersion: 2;
  runId: string;
  sourceCommit: string;
  sourceDirty: boolean;
  subject: { kind: "fixture" | "production-scene"; id: string; version: string };
  experiment: string;
  preset: string;
  renderer: RendererIdentity;
  surface: Surface;
  camera: Readonly<Record<string, unknown>>;
  lighting: Readonly<Record<string, unknown>>;
  material: Readonly<Record<string, unknown>>;
  contributions: readonly Contribution[];
  resolution: { requested: Resolution; image: Resolution; target: Resolution | null; dpr: number };
  environment: { browser: string; platform: string; hardware: string | null };
  quality: string;
  warmup: string;
  sampling: string;
  regions: readonly Region[];
  results: readonly RunResult[];
  visualEvidence: "captured" | "not-captured";
  artifacts: readonly VisualReference[];
  diagnostics?: { relativeIlluminanceGain: number };
  limitations: readonly string[];
};

type RegionStatistics = ReturnType<typeof measureRegion>;
export type RunResult =
  | ({ metric: "roi-statistics"; roiId: string } & RegionStatistics)
  | { metric: "roi-statistics"; roiId: string; status: "REJECTED"; reason: string }
  | { metric: string; status: "UNSUPPORTED" | "NOT_VERIFIED"; reason: string; roiId?: never };

type VisualReference = {
  attachment: string;
  contentType: "image/png";
  sha256: string;
};

type RunAttachment = { name: string; contentType: string; body?: Uint8Array };
const visualName = (runId: string) => `rq1a-${runId}-canvas`;
const digest = (body: Uint8Array) => createHash("sha256").update(body).digest("hex");
const identity = (value: string) => typeof value === "string" && value.length > 0 && value === value.trim();
const stringList = (value: readonly string[]) => Array.isArray(value) && value.every(identity);

export function referenceCanvas(runId: string, png: Uint8Array): VisualReference {
  return { attachment: visualName(runId), contentType: "image/png", sha256: digest(png) };
}

/** Resolve against attachments from the manifest's own Playwright test attempt. */
export function validateRunArtifacts(manifest: RunManifest, attachments: readonly RunAttachment[]) {
  for (const reference of manifest.artifacts) {
    const matches = attachments.filter((entry) => entry.name === reference.attachment);
    const match = matches[0];
    if (matches.length !== 1 || match.contentType !== reference.contentType ||
        !match.body || !Buffer.from(match.body.subarray(0, 8)).equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
        digest(match.body) !== reference.sha256) throw new RangeError("Missing, ambiguous, or mismatched canvas attachment");
  }
}

function validateStatistics(result: Extract<RunResult, { status: "SUPPORTED" }>) {
  const { meanRgb, luminanceSpace, meanLuminance, min, max, median, p05, p95,
    threshold, thresholdFraction, thresholdMeaning, provenance } = result;
  const display = provenance.domain === "display-referred";
  const expectedSpace = display ? "display-linear-srgb" : "scene-linear-srgb";
  const expectedThreshold = display && threshold === 1 ? "display-channel-saturation" : "input-channel-at-or-above-threshold";
  const tolerance = (a: number, b: number) => Math.max(1, Math.abs(a), Math.abs(b)) * 1e-12;
  const ordered = (a: number, b: number) => a - b <= tolerance(a, b);
  const values = [min, max, meanLuminance, median, p05, p95];
  if (!Array.isArray(meanRgb) || meanRgb.length !== 3 ||
      ![...meanRgb, ...values].every((value) => Number.isFinite(value) && value >= 0 && (!display || ordered(value, 1))) ||
      !ordered(min, p05) || !ordered(p05, median) || !ordered(median, p95) || !ordered(p95, max) ||
      !ordered(min, meanLuminance) || !ordered(meanLuminance, max) ||
      !Number.isFinite(threshold) || threshold <= 0 ||
      !Number.isFinite(thresholdFraction) || thresholdFraction < 0 || thresholdFraction > 1 ||
      luminanceSpace !== expectedSpace || thresholdMeaning !== expectedThreshold) {
    throw new RangeError("Invalid ROI statistics");
  }
  const expectedMean = 0.2126 * meanRgb[0] + 0.7152 * meanRgb[1] + 0.0722 * meanRgb[2];
  if (Math.abs(expectedMean - meanLuminance) > tolerance(expectedMean, meanLuminance)) {
    throw new RangeError("Mean luminance contradicts mean RGB");
  }
}

/** Checks RQ1-A invariants on typed manifests before export. */
export function validateRun(manifest: RunManifest) {
  const { renderer, resolution, regions } = manifest;
  const validBackend = (renderer.implementation === "webgl-renderer" && renderer.api === "webgl2" && renderer.fallback === "none") ||
    (renderer.implementation === "webgpu-renderer" && (
      (renderer.api === "webgpu" && renderer.fallback === "none") ||
      (renderer.api === "webgl2" && renderer.fallback === "internal-webgl")
    ));
  const validResolution = [resolution.requested, resolution.image, ...(resolution.target ? [resolution.target] : [])]
    .every((size) => size.length === 2 && size.every((value) => Number.isSafeInteger(value) && value > 0));
  if (manifest.schemaVersion !== 2 || !/^[0-9a-f]{40}$/.test(manifest.sourceCommit) ||
      typeof manifest.sourceDirty !== "boolean" || !["fixture", "production-scene"].includes(manifest.subject.kind) ||
      !["fixture-webgl", "observer", "ground-glass"].includes(manifest.surface) ||
      ![manifest.runId, manifest.subject.id, manifest.subject.version, manifest.preset, manifest.experiment,
        renderer.revision, manifest.environment.browser, manifest.environment.platform, manifest.quality,
        manifest.warmup, manifest.sampling].every(identity) ||
      !validBackend || !validResolution || !Number.isFinite(resolution.dpr) || resolution.dpr <= 0) {
    throw new RangeError("Invalid run identity, backend, resolution or acquisition metadata");
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(manifest.runId) ||
      (manifest.diagnostics && (!Number.isFinite(manifest.diagnostics.relativeIlluminanceGain) ||
        manifest.diagnostics.relativeIlluminanceGain < 0))) throw new RangeError("Invalid run metadata");
  // Exactly one retained canvas per run, when a canvas was captured.
  if (!["captured", "not-captured"].includes(manifest.visualEvidence) ||
      manifest.artifacts.length !== (manifest.visualEvidence === "captured" ? 1 : 0) || manifest.artifacts.some((artifact) =>
    artifact.attachment !== visualName(manifest.runId) || artifact.contentType !== "image/png" ||
    !/^[0-9a-f]{64}$/.test(artifact.sha256))) throw new RangeError("Invalid or ambiguous canvas reference");

  const byId = new Map<string, Region>();
  for (const region of regions) {
    if (!identity(region.id) || byId.has(region.id) || region.subjectId !== manifest.subject.id ||
        region.surface !== manifest.surface || !(
          region.surface === "ground-glass" ? ["raw", "upright"] : ["camera-upright"]
        ).includes(region.orientation)) throw new RangeError("Invalid or duplicate manifest ROI");
    byId.set(region.id, region);
  }
  const identities = new Set<string>();
  const measured = new Set<string>();
  for (const result of manifest.results) {
    const key = JSON.stringify([result.roiId ?? null, result.metric]);
    if (!identity(result.metric) || identities.has(key)) throw new RangeError("Invalid or duplicate measurement identity");
    identities.add(key);
    if (result.status === "UNSUPPORTED" || result.status === "NOT_VERIFIED") {
      if (result.roiId !== undefined || !identity(result.reason) || "value" in result || "meanLuminance" in result) {
        throw new RangeError("Invalid capability result");
      }
      continue;
    }
    const region = byId.get(result.roiId ?? "");
    if (!region || result.metric !== "roi-statistics") throw new RangeError("Invalid result ROI");
    measured.add(region.id);
    if (result.status === "REJECTED") {
      if (!identity(result.reason) || "count" in result || "meanLuminance" in result) throw new RangeError("Invalid rejection");
      continue;
    }
    if (result.status !== "SUPPORTED" && result.status !== "UNAVAILABLE") throw new RangeError("Invalid ROI status");

    const expected = resolveRegion(region, ...resolution.image);
    const area = (expected[2] - expected[0]) * (expected[3] - expected[1]);
    if (result.bounds.length !== 4 || !expected.every((edge, index) => result.bounds[index] === edge) ||
        ![result.count, result.excludedCount, area].every((count) => Number.isSafeInteger(count) && count >= 0) ||
        result.count + result.excludedCount !== area) throw new RangeError("Invalid ROI coverage");

    const signal = result.provenance;
    if (!isRelativeSignal(signal) || !identity(signal.stage) || !identity(signal.acquisition) ||
        !stringList(signal.transforms) || !stringList(signal.limitations) ||
        signal.surface !== manifest.surface || signal.orientation !== region.orientation) {
      throw new RangeError("Inconsistent ROI provenance");
    }
    if (result.status === "SUPPORTED") {
      if (!result.count) throw new RangeError("Supported ROI has no valid samples");
      validateStatistics(result);
    } else if (result.count !== 0 || result.reason !== "no-valid-samples" || "meanLuminance" in result) {
      throw new RangeError("Invalid unavailable ROI result");
    }
  }
  if (measured.size !== byId.size) throw new RangeError("Missing declared ROI measurement");
}

/** Reload the v2 shape and enforce the same evidence invariants as at export. */
export function parseRun(json: string): RunManifest {
  const data = JSON.parse(json) as RunManifest;
  validateRun(data);
  return data;
}
