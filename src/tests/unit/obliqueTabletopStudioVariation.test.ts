import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createObliqueTabletopStudioPlan,
  OBLIQUE_STUDIO_PROFILES,
  resolveStudioAssembly,
  validateStudioAssembly,
  type StudioAssembly,
} from "../../scenes/obliqueTabletopStudioVariation";
import { createSceneVariantIdentity, createSeededRandomStream, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";
import type { SceneVariationDescriptor } from "../../types/sceneVariation";

const scene = { id: "oblique-tabletop", sceneVariation: { enabled: true, schemaVersion: 1 } } as const;
const descriptor = (seed: number): SceneVariationDescriptor => {
  const value = resolveSceneVariationDescriptor(scene, createSceneVariantIdentity(scene.id, seed, 1));
  if (!value) throw new Error("Expected descriptor");
  return value;
};

describe("Oblique Tabletop studio curation", () => {
  it("pins representative schema-v1 plan signatures", () => {
    const signatures = [
      [0, "a630d7e86a7e5eba5fea743bbff53cb9dcd0a72b97b410bd929eafd30aa36947"],
      [1, "59b49374312f3e0cf17d641a054f97fc870e8df13b804ed549a7f20e4af0ca8c"],
      [2, "7d40c5e91ccb2d742d25afd873e2697ad7bb668226fb11ac806815a0cd39e838"],
      [9, "f2a3e85249c855405948fefff4a354c46027fc81e07274c81f2336c6b062fdfd"],
    ] as const;
    for (const [seed, expected] of signatures) {
      const encoded = JSON.stringify(createObliqueTabletopStudioPlan(descriptor(seed)));
      expect(createHash("sha256").update(encoded).digest("hex")).toBe(expected);
    }
  });

  it("keeps an authored guided plan separate from seeded identities", () => {
    const guided = createObliqueTabletopStudioPlan();
    expect(guided.profileId).toBe("guided");
    expect(guided).toEqual(createObliqueTabletopStudioPlan());
    expect(guided.objects.length).toBeGreaterThan(0);
    expect(guided.fallbacks).toEqual([]);
  });

  it("replays boundary seeds and discovers all four meaningfully different scene identities", () => {
    const profiles = new Map<string, Set<string>>();
    for (const seed of [0, 1, 284719, 0xffff_ffff, ...Array.from({ length: 512 }, (_, index) => index)]) {
      const first = createObliqueTabletopStudioPlan(descriptor(seed));
      expect(first).toEqual(createObliqueTabletopStudioPlan(descriptor(seed)));
      expect(first.profileId).not.toBe("guided");
      expect(first.fallbacks).toEqual([]);
      expect(new Set(first.objects.map(({ id }) => id)).size).toBe(first.objects.length);
      const accepted: StudioAssembly[] = [];
      for (const object of first.objects) {
        expect(validateStudioAssembly(object, accepted), `${seed}:${object.id}`).toEqual([]);
        expect(object.supportId).toBe("studio-floor");
        accepted.push(object);
      }
      const signature = first.objects.map(({ regionId, family }) => `${regionId}:${family}`).join("|");
      const signatures = profiles.get(first.profileId) ?? new Set<string>();
      signatures.add(signature);
      profiles.set(first.profileId, signatures);
    }
    expect([...profiles.keys()].sort()).toEqual([...OBLIQUE_STUDIO_PROFILES].sort());
    expect(new Set([...profiles.values()].map((signatures) => [...signatures][0])).size).toBe(4);
  });

  it("does not perturb placement or profile when material draws change", () => {
    const original = descriptor(284719);
    const altered: SceneVariationDescriptor = {
      ...original,
      createRandomStream: (domain, id) => domain === "materials" ? createSeededRandomStream(123) : original.createRandomStream(domain, id),
    };
    const a = createObliqueTabletopStudioPlan(original);
    const b = createObliqueTabletopStudioPlan(altered);
    expect(a.profileId).toBe(b.profileId);
    const stripMaterials = (objects: typeof a.objects) => objects.map((object) => ({ ...object, materialRole: "ignored" }));
    expect(stripMaterials(a.objects)).toEqual(stripMaterials(b.objects));
  });

  it("uses a valid local fallback and reports omission when both placements are unsafe", () => {
    const safe = createObliqueTabletopStudioPlan().objects[0]!;
    const invalid = { ...safe, positionMm: { ...safe.positionMm, x: 0 } };
    const result = resolveStudioAssembly(invalid, safe);
    expect(result.assembly).toEqual(safe);
    expect(result.fallback).toMatchObject({ objectId: safe.id, action: "authored-slot" });
    const blocked = resolveStudioAssembly(invalid, safe, [safe]);
    expect(blocked.assembly).toBeNull();
    expect(blocked.fallback).toMatchObject({ objectId: safe.id, action: "omitted" });
    expect(validateStudioAssembly({ ...safe, positionMm: { ...safe.positionMm, x: 0, z: 13000 } })).toContain("outside-region-slot");
    expect(validateStudioAssembly({ ...safe, dimensionsMm: { ...safe.dimensionsMm, width: Number.NaN } })).toContain("non-finite-or-invalid-size");
  });

  it("rejects an unrelated scene identity or unsupported scene-specific schema", () => {
    const valid = descriptor(1);
    expect(() => createObliqueTabletopStudioPlan({ ...valid, identity: { ...valid.identity, sceneId: "table-tilt" } })).toThrow(RangeError);
    expect(() => createObliqueTabletopStudioPlan({ ...valid, identity: { ...valid.identity, schemaVersion: 2 } })).toThrow(RangeError);
  });
});
