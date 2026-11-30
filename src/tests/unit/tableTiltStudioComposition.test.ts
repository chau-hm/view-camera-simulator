import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  createRegisteredSceneAsset,
  disposeRegisteredSceneAsset,
  TABLE_TILT_ASSET_KEY,
} from "../../render/assets/sceneAssetRegistry";
import { resolveTableTiltComposition } from "../../render/table-tilt/TableTiltStudioComposition";
import { tableTiltScene } from "../../scenes/definitions/table-tilt";
import { TABLE_TILT_PRESENTATION } from "../../scenes/presentation/tableTilt";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";
import geometry from "../../scenes/tableTiltGeometry";

const historicalSeeds = [0, 1, 284719, 0xffff_ffff, 3992625827] as const;
const profileNames = [
  "editorial-still-life",
  "photographers-archive",
  "material-atelier",
  "art-editorial",
] as const;

function descriptorFor(seed: number) {
  const descriptor = resolveSceneVariationDescriptor(
    tableTiltScene, createSceneVariantIdentity(tableTiltScene.id, seed, 1),
  );
  if (!descriptor) throw new Error(`Missing schema-v1 descriptor for seed ${seed}`);
  return descriptor;
}

function representativeSeeds() {
  const found = new Map<string, number>();
  for (const seed of [...historicalSeeds, ...Array.from({ length: 128 }, (_, index) => index)]) {
    const profile = resolveTableTiltComposition(descriptorFor(seed))!.profile;
    if (!found.has(profile)) found.set(profile, seed);
  }
  return found;
}

const representatives = representativeSeeds();
const cases = [...new Set([...historicalSeeds, ...representatives.values()])];

function mounted(seed: number) {
  const variationDescriptor = descriptorFor(seed);
  const subject = createRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, {
    presentation: TABLE_TILT_PRESENTATION,
    variationDescriptor,
  });
  subject.updateMatrixWorld(true);
  return subject;
}

function bounds(object: THREE.Object3D) {
  return new THREE.Box3().setFromObject(object, true);
}

function actualDecorations(subject: THREE.Group) {
  const context = subject.getObjectByName("table-tilt-context-structure");
  if (!context) throw new Error("Missing mounted tabletop context");
  return context.children.filter(child => child.name.startsWith("table-tilt-editorial-"));
}

