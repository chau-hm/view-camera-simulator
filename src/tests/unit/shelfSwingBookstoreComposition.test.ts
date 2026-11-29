import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { disposeShelfSwingGroup } from "../../render/ShelfSwingSubjectFactory";
import { addBookstoreContents, type BookstorePlacementObserver } from "../../render/shelf-swing/BookstoreBooks";
import { getBookstoreProfileId } from "../../render/shelf-swing/BookstoreComposition";
import { getBookstoreLibrary, libraryBoardMm, libraryDepthMm, librarySteelMm } from "../../render/shelf-swing/BookstoreLayout";
import { WORLD_SCALE } from "../../render/rttUtils";
import { shelfSwingScene } from "../../scenes/definitions/shelf-swing";
import { SHELF_SWING_PRESENTATION } from "../../scenes/presentation/shelfSwing";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";

const epsilon = 0.002;
const historicalCases = [
  [1, 0, "periodicals"],
  [1, 284719, "contemporary-design"],
  [1, 0xffff_ffff, "photography-collection"],
  [2, 0, "photography-collection"],
  [2, 1, "periodicals"],
  [2, 284719, "photography-collection"],
] as const;
const complementaryCases = [
  [1, 2, "art-monographs"],
  [1, 238, "mixed-collection"],
  [1, 29, "gallery-archive"],
  [2, 83, "gallery-archive"],
  [2, 5, "contemporary-design"],
  [2, 4, "mixed-collection"],
  [2, 0xffff_ffff, "periodicals"],
] as const;

type Placement = Parameters<BookstorePlacementObserver>[0] & {
  bounds: THREE.Box3;
  points: THREE.Vector3[];
};

function placementsFor(schemaVersion?: number, seed = 0) {
  const descriptor = schemaVersion === undefined ? undefined : resolveSceneVariationDescriptor(
    shelfSwingScene,
    createSceneVariantIdentity(shelfSwingScene.id, seed, schemaVersion),
  )!;
  const placements: Placement[] = [];
  const root = new THREE.Group();
  try {
    addBookstoreContents(root, SHELF_SWING_PRESENTATION, descriptor, (placement, geometries) => {
      const bounds = new THREE.Box3();
      const points: THREE.Vector3[] = [];
      for (const geometry of geometries) {
        geometry.computeBoundingBox();
        bounds.union(geometry.boundingBox!);
        if (placement.kind === "easel" || placement.kind === "face-out" || placement.kind === "leaning") {
          const positions = geometry.getAttribute("position");
          for (let index = 0; index < positions.count; index += 1) {
            points.push(new THREE.Vector3().fromBufferAttribute(positions, index).divideScalar(WORLD_SCALE));
          }
        }
      }
      bounds.min.divideScalar(WORLD_SCALE);
      bounds.max.divideScalar(WORLD_SCALE);
      placements.push({ ...placement, bounds, points });
    });
    return { profile: getBookstoreProfileId(descriptor), placements };
  } finally {
    disposeShelfSwingGroup(root);
  }
}

type Axis = "x" | "y" | "z";
const axes: Axis[] = ["x", "y", "z"];
const overlap = (a: THREE.Box3, b: THREE.Box3, axis: Axis) =>
  Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]);

function hasEaselCoverContact(easel: Placement, book: Placement) {
  // Compare signed distances to the actual tilted rear cover using every
  // transformed vertex. The boxes overlap even when the meshes only touch.
  const slope = Math.tan(book.tiltRad!);
  const projection = ({ y, z }: THREE.Vector3) => z - y * slope;
  const rear = Math.max(...book.points.map(projection));
  const standFront = Math.min(...easel.points.map(projection));
  const bracesAtTop = easel.points.some((point) => Math.abs(point.y - easel.bounds.max.y) < epsilon &&
    Math.abs(projection(point) - rear) < epsilon);
  return Math.abs(standFront - rear) < epsilon && bracesAtTop &&
    overlap(easel.bounds, book.bounds, "x") > 10 &&
    easel.bounds.max.y > book.bounds.min.y + 80 && easel.bounds.max.y < book.bounds.max.y;
}

