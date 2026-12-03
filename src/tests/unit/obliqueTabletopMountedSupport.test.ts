import * as THREE from "three";
import { expect, test } from "vitest";
import { OBLIQUE_TABLETOP_ASSET_KEY, createRegisteredSceneAsset, disposeRegisteredSceneAsset } from "../../render/assets/sceneAssetRegistry";
import { OBLIQUE_TABLETOP_PRESENTATION } from "../../scenes/presentation/obliqueTabletop";
import { addStudioVariationFurnishings } from "../../render/oblique-tabletop/StudioVariationFurnishings";
import { createObliqueTabletopStudioPlan } from "../../scenes/obliqueTabletopStudioVariation";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";

const tolerance = 0.0001; // 0.1 mm in world metres
const boxOf = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object);
const part = (assembly: THREE.Object3D, name: string): THREE.Object3D => {
  const object = assembly.getObjectByName(name);
  if (!object) throw new Error(`Missing physical part ${name}`);
  return object;
};
const isOnSurface = (upper: THREE.Box3, lower: THREE.Box3) =>
  Math.abs(upper.min.y - lower.max.y) <= tolerance &&
  upper.min.x >= lower.min.x - tolerance && upper.max.x <= lower.max.x + tolerance &&
  upper.min.z >= lower.min.z - tolerance && upper.max.z <= lower.max.z + tolerance;
const isOnFloor = (support: THREE.Box3) => Math.abs(support.min.y - (-2.05)) <= tolerance;

const makePlan = (seed: number) => {
  const scene = { id: "oblique-tabletop", sceneVariation: { enabled: true, schemaVersion: 1 } } as const;
  const descriptor = resolveSceneVariationDescriptor(scene, createSceneVariantIdentity(scene.id, seed, 1));
  if (!descriptor) throw new Error("Expected descriptor");
  return createObliqueTabletopStudioPlan(descriptor);
};

test("mounted cabinet, shelf contents and drawing rolls make real supported contacts", () => {
  let cabinets = 0, books = 0, racks = 0;
  for (const seed of [0, 1, 2, 3, 4, 9, 12, 19]) {
    const root = new THREE.Group();
    addStudioVariationFurnishings(root, makePlan(seed));
    root.updateMatrixWorld(true);
    root.traverse((assembly) => {
      const item = assembly.userData.studioAssembly;
      if (!item) return;
      if (item.family === "archive-cabinet") {
        const plinth = part(assembly, "studio-archive-plinth");
        const body = part(assembly, "studio-archive-body");
        expect(isOnFloor(boxOf(plinth)), `${seed}: plinth reaches floor`).toBe(true);
        const support = boxOf(plinth), cabinet = boxOf(body);
        expect(Math.abs(cabinet.min.y - support.max.y)).toBeLessThan(tolerance);
        expect(support.min.x).toBeGreaterThanOrEqual(cabinet.min.x - tolerance);
        expect(support.max.x).toBeLessThanOrEqual(cabinet.max.x + tolerance);
        expect(support.min.z).toBeGreaterThanOrEqual(cabinet.min.z - tolerance);
        expect(support.max.z).toBeLessThanOrEqual(cabinet.max.z + tolerance);
        // The reviewed defect left a 20 mm gap; the same floor check rejects it.
        plinth.position.y += 0.02;
        root.updateMatrixWorld(true);
        expect(isOnFloor(boxOf(plinth))).toBe(false);
        plinth.position.y -= 0.02;
        root.updateMatrixWorld(true);
        cabinets++;
      }
      if (item.family === "bookcase" || item.family === "material-library") {
        const shelf = boxOf(part(assembly, "studio-reference-shelf"));
        expect(isOnSurface(boxOf(part(assembly, "studio-reference-book-block")), shelf)).toBe(true);
        expect(isOnSurface(boxOf(part(assembly, "studio-reference-book-spine")), shelf)).toBe(true);
        books++;
      }
      if (item.family === "drawing-rack") {
        const base = boxOf(part(assembly, "studio-drawing-rack-base"));
        expect(isOnFloor(base)).toBe(true);
        expect(isOnSurface(boxOf(part(assembly, "studio-drawing-rack-roll")), base)).toBe(true);
        racks++;
      }
    });
    root.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
      }
    });
  }
  expect(cabinets).toBeGreaterThan(0);
  expect(books).toBeGreaterThan(0);
  expect(racks).toBeGreaterThan(0);
});

