import * as THREE from "three";
import type { SceneVariantRouteResolution } from "../app/sceneVariationRoute";
import type { SceneVariantIdentity } from "../types/sceneVariation";
import type {
  GroundGlassProfilingSnapshot,
  GroundGlassProfilingTimingStats,
} from "./groundGlassProfiling";
import type { GroundGlassVisualPipelineCapabilities } from "./backend/visualPipelineCapabilities";

export type SceneCapacityAppearance = Readonly<{
  generation: "historical" | "modernist-canonical" | "modernist-v3";
  rootName: string;
  identity: SceneVariantIdentity | null;
  profileId: string | null;
  renderableMeshCount: number;
  lightNames: readonly string[];
}>;

export type SceneGraphCapacityMetrics = Readonly<{
  objectCount: number;
  meshCount: number;
  renderableMeshCount: number;
  instancedMeshCount: number;
  lightCount: number;
  lineCount: number;
  pointsCount: number;
  uniqueGeometryCount: number;
  uniqueMaterialCount: number;
  uniqueTextureCount: number;
  triangleCount: number;
  instancedTriangleCount: number;
  effectiveTriangleCount: number;
  renderableEffectiveTriangleCount: number;
  mountedAppearance?: SceneCapacityAppearance;
}>;

export type SceneCapacityRendererResources = Readonly<{
  geometries: number;
  textures: number;
}>;

export type SceneCapacityFrameCadence = Readonly<{
  p50Ms: number | null;
  p95Ms: number | null;
  approxFps: number | null;
  count: number;
}>;

export type SceneCapacityRuntimeDetails = Readonly<{
  rttSubject: SceneGraphCapacityMetrics | null;
  rendererResources: SceneCapacityRendererResources | null;
}>;

export type SceneCapacitySnapshot = Readonly<{
  sceneId: string | null;
  viewportSubject: SceneGraphCapacityMetrics | null;
  rttSubject: SceneGraphCapacityMetrics | null;
  rendererResources: SceneCapacityRendererResources | null;
  visualPipeline: GroundGlassVisualPipelineCapabilities | null;
  frameCadence: SceneCapacityFrameCadence;
  groundGlass: GroundGlassProfilingSnapshot | null;
  variationRoute?: Readonly<{
    status: SceneVariantRouteResolution["status"];
    identity: SceneVariantIdentity | null;
    previewEnabled: boolean;
  }>;
}>;

const EMPTY_FRAME_CADENCE: SceneCapacityFrameCadence = {
  p50Ms: null,
  p95Ms: null,
  approxFps: null,
  count: 0,
};

const finiteNonNegative = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const triangleCountForGeometry = (geometry: THREE.BufferGeometry): number => {
  const count = geometry.index?.count ?? geometry.attributes.position?.count ?? 0;
  return Number.isFinite(count) && count > 0 ? Math.floor(count / 3) : 0;
};

const trianglesInRenderableRange = (
  geometry: THREE.BufferGeometry,
  rangeStart: number,
  rangeCount: number,
): number => {
  const elementCount = geometry.index?.count ?? geometry.attributes.position?.count ?? 0;
  if (!Number.isFinite(elementCount) || elementCount < 3) return 0;

  const requestedDrawStart = geometry.drawRange.start;
  const drawStart = Number.isFinite(requestedDrawStart)
    ? Math.max(0, requestedDrawStart)
    : elementCount;
  const requestedDrawCount = geometry.drawRange.count;
  const drawEnd = requestedDrawCount === Infinity
    ? elementCount
    : Number.isFinite(requestedDrawCount)
      ? Math.min(elementCount, drawStart + Math.max(0, requestedDrawCount))
      : drawStart;
  const segmentStart = Number.isFinite(rangeStart) ? Math.max(0, rangeStart) : elementCount;
  const segmentEnd = rangeCount === Infinity
    ? elementCount
    : Number.isFinite(rangeCount)
      ? Math.min(elementCount, segmentStart + Math.max(0, rangeCount))
      : segmentStart;
  const visibleStart = Math.max(drawStart, segmentStart);
  const visibleEnd = Math.min(drawEnd, segmentEnd);
  return Math.floor(Math.max(0, visibleEnd - visibleStart) / 3);
};

const materialCanRender = (material: THREE.Material | undefined): boolean =>
  material instanceof THREE.Material && material.visible &&
  Number.isFinite(material.opacity) && material.opacity > 0;

