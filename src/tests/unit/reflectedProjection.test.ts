import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cross, dot, magnitude, scale, subtract } from "../../core/math/vec";
import { createPlanarReflection } from "../../core/math/planarReflection";
import { deriveReflectedProjectionView, type ProjectionView } from "../../core/optics/reflectedProjection";
import { derivePlanarReflectionCamera } from "../../render/planarReflectionCamera";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import { mirrorShiftScene } from "../../scenes/definitions/mirror-shift";
import { mirrorShiftGeometry } from "../../scenes/mirrorShiftGeometry";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";
import { configureGroundGlassCamera } from "../../render/configureGroundGlassCamera";
import { resolveGroundGlassInspectionWindow } from "../../render/groundGlassInspectionWindow";
import type { CameraState } from "../../types/camera";
import type { Vec3 } from "../../types/optics";

const unit = (value: Vec3): Vec3 => scale(value, 1 / magnitude(value));

const expectVec3Close = (actual: Vec3, expected: Vec3, precision = 10): void => {
  expect(actual.x).toBeCloseTo(expected.x, precision);
  expect(actual.y).toBeCloseTo(expected.y, precision);
  expect(actual.z).toBeCloseTo(expected.z, precision);
};

const obliquePlanePointMm = { x: 1000, y: -700, z: 2400 };
const obliquePlaneNormal = unit({ x: 2, y: -1, z: 2 });

const referenceReflectPoint = (point: Vec3, planePoint: Vec3, normal: Vec3): Vec3 => {
  const offset = subtract(point, planePoint);
  return subtract(point, scale(normal, 2 * dot(offset, normal)));
};

const referenceReflectDirection = (direction: Vec3, normal: Vec3): Vec3 =>
  subtract(direction, scale(normal, 2 * dot(direction, normal)));

const projectedFilmCoordinates = (
  originMm: Vec3,
  plane: ProjectionView["projectionPlaneMm"],
  pointMm: Vec3,
) => {
  const horizontal = subtract(plane.topRight, plane.topLeft);
  const vertical = subtract(plane.bottomLeft, plane.topLeft);
  const normal = unit(cross(horizontal, vertical));
  const ray = subtract(pointMm, originMm);
  const distance = dot(subtract(plane.origin, originMm), normal) / dot(ray, normal);
  const hit = {
    x: originMm.x + ray.x * distance,
    y: originMm.y + ray.y * distance,
    z: originMm.z + ray.z * distance,
  };
  const relative = subtract(hit, plane.topLeft);
  return {
    u: dot(relative, horizontal) / dot(horizontal, horizontal),
    v: dot(relative, vertical) / dot(vertical, vertical),
  };
};

const makeProjectionView = (): ProjectionView => {
  const pointMm = { x: 1000, y: -700, z: 2400 };
  const normal = unit({ x: 2, y: -1, z: 2 });
  const forward = scale(normal, -1);
  const up = unit(subtract({ x: 0, y: 1, z: 0 }, scale(forward, dot({ x: 0, y: 1, z: 0 }, forward))));
  const right = unit(cross(forward, up));
  const originMm = {
    x: pointMm.x + normal.x * 8000,
    y: pointMm.y + normal.y * 8000,
    z: pointMm.z + normal.z * 8000,
  };
  const planeOrigin = {
    x: originMm.x + forward.x * 2000,
    y: originMm.y + forward.y * 2000,
    z: originMm.z + forward.z * 2000,
  };
  const corner = (rightDistance: number, upDistance: number): Vec3 => ({
    x: planeOrigin.x + right.x * rightDistance + up.x * upDistance,
    y: planeOrigin.y + right.y * rightDistance + up.y * upDistance,
    z: planeOrigin.z + right.z * rightDistance + up.z * upDistance,
  });

  return {
    originMm,
    forward,
    up,
    right,
    projectionPlaneMm: {
      origin: planeOrigin,
      topLeft: corner(-170, 125),
      topRight: corner(240, 125),
      bottomLeft: corner(-170, -90),
      bottomRight: corner(240, -90),
    },
  };
};

