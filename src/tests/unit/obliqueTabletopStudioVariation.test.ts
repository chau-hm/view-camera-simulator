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
      [0, "1975ed6ec2ee70bcc9ead3d26ea82e9c763b1431c9f3021b19d71d8f1b37fd43"],
      [1, "82d07a6f6f48855811bc804311c9c7f09b3cf086d929f5bb40a9758aada27dec"],
      [2, "f8c33e993563606c5f58df48066f16235fd3ba025bf6cdaa1644bafcd38be92c"],
      [9, "2899beeebb62d6de4173358362b738a0424b86f415fccd344a73424c513d4076"],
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
        expect(object.supportId).toBe(object.regionId === "window-workspace" ? "studio-window-bench" : "studio-floor");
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

  it("curates three distinct bench groups with stable support and detects unsafe placements", () => {
    const plan = createObliqueTabletopStudioPlan();
    const groups = plan.objects.filter((object) => object.regionId === "window-workspace");
    expect(groups.map((group) => group.family)).toEqual(["plan-rolls", "sample-tray", "work-model"]);
    expect(plan.regions.find((region) => region.id === "window-workspace")?.objectIds).toEqual(groups.map((group) => group.id));
    expect(groups.every((group) => group.supportId === "studio-window-bench")).toBe(true);
    const first = groups[0]!;
    expect(validateStudioAssembly({ ...first, positionMm: { ...first.positionMm, y: first.positionMm.y + 2 } })).toContain("window-bench-support");
    expect(validateStudioAssembly({ ...first, positionMm: { ...first.positionMm, x: -7500 } })).toContain("outside-region-slot");
    expect(validateStudioAssembly({ ...first, dimensionsMm: { ...first.dimensionsMm, height: 500 }, positionMm: { ...first.positionMm, y: -800 } })).toContain("window-light-clearance");
    expect(resolveStudioAssembly({ ...first, positionMm: { ...first.positionMm, x: -7500 } }, first).fallback?.action).toBe("authored-slot");
    expect(validateStudioAssembly(first, [first])).toContain(`overlap:${first.id}`);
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
