import { render } from "@testing-library/react";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { ShelfSwingSubject } from "../../render/SceneAssetSubjects";
import * as shelfSwingAsset from "../../render/ShelfSwingSubjectFactory";
import {
  createShelfSwingGroup,
  disposeShelfSwingGroup,
} from "../../render/ShelfSwingSubjectFactory";
import {
  getBookstoreLibrary,
  libraryBayCount,
  libraryBoardMm,
  libraryDepthMm,
} from "../../render/shelf-swing/BookstoreLayout";
import { toWorld } from "../../render/rttUtils";
import geometry from "../../scenes/shelfSwingGeometry";
import { shelfSwingScene } from "../../scenes/definitions/shelf-swing";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";
import { SHELF_SWING_PRESENTATION } from "../../scenes/presentation/shelfSwing";

describe("Shelf Swing subject factory", () => {
  it("creates stable floor, station, probe, and sample semantics from canonical geometry", () => {
    const group = createShelfSwingGroup({ presentation: SHELF_SWING_PRESENTATION });
    try {
      expect(group.name).toBe("shelf-swing-subject");
      expect(group.getObjectByName("shelf-swing-floor")).toBeInstanceOf(THREE.Mesh);
      group.updateMatrixWorld(true);

      geometry.subjects.forEach((subject) => {
        expect(group.getObjectByName(subject.semanticName)).toBeInstanceOf(THREE.Group);
        const chart = group.getObjectByName(subject.focusChart.semanticName);
        expect(chart).toBeInstanceOf(THREE.Group);
        const chartTile = chart?.children.find((child) => child instanceof THREE.Mesh);
        expect(chartTile).toBeInstanceOf(THREE.Mesh);
        const chartNormal = new THREE.Vector3(0, 0, 1).transformDirection(chartTile!.matrixWorld);
        const chartWorld = new THREE.Vector3();
        chart!.getWorldPosition(chartWorld);
        expect(chartNormal.dot(chartWorld.clone().negate().normalize())).toBeGreaterThan(0);
        const probe = group.getObjectByName(subject.focusProbeSemanticName);
        expect(probe).toBeInstanceOf(THREE.Object3D);
        expect(probe?.userData).toEqual({
          focusTargetId: subject.id,
          focusProbeWorldMm: subject.focusDetailProbeWorld,
        });

        const probeWorld = new THREE.Vector3();
        probe!.getWorldPosition(probeWorld);
        expect(probeWorld.x).toBeCloseTo(toWorld(subject.focusDetailProbeWorld.x), 10);
        expect(probeWorld.y).toBeCloseTo(toWorld(subject.focusDetailProbeWorld.y), 10);
        expect(probeWorld.z).toBeCloseTo(toWorld(subject.focusDetailProbeWorld.z), 10);

        subject.focusSamples.forEach((sample) => {
          const node = group.getObjectByName(`${subject.semanticName}-focus-sample-${sample.id}`);
          expect(node).toBeInstanceOf(THREE.Object3D);
          expect(node?.userData).toEqual({
            focusTargetId: subject.id,
            focusSampleId: sample.id,
            focusSampleWorldMm: sample.worldPosition,
          });
          const sampleWorld = new THREE.Vector3();
          node!.getWorldPosition(sampleWorld);
          expect(sampleWorld.x).toBeCloseTo(toWorld(sample.worldPosition.x), 10);
          expect(sampleWorld.y).toBeCloseTo(toWorld(sample.worldPosition.y), 10);
          expect(sampleWorld.z).toBeCloseTo(toWorld(sample.worldPosition.z), 10);
        });
      });
    } finally {
      disposeShelfSwingGroup(group);
    }
  });

  it("keeps chart planes canonical and offsets each backing behind by the configured gap", () => {
    const group = createShelfSwingGroup({ presentation: SHELF_SWING_PRESENTATION });
    try {
      group.updateMatrixWorld(true);

      geometry.subjects.forEach((subject) => {
        const chart = group.getObjectByName(subject.focusChart.semanticName);
        const backing = group.getObjectByName(`${subject.semanticName}-chart-backing`);
        expect(chart).toBeInstanceOf(THREE.Group);
        expect(backing).toBeInstanceOf(THREE.Mesh);

        const chartTile = chart!.children.find((child) => child instanceof THREE.Mesh);
        expect(chartTile).toBeInstanceOf(THREE.Mesh);
        const chartNormal = new THREE.Vector3(0, 0, 1).transformDirection(
          chartTile!.matrixWorld,
        );
        const chartWorld = new THREE.Vector3();
        chart!.getWorldPosition(chartWorld);
        expect(chartWorld.x).toBeCloseTo(toWorld(subject.focusDetailProbeWorld.x), 10);
        expect(chartWorld.y).toBeCloseTo(toWorld(subject.focusDetailProbeWorld.y), 10);
        expect(chartWorld.z).toBeCloseTo(toWorld(subject.focusDetailProbeWorld.z), 10);

        const backingWorld = new THREE.Vector3();
        backing!.getWorldPosition(backingWorld);
        const backingFrontWorld = backingWorld.clone().addScaledVector(
          chartNormal,
          toWorld(geometry.detailGeometry.backingThickness / 2),
        );
        const signedSeparationTowardChartFace = backingFrontWorld
          .clone()
          .sub(chartWorld)
          .dot(chartNormal);

        expect(signedSeparationTowardChartFace).toBeLessThan(0);
        expect(-signedSeparationTowardChartFace).toBeCloseTo(
          toWorld(geometry.detailGeometry.chartBackingGap),
          10,
        );
        expect(backingFrontWorld.distanceTo(chartWorld)).toBeGreaterThan(0);
      });
    } finally {
      disposeShelfSwingGroup(group);
    }
  });

  it("seats canonical display objects on the continuous library's lower boards", () => {
    const group = createShelfSwingGroup({ presentation: SHELF_SWING_PRESENTATION });
    try {
      group.updateMatrixWorld(true);
      const library = group.getObjectByName("shelf-swing-bookstore-library")!;
      const feet = library.getObjectByName("bookstore-leveling-feet")!;
      expect(feet).toBeInstanceOf(THREE.InstancedMesh);
      expect(new THREE.Box3().setFromObject(feet).min.y).toBeCloseTo(toWorld(geometry.floor.center.y), 7);
      const { shelfTops } = getBookstoreLibrary(SHELF_SWING_PRESENTATION);
      for (const subject of geometry.subjects) {
        const shelf = library.getObjectByName(`${subject.semanticName}-shelf-lower`)!;
        const shelfTop = new THREE.Box3().setFromObject(shelf, true).max.y;
        expect(shelfTop).toBeCloseTo(toWorld(subject.worldPosition.y + shelfTops[0]), 7);
        for (const definition of subject.displayObjects) {
          const mesh = group.getObjectByName(`${subject.semanticName}-object-${definition.id}`) as THREE.Mesh;
          expect(mesh.position.toArray()).toEqual([
            toWorld(definition.localPosition.x),
            toWorld(definition.localPosition.y),
            toWorld(definition.localPosition.z),
          ]);
          expect(new THREE.Box3().setFromObject(mesh, true).min.y).toBeCloseTo(shelfTop, 7);
        }
      }
    } finally {
      disposeShelfSwingGroup(group);
    }
  });

  it.each([
    { seed: undefined, schema: 1 },
    { seed: 2, schema: 1 },
    { seed: 284719, schema: 1 },
    { seed: 238, schema: 1 },
    { seed: 0, schema: 2 },
    { seed: 1, schema: 2 },
    { seed: 83, schema: 2 },
  ])("preserves chart sightlines from the lens and new Observer, seed $seed schema $schema", ({ seed, schema }) => {
    const variationDescriptor = seed === undefined ? undefined : resolveSceneVariationDescriptor(
      shelfSwingScene, createSceneVariantIdentity("shelf-swing", seed, schema),
    )!;
    const group = createShelfSwingGroup({ presentation: SHELF_SWING_PRESENTATION, variationDescriptor });
    try {
      group.updateMatrixWorld(true);
      const { position, target } = shelfSwingScene.cameraPlacement!;
      const observer = new THREE.PerspectiveCamera(45, 1.25, 0.01, 200);
      observer.position.set(toWorld(position.x), toWorld(position.y), toWorld(position.z));
      observer.lookAt(toWorld(target.x), toWorld(target.y), toWorld(target.z));
      observer.updateMatrixWorld(true);
      const lens = new THREE.Vector3();
      // The authored comparison motifs extend slightly toward the lens from
      // the target datum. Test the room and library against that datum.
      const furniture = group.children.filter((child) =>
        !geometry.subjects.some(({ semanticName }) => semanticName === child.name),
      );
      for (const subject of geometry.subjects) {
        const { width, height, semanticName } = subject.focusChart;
        const chart = group.getObjectByName(semanticName)!;
        const points = [
          ...subject.focusSamples.map(({ worldPosition }) => new THREE.Vector3(
            toWorld(worldPosition.x), toWorld(worldPosition.y), toWorld(worldPosition.z),
          )),
          ...[-1, 0, 1].flatMap((side) => [-1, 0, 1].map((level) =>
            chart.localToWorld(new THREE.Vector3(toWorld(side * width / 2), toWorld(level * height / 2), 0)),
          )),
        ];
        for (const point of points) {
          const projected = point.clone().project(observer);
          expect(Math.abs(projected.x), semanticName).toBeLessThan(1);
          expect(Math.abs(projected.y), semanticName).toBeLessThan(1);
          for (const origin of [lens, observer.position]) {
            const direction = point.clone().sub(origin);
            const far = direction.length() - toWorld(0.5);
            const ray = new THREE.Raycaster(origin, direction.normalize(), 0, far);
            expect(ray.intersectObjects(furniture, true).map(({ object }) => object.name), semanticName).toEqual([]);
          }
        }
      }
    } finally {
      disposeShelfSwingGroup(group);
    }
  });

  it("fits each assembled bookstore compartment on its shelf with clearance around teaching zones", () => {
    const group = createShelfSwingGroup({ presentation: SHELF_SWING_PRESENTATION });
    try {
      const library = group.getObjectByName("shelf-swing-bookstore-library")!;
      const { bayWidth, halfWidth, shelfTops, zones } = getBookstoreLibrary(SHELF_SWING_PRESENTATION);
      const contents = library.children.filter((node) => /^bookstore-contents-/.test(node.name));
      expect(contents.length).toBeGreaterThan(libraryBayCount * 3);
      for (const item of contents) {
        const mesh = item as THREE.Mesh;
        const [, , bayText, rowText] = item.name.split("-");
        const bay = Number(bayText);
        const row = Number(rowText);
        mesh.geometry.computeBoundingBox();
        mesh.updateMatrix();
        const box = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrix);
        const bayLeft = bay * bayWidth - halfWidth;
        expect(box.min.y).toBeCloseTo(toWorld(shelfTops[row]), 6);
        expect(box.max.y).toBeLessThanOrEqual(toWorld(shelfTops[row + 1] - libraryBoardMm));
        expect(box.min.x).toBeGreaterThan(toWorld(bayLeft));
        expect(box.max.x).toBeLessThan(toWorld(bayLeft + bayWidth));
        expect(box.min.z).toBeGreaterThan(0);
        expect(box.max.z).toBeLessThan(toWorld(libraryDepthMm));
        if (zones.has(bay) && row <= 1) {
          const bayCenter = bayLeft + bayWidth / 2;
          expect(box.max.x <= toWorld(bayCenter - 220) || box.min.x >= toWorld(bayCenter + 220)).toBe(true);
        }
      }
    } finally {
      disposeShelfSwingGroup(group);
    }
  });

  it("renders open, front-facing ceramic cavities above the foot", () => {
    const group = createShelfSwingGroup({ presentation: SHELF_SWING_PRESENTATION });
    const down = new THREE.Vector3(0, -1, 0);
    try {
      group.updateMatrixWorld(true);
      for (const name of [
        "shelf-swing-front-station-object-white-cylinder",
        "shelf-swing-middle-station-object-amber-cylinder",
        "shelf-swing-back-station-object-violet-block",
        "shelf-swing-back-station-object-pale-cylinder",
      ]) {
        const vessel = group.getObjectByName(name) as THREE.Mesh;
        expect(vessel).toBeInstanceOf(THREE.Mesh);
        const box = new THREE.Box3().setFromObject(vessel, true);
        const rayOrigin = vessel.getWorldPosition(new THREE.Vector3());
        rayOrigin.x += toWorld(2);
        rayOrigin.y = box.max.y + toWorld(20);
        const cavity = new THREE.Raycaster(rayOrigin, down).intersectObject(vessel)[0];
        expect(cavity).toBeDefined();
        const height = box.max.y - box.min.y;
        expect(cavity.point.y).toBeGreaterThan(box.min.y + height * 0.05);
        expect(cavity.point.y).toBeLessThan(box.min.y + height * 0.4);
        expect(cavity.face?.normal.y).toBeGreaterThan(0.9);
      }
    } finally {
      disposeShelfSwingGroup(group);
    }
  });

  it("disposes each unique geometry, material, and texture exactly once", () => {
    const group = createShelfSwingGroup({ presentation: SHELF_SWING_PRESENTATION });
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
      meshMaterials.forEach((material) => materials.add(material));
    });
    const geometrySpies = [...geometries].map((resource) => vi.spyOn(resource, "dispose"));
    const materialSpies = [...materials].map((resource) => vi.spyOn(resource, "dispose"));
    const textures = new Set<THREE.Texture>();
    materials.forEach((material) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      for (const texture of [material.map, material.normalMap, material.roughnessMap]) {
        if (texture) textures.add(texture);
      }
    });
    expect(textures.size).toBeGreaterThan(0);
    const textureSpies = [...textures].map((resource) => vi.spyOn(resource, "dispose"));
    const instanceSpies: ReturnType<typeof vi.spyOn>[] = [];
    group.traverse((object) => {
      if (object instanceof THREE.InstancedMesh) instanceSpies.push(vi.spyOn(object, "dispose"));
    });
    expect(instanceSpies.length).toBeGreaterThan(0);

    disposeShelfSwingGroup(group);
    instanceSpies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));

    geometrySpies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
    materialSpies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
    textureSpies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
  });

  it("mounts the React wrapper as one primitive and disposes its factory output on unmount", () => {
    const factory = vi.spyOn(shelfSwingAsset, "createShelfSwingGroup");
    const disposer = vi.spyOn(shelfSwingAsset, "disposeShelfSwingGroup");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const view = render(<ShelfSwingSubject />);
      expect(view.container.querySelectorAll("primitive")).toHaveLength(1);
      expect(factory).toHaveBeenCalledTimes(1);
      expect(disposer).not.toHaveBeenCalled();

      view.unmount();
      expect(disposer).toHaveBeenCalledExactlyOnceWith(factory.mock.results[0].value);
    } finally {
      consoleError.mockRestore();
      factory.mockRestore();
      disposer.mockRestore();
    }
  });
});
