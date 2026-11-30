import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import { ACCEPTABLE_COC_DIAMETER_MM } from "../../core/optics/physicalSharpness";
import {
  CAMERA_CONSTANTS,
  CAMERA_CONTROL_STEPS,
  DEFAULT_CAMERA_STATE,
} from "../../utils/constants";
import {
  CAMERA_MOVEMENT_BASELINE_PRESENTATION,
} from "../../scenes/presentation/understandingCameraMovements";
import { COURTYARD_RENDER_EXTENT_V1 } from "../../scenes/presentation/architectureForeground";
import { architectureForegroundScene } from "../../scenes/definitions/architecture-foreground";
import { architectureRiseScene } from "../../scenes/definitions/architecture-rise";
import { interiorCornerScene } from "../../scenes/definitions/interior-corner";
import { macroDepthOfFieldScene } from "../../scenes/definitions/macro-depth-of-field";
import { mirrorShiftScene } from "../../scenes/definitions/mirror-shift";
import { understandingCameraMovementsScene } from "../../scenes/definitions/understanding-camera-movements";
import { viewCameraAnatomyScene } from "../../scenes/definitions/view-camera-anatomy";
import { lessonZeroGroundGlassSubjectBoundsMm } from "../../scenes/lessonZeroGroundGlassSubject";
import { configureGroundGlassCamera } from "../../render/configureGroundGlassCamera";
import { createGroundGlassDofRenderState } from "../../render/groundGlassDofRenderState";
import { getGroundGlassDofVisualSettings } from "../../render/groundGlassVisualSettings";
import { resolveGroundGlassPassOrder } from "../../render/groundGlassPassGraph";
import {
  applyGroundGlassRttDisplayTransform,
  resolveGroundGlassRttDisplayTransform,
} from "../../render/groundGlassRttOrientation";
import { selectGroundGlassBackend } from "../../render/backend/groundGlassBackendPolicy";
import { createWebGpuPolicyInput } from "./groundGlassBackendTestFixtures";
import {
  createGroundGlassRenderExtentSnapshotFromWitness,
} from "../../render/groundGlassFrameRequest";
import {
  getGroundGlassSceneProfile,
  resolveCourtyardRenderExtent,
  type GroundGlassSceneProfileContext,
} from "../../render/groundGlassSceneProfiles";
import { getGroundGlassClipRangeWorld } from "../../render/groundGlassRttScenes";
import { getSceneSubjectRegistration } from "../../render/sceneSubjectRegistry";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";

const contextFor = (
  scene: GroundGlassSceneProfileContext["scene"],
): GroundGlassSceneProfileContext => ({
  scene,
  cameraMovementPresentation: CAMERA_MOVEMENT_BASELINE_PRESENTATION,
  presentationRegion: "middle",
});

const assertProjectionInversePair = (camera: THREE.Camera) => {
  const product = new THREE.Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.projectionMatrixInverse,
  );
  product.elements.forEach((value, index) => {
    const row = index % 4;
    const column = Math.floor(index / 4);
    expect(value).toBeCloseTo(row === column ? 1 : 0, 9);
  });
};

const independentlyResolvedFar = (
  bounds: typeof architectureForegroundScene.bounds,
  lensCenterMm: { x: number; y: number; z: number },
  forwardWorld: readonly [number, number, number],
) => {
  const forward = new THREE.Vector3(...forwardWorld).normalize();
  const lensCenter = new THREE.Vector3(lensCenterMm.x, lensCenterMm.y, lensCenterMm.z);
  let maximumForwardDepthMm = Number.NEGATIVE_INFINITY;
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        const corner = new THREE.Vector3(x, y, z);
        maximumForwardDepthMm = Math.max(
          maximumForwardDepthMm,
          corner.sub(lensCenter).dot(forward),
        );
      }
    }
  }
  return Math.max(4, maximumForwardDepthMm * 0.001 + 1);
};