// Probe the actual bottom faces, not the consolidated storage group's envelope.
test("both window-bench storage pedestals bear on the floor", () => {
  const root = createRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, { presentation: OBLIQUE_TABLETOP_PRESENTATION });
  try {
    root.updateMatrixWorld(true);
    const storage = part(root, "oblique-tabletop-window-bench-storage");
    for (const z of [6980, 8920]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(-8.085, -2.06, z / 1000), new THREE.Vector3(0, 1, 0), 0, 0.02);
      const hits = ray.intersectObject(storage, true);
      expect(hits.length, `storage pedestal at ${z} mm`).toBeGreaterThan(0);
      expect(hits[0]!.point.y).toBeCloseTo(-2.05, 4);
    }
  } finally {
    disposeRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, root);
  }
});

test("mounted project paper meets its backing and the backing meets the actual display wall", () => {
  const root = createRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, { presentation: OBLIQUE_TABLETOP_PRESENTATION });
  try {
    root.updateMatrixWorld(true);
    const wall = boxOf(part(root, "oblique-tabletop-drawing-display-wall"));
    let checked = 0;
    root.traverse((assembly) => {
      const item = assembly.userData.studioAssembly;
      if (item?.supportId !== "studio-display-wall") return;
      // The backing and paper are distinct, unmerged box meshes. Identify the
      // actual construction parts by their dimensional roles, not group bounds.
      const findBox = (widthMm: number, depthMm: number) => assembly.children.find((child) => {
        if (!(child instanceof THREE.Mesh) || !(child.geometry instanceof THREE.BoxGeometry)) return false;
        const parameters = child.geometry.parameters;
        return Math.abs(parameters.width - widthMm / 1000) < tolerance &&
          Math.abs(parameters.depth - depthMm / 1000) < tolerance;
      });
      const backing = findBox(item.dimensionsMm.width, 34);
      const paper = findBox(item.dimensionsMm.width - 75, 6);
      expect(backing, `${item.id}: backing mesh`).toBeDefined();
      expect(paper, `${item.id}: paper mesh`).toBeDefined();
      if (!backing || !paper) throw new Error("Missing display construction");
      const touchesBacking = () => Math.abs(boxOf(paper).max.z - boxOf(backing).min.z) <= tolerance;
      expect(touchesBacking(), `${item.id}: paper/backing contact`).toBe(true);
      expect(Math.abs(boxOf(backing).max.z - wall.min.z), `${item.id}: backing/wall contact`).toBeLessThan(tolerance);
      paper.position.z -= 0.004;
      root.updateMatrixWorld(true);
      expect(touchesBacking(), `${item.id}: 4 mm gap witness`).toBe(false);
      paper.position.z += 0.004;
      root.updateMatrixWorld(true);
      checked++;
    });
    expect(checked).toBe(2);
  } finally {
    disposeRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, root);
  }
});

test("profile work groups bear on the actual bench and project backings contact the wall", () => {
  const scene = { id: "oblique-tabletop", sceneVariation: { enabled: true, schemaVersion: 1 } } as const;
  const seen = new Set<string>();
  for (const seed of [null, 0, 1, 2, 9]) {
    const descriptor = seed === null ? undefined : resolveSceneVariationDescriptor(scene, createSceneVariantIdentity(scene.id, seed, 1)) ?? undefined;
    if (seed !== null && !descriptor) throw new Error("Expected descriptor");
    const profile = createObliqueTabletopStudioPlan(descriptor).profileId;
    seen.add(profile);
    const root = createRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, { presentation: OBLIQUE_TABLETOP_PRESENTATION, variationDescriptor: descriptor });
    try {
      root.updateMatrixWorld(true);
      const bench = boxOf(part(root, "oblique-tabletop-window-bench-top"));
      const work = part(root, "oblique-tabletop-window-work-groups");
      const planned = work.children.filter((child) => child.userData.studioAssembly?.supportId === "studio-window-bench");
      expect(planned).toHaveLength(3);
      const activities = part(root, "oblique-tabletop-window-bench-activities");
      expect(activities.children).toHaveLength(2);
      for (const activity of activities.children) {
        const bounds = boxOf(activity);
        expect(bounds.min.x).toBeGreaterThanOrEqual(bench.min.x - tolerance);
        expect(bounds.max.x).toBeLessThanOrEqual(bench.max.x + tolerance);
        expect(bounds.min.z).toBeGreaterThanOrEqual(bench.min.z - tolerance);
        expect(bounds.max.z).toBeLessThanOrEqual(bench.max.z + tolerance);
        const center = bounds.getCenter(new THREE.Vector3());
        const ray = new THREE.Raycaster(new THREE.Vector3(center.x, bench.max.y - 0.01, center.z), new THREE.Vector3(0, 1, 0), 0, 0.02);
        const hits = ray.intersectObject(activity, true);
        expect(hits.length, `${profile}: actual base mesh`).toBeGreaterThan(0);
        expect(hits[0]!.point.y).toBeCloseTo(bench.max.y, 4);
        for (const adjacent of planned) {
          expect(bounds.clone().expandByScalar(-tolerance).intersectsBox(boxOf(adjacent)), `${profile}: activity intersects ${adjacent.name}`).toBe(false);
        }
      }
      const wall = boxOf(part(root, "oblique-tabletop-drawing-display-wall"));
      const projects = part(root, "oblique-tabletop-rear-project-wall");
      const xPositions = profile === "traditional-drafting" ? [-1.51, -0.5, 0.51, 1.52]
        : profile === "contemporary-studio" ? [-1.01, 0.95]
          : profile === "model-making-workshop" ? [-1, 0, 1]
            : [-1.34, 0.015, 1.37];
      for (const x of xPositions) {
        const ray = new THREE.Raycaster(new THREE.Vector3(x, 0.28, wall.min.z + 0.01), new THREE.Vector3(0, 0, -1), 0, 0.02);
        const hits = ray.intersectObject(projects, true);
        expect(hits.length, `${profile}: backing at ${x}`).toBeGreaterThan(0);
        expect(hits[0]!.point.z).toBeCloseTo(wall.min.z, 4);
      }
    } finally {
      disposeRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, root);
    }
  }
  expect([...seen].sort()).toEqual(["architecture-school", "contemporary-studio", "guided", "model-making-workshop", "traditional-drafting"]);
});

