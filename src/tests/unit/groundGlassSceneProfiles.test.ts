import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import {
  CAMERA_MOVEMENT_BASELINE_PRESENTATION,
  type CameraMovementLatticePresentation,
} from "../../scenes/presentation/understandingCameraMovements";
import {
  getGroundGlassSceneProfile,
  type GroundGlassSceneProfileContext,
} from "../../render/groundGlassSceneProfiles";
import { architectureRiseScene } from "../../scenes/definitions/architecture-rise";
import { mirrorShiftScene } from "../../scenes/definitions/mirror-shift";
import { understandingCameraMovementsScene } from "../../scenes/definitions/understanding-camera-movements";
import { viewCameraAnatomyScene } from "../../scenes/definitions/view-camera-anatomy";
import { lessonZeroGroundGlassSubjectBoundsMm } from "../../scenes/lessonZeroGroundGlassSubject";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";
import { getMirrorShiftAperture } from "../../render/MirrorShiftSubjectFactory";

const contextFor = (
  scene: GroundGlassSceneProfileContext["scene"],
  cameraMovementPresentation: CameraMovementLatticePresentation =
    CAMERA_MOVEMENT_BASELINE_PRESENTATION,
  presentationRegion: GroundGlassSceneProfileContext["presentationRegion"] =
    "middle",
): GroundGlassSceneProfileContext => ({
  scene,
  cameraMovementPresentation,
  presentationRegion,
});

describe("Ground Glass scene profiles", () => {
  it("uses the Lesson 0 subject bounds for RTT clipping without changing inspection bounds", () => {
    const scene = viewCameraAnatomyScene;
    const profile = getGroundGlassSceneProfile(scene);
    const context = contextFor(scene);

    expect(scene.bounds).not.toBe(lessonZeroGroundGlassSubjectBoundsMm);
    expect(profile.resolveRenderBounds(context)).toBe(lessonZeroGroundGlassSubjectBoundsMm);
  });

  it("uses the ordinary registered lifecycle and SceneDefinition bounds", () => {
    const scene = architectureRiseScene;
    const profile = getGroundGlassSceneProfile(scene);
    const context = contextFor(scene);
    const rttScene = new THREE.Scene();
    const mounted = profile.mountSubject(rttScene, context);

    expect(profile.resolveRenderBounds(context)).toBe(scene.bounds);
    expect(mounted).not.toBeNull();
    expect(mounted?.runtimeInfo).toBeUndefined();
    expect(mounted?.update).toBeUndefined();
    expect(mounted?.group.parent).toBe(rttScene);

    mounted?.dispose();
    expect(mounted?.group.parent).toBeNull();
  });

  it("selects the Camera Movement lifecycle and its dynamic bounds", () => {
    const scene = understandingCameraMovementsScene;
    const profile = getGroundGlassSceneProfile(scene);
    const context = contextFor(scene);
    const rttScene = new THREE.Scene();
    const mounted = profile.mountSubject(rttScene, context);

    expect(profile.resolveRenderBounds(context)).toBe(
      CAMERA_MOVEMENT_BASELINE_PRESENTATION.subjectBoundsWorldMm,
    );
    expect(profile.resolveRenderBounds(context)).not.toBe(scene.bounds);
    expect(mounted?.runtimeInfo?.mounted).toBe(true);
    expect(mounted?.update).toBeTypeOf("function");

    const group = mounted!.group;
    const generation = mounted!.runtimeInfo!.generation;
    mounted!.update?.({
      ...context,
      presentationRegion: "upper",
      opticsState: deriveOpticsState(
        {
          ...DEFAULT_CAMERA_STATE,
          ...scene.cameraPreset,
          activeSceneId: scene.id,
        },
        scene,
      ),
    });

    expect(mounted!.group).toBe(group);
    expect(group.userData.presentationRegion).toBe("upper");
    expect(mounted!.runtimeInfo!.generation).toBe(generation);

    mounted!.dispose();
    expect(group.parent).toBeNull();
  });

  it("mounts Mirror Shift through the ordinary physical-subject lifecycle", () => {
    const scene = mirrorShiftScene;
    const profile = getGroundGlassSceneProfile(scene);
    const context = contextFor(scene);
    const rttScene = new THREE.Scene();
    const mounted = profile.mountSubject(rttScene, context);
    expect(mounted).not.toBeNull();
    expect(mounted?.update).toBeUndefined();
    expect(profile.resolveRenderBounds(context)).toBe(scene.bounds);

    const group = mounted!.group;
    profile.configureRttShadowParticipation(group);
    expect(
      (group.getObjectByName("mirror-shift-real-tall-marker") as THREE.Mesh).castShadow,
    ).toBe(true);
    expect(
      (group.getObjectByName("mirror-shift-floor") as THREE.Mesh).receiveShadow,
    ).toBe(true);
    expect(getMirrorShiftAperture(group)).toBeInstanceOf(THREE.Mesh);
    expect(group.getObjectByName("mirror-shift-reflected-props")).toBeUndefined();
    expect(group.getObjectByName("mirror-shift-reflected-floor")).toBeUndefined();
    expect(group.getObjectByName("mirror-shift-camera-reflection")).toBeUndefined();

    mounted!.dispose();
    expect(group.parent).toBeNull();
  });
});
