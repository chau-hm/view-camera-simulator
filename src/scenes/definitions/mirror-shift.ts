import type { SceneDefinition } from "../../types/scene";
import { mirrorShiftGeometry } from "../mirrorShiftGeometry";

export const mirrorShiftScene: SceneDefinition = {
  id: "mirror-shift",
  name: "Mirror Shift",
  description:
    "Use a planar mirror to see how camera position changes a reflection and how Front Shift restores framing.",
  assets: [],
  cameraPreset: {
    // The published 120 mm simulator profile has explicit finite angular coverage
    // and uses the shared canonical Image Circle path.
    focalLengthMm: 120,
    focusDistanceMm: 6000,
    aperture: 11,
    frontRiseMm: 0,
    frontShiftMm: 0,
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
    filmDepthReference: "rear-standard-z",
  },
  cameraPlacement: {
    // Observer framing for the working area and mirror. The physical
    // photographic camera and canonical bounds are specified independently.
    position: { x: 1530, y: 730, z: -2330 },
    target: { x: 260, y: 40, z: 1670 },
  },
  bounds: mirrorShiftGeometry.sceneBounds,
  focusTargets: [],
  compositionTargets: [],
  cameraControlPolicy: {
    movement: "fixed",
    focusDistance: "fixed",
    aperture: "fixed",
    infinityReset: false,
  },
  cameraRigTranslationCapability: {
    enabled: true,
    axis: "x",
    state: "mirrorShiftLessonState",
  },
  cameraFrontShiftCapability: {
    enabled: true,
    axis: "x",
  },
};
