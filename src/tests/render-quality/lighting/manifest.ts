import { isRelativeSignal, resolveRegion, type Contribution, type Provenance, type Region, type Surface } from "./measurement";

export type RendererIdentity = {
  revision: string;
} & (
  | { implementation: "webgl-renderer"; api: "webgl2"; fallback: "none" }
  | { implementation: "webgpu-renderer"; api: "webgpu"; fallback: "none" }
  | { implementation: "webgpu-renderer"; api: "webgl2"; fallback: "internal-webgl" }
);

type Resolution = readonly [width: number, height: number];

export type RunManifest = {
  schemaVersion: 1;
  runId: string;
  sourceCommit: string;
  sourceDirty?: boolean;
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
  results: readonly (
    | { metric: string; roiId: string; status: "SUPPORTED"; provenance: Provenance; value: number }
    | { metric: string; roiId?: string; status: "UNSUPPORTED" | "NOT_VERIFIED" | "UNAVAILABLE"; reason: string }
  )[];
  artifacts: readonly { path: string; role: string }[];
  limitations: readonly string[];
};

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
  if (manifest.schemaVersion !== 1 || !/^[0-9a-f]{40}$/.test(manifest.sourceCommit) ||
      ![manifest.runId, manifest.subject.id, manifest.subject.version, manifest.preset, manifest.experiment,
        renderer.revision, manifest.environment.browser, manifest.environment.platform, manifest.quality,
        manifest.warmup, manifest.sampling].every((value) => value.trim()) ||
      !validBackend || !validResolution || !Number.isFinite(resolution.dpr) || resolution.dpr <= 0) {
    throw new RangeError("Invalid run identity, backend, resolution or acquisition metadata");
  }
  const byId = new Map<string, Region>();
  for (const region of regions) {
    if (!region.id || byId.has(region.id) || region.subjectId !== manifest.subject.id || region.surface !== manifest.surface) {
      throw new RangeError("Invalid or duplicate manifest ROI");
    }
    resolveRegion(region, ...resolution.image);
    byId.set(region.id, region);
  }
  for (const result of manifest.results) {
    const region = result.roiId === undefined ? undefined : byId.get(result.roiId);
    if (result.roiId !== undefined && !region) throw new RangeError("Unknown result ROI");
    if (result.status === "SUPPORTED") {
      if (!region || !Number.isFinite(result.value) || !isRelativeSignal(result.provenance) ||
          result.provenance.surface !== manifest.surface || result.provenance.orientation !== region.orientation) {
        throw new RangeError("Invalid supported measurement");
      }
    } else if (!["UNSUPPORTED", "NOT_VERIFIED", "UNAVAILABLE"].includes(result.status) ||
        !result.reason.trim() || "value" in result) throw new RangeError("Invalid unavailable measurement");
  }
}