const cameraStateForMirrorShift = (rigLateralMm: number, frontShiftMm: number): CameraState => ({
  ...DEFAULT_CAMERA_STATE,
  ...mirrorShiftScene.cameraPreset,
  activeSceneId: mirrorShiftScene.id,
  activeTaskId: null,
  mode: "free",
  mirrorShiftLessonState: { rigLateralMm },
  frontShiftMm,
});

const projectWorld = (camera: THREE.Camera, pointMm: Vec3) => {
  const projected = new THREE.Vector3(
    pointMm.x * 0.001,
    pointMm.y * 0.001,
    pointMm.z * 0.001,
  ).project(camera);
  return { x: projected.x, y: projected.y, z: projected.z };
};

describe("derived reflected projection view", () => {
  it("preserves labelled asymmetric film coordinates while exposing reversed basis parity", () => {
    const source = makeProjectionView();
    const reflection = createPlanarReflection({
      pointMm: { x: 1000, y: -700, z: 2400 },
      normal: { x: 2, y: -1, z: 2 },
    });
    const before = structuredClone(source);
    const view = deriveReflectedProjectionView(source, reflection);
    const physicalPoints = [
      { x: 1320, y: -620, z: 3200 },
      { x: 760, y: -430, z: 2850 },
      { x: 1170, y: -860, z: 3550 },
      { x: 900, y: -780, z: 3000 },
    ];

    expect(source).toEqual(before);
    expectVec3Close(
      view.originMm,
      referenceReflectPoint(source.originMm, obliquePlanePointMm, obliquePlaneNormal),
    );
    expectVec3Close(view.forward, referenceReflectDirection(source.forward, obliquePlaneNormal));
    expectVec3Close(view.up, referenceReflectDirection(source.up, obliquePlaneNormal));
    expectVec3Close(view.right, referenceReflectDirection(source.right, obliquePlaneNormal));
    expectVec3Close(view.rasterRight, scale(view.right, -1));
    expect(view.orientationParity).toBe(-1);
    expect(view.rasterNdcXSign).toBe(-1);
    expectVec3Close(cross(view.forward, view.up), view.rasterRight);

    for (const [index, physicalPoint] of physicalPoints.entries()) {
      const virtualPoint = referenceReflectPoint(
        physicalPoint,
        obliquePlanePointMm,
        obliquePlaneNormal,
      );
      const direct = projectedFilmCoordinates(source.originMm, source.projectionPlaneMm, virtualPoint);
      const reflected = projectedFilmCoordinates(view.originMm, view.projectionPlaneMm, physicalPoint);
      expect(reflected.u, `labelled horizontal corner mapping for point ${index}`).toBeCloseTo(direct.u, 10);
      expect(reflected.v, `labelled vertical corner mapping for point ${index}`).toBeCloseTo(direct.v, 10);
    }

    expect(deriveReflectedProjectionView(source, reflection)).toEqual(view);
  });

  it("rejects a basis that cannot describe a rigid camera pose", () => {
    const source = makeProjectionView();
    const reflection = createPlanarReflection({
      pointMm: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
    });

    expect(() => deriveReflectedProjectionView({
      ...source,
      right: { x: 1, y: 0, z: 0 },
    }, reflection)).toThrow(/orthonormal camera basis/i);
    expect(() => deriveReflectedProjectionView({
      ...source,
      up: scale(source.up, 2),
    }, reflection)).toThrow(/orthonormal camera basis/i);
  });
});

