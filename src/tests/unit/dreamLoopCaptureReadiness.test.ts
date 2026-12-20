import { describe, expect, it } from "vitest";
import type { SceneCapacitySnapshot, SceneGraphCapacityMetrics } from "../../render/sceneCapacityProfiling";
import {
  getDreamLoopCaptureIdentityMismatch,
  isDreamLoopSubjectCaptureReady,
  type DreamLoopCaptureIdentity,
} from "../helpers/dreamLoopCaptureReadiness";

const validSubjectMetrics: SceneGraphCapacityMetrics = {
  objectCount: 4,
  meshCount: 2,
  renderableMeshCount: 2,
  instancedMeshCount: 0,
  lightCount: 0,
  lineCount: 0,
  pointsCount: 0,
  uniqueGeometryCount: 2,
  uniqueMaterialCount: 2,
  uniqueTextureCount: 0,
  triangleCount: 48,
  instancedTriangleCount: 0,
  effectiveTriangleCount: 48,
  renderableEffectiveTriangleCount: 48,
};

const snapshot = (
  viewportSubject: SceneGraphCapacityMetrics | null,
  sceneId = "architecture-rise",
): Pick<SceneCapacitySnapshot, "sceneId" | "viewportSubject"> => ({
  sceneId,
  viewportSubject,
});

describe("Dream Loop mounted-subject capture readiness", () => {
  it("does not treat registered scene identity alone as mounted-subject evidence", () => {
    expect(isDreamLoopSubjectCaptureReady(snapshot(null), "architecture-rise")).toBe(false);
  });

  it.each([
    ["empty mounted root", { ...validSubjectMetrics, objectCount: 0 }],
    ["no meshes", { ...validSubjectMetrics, meshCount: 0 }],
    ["no source triangles", { ...validSubjectMetrics, effectiveTriangleCount: 0 }],
    ["no visible renderable meshes", { ...validSubjectMetrics, renderableMeshCount: 0 }],
    ["no visible renderable triangles", { ...validSubjectMetrics, renderableEffectiveTriangleCount: 0 }],
  ])("rejects %s", (_label, metrics) => {
    expect(isDreamLoopSubjectCaptureReady(snapshot(metrics), "architecture-rise")).toBe(false);
  });

  it("rejects capacity evidence for a different active scene", () => {
    expect(isDreamLoopSubjectCaptureReady(snapshot(validSubjectMetrics, "other-scene"), "architecture-rise")).toBe(false);
  });

  it("accepts finite, renderable metrics from the selected scene's subject root", () => {
    expect(isDreamLoopSubjectCaptureReady(snapshot(validSubjectMetrics), "architecture-rise")).toBe(true);
  });
});


