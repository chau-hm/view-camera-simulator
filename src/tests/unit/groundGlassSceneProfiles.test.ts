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
    const ownerSlot = {};
    const first = profile.mountSubject(rttScene, requested, ownerSlot)!;
    const firstWitness = first.renderExtentWitness!;
    const second = profile.mountSubject(rttScene, requested, ownerSlot)!;

    expect(firstWitness.subjectGeneration).not.toBe(second.renderExtentWitness?.subjectGeneration);
    expect(resolveCourtyardRenderExtent({ ...requested, renderExtent: createGroundGlassRenderExtentSnapshotFromWitness(firstWitness) }, firstWitness, ownerSlot).policy).toBe("legacy");
    expect(resolveCourtyardRenderExtent({ ...requested, renderExtent: createGroundGlassRenderExtentSnapshotFromWitness(second.renderExtentWitness!) }, second.renderExtentWitness, ownerSlot).policy).toBe("extended");
    first.dispose();
    expect(resolveCourtyardRenderExtent({ ...requested, renderExtent: createGroundGlassRenderExtentSnapshotFromWitness(second.renderExtentWitness!) }, second.renderExtentWitness, ownerSlot).policy).toBe("extended");
    second.dispose();
  });

  it("isolates independent same-scene owner slots and rejects copied or foreign witnesses", () => {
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
    const ownerA = {};
    const ownerB = {};
    const mountedA = profile.mountSubject(rttScene, requested, ownerA)!;
    const mountedB = profile.mountSubject(rttScene, requested, ownerB)!;
    const witnessA = mountedA.renderExtentWitness!;
    const witnessB = mountedB.renderExtentWitness!;
    const snapshotA = createGroundGlassRenderExtentSnapshotFromWitness(witnessA);
    const snapshotB = createGroundGlassRenderExtentSnapshotFromWitness(witnessB);

    expect(resolveCourtyardRenderExtent({ ...requested, renderExtent: snapshotA }, witnessA, ownerA).policy).toBe("extended");
    expect(resolveCourtyardRenderExtent({ ...requested, renderExtent: snapshotB }, witnessB, ownerB).policy).toBe("extended");
    expect(resolveCourtyardRenderExtent({ ...requested, renderExtent: snapshotA }, witnessB, ownerB).policy).toBe("legacy");
    expect(resolveCourtyardRenderExtent({ ...requested, renderExtent: snapshotB }, witnessB, ownerA).policy).toBe("legacy");
    expect(resolveCourtyardRenderExtent({ ...requested, renderExtent: snapshotA }, { ...witnessA }, ownerA).reason)
      .toBe("mounted-subject-unqualified");
    expect(resolveCourtyardRenderExtent({
      ...requested,
      variationDescriptor: resolveSceneVariationDescriptor(
        architectureForegroundScene,
        createSceneVariantIdentity("architecture-foreground", 284720, 1),
      )!,
      renderExtent: snapshotA,
    }, witnessA, ownerA).reason).toBe("mounted-subject-unqualified");

    mountedA.dispose();
    expect(resolveCourtyardRenderExtent({ ...requested, renderExtent: snapshotB }, witnessB, ownerB).policy).toBe("extended");
    mountedB.dispose();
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
