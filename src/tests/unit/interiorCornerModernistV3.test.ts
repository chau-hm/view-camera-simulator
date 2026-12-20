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
  modernistCompositionSignature,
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
import type { SceneVariationDescriptor } from "../../types/sceneVariation";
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

const compositionSeedPairs = [
  ["ceramic", 0, "cluster-and-basin", 2, "vessel-gallery"],
  ["bibliophile", 1, "reading-room", 19, "rear-library"],
  ["eclectic", 4, "table-spray", 13, "rear-salon"],
  ["modernist", 7, "balanced-display", 6, "collected-credenza"],
  ["nordic", 11, "textile-and-space", 35, "quiet-table"],
  ["sculpture", 38, "isolated-bronze", 82, "paired-forms"],
] as const satisfies readonly (readonly [ModernistProfileId, number, string, number, string])[];

const compositionRepresentatives = compositionSeedPairs.flatMap(
  ([profileId, firstSeed, firstComposition, secondSeed, secondComposition]) => [
    { profileId, seed: firstSeed, compositionId: firstComposition },
    { profileId, seed: secondSeed, compositionId: secondComposition },
  ],
);

const mountedRepresentatives = [
  ...compositionRepresentatives,
  { profileId: "bibliophile", seed: 3535, compositionId: "rear-library" },
  { profileId: "sculpture", seed: 598, compositionId: "isolated-bronze" },
  { profileId: "bibliophile", seed: 3467, compositionId: "rear-library" },
  { profileId: "bibliophile", seed: 1015, compositionId: "reading-room" },
] as const;

const profileOrder: readonly ModernistProfileId[] = [
  "modernist", "ceramic", "bibliophile", "sculpture", "nordic", "eclectic",
];

type Extremum = "min" | "max";

function descriptorWithForcedExtremes(
  profileId: ModernistProfileId,
  compositionIndex: 0 | 1,
  extremum: Extremum,
): SceneVariationDescriptor {
  const descriptor = descriptorFor(0);
  return {
    ...descriptor,
    createRandomStream(domain, objectId) {
      const stream = descriptor.createRandomStream(domain, objectId);
      if (domain === "layout" && objectId === "modernist-profile") {
        return {
          ...stream,
          pick: <T,>(items: readonly T[]) => items[profileOrder.indexOf(profileId)]!,
        };
      }
      if (domain === "layout" && objectId === "modernist-scene-emphasis") {
        return {
          ...stream,
          nextInt: (min: number, max: number) => compositionIndex === 0 ? min : max,
        };
      }
      if (domain === "props") {
        return {
          ...stream,
          nextInt: (min: number, max: number) => extremum === "min" ? min : max,
        };
      }
      return stream;
    },
  };
}

function expectFallbacksAreWholeRegionsAndValid(plan: InteriorCornerModernistVariationPlan) {
  for (const region of plan.regions) {
    const regionProps = plan.props.filter(({ id }) => region.objectIds.includes(id));
    expect(regionProps.map(({ id }) => id).sort()).toEqual([...region.objectIds].sort());
    if (region.fallback) {
      expect(region.fallback.unsupported.length + region.fallback.collisions.length).toBeGreaterThan(0);
      expect(regionProps.length).toBeGreaterThan(0);
      expect(regionProps.every(({ usedFallback }) => usedFallback)).toBe(true);
    } else {
      expect(regionProps.every(({ usedFallback }) => !usedFallback)).toBe(true);
    }
  }
  expect(validateInteriorCornerModernistPlacements(plan.props)).toEqual([]);
}

afterEach(() => vi.unstubAllEnvs());

