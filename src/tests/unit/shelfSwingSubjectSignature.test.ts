import { createHash } from "node:crypto";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import {
  createShelfSwingGroup,
  disposeShelfSwingGroup,
} from "../../render/ShelfSwingSubjectFactory";
import { shelfSwingScene } from "../../scenes/definitions/shelf-swing";
import { SHELF_SWING_PRESENTATION } from "../../scenes/presentation/shelfSwing";
import geometry, { detailGeometry, subjectLocalToWorld } from "../../scenes/shelfSwingGeometry";
import { resolveShelfSwingPropVariationPlan } from "../../scenes/shelfSwingPropVariation";
import {
  createSceneVariantIdentity,
  resolveSceneVariationDescriptor,
} from "../../scenes/sceneVariation";
import { toWorld } from "../../render/rttUtils";
import { getYawRotatedBoxBoundsMm } from "../../scenes/variation/placementGeometry";

// Original registered asset at 5015b7d2. The separate mineral floor is appearance geometry.
const TEACHING_SIGNATURE = "79c0380c3cf631c31b93c740d0f6f4e478b9593bb2ee6d136f71c59ffda313f3";

const teachingRenderSignature = (root: THREE.Group): string => {
  const teachingNames = new Set([root.name]);
  for (const subject of geometry.subjects) {
    teachingNames.add(subject.semanticName);
    teachingNames.add(subject.focusProbeSemanticName);
    for (const sample of subject.focusSamples) {
      teachingNames.add(`${subject.semanticName}-focus-sample-${sample.id}`);
    }
    root.getObjectByName(subject.focusChart.semanticName)?.traverse((node) => {
      teachingNames.add(node.name);
    });
  }
  const nodes: unknown[] = [];
  root.traverse((object) => {
    if (!teachingNames.has(object.name)) return;
    const mesh = object instanceof THREE.Mesh ? object : null;
    const materials = mesh
      ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((material) => {
          const candidate = material as THREE.Material & {
            color?: THREE.Color;
            roughness?: number;
            metalness?: number;
            map?: THREE.Texture | null;
          };
          const image = candidate.map?.image as { width?: number; height?: number } | undefined;
          return {
            type: material.type,
            color: candidate.color?.getHexString(),
            roughness: candidate.roughness,
            metalness: candidate.metalness,
            map: candidate.map
              ? {
                  type: candidate.map.type,
                  colorSpace: candidate.map.colorSpace,
                  repeat: [candidate.map.repeat.x, candidate.map.repeat.y],
                  imageSize: [image?.width, image?.height],
                }
              : null,
          };
        })
      : undefined;
    nodes.push({
      type: object.type,
      name: object.name,
      position: object.position.toArray(),
      rotation: object.rotation.toArray(),
      scale: object.scale.toArray(),
      userData: object.userData,
      geometry: mesh
        ? { type: mesh.geometry.type, parameters: mesh.geometry.parameters }
        : undefined,
      materials,
    });
  });
  return createHash("sha256").update(JSON.stringify(nodes)).digest("hex");
};

