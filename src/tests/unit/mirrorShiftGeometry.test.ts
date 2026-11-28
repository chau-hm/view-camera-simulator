import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";
import {
  mirrorShiftGeometry,
  mirrorShiftMirrorPlane,
  reflectPointAcrossMirrorPlane,
  resolveMirrorShiftCameraAnchors,
} from "../../scenes/mirrorShiftGeometry";
import { mirrorShiftScene } from "../../scenes/definitions/mirror-shift";
import {
  createMirrorShiftGroup,
  createMirrorShiftAssetGroup,
  disposeMirrorShiftGroup,
  getMirrorShiftAperture,
} from "../../render/MirrorShiftSubjectFactory";
import { MIRROR_SHIFT_PRESENTATION } from "../../scenes/presentation/mirrorShift";
import { isGroundGlassRttScene } from "../../render/groundGlassRttScenes";
import { projectWorldPointToFilmPlaneGroundGlass } from "../../render/groundGlassFilmPlaneProjection";
import { configureTeachingShadowParticipation } from "../../render/TeachingLighting";

const toWorldMm = (millimetres: number): number => millimetres * 0.001;

describe("Mirror Shift planar reflection geometry", () => {
  it("reflects a point across the mirror plane while preserving parallel coordinates", () => {
    const point = { x: 240, y: -360, z: 3000 };
    const reflected = reflectPointAcrossMirrorPlane(point);

    expect(reflected).toEqual({ x: 240, y: -360, z: 5400 });
    expect(Math.abs(point.z - mirrorShiftMirrorPlane.point.z)).toBe(
      Math.abs(reflected.z - mirrorShiftMirrorPlane.point.z),
    );
  });

  it("satisfies the plane reflection invariants for a simple x = 0 teaching plane", () => {
    const plane = {
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 1, y: 0, z: 0 },
    };
    const point = { x: 100, y: 20, z: -50 };
    const reflected = reflectPointAcrossMirrorPlane(point, plane);

    expect(reflectPointAcrossMirrorPlane(plane.point, plane)).toEqual(plane.point);
    expect(reflected).toEqual({ x: -100, y: 20, z: -50 });
    expect(reflected.y).toBe(point.y);
    expect(reflected.z).toBe(point.z);

    const signedDistance = point.x - plane.point.x;
    const reflectedSignedDistance = reflected.x - plane.point.x;
    expect(reflectedSignedDistance).toBe(-signedDistance);
    expect(reflectPointAcrossMirrorPlane(reflected, plane)).toEqual(point);
  });

  it("normalizes a scene-specific plane normal without changing the reflection result", () => {
    const point = { x: 100, y: 20, z: -50 };
    const unitNormalReflection = reflectPointAcrossMirrorPlane(point, {
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 1, y: 0, z: 0 },
    });
    const scaledNormalReflection = reflectPointAcrossMirrorPlane(point, {
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 4, y: 0, z: 0 },
    });

    expect(scaledNormalReflection).toEqual(unitNormalReflection);
  });

  it("keeps the plane fixed and derives every reflected prop from its real counterpart", () => {
    expect(
      reflectPointAcrossMirrorPlane(mirrorShiftMirrorPlane.point),
    ).toEqual(mirrorShiftMirrorPlane.point);

    mirrorShiftGeometry.props.forEach((prop, index) => {
      expect(mirrorShiftGeometry.reflectedProps[index].position).toEqual(
        reflectPointAcrossMirrorPlane(prop.position),
      );
    });
  });

  it("keeps the neutral camera state finite and routes the scene through RTT", () => {
    const camera = {
      ...DEFAULT_CAMERA_STATE,
      ...mirrorShiftScene.cameraPreset,
      activeSceneId: mirrorShiftScene.id,
      activeTaskId: null,
      mode: "free" as const,
    };
    const optics = deriveOpticsState(camera, mirrorShiftScene);

    expect(isGroundGlassRttScene(mirrorShiftScene.id)).toBe(true);
    expect(optics.diagnostics.fallbackApplied).toBe(false);
    expect(optics.diagnostics.errorMessage).toBeUndefined();
    expect([
      optics.lensCenterWorld,
      optics.filmCenterWorld,
      optics.opticalAxis.direction,
      optics.filmPlaneCornersWorld.topLeft,
      optics.filmPlaneCornersWorld.bottomRight,
    ].every((value) => Object.values(value).every(Number.isFinite))).toBe(true);
    expect(mirrorShiftScene.cameraPreset.frontRiseMm).toBe(0);
    expect(mirrorShiftScene.cameraPreset.frontTiltDeg).toBe(0);
    expect(mirrorShiftScene.cameraPreset.frontSwingDeg).toBe(0);
    expect(mirrorShiftScene.cameraPreset.rearRiseMm).toBe(0);
    expect(mirrorShiftScene.cameraPreset.rearTiltDeg).toBe(0);
  });

  it("translates the complete canonical rig without changing its orientation or relative geometry", () => {
    const neutralCamera = {
      ...DEFAULT_CAMERA_STATE,
      ...mirrorShiftScene.cameraPreset,
      activeSceneId: mirrorShiftScene.id,
      activeTaskId: null,
      mode: "free" as const,
      mirrorShiftLessonState: { rigLateralMm: 0 },
    };
    const movedCamera = {
      ...neutralCamera,
      mirrorShiftLessonState: { rigLateralMm: 1800 },
    };
    const neutral = deriveOpticsState(neutralCamera, mirrorShiftScene);
    const moved = deriveOpticsState(movedCamera, mirrorShiftScene);

    expect(moved.cameraRigTransform.rigOriginWorld).toEqual({
      x: 1800,
      y: 0,
      z: 0,
    });
    expect(moved.lensCenterWorld.x - neutral.lensCenterWorld.x).toBeCloseTo(1800, 10);
    expect(moved.filmCenterWorld.x - neutral.filmCenterWorld.x).toBeCloseTo(1800, 10);
    expect(moved.rearStandardFrame.centerWorld.x - neutral.rearStandardFrame.centerWorld.x).toBeCloseTo(1800, 10);
    for (const corner of ["topLeft", "topRight", "bottomLeft", "bottomRight"] as const) {
      expect(
        moved.filmPlaneCornersWorld[corner].x - neutral.filmPlaneCornersWorld[corner].x,
      ).toBeCloseTo(1800, 10);
    }
    expect(moved.lensNormalWorld).toEqual(neutral.lensNormalWorld);
    expect(moved.filmNormalWorld).toEqual(neutral.filmNormalWorld);
    expect(moved.opticalAxis.direction).toEqual(neutral.opticalAxis.direction);
    expect(moved.cameraBodyLocalGeometry).toEqual(neutral.cameraBodyLocalGeometry);
  });

  it("moves only the rig-local lens/front standard for canonical front shift", () => {
    const neutralCamera = {
      ...DEFAULT_CAMERA_STATE,
      ...mirrorShiftScene.cameraPreset,
      activeSceneId: mirrorShiftScene.id,
      activeTaskId: null,
      mode: "free" as const,
      mirrorShiftLessonState: { rigLateralMm: 0 },
      frontShiftMm: 0,
    };
    const shiftedCamera = { ...neutralCamera, frontShiftMm: 40 };
    const neutral = deriveOpticsState(neutralCamera, mirrorShiftScene);
    const shifted = deriveOpticsState(shiftedCamera, mirrorShiftScene);

    expect(
      shifted.cameraBodyLocalGeometry.lensCenterLocal.x -
        neutral.cameraBodyLocalGeometry.lensCenterLocal.x,
    ).toBeCloseTo(40, 10);
    expect(shifted.lensCenterWorld.x - neutral.lensCenterWorld.x).toBeCloseTo(40, 10);
    expect(shifted.lensPlane.point.x - neutral.lensPlane.point.x).toBeCloseTo(40, 10);
    expect(shifted.lensNormalWorld).toEqual(neutral.lensNormalWorld);
    expect(shifted.cameraRigTransform).toEqual(neutral.cameraRigTransform);
    expect(shifted.cameraRigPlacement).toEqual(neutral.cameraRigPlacement);
    expect(shifted.filmCenterWorld).toEqual(neutral.filmCenterWorld);
    expect(shifted.filmNormalWorld).toEqual(neutral.filmNormalWorld);
    expect(shifted.filmPlane).toEqual(neutral.filmPlane);
    expect(shifted.filmPlaneCornersWorld).toEqual(neutral.filmPlaneCornersWorld);
    expect(shifted.rearStandardFrame).toEqual(neutral.rearStandardFrame);
  });

  it("keeps whole-rig translation and front shift independent", () => {
    const camera = {
      ...DEFAULT_CAMERA_STATE,
      ...mirrorShiftScene.cameraPreset,
      activeSceneId: mirrorShiftScene.id,
      activeTaskId: null,
      mode: "free" as const,
      mirrorShiftLessonState: { rigLateralMm: 1800 },
      frontShiftMm: -50,
    };
    const optics = deriveOpticsState(camera, mirrorShiftScene);

    expect(optics.cameraRigTransform.rigOriginWorld).toEqual({
      x: 1800,
      y: 0,
      z: 0,
    });
    expect(optics.cameraBodyLocalGeometry.lensCenterLocal.x).toBeCloseTo(-50, 10);
    expect(optics.lensCenterWorld.x).toBeCloseTo(1750, 10);
    expect(optics.filmCenterWorld.x).toBeCloseTo(1800, 10);
    expect(optics.rearStandardFrame.centerWorld.x).toBeCloseTo(1800, 10);
  });

  it("moves the moved-rig mirror projection toward centre with opposite front shift", () => {
    const baseCamera = {
      ...DEFAULT_CAMERA_STATE,
      ...mirrorShiftScene.cameraPreset,
      activeSceneId: mirrorShiftScene.id,
      activeTaskId: null,
      mode: "free" as const,
      mirrorShiftLessonState: { rigLateralMm: 1800 },
    };
    const moved = deriveOpticsState(
      { ...baseCamera, frontShiftMm: 0 },
      mirrorShiftScene,
    );
    const compensated = deriveOpticsState(
      { ...baseCamera, frontShiftMm: -50 },
      mirrorShiftScene,
    );
    const projectMirrorCentre = (optics: ReturnType<typeof deriveOpticsState>) =>
      projectWorldPointToFilmPlaneGroundGlass({
        worldPoint: mirrorShiftGeometry.mirror.center,
        lensCenterWorld: optics.lensCenterWorld,
        filmPlaneCornersWorld: optics.filmPlaneCornersWorld,
      });

    const movedProjection = projectMirrorCentre(moved);
    const compensatedProjection = projectMirrorCentre(compensated);
    expect(movedProjection.visible).toBe(true);
    expect(compensatedProjection.visible).toBe(true);
    expect(Math.abs(compensatedProjection.uRaw - 0.5)).toBeLessThan(
      Math.abs(movedProjection.uRaw - 0.5),
    );
  });

  it("builds the physical room and exposes the mirror aperture as an opaque neutral receiver", () => {
    const group = createMirrorShiftGroup();
    try {
      group.updateMatrixWorld(true);
      expect(group.name).toBe("mirror-shift-subject");
      const aperture = getMirrorShiftAperture(group);
      expect(aperture).toBeInstanceOf(THREE.Mesh);
      expect(aperture?.name).toBe("mirror-shift-mirror-surface");
      expect(aperture?.material).toBeInstanceOf(THREE.MeshBasicMaterial);
      if (!(aperture?.material instanceof THREE.MeshBasicMaterial)) {
        throw new Error("The Mirror Shift fallback receiver must stay renderer-neutral");
      }
      expect(aperture.material.side).toBe(THREE.DoubleSide);
      expect(aperture.material.transparent).toBe(false);
      expect(aperture.material.opacity).toBe(1);
      expect(aperture.castShadow).toBe(false);
      expect(aperture.receiveShadow).toBe(false);
      expect(group.getObjectByName("mirror-shift-floor")).toBeInstanceOf(THREE.Mesh);
      expect(group.getObjectByName("mirror-shift-real-props")).toBeInstanceOf(THREE.Group);
      expect(group.getObjectByName("mirror-shift-reflected-props")).toBeUndefined();
      expect(group.getObjectByName("mirror-shift-reflected-floor")).toBeUndefined();
      expect(group.getObjectByName("mirror-shift-reflected-tall-marker")).toBeUndefined();
      expect(group.getObjectByName("mirror-shift-camera-reflection")).toBeUndefined();

      mirrorShiftGeometry.props.forEach((prop) => {
        const real = group.getObjectByName(`mirror-shift-real-${prop.id}`);
        expect(real).toBeInstanceOf(THREE.Mesh);

        const realWorld = new THREE.Vector3();
        real!.getWorldPosition(realWorld);
        expect(realWorld.x).toBeCloseTo(toWorldMm(prop.position.x), 10);
        expect(realWorld.y).toBeCloseTo(toWorldMm(prop.position.y), 10);
        expect(realWorld.z).toBeCloseTo(toWorldMm(prop.position.z), 10);
      });

    } finally {
      disposeMirrorShiftGroup(group);
    }
  });

  it("keeps shadow participation on physical lit surfaces and outside the receiver", () => {
    const group = createMirrorShiftGroup();
    try {
      const summary = configureTeachingShadowParticipation(group);
      const marker = group.getObjectByName("mirror-shift-real-tall-marker") as THREE.Mesh;
      const realReceiver = group.getObjectByName(
        "mirror-shift-real-context-plinth-top",
      ) as THREE.Mesh;
      const physicalFloor = group.getObjectByName("mirror-shift-floor") as THREE.Mesh;
      const aperture = getMirrorShiftAperture(group)!;

      expect(summary.casterCount).toBeGreaterThan(0);
      expect(summary.receiverCount).toBeGreaterThan(0);
      expect(marker.castShadow).toBe(true);
      expect(realReceiver.receiveShadow).toBe(true);
      expect(physicalFloor.receiveShadow).toBe(true);
      expect(aperture.castShadow).toBe(false);
      expect(aperture.receiveShadow).toBe(false);
    } finally {
      disposeMirrorShiftGroup(group);
    }
  });

  it("produces different reflected-prop image displacement for different depths", () => {
    const baseCamera = {
      ...DEFAULT_CAMERA_STATE,
      ...mirrorShiftScene.cameraPreset,
      activeSceneId: mirrorShiftScene.id,
      activeTaskId: null,
      mode: "free" as const,
    };
    const neutral = deriveOpticsState(
      { ...baseCamera, mirrorShiftLessonState: { rigLateralMm: 0 } },
      mirrorShiftScene,
    );
    const moved = deriveOpticsState(
      { ...baseCamera, mirrorShiftLessonState: { rigLateralMm: 1800 } },
      mirrorShiftScene,
    );
    const project = (optics: ReturnType<typeof deriveOpticsState>, propIndex: number) =>
      projectWorldPointToFilmPlaneGroundGlass({
        worldPoint: mirrorShiftGeometry.reflectedProps[propIndex].position,
        lensCenterWorld: optics.lensCenterWorld,
        filmPlaneCornersWorld: optics.filmPlaneCornersWorld,
      });

    const neutralTall = project(neutral, 0);
    const neutralStool = project(neutral, 1);
    const movedTall = project(moved, 0);
    const movedStool = project(moved, 1);
    const neutralSeparation = neutralTall.uRaw - neutralStool.uRaw;
    const movedSeparation = movedTall.uRaw - movedStool.uRaw;

    expect(Math.abs(movedSeparation - neutralSeparation)).toBeGreaterThan(1e-5);
  });

  it("creates the same physical subject through the direct and registered factories", () => {
    const directGroup = createMirrorShiftGroup();
    const registeredGroup = createMirrorShiftAssetGroup({
      presentation: MIRROR_SHIFT_PRESENTATION,
    });
    try {
      const meshNames = (root: THREE.Object3D): string[] => {
        const names: string[] = [];
        root.traverse((object) => {
          if (object instanceof THREE.Mesh) names.push(object.name);
        });
        return names.sort();
      };

      expect(directGroup).not.toBe(registeredGroup);
      expect(directGroup.name).toBe("mirror-shift-subject");
      expect(registeredGroup.name).toBe("mirror-shift-subject");
      expect(meshNames(directGroup)).toEqual(meshNames(registeredGroup));
      expect(directGroup.getObjectByName("mirror-shift-real-tall-marker")).toBeInstanceOf(THREE.Mesh);
      expect(registeredGroup.getObjectByName("mirror-shift-real-tall-marker")).toBeInstanceOf(THREE.Mesh);
      expect(directGroup.getObjectByName("mirror-shift-reflected-props")).toBeUndefined();
      expect(directGroup.getObjectByName("mirror-shift-reflected-tall-marker")).toBeUndefined();
      expect(registeredGroup.getObjectByName("mirror-shift-camera-reflection")).toBeUndefined();
      expect(registeredGroup.getObjectByName("mirror-shift-reflected-tall-marker")).toBeUndefined();
    } finally {
      disposeMirrorShiftGroup(directGroup);
      disposeMirrorShiftGroup(registeredGroup);
    }
  });

  it("derives combined rig and front-shift camera reflections from real anchors", () => {
    const anchors = resolveMirrorShiftCameraAnchors(
      { x: 1800, y: 0, z: 0 },
      -50,
    );

    for (const key of [
      "frontStandardCenter",
      "rearStandardCenter",
      "tripodHead",
      "leftTripodFoot",
      "rightTripodFoot",
    ] as const) {
      expect(anchors.reflected[key]).toEqual(
        reflectPointAcrossMirrorPlane(anchors.real[key]),
      );
    }
    expect(anchors.real.frontStandardCenter.x).toBe(1750);
    expect(anchors.real.rearStandardCenter.x).toBe(1800);
    expect(anchors.real.tripodHead.x).toBe(1800);
  });

  it("disposes each owned geometry and material once", () => {
    const group = createMirrorShiftGroup();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
      meshMaterials.forEach((meshMaterial) => materials.add(meshMaterial));
    });
    const geometrySpies = [...geometries].map((geometry) => vi.spyOn(geometry, "dispose"));
    const materialSpies = [...materials].map((meshMaterial) => vi.spyOn(meshMaterial, "dispose"));

    disposeMirrorShiftGroup(group);

    geometrySpies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
    materialSpies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
  });
});