describe("Interior Corner Dream Loop capture identity", () => {
  const canonical = {
    sceneId: "interior-corner",
    mode: "canonical",
    previewEnabled: true,
  } as const satisfies DreamLoopCaptureIdentity;
  const seeded = {
    sceneId: canonical.sceneId,
    mode: "seeded",
    seed: 0,
    schemaVersion: 3,
    previewEnabled: true,
  } as const satisfies DreamLoopCaptureIdentity;
  const seededVariant = { sceneId: seeded.sceneId, seed: seeded.seed, schemaVersion: seeded.schemaVersion };
  const canonicalQuery = new URLSearchParams("lesson=1");
  const seededQuery = new URLSearchParams("seed=0&sv=3");

  const scene: SceneCapacitySnapshot = {
    sceneId: canonical.sceneId,
    viewportSubject: {
      ...validSubjectMetrics,
      mountedAppearance: {
        generation: "modernist-canonical",
        rootName: "interior-corner-subject",
        identity: null,
        profileId: null,
        renderableMeshCount: validSubjectMetrics.renderableMeshCount,
        lightNames: ["interior-corner-window-daylight"],
      },
    },
    rttSubject: null,
    rendererResources: null,
    visualPipeline: null,
    frameCadence: { count: 0, p50Ms: null, p95Ms: null, approxFps: null },
    groundGlass: null,
    variationRoute: { status: "disabled", identity: null, previewEnabled: true },
  };
  const appearance = scene.viewportSubject!.mountedAppearance!;
  const seededScene: SceneCapacitySnapshot = {
    ...scene,
    viewportSubject: {
      ...validSubjectMetrics,
      mountedAppearance: {
        ...appearance,
        generation: "modernist-v3",
        identity: seededVariant,
        profileId: "profile-a",
      },
    },
    variationRoute: { status: "resolved", identity: seededVariant, previewEnabled: true },
  };

  it("accepts the authored preview plus the public Lesson Observe route", () => {
    expect(getDreamLoopCaptureIdentityMismatch(scene, canonical, canonicalQuery)).toBeNull();
  });

  it("rejects the old malformed schema fallback even if it shows the authored subject", () => {
    expect(getDreamLoopCaptureIdentityMismatch(
      { ...scene, variationRoute: { ...scene.variationRoute!, status: "invalid-schema" } },
      canonical,
      new URLSearchParams("sv=0"),
    )).toBe("Unexpected variation route status invalid-schema");
  });

  it("accepts an exact explicit V3 seed including zero", () => {
    expect(getDreamLoopCaptureIdentityMismatch(seededScene, seeded, seededQuery)).toBeNull();
  });

  it("rejects an unsupported V3 route without falling back to a historical capture", () => {
    expect(getDreamLoopCaptureIdentityMismatch(
      { ...seededScene, variationRoute: { status: "unsupported-schema", identity: null, previewEnabled: false } },
      { ...seeded, previewEnabled: false },
      seededQuery,
    )).toBe("Unexpected variation route status unsupported-schema");
  });

  it.each([
    ["a different seed", { ...seededVariant, seed: 1 }],
    ["a different schema", { ...seededVariant, schemaVersion: 2 }],
  ])("rejects %s on the live subject even when the route is correct", (_label, identity) => {
    const mountedAppearance = { ...seededScene.viewportSubject!.mountedAppearance!, identity };
    expect(getDreamLoopCaptureIdentityMismatch(
      { ...seededScene, viewportSubject: { ...validSubjectMetrics, mountedAppearance } },
      seeded,
      seededQuery,
    )).toBe("Mounted registered subject variant differs");
  });

  it("rejects historical construction for a correctly resolved V3 request", () => {
    const mountedAppearance = {
      ...appearance,
      generation: "historical",
      identity: seededVariant,
      lightNames: [],
    } as const;
    expect(getDreamLoopCaptureIdentityMismatch(
      { ...seededScene, viewportSubject: { ...validSubjectMetrics, mountedAppearance } },
      seeded,
      seededQuery,
    )).toBe("Unexpected mounted registered appearance historical");
  });

  it("requires renderable content within the matching mounted appearance", () => {
    const mountedAppearance = { ...appearance, renderableMeshCount: 0 };
    expect(getDreamLoopCaptureIdentityMismatch(
      { ...scene, viewportSubject: { ...validSubjectMetrics, mountedAppearance } },
      canonical,
      canonicalQuery,
    )).toBe("Mounted registered appearance has no renderable meshes");
  });

  it("rejects conflicting preview activation and missing preview daylight", () => {
    const mountedAppearance = { ...appearance, lightNames: [] };
    expect(getDreamLoopCaptureIdentityMismatch(
      { ...scene, variationRoute: { ...scene.variationRoute!, previewEnabled: false } },
      canonical,
      canonicalQuery,
    )).toBe("Unexpected Modernist preview activation");
    expect(getDreamLoopCaptureIdentityMismatch(
      { ...scene, viewportSubject: { ...validSubjectMetrics, mountedAppearance } },
      canonical,
      canonicalQuery,
    )).toBe("Mounted registered appearance has unexpected preview daylight");
  });

  it("rejects a numbered identity duplicated in the normalized route", () => {
    expect(getDreamLoopCaptureIdentityMismatch(
      seededScene,
      seeded,
      new URLSearchParams("seed=0&seed=0&sv=3"),
    )).toBe("Resolved URL does not carry the exact requested numbered identity");
  });
});
