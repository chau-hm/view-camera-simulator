import type { SceneDefinition } from "../../types/scene";
import {
  MACRO_COMPOUND_MOVEMENTS_APERTURE,
  MACRO_COMPOUND_MOVEMENTS_FOCAL_LENGTH_MM,
  MACRO_COMPOUND_MOVEMENTS_FOCUS_DISTANCE_RANGE_MM,
  MACRO_COMPOUND_MOVEMENTS_INITIAL_FOCUS_DISTANCE_MM,
  macroCompoundMovementsCameraPlacement,
  macroCompoundMovementsCompositionTargetBounds,
  macroCompoundMovementsFocusTargets,
  macroCompoundMovementsSceneBoundsMm,
} from "../macroCompoundMovementsGeometry";

export const macroCompoundMovementsScene: SceneDefinition = {
  id: "macro-compound-movements",
  name: "Macro — Compound Movements",
  description:
    "Correct the shape of three playing-card boxes, align focus across their printed details, check framing and explore depth of field.",
  assets: [],
  cameraPreset: {
    focalLengthMm: MACRO_COMPOUND_MOVEMENTS_FOCAL_LENGTH_MM,
    focusDistanceMm: MACRO_COMPOUND_MOVEMENTS_INITIAL_FOCUS_DISTANCE_MM,
    aperture: MACRO_COMPOUND_MOVEMENTS_APERTURE,
    frontRiseMm: 0,
    frontShiftMm: 0,
    frontTiltDeg: 0,
    frontSwingDeg: 0,
    rearRiseMm: 0,
    rearShiftMm: 0,
    rearTiltDeg: 0,
    rearSwingDeg: 0,
    cameraBodyPitchDeg: 0,
  },
  finiteFocusStrategy: {
    kind: "rear-standard-thin-lens",
    lensDatum: "baseline-origin",
    focusDistanceReference: "lens-to-focus-plane",
    filmDepthReference: "optical-axis-conjugate",
  },
  focusDistanceRangeMm: MACRO_COMPOUND_MOVEMENTS_FOCUS_DISTANCE_RANGE_MM,
  movementCapabilities: {
    available: ["frontTiltDeg", "frontSwingDeg", "rearTiltDeg", "rearSwingDeg"],
    hideUnavailableControls: true,
    selectionMode: "multiple",
    defaultMovement: "frontTiltDeg",
  },
  cameraControlPolicy: {
    infinityReset: false,
  },
  macroFocusMetricsCapability: { enabled: true },
  macroTeachingCapability: { kind: "compound-movements" },
  cameraPlacement: macroCompoundMovementsCameraPlacement,
  // Preserve the rig inspection angle independently of the closer product
  // view. The previous orbit was 720 mm along (-285, 154, -570) from the
  // nominal body centre at z = -75 mm.
  cameraInspectionPlacement: {
    position: { x: -312.9849375, y: 169.1216855, z: -700.969875 },
  },
  bounds: macroCompoundMovementsSceneBoundsMm,
  focusTargets: macroCompoundMovementsFocusTargets,
  compositionTargets: [
    {
      id: "macro-compound-critical-surfaces",
      label: "Three complete tuck boxes",
      worldBounds: macroCompoundMovementsCompositionTargetBounds,
    },
  ],
};
