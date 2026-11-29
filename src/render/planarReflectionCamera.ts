import { Matrix4, PerspectiveCamera, Vector3, WebGLCoordinateSystem } from "three";
import type { PlanarReflection } from "../core/math/planarReflection";
import { deriveReflectedProjectionView } from "../core/optics/reflectedProjection";
import { vecToWorld, WORLD_SCALE } from "./rttUtils";

const CLIP_NEAR_Z = -1;
const CLIP_FAR_Z = 1;

/**
 * CPU reference adapter for a rigid Three.js perspective camera with current
 * world and projection matrices and standard WebGL depth. The configured
 * projection matrix is authoritative, including any off-axis crop.
 */
export const derivePlanarReflectionCamera = (
  source: PerspectiveCamera,
  reflection: PlanarReflection,
  targetCamera?: PerspectiveCamera,
) => {
  if (targetCamera === source) {
    throw new Error("Planar reflection target camera must be distinct from its source");
  }
  if (targetCamera?.parent) {
    throw new Error("Planar reflection target camera must be detached from a scene graph");
  }
  if (
    targetCamera &&
    (!targetCamera.matrixAutoUpdate || !targetCamera.matrixWorldAutoUpdate ||
      targetCamera.coordinateSystem !== WebGLCoordinateSystem || targetCamera.reversedDepth)
  ) {
    throw new Error("Planar reflection target camera requires a detached standard WebGL transform");
  }

  const projection = source.projectionMatrix;
  const e = projection.elements;
  if (
    source.coordinateSystem !== WebGLCoordinateSystem || source.reversedDepth ||
    !e.every(Number.isFinite) ||
    e[11] !== -1 || e[0] <= 0 || e[5] <= 0 ||
    [1, 2, 3, 4, 6, 7, 12, 13, 15].some((index) => e[index] !== 0)
  ) {
    throw new Error("Planar reflection camera requires a standard WebGL perspective projection");
  }

  const inverseProjection = projection.clone().invert();
  const unprojectLocal = (x: number, y: number, z: number) =>
    new Vector3(x, y, z).applyMatrix4(inverseProjection);
  const near = -unprojectLocal(0, 0, CLIP_NEAR_Z).z;
  const far = -unprojectLocal(0, 0, CLIP_FAR_Z).z;
  if (!(near > 0 && far > near && Number.isFinite(far))) {
    throw new Error("Planar reflection camera requires a finite perspective clip range");
  }

  const world = source.matrixWorld;
  const nearPointMm = (x: number, y: number) =>
    unprojectLocal(x, y, CLIP_NEAR_Z).applyMatrix4(world).divideScalar(WORLD_SCALE);
  const view = deriveReflectedProjectionView({
    originMm: new Vector3().setFromMatrixPosition(world).divideScalar(WORLD_SCALE),
    forward: new Vector3().setFromMatrixColumn(world, 2).negate(),
    up: new Vector3().setFromMatrixColumn(world, 1),
    right: new Vector3().setFromMatrixColumn(world, 0),
    projectionPlaneMm: {
      origin: nearPointMm(0, 0),
      topLeft: nearPointMm(-1, 1),
      topRight: nearPointMm(1, 1),
      bottomLeft: nearPointMm(-1, -1),
      bottomRight: nearPointMm(1, -1),
    },
  }, reflection);

  const camera = targetCamera ?? new PerspectiveCamera(source.fov, source.aspect, near, far);
  camera.fov = source.fov;
  camera.aspect = source.aspect;
  camera.near = near;
  camera.far = far;
  camera.zoom = source.zoom;
  camera.focus = source.focus;
  camera.filmGauge = source.filmGauge;
  camera.filmOffset = source.filmOffset;
  camera.layers.mask = source.layers.mask;
  camera.scale.set(1, 1, 1);
  camera.position.set(...vecToWorld(view.originMm));
  camera.up.copy(view.up);
  const rotation = new Matrix4().makeBasis(
    new Vector3().copy(view.rasterRight),
    camera.up,
    new Vector3().copy(view.forward).negate(),
  );
  camera.quaternion.setFromRotationMatrix(rotation);
  camera.updateMatrixWorld(true);

  // Correct local X for the proper camera basis and clip X for ordinary
  // raster winding. The resulting raster is sampled at reflected NDC x.
  const flipX = new Matrix4().makeScale(view.rasterNdcXSign, 1, 1);
  camera.projectionMatrix.copy(flipX).multiply(projection).multiply(flipX);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

  return { camera, view };
};
