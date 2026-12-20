import type { Bounds3, Vec3 } from "../types/optics";
import type { FocusTarget } from "../types/scene";

export const MACRO_DEPTH_SPECIMEN_CENTER_MM = { x: 0, y: 0, z: 400 } as const;
export const MACRO_DEPTH_FOCUS_DISTANCE_RANGE_MM = { min: 360, max: 440 } as const;
export const MACRO_DEPTH_INITIAL_FOCUS_DISTANCE_MM = 400;

// 2000FC frame in mm. +X to lens, +Y to finder, +Z out of the exposed crank side.
// The middle lever is the datum. A 40 mm lateral run recedes 10 mm.
// Use the same orthonormal basis for rendering and physical sample positions.
export const macroBodyFrame = {
  originMm: { x: -5, y: 0, z: 42 },
  x: { x: -Math.sqrt(15) / 4, y: 0, z: -0.25 },
  y: { x: 0, y: 1, z: 0 },
  z: { x: 0.25, y: 0, z: -Math.sqrt(15) / 4 },
} as const;

export function macroBodyToWorldMm(p: Vec3): Vec3 {
  const { originMm, x, y, z } = macroBodyFrame;
  const axis = (k: keyof Vec3) =>
    MACRO_DEPTH_SPECIMEN_CENTER_MM[k] +
    x[k] * (p.x - originMm.x) +
    y[k] * (p.y - originMm.y) +
    z[k] * (p.z - originMm.z);
  return { x: axis("x"), y: axis("y"), z: axis("z") };
}

function patch(id: string, label: string, part: string, localMm: Vec3) {
  const centerMm = macroBodyToWorldMm(localMm);
  const samples = [
    [-0.65, -0.6],
    [-0.65, 0.6],
    [0.65, -0.6],
    [0.65, 0.6],
  ].map(([dx, dy]) => macroBodyToWorldMm({ ...localMm, x: localMm.x + dx, y: localMm.y + dy }));
  return { id, label, part, localMm, centerMm, surfaceZMm: centerMm.z, samples };
}
export const MACRO_DEPTH_FOCUS_ZONE_SPECS = [
  patch("macro-depth-near", "Near precision detail", "winding-wheel", { x: 35, y: -16, z: 42 }),
  patch("macro-depth-middle", "Middle precision detail", "indicator-lever", { x: -5, y: 0, z: 42 }),
  patch("macro-depth-far", "Far precision detail", "a12-gear-carrier", { x: -45, y: 4, z: 42 }),
] as const;
export const macroDepthOfFieldFocusTargets: FocusTarget[] = MACRO_DEPTH_FOCUS_ZONE_SPECS.map(
  ({ id, label, centerMm, samples }) => ({
    id,
    label,
    worldPosition: centerMm,
    sampleWorldPositions: samples,
    weight: 1,
  }),
);

export const macroDepthOfFieldSubjectBoundsMm: Bounds3 = {
  min: { x: -92, y: -49, z: 370 },
  max: { x: 59, y: 49, z: 496 },
};
export const macroDepthOfFieldSceneBoundsMm: Bounds3 = {
  min: { x: -240, y: -230, z: -360 },
  max: { x: 240, y: 220, z: macroDepthOfFieldSubjectBoundsMm.max.z },
};
export const macroDepthOfFieldCameraPlacement = {
  position: { x: -58, y: 62, z: 218 },
  target: { x: -10, y: 0, z: 438 },
};
