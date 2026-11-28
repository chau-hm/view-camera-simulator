import type { Vec3 } from "../../types/optics";
import type { PlanarReflection } from "../math/planarReflection";
import { cross, distance, magnitude, scale } from "../math/vec";

type ProjectionPlaneMm = Readonly<{
  origin: Vec3;
  topLeft: Vec3;
  topRight: Vec3;
  bottomLeft: Vec3;
  bottomRight: Vec3;
}>;

export type ProjectionView = Readonly<{
  originMm: Vec3;
  /** Camera-local -Z, +Y and +X respectively, expressed in world coordinates. */
  forward: Vec3;
  up: Vec3;
  right: Vec3;
  /** Object-side projection window. Corner labels follow the direct image. */
  projectionPlaneMm: ProjectionPlaneMm;
}>;

export type ReflectedProjectionView = ProjectionView & Readonly<{
  orientationParity: -1;
  /** Flip the reflected right axis to represent the view with a proper rotation. */
  rasterRight: Vec3;
  /** Multiply either view's NDC x by this sign to address the other view. */
  rasterNdcXSign: -1;
}>;

/** Derive reflected rays and an accompanying proper raster basis from a rigid projection view. */
export const deriveReflectedProjectionView = (
  source: ProjectionView,
  reflection: PlanarReflection,
): ReflectedProjectionView => {
  const basisTolerance = 1e-8;
  if (
    ![source.forward, source.up, source.right].every((axis) =>
      Math.abs(magnitude(axis) - 1) <= basisTolerance
    ) ||
    distance(cross(source.forward, source.up), source.right) > basisTolerance
  ) {
    throw new Error("Reflected projection requires a proper orthonormal camera basis");
  }

  const plane = source.projectionPlaneMm;
  const right = reflection.reflectDirection(source.right);
  return {
    originMm: reflection.reflectPoint(source.originMm),
    forward: reflection.reflectDirection(source.forward),
    up: reflection.reflectDirection(source.up),
    right,
    projectionPlaneMm: {
      origin: reflection.reflectPoint(plane.origin),
      topLeft: reflection.reflectPoint(plane.topLeft),
      topRight: reflection.reflectPoint(plane.topRight),
      bottomLeft: reflection.reflectPoint(plane.bottomLeft),
      bottomRight: reflection.reflectPoint(plane.bottomRight),
    },
    orientationParity: reflection.orientationParity,
    rasterRight: scale(right, -1),
    rasterNdcXSign: -1,
  };
};