describe("Table Tilt seeded studio composition", () => {
  it("keeps Guided authored and deterministically covers every curated profile", () => {
    expect(resolveTableTiltComposition()).toBeUndefined();
    expect([...representatives.keys()].sort()).toEqual([...profileNames].sort());
    for (const seed of cases) {
      const first = resolveTableTiltComposition(descriptorFor(seed));
      const replay = resolveTableTiltComposition(descriptorFor(seed));
      expect(replay).toEqual(first);
    }
  });

  it("keeps each region independent when a different near-region stream is substituted", () => {
    const base = descriptorFor(284719);
    const original = resolveTableTiltComposition(base)!;
    const alternateSeed = Array.from({ length: 128 }, (_, seed) => seed).find(seed =>
      resolveTableTiltComposition(descriptorFor(seed))!.near.proof !== original.near.proof,
    );
    if (alternateSeed === undefined) throw new Error("Expected a distinct near-region draw");
    const alternate = descriptorFor(alternateSeed);
    const perturbed = {
      ...base,
      createRandomStream: (domain: Parameters<typeof base.createRandomStream>[0], role: string) =>
        (role === "table-tilt/curation/v1/near" ? alternate : base).createRandomStream(domain, role),
    };
    const changed = resolveTableTiltComposition(perturbed)!;
    expect(changed.near.proof).not.toEqual(original.near.proof);
    expect(changed.profile).toEqual(original.profile);
    expect(changed.middle).toEqual(original.middle);
    expect(changed.far).toEqual(original.far);
    expect(changed.archive).toEqual(original.archive);
  });

  it.each(cases)("places actual decorative group inventory on the worktable for seed %s", seed => {
    const subject = mounted(seed);
    try {
      const tabletop = subject.getObjectByName("table-tilt-tabletop");
      if (!tabletop) throw new Error("Missing tabletop");
      const tableBounds = bounds(tabletop);
      const groups = actualDecorations(subject);
      expect(groups.length).toBeGreaterThan(0);
      expect(new Set(groups.map(group => group.name)).size).toBe(groups.length);
      const placements = groups.map(group => ({ group, box: bounds(group) }));
      const protectedBounds = geometry.subjects.map(target => {
        const anchor = subject.getObjectByName(target.semanticName + "-anchor");
        if (!anchor) throw new Error(`Missing diagnostic ${target.id}`);
        return bounds(anchor);
      });
      const archiveTop = subject.getObjectByName("table-tilt-studio-sideboard-top");
      const archiveDisplay = subject.getObjectByName("table-tilt-studio-archive-display");
      if (!archiveTop || !archiveDisplay) throw new Error("Missing archive display support");
      const cabinet = bounds(archiveTop);
      const fixtures = archiveDisplay.children.map(fixture => ({ fixture, box: bounds(fixture) }));
      for (const [index, { fixture, box }] of fixtures.entries()) {
        expect(box.isEmpty(), fixture.name).toBe(false);
        expect(box.min.y, fixture.name).toBeCloseTo(cabinet.max.y, 6);
        expect(box.min.x, fixture.name).toBeGreaterThan(cabinet.min.x);
        expect(box.max.x, fixture.name).toBeLessThan(cabinet.max.x);
        expect(box.min.z, fixture.name).toBeGreaterThan(cabinet.min.z);
        expect(box.max.z, fixture.name).toBeLessThan(cabinet.max.z);
        for (const earlier of fixtures.slice(0, index)) {
          expect(box.intersectsBox(earlier.box), `${fixture.name} against ${earlier.fixture.name}`).toBe(false);
        }
      }
      for (const [index, { group, box }] of placements.entries()) {
        expect(box.isEmpty(), group.name).toBe(false);
        expect(box.min.x, group.name).toBeGreaterThanOrEqual(tableBounds.min.x);
        expect(box.max.x, group.name).toBeLessThanOrEqual(tableBounds.max.x);
        expect(box.min.z, group.name).toBeGreaterThanOrEqual(tableBounds.min.z);
        expect(box.max.z, group.name).toBeLessThanOrEqual(tableBounds.max.z);
        const world = group.getWorldPosition(new THREE.Vector3());
        const [contact] = new THREE.Raycaster(
          new THREE.Vector3(world.x, tableBounds.max.y + 0.1, world.z),
          new THREE.Vector3(0, -1, 0),
        ).intersectObject(tabletop);
        expect(contact?.point.y, group.name).toBeCloseTo(box.min.y, 6);
        for (const protectedBox of protectedBounds) {
          expect(box.intersectsBox(protectedBox), `${group.name} against diagnostic`).toBe(false);
        }
        for (const earlier of placements.slice(0, index)) {
          expect(box.intersectsBox(earlier.box), `${group.name} against ${earlier.group.name}`).toBe(false);
        }
      }
    } finally {
      disposeRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, subject);
    }
  });

  it("replays distinct mounted regional arrangements for independently resolved descriptors", () => {
    const signatures = new Set<string>();
    for (const seed of representatives.values()) {
      const first = mounted(seed);
      const second = mounted(seed);
      try {
        const signature = (root: THREE.Group) => actualDecorations(root).map(group => ({
          name: group.name,
          bounds: [bounds(group).min.toArray(), bounds(group).max.toArray()],
          children: group.children.map(child => child.name),
        }));
        const firstSignature = signature(first);
        expect(signature(second)).toEqual(firstSignature);
        signatures.add(JSON.stringify(firstSignature));
      } finally {
        disposeRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, first);
        disposeRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, second);
      }
    }
    expect(signatures.size).toBe(profileNames.length);
  });
});