function assertPhysicalPlacement(placements: Placement[]) {
  const { bayWidth, halfWidth, shelfTops, zones } = getBookstoreLibrary(SHELF_SWING_PRESENTATION);
  const byBayRow = new Map<string, Placement[]>();
  for (const placement of placements) {
    const { bounds, compartment: { bay, row } } = placement;
    const bayLeft = bay * bayWidth - halfWidth;
    const bayCenter = bayLeft + bayWidth / 2;
    const key = `${bay}/${row}`;
    expect(bounds.isEmpty(), key).toBe(false);
    expect(bounds.min.x, key).toBeGreaterThanOrEqual(bayLeft + librarySteelMm / 2);
    expect(bounds.max.x, key).toBeLessThanOrEqual(bayLeft + bayWidth - librarySteelMm / 2);
    expect(bounds.min.z, key).toBeGreaterThan(librarySteelMm);
    expect(bounds.max.z, key).toBeLessThan(libraryDepthMm - librarySteelMm);
    expect(bounds.max.y, key).toBeLessThanOrEqual(shelfTops[row + 1] - libraryBoardMm);
    if (row <= 1 && zones.has(bay)) {
      expect(bounds.max.x <= bayCenter - 235 + epsilon || bounds.min.x >= bayCenter + 235 - epsilon, key).toBe(true);
    }
    const entries = byBayRow.get(key) ?? [];
    entries.push(placement);
    byBayRow.set(key, entries);
  }

  for (const [key, entries] of byBayRow) {
    for (const [index, object] of entries.entries()) {
      const { bounds, kind, compartment, supportId, bracesId } = object;
      const contact = (id: number) => entries.find((entry) => entry.id === id && entry.compartment === compartment)!;
      const support = supportId === undefined ? undefined : contact(supportId);
      const stackSupport = kind === "stacked" ? support : undefined;
      expect(bounds.min.y, `${key} ${kind}`).toBeCloseTo(stackSupport?.bounds.max.y ?? shelfTops[compartment.row], 3);
      if (stackSupport) {
        expect(stackSupport.kind).toBe("stacked");
        expect(overlap(bounds, stackSupport.bounds, "x") / (bounds.max.x - bounds.min.x)).toBeGreaterThan(0.94);
        expect(overlap(bounds, stackSupport.bounds, "z") / (bounds.max.z - bounds.min.z)).toBeGreaterThan(0.99);
      }
      if (kind === "leaning") {
        expect(support?.kind).toBe("upright");
        const neighbor = support!.bounds;
        const contactPoints = object.points.filter((point) => Math.abs(point.x - neighbor.max.x) < epsilon);
        expect(bounds.min.x).toBeCloseTo(neighbor.max.x, 3);
        expect(contactPoints.some(({ y, z }) => y >= neighbor.min.y && y <= neighbor.max.y &&
          z > neighbor.min.z && z < neighbor.max.z)).toBe(true);
      }
      if (kind === "bookend") {
        expect(contact(bracesId!).kind).toBe("upright");
        const supported = contact(bracesId!).bounds;
        expect(bounds.min.x).toBeCloseTo(supported.max.x, 3);
        expect(overlap(bounds, supported, "z")).toBeGreaterThan(95);
      }
      if (kind === "face-out") {
        expect(entries.filter((entry) => entry.kind === "easel" && entry.bracesId === object.id &&
          entry.compartment === compartment)).toHaveLength(1);
      }
      if (kind === "easel") expect(hasEaselCoverContact(object, contact(bracesId!)), key).toBe(true);

      for (const other of entries.slice(index + 1)) {
        if (kind === "face-out" && other.kind === "easel" && other.compartment === compartment && other.bracesId === object.id) {
          // The signed-distance assertion above handles this intentional contact.
          continue;
        }
        expect(axes.some((axis) => overlap(bounds, other.bounds, axis) <= epsilon),
          `${key} ${kind} ${object.id} and ${other.kind} ${other.id}`).toBe(true);
      }
    }
  }
}

