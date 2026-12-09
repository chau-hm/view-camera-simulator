import { createHash } from "node:crypto";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import {
  createRegisteredSceneAsset,
  disposeRegisteredSceneAsset,
  INTERIOR_CORNER_ASSET_KEY,
} from "../../render/assets/sceneAssetRegistry";
import {
  createInteriorCornerGroup,
  disposeInteriorCornerGroup,
} from "../../render/InteriorCornerSubjectFactory";
import {
  createRegisteredRttSubject,
  disposeRegisteredRttSubject,
} from "../../render/sceneSubjectRegistry";
import { toWorld } from "../../render/rttUtils";
import geometry from "../../scenes/interiorCornerGeometry";
import { getInteriorCornerVariationCapability } from "../../scenes/interiorCornerModernistPreview";
import {
  resolveInteriorCornerModernistVariation,
  validateInteriorCornerModernistPlacements,
  type InteriorCornerModernistVariationPlan,
  type ModernistProfileId,
  type ModernistPropPlacement,
} from "../../scenes/interiorCornerModernistVariation";
import { interiorCornerScene } from "../../scenes/definitions/interior-corner";
import { INTERIOR_CORNER_PRESENTATION } from "../../scenes/presentation/interiorCorner";
import {
  createSceneVariantIdentity,
  resolveSceneVariationDescriptor,
  SCENE_VARIATION_SCHEMA_V1,
  SCENE_VARIATION_SCHEMA_V2,
} from "../../scenes/sceneVariation";
import { getYawRotatedBoxBoundsMm } from "../../scenes/variation/placementGeometry";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";

const previewCapability = {
  enabled: true,
  schemaVersion: 2,
  supportedSchemaVersions: [1, 2, 3],
} as const;

const descriptorFor = (seed: number) => {
  const descriptor = resolveSceneVariationDescriptor(
    { id: "interior-corner", sceneVariation: previewCapability },
    createSceneVariantIdentity("interior-corner", seed, 3),
  );
  if (!descriptor) throw new Error("Expected a preview V3 variation descriptor");
  return descriptor;
};

const planFor = (seed: number) => resolveInteriorCornerModernistVariation(descriptorFor(seed));

const planSignature = (plan: InteriorCornerModernistVariationPlan) =>
  createHash("sha256").update(JSON.stringify(plan)).digest("hex");

const resourcesIn = (root: THREE.Group) => {
  const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    resources.add(object.geometry);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      resources.add(material);
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) resources.add(value);
      }
    }
  });
  return resources;
};

const arraySignature = (values: ArrayBufferView) =>
  createHash("sha256").update(new Uint8Array(values.buffer, values.byteOffset, values.byteLength)).digest("hex");

const collectionSignature = (root: THREE.Group) => {
  root.updateMatrixWorld(true);
  const collection = root.getObjectByName("interior-corner-collection");
  if (!collection) throw new Error("Missing mounted V3 collection");
  const rows: unknown[] = [];
  collection.traverse((object) => {
    if (object === collection) return;
    rows.push({
      type: object.type,
      name: object.name,
      matrix: object.matrix.elements.map((value) => Number(value.toPrecision(12))),
      ...(object instanceof THREE.Mesh ? {
        geometry: {
          type: object.geometry.type,
          positions: arraySignature(object.geometry.attributes.position.array),
          uv: arraySignature(object.geometry.attributes.uv.array),
          indices: object.geometry.index && arraySignature(object.geometry.index.array),
        },
        materials: (Array.isArray(object.material) ? object.material : [object.material]).map((material) => ({
          type: material.type,
          color: material instanceof THREE.MeshStandardMaterial ? material.color.getHexString() : null,
          roughness: material instanceof THREE.MeshStandardMaterial ? material.roughness : null,
          maps: Object.entries(material).flatMap(([role, value]) => {
            if (!(value instanceof THREE.DataTexture) || !value.image.data) return [];
            return [{ role, width: value.image.width, height: value.image.height, texels: arraySignature(value.image.data) }];
          }),
        })),
      } : {}),
    });
  });
  return JSON.stringify(rows);
};