const renderableTriangleCountForMesh = (mesh: THREE.Mesh): number => {
  if (!(mesh.geometry instanceof THREE.BufferGeometry)) return 0;
  const geometry = mesh.geometry;
  const materials = mesh.material;

  if (Array.isArray(materials)) {
    return geometry.groups.reduce((triangleCount, group) => {
      const materialIndex = group.materialIndex ?? 0;
      if (!materialCanRender(materials[materialIndex])) return triangleCount;
      return triangleCount + trianglesInRenderableRange(
        geometry,
        group.start,
        group.count,
      );
    }, 0);
  }

  return materialCanRender(materials)
    ? trianglesInRenderableRange(geometry, 0, Infinity)
    : 0;
};

const collectTextures = (
  value: unknown,
  textures: Set<THREE.Texture>,
  visited: WeakSet<object>,
  depth: number,
): void => {
  if (value instanceof THREE.Texture) {
    textures.add(value);
    return;
  }
  if (depth <= 0 || value === null || typeof value !== "object") return;
  if (visited.has(value)) return;
  visited.add(value);

  if (Array.isArray(value)) {
    value.forEach((entry) => collectTextures(entry, textures, visited, depth - 1));
    return;
  }

  Object.values(value as Record<string, unknown>).forEach((entry) =>
    collectTextures(entry, textures, visited, depth - 1),
  );
};

const collectMaterialResources = (
  material: THREE.Material,
  materials: Set<THREE.Material>,
  textures: Set<THREE.Texture>,
): void => {
  materials.add(material);
  const visited = new WeakSet<object>();
  collectTextures(material, textures, visited, 3);
};

/**
 * Collect static scene-graph pressure without touching a renderer or GPU.
 * Resource sets are identity-based so shared geometry/material/texture objects
 * are counted once even when many meshes reference them.
 */
export const collectSceneGraphCapacity = (
  root: THREE.Object3D,
): SceneGraphCapacityMetrics => {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  let objectCount = 0;
  let meshCount = 0;
  let renderableMeshCount = 0;
  let instancedMeshCount = 0;
  let lightCount = 0;
  let lineCount = 0;
  let pointsCount = 0;
  let triangleCount = 0;
  let instancedTriangleCount = 0;
  let renderableEffectiveTriangleCount = 0;
  const visibleAppearanceRoots = new Map<THREE.Object3D, Omit<SceneCapacityAppearance, "lightNames" | "renderableMeshCount"> & {
    lightNames: string[];
    renderableMeshCount: number;
  }>();

  const scopedAppearance = (object: THREE.Object3D) => {
    let ancestor = object.parent;
    while (ancestor) {
      const appearance = visibleAppearanceRoots.get(ancestor);
      if (appearance) return appearance;
      if (ancestor === root) break;
      ancestor = ancestor.parent;
    }
  };

  root.traverse((object) => {
    objectCount += 1;
    if (object instanceof THREE.Light) lightCount += 1;
    if (object instanceof THREE.Line) lineCount += 1;
    if (object instanceof THREE.Points) pointsCount += 1;

    const materialValue = (object as unknown as { material?: unknown }).material;
    if (materialValue instanceof THREE.Material) {
      collectMaterialResources(materialValue, materials, textures);
    } else if (Array.isArray(materialValue)) {
      materialValue.forEach((material) => {
        if (material instanceof THREE.Material) {
          collectMaterialResources(material, materials, textures);
        }
      });
    }

    if (!(object instanceof THREE.Mesh)) return;
    meshCount += 1;
    const geometry = object.geometry;
    if (!(geometry instanceof THREE.BufferGeometry)) return;
    geometries.add(geometry);
    const baseTriangles = triangleCountForGeometry(geometry);
    if (object instanceof THREE.InstancedMesh) {
      instancedMeshCount += 1;
      instancedTriangleCount += baseTriangles * Math.max(0, object.count);
    } else {
      triangleCount += baseTriangles;
    }
  });

  // traverseVisible respects visibility on the subject root and every parent
  // below it, so hidden descendants cannot qualify as capture-ready content.
  root.traverseVisible((object) => {
    if (object instanceof THREE.Group) {
      const appearance = readSceneCapacityAppearance(object);
      if (appearance) visibleAppearanceRoots.set(object, appearance);
    }
    if (visibleAppearanceRoots.size > 0 && object instanceof THREE.Light) {
      scopedAppearance(object)?.lightNames.push(object.name);
    }
    if (!(object instanceof THREE.Mesh)) return;
    const renderableTriangles = renderableTriangleCountForMesh(object);
    const instanceCount = object instanceof THREE.InstancedMesh
      ? Math.max(0, object.count)
      : 1;
    if (renderableTriangles === 0 || instanceCount === 0) return;
    renderableMeshCount += 1;
    renderableEffectiveTriangleCount += renderableTriangles * instanceCount;
    if (visibleAppearanceRoots.size > 0) {
      const appearance = scopedAppearance(object);
      if (appearance) appearance.renderableMeshCount += 1;
    }
  });

  const mountedAppearance = visibleAppearanceRoots.size === 1
    ? visibleAppearanceRoots.values().next().value
    : undefined;

  return {
    objectCount,
    meshCount,
    renderableMeshCount,
    instancedMeshCount,
    lightCount,
    lineCount,
    pointsCount,
    uniqueGeometryCount: geometries.size,
    uniqueMaterialCount: materials.size,
    uniqueTextureCount: textures.size,
    triangleCount,
    instancedTriangleCount,
    effectiveTriangleCount: triangleCount + instancedTriangleCount,
    renderableEffectiveTriangleCount,
    ...(mountedAppearance ? { mountedAppearance } : {}),
  };
};

