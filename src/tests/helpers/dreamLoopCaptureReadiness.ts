import type { SceneCapacitySnapshot, SceneGraphCapacityMetrics } from "../../render/sceneCapacityProfiling";
import type { SceneVariantIdentity } from "../../types/sceneVariation";

type DreamLoopCaptureSnapshot = Pick<SceneCapacitySnapshot, "sceneId" | "viewportSubject">;

const isPositiveFiniteMetric = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

const hasRenderableSubjectMetrics = (
  metrics: SceneGraphCapacityMetrics | null,
): metrics is SceneGraphCapacityMetrics =>
  metrics !== null &&
  isPositiveFiniteMetric(metrics.objectCount) &&
  isPositiveFiniteMetric(metrics.meshCount) &&
  isPositiveFiniteMetric(metrics.effectiveTriangleCount) &&
  isPositiveFiniteMetric(metrics.renderableMeshCount) &&
  isPositiveFiniteMetric(metrics.renderableEffectiveTriangleCount);

export const isDreamLoopSubjectCaptureReady = (
  snapshot: DreamLoopCaptureSnapshot | null,
  expectedSceneId: string,
): snapshot is DreamLoopCaptureSnapshot & { viewportSubject: SceneGraphCapacityMetrics } =>
  snapshot !== null &&
  snapshot.sceneId === expectedSceneId &&
  hasRenderableSubjectMetrics(snapshot.viewportSubject);


export type DreamLoopCaptureIdentity = Readonly<{
  sceneId: string;
  previewEnabled: boolean;
  mode: "canonical";
} | {
  sceneId: string;
  previewEnabled: boolean;
  mode: "seeded";
  seed: number;
  schemaVersion: number;
}>;

const sameSceneVariant = (
  actual: SceneVariantIdentity | null,
  requested: SceneVariantIdentity | null,
): boolean => requested === null
  ? actual === null
  : actual?.sceneId === requested.sceneId &&
    actual.seed === requested.seed &&
    actual.schemaVersion === requested.schemaVersion;

export const getDreamLoopCaptureIdentityMismatch = (
  snapshot: SceneCapacitySnapshot | null,
  requested: DreamLoopCaptureIdentity,
  resolvedSearch: URLSearchParams,
): string | null => {
  if (!snapshot || !isDreamLoopSubjectCaptureReady(snapshot, requested.sceneId)) {
    return "No renderable viewport subject for " + requested.sceneId;
  }

  const route = snapshot.variationRoute;
  if (!route || route.status !== (requested.mode === "canonical" ? "disabled" : "resolved")) {
    return "Unexpected variation route status " + (route?.status ?? "missing");
  }
  if (route.previewEnabled !== requested.previewEnabled) {
    return "Unexpected Modernist preview activation";
  }

  const expectedVariant: SceneVariantIdentity | null = requested.mode === "seeded"
    ? { sceneId: requested.sceneId, seed: requested.seed, schemaVersion: requested.schemaVersion }
    : null;
  if (!sameSceneVariant(route.identity, expectedVariant)) return "Resolved route variant differs";
  if (expectedVariant === null) {
    if (
      resolvedSearch.get("lesson") !== "1" ||
      resolvedSearch.has("seed") ||
      resolvedSearch.has("sv")
    ) return "Canonical capture did not resolve through Lesson Observe";
  } else if (
    resolvedSearch.has("lesson") ||
    resolvedSearch.getAll("seed").join(",") !== String(expectedVariant.seed) ||
    resolvedSearch.getAll("sv").join(",") !== String(expectedVariant.schemaVersion)
  ) {
    return "Resolved URL does not carry the exact requested numbered identity";
  }

  let generation: "historical" | "modernist-canonical" | "modernist-v3" = "historical";
  if (requested.mode === "canonical" && requested.previewEnabled) generation = "modernist-canonical";
  if (requested.mode === "seeded" && requested.schemaVersion === 3) generation = "modernist-v3";

  const appearance = snapshot.viewportSubject.mountedAppearance;
  if (appearance?.generation !== generation || appearance.rootName !== "interior-corner-subject") {
    return "Unexpected mounted registered appearance " + (appearance?.generation ?? "missing");
  }
  if (!sameSceneVariant(appearance.identity, expectedVariant)) {
    return "Mounted registered subject variant differs";
  }
  if (!isPositiveFiniteMetric(appearance.renderableMeshCount)) {
    return "Mounted registered appearance has no renderable meshes";
  }
  const hasPreviewLight = appearance.lightNames.includes("interior-corner-window-daylight");
  if (hasPreviewLight !== (generation !== "historical")) {
    return "Mounted registered appearance has unexpected preview daylight";
  }
  if (generation === "modernist-v3" && !appearance.profileId) {
    return "Mounted Modernist variant has no resolved curatorial profile";
  }
  return null;
};
