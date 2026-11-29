import { describe, expect, it } from "vitest";
import { understandingCameraMovementsScene } from "../../scenes/definitions/understanding-camera-movements";
import { interiorCornerScene } from "../../scenes/definitions/interior-corner";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";
import type { EffectiveCameraMovementCalibration } from "../../scenes/cameraMovementEffectiveCalibration";
import type { DerivedOpticsState } from "../../types/optics";
import type { SceneDefinition } from "../../types/scene";
import {
  createGroundGlassFrameRequest,
  createGroundGlassFrameRequestFingerprint,
  getGroundGlassRequestRenderExtentPolicyIdentity,
  isGroundGlassRenderExtentSnapshotWellFormed,
} from "../../render/groundGlassFrameRequest";
import { createGroundGlassRequestInput } from "./groundGlassFrameRequestFixtures";

const identity = {
  requestId: "request-1",
  channelId: "default",
  sceneId: "architecture-rise",
} as const;

describe("Ground Glass accepted frame requests", () => {
  it("uses semantic values instead of object references for stable fingerprints", () => {
    const first = createGroundGlassRequestInput();
    const second = createGroundGlassRequestInput({
      scene: structuredClone(first.scene) as unknown as SceneDefinition,
      opticsState: structuredClone(first.opticsState) as unknown as DerivedOpticsState,
    });

    expect(first.scene).not.toBe(second.scene);
    expect(first.opticsState).not.toBe(second.opticsState);
    expect(createGroundGlassFrameRequestFingerprint(first)).toBe(
      createGroundGlassFrameRequestFingerprint(second),
    );
  });

  it("changes the fingerprint for render-relevant canonical, display, crop, quality, and dimension inputs", () => {
    const base = createGroundGlassRequestInput();
    const baseKey = createGroundGlassFrameRequestFingerprint(base);
    const changedInputs = [
      createGroundGlassRequestInput({ camera: { focusDistanceMm: 1800 } }),
      createGroundGlassRequestInput({ camera: { frontRiseMm: 12 } }),
      createGroundGlassRequestInput({ aperture: 22 }),
      createGroundGlassRequestInput({ scene: understandingCameraMovementsScene }),
      createGroundGlassRequestInput({
        inspectionWindow: {
          active: true,
          centerU: 0.55,
          centerV: 0.5,
          widthFraction: 0.25,
          heightFraction: 0.25,
        },
      }),
      createGroundGlassRequestInput({ previewMode: "upright" }),
      createGroundGlassRequestInput({ rawDebug: true }),
      createGroundGlassRequestInput({ renderQuality: "high" }),
      createGroundGlassRequestInput({ widthPx: 501 }),
      createGroundGlassRequestInput({ channel: "camera-movement-current" }),
      createGroundGlassRequestInput({ presentationRegion: "upper" }),
      createGroundGlassRequestInput({
        effectiveCameraMovementCalibration: { effectiveKey: "calibration-b" } as EffectiveCameraMovementCalibration,
      }),
    ];

    changedInputs.forEach((input) => {
      expect(createGroundGlassFrameRequestFingerprint(input)).not.toBe(baseKey);
    });
  });

  it("treats a render extent snapshot as semantic state and freezes the accepted snapshot", () => {
    const base = createGroundGlassRequestInput();
    const renderExtent = {
      policy: "extended" as const,
      version: 1,
      identity: "courtyard-v1",
      reason: "candidate courtyard snapshot",
      assetId: "architecture-foreground-subject",
      assetImplementationId: "architecture-foreground-v1",
      subjectGeneration: 1,
      ownerSlotIdentity: "registered-rtt-owner-slot-test",
      variationIdentity: "seed-284719-schema-1",
      resolvedMaterialIdentity: "materials-v1:2:abcdef01",
      photographicMeshCount: 2,
      measuredBoundsMm: { min: { x: -90, y: -10, z: 0 }, max: { x: 90, y: 20, z: 450 } },
      bounds: { min: { x: -100, y: -20, z: -10 }, max: { x: 100, y: 30, z: 500 } },
    };
    const input = { ...base, renderExtent };
    const request = createGroundGlassFrameRequest(input, identity);
    const originalMaxZ = renderExtent.bounds.max.z;

    renderExtent.bounds.max.z += 1;

    expect(request.renderExtent?.bounds.max.z).toBe(originalMaxZ);
    expect(Object.isFrozen(request.renderExtent)).toBe(true);
    expect(Object.isFrozen(request.renderExtent?.bounds.max)).toBe(true);
    expect(createGroundGlassFrameRequestFingerprint(base)).not.toBe(
      createGroundGlassFrameRequestFingerprint(input),
    );
    expect(createGroundGlassFrameRequestFingerprint({
      ...base,
      renderExtent: { ...renderExtent, policy: "legacy" },
    })).not.toBe(createGroundGlassFrameRequestFingerprint(input));
    expect(createGroundGlassFrameRequestFingerprint({
      ...base,
      renderExtent: { ...renderExtent, bounds: { ...renderExtent.bounds, max: { ...renderExtent.bounds.max, z: 600 } } },
    })).not.toBe(createGroundGlassFrameRequestFingerprint(input));
    expect(getGroundGlassRequestRenderExtentPolicyIdentity({ ...base, renderExtentIntent: { enabled: true, version: 1 } }))
      .toContain('"legacy"');
    expect(getGroundGlassRequestRenderExtentPolicyIdentity({ ...base, renderExtent: request.renderExtent }))
      .toContain('"extended"');
    const acceptedInput = { ...base, renderExtent: request.renderExtent };
    expect(createGroundGlassFrameRequestFingerprint({
      ...base,
      renderExtent: { ...request.renderExtent!, ownerSlotIdentity: "different-owner-slot" },
    })).not.toBe(createGroundGlassFrameRequestFingerprint(acceptedInput));
  });

  it("fails closed on malformed, nonfinite, inverted, or unbounded render extents", () => {
    const base = createGroundGlassRequestInput();
    const validFields = {
      policy: "extended" as const,
      version: 1,
      identity: "courtyard-v1",
      reason: "candidate extent",
      assetId: "architecture-foreground-subject",
      assetImplementationId: "architecture-foreground-v1",
      subjectGeneration: 1,
      ownerSlotIdentity: "registered-rtt-owner-slot-test",
      variationIdentity: "seed-284719-schema-1",
      resolvedMaterialIdentity: "materials-v1:2:abcdef01",
      photographicMeshCount: 2,
      measuredBoundsMm: { min: { x: -90, y: -10, z: 0 }, max: { x: 90, y: 20, z: 450 } },
    };
    const invalidExtents = [
      { ...validFields, ownerSlotIdentity: undefined },
      { ...validFields, bounds: null },
      { ...validFields, bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: Infinity, z: 1 } } },
      { ...validFields, bounds: { min: { x: 2, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } } },
      { ...validFields, bounds: { min: { x: -25_001, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } } },
      { ...validFields, bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 30_001, y: 1, z: 1 } } },
    ];

    for (const extent of invalidExtents) {
      expect(isGroundGlassRenderExtentSnapshotWellFormed(extent)).toBe(false);
      const input = { ...base, renderExtent: extent } as typeof base;
      expect(createGroundGlassFrameRequestFingerprint(input)).toBe(
        createGroundGlassFrameRequestFingerprint(base),
      );
      expect(createGroundGlassFrameRequest(input, identity).renderExtent).toBeUndefined();
    }
  });

  it("treats the variation identity as a render-relevant subject request input", () => {
    const firstDescriptor = resolveSceneVariationDescriptor(
      interiorCornerScene,
      createSceneVariantIdentity("interior-corner", 1, 1),
    );
    const secondDescriptor = resolveSceneVariationDescriptor(
      interiorCornerScene,
      createSceneVariantIdentity("interior-corner", 2, 1),
    );
    if (!firstDescriptor || !secondDescriptor) throw new Error("Expected scene variation descriptors");
    const first = createGroundGlassRequestInput({
      scene: interiorCornerScene,
      variationDescriptor: firstDescriptor,
    });
    const replay = createGroundGlassRequestInput({
      scene: interiorCornerScene,
      variationDescriptor: resolveSceneVariationDescriptor(
        interiorCornerScene,
        createSceneVariantIdentity("interior-corner", 1, 1),
      ) ?? undefined,
    });
    const nextSeed = createGroundGlassRequestInput({
      scene: interiorCornerScene,
      variationDescriptor: secondDescriptor,
    });

    expect(createGroundGlassFrameRequestFingerprint(first)).toBe(
      createGroundGlassFrameRequestFingerprint(replay),
    );
    expect(createGroundGlassFrameRequestFingerprint(first)).not.toBe(
      createGroundGlassFrameRequestFingerprint(nextSeed),
    );
  });

  it("preserves exact small canonical changes in the request fingerprint", () => {
    const base = createGroundGlassRequestInput();
    const changedOptics = {
      ...base.opticsState,
      lensCenterWorld: {
        ...base.opticsState.lensCenterWorld,
        x: base.opticsState.lensCenterWorld.x + 0.0000001,
      },
    };
    const changed = createGroundGlassRequestInput({
      opticsState: changedOptics as unknown as DerivedOpticsState,
    });

    expect(createGroundGlassFrameRequestFingerprint(changed)).not.toBe(
      createGroundGlassFrameRequestFingerprint(base),
    );
  });

  it("includes renderer-consumed canonical frame fields beyond the common optics readouts", () => {
    const base = createGroundGlassRequestInput();
    const changedOptics = structuredClone(base.opticsState) as DerivedOpticsState;
    changedOptics.rearStandardFrame.rightWorld.x += 0.25;
    const changed = createGroundGlassRequestInput({ opticsState: changedOptics });

    expect(createGroundGlassFrameRequestFingerprint(changed)).not.toBe(
      createGroundGlassFrameRequestFingerprint(base),
    );
  });

  it("deep-copies and freezes the accepted snapshot without freezing application inputs", () => {
    const input = createGroundGlassRequestInput();
    const scene = structuredClone(input.scene) as unknown as SceneDefinition;
    const mutableInput = { ...input, scene };
    const originalMinX = scene.bounds.min.x;
    const request = createGroundGlassFrameRequest(mutableInput, identity);

    scene.bounds.min.x += 10;

    expect(request.scene.bounds.min.x).toBe(originalMinX);
    expect(Object.isFrozen(request)).toBe(true);
    expect(Object.isFrozen(request.scene)).toBe(true);
    expect(Object.isFrozen(request.scene.bounds.min)).toBe(true);
    expect(Object.isFrozen(request.opticsState.offAxisProjectionMatrix)).toBe(true);
    expect(Object.isFrozen(scene)).toBe(false);
  });
});
