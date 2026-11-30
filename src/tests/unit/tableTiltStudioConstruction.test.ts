import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import {
  createRegisteredSceneAsset,
  disposeRegisteredSceneAsset,
  TABLE_TILT_ASSET_KEY,
} from "../../render/assets/sceneAssetRegistry";
import { disposeTeachingSubjectResources } from "../../render/TeachingMaterials";
import { createStudioEditorialMaterial, createStudioPublication } from "../../render/table-tilt/TableTiltEditorial";
import { batchStudioParts } from "../../render/table-tilt/TableTiltStudioBatch";
import { TABLE_TILT_PRESENTATION } from "../../scenes/presentation/tableTilt";
import geometry from "../../scenes/tableTiltGeometry";

const bounds = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object, true);
const mount = () => {
  const group = createRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, { presentation: TABLE_TILT_PRESENTATION });
  group.updateMatrixWorld(true);
  return group;
};
const release = (group: THREE.Group) => disposeRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, group);
const named = (root: THREE.Object3D, name: string) => {
  const object = root.getObjectByName(name);
  if (!object) throw new Error(`Missing mounted part ${name}`);
  return object;
};

function downwardRay(x: number, z: number, fromY: number) {
  return new THREE.Raycaster(new THREE.Vector3(x, fromY, z), new THREE.Vector3(0, -1, 0));
}