test("school seating has two grounded, separate chairs clear of the window storage", () => {
  const scene = { id: "oblique-tabletop", sceneVariation: { enabled: true, schemaVersion: 1 } } as const;
  const descriptor = resolveSceneVariationDescriptor(scene, createSceneVariantIdentity(scene.id, 0, 1));
  if (!descriptor) throw new Error("Expected descriptor");
  expect(createObliqueTabletopStudioPlan(descriptor).profileId).toBe("architecture-school");
  const root = createRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, { presentation: OBLIQUE_TABLETOP_PRESENTATION, variationDescriptor: descriptor });
  try {
    root.updateMatrixWorld(true);
    const seating = part(root, "oblique-tabletop-window-seating");
    const storage = part(root, "oblique-tabletop-window-bench-storage");
    // Inspect actual mesh vertices on each side of the midpoint because each
    // material has been consolidated across the pair of physical assemblies.
    const sideBounds = (group: THREE.Object3D, low: boolean) => {
      const result = new THREE.Box3();
      group.traverse((mesh) => {
        if (!(mesh instanceof THREE.Mesh)) return;
        const positions = mesh.geometry.getAttribute("position");
        const vertex = new THREE.Vector3();
        for (let i = 0; i < positions.count; i++) {
          vertex.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
          if ((vertex.z < 7.95) === low) result.expandByPoint(vertex);
        }
      });
      return result;
    };
    const chairs = [sideBounds(seating, true), sideBounds(seating, false)];
    const pedestals = [sideBounds(storage, true), sideBounds(storage, false)];
    for (const chair of chairs) {
      expect(chair.isEmpty()).toBe(false);
      expect(isOnFloor(chair)).toBe(true);
      for (const pedestal of pedestals) expect(chair.intersectsBox(pedestal)).toBe(false);
    }
    expect(chairs[0].intersectsBox(chairs[1])).toBe(false);
    for (const z of [7.635, 8.265]) {
      const base = new THREE.Raycaster(new THREE.Vector3(-7.535, -2.06, z), new THREE.Vector3(0, 1, 0), 0, 0.02).intersectObject(seating, true);
      expect(base.length).toBeGreaterThan(0);
      expect(base[0]!.point.y).toBeCloseTo(-2.05, 4);
      // Probe actual meeting faces at a back upright, within the circular seat.
      const upright = new THREE.Raycaster(new THREE.Vector3(-7.39, -1.381, z + 0.125), new THREE.Vector3(0, 1, 0), 0, 0.01).intersectObject(seating, true);
      const seat = new THREE.Raycaster(new THREE.Vector3(-7.39, -1.371, z + 0.125), new THREE.Vector3(0, -1, 0), 0, 0.01).intersectObject(seating, true);
      expect(upright.length).toBeGreaterThan(0);
      expect(seat.length).toBeGreaterThan(0);
      expect(upright[0]!.point.y).toBeCloseTo(seat[0]!.point.y, 4);
    }
  } finally {
    disposeRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, root);
  }
});
