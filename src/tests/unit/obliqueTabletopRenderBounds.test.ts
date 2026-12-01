import * as THREE from "three";
import { expect, it } from "vitest";
import { obliqueTabletopScene } from "../../scenes/definitions/oblique-tabletop";
import { obliqueTabletopRenderBounds } from "../../scenes/presentation/obliqueTabletopStudioExtent";
import { OBLIQUE_TABLETOP_PRESENTATION } from "../../scenes/presentation/obliqueTabletop";
import { createObliqueTabletopGroup, disposeObliqueTabletopGroup } from "../../render/ObliqueTabletopSubjectFactory";
import { getSceneSubjectRegistration } from "../../render/sceneSubjectRegistry";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";
import { configureGroundGlassCamera } from "../../render/configureGroundGlassCamera";
import { getGroundGlassClipRangeWorld } from "../../render/groundGlassRttScenes";

it("covers the mounted room without changing teaching bounds and restores its rear wall", () => {
  const subject = createObliqueTabletopGroup({ presentation: OBLIQUE_TABLETOP_PRESENTATION });
  try {
    subject.updateMatrixWorld(true);
    const measured = new THREE.Box3().setFromObject(subject);
    const declared = new THREE.Box3(
      new THREE.Vector3(obliqueTabletopRenderBounds.min.x, obliqueTabletopRenderBounds.min.y, obliqueTabletopRenderBounds.min.z).multiplyScalar(0.001),
      new THREE.Vector3(obliqueTabletopRenderBounds.max.x, obliqueTabletopRenderBounds.max.y, obliqueTabletopRenderBounds.max.z).multiplyScalar(0.001),
    );
    expect(declared.containsBox(measured)).toBe(true);
    expect(getSceneSubjectRegistration("oblique-tabletop")?.rttBounds).toEqual(obliqueTabletopRenderBounds);
    expect(obliqueTabletopScene.bounds).not.toEqual(obliqueTabletopRenderBounds);
    const optics = deriveOpticsState({
      ...DEFAULT_CAMERA_STATE, ...obliqueTabletopScene.cameraPreset,
      activeSceneId: obliqueTabletopScene.id,
    }, obliqueTabletopScene);
    const camera = new THREE.PerspectiveCamera();
    const configured = configureGroundGlassCamera(camera, optics, 0.01, 20);
    if (!configured.ok) throw new Error(configured.reason);
    const [x, y, z] = configured.pose.forwardWorld;
    const lens = optics.lensCenterWorld;
    const forward = { x, y, z };
    const oldClip = getGroundGlassClipRangeWorld(obliqueTabletopScene, lens, forward);
    const newClip = getGroundGlassClipRangeWorld({ ...obliqueTabletopScene, bounds: obliqueTabletopRenderBounds }, lens, forward);
    const ray = new THREE.Raycaster(
      new THREE.Vector3(lens.x, lens.y, lens.z).multiplyScalar(0.001),
      new THREE.Vector3(x, y, z),
    );
    const hits = ray.intersectObject(subject, true);
    const rearWall = hits.find((hit) => hit.object.name === "oblique-tabletop-drawing-display-wall");
    expect(rearWall).toBeDefined();
    const forwardDepth = rearWall!.point.clone().sub(ray.ray.origin).dot(ray.ray.direction);
    expect(forwardDepth).toBeGreaterThan(oldClip.far);
    expect(forwardDepth).toBeLessThan(newClip.far);
  } finally {
    disposeObliqueTabletopGroup(subject);
  }
});

it("preserves the photographed target mapping for public movement states", () => {
  for (const state of [
    {},
    { frontTiltDeg: 3.6, focusDistanceMm: 3530 },
    { frontTiltDeg: 7.1, frontSwingDeg: 2.1, focusDistanceMm: 2500 },
  ]) {
    const optics = deriveOpticsState({
      ...DEFAULT_CAMERA_STATE, ...obliqueTabletopScene.cameraPreset,
      ...state, activeSceneId: obliqueTabletopScene.id,
    }, obliqueTabletopScene);
    const oldCamera = new THREE.PerspectiveCamera();
    const newCamera = new THREE.PerspectiveCamera();
    const preliminary = configureGroundGlassCamera(oldCamera, optics, 0.01, 20);
    expect(preliminary.ok).toBe(true);
    if (!preliminary.ok) throw new Error(preliminary.reason);
    const [x, y, z] = preliminary.pose.forwardWorld;
    const forward = { x, y, z };
    const oldClip = getGroundGlassClipRangeWorld(obliqueTabletopScene, optics.lensCenterWorld, forward);
    const newClip = getGroundGlassClipRangeWorld({ ...obliqueTabletopScene, bounds: obliqueTabletopRenderBounds }, optics.lensCenterWorld, forward);
    expect(configureGroundGlassCamera(oldCamera, optics, oldClip.near, oldClip.far).ok).toBe(true);
    expect(configureGroundGlassCamera(newCamera, optics, newClip.near, newClip.far).ok).toBe(true);
    for (const target of obliqueTabletopScene.focusTargets) {
      const world = new THREE.Vector3(target.worldPosition.x, target.worldPosition.y, target.worldPosition.z).multiplyScalar(0.001);
      const oldPoint = world.clone().project(oldCamera);
      const newPoint = world.clone().project(newCamera);
      expect(newPoint.x).toBeCloseTo(oldPoint.x, 10);
      expect(newPoint.y).toBeCloseTo(oldPoint.y, 10);
    }
  }
});