const readSceneCapacityAppearance = (group: THREE.Group) => {
  const { appearanceGeneration, modernistProfileId, sceneVariantIdentity } = group.userData;
  if (
    appearanceGeneration !== "historical" &&
    appearanceGeneration !== "modernist-canonical" &&
    appearanceGeneration !== "modernist-v3"
  ) return null;
  // Record values from the constructed subject only. Route and capability have
  // their own independent evidence in the debug snapshot.
  return {
    generation: appearanceGeneration as SceneCapacityAppearance["generation"],
    rootName: group.name,
    identity: (sceneVariantIdentity ?? null) as SceneVariantIdentity | null,
    profileId: typeof modernistProfileId === "string" ? modernistProfileId : null,
    renderableMeshCount: 0,
    lightNames: [],
  };
};

export const readSceneCapacityRendererResources = (
  renderer: unknown,
): SceneCapacityRendererResources | null => {
  const memory = (
    renderer as { info?: { memory?: { geometries?: unknown; textures?: unknown } } }
  )?.info?.memory;
  if (!memory || !finiteNonNegative(memory.geometries) || !finiteNonNegative(memory.textures)) {
    return null;
  }
  return {
    geometries: memory.geometries,
    textures: memory.textures,
  };
};

export const isSceneCapacityProfilingEnabled = (search?: string): boolean => {
  const locationSearch = search ?? (typeof window !== "undefined" ? window.location.search : "");
  return new URLSearchParams(locationSearch).get("sceneCapacityProfiling") === "1";
};

export const resolveSceneCapacityFrameCadence = (
  snapshot: GroundGlassProfilingSnapshot | null | undefined,
): SceneCapacityFrameCadence => {
  if (!snapshot) return { ...EMPTY_FRAME_CADENCE };
  const frame: GroundGlassProfilingTimingStats = snapshot.frame;
  return {
    p50Ms: frame.p50Ms,
    p95Ms: frame.p95Ms,
    approxFps: snapshot.approxFps,
    count: frame.count,
  };
};

export const createSceneCapacitySnapshot = ({
  sceneId,
  viewportSubject = null,
  rttSubject = null,
  rendererResources = null,
  visualPipeline = null,
  groundGlass = null,
}: {
  sceneId: string | null;
  viewportSubject?: SceneGraphCapacityMetrics | null;
  rttSubject?: SceneGraphCapacityMetrics | null;
  rendererResources?: SceneCapacityRendererResources | null;
  visualPipeline?: GroundGlassVisualPipelineCapabilities | null;
  groundGlass?: GroundGlassProfilingSnapshot | null;
}): SceneCapacitySnapshot => ({
  sceneId,
  viewportSubject,
  rttSubject,
  rendererResources,
  visualPipeline,
  frameCadence: resolveSceneCapacityFrameCadence(groundGlass),
  groundGlass,
});