const observeFirstHit = (
  root: THREE.Group,
  origin: THREE.Vector3,
  point: { x: number; y: number; z: number },
) => {
  const target = new THREE.Vector3(toWorld(point.x), toWorld(point.y), toWorld(point.z));
  return new THREE.Raycaster(origin, target.sub(origin).normalize())
    .intersectObject(root, true)[0]?.object.name;
};

const segmentIntersectsBounds = (
  origin: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
  bounds: ReturnType<typeof getYawRotatedBoxBoundsMm>,
) => {
  let minimumT = 0;
  let maximumT = 1;
  for (const axis of ["x", "y", "z"] as const) {
    const delta = target[axis] - origin[axis];
    if (Math.abs(delta) < 1e-9) {
      if (origin[axis] < bounds.min[axis] || origin[axis] > bounds.max[axis]) return false;
      continue;
    }
    const first = (bounds.min[axis] - origin[axis]) / delta;
    const second = (bounds.max[axis] - origin[axis]) / delta;
    minimumT = Math.max(minimumT, Math.min(first, second));
    maximumT = Math.min(maximumT, Math.max(first, second));
    if (minimumT > maximumT) return false;
  }
  return maximumT > 0 && minimumT < 1;
};

function findSeedForProfile(profile: ModernistProfileId): number {
  for (let seed = 0; seed < 4096; seed += 1) {
    if (planFor(seed).profileId === profile) return seed;
  }
  throw new Error(`No representative seed found for ${profile}`);
}

afterEach(() => vi.unstubAllEnvs());