describe("Shelf Swing canonical registered subject signature", () => {
  it("preserves the accepted no-variation teaching signature", () => {
    const group = createShelfSwingGroup({ presentation: SHELF_SWING_PRESENTATION });
    try {
      expect(teachingRenderSignature(group)).toBe(TEACHING_SIGNATURE);
    } finally {
      disposeShelfSwingGroup(group);
    }
  });

  it("preserves schema-v2 plan signatures for representative seeds", () => {
    const expected: Readonly<Record<number, string>> = {
      0: "7d310425175413f1a2322d82b6cd10c274f2858100691e6735b473d005beb362",
      1: "2cea4201410cbcb469088fc69b41c85b3a3b92bc2ab7c96758b9eef6cce86cd5",
      284719: "9b02edf610abacab7f93b96f2e10b983906ba8372c96021b59d9282ac1accaf8",
      [0xffff_ffff]: "29d853b8df54cbf5cd7f32358c264aa0ae2ac4219c53feecacd99258d3cd7cfe",
    };
    for (const [seedText, expectedSignature] of Object.entries(expected)) {
      const descriptor = resolveSceneVariationDescriptor(
        shelfSwingScene,
        createSceneVariantIdentity("shelf-swing", Number(seedText), 2),
      );
      const plan = resolveShelfSwingPropVariationPlan(descriptor ?? undefined);
      expect(plan?.schemaVersion).toBe(2);
      expect(createHash("sha256").update(JSON.stringify(plan ?? null)).digest("hex"))
        .toBe(expectedSignature);
    }
  });

  const supportedCases = ([1, 2] as const).flatMap((schemaVersion) =>
    [0, 1, 284719, 0xffff_ffff].map((seed) => ({ schemaVersion, seed })),
  );

  it.each(supportedCases)(
    "preserves teaching and actual schema $schemaVersion placement for seed $seed",
    ({ schemaVersion, seed }) => {
      const descriptor = resolveSceneVariationDescriptor(
        shelfSwingScene,
        createSceneVariantIdentity("shelf-swing", seed, schemaVersion),
      );
      const plan = resolveShelfSwingPropVariationPlan(descriptor ?? undefined);
      expect(plan?.schemaVersion).toBe(schemaVersion);
      if (!descriptor || !plan) throw new Error("Expected a Shelf Swing prop plan");

      const group = createShelfSwingGroup({
        presentation: SHELF_SWING_PRESENTATION,
        variationDescriptor: descriptor,
      });
      try {
        expect(teachingRenderSignature(group)).toBe(TEACHING_SIGNATURE);
        group.updateMatrixWorld(true);
        // 1e-7 world units is 0.0001 mm, far below the reported 3.55 mm gap.
        const supportToleranceWorld = 1e-7;
        geometry.subjects.forEach((subject) => {
          const plannedStation = plan.stations.find((station) => station.stationId === subject.id)!;
          const anchor = group.getObjectByName(subject.semanticName)!;
          expect(anchor.children.filter((child) => child.userData.variationPropId)).toHaveLength(plannedStation.props.length);
          const shelf = group.getObjectByName(`${subject.semanticName}-shelf-lower`);
          expect(shelf).toBeInstanceOf(THREE.Mesh);
          const shelfBounds = new THREE.Box3().setFromObject(shelf!);
          const canonicalShelfTopWorld = toWorld(
            subject.worldPosition.y + detailGeometry.shelfThickness,
          );
          expect([
            shelfBounds.min.x,
            shelfBounds.min.y,
            shelfBounds.min.z,
            shelfBounds.max.x,
            shelfBounds.max.y,
            shelfBounds.max.z,
          ].every(Number.isFinite)).toBe(true);
          expect(Math.abs(shelfBounds.max.y - canonicalShelfTopWorld)).toBeLessThanOrEqual(
            supportToleranceWorld,
          );
          plannedStation.props.forEach((prop) => {
            const object = group.getObjectByName(
              `${subject.semanticName}-variation-object-${prop.id}`,
            );
            expect(object).toBeInstanceOf(THREE.Mesh);
            const mesh = object as THREE.Mesh;
            expect(mesh.userData).toMatchObject({ variationPropId: prop.id, family: prop.family });
            mesh.geometry.computeBoundingBox();
            const localBounds = mesh.geometry.boundingBox;
            expect(localBounds).not.toBeNull();
            const epsilon = 1e-8;
            expect([
              localBounds!.min.x,
              localBounds!.min.y,
              localBounds!.min.z,
              localBounds!.max.x,
              localBounds!.max.y,
              localBounds!.max.z,
            ].every(Number.isFinite)).toBe(true);
            const positionAttribute = mesh.geometry.getAttribute("position");
            const normalAttribute = mesh.geometry.getAttribute("normal");
            expect(positionAttribute.count).toBeGreaterThan(0);
            expect(Array.from(positionAttribute.array).every(Number.isFinite)).toBe(true);
            expect(normalAttribute).toBeDefined();
            expect(Array.from(normalAttribute!.array).every(Number.isFinite)).toBe(true);
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            expect(materials.length).toBeGreaterThan(0);
            materials.forEach((material) => {
              expect(material).toBeInstanceOf(THREE.MeshStandardMaterial);
              const standardMaterial = material as THREE.MeshStandardMaterial;
              expect([
                ...standardMaterial.color.toArray(),
                standardMaterial.roughness,
                standardMaterial.metalness,
              ].every(Number.isFinite)).toBe(true);
            });
            expect(localBounds!.min.x).toBeGreaterThanOrEqual(-toWorld(prop.dimensionsMm.width / 2) - epsilon);
            expect(localBounds!.max.x).toBeLessThanOrEqual(toWorld(prop.dimensionsMm.width / 2) + epsilon);
            expect(Math.abs(localBounds!.min.y + toWorld(prop.dimensionsMm.height / 2)))
              .toBeLessThanOrEqual(epsilon);
            expect(localBounds!.max.y).toBeLessThanOrEqual(toWorld(prop.dimensionsMm.height / 2) + epsilon);
            expect(localBounds!.min.z).toBeGreaterThanOrEqual(-toWorld(prop.dimensionsMm.depth / 2) - epsilon);
            expect(localBounds!.max.z).toBeLessThanOrEqual(toWorld(prop.dimensionsMm.depth / 2) + epsilon);

            const actualWorld = new THREE.Vector3();
            mesh.getWorldPosition(actualWorld);
            const expectedWorld = subjectLocalToWorld(subject, prop.positionMm);
            expect(actualWorld.x).toBeCloseTo(toWorld(expectedWorld.x), 9);
            expect(actualWorld.y).toBeCloseTo(toWorld(expectedWorld.y), 9);
            expect(actualWorld.z).toBeCloseTo(toWorld(expectedWorld.z), 9);
            const actualWorldBounds = new THREE.Box3().setFromObject(mesh);
            expect([
              actualWorldBounds.min.x,
              actualWorldBounds.min.y,
              actualWorldBounds.min.z,
              actualWorldBounds.max.x,
              actualWorldBounds.max.y,
              actualWorldBounds.max.z,
            ].every(Number.isFinite)).toBe(true);
            const plannedWorldBounds = getYawRotatedBoxBoundsMm(
              expectedWorld,
              prop.dimensionsMm,
              subject.yawDeg + prop.rotationYDeg,
            );
            expect(actualWorldBounds.min.x * 1000).toBeGreaterThanOrEqual(plannedWorldBounds.min.x - 1e-4);
            expect(actualWorldBounds.max.x * 1000).toBeLessThanOrEqual(plannedWorldBounds.max.x + 1e-4);
            expect(actualWorldBounds.min.y * 1000).toBeGreaterThanOrEqual(plannedWorldBounds.min.y - 1e-4);
            expect(actualWorldBounds.max.y * 1000).toBeLessThanOrEqual(plannedWorldBounds.max.y + 1e-4);
            expect(actualWorldBounds.min.z * 1000).toBeGreaterThanOrEqual(plannedWorldBounds.min.z - 1e-4);
            expect(actualWorldBounds.max.z * 1000).toBeLessThanOrEqual(plannedWorldBounds.max.z + 1e-4);
            expect(Number.isFinite(actualWorldBounds.min.y)).toBe(true);
            expect(actualWorldBounds.min.y).toBeGreaterThanOrEqual(
              shelfBounds.max.y - supportToleranceWorld,
            );
            expect(actualWorldBounds.min.y).toBeLessThanOrEqual(
              shelfBounds.max.y + supportToleranceWorld,
            );

            const originalRotationY = mesh.rotation.y;
            mesh.rotation.y += Math.PI / 4;
            group.updateMatrixWorld(true);
            const rotatedWorldBounds = new THREE.Box3().setFromObject(mesh);
            expect(Math.abs(rotatedWorldBounds.min.y - actualWorldBounds.min.y))
              .toBeLessThanOrEqual(1e-9);
            mesh.rotation.y = originalRotationY;
            group.updateMatrixWorld(true);
          });
        });
        if (schemaVersion === 2 && seed === 284719) {
          expect(plan.stations[0]?.props.some((prop) => prop.family === "faceted")).toBe(true);
        }
        if (schemaVersion === 2 && seed === 1) {
          const families = new Set(plan.stations.flatMap((station) =>
            station.props.map((prop) => prop.family),
          ));
          expect([...families]).toEqual(expect.arrayContaining([
            "bowl",
            "necked-vessel",
            "faceted",
          ]));
        }
      } finally {
        disposeShelfSwingGroup(group);
      }
    },
  );

  it("replays the editorial shelf assembly and varies the actual geometry across seven seeds", () => {
    const compositionSignature = (seed: number, schemaVersion: number) => {
      const variationDescriptor = resolveSceneVariationDescriptor(
        shelfSwingScene,
        createSceneVariantIdentity("shelf-swing", seed, schemaVersion),
      )!;
      const group = createShelfSwingGroup({ presentation: SHELF_SWING_PRESENTATION, variationDescriptor });
      try {
        const library = group.getObjectByName("shelf-swing-bookstore-library")!;
        const meshes = library.children.filter((child) => child.name.startsWith("bookstore-contents-")) as THREE.Mesh[];
        expect(meshes.length).toBeGreaterThan(35);
        const layout = createHash("sha256");
        const positions = createHash("sha256");
        for (const mesh of meshes) {
          const contents = mesh.userData.bookstoreContents;
          layout.update(JSON.stringify([mesh.name, contents.mode, contents.parts]));
          const attribute = mesh.geometry.getAttribute("position");
          positions.update(new Uint8Array(attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength));
        }
        return { layout: layout.digest("hex"), positions: positions.digest("hex") };
      } finally {
        disposeShelfSwingGroup(group);
      }
    };
    for (const schemaVersion of [1, 2]) {
      const seeds = [0, 1, 238, 284719, 129710, 975512, 0xffff_ffff];
      const cases = seeds.map((seed) => compositionSignature(seed, schemaVersion));
      expect(new Set(cases.map(({ layout }) => layout)).size).toBe(seeds.length);
      expect(new Set(cases.map(({ positions }) => positions)).size).toBe(seeds.length);
      expect(compositionSignature(284719, schemaVersion)).toEqual(cases[3]);
    }
  });

  it("disposes ten generated subjects and repeats the same seed capacity", () => {
    const countsFor = (seed: number) => {
      const descriptor = resolveSceneVariationDescriptor(
        shelfSwingScene,
        createSceneVariantIdentity("shelf-swing", seed, 1),
      );
      const group = createShelfSwingGroup({
        presentation: SHELF_SWING_PRESENTATION,
        variationDescriptor: descriptor ?? undefined,
      });
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      let meshes = 0;
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        meshes += 1;
        geometries.add(object.geometry);
        (Array.isArray(object.material) ? object.material : [object.material])
          .forEach((material) => materials.add(material));
      });
      const geometryDisposals = [...geometries].map((geometry) => vi.spyOn(geometry, "dispose"));
      const materialDisposals = [...materials].map((material) => vi.spyOn(material, "dispose"));
      disposeShelfSwingGroup(group);
      expect(geometryDisposals.every((spy) => spy.mock.calls.length === 1)).toBe(true);
      expect(materialDisposals.every((spy) => spy.mock.calls.length === 1)).toBe(true);
      return { meshes, geometries: geometries.size, materials: materials.size };
    };

    const capacities = [0, 1, 284719, 0xffff_ffff, 7, 11, 29, 83, 101, 284719]
      .map(countsFor);
    expect(capacities[2]).toEqual(capacities[9]);
    expect(capacities.every((capacity) =>
      capacity.meshes > 0 && capacity.geometries > 0 && capacity.materials > 0,
    )).toBe(true);
  });
});
