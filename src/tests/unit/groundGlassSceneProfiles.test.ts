import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import {
  CAMERA_MOVEMENT_BASELINE_PRESENTATION,
  type CameraMovementLatticePresentation,
} from "../../scenes/presentation/understandingCameraMovements";
import { COURTYARD_RENDER_EXTENT_V1 } from "../../scenes/presentation/architectureForeground";
import { createGroundGlassRenderExtentSnapshotFromWitness } from "../../render/groundGlassFrameRequest";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";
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
  it("requires a live registered courtyard witness and accepted snapshot before extending bounds", () => {
    const context = contextFor(architectureForegroundScene);
    const profile = getGroundGlassSceneProfile(architectureForegroundScene);
    expect(profile.resolveRenderBounds(context)).toBe(architectureForegroundScene.bounds);
    const variationDescriptor = resolveSceneVariationDescriptor(
      architectureForegroundScene,
      createSceneVariantIdentity("architecture-foreground", 284719, 1),
    )!;
    const requested = {
      ...context,
      variationDescriptor,
      courtyardExtent: { enabled: true, version: 1 },
    };
    const rttScene = new THREE.Scene();
    const mounted = profile.mountSubject(rttScene, requested);
    expect(mounted?.renderExtentWitness).toMatchObject({
      sceneId: "architecture-foreground",
      assetId: "architecture-foreground-subject",
      declarationVersion: 1,
      variationIdentity: JSON.stringify(variationDescriptor.identity),
      photographicMeshCount: expect.any(Number),
    });
    const witness = mounted!.renderExtentWitness!;
    expect(witness.photographicMeshCount).toBeGreaterThan(0);
    expect(resolveCourtyardRenderExtent(requested, witness)).toMatchObject({
      bounds: architectureForegroundScene.bounds,
      policy: "legacy",
      reason: "awaiting-owner-accepted-request",
    });

    const snapshot = createGroundGlassRenderExtentSnapshotFromWitness(witness);
    const accepted = { ...requested, renderExtent: snapshot };
    expect(resolveCourtyardRenderExtent(accepted, witness)).toMatchObject({
      bounds: COURTYARD_RENDER_EXTENT_V1.bounds,
      policy: "extended",
      reason: "mounted-ownership-qualified",
    });
    expect(profile.resolveRenderBounds(accepted, witness)).toBe(COURTYARD_RENDER_EXTENT_V1.bounds);

    const contradictorySnapshot = { ...snapshot, variationIdentity: "architecture-foreground:wrong-seed" };
    expect(resolveCourtyardRenderExtent({ ...accepted, renderExtent: contradictorySnapshot }, witness).policy).toBe("legacy");
    expect(resolveCourtyardRenderExtent({ ...requested, scene: architectureRiseScene }, witness).reason).toBe("ineligible-scene");
    expect(resolveCourtyardRenderExtent({ ...requested, courtyardExtent: { enabled: true, version: 2 } }, witness).reason).toBe("unsupported-version");

    mounted?.dispose();
    expect(resolveCourtyardRenderExtent(accepted, witness)).toMatchObject({
      bounds: architectureForegroundScene.bounds,
      policy: "legacy",
      reason: "mounted-subject-unqualified",
    });
  });

  it("revokes an older courtyard witness when its registered subject is replaced", () => {
    const variationDescriptor = resolveSceneVariationDescriptor(
      architectureForegroundScene,
      createSceneVariantIdentity("architecture-foreground", 284719, 1),
    )!;
    const requested = {
      ...contextFor(architectureForegroundScene),
      variationDescriptor,
      courtyardExtent: { enabled: true, version: 1 },
    };
    const rttScene = new THREE.Scene();
    const profile = getGroundGlassSceneProfile(architectureForegroundScene);
    const first = profile.mountSubject(rttScene, requested)!;
    const firstWitness = first.renderExtentWitness!;
    const second = profile.mountSubject(rttScene, requested)!;

    expect(firstWitness.subjectGeneration).not.toBe(second.renderExtentWitness?.subjectGeneration);
    expect(resolveCourtyardRenderExtent({ ...requested, renderExtent: createGroundGlassRenderExtentSnapshotFromWitness(firstWitness) }, firstWitness).policy).toBe("legacy");
    expect(resolveCourtyardRenderExtent({ ...requested, renderExtent: createGroundGlassRenderExtentSnapshotFromWitness(second.renderExtentWitness!) }, second.renderExtentWitness).policy).toBe("extended");
    first.dispose();
    expect(resolveCourtyardRenderExtent({ ...requested, renderExtent: createGroundGlassRenderExtentSnapshotFromWitness(second.renderExtentWitness!) }, second.renderExtentWitness).policy).toBe("extended");
    second.dispose();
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
