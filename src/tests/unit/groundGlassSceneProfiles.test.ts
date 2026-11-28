import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import {
  CAMERA_MOVEMENT_BASELINE_PRESENTATION,
  type CameraMovementLatticePresentation,
} from "../../scenes/presentation/understandingCameraMovements";
import {
  getGroundGlassSceneProfile,
  resolveCourtyardRenderExtent,
  type GroundGlassSceneProfileContext,
} from "../../render/groundGlassSceneProfiles";
import { architectureRiseScene } from "../../scenes/definitions/architecture-rise";
import { architectureForegroundScene } from "../../scenes/definitions/architecture-foreground";
import { mirrorShiftScene } from "../../scenes/definitions/mirror-shift";
import { understandingCameraMovementsScene } from "../../scenes/definitions/understanding-camera-movements";
import { viewCameraAnatomyScene } from "../../scenes/definitions/view-camera-anatomy";
import { lessonZeroGroundGlassSubjectBoundsMm } from "../../scenes/lessonZeroGroundGlassSubject";
import { resolveMirrorShiftTeachingState } from "../../scenes/mirrorShiftCalibration";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";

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

const opticsForMirrorShift = (rigLateralMm: number, frontShiftMm: number) =>
  deriveOpticsState(
    {
      ...DEFAULT_CAMERA_STATE,
      ...mirrorShiftScene.cameraPreset,
      activeSceneId: mirrorShiftScene.id,
      activeTaskId: null,
      mode: "free",
      mirrorShiftLessonState: { rigLateralMm },
      frontShiftMm,
    },
    mirrorShiftScene,
  );

describe("Ground Glass scene profiles", () => {
  it("keeps the courtyard declaration dormant even when opt-in is requested", () => {
    const context = contextFor(architectureForegroundScene);
    const profile = getGroundGlassSceneProfile(architectureForegroundScene);
    expect(profile.resolveRenderBounds(context)).toBe(architectureForegroundScene.bounds);
    const requested = { ...context, courtyardExtent: { enabled: true, version: 1 } };
    expect(resolveCourtyardRenderExtent(requested)).toEqual({ bounds: architectureForegroundScene.bounds, reason: "mounted-identity-unqualified" });
    expect(profile.resolveRenderBounds(requested)).toBe(architectureForegroundScene.bounds);
    expect(resolveCourtyardRenderExtent({ ...requested, courtyardExtent: { enabled: false, version: 1 } }).reason).toBe("disabled");
    expect(resolveCourtyardRenderExtent({ ...requested, courtyardExtent: { enabled: true, version: 2 } }).reason).toBe("unsupported-version");
    expect(resolveCourtyardRenderExtent({ ...requested, scene: architectureRiseScene }).reason).toBe("ineligible-scene");
  });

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

  it("selects the Mirror Shift lifecycle and mutates its proxy in place", () => {
    const scene = mirrorShiftScene;
    const profile = getGroundGlassSceneProfile(scene);
    const context = contextFor(scene);
    const rttScene = new THREE.Scene();
    const mounted = profile.mountSubject(rttScene, context);
    expect(mounted?.update).toBeTypeOf("function");

    const group = mounted!.group;
    profile.configureRttShadowParticipation(group);
    expect(
      (group.getObjectByName("mirror-shift-real-tall-marker") as THREE.Mesh).castShadow,
    ).toBe(false);
    expect(
      (group.getObjectByName("mirror-shift-reflected-floor") as THREE.Mesh).receiveShadow,
    ).toBe(true);
    const cameraReflection = group.getObjectByName(
      "mirror-shift-camera-reflection",
    )!;
    const staticProp = group.getObjectByName(
      "mirror-shift-reflected-tall-marker",
    ) as THREE.Mesh;
    const staticGeometry = staticProp.geometry;
    const staticMaterial = staticProp.material;

    const neutralOptics = opticsForMirrorShift(0, 0);
    mounted!.update?.({
      ...context,
      opticsState: neutralOptics,
    });
    const movedOptics = opticsForMirrorShift(
      resolveMirrorShiftTeachingState("camera-moved").rigLateralMm,
      resolveMirrorShiftTeachingState("framing-restored").frontShiftMm,
    );
    mounted!.update?.({
      ...context,
      opticsState: movedOptics,
    });
    group.updateMatrixWorld(true);

    expect(mounted!.group).toBe(group);
    expect(cameraReflection).toBe(
      group.getObjectByName("mirror-shift-camera-reflection"),
    );
    expect(cameraReflection.userData.reflectedRigOriginWorld).toEqual(
      movedOptics.cameraRigTransform.rigOriginWorld,
    );
    expect(cameraReflection.userData.reflectedFrontShiftMm).toBe(
      movedOptics.cameraBodyLocalGeometry.lensCenterLocal.x,
    );
    expect(staticProp.geometry).toBe(staticGeometry);
    expect(staticProp.material).toBe(staticMaterial);

    mounted!.dispose();
    expect(group.parent).toBeNull();
  });
});
