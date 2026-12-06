import type { SceneDefinition } from "../../types/scene";
import geometry from "../obliqueTabletopGeometry";

export const obliqueTabletopScene: SceneDefinition = {
  id: "oblique-tabletop",
  sceneVariation: { enabled: true, schemaVersion: 1 },
  name: "Oblique Tabletop",
  description:
    "Photograph an inclined plan board resting on a normal table. Because the board recedes near-to-far and laterally, Tilt alone cannot align the whole subject plane; Swing is also required.",
  assets: [],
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
  focusDistanceRangeMm: geometry.focusDistanceRangeMm,
  // Observer entry framing only; the physical photographic camera is unchanged.
  cameraPlacement: {
    position: { x: 3273, y: 2316, z: -134 },
    target: geometry.observerCamera.target,
  },
  bounds: geometry.sceneBounds,
  focusTargets: geometry.focusTargets,
  compositionTargets: [
    {
      id: "subject-board-plane",
      label: "Canonical inclined subject board plane",
      worldBounds: geometry.compositionTargetBounds,
    },
  ],
  movementCapabilities: {
    available: ["frontTiltDeg", "frontSwingDeg"],
    selectionMode: "multiple",
    defaultMovement: "frontTiltDeg",
  },
  cameraControlPolicy: {
    aperture: "fixed",
    infinityReset: false,
  },
};