describe("Table Tilt editorial studio construction", () => {
  it.each(["hardback", "softcover"] as const)(
    "assembles the page block, spine and overhanging covers of a %s before batching",
    (binding) => {
      const editorial = createStudioEditorialMaterial();
      const book = createStudioPublication(editorial, "method", 393, 286, 41, binding);
      try {
        book.updateMatrixWorld(true);
        const back = bounds(named(book, "back-cover"));
        const front = bounds(named(book, "front-cover"));
        const pages = bounds(named(book, "page-block"));
        const spine = bounds(named(book, "bound-spine"));
        expect(back.min.y).toBeCloseTo(0, 7);
        expect(front.max.y).toBeCloseTo(0.041, 7);
        expect(back.max.y).toBeCloseTo(pages.min.y, 7);
        expect(front.min.y).toBeCloseTo(pages.max.y, 7);
        expect(back.max.y).toBeCloseTo(spine.min.y, 7);
        expect(front.min.y).toBeCloseTo(spine.max.y, 7);
        expect(spine.max.x).toBeCloseTo(pages.min.x, 7);
        expect(front.max.x).toBeGreaterThan(pages.max.x);
        expect(front.max.z).toBeGreaterThan(pages.max.z);
        expect(front.min.z).toBeLessThan(pages.min.z);
        if (binding === "hardback") expect(front.max.y - front.min.y).toBeGreaterThan(0.003);
        else expect(front.max.y - front.min.y).toBeLessThan(0.002);

        const before = bounds(book);
        const partMeshes = book.children as THREE.Mesh[];
        const disposals = partMeshes.map(part => {
          const dispose = vi.fn();
          part.geometry.addEventListener("dispose", dispose);
          return dispose;
        });
        batchStudioParts(book);
        book.updateMatrixWorld(true);
        expect(book.children).toHaveLength(1);
        const merged = book.children[0] as THREE.Mesh;
        expect(merged.material).toBe(editorial);
        expect(merged.geometry.getAttribute("uv").count).toBe(merged.geometry.getAttribute("position").count);
        expect(merged.geometry.getAttribute("color").count).toBe(merged.geometry.getAttribute("position").count);
        expect(bounds(book).min.distanceTo(before.min)).toBeLessThan(1e-7);
        expect(bounds(book).max.distanceTo(before.max)).toBeLessThan(1e-7);
        disposals.forEach(dispose => expect(dispose).toHaveBeenCalledTimes(1));
      } finally {
        disposeTeachingSubjectResources(book);
      }
    },
  );

  it("preserves the tabletop contact plane under all decorative groups and the finished plank seams", () => {
    const subject = mount();
    try {
      const slab = named(subject, "table-tilt-tabletop");
      const surface = bounds(slab).max.y;
      const context = named(subject, "table-tilt-context-structure");
      const decor = context.children.filter(child => child.name.startsWith("table-tilt-editorial-"));
      expect(decor.map(group => group.name.replace("table-tilt-editorial-", ""))).toEqual([
        "near-proofs", "near-tray", "middle-samples", "middle-volume", "middle-film-camera",
        "middle-spare-lens", "middle-equipment-case", "middle-ceramic-study", "far-vessel",
        "far-archive-box", "far-print-editions",
      ]);
      const supports = decor.map(bounds);
      decor.forEach((group, index) => {
        const box = supports[index];
        const center = group.getWorldPosition(new THREE.Vector3());
        const [hit] = downwardRay(center.x, center.z, surface + 0.1).intersectObject(slab);
        expect(hit?.point.y, group.name).toBeCloseTo(box.min.y, 6);
        for (const other of supports.slice(0, index)) {
          expect(box.intersectsBox(other), group.name).toBe(false);
        }
      });
      const seams = bounds(named(subject, "table-tilt-tabletop-seams"));
      expect(seams.min.y).toBeCloseTo(surface, 7);
      expect(seams.max.y).toBeCloseTo(surface, 7);
    } finally {
      release(subject);
    }
  });

  it("has contact through workbench joinery and an open mounted ceramic vessel", () => {
    const subject = mount();
    try {
      for (const support of geometry.tableSupports) {
        const leg = bounds(named(subject, `table-tilt-support-${support.id}`));
        const [end, side] = support.id.split("-");
        const cross = bounds(named(subject, `table-tilt-end-stretcher-${end}`));
        const rail = bounds(named(subject, `table-tilt-stretcher-near-${side}`));
        expect(cross.min.z).toBeGreaterThan(leg.min.z);
        expect(cross.max.z).toBeLessThan(leg.max.z);
        expect(rail.min.x).toBeGreaterThan(leg.min.x);
        expect(rail.max.x).toBeLessThan(leg.max.x);
        expect(cross.intersectsBox(leg)).toBe(true);
        expect(rail.intersectsBox(leg)).toBe(true);
      }
      const shell = named(subject, "table-tilt-editorial-far-vessel-body");
      const volume = bounds(shell);
      const center = volume.getCenter(new THREE.Vector3());
      const [hit] = downwardRay(center.x, center.z, volume.max.y + 0.1).intersectObject(shell);
      expect(hit?.point.y).toBeGreaterThan(volume.min.y);
      expect(hit?.point.y).toBeLessThan(volume.min.y + (volume.max.y - volume.min.y) / 2);
    } finally {
      release(subject);
    }
  });

  it("seats each printed board onto its backing with the ink face recessed in the mount", () => {
    const subject = mount();
    try {
      const frameNames = ["landscape-print", "leaning-print", "leaning-study"];
      for (const name of frameNames) {
        const frame = named(subject, `table-tilt-studio-${name}`);
        const inFrame = (part: string) => {
          const mesh = named(frame, `table-tilt-studio-${part}`) as THREE.Mesh;
          mesh.geometry.computeBoundingBox();
          return mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrix);
        };
        const print = inFrame("frame-print");
        const backing = inFrame("frame-backing");
        const mat = inFrame("frame-bevel-cut-mount");
        expect(print.max.z, name).toBeCloseTo(backing.min.z, 7);
        expect(backing.min.z - print.min.z, name).toBeGreaterThan(0.001);
        expect(print.min.z, name).toBeGreaterThan(mat.min.z);
        expect(print.min.x).toBeGreaterThan(backing.min.x);
        expect(print.max.x).toBeLessThan(backing.max.x);
      }
    } finally {
      release(subject);
    }
  });

  it("shares one atlas within each registered mount and disposes independent owner resources once", () => {
    const observer = mount();
    const rtt = mount();
    const atlas = (root: THREE.Group) => {
      const matches: THREE.MeshStandardMaterial[] = [];
      root.traverse(node => {
        if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return;
        const material: THREE.Material = node.material;
        if (material instanceof THREE.MeshStandardMaterial &&
          material.map?.name === "table-tilt-original-studio-editorial-atlas") matches.push(material);
      });
      expect(matches.length).toBeGreaterThan(6);
      expect(new Set(matches).size).toBe(1);
      return matches[0];
    };
    const first = atlas(observer);
    const second = atlas(rtt);
    const observerMap = first.map;
    const rttMap = second.map;
    if (!(observerMap instanceof THREE.DataTexture) || !(rttMap instanceof THREE.DataTexture)) {
      throw new Error("Expected a DataTexture atlas in each registered subject");
    }
    const firstDispose = vi.fn();
    const secondDispose = vi.fn();
    observerMap.addEventListener("dispose", firstDispose);
    rttMap.addEventListener("dispose", secondDispose);
    try {
      expect(first).not.toBe(second);
      expect(observerMap).not.toBe(rttMap);
      const pixels = observerMap.image.data;
      if (!pixels) throw new Error("Missing editorial atlas pixels");
      expect(pixels).toBe(rttMap.image.data);
      expect(pixels.byteLength).toBe(512 * 512 * 4);
      const observerBook = named(observer, "table-tilt-editorial-middle-volume-method").children[0] as THREE.Mesh;
      const rttBook = named(rtt, "table-tilt-editorial-middle-volume-method").children[0] as THREE.Mesh;
      expect(observerBook.geometry).not.toBe(rttBook.geometry);
    } finally {
      release(observer);
      expect(firstDispose).toHaveBeenCalledTimes(1);
      expect(secondDispose).not.toHaveBeenCalled();
      release(rtt);
      expect(secondDispose).toHaveBeenCalledTimes(1);
    }
  });
});
