import type { Bounds3, Vec3 } from "../types/optics";
import type { FocusTarget } from "../types/scene";
import { planeFromPointNormal, pointToPlaneSignedDistance } from "../core/math/plane";
import { add, dot, scale, vec } from "../core/math/vec";
import { calculateRearStandardFrame } from "../core/optics/calculateRearStandardFrame";

export const MACRO_COMPOUND_MOVEMENTS_ID = "macro-compound-movements" as const;
export const MACRO_COMPOUND_MOVEMENTS_FOCAL_LENGTH_MM = 150;
export const MACRO_COMPOUND_MOVEMENTS_APERTURE = 5.6 as const;
export const MACRO_COMPOUND_MOVEMENTS_INITIAL_FOCUS_DISTANCE_MM = 500;
export const MACRO_COMPOUND_MOVEMENTS_FOCUS_DISTANCE_RANGE_MM = { min: 450, max: 540 } as const;

// Forward construction. Fix the physical set once, independently of the
// learner's live optics. No rounding of the constructed plane or face offsets.
export const macroCompoundMovementsPublicCalibration = {
  rearTiltDeg: 6.9,
  rearSwingDeg: -7.4,
  frontTiltDeg: 3.4,
  frontSwingDeg: 3.2,
  focusDistanceMm: 490,
  aperture: MACRO_COMPOUND_MOVEMENTS_APERTURE,
} as const;

// Continuous Scheimpflug plane from deriveOpticsState at the above grid
// point. Freeze it so that an optics regression cannot move its own targets.
export const macroCompoundMovementsCanonicalPlane = planeFromPointNormal(
  vec(27.3043922740225, -29.060123052221186, 488.3748349482557),
  vec(-0.43607281790809793, -0.07653406836833979, -0.8966510100706301),
);
const { rearTiltDeg, rearSwingDeg } = macroCompoundMovementsPublicCalibration;
const { frame } = calculateRearStandardFrame(
  vec(0, 0, 0),
  0,
  rearTiltDeg,
  undefined,
  undefined,
  0,
  rearSwingDeg,
);
export const tuckFrame = { u: frame.rightWorld, v: frame.upWorld, normal: frame.normalWorld };
export const tuckDimensionsMm = { width: 65, height: 90, depth: 18 } as const;
export const displayOriginMm = vec(0, 0, 500);
export const displayStageMm = {
  halfWidth: 500,
  floor: -70,
  lip: -155,
  front: -90,
  bottom: -330,
  back: 245,
  top: 310,
} as const;

// +U points left in Upright Assist, +V up and +depth into the pack.
export const displayPointMm = (center: Vec3, u: number, v: number, depth = 0) =>
  add(
    center,
    add(add(scale(tuckFrame.u, u), scale(tuckFrame.v, v)), scale(tuckFrame.normal, depth)),
  );

const layout = [
  { id: "near-left", label: "Navy sunrise", u: 72, v: -25, detailV: 5 },
  { id: "centre", label: "Green compass star", u: -5, v: 25, detailV: 7 },
  { id: "far-right", label: "Oxblood tower", u: -83, v: -4, detailV: 6 },
] as const;

const { width, height, depth } = tuckDimensionsMm;
const cornersAt = (center: Vec3, d: number) => [
  displayPointMm(center, -width / 2, -height / 2, d),
  displayPointMm(center, width / 2, -height / 2, d),
  displayPointMm(center, width / 2, height / 2, d),
  displayPointMm(center, -width / 2, height / 2, d),
];

export const tuckBoxes = layout.map((spec) => {
  const reference = displayPointMm(displayOriginMm, spec.u, spec.v + spec.detailV);
  const plane = macroCompoundMovementsCanonicalPlane;
  const offsetMm =
    -pointToPlaneSignedDistance(reference, plane) / dot(plane.normal, tuckFrame.normal);
  const centerMm = displayPointMm(displayOriginMm, spec.u, spec.v, offsetMm);
  const front = cornersAt(centerMm, 0);
  return {
    ...spec,
    targetId: `macro-compound-${spec.id}`,
    centerMm,
    offsetMm,
    front,
    corners: [...front, ...cornersAt(centerMm, depth)],
    riserHeightMm: spec.v - height / 2 - displayStageMm.floor,
  };
});
export const macroCompoundMovementsFocusTargets: FocusTarget[] = tuckBoxes.map((box) => {
  const worldPosition = displayPointMm(box.centerMm, 0, box.detailV);
  return {
    id: box.targetId,
    label: box.label,
    weight: 1,
    worldPosition,
    sampleWorldPositions: [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y]) => displayPointMm(worldPosition, x * 0.55, y * 0.85)),
  };
});
const boundsFromPoints = (points: Vec3[]): Bounds3 => {
  const axis = (key: keyof Vec3) => points.map((p) => p[key]);
  return {
    min: vec(Math.min(...axis("x")), Math.min(...axis("y")), Math.min(...axis("z"))),
    max: vec(Math.max(...axis("x")), Math.max(...axis("y")), Math.max(...axis("z"))),
  };
};
const { halfWidth, floor, front, back, top, bottom, lip } = displayStageMm;
const setCorners = [-halfWidth, halfWidth].flatMap((x) => [
  displayPointMm(displayOriginMm, x, floor, front),
  displayPointMm(displayOriginMm, x, lip, front),
  displayPointMm(displayOriginMm, x, bottom, back),
  displayPointMm(displayOriginMm, x, top, back),
]);
const boxCorners = tuckBoxes.flatMap((b) => b.corners);
export const macroCompoundMovementsCompositionTargetBounds = boundsFromPoints(boxCorners);
export const macroCompoundMovementsSubjectBoundsMm = boundsFromPoints([
  ...boxCorners,
  ...setCorners,
]);
export const macroCompoundMovementsSceneBoundsMm = boundsFromPoints([
  ...setCorners,
  vec(-300, -240, -360),
  vec(300, 240, 600),
]);
export const macroCompoundMovementsCameraPlacement = {
  position: vec(-62, 76, 210),
  target: displayOriginMm,
};
export const macroCompoundMovementsLightingTargetMm = tuckBoxes[1].centerMm;
