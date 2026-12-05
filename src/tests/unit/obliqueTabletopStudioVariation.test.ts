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
      [0, "f51036cd23c1e256e79255fee646d5ad613d56750031b770f429ef37e7b1b9d0"],
      [1, "8028ba45098ac860914653c79f4b56ff708668a10f1e5cee8a8c9ec2a12de2e3"],
      [2, "e15ec5676e6712072f11b26cd47d2feff4e0608c89781342f248b7e2d7ee51e8"],
      [9, "5ca76162375f2ce5305bec0a2ec364b95e8bcfba765c0b4d654e02eac0b937ea"],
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
        const support = object.id.startsWith("studio/display-") ? "studio-display-wall" :
          object.regionId === "window-workspace" ? "studio-window-bench" : "studio-floor";
        expect(object.supportId).toBe(support);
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

  it("mounts distinct project studies on the display wall with bounded, stable support", () => {
    const plans = [0, 1, 2, 9].map((seed) => createObliqueTabletopStudioPlan(descriptor(seed)));
    const families = new Set<string>();
    for (const plan of [createObliqueTabletopStudioPlan(), ...plans]) {
      const panels = plan.objects.filter((object) => object.supportId === "studio-display-wall");
      expect(panels).toHaveLength(2);
      expect(panels.map((panel) => panel.id)).toEqual(["studio/display-left", "studio/display-right"]);
      expect(plan.regions.find((region) => region.id === "project-display")?.objectIds).toEqual(expect.arrayContaining(panels.map((panel) => panel.id)));
      expect(panels.map((panel) => panel.positionMm)).toEqual([
        { x: -6500, y: 1075, z: 13650 }, { x: -4500, y: 1075, z: 13650 },
      ]);
      for (const panel of panels) {
        families.add(panel.family);
        expect(validateStudioAssembly(panel)).toEqual([]);
        expect(validateStudioAssembly({ ...panel, positionMm: { ...panel.positionMm, z: 13640 } })).toContain("display-wall-support");
        expect(validateStudioAssembly({ ...panel, positionMm: { ...panel.positionMm, x: 0 } })).toContain("outside-wall-slot");
        expect(resolveStudioAssembly({ ...panel, positionMm: { ...panel.positionMm, z: 13640 } }, panel).fallback?.action).toBe("authored-slot");
        expect(validateStudioAssembly(panel, [panel])).toContain(`overlap:${panel.id}`);
      }
    }
    expect([...families].sort()).toEqual(["archive-display", "material-grid", "presentation-board", "study-wall"]);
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

  it("keeps unrelated objects stable when the wall-order stream changes", () => {
    const original = descriptor(284719);
    const altered: SceneVariationDescriptor = {
      ...original,
      createRandomStream: (domain, id) => domain === "layout" && id === "studio/region/project-display/wall-order"
        ? createSeededRandomStream(123)
        : original.createRandomStream(domain, id),
    };
    const originalPlan = createObliqueTabletopStudioPlan(original);
    const alteredPlan = createObliqueTabletopStudioPlan(altered);
    const unrelated = (objects: typeof originalPlan.objects) => objects.filter((object) => object.supportId !== "studio-display-wall");
    expect(alteredPlan.profileId).toBe(originalPlan.profileId);
    expect(unrelated(alteredPlan.objects)).toEqual(unrelated(originalPlan.objects));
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
