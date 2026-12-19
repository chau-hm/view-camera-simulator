import type { Bounds3, Vec3 } from "../types/optics";
import type { FocusTarget } from "../types/scene";

/** The public-step state used to calibrate the canonical oblique subject plane. */
export const MACRO_OBLIQUE_PLANE_PUBLIC_CALIBRATION = {
  frontTiltDeg: 6.3,
  focusDistanceMm: 390,
} as const;

export const MACRO_OBLIQUE_PLANE_FOCAL_LENGTH_MM = 150;
export const MACRO_OBLIQUE_PLANE_INITIAL_FOCUS_DISTANCE_MM = 400;
export const MACRO_OBLIQUE_PLANE_FOCUS_DISTANCE_RANGE_MM = {
  min: 360,
  max: 440,
} as const;

/**
 * The subject plane is the focus plane derived at the public calibration
 * state above. These values are recorded from the canonical Scheimpflug
 * solver so geometry, focus metadata, and tests share one physical surface.
 */
export const MACRO_OBLIQUE_PLANE_SURFACE_CENTER_Z_MM = 400.1734880185999;
export const MACRO_OBLIQUE_PLANE_SURFACE_SLOPE = 0.29275174683081145;
export const MACRO_OBLIQUE_PLANE_SURFACE_ANGLE_RAD = Math.atan(
  MACRO_OBLIQUE_PLANE_SURFACE_SLOPE,
);

export const MACRO_OBLIQUE_PLANE_SURFACE_NORMAL = {
  x: 0,
  y: Math.sin(MACRO_OBLIQUE_PLANE_SURFACE_ANGLE_RAD),
  z: -Math.cos(MACRO_OBLIQUE_PLANE_SURFACE_ANGLE_RAD),
} as const;

export const MACRO_OBLIQUE_PLATE_DIMENSIONS_MM = {
  x: 90,
  y: 160,
  thickness: 1.6,
} as const;

export const MACRO_OBLIQUE_PLATE_CENTER_MM = {
  x: 0,
  y: 0,
  z: MACRO_OBLIQUE_PLANE_SURFACE_CENTER_Z_MM,
} as const;

export const MACRO_OBLIQUE_TARGET_Y_MM = [-45, 0, 45] as const;
export const MACRO_OBLIQUE_TARGET_SAMPLE_X_MM = [-34, 0, 34] as const;
export const MACRO_OBLIQUE_TARGET_SAMPLE_Y_OFFSETS_MM = [-1, 0, 1] as const;

export const macroObliquePlaneSurfaceZAtY = (yMm: number): number =>
  MACRO_OBLIQUE_PLANE_SURFACE_CENTER_Z_MM +
  MACRO_OBLIQUE_PLANE_SURFACE_SLOPE * yMm;

export const macroObliquePlaneSurfacePoint = (xMm: number, yMm: number): Vec3 => ({
  x: xMm,
  y: yMm,
  z: macroObliquePlaneSurfaceZAtY(yMm),
});

const TARGET_IDS = [
  "macro-oblique-near",
  "macro-oblique-middle",
  "macro-oblique-far",
] as const;

const TARGET_LABELS = [
  "Near planar detail",
  "Middle planar detail",
  "Far planar detail",
] as const;

/** Physical focus regions distributed along one shared oblique plane. */
export const macroObliquePlaneFocusTargets: FocusTarget[] = MACRO_OBLIQUE_TARGET_Y_MM.map(
  (yMm, index) => ({
    id: TARGET_IDS[index],
    label: TARGET_LABELS[index],
    worldPosition: macroObliquePlaneSurfacePoint(0, yMm),
    sampleWorldPositions: MACRO_OBLIQUE_TARGET_SAMPLE_Y_OFFSETS_MM.flatMap(
      (yOffsetMm) =>
        MACRO_OBLIQUE_TARGET_SAMPLE_X_MM.map((xMm) =>
          macroObliquePlaneSurfacePoint(xMm, yMm + yOffsetMm),
        ),
    ),
    weight: 1,
  }),
);

// Drawing coordinates under the optical centre, in mm from the upper left
// of the populated face. This registration clears the ribbon, GPIO and I/O
// housings for the fixed grid without changing its uphill direction.
export const MACRO_OBLIQUE_BOARD_DATUM_MM = { u: 64.48, v: 40.66 } as const;
const { u, v } = MACRO_OBLIQUE_BOARD_DATUM_MM;
const { x: width, y: length, thickness } = MACRO_OBLIQUE_PLATE_DIMENSIONS_MM;
const sin = Math.sin(MACRO_OBLIQUE_PLANE_SURFACE_ANGLE_RAD);
const cos = Math.cos(MACRO_OBLIQUE_PLANE_SURFACE_ANGLE_RAD);
const rearDepth = thickness + 0.9; // FR4 and threaded insert flanges
const frontDepth = 15.82; // stacked USB above the calibrated face

/** Rotated board face only, independent of the calibrated sample grid. */
export const macroObliquePlaneCompositionTargetBounds: Bounds3 = {
  min: {
    x: v - width,
    y: -u * cos,
    z: MACRO_OBLIQUE_PLANE_SURFACE_CENTER_Z_MM - u * sin,
  },
  max: {
    x: v,
    y: (length - u) * cos,
    z: MACRO_OBLIQUE_PLANE_SURFACE_CENTER_Z_MM + (length - u) * sin,
  },
};

/** Include socket lips toward −x, the switch toward +x, and both depths. */
const face = macroObliquePlaneCompositionTargetBounds;
export const macroObliquePlaneSubjectBoundsMm: Bounds3 = {
  min: {
    x: face.min.x - 2,
    y: face.min.y - rearDepth * sin,
    z: face.min.z - frontDepth * cos,
  },
  max: {
    x: face.max.x + 3.5,
    y: face.max.y + frontDepth * sin,
    z: face.max.z + rearDepth * cos,
  },
};

/** Includes the close-focus camera assembly, support rail, and subject. */
export const macroObliquePlaneSceneBoundsMm: Bounds3 = {
  min: { x: -240, y: -230, z: -360 },
  max: { x: 240, y: 220, z: 450 },
};

export const macroObliquePlaneCameraPlacement = {
  position: { x: -280, y: 150, z: -220 },
  target: { x: 0, y: 0, z: 300 },
} as const;