describe("Three.js reflected perspective adapter", () => {
  const pointMm = obliquePlanePointMm;
  const normal = obliquePlaneNormal;
  const reflection = createPlanarReflection({ pointMm, normal });

  const makeTiltedAsymmetricCamera = () => {
    const camera = new THREE.PerspectiveCamera(45, 1.4, 0.2, 60);
    camera.projectionMatrix.makePerspective(-0.13, 0.19, 0.11, -0.08, 0.2, 60);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.position.set(
      pointMm.x * 0.001 + normal.x * 8,
      pointMm.y * 0.001 + normal.y * 8,
      pointMm.z * 0.001 + normal.z * 8,
    );
    const worldUp = new THREE.Vector3(0, 1, 0);
    const cameraForward = new THREE.Vector3(-normal.x, -normal.y, -normal.z);
    camera.up.copy(worldUp.addScaledVector(cameraForward, -worldUp.dot(cameraForward)).normalize());
    camera.lookAt(pointMm.x * 0.001, pointMm.y * 0.001, pointMm.z * 0.001);
    camera.updateMatrixWorld(true);
    return camera;
  };

  it("reuses only a detached output camera and never mutates the source camera", () => {
    const source = makeTiltedAsymmetricCamera();
    const sourceSnapshot = {
      position: source.position.toArray(),
      quaternion: source.quaternion.toArray(),
      world: source.matrixWorld.toArray(),
      projection: source.projectionMatrix.toArray(),
    };
    const expected = derivePlanarReflectionCamera(source, reflection).camera;
    const reusable = new THREE.PerspectiveCamera();
    reusable.scale.set(2, 3, 4);
    const actual = derivePlanarReflectionCamera(source, reflection, reusable).camera;

    expect(actual).toBe(reusable);
    expect(actual.position.toArray()).toEqual(expected.position.toArray());
    expect(actual.quaternion.toArray()).toEqual(expected.quaternion.toArray());
    expect(actual.matrixWorld.toArray()).toEqual(expected.matrixWorld.toArray());
    expect(actual.projectionMatrix.toArray()).toEqual(expected.projectionMatrix.toArray());
    expect(actual.scale.toArray()).toEqual([1, 1, 1]);
    expect(source.position.toArray()).toEqual(sourceSnapshot.position);
    expect(source.quaternion.toArray()).toEqual(sourceSnapshot.quaternion);
    expect(source.matrixWorld.toArray()).toEqual(sourceSnapshot.world);
    expect(source.projectionMatrix.toArray()).toEqual(sourceSnapshot.projection);

    expect(() => derivePlanarReflectionCamera(source, reflection, source))
      .toThrow(/distinct from its source/i);
    const attached = new THREE.PerspectiveCamera();
    new THREE.Group().add(attached);
    expect(() => derivePlanarReflectionCamera(source, reflection, attached))
      .toThrow(/detached from a scene graph/i);
    const manualMatrix = new THREE.PerspectiveCamera();
    manualMatrix.matrixAutoUpdate = false;
    expect(() => derivePlanarReflectionCamera(source, reflection, manualMatrix))
      .toThrow(/standard WebGL transform/i);
  });

  it("matches an explicit virtual-point camera projection after applying the declared raster parity", () => {
    const source = makeTiltedAsymmetricCamera();
    const sourceSnapshot = {
      position: source.position.toArray(),
      quaternion: source.quaternion.toArray(),
      up: source.up.toArray(),
      world: source.matrixWorld.toArray(),
      projection: source.projectionMatrix.toArray(),
    };
    const { camera: reflectedCamera, view } = derivePlanarReflectionCamera(source, reflection);
    const tangentRight = unit(cross(normal, { x: 0, y: 1, z: 0 }));
    const tangentUp = cross(normal, tangentRight);
    const samples = [
      { alongRight: -220, alongUp: -120 },
      { alongRight: -90, alongUp: 140 },
      { alongRight: 70, alongUp: -60 },
      { alongRight: 210, alongUp: 110 },
      { alongRight: 320, alongUp: 35 },
    ].map(({ alongRight, alongUp }) => ({
      physical: {
        x: pointMm.x + normal.x * 4000 + tangentRight.x * alongRight + tangentUp.x * alongUp,
        y: pointMm.y + normal.y * 4000 + tangentRight.y * alongRight + tangentUp.y * alongUp,
        z: pointMm.z + normal.z * 4000 + tangentRight.z * alongRight + tangentUp.z * alongUp,
      },
      // The fixture's signed normal coordinate changes from +4000 mm to
      // -4000 mm while its in-plane coordinates remain unchanged.
      virtual: {
        x: pointMm.x - normal.x * 4000 + tangentRight.x * alongRight + tangentUp.x * alongUp,
        y: pointMm.y - normal.y * 4000 + tangentRight.y * alongRight + tangentUp.y * alongUp,
        z: pointMm.z - normal.z * 4000 + tangentRight.z * alongRight + tangentUp.z * alongUp,
      },
    }));

    expect(source.position.toArray()).toEqual(sourceSnapshot.position);
    expect(source.quaternion.toArray()).toEqual(sourceSnapshot.quaternion);
    expect(source.up.toArray()).toEqual(sourceSnapshot.up);
    expect(source.matrixWorld.toArray()).toEqual(sourceSnapshot.world);
    expect(source.projectionMatrix.toArray()).toEqual(sourceSnapshot.projection);

    const rendererRight = new THREE.Vector3().setFromMatrixColumn(reflectedCamera.matrixWorld, 0);
    const rendererUp = new THREE.Vector3().setFromMatrixColumn(reflectedCamera.matrixWorld, 1);
    const rendererForward = reflectedCamera.getWorldDirection(new THREE.Vector3());
    expectVec3Close(rendererRight, view.rasterRight, 8);
    expect(rendererRight.clone().cross(rendererUp).dot(rendererForward)).toBeCloseTo(-1, 8);

    for (const sample of samples) {
      const directNdc = projectWorld(source, sample.virtual);
      const reflectedNdc = projectWorld(reflectedCamera, sample.physical);
      expect(view.rasterNdcXSign * reflectedNdc.x).toBeCloseTo(directNdc.x, 7);
      expect(reflectedNdc.y).toBeCloseTo(directNdc.y, 7);
      expect(reflectedNdc.z).toBeCloseTo(directNdc.z, 7);

      const depth = (reflectedNdc.z + 1) / 2;
      const reconstructed = new THREE.Vector3(
        reflectedNdc.x,
        reflectedNdc.y,
        2 * depth - 1,
      ).unproject(reflectedCamera);
      const physicalPointWorld = new THREE.Vector3(
        sample.physical.x * 0.001,
        sample.physical.y * 0.001,
        sample.physical.z * 0.001,
      );
      expect(reconstructed.distanceTo(physicalPointWorld)).toBeLessThan(1e-7);
    }

    const sourceCorners = {
      topLeft: new THREE.Vector3(-1, 1, -1).applyMatrix4(source.projectionMatrix.clone().invert())
        .applyMatrix4(source.matrixWorld).divideScalar(0.001),
      topRight: new THREE.Vector3(1, 1, -1).applyMatrix4(source.projectionMatrix.clone().invert())
        .applyMatrix4(source.matrixWorld).divideScalar(0.001),
      bottomLeft: new THREE.Vector3(-1, -1, -1).applyMatrix4(source.projectionMatrix.clone().invert())
        .applyMatrix4(source.matrixWorld).divideScalar(0.001),
      bottomRight: new THREE.Vector3(1, -1, -1).applyMatrix4(source.projectionMatrix.clone().invert())
        .applyMatrix4(source.matrixWorld).divideScalar(0.001),
    };
    const projectedCorner = (camera: THREE.Camera, point: Vec3) => projectWorld(camera, point);
    const sourceNearCornerNdc = {
      topLeft: { x: -1, y: 1 },
      topRight: { x: 1, y: 1 },
      bottomLeft: { x: -1, y: -1 },
      bottomRight: { x: 1, y: -1 },
    } as const;
    for (const label of Object.keys(sourceCorners) as (keyof typeof sourceCorners)[]) {
      const sourceCornerMm = sourceCorners[label];
      const reflectedCornerMm = referenceReflectPoint(sourceCornerMm, pointMm, normal);
      const directCorner = projectedCorner(source, sourceCorners[label]);
      const reflectedCorner = projectedCorner(reflectedCamera, reflectedCornerMm);
      expect(directCorner.x).toBeCloseTo(sourceNearCornerNdc[label].x, 7);
      expect(directCorner.y).toBeCloseTo(sourceNearCornerNdc[label].y, 7);
      expect(directCorner.z).toBeCloseTo(-1, 7);
      expect(view.rasterNdcXSign * reflectedCorner.x).toBeCloseTo(sourceNearCornerNdc[label].x, 7);
      expect(reflectedCorner.y).toBeCloseTo(sourceNearCornerNdc[label].y, 7);
      expect(reflectedCorner.z).toBeCloseTo(-1, 7);
    }

    const repeated = derivePlanarReflectionCamera(source, reflection);
    expect(repeated.camera.position.toArray()).toEqual(reflectedCamera.position.toArray());
    expect(repeated.camera.projectionMatrix.toArray()).toEqual(reflectedCamera.projectionMatrix.toArray());
  });

  it("preserves rolled non-normal Observer projection and reconstructs reflected depth", () => {
    const source = new THREE.PerspectiveCamera(45, 1.4, 0.22, 60);
    source.projectionMatrix.makePerspective(-0.14, 0.23, 0.17, -0.11, 0.22, 60);
    source.projectionMatrixInverse.copy(source.projectionMatrix).invert();

    const originMm = new THREE.Vector3(6000, 1000, 9000);
    source.position.copy(originMm).multiplyScalar(0.001);
    const mirrorOriginMm = new THREE.Vector3().copy(pointMm);
    source.lookAt(mirrorOriginMm.clone().multiplyScalar(0.001));
    const rollRad = THREE.MathUtils.degToRad(27);
    source.rotateZ(rollRad);
    source.updateMatrixWorld(true);

    const normalAxis = new THREE.Vector3().copy(normal);
    const forward = source.getWorldDirection(new THREE.Vector3());
    const rolledUp = new THREE.Vector3().setFromMatrixColumn(source.matrixWorld, 1);
    const levelUp = new THREE.Vector3(0, 1, 0).projectOnPlane(forward).normalize();
    expect(originMm.clone().sub(mirrorOriginMm).dot(normalAxis)).toBeGreaterThan(0);
    expect(forward.dot(normalAxis)).toBeGreaterThan(-0.95);
    expect(forward.dot(normalAxis)).toBeLessThan(-0.5);
    expect(rolledUp.angleTo(levelUp)).toBeCloseTo(rollRad, 10);
    expect(source.projectionMatrix.elements[8]).not.toBeCloseTo(0);
    expect(source.projectionMatrix.elements[9]).not.toBeCloseTo(0);

    const { camera, view } = derivePlanarReflectionCamera(source, reflection);
    expectVec3Close(camera.position, scale(referenceReflectPoint(originMm, pointMm, normal), 0.001));
    expectVec3Close(camera.getWorldDirection(new THREE.Vector3()), referenceReflectDirection(forward, normal));
    expectVec3Close(
      new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1),
      referenceReflectDirection(rolledUp, normal),
    );
    expect(camera.matrixWorld.determinant()).toBeCloseTo(1, 10);

    expect(view.rasterNdcXSign).toBe(-1);
    const sx = new THREE.Matrix4().makeScale(-1, 1, 1);
    const expectedProjection = sx.clone().multiply(source.projectionMatrix).multiply(sx);
    expect(camera.projectionMatrix.elements).toEqual(expectedProjection.elements);

    const tangent = new THREE.Vector3(1, 2, 0).normalize();
    const bitangent = normalAxis.clone().cross(tangent);
    const directSamples = [
      { acrossMm: -1700, upMm: 850, normalMm: 1100 },
      { acrossMm: 950, upMm: -950, normalMm: 2700 },
      { acrossMm: 400, upMm: 1300, normalMm: 4400 },
    ].map(({ acrossMm, upMm, normalMm }) => {
      // Keep the in-plane coordinates and reverse only the signed normal coordinate.
      const onMirrorMm = mirrorOriginMm.clone()
        .addScaledVector(tangent, acrossMm)
        .addScaledVector(bitangent, upMm);
      const physicalMm = onMirrorMm.clone().addScaledVector(normalAxis, normalMm);
      const virtualMm = onMirrorMm.clone().addScaledVector(normalAxis, -normalMm);
      const direct = projectWorld(source, virtualMm);
      const reflected = projectWorld(camera, physicalMm);
      expect(Math.max(Math.abs(direct.x), Math.abs(direct.y), Math.abs(direct.z))).toBeLessThan(1);
      expect(view.rasterNdcXSign * reflected.x).toBeCloseTo(direct.x, 8);
      expect(reflected.y).toBeCloseTo(direct.y, 8);
      expect(reflected.z).toBeCloseTo(direct.z, 8);

      const depth = (reflected.z + 1) / 2;
      const reconstructedWorld = new THREE.Vector3(reflected.x, reflected.y, 2 * depth - 1)
        .applyMatrix4(camera.projectionMatrixInverse)
        .applyMatrix4(camera.matrixWorld);
      expect(reconstructedWorld.distanceTo(physicalMm.clone().multiplyScalar(0.001))).toBeLessThan(1e-7);
      return direct;
    });

    for (const axis of ["x", "y", "z"] as const) {
      expect(new Set(directSamples.map((sample) => sample[axis].toFixed(3))).size).toBe(directSamples.length);
    }
  });

  it("rejects backend or projection conventions outside the adapter contract", () => {
    const webGpuCamera = makeTiltedAsymmetricCamera();
    webGpuCamera.coordinateSystem = THREE.WebGPUCoordinateSystem;
    expect(() => derivePlanarReflectionCamera(webGpuCamera, reflection)).toThrow(/standard WebGL/i);

    const obliqueProjectionCamera = makeTiltedAsymmetricCamera();
    obliqueProjectionCamera.projectionMatrix.elements[1] = 0.02;
    expect(() => derivePlanarReflectionCamera(obliqueProjectionCamera, reflection)).toThrow(/standard WebGL/i);
  });
});

