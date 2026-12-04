import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createObliqueTabletopStudioPlan,
  OBLIQUE_STUDIO_PROFILES,
  resolveStudioAssembly,
  validateStudioAssembly,
  validateStudioSpatialAssembly,
  resolveStudioSpatialAssembly,
  type StudioSpatialAssembly,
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
      [0, "ef7eca962985979dd3ac659a6e0176e490deb19fbf02f852aefd8bf2df4b17e1"],
      [1, "39c83ba97151cbca89b6287f79a48c29d024991c2fa559f815b4d9060ab6dc06"],
      [2, "6374e272d7061e266b8ae4eaa594dd31ec7a7139a605d91db3a4e67ad6b293b2"],
      [9, "d88ea4df30d959a76f11b8e366ee976e4e656ec5be41d875d3dcb50340febb8d"],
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
        expect(validateStudioAssembly(object, accepted, first.spatialAssemblies), `${seed}:${object.id}`).toEqual([]);
        const support = object.id.startsWith("studio/display-") ? "studio-display-wall" :
          object.regionId === "window-workspace" ? "studio-window-bench" : "studio-floor";
        expect(object.supportId).toBe(support);
        accepted.push(object);
      }
      const spatialAccepted: StudioSpatialAssembly[] = [];
      for (const assembly of first.spatialAssemblies) {
        expect(validateStudioSpatialAssembly(assembly, spatialAccepted, first.objects), `${seed}:${assembly.id}`).toEqual([]);
        spatialAccepted.push(assembly);
      }
      expect(first.spatialAssemblies).toHaveLength(first.profileId === "architecture-school" ? 10 : first.profileId === "contemporary-studio" ? 8 : 9);
      expect(first.spatialRegions.flatMap((region) => region.assemblyIds).sort()).toEqual(first.spatialAssemblies.map((assembly) => assembly.id).sort());
      expect(first.spatialRegions.every((region) => region.occupancy === region.assemblyIds.length)).toBe(true);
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
    expect(resolveStudioAssembly({ ...first, positionMm: { ...first.positionMm, x: -7500 } }, first, [], plan.spatialAssemblies).fallback?.action).toBe("authored-slot");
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
    const stripSpatialMaterials = (assemblies: typeof a.spatialAssemblies) => assemblies.map((assembly) => ({ ...assembly, materialRole: "ignored" }));
    expect(stripSpatialMaterials(a.spatialAssemblies)).toEqual(stripSpatialMaterials(b.spatialAssemblies));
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
    const guided = createObliqueTabletopStudioPlan();
    const safe = guided.objects[0]!;
    const invalid = { ...safe, positionMm: { ...safe.positionMm, x: 0 } };
    const result = resolveStudioAssembly(invalid, safe, [], guided.spatialAssemblies);
    expect(result.assembly).toEqual(safe);
    expect(result.fallback).toMatchObject({ objectId: safe.id, action: "authored-slot" });
    const blocked = resolveStudioAssembly(invalid, safe, [safe], guided.spatialAssemblies);
    expect(blocked.assembly).toBeNull();
    expect(blocked.fallback).toMatchObject({ objectId: safe.id, action: "omitted" });
    expect(validateStudioAssembly({ ...safe, positionMm: { ...safe.positionMm, x: 0, z: 13000 } })).toContain("outside-region-slot");
    expect(validateStudioAssembly({ ...safe, dimensionsMm: { ...safe.dimensionsMm, width: Number.NaN } })).toContain("non-finite-or-invalid-size");
  });

  it("selects profile-specific major supported spatial assemblies without changing seed identities", () => {
    const profiles = [
      [0, "architecture-school", "collaborative-critique"], [4, "architecture-school", "collaborative-critique"],
      [1, "model-making-workshop", "fabrication-stock"], [3, "model-making-workshop", "fabrication-stock"],
      [2, "contemporary-studio", "presentation-display"], [5, "contemporary-studio", "presentation-display"],
      [9, "traditional-drafting", "drawing-archive"], [15, "traditional-drafting", "drawing-archive"],
    ] as const;
    for (const [seed, profile, family] of profiles) {
      const plan = createObliqueTabletopStudioPlan(descriptor(seed));
      expect(plan.profileId).toBe(profile);
      expect(plan.spatialAssemblies.find((entry) => entry.id === "spatial/rear-feature")?.family).toBe(family);
      expect(plan.spatialAssemblies.find((entry) => entry.id === "spatial/rear-feature")?.supportId).toBe("studio-floor");
    }
    const guided = createObliqueTabletopStudioPlan();
    expect(guided.spatialAssemblies.find((entry) => entry.id === "spatial/rear-feature")?.family).toBe("guided-studio");
    expect(guided.fallbacks).toEqual([]);
  });

  it("rejects unsafe rear, seat, wall and activity placements and resolves bounded fallback", () => {
    const plan = createObliqueTabletopStudioPlan(descriptor(0));
    const rear = plan.spatialAssemblies.find((entry) => entry.id === "spatial/rear-feature")!;
    const invalid = { ...rear, positionMm: { ...rear.positionMm, z: 12000 } };
    expect(validateStudioSpatialAssembly(invalid)).toContain("outside-rear-feature-zone");
    expect(validateStudioSpatialAssembly(invalid)).toContain("central-and-window-clearance");
    expect(validateStudioSpatialAssembly({ ...rear, positionMm: { ...rear.positionMm, y: rear.positionMm.y + 20 } })).toContain("floor-support");
    expect(resolveStudioSpatialAssembly(invalid, rear).fallback?.action).toBe("authored-slot");
    expect(resolveStudioSpatialAssembly(invalid, rear, [rear]).fallback?.action).toBe("omitted");
    const wall = plan.spatialAssemblies.find((entry) => entry.id === "spatial/rear-project-wall")!;
    expect(validateStudioSpatialAssembly({ ...wall, positionMm: { ...wall.positionMm, z: wall.positionMm.z - 4 } })).toContain("display-wall-support");
    const activity = plan.spatialAssemblies.find((entry) => entry.id === "spatial/window-activity-0")!;
    expect(validateStudioSpatialAssembly({ ...activity, positionMm: { ...activity.positionMm, y: activity.positionMm.y + 2 } })).toContain("window-bench-support");
    expect(validateStudioSpatialAssembly(activity, [activity])).toContain(`overlap:${activity.id}`);
  });

  it("keeps school objects on two physically separate desks and rejects the unsupported circulation gap", () => {
    const school = createObliqueTabletopStudioPlan(descriptor(0));
    const desks = school.spatialAssemblies.filter((entry) => entry.family === "school-desk");
    expect(desks.map((desk) => [desk.positionMm.z, desk.dimensionsMm.depth])).toEqual([[6855, 1490], [9045, 1490]]);
    expect(school.omissions).toEqual([{ objectId: "studio/window-middle", reason: "circulation gap between school desks" }]);
    expect(school.objects.some((entry) => entry.id === "studio/window-middle")).toBe(false);
    const props = school.objects.filter((entry) => entry.supportId === "studio-window-bench");
    expect(props.map((entry) => entry.supportAssemblyId)).toEqual(["spatial/window-workstation-0", "spatial/window-workstation-1"]);
    for (const prop of props) expect(validateStudioAssembly(prop, [], desks)).toEqual([]);
    const invalidGapProp = { ...props[0]!, id: "studio/window-middle", positionMm: { ...props[0]!.positionMm, z: 7950 } };
    expect(validateStudioAssembly(invalidGapProp, [], desks)).toContain("workstation-support");
    expect(resolveStudioAssembly(invalidGapProp, props[0]!, [], desks).fallback?.action).toBe("authored-slot");
    const seats = school.spatialAssemblies.filter((entry) => entry.family === "school-chair");
    expect(seats.map((seat) => [seat.positionMm.x, seat.positionMm.z, seat.associatedWorkstationId])).toEqual([
      [-7440, 7300, "spatial/window-workstation-0"], [-7440, 8600, "spatial/window-workstation-1"],
    ]);
  });

  it("represents profile workstations and limits intentional nested-envelope exceptions", () => {
    const workshop = createObliqueTabletopStudioPlan(descriptor(1));
    const cart = workshop.spatialAssemblies.find((entry) => entry.family === "fabrication-cart")!;
    expect(cart.positionMm).toEqual({ x: -7000, y: -1525, z: 6700 });
    expect(validateStudioSpatialAssembly({ ...cart, positionMm: { ...cart.positionMm, x: -6800 } })).toContain("central-and-window-clearance");
    const traditional = createObliqueTabletopStudioPlan(descriptor(9));
    expect(traditional.spatialAssemblies.filter((entry) => entry.family === "window-flatfile")).toHaveLength(3);
    expect(traditional.spatialAssemblies.find((entry) => entry.id === "spatial/window-seat-0")?.positionMm.z).toBe(9950);
    const desktop = traditional.spatialAssemblies.find((entry) => entry.id === "spatial/window-workstation-0")!;
    const cabinet = traditional.spatialAssemblies.find((entry) => entry.id === "spatial/window-storage-0")!;
    expect(validateStudioSpatialAssembly(cabinet, [desktop])).not.toContain(`overlap:${desktop.id}`);
    const unassociated = { ...cabinet, associatedWorkstationId: "spatial/window-workstation-99" };
    expect(validateStudioSpatialAssembly(unassociated, [desktop])).toContain(`overlap:${desktop.id}`);
    const bogus = { ...cabinet, id: "spatial/rear-feature", associatedWorkstationId: desktop.id };
    expect(validateStudioSpatialAssembly(bogus, [desktop])).toContain(`overlap:${desktop.id}`);
  });

  it("rejects an unrelated scene identity or unsupported scene-specific schema", () => {
    const valid = descriptor(1);
    expect(() => createObliqueTabletopStudioPlan({ ...valid, identity: { ...valid.identity, sceneId: "table-tilt" } })).toThrow(RangeError);
    expect(() => createObliqueTabletopStudioPlan({ ...valid, identity: { ...valid.identity, schemaVersion: 2 } })).toThrow(RangeError);
  });
});
