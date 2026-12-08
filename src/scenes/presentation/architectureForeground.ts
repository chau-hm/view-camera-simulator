import geometry from "../architectureForegroundGeometry";

/** Renderer-neutral canonical data consumed by the Architecture Foreground asset. */
export type ArchitectureForegroundPresentation = Readonly<{
  sceneId: "architecture-foreground";
  geometry: typeof geometry;
}>;

export const ARCHITECTURE_FOREGROUND_PRESENTATION: ArchitectureForegroundPresentation = {
  sceneId: "architecture-foreground",
  geometry,
};

/** Bounded photographic context, in world millimetres. The margin covers the
 * mounted courtyard and the canonical teaching envelope; it is not a camera clip. */
export const COURTYARD_RENDER_EXTENT_V1 = Object.freeze({
  version: 1,
  sceneId: "architecture-foreground",
  assetId: "architecture-foreground-courtyard-environment",
  bounds: Object.freeze({
    min: Object.freeze({ x: -13000, y: -2000, z: -5000 }),
    max: Object.freeze({ x: 13000, y: 4000, z: 17000 }),
  }),
});