describe("Mirror Shift off-axis projection preservation", () => {
  const inspectionWindow = resolveGroundGlassInspectionWindow({
    active: true,
    normalizedPan: { x: 0.2, y: -0.15 },
    magnification: 2,
  });
  const cases = [
    { rigLateralMm: 0, frontShiftMm: 0, label: "centered full-film camera" },
    { rigLateralMm: 0, frontShiftMm: 0, label: "neutral inspection crop", inspectionWindow },
    { rigLateralMm: 2000, frontShiftMm: 0, label: "whole-camera translation", inspectionWindow },
    { rigLateralMm: 0, frontShiftMm: -55, label: "Front Shift", inspectionWindow },
    { rigLateralMm: 2000, frontShiftMm: -55, label: "combined camera translation and Front Shift", inspectionWindow },
  ];

  for (const scenario of cases) {
    it(`preserves physical ray correspondence for ${scenario.label}`, () => {
      const optics = deriveOpticsState(
        cameraStateForMirrorShift(scenario.rigLateralMm, scenario.frontShiftMm),
        mirrorShiftScene,
      );
      expect(optics.filmCenterWorld.x).toBeCloseTo(scenario.rigLateralMm, 9);
      expect(optics.lensCenterWorld.x).toBeCloseTo(
        scenario.rigLateralMm + scenario.frontShiftMm,
        9,
      );

      const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 100);
      const configured = configureGroundGlassCamera(camera, optics, 0.01, 100, scenario.inspectionWindow);
      expect(configured.ok).toBe(true);
      if (!configured.ok) return;

      const reflection = createPlanarReflection({
        pointMm: mirrorShiftGeometry.mirror.plane.point,
        normal: { x: 0, y: 0, z: -1 },
      });
      const { camera: reflectedCamera, view } = derivePlanarReflectionCamera(camera, reflection);
      expect(reflectedCamera.near).toBeCloseTo(configured.near, 10);
      expect(reflectedCamera.far).toBeCloseTo(configured.far, 8);

      for (const prop of mirrorShiftGeometry.props) {
        // The fixture's mirror plane has a constant Z and preserves X and Y.
        // Known depths independently anchor the two explicit virtual reference points.
        const virtualPoint = { ...prop.position, z: prop.id === "tall-marker" ? 6000 : 5300 };
        const direct = projectWorld(camera, virtualPoint);
        const reflected = projectWorld(reflectedCamera, prop.position);
        expect(view.rasterNdcXSign * reflected.x).toBeCloseTo(direct.x, 6);
        expect(reflected.y).toBeCloseTo(direct.y, 6);
        expect(reflected.z).toBeCloseTo(direct.z, 6);
      }

      if (scenario.inspectionWindow) {
        expect(configured.left + configured.right).not.toBeCloseTo(0, 9);
        expect(configured.bottom + configured.top).not.toBeCloseTo(0, 9);
      } else {
        expect(configured.left).toBeCloseTo(-configured.right, 9);
        expect(configured.bottom).toBeCloseTo(-configured.top, 9);
      }
    });
  }
});