function projectedWidth(placements: Placement[]) {
  const intervals = placements.map(({ bounds }) => [bounds.min.x, bounds.max.x] as const).sort(([a], [b]) => a - b);
  let end = -Infinity;
  let width = 0;
  for (const [min, max] of intervals) {
    if (max > end) width += max - Math.max(min, end);
    end = Math.max(max, end);
  }
  return width;
}

function occupancy(placements: Placement[]) {
  const grouped = new Map<Placement["compartment"], Placement[]>();
  for (const item of placements) {
    const group = grouped.get(item.compartment) ?? [];
    group.push(item);
    grouped.set(item.compartment, group);
  }
  return [...grouped].map(([compartment, items]) => ({
    density: compartment.density,
    occupied: projectedWidth(items) / (compartment.region.maxX - compartment.region.minX),
    publicationShare: projectedWidth(items.filter(({ family }) => family !== undefined)) / projectedWidth(items),
  }));
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const count = (items: Placement[], kind: Placement["kind"]) => items.filter((item) => item.kind === kind).length;

describe("Gallery Bookstore curatorial composition", () => {
  it("stocks the deliberately curated Guided collection around its teaching lanes", () => {
    const { profile, placements } = placementsFor();
    expect(profile).toBe("guided");
    assertPhysicalPlacement(placements);
    const results = occupancy(placements);
    expect(mean(results.map(({ publicationShare }) => publicationShare))).toBeGreaterThan(0.87);
    expect(mean(results.filter(({ density }) => density === "dense").map(({ occupied }) => occupied))).toBeGreaterThan(0.76);
    expect(mean(results.filter(({ density }) => density === "medium").map(({ occupied }) => occupied))).toBeGreaterThan(0.47);
    expect(mean(results.filter(({ density }) => density === "sparse").map(({ occupied }) => occupied))).toBeLessThan(0.45);
    for (const kind of ["upright", "leaning", "stacked", "face-out", "easel", "bookend", "archive", "sculpture"] as const) {
      expect(count(placements, kind), kind).toBeGreaterThan(0);
    }
    expect(placementsFor().placements).toEqual(placements);
  });

  it.each([...historicalCases, ...complementaryCases])("seats V%s seed %s (%s) on its shelves", (version, seed, profile) => {
    const actual = placementsFor(version, seed);
    expect(actual.profile).toBe(profile);
    assertPhysicalPlacement(actual.placements);
  });

  it("keeps the profile differences in the rendered publications and fixtures", () => {
    const art = placementsFor(1, 2).placements;
    const design = placementsFor(1, 284719).placements;
    const photography = placementsFor(2, 0).placements;
    const periodicals = placementsFor(2, 1).placements;
    const archive = placementsFor(2, 83).placements;
    const mixed = placementsFor(1, 238).placements;
    expect(art.filter(({ family }) => family === "art").length / art.filter(({ family }) => family).length)
      .toBeGreaterThan(0.65);
    expect(count(design, "sculpture")).toBeGreaterThan(count(art, "sculpture"));
    expect(count(photography, "face-out")).toBeGreaterThan(count(design, "face-out"));
    expect(count(periodicals, "stacked")).toBeGreaterThan(count(art, "stacked") * 3);
    expect(count(archive, "archive")).toBeGreaterThan(count(art, "archive") * 2);
    expect(new Set(mixed.map(({ family }) => family)).has("journal")).toBe(true);
    expect(new Set(mixed.map(({ family }) => family)).has("photography")).toBe(true);
    expect(placementsFor(2, 83).placements).toEqual(archive);
  });
});