describe("Interior Corner Modernist V3 planning", () => {
  it("keeps V3 preview-only and preserves V1/V2 when the preview flag is off", async () => {
    vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", "false");
    expect(getInteriorCornerVariationCapability().supportedSchemaVersions).toEqual([1, 2]);
    vi.resetModules();
    const { interiorCornerScene: historicalScene } = await import("../../scenes/definitions/interior-corner");
    expect(historicalScene.sceneVariation?.supportedSchemaVersions).toEqual([1, 2]);

    const unrelatedV3 = () => resolveSceneVariationDescriptor({
      id: "shelf-swing",
      sceneVariation: {
        enabled: true,
        schemaVersion: SCENE_VARIATION_SCHEMA_V2,
        supportedSchemaVersions: [SCENE_VARIATION_SCHEMA_V1, SCENE_VARIATION_SCHEMA_V2],
      },
    }, createSceneVariantIdentity("shelf-swing", 7, 3));
    expect(unrelatedV3).toThrow(RangeError);

    vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", "true");
    expect(getInteriorCornerVariationCapability().supportedSchemaVersions).toEqual([1, 2, 3]);
    vi.resetModules();
    const { interiorCornerScene: previewScene } = await import("../../scenes/definitions/interior-corner");
    expect(previewScene.sceneVariation?.supportedSchemaVersions).toEqual([1, 2, 3]);
  });

  it("replays stable V3 plans at representative seeds", () => {
    const plans = [0, 284719, 0xffff_ffff].map(planFor);
    expect(plans.map(planSignature)).toEqual([
      "3150131d5245aa78616d9f36b4315fc842c19d48e05472d3350b72166097376a",
      "d97c6b699a768df8299646c20f6ec62b9e13895f31b577fffafa050870975f94",
      "d6f0b4c5947197a5de577994670ddfcf203823b5632287ca90b22af83f4dcd09",
    ]);
    for (const seed of [0, 284719, 0xffff_ffff]) {
      expect(planFor(seed)).toEqual(planFor(seed));
    }
  });

  it("reaches structurally distinct profiles across a fixed unsigned seed population", () => {
    const profiles = new Map<ModernistProfileId, { seeds: number[]; layouts: Set<string> }>();
    let fallbackCount = 0;
    let placementCount = 0;

    for (const seed of [...Array.from({ length: 4096 }, (_, index) => index), 0x8000_0000, 0xffff_ffff]) {
      const plan = planFor(seed);
      const entry = profiles.get(plan.profileId) ?? { seeds: [], layouts: new Set<string>() };
      entry.seeds.push(seed);
      entry.layouts.add(JSON.stringify(plan.props.map(({ id, positionMm, dimensionsMm, yawDeg }) => ({
        id, positionMm, dimensionsMm, yawDeg,
      }))));
      profiles.set(plan.profileId, entry);
      fallbackCount += plan.props.filter(({ usedFallback }) => usedFallback).length;
      placementCount += plan.props.length;
      expect(validateInteriorCornerModernistPlacements(plan.props)).toEqual([]);
    }

    expect([...profiles.keys()].sort()).toEqual([
      "bibliophile", "ceramic", "eclectic", "modernist", "nordic", "sculpture",
    ]);
    for (const entry of profiles.values()) {
      expect(entry.seeds.length).toBeGreaterThan(500);
      expect(entry.seeds.length).toBeLessThan(900);
      expect(entry.layouts.size).toBeGreaterThan(20);
    }
    expect(Object.fromEntries([...profiles].map(([id, value]) => [id, {
      seeds: value.seeds.length,
      uniquePlacementSignatures: value.layouts.size,
    }]))).toEqual({
      ceramic: { seeds: 663, uniquePlacementSignatures: 663 },
      bibliophile: { seeds: 677, uniquePlacementSignatures: 677 },
      eclectic: { seeds: 698, uniquePlacementSignatures: 698 },
      modernist: { seeds: 655, uniquePlacementSignatures: 655 },
      nordic: { seeds: 693, uniquePlacementSignatures: 693 },
      sculpture: { seeds: 712, uniquePlacementSignatures: 712 },
    });
    expect({ placementCount, fallbackCount }).toEqual({ placementCount: 19734, fallbackCount: 328 });
    expect(fallbackCount / placementCount).toBeCloseTo(0.01662106, 8);
  });

  it("keeps generated support bounds clear of the teaching rays across the seed population", () => {
    const reset = { ...DEFAULT_CAMERA_STATE, ...interiorCornerScene.cameraPreset };
    const views = [
      reset,
      { ...reset, frontRiseMm: 33 },
      { ...reset, frontRiseMm: 33, frontSwingDeg: 3.6, focusDistanceMm: 38140 },
      { ...reset, frontRiseMm: 33, frontSwingDeg: -3.6, focusDistanceMm: 38140 },
    ];
    const lenses = views.map((camera) => deriveOpticsState(camera, interiorCornerScene).lensCenterWorld);
    const seeds = [...Array.from({ length: 4096 }, (_, index) => index), 0x8000_0000, 0xffff_ffff];
    for (const seed of seeds) {
      const plan = planFor(seed);
      const bounds = plan.props.map((prop) => getYawRotatedBoxBoundsMm(
        { ...prop.positionMm, y: prop.positionMm.y + prop.dimensionsMm.height / 2 },
        prop.dimensionsMm,
        prop.yawDeg,
      ));
      for (const lens of lenses) {
        for (const target of geometry.focusTargets) {
          const point = target.worldPosition;
          expect(bounds.some((box) => segmentIntersectsBounds(lens, point, box))).toBe(false);
        }
      }
    }
  });

  it("detects an unsupported placement and a pairwise collision", () => {
    const plan = planFor(findSeedForProfile("modernist"));
    const prop = plan.props[0];
    if (!prop) throw new Error("Expected a planned prop");
    const outsideRoom: ModernistPropPlacement = {
      ...prop,
      id: "negative-control-outside-room",
      positionMm: { ...prop.positionMm, x: 10_000 },
    };
    expect(validateInteriorCornerModernistPlacements([outsideRoom])).toContain(outsideRoom.id);

    const overlapping: ModernistPropPlacement = { ...prop, id: "negative-control-overlap" };
    expect(validateInteriorCornerModernistPlacements([prop, overlapping])).toContain(
      `${prop.id}/${overlapping.id}`,
    );
  });
});

