import type { SceneDefinition } from "../../types/scene";
import geometry from "../shelfSwingGeometry";

export const shelfSwingScene: SceneDefinition = {
  id: "shelf-swing",
  sceneVariation: { enabled: true, schemaVersion: 1, supportedSchemaVersions: [1, 2] },
  name: "Shelf Swing",
  description:
    "Use front swing to rotate the vertical plane of sharp focus through three subjects arranged diagonally from front-left to back-right.",
  assets: [
    {
      id: "shelf-floor",
      kind: "model",
      source: "placeholder://shelf-floor.webp",
      textureFormat: "webp",
      loadStrategy: "eager",
    },
    {
      id: "shelf-diagonal-structure",
      kind: "model",
      source: "placeholder://shelf-structure.ktx2",
      textureFormat: "ktx2",
      loadStrategy: "eager",
    },
    {
      id: "shelf-decor",
      kind: "model",
      source: "placeholder://shelf-decor.ktx2",
      textureFormat: "ktx2",
      loadStrategy: "lazy",
    },
  ],
  cameraPreset: {
    focusDistanceMm: geometry.canonicalFocusDistanceMm,
   aperture: 11,
   frontRiseMm: 0,
   frontTiltDeg: 0,
   frontSwingDeg: 0,
    rearRiseMm: 0,
    rearShiftMm: 0,
    rearTiltDeg: 0,
    rearSwingDeg: 0,
 },
  finiteFocusStrategy: {
    kind: "rear-standard-thin-lens",
    lensDatum: "baseline-origin",
    focusDistanceReference: "lens-to-focus-plane",
    filmDepthReference: "optical-axis-conjugate",
  },
  cameraPlacement: {
    // Observer presentation from the open end of the browsing aisle. The
    // seven bays, near camera and storefront fit together at this elevation.
    position: { x: 1219, y: 950, z: -2713 },
    target: { x: 285, y: 400, z: 2888 },
  },
  bounds: {
    min: geometry.sceneBounds.min,
    max: geometry.sceneBounds.max,
  },
  focusTargets: geometry.focusTargets,
  compositionTargets: [
    {
      id: "shelf-diagonal",
      label: "Diagonal shelf coverage",
      worldBounds: {
        min: geometry.compositionTargetBounds.min,
        max: geometry.compositionTargetBounds.max,
      },
    },
  ],
};
