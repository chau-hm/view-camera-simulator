import { angleDeg, cross, dot, isFiniteVec3, magnitude, subtract, vec } from "../core/math/vec";
import { validateFilmCorners } from "../core/optics/calculateRearStandardFrame";
import { calculateGroundGlassCoverageGain } from "../core/optics/groundGlassCoverage";
import { projectWorldPointToFilmPlaneGroundGlass } from "../render/groundGlassFilmPlaneProjection";
import type { DerivedOpticsState, Vec3 } from "../types/optics";
import { CAMERA_CONSTANTS } from "../utils/constants";
import { tuckBoxes, tuckDimensionsMm, tuckFrame } from "./macroCompoundMovementsGeometry";

const { filmWidthMm, filmHeightMm } = CAMERA_CONSTANTS;
const faceAspect = tuckDimensionsMm.width / tuckDimensionsMm.height;

// At 450×360, 0.4° convergence or 0.7% taper amounts to roughly one
// pixel across the longest (151 px) edge. Use all three panels, never
// compare the apparent widths of products at different distances.
const limits = {
  horizontalConvergenceDeg: 0.4,
  verticalConvergenceDeg: 0.4,
  lengthMismatchPercent: 0.7,
  aspectErrorPercent: 1,
  shearDeg: 0.6,
};
export { limits as tuckProjectionLimits };
type Residuals = typeof limits;
const invalid = {
  topBottomMismatchPercent: NaN,
  valid: false,
  corrected: false,
  framed: false,
  horizontalConvergenceDeg: NaN,
  verticalConvergenceDeg: NaN,
  lengthMismatchPercent: NaN,
  aspectErrorPercent: NaN,
  shearDeg: NaN,
};

// Film +Y up. The front's -U,-V corner maps to upper right because the
// lens inverts both axes. Require this correspondence as well as winding.
export function measureTuckFace(points: readonly Vec3[]) {
  if (points.length !== 4 || !points.every(isFiniteVec3)) return null;
  const edges = points.map((p, i) => subtract(points[(i + 1) % 4], p));
  if (edges.some((edge, i) => magnitude(edge) < 1e-6 || cross(edge, edges[(i + 1) % 4]).z <= 0))
    return null;
  const [top, left, bottom, right] = edges;
  if (top.x >= 0 || left.y >= 0 || bottom.x <= 0 || right.y <= 0) return null;
  const [a, b, c, d] = edges.map(magnitude);
  return {
    topBottomMismatchPercent: 200 * Math.abs(a - c) / (a + c),
    horizontalConvergenceDeg: 180 - angleDeg(top, bottom),
    verticalConvergenceDeg: 180 - angleDeg(left, right),
    lengthMismatchPercent: 200 * Math.max(Math.abs(a - c) / (a + c), Math.abs(b - d) / (b + d)),
    aspectErrorPercent: 100 * Math.abs((a + c) / (b + d) / faceAspect - 1),
    shearDeg: Math.max(
      ...edges.map((edge, i) => Math.abs(angleDeg(edge, edges[(i + 1) % 4]) - 90)),
    ),
  };
}

// The full silhouettes of these convex packages must be disjoint. Each
// silhouette edge comes from a physical cuboid edge, including depth edges.
export function separatedTuckSilhouettes(a: Vec3[], b: Vec3[]) {
  return [a, b].some((points) =>
    points.some((point, i) => {
      const next = ((i + 1) % 4) + (i < 4 ? 0 : 4);
      return [next, (i + 4) % 8].some((j) => {
        const edge = subtract(points[j], point);
        const project = (p: Vec3) => cross(edge, p).z;
        const first = a.map(project),
          second = b.map(project);
        return Math.max(...first) < Math.min(...second) || Math.max(...second) < Math.min(...first);
      });
    }),
  );
}

export function evaluateTuckBoxProjection(optics: DerivedOpticsState | null | undefined) {
  if (
    !optics?.filmPlaneCornersWorld ||
    !optics.rearStandardFrame ||
    !optics.lensCenterWorld ||
    !isFiniteVec3(optics.lensCenterWorld) ||
    optics.diagnostics?.fallbackApplied ||
    ![
      optics.filmPlaneCornersWorld.topLeft,
      optics.filmPlaneCornersWorld.topRight,
      optics.filmPlaneCornersWorld.bottomLeft,
      optics.filmPlaneCornersWorld.bottomRight,
      optics.rearStandardFrame.centerWorld,
      optics.rearStandardFrame.rightWorld,
      optics.rearStandardFrame.upWorld,
      optics.rearStandardFrame.normalWorld,
    ].every((p) => p && isFiniteVec3(p)) ||
    validateFilmCorners(
      optics.filmPlaneCornersWorld,
      optics.rearStandardFrame,
      filmWidthMm,
      filmHeightMm,
    )
  )
    return invalid;
  const { lensCenterWorld, filmPlaneCornersWorld, groundGlassCoverage: coverage } = optics;
  const residuals: Residuals = {
    horizontalConvergenceDeg: 0,
    verticalConvergenceDeg: 0,
    lengthMismatchPercent: 0,
    aspectErrorPercent: 0,
    shearDeg: 0,
  };
  let topBottomMismatchPercent = 0;
  const silhouettes: Vec3[][] = [];
  let framed = !!coverage && coverage.kind !== "neutral";
  for (const box of tuckBoxes) {
    if (dot(subtract(box.centerMm, lensCenterWorld), tuckFrame.normal) <= 0) return invalid;
    const points: Vec3[] = [];
    for (const worldPoint of box.corners) {
      const { visible, uRaw, vRaw, filmPointWorld } = projectWorldPointToFilmPlaneGroundGlass({
        worldPoint,
        lensCenterWorld,
        filmPlaneCornersWorld,
      });
      if (
        !filmPointWorld ||
        !isFiniteVec3(filmPointWorld) ||
        !Number.isFinite(uRaw) ||
        !Number.isFinite(vRaw)
      )
        return invalid;
      const point = vec((uRaw - 0.5) * filmWidthMm, (0.5 - vRaw) * filmHeightMm, 0);
      points.push(point);
      framed =
        framed && visible && calculateGroundGlassCoverageGain(coverage, point.x, point.y) === 1;
    }
    const metrics = measureTuckFace(points.slice(0, 4));
    if (!metrics) return invalid;
    // Track just the change in spacing between side edges for Rear Tilt.
    topBottomMismatchPercent = Math.max(topBottomMismatchPercent, metrics.topBottomMismatchPercent);
    for (const key of Object.keys(limits) as (keyof Residuals)[])
      residuals[key] = Math.max(residuals[key], metrics[key]);
    framed = framed && silhouettes.every((other) => separatedTuckSilhouettes(points, other));
    silhouettes.push(points);
  }
  const corrected = (Object.keys(limits) as (keyof Residuals)[]).every(
    (key) => residuals[key] <= limits[key],
  );
  return { ...residuals, topBottomMismatchPercent, valid: true, corrected, framed };
}