const numericLeaves = (value: unknown): number[] => {
  if (typeof value === "number") return [value];
  if (Array.isArray(value)) return value.flatMap(numericLeaves);
  if (value !== null && typeof value === "object") {
    return Object.values(value).flatMap(numericLeaves);
  }
  return [];
};

describe("A2 bounded clipping compatibility", () => {
  it("keeps the courtyard declaration exclusive to Architecture + Foreground", () => {
    const ownerSlot = {};
    const rttScene = new THREE.Scene();
    const variationDescriptor = resolveSceneVariationDescriptor(
      architectureForegroundScene,
      createSceneVariantIdentity("architecture-foreground", 284719, 1),
    );
    expect(variationDescriptor).toBeDefined();

    const activeContext = {
      ...contextFor(architectureForegroundScene),
      variationDescriptor: variationDescriptor!,
      courtyardExtent: { enabled: true, version: COURTYARD_RENDER_EXTENT_V1.version },
    };
    const afProfile = getGroundGlassSceneProfile(architectureForegroundScene);
    const mounted = afProfile.mountSubject(rttScene, activeContext, ownerSlot);
    expect(mounted?.renderExtentWitness).toBeDefined();
    const witness = mounted!.renderExtentWitness!;
    const acceptedContext = {
      ...activeContext,
      renderExtent: createGroundGlassRenderExtentSnapshotFromWitness(witness),
    };

    for (const axis of ["x", "y", "z"] as const) {
      expect(COURTYARD_RENDER_EXTENT_V1.bounds.min[axis]).toBeLessThanOrEqual(
        architectureForegroundScene.bounds.min[axis],
      );
      expect(COURTYARD_RENDER_EXTENT_V1.bounds.max[axis]).toBeGreaterThanOrEqual(
        architectureForegroundScene.bounds.max[axis],
      );
    }

    expect(resolveCourtyardRenderExtent(acceptedContext, witness, ownerSlot)).toMatchObject({
      bounds: COURTYARD_RENDER_EXTENT_V1.bounds,
      policy: "extended",
    });

    const unsupportedVersion = resolveCourtyardRenderExtent({
      ...acceptedContext,
      courtyardExtent: { enabled: true, version: COURTYARD_RENDER_EXTENT_V1.version + 1 },
    }, witness, ownerSlot);
    expect(unsupportedVersion).toMatchObject({
      bounds: architectureForegroundScene.bounds,
      policy: "legacy",
      reason: "unsupported-version",
    });
    const inconsistentSnapshot = {
      ...acceptedContext,
      renderExtent: {
        ...acceptedContext.renderExtent,
        bounds: {
          ...acceptedContext.renderExtent.bounds,
          max: {
            ...acceptedContext.renderExtent.bounds.max,
            z: acceptedContext.renderExtent.bounds.max.z - 1,
          },
        },
      },
    };
    expect(resolveCourtyardRenderExtent(inconsistentSnapshot, witness, ownerSlot)).toMatchObject({
      bounds: architectureForegroundScene.bounds,
      policy: "legacy",
      reason: "awaiting-owner-accepted-request",
    });

    const disabledContext = {
      ...acceptedContext,
      courtyardExtent: { enabled: false, version: COURTYARD_RENDER_EXTENT_V1.version },
    };
    expect(resolveCourtyardRenderExtent(disabledContext, witness, ownerSlot)).toMatchObject({
      bounds: architectureForegroundScene.bounds,
      policy: "legacy",
      reason: "disabled",
    });

    const compatibilityCases = [
      {
        scene: architectureRiseScene,
        expectedBounds: architectureRiseScene.bounds,
      },
      {
        scene: interiorCornerScene,
        expectedBounds: interiorCornerScene.bounds,
      },
      {
        scene: macroDepthOfFieldScene,
        expectedBounds: getSceneSubjectRegistration(macroDepthOfFieldScene.id)!.rttBounds!,
      },
      {
        scene: mirrorShiftScene,
        expectedBounds: getSceneSubjectRegistration(mirrorShiftScene.id)!.rttBounds!,
      },
      {
        scene: viewCameraAnatomyScene,
        expectedBounds: lessonZeroGroundGlassSubjectBoundsMm,
      },
      {
        scene: understandingCameraMovementsScene,
        expectedBounds: CAMERA_MOVEMENT_BASELINE_PRESENTATION.subjectBoundsWorldMm,
      },
    ] as const;

    for (const { scene, expectedBounds } of compatibilityCases) {
      const context = {
        ...contextFor(scene),
        courtyardExtent: { enabled: true, version: COURTYARD_RENDER_EXTENT_V1.version },
        renderExtent: acceptedContext.renderExtent,
      };
      const profile = getGroundGlassSceneProfile(scene);

      expect(resolveCourtyardRenderExtent(context, witness, ownerSlot), scene.id).toMatchObject({
        bounds: scene.bounds,
        policy: "legacy",
        reason: "ineligible-scene",
      });
      expect(profile.resolveRenderBounds(context, witness, ownerSlot), scene.id).toBe(expectedBounds);
      expect(profile.resolveRenderBounds(context, witness, ownerSlot), scene.id)
        .not.toBe(COURTYARD_RENDER_EXTENT_V1.bounds);
    }

    mounted?.dispose();
  });

  it("keeps raw bypass and orientation contracts distinct without enabling AFG WebGPU", () => {
    expect(resolveGroundGlassPassOrder(false)).toEqual([
      "sceneRender",
      "cocFootprint",
      "farGather",
      "nearGather",
      "composite",
    ]);
    expect(resolveGroundGlassPassOrder(true)).toEqual(["sceneRender", "composite"]);

    const rawTransform = resolveGroundGlassRttDisplayTransform("raw");
    const uprightTransform = resolveGroundGlassRttDisplayTransform("upright");
    expect(rawTransform).toEqual({ flipDisplayX: true, flipDisplayY: true });
    expect(uprightTransform).toEqual({ flipDisplayX: false, flipDisplayY: false });
    const asymmetricSourceUv = { u: 0.23, v: 0.71 };
    const rawUv = applyGroundGlassRttDisplayTransform(asymmetricSourceUv, rawTransform);
    const uprightUv = applyGroundGlassRttDisplayTransform(asymmetricSourceUv, uprightTransform);
    expect(rawUv.u).toBeCloseTo(0.77, 12);
    expect(rawUv.v).toBeCloseTo(0.29, 12);
    expect(uprightUv).toEqual(asymmetricSourceUv);

    const webglDefault = selectGroundGlassBackend(createWebGpuPolicyInput({
      sceneId: architectureForegroundScene.id,
      requestedBackend: null,
      expectedCandidateRendererRevision: null,
    }));
    expect(webglDefault).toMatchObject({
      status: "selected",
      selectedBackend: "webgl",
      selectionReason: "webgl-default",
    });

    const unsupportedNativeRequest = selectGroundGlassBackend(createWebGpuPolicyInput({
      sceneId: architectureForegroundScene.id,
      requestedBackend: "webgpu",
      requestedFeatures: ["raw-rtt"],
      sceneCompatibility: null,
      expectedCandidateRendererRevision: "r187",
    }));
    expect(unsupportedNativeRequest).toMatchObject({
      status: "selected",
      selectedBackend: "webgl",
      selectionReason: "webgl-after-request-denial",
      policyDecision: {
        status: "denied",
        sceneEligibility: { status: "denied", reasons: ["unknown-scene"] },
      },
    });
  });

  it("keeps legal AFG movement-boundary clips bounded and projection-consistent", () => {
    const focusRange = architectureForegroundScene.focusDistanceRangeMm;
    expect(focusRange).toBeDefined();
    expect(architectureForegroundScene.movementCapabilities?.available)
      .toEqual(["frontRiseMm", "frontTiltDeg"]);
    expect(architectureForegroundScene.cameraBodyPitchCapability).toBeUndefined();
    expect(architectureForegroundScene.cameraFrontShiftCapability).toBeUndefined();
    expect(CAMERA_CONTROL_STEPS.riseMm).toBe(1);
    expect(CAMERA_CONTROL_STEPS.tiltDeg).toBe(0.1);
    expect(CAMERA_CONTROL_STEPS.focusDistanceMm).toBe(10);

    const movementCases = [
      { name: "minimum rise and focus", frontRiseMm: CAMERA_CONSTANTS.riseMinMm,
        frontTiltDeg: 0, focusDistanceMm: focusRange!.min },
      { name: "maximum rise and positive tilt", frontRiseMm: CAMERA_CONSTANTS.riseMaxMm,
        frontTiltDeg: CAMERA_CONSTANTS.tiltMaxDeg, focusDistanceMm: focusRange!.min },
      { name: "maximum rise and negative tilt", frontRiseMm: CAMERA_CONSTANTS.riseMaxMm,
        frontTiltDeg: CAMERA_CONSTANTS.tiltMinDeg, focusDistanceMm: focusRange!.max },
    ] as const;

    const ownerSlot = {};
    const rttScene = new THREE.Scene();
    const variationDescriptor = resolveSceneVariationDescriptor(
      architectureForegroundScene,
      createSceneVariantIdentity("architecture-foreground", 284719, 1),
    );
    expect(variationDescriptor).toBeDefined();
    const activeContext = {
      ...contextFor(architectureForegroundScene),
      variationDescriptor: variationDescriptor!,
      courtyardExtent: { enabled: true, version: COURTYARD_RENDER_EXTENT_V1.version },
    };
    const profile = getGroundGlassSceneProfile(architectureForegroundScene);
    const mounted = profile.mountSubject(rttScene, activeContext, ownerSlot);
    expect(mounted?.renderExtentWitness).toBeDefined();
    const witness = mounted!.renderExtentWitness!;
    const acceptedContext = {
      ...activeContext,
      renderExtent: createGroundGlassRenderExtentSnapshotFromWitness(witness),
    };

    for (const movement of movementCases) {
      expect(movement.frontRiseMm).toBeGreaterThanOrEqual(CAMERA_CONSTANTS.riseMinMm);
      expect(movement.frontRiseMm).toBeLessThanOrEqual(CAMERA_CONSTANTS.riseMaxMm);
      expect(movement.frontTiltDeg).toBeGreaterThanOrEqual(CAMERA_CONSTANTS.tiltMinDeg);
      expect(movement.frontTiltDeg).toBeLessThanOrEqual(CAMERA_CONSTANTS.tiltMaxDeg);
      expect(movement.focusDistanceMm).toBeGreaterThanOrEqual(focusRange!.min);
      expect(movement.focusDistanceMm).toBeLessThanOrEqual(focusRange!.max);

      const optics = deriveOpticsState({
        ...DEFAULT_CAMERA_STATE,
        ...architectureForegroundScene.cameraPreset,
        ...movement,
        activeSceneId: architectureForegroundScene.id,
        activeTaskId: null,
        mode: "free",
        focusMode: "finite",
      }, architectureForegroundScene);
      expect(optics.focusPlane).not.toBeNull();
      expect([
        optics.lensCenterWorld.x,
        optics.lensCenterWorld.y,
        optics.lensCenterWorld.z,
        optics.opticalAxis.direction.x,
        optics.opticalAxis.direction.y,
        optics.opticalAxis.direction.z,
      ].every(Number.isFinite), movement.name).toBe(true);

      const clipsByPolicy = new Map<string, number>();
      for (const policy of ["legacy", "extended"] as const) {
        const context = policy === "extended"
          ? acceptedContext
          : {
              ...acceptedContext,
              courtyardExtent: { enabled: false, version: COURTYARD_RENDER_EXTENT_V1.version },
            };
        const resolution = resolveCourtyardRenderExtent(context, witness, ownerSlot);
        expect(resolution.policy, `${movement.name}: ${policy} policy`).toBe(policy);

        const effectiveScene = { ...architectureForegroundScene, bounds: resolution.bounds };
        const preliminary = getGroundGlassClipRangeWorld(effectiveScene, optics.lensCenterWorld);
        expect(preliminary.near, `${movement.name}: ${policy} near`).toBe(0.01);
        expect(Number.isFinite(preliminary.far), `${movement.name}: ${policy} preliminary far`).toBe(true);

        const camera = new THREE.PerspectiveCamera(45, 1.25, preliminary.near, preliminary.far);
        const preliminaryConfig = configureGroundGlassCamera(
          camera,
          optics,
          preliminary.near,
          preliminary.far,
        );
        expect(preliminaryConfig.ok, `${movement.name}: ${policy} initial camera`).toBe(true);
        if (!preliminaryConfig.ok) continue;

        const [forwardX, forwardY, forwardZ] = preliminaryConfig.pose.forwardWorld;
        const finalClip = getGroundGlassClipRangeWorld(effectiveScene, optics.lensCenterWorld, {
          x: forwardX,
          y: forwardY,
          z: forwardZ,
        });
        expect(finalClip.near, `${movement.name}: ${policy} final near`).toBe(0.01);
        expect(Number.isFinite(finalClip.far), `${movement.name}: ${policy} final far`).toBe(true);
        expect(finalClip.far, `${movement.name}: ${policy} far floor`).toBeGreaterThanOrEqual(4);

        const finalConfig = configureGroundGlassCamera(
          camera,
          optics,
          finalClip.near,
          finalClip.far,
        );
        expect(finalConfig.ok, `${movement.name}: ${policy} final camera`).toBe(true);
        if (!finalConfig.ok) continue;
        expect(finalConfig.near).toBe(finalClip.near);
        expect(finalConfig.far).toBe(finalClip.far);
        expect(camera.near).toBe(finalClip.near);
        expect(camera.far).toBe(finalClip.far);
        assertProjectionInversePair(camera);
        expect([...camera.projectionMatrix.elements, ...camera.projectionMatrixInverse.elements]
          .every(Number.isFinite), `${movement.name}: ${policy} finite projection`).toBe(true);

        const dofPreparation = createGroundGlassDofRenderState(
          optics,
          camera,
          architectureForegroundScene.cameraPreset.focalLengthMm ?? CAMERA_CONSTANTS.focalLengthMm,
          CAMERA_CONSTANTS.filmWidthMm,
          CAMERA_CONSTANTS.filmHeightMm,
          ACCEPTABLE_COC_DIAMETER_MM,
          architectureForegroundScene.cameraPreset.aperture,
          500,
          400,
          getGroundGlassDofVisualSettings(architectureForegroundScene.id).maximumBlurRadiusPx,
        );
        expect(numericLeaves(dofPreparation).every(Number.isFinite),
          `${movement.name}: ${policy} finite DOF preparation`).toBe(true);

        expect(finalClip.far).toBeCloseTo(
          independentlyResolvedFar(resolution.bounds, optics.lensCenterWorld, finalConfig.pose.forwardWorld),
          10,
        );

        const forward = new THREE.Vector3(...finalConfig.pose.forwardWorld).normalize();
        for (const target of architectureForegroundScene.focusTargets) {
          const depthM = new THREE.Vector3(
            target.worldPosition.x - optics.lensCenterWorld.x,
            target.worldPosition.y - optics.lensCenterWorld.y,
            target.worldPosition.z - optics.lensCenterWorld.z,
          ).dot(forward) * 0.001;
          expect(depthM, `${movement.name}: ${policy} ${target.id} depth`).toBeGreaterThan(finalClip.near);
          expect(depthM, `${movement.name}: ${policy} ${target.id} far inclusion`).toBeLessThan(finalClip.far);
        }
        clipsByPolicy.set(policy, finalClip.far);
      }
      expect(clipsByPolicy.get("extended"), `${movement.name}: extended far is no shorter`)
        .toBeGreaterThanOrEqual(clipsByPolicy.get("legacy")!);
    }

    mounted?.dispose();
  });
});