describe("mounted Modernist V3 Observer and Ground Glass subjects", () => {
  it.each(["modernist", "ceramic", "bibliophile", "sculpture", "nordic", "eclectic"] as const)(
    "mounts equivalent independent %s plans through both registered consumers",
    (profileId) => {
      vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", "true");
      const seed = findSeedForProfile(profileId);
      const plan = planFor(seed);
      if (profileId === "ceramic") expect(plan.props.length).toBeLessThanOrEqual(6);
      if (profileId === "eclectic") expect(plan.props.length).toBeGreaterThanOrEqual(7);
      const descriptor = descriptorFor(seed);
      const observer = createRegisteredSceneAsset(INTERIOR_CORNER_ASSET_KEY, {
        presentation: INTERIOR_CORNER_PRESENTATION,
        variationDescriptor: descriptor,
      });
      const rtt = createRegisteredRttSubject("interior-corner", { variationDescriptor: descriptor });
      if (!rtt) {
        disposeRegisteredSceneAsset(INTERIOR_CORNER_ASSET_KEY, observer);
        throw new Error("Expected a registered V3 Ground Glass subject");
      }
      const observerResources = resourcesIn(observer);
      const rttResources = resourcesIn(rtt);
      const observerSpies = [...observerResources].map((resource) => vi.spyOn(resource, "dispose"));
      const rttSpies = [...rttResources].map((resource) => vi.spyOn(resource, "dispose"));

      try {
        expect(observer.userData).toMatchObject({
          appearanceGeneration: "modernist-v3",
          sceneVariantIdentity: descriptor.identity,
          modernistProfileId: profileId,
        });
        expect(rtt.userData).toMatchObject(observer.userData);
        expect(observer.userData.modernistVariationPlan).toEqual(rtt.userData.modernistVariationPlan);
        expect(collectionSignature(observer)).toBe(collectionSignature(rtt));
        observer.updateMatrixWorld(true);
        const supportMesh = {
          credenza: "interior-corner-console-top",
          table: "interior-corner-coffee-top",
          "lounge-front": "interior-corner-daybed-quilt-right-1",
          "lounge-middle": "interior-corner-daybed-quilt-left-3",
        } as const;
        for (const prop of plan.props) {
          const { x, y, z } = prop.positionMm;
          const item = observer.getObjectByName("interior-corner-v3-" + prop.id);
          const support = observer.getObjectByName(supportMesh[prop.support]);
          if (!item || !support) throw new Error("Missing mounted assembly or support for " + prop.id);
          const actual = new THREE.Box3().setFromObject(item, true);
          const maximum = getYawRotatedBoxBoundsMm(
            { x, y: y + prop.dimensionsMm.height / 2, z },
            prop.dimensionsMm,
            prop.yawDeg,
          );
          for (const axis of ["x", "y", "z"] as const) {
            expect(actual.min[axis], prop.id).toBeGreaterThanOrEqual(toWorld(maximum.min[axis] - 1));
            expect(actual.max[axis], prop.id).toBeLessThanOrEqual(toWorld(maximum.max[axis] + 1));
          }
          const down = new THREE.Raycaster(
            new THREE.Vector3(toWorld(x), toWorld(y + 20), toWorld(z)),
            new THREE.Vector3(0, -1, 0),
          );
          const supportedAt = down.intersectObject(support, false)[0]?.point.y;
          expect(supportedAt).toBeCloseTo(toWorld(y), 4);
          expect(actual.min.y).toBeCloseTo(toWorld(y), 4);
        }
        expect([...observerResources].some((resource) => rttResources.has(resource))).toBe(false);

        const observerMeshes = new Map<string, THREE.Mesh>();
        observer.getObjectByName("interior-corner-collection")?.traverse((object) => {
          if (object instanceof THREE.Mesh) observerMeshes.set(object.name, object);
        });
        rtt.getObjectByName("interior-corner-collection")?.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          const counterpart = observerMeshes.get(object.name);
          expect(counterpart).toBeInstanceOf(THREE.Mesh);
          expect(counterpart?.geometry).not.toBe(object.geometry);
          expect(counterpart?.material).not.toBe(object.material);
        });
        expect(observer.getObjectByName("interior-corner-collector-display")).toBeUndefined();
        expect(rtt.getObjectByName("interior-corner-collector-display")).toBeUndefined();
      } finally {
        disposeRegisteredSceneAsset(INTERIOR_CORNER_ASSET_KEY, observer);
        disposeRegisteredRttSubject("interior-corner", rtt);
        observerSpies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
        rttSpies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
      }
    },
    60_000,
  );

  it.each(["modernist", "ceramic", "bibliophile", "sculpture", "nordic", "eclectic"] as const)(
  "preserves the authored canonical preview and detects an unsafe optical blocker for %s",
  (profileId) => {
    vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", "true");
    const canonical = createInteriorCornerGroup({ presentation: INTERIOR_CORNER_PRESENTATION });
    const seed = findSeedForProfile(profileId);
    const variant = createInteriorCornerGroup({
      presentation: INTERIOR_CORNER_PRESENTATION,
      variationDescriptor: descriptorFor(seed),
    });
    const variantRtt = createRegisteredRttSubject("interior-corner", {
      variationDescriptor: descriptorFor(seed),
    });
    if (!variantRtt) {
      disposeInteriorCornerGroup(canonical);
      disposeInteriorCornerGroup(variant);
      throw new Error("Expected an optical V3 Ground Glass subject");
    }
    try {
      expect(canonical.userData.appearanceGeneration).toBe("modernist-canonical");
      expect(canonical.userData.modernistProfileId).toBeUndefined();
      expect(canonical.getObjectByName("interior-corner-collector-display")).toBeDefined();
      expect(variant.getObjectByName("interior-corner-collector-display")).toBeUndefined();

      for (const subject of [canonical, variant, variantRtt]) subject.updateMatrixWorld(true);
      const reset = { ...DEFAULT_CAMERA_STATE, ...interiorCornerScene.cameraPreset };
      const cameras = [
        reset,
        { ...reset, frontRiseMm: 33 },
        { ...reset, frontRiseMm: 33, frontSwingDeg: 3.6, focusDistanceMm: 38140 },
        { ...reset, frontRiseMm: 33, frontSwingDeg: -3.6, focusDistanceMm: 38140 },
      ];
      const observer = new THREE.Vector3(
        toWorld(geometry.observerCamera.position.x),
        toWorld(geometry.observerCamera.position.y),
        toWorld(geometry.observerCamera.position.z),
      );
      for (const target of geometry.focusTargets) {
        expect(observeFirstHit(variant, observer, target.worldPosition)).toBe(`${target.id}-artwork`);
      }
      for (const camera of cameras) {
        const lens = deriveOpticsState(camera, interiorCornerScene).lensCenterWorld;
        const origin = new THREE.Vector3(toWorld(lens.x), toWorld(lens.y), toWorld(lens.z));
        for (const target of geometry.focusTargets) {
          expect(observeFirstHit(variant, origin, target.worldPosition)).toBe(`${target.id}-artwork`);
          expect(observeFirstHit(variantRtt, origin, target.worldPosition)).toBe(`${target.id}-artwork`);
        }
      }

      const target = geometry.focusTargets[1];
      const lens = deriveOpticsState(reset, interiorCornerScene).lensCenterWorld;
      const origin = new THREE.Vector3(toWorld(lens.x), toWorld(lens.y), toWorld(lens.z));
      const worldTarget = new THREE.Vector3(toWorld(target.worldPosition.x), toWorld(target.worldPosition.y), toWorld(target.worldPosition.z));
      const blocker = new THREE.Mesh(
        new THREE.BoxGeometry(toWorld(400), toWorld(400), toWorld(400)),
        new THREE.MeshBasicMaterial(),
      );
      blocker.name = "negative-control-optical-blocker";
      blocker.position.copy(origin).lerp(worldTarget, 0.55);
      variant.add(blocker);
      variant.updateMatrixWorld(true);
      expect(observeFirstHit(variant, origin, target.worldPosition)).toBe(blocker.name);
    } finally {
      disposeInteriorCornerGroup(canonical);
      disposeInteriorCornerGroup(variant);
      disposeRegisteredRttSubject("interior-corner", variantRtt);
    }
  },
  60_000,
  );
});
