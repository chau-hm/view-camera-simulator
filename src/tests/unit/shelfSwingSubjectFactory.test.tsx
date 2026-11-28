import { render } from "@testing-library/react";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { ShelfSwingSubject } from "../../render/SceneAssetSubjects";
import * as shelfSwingAsset from "../../render/ShelfSwingSubjectFactory";
import {
  createShelfSwingGroup,
  disposeShelfSwingGroup,
} from "../../render/ShelfSwingSubjectFactory";
import { toWorld } from "../../render/rttUtils";
import geometry from "../../scenes/shelfSwingGeometry";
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

  it("seats canonical objects and the assembled books on their respective supports", () => {
    const group = createShelfSwingGroup({ presentation: SHELF_SWING_PRESENTATION });
    const bounds = (name: string) => {
      const mesh = group.getObjectByName(name) as THREE.Mesh;
      expect(mesh).toBeInstanceOf(THREE.Mesh);
      return new THREE.Box3().setFromObject(mesh, true);
    };
    try {
      group.updateMatrixWorld(true);
      for (const subject of geometry.subjects) {
        const prefix = subject.semanticName;
        const shelf = bounds(`${prefix}-shelf-lower`);
        const floor = toWorld(subject.worldPosition.y);
        for (const side of ["left", "right"]) {
          expect(bounds(`${prefix}-${side}-frame`).min.y).toBeCloseTo(floor, 7);
        }
        for (const definition of subject.displayObjects) {
          const mesh = group.getObjectByName(`${prefix}-object-${definition.id}`) as THREE.Mesh;
          expect(mesh.position.toArray()).toEqual([
            toWorld(definition.localPosition.x),
            toWorld(definition.localPosition.y),
            toWorld(definition.localPosition.z),
          ]);
          expect(bounds(mesh.name).min.y).toBeCloseTo(shelf.max.y, 7);
        }
        const bookSupports = [
          bounds(`${prefix}-lower-book-riser`),
          bounds(`${prefix}-upper-book-shelf`),
        ];
        expect(bookSupports[0].min.y).toBeCloseTo(shelf.max.y, 7);
        bookSupports.forEach((support, row) => {
          for (let index = 1; index <= 4; index += 1) {
            const book = bounds(`${prefix}-context-book-${row + 1}-${index}`);
            expect(book.min.y).toBeCloseTo(support.max.y, 7);
            expect(book.min.x).toBeGreaterThan(support.min.x);
            expect(book.max.x).toBeLessThan(support.max.x);
            expect(book.min.z).toBeGreaterThan(support.min.z);
            expect(book.max.z).toBeLessThan(support.max.z);
          }
        });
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

    disposeShelfSwingGroup(group);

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
