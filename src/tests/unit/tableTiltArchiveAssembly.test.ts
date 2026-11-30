import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { disposeTeachingSubjectResources } from "../../render/TeachingMaterials";
import { tableTiltScene } from "../../scenes/definitions/table-tilt";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";
import { resolveTableTiltComposition } from "../../render/table-tilt/TableTiltStudioComposition";
import { createStudioEditorialMaterial } from "../../render/table-tilt/TableTiltEditorial";
import { addTableTiltArchiveDisplay } from "../../render/table-tilt/TableTiltStudioArchive";

// Keep the real assembly separate so support can be checked before merging.
vi.mock("../../render/table-tilt/TableTiltStudioBatch", () => ({
  batchStudioParts: () => undefined,
}));

function composition(seed: number) {
  const descriptor = resolveSceneVariationDescriptor(
    tableTiltScene, createSceneVariantIdentity(tableTiltScene.id, seed, 1),
  );
  if (!descriptor) throw new Error(`Missing schema-v1 descriptor for ${seed}`);
  const result = resolveTableTiltComposition(descriptor);
  if (!result) throw new Error(`Missing composition for ${seed}`);
  return result;
}

function mountedArchive(seed: number) {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial();
  const brass = new THREE.MeshStandardMaterial();
  const editorial = createStudioEditorialMaterial();
  addTableTiltArchiveDisplay(group, 0, metal, brass, editorial, composition(seed));
  group.updateMatrixWorld(true);
  return group;
}

function part(root: THREE.Group, name: string) {
  const result = root.getObjectByName(`table-tilt-studio-${name}`);
  if (!result) throw new Error(`Missing ${name}`);
  return result;
}

function assertSupported(root: THREE.Group, lower: string, upper: string) {
  const support = new THREE.Box3().setFromObject(part(root, lower), true);
  const resting = new THREE.Box3().setFromObject(part(root, upper), true);
  expect(resting.min.y, upper).toBeCloseTo(support.max.y, 6);
  const overlapX = Math.min(support.max.x, resting.max.x) - Math.max(support.min.x, resting.min.x);
  const overlapZ = Math.min(support.max.z, resting.max.z) - Math.max(support.min.z, resting.min.z);
  // A lid intentionally overhangs its box by a few millimetres.
  expect(overlapX / (resting.max.x - resting.min.x), upper).toBeGreaterThan(0.95);
  expect(overlapZ / (resting.max.z - resting.min.z), upper).toBeGreaterThan(0.95);
}

describe("seeded Table Tilt archive assembly", () => {
  it("supports the photographer's archive stack and detects a lifted box", () => {
    expect(composition(2).archive.kind).toBe("photography");
    const archive = mountedArchive(2);
    try {
      assertSupported(archive, "archive-box-lower", "archive-box-lower-lid");
      assertSupported(archive, "archive-box-lower-lid", "archive-box-upper");
      assertSupported(archive, "archive-box-upper", "archive-box-upper-lid");
      const upper = part(archive, "archive-box-upper");
      upper.position.y += 0.01;
      archive.updateMatrixWorld(true);
      expect(() => assertSupported(archive, "archive-box-lower-lid", "archive-box-upper")).toThrow();
    } finally {
      disposeTeachingSubjectResources(archive);
    }
  });

  it("supports both upright material samples on their base and detects a lifted sample", () => {
    expect(composition(0).archive.kind).toBe("materials");
    const archive = mountedArchive(0);
    try {
      assertSupported(archive, "archive-sample-base", "archive-stone-sample");
      assertSupported(archive, "archive-sample-base", "archive-clay-sample");
      const sample = part(archive, "archive-stone-sample");
      sample.position.y += 0.01;
      archive.updateMatrixWorld(true);
      expect(() => assertSupported(archive, "archive-sample-base", "archive-stone-sample")).toThrow();
    } finally {
      disposeTeachingSubjectResources(archive);
    }
  });
});
