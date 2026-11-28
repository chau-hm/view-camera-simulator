import type { Plane, Vec3 } from "../../types/optics";
import { pointToPlaneSignedDistance } from "./plane";
import { intersectRayPlane } from "./ray";
import {
  DEFAULT_EPSILON,
  cross,
  dot,
  isFiniteVec3,
  magnitude,
  scale,
  subtract,
} from "./vec";

export type PlanarReflection = Readonly<{
  /** Reflective side is n·x > distance. Plane points and distance are in mm. */
  plane: Readonly<{ point: Readonly<Vec3>; normal: Readonly<Vec3>; distance: number }>;
  orientationParity: -1;
  /** Affine form: reflectDirection(pointMm) + translationMm. */
  translationMm: Readonly<Vec3>;
  reflectPoint: (pointMm: Vec3) => Vec3;
  reflectDirection: (direction: Vec3) => Vec3;
}>;

const unitVector = (value: Vec3, error: string): Vec3 => {
  const largest = Math.max(Math.abs(value.x), Math.abs(value.y), Math.abs(value.z));
  if (!Number.isFinite(largest) || largest === 0) throw new Error(error);
  const scaled = { x: value.x / largest, y: value.y / largest, z: value.z / largest };
  return scale(scaled, 1 / magnitude(scaled));
};

export const createPlanarReflection = (
  input: Readonly<{ pointMm: Vec3; normal: Vec3 }>,
): PlanarReflection => {
  const { x, y, z } = input.pointMm;
  const point = { x, y, z };
  const normal = unitVector(input.normal, "Planar reflection requires a finite non-zero plane normal");
  const distance = dot(normal, point);
  const translationMm = scale(normal, 2 * distance);
  if (!isFiniteVec3(point) || !isFiniteVec3(translationMm)) {
    throw new Error("Planar reflection requires a finite plane and affine offset");
  }

  const plane: Plane = { point, normal, distance };
  const reflect = (value: Vec3, normalComponent: number): Vec3 => {
    const reflected = subtract(value, scale(normal, 2 * normalComponent));
    if (!isFiniteVec3(reflected)) throw new Error("Planar reflection produced a non-finite vector");
    return reflected;
  };

  return {
    plane,
    orientationParity: -1,
    translationMm,
    reflectPoint: (pointMm) => reflect(pointMm, pointToPlaneSignedDistance(pointMm, plane)),
    reflectDirection: (direction) => reflect(direction, dot(normal, direction)),
  };
};

export type RectangularMirrorAperture = Readonly<{
  centerMm: Vec3;
  /** In-plane width direction. Height follows normal × right. */
  right: Vec3;
  halfWidthMm: number;
  halfHeightMm: number;
}>;

const BOUNDARY_TOLERANCE_MM = 1e-6;

/** Reference optical path through an ideal rectangular aperture, before scene occlusion. */
export const tracePlanarReflection = (
  reflection: PlanarReflection,
  aperture: RectangularMirrorAperture,
  viewpointMm: Vec3,
  sourceMm: Vec3,
): { mirrorIntersectionMm: Vec3; apparentPositionMm: Vec3 } | null => {
  const { plane } = reflection;
  const { centerMm, halfWidthMm, halfHeightMm } = aperture;
  const widthDirection = unitVector(aperture.right, "Mirror aperture requires a finite non-zero width axis");
  if (
    !isFiniteVec3(centerMm) ||
    Math.abs(pointToPlaneSignedDistance(centerMm, plane)) > BOUNDARY_TOLERANCE_MM ||
    Math.abs(dot(plane.normal, widthDirection)) > DEFAULT_EPSILON ||
    !Number.isFinite(halfWidthMm) || halfWidthMm <= 0 ||
    !Number.isFinite(halfHeightMm) || halfHeightMm <= 0
  ) {
    throw new Error("Mirror aperture requires a coplanar rectangle with positive finite extents");
  }

  if (
    !isFiniteVec3(viewpointMm) || !isFiniteVec3(sourceMm) ||
    pointToPlaneSignedDistance(viewpointMm, plane) <= BOUNDARY_TOLERANCE_MM ||
    pointToPlaneSignedDistance(sourceMm, plane) <= BOUNDARY_TOLERANCE_MM
  ) return null;

  const apparentPositionMm = reflection.reflectPoint(sourceMm);
  const displacement = subtract(apparentPositionMm, viewpointMm);
  const pathLengthMm = magnitude(displacement);
  if (!Number.isFinite(pathLengthMm) || pathLengthMm <= BOUNDARY_TOLERANCE_MM) return null;
  const hit = intersectRayPlane({
    origin: viewpointMm,
    direction: scale(displacement, 1 / pathLengthMm),
  }, plane);
  if (!hit || hit.distance <= 0 || hit.distance >= pathLengthMm) return null;

  const up = unitVector(cross(plane.normal, widthDirection), "Mirror aperture width axis is degenerate");
  const right = cross(up, plane.normal);
  const offset = subtract(hit.point, centerMm);
  if (
    Math.abs(dot(offset, right)) > halfWidthMm + BOUNDARY_TOLERANCE_MM ||
    Math.abs(dot(offset, up)) > halfHeightMm + BOUNDARY_TOLERANCE_MM
  ) return null;

  return { mirrorIntersectionMm: hit.point, apparentPositionMm };
};