describe("Interior Corner Modernist V3 planning", () => {
  it("activates V3 without changing V1/V2 or granting V3 to another scene", async () => {
    vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", "false");
    expect(getInteriorCornerVariationCapability()).toMatchObject({ schemaVersion: 3, supportedSchemaVersions: [1, 2, 3] });
    vi.resetModules();
    const { interiorCornerScene: activeScene } = await import("../../scenes/definitions/interior-corner");
    expect(activeScene.sceneVariation).toMatchObject({ schemaVersion: 3, supportedSchemaVersions: [1, 2, 3] });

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
      "a8e0fb7942890bada40fccf4db2fc97088bf613e07f75110f9e75e675f24630d",
      "7851c70413181d5e88107c1941c6f50fee077a7c3f94cd72e483751f57d72170",
      "6da7106f8427d32ffe4e6281dd7f5e0aa54a39d70b7f22e41233386b3dc42b92",
    ]);
    for (const seed of [0, 284719, 0xffff_ffff]) {
      expect(planFor(seed)).toEqual(planFor(seed));
    }
  });

  it("selects two composition strategies within each retained profile", () => {
    for (const [profileId, firstSeed, firstComposition, secondSeed, secondComposition] of compositionSeedPairs) {
      const first = planFor(firstSeed);
      const second = planFor(secondSeed);
      expect(first.profileId).toBe(profileId);
      expect(second.profileId).toBe(profileId);
      expect(first.compositionId).toBe(firstComposition);
      expect(second.compositionId).toBe(secondComposition);
      expect(modernistCompositionSignature(first)).not.toBe(modernistCompositionSignature(second));
      expect(first.regions.filter((region, index) =>
        region.strategy !== second.regions[index]?.strategy ||
        region.focal !== second.regions[index]?.focal ||
        JSON.stringify(region.objectIds) !== JSON.stringify(second.regions[index]?.objectIds),
      ).length).toBeGreaterThanOrEqual(2);
    }
  });

  it("keeps structural signatures stable across jitter and sensitive to composition changes", () => {
    const plan = planFor(0);
    const firstProp = plan.props[0];
    if (!firstProp) throw new Error("Expected a planned prop");
    const jittered: InteriorCornerModernistVariationPlan = {
      ...plan,
      props: plan.props.map((prop) => prop.id !== firstProp.id ? prop : {
        ...prop,
        positionMm: { ...prop.positionMm, x: prop.positionMm.x + 5, z: prop.positionMm.z - 3 },
        dimensionsMm: { ...prop.dimensionsMm, width: prop.dimensionsMm.width + 2 },
        yawDeg: prop.yawDeg + 1,
        finish: "#000000",
        usedFallback: !prop.usedFallback,
      }),
      regions: plan.regions.map((region, index) => index === 0 ? {
        ...region,
        occupiedShare: region.occupiedShare + 0.01,
        fallback: { unsupported: [], collisions: [] },
      } : region),
    };
    expect(modernistCompositionSignature(jittered)).toBe(modernistCompositionSignature(plan));

    const structurallyChanged: InteriorCornerModernistVariationPlan = {
      ...plan,
      regions: plan.regions.map((region, index) => index === 0
        ? { ...region, strategy: `${region.strategy}-changed` }
        : region),
    };
    expect(modernistCompositionSignature(structurallyChanged)).not.toBe(modernistCompositionSignature(plan));
  });

  it("keeps whole-region fallback placements safe under forced deterministic stream extremes", () => {
    let fallbackCases = 0;
    for (const profileId of profileOrder) {
      for (const compositionIndex of [0, 1] as const) {
        for (const extremum of ["min", "max"] as const) {
          const descriptor = descriptorWithForcedExtremes(profileId, compositionIndex, extremum);
          const plan = resolveInteriorCornerModernistVariation(descriptor);
          expect(plan.profileId).toBe(profileId);
          expectFallbacksAreWholeRegionsAndValid(plan);
          expect(resolveInteriorCornerModernistVariation(descriptor)).toEqual(plan);
          if (plan.regions.some(({ fallback }) => fallback !== null)) fallbackCases += 1;
        }
      }
    }

    const seededFallback = planFor(35);
    expect(seededFallback.profileId).toBe("nordic");
    expect(seededFallback.compositionId).toBe("quiet-table");
    expect(seededFallback.regions.some(({ id, fallback }) => id === "daybed" && fallback !== null)).toBe(true);
    expectFallbacksAreWholeRegionsAndValid(seededFallback);
    expect(fallbackCases).toBeGreaterThan(0);
  });

  it("reaches structurally distinct profiles across a fixed unsigned seed population", () => {
    const profiles = new Map<ModernistProfileId, {
      seeds: number[];
      layouts: Set<string>;
      compositions: Map<string, number>;
      structures: Set<string>;
    }>();
    let fallbackObjectCount = 0;
    let fallbackRegionCount = 0;
    let unsupportedFallbackCount = 0;
    let collisionFallbackCount = 0;
    let placementCount = 0;

    for (const seed of [...Array.from({ length: 4096 }, (_, index) => index), 0x8000_0000, 0xffff_ffff]) {
      const plan = planFor(seed);
      const entry = profiles.get(plan.profileId) ?? {
        seeds: [], layouts: new Set<string>(), compositions: new Map<string, number>(), structures: new Set<string>(),
      };
      entry.seeds.push(seed);
      entry.layouts.add(JSON.stringify(plan.props.map(({ id, positionMm, dimensionsMm, yawDeg }) => ({
        id, positionMm, dimensionsMm, yawDeg,
      }))));
      entry.compositions.set(plan.compositionId, (entry.compositions.get(plan.compositionId) ?? 0) + 1);
      entry.structures.add(modernistCompositionSignature(plan));
      profiles.set(plan.profileId, entry);
      placementCount += plan.props.length;
      expect(validateInteriorCornerModernistPlacements(plan.props)).toEqual([]);
      expectFallbacksAreWholeRegionsAndValid(plan);
      for (const region of plan.regions) {
        if (!region.fallback) continue;
        fallbackRegionCount += 1;
        fallbackObjectCount += region.objectIds.length;
        unsupportedFallbackCount += region.fallback.unsupported.length;
        collisionFallbackCount += region.fallback.collisions.length;
      }
    }

    expect([...profiles.keys()].sort()).toEqual([
      "bibliophile", "ceramic", "eclectic", "modernist", "nordic", "sculpture",
    ]);
    for (const entry of profiles.values()) {
      expect(entry.seeds.length).toBeGreaterThan(500);
      expect(entry.seeds.length).toBeLessThan(900);
      expect(entry.layouts.size).toBeGreaterThan(20);
      expect(entry.compositions.size).toBe(2);
      expect([...entry.compositions.values()].every((count) => count > 100)).toBe(true);
      expect(entry.structures.size).toBe(2);
    }
    expect(Object.fromEntries([...profiles].map(([id, value]) => [id, value.seeds.length]))).toEqual({
      ceramic: 663, bibliophile: 677, eclectic: 698, modernist: 655, nordic: 693, sculpture: 712,
    });
    expect({ placementCount, fallbackObjectCount, fallbackRegionCount, unsupportedFallbackCount, collisionFallbackCount })
      .toEqual({
        placementCount: 16_320,
        fallbackObjectCount: 319,
        fallbackRegionCount: 273,
        unsupportedFallbackCount: 273,
        collisionFallbackCount: 0,
      });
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
  it.each(mountedRepresentatives)(
    "mounts $profileId seed $seed ($compositionId) through both registered consumers",
    async ({ profileId, seed, compositionId }) => {
      // Allow Vitest's worker RPC to process replies between expensive mounts.
      await new Promise<void>((resolve) => setImmediate(resolve));
      vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", "true");
      const plan = planFor(seed);
      expect(plan.profileId).toBe(profileId);
      expect(plan.compositionId).toBe(compositionId);
      expectFallbacksAreWholeRegionsAndValid(plan);
      if (profileId === "ceramic") expect(plan.props.length).toBeLessThanOrEqual(6);
      if (compositionId === "table-spray") expect(plan.props.length).toBe(7);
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
        rtt.updateMatrixWorld(true);
        const supportMesh = {
          credenza: "interior-corner-console-top",
          table: "interior-corner-coffee-top",
          "lounge-front": "interior-corner-daybed-quilt-right-1",
          "lounge-middle": "interior-corner-daybed-quilt-left-3",
        } as const;
        for (const prop of plan.props) {
          const { x, y, z } = prop.positionMm;
          for (const subject of [observer, rtt]) {
            const item = subject.getObjectByName("interior-corner-v3-" + prop.id);
            const support = subject.getObjectByName(supportMesh[prop.support]);
            if (!item || !support) throw new Error("Missing mounted assembly or support for " + prop.id);
            const actual = new THREE.Box3().setFromObject(item, true);
            const maximum = getYawRotatedBoxBoundsMm(
              { x, y: y + prop.dimensionsMm.height / 2, z },
              prop.dimensionsMm,
              prop.yawDeg,
            );
            for (const axis of ["x", "y", "z"] as const) {
              expect(actual.min[axis], `${subject.userData.appearanceGeneration} ${prop.id}`)
                .toBeGreaterThanOrEqual(toWorld(maximum.min[axis] - 1));
              expect(actual.max[axis], `${subject.userData.appearanceGeneration} ${prop.id}`)
                .toBeLessThanOrEqual(toWorld(maximum.max[axis] + 1));
            }
            const down = new THREE.Raycaster(
              new THREE.Vector3(toWorld(x), toWorld(y + 20), toWorld(z)),
              new THREE.Vector3(0, -1, 0),
            );
            const supportedAt = down.intersectObject(support, false)[0]?.point.y;
            expect(supportedAt, `${subject.userData.appearanceGeneration} ${prop.id}`).toBeCloseTo(toWorld(y), 4);
            expect(actual.min.y, `${subject.userData.appearanceGeneration} ${prop.id}`).toBeCloseTo(toWorld(y), 4);
          }
        }

        const reset = { ...DEFAULT_CAMERA_STATE, ...interiorCornerScene.cameraPreset };
        const cameras = [
          reset,
          { ...reset, frontRiseMm: 33 },
          { ...reset, frontRiseMm: 33, frontSwingDeg: 3.6, focusDistanceMm: 38140 },
          { ...reset, frontRiseMm: 33, frontSwingDeg: -3.6, focusDistanceMm: 38140 },
        ];
        const observerOrigin = new THREE.Vector3(
          toWorld(geometry.observerCamera.position.x),
          toWorld(geometry.observerCamera.position.y),
          toWorld(geometry.observerCamera.position.z),
        );
        for (const target of geometry.focusTargets) {
          expect(observeFirstHit(observer, observerOrigin, target.worldPosition)).toBe(`${target.id}-artwork`);
          expect(observeFirstHit(rtt, observerOrigin, target.worldPosition)).toBe(`${target.id}-artwork`);
        }
        for (const camera of cameras) {
          const lens = deriveOpticsState(camera, interiorCornerScene).lensCenterWorld;
          const origin = new THREE.Vector3(toWorld(lens.x), toWorld(lens.y), toWorld(lens.z));
          for (const target of geometry.focusTargets) {
            expect(observeFirstHit(observer, origin, target.worldPosition)).toBe(`${target.id}-artwork`);
            expect(observeFirstHit(rtt, origin, target.worldPosition)).toBe(`${target.id}-artwork`);
          }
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

  it("preserves the authored canonical preview and detects an unsafe optical blocker for a fallback composition", () => {
    vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", "true");
    const canonical = createInteriorCornerGroup({ presentation: INTERIOR_CORNER_PRESENTATION });
    const seed = 35;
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
  }, 60_000);
});
