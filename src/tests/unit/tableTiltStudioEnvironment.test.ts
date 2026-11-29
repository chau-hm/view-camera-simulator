import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import {
  createRegisteredSceneAsset,
  disposeRegisteredSceneAsset,
  TABLE_TILT_ASSET_KEY,
} from "../../render/assets/sceneAssetRegistry";
import { toWorld } from "../../render/rttUtils";
import { TABLE_TILT_PRESENTATION } from "../../scenes/presentation/tableTilt";
import geometry from "../../scenes/tableTiltGeometry";

type Resource = THREE.BufferGeometry | THREE.Material | THREE.Texture;

const bounds = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object, true);
const center = (box: THREE.Box3) => box.getCenter(new THREE.Vector3());
const down = new THREE.Vector3(0, -1, 0);

function mount() {
  const scene = new THREE.Scene();
  const subject = createRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, { presentation: TABLE_TILT_PRESENTATION });
  scene.add(subject);
  scene.updateMatrixWorld(true);
  return subject;
}

function release(subject: THREE.Group) {
  subject.removeFromParent();
  disposeRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, subject);
}

function named(root: THREE.Object3D, name: string) {
  const object = root.getObjectByName(name);
  if (!object) throw new Error(`Missing mounted part ${name}`);
  return object;
}

const studio = (root: THREE.Object3D, name: string) => named(root, "table-tilt-studio-" + name);

function supportAt(support: THREE.Object3D, { x, z }: THREE.Vector3, fromY: number) {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, fromY, z), down);
  return ray.intersectObject(support, true)[0]?.point.y;
}

function firstVisibleMesh(root: THREE.Object3D, origin: THREE.Vector3, through: THREE.Vector3) {
  const ray = new THREE.Raycaster(origin, through.clone().sub(origin).normalize());
  return ray.intersectObject(root, true).find(({ object, face }) => {
    if (!(object instanceof THREE.Mesh)) return false;
    for (let ancestor: THREE.Object3D | null = object; ancestor; ancestor = ancestor.parent) {
      if (!ancestor.visible) return false;
    }
    const material: THREE.Material | undefined = Array.isArray(object.material)
      ? object.material[face?.materialIndex ?? 0]
      : object.material;
    return material?.visible && material.opacity > 0;
  });
}

function surfaceMaterial(mesh: THREE.Object3D): THREE.MeshStandardMaterial {
  if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshStandardMaterial)) {
    throw new Error(`Expected a mounted surface material on ${mesh.name}`);
  }
  return mesh.material;
}

const observer = new THREE.Vector3(
  toWorld(geometry.observerCamera.position.x),
  toWorld(geometry.observerCamera.position.y),
  toWorld(geometry.observerCamera.position.z),
);

describe("the mounted Table Tilt environment", () => {
  it("rests the runner on the floor with the workbench feet and joinery clear", () => {
    const subject = mount();
    try {
      const runner = studio(subject, "runner");
      const textile = bounds(runner);
      const floor = named(subject, "table-tilt-floor");
      const floorBounds = bounds(floor);
      const floorY = toWorld(geometry.floor.center.y);
      const workbench = bounds(named(subject, "table-tilt-tabletop"));
      expect(textile.min.y).toBeCloseTo(floorY, 6);
      expect(textile.max.y).toBeGreaterThan(floorY);
      expect(floorBounds.containsPoint(new THREE.Vector3(textile.min.x, floorBounds.min.y, textile.min.z))).toBe(true);
      expect(floorBounds.containsPoint(new THREE.Vector3(textile.max.x, floorBounds.min.y, textile.max.z))).toBe(true);
      for (const offset of [0.25, 0.75]) {
        const probe = new THREE.Vector3(
          center(textile).x, 0, THREE.MathUtils.lerp(textile.min.z, textile.max.z, offset),
        );
        const textileTop = supportAt(runner, probe, textile.max.y + 0.01);
        expect(textileTop).toBeGreaterThan(floorY);
        expect(supportAt(floor, probe, textile.max.y)).toBeCloseTo(textile.min.y, 6);
      }
      expect(textile.min.x).toBeGreaterThan(workbench.min.x);
      expect(textile.max.x).toBeLessThan(workbench.max.x);
      expect(textile.min.z).toBeLessThan(center(workbench).z);
      expect(textile.max.z).toBeGreaterThan(center(workbench).z);

      for (const support of geometry.tableSupports) {
        const foot = named(subject, `table-tilt-support-${support.id}`);
        const footBounds = bounds(foot);
        const footCenter = center(footBounds);
        expect(footCenter.x, foot.name).toBeCloseTo(toWorld(support.center.x), 6);
        expect(footCenter.z, foot.name).toBeCloseTo(toWorld(support.center.z), 6);
        expect(supportAt(floor, footCenter, textile.max.y), foot.name).toBeCloseTo(footBounds.min.y, 6);
        expect(footBounds.intersectsBox(textile), foot.name).toBe(false);
      }
      const context = named(subject, "table-tilt-context-structure");
      for (const joint of context.children.filter(child => child.name.includes("stretcher"))) {
        expect(bounds(joint).intersectsBox(textile), joint.name).toBe(false);
      }
    } finally {
      release(subject);
    }
  });

  it("supports both visible sill props and keeps them clear of the window joinery", () => {
    const subject = mount();
    try {
      const sill = studio(subject, "window-sill");
      const sillBounds = bounds(sill);
      const vase = studio(subject, "sill-vase");
      const publications = studio(subject, "sill-publications");
      const frameDividers = ["window-mullion", "window-transom"].map(part => bounds(studio(subject, part)));
      for (const prop of [vase, publications]) {
        const propBounds = bounds(prop);
        const probe = center(propBounds);
        expect(propBounds.min.x, prop.name).toBeGreaterThan(sillBounds.min.x);
        expect(propBounds.max.x, prop.name).toBeLessThan(sillBounds.max.x);
        expect(propBounds.min.z, prop.name).toBeGreaterThan(sillBounds.min.z);
        expect(propBounds.max.z, prop.name).toBeLessThan(sillBounds.max.z);
        expect(supportAt(sill, probe, propBounds.min.y + 0.01), prop.name).toBeCloseTo(propBounds.min.y, 6);
        for (const divider of frameDividers) expect(propBounds.intersectsBox(divider), prop.name).toBe(false);
        const hit = firstVisibleMesh(subject, observer, probe);
        expect(hit && prop.getObjectById(hit.object.id), prop.name).toBeDefined();
      }
      expect(bounds(vase).intersectsBox(bounds(publications))).toBe(false);
    } finally {
      release(subject);
    }
  });

  it("places opaque courtyard geometry past the reveal and exposes foreground and background depth through the panes", () => {
    const subject = mount();
    try {
      const sideWall = bounds(studio(subject, "side-wall"));
      const frame = bounds(studio(subject, "window-frame"));
      const courtyard = studio(subject, "courtyard");
      const planter = studio(courtyard, "courtyard-planter");
      const foliage = studio(courtyard, "courtyard-foliage");
      const planterBounds = bounds(planter);
      const paving = studio(courtyard, "courtyard-paving");
      expect(bounds(courtyard).max.x).toBeLessThanOrEqual(sideWall.min.x + 1e-6);
      expect(supportAt(paving, center(planterBounds), planterBounds.min.y + 0.01))
        .toBeCloseTo(planterBounds.min.y, 6);
      expect(bounds(foliage).max.y).toBeGreaterThan(planterBounds.max.y);
      courtyard.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        const materials: THREE.Material[] = [object.material].flat();
        for (const material of materials) {
          expect(material.transparent, object.name).toBe(false);
          expect(material.opacity, object.name).toBe(1);
          expect(material.alphaTest, object.name).toBe(0);
        }
      });

      const foreground: number[] = [];
      const background: number[] = [];
      // Cast from the canonical interior vantage through the actual window
      // extent. First hits on the frame, walls or sill props cannot count.
      const samples = 12;
      for (let row = 0; row < samples; row++) {
        for (let column = 0; column < samples; column++) {
          const point = new THREE.Vector3(
            frame.max.x,
            THREE.MathUtils.lerp(frame.min.y, frame.max.y, (row + 0.5) / samples),
            THREE.MathUtils.lerp(frame.min.z, frame.max.z, (column + 0.5) / samples),
          );
          const hit = firstVisibleMesh(subject, observer, point);
          if (!hit || !courtyard.getObjectById(hit.object.id)) continue;
          const isForeground = planter.getObjectById(hit.object.id) || foliage.getObjectById(hit.object.id);
          (isForeground ? foreground : background).push(hit.point.x);
        }
      }
      expect(foreground.length).toBeGreaterThan(0);
      expect(background.length).toBeGreaterThan(0);
      const revealDepth = sideWall.max.x - sideWall.min.x;
      expect(Math.min(...background)).toBeLessThan(Math.max(...foreground) - revealDepth);
    } finally {
      release(subject);
    }
  });

  it("owns the mapped environment resources per mount and releases each resource exactly once", () => {
    const observerSubject = mount();
    const groundGlassSubject = mount();
    const resources = (subject: THREE.Group) => {
      const floor = named(subject, "table-tilt-floor");
      const plaster = studio(subject, "side-wall");
      const surfaces = [floor, plaster, studio(subject, "runner-weave")];
      for (const surface of surfaces) {
        expect(surfaceMaterial(surface).map, surface.name).toBeInstanceOf(THREE.Texture);
      }
      const rearWall = studio(subject, "rear-wall");
      expect(surfaceMaterial(rearWall)).toBe(surfaceMaterial(plaster));

      const nodes = [
        floor, plaster, rearWall, studio(subject, "sill-vase"), studio(subject, "sill-dried-stems"), studio(subject, "sill-publications"),
        studio(subject, "courtyard"), studio(subject, "runner"),
      ];
      const owned = new Set<Resource>();
      for (const node of nodes) node.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        owned.add(object.geometry);
        const materials: THREE.Material[] = [object.material].flat();
        for (const material of materials) {
          owned.add(material);
          if (!(material instanceof THREE.MeshStandardMaterial)) continue;
          for (const map of [material.map, material.normalMap, material.roughnessMap, material.bumpMap]) {
            if (map) owned.add(map);
          }
        }
      });
      return { owned, floorMap: surfaceMaterial(floor).map };
    };
    const watch = (owned: Set<Resource>) => [...owned].map(resource => {
      const dispose = vi.fn();
      resource.addEventListener("dispose", dispose);
      return dispose;
    });

    let observerReleased = false;
    let groundGlassDisposals: ReturnType<typeof watch> = [];
    try {
      const first = resources(observerSubject);
      const second = resources(groundGlassSubject);
      for (const resource of first.owned) expect(second.owned.has(resource)).toBe(false);
      const observerMap = first.floorMap;
      const groundGlassMap = second.floorMap;
      if (!(observerMap instanceof THREE.DataTexture) || !(groundGlassMap instanceof THREE.DataTexture)) {
        throw new Error("Expected authored oak floor pixel data on both scene mounts");
      }
      expect(observerMap.image.data?.byteLength).toBeGreaterThan(0);
      expect(observerMap.image.data).toBe(groundGlassMap.image.data);
      const observerDisposals = watch(first.owned);
      groundGlassDisposals = watch(second.owned);
      observerReleased = true;
      release(observerSubject);
      for (const dispose of observerDisposals) expect(dispose).toHaveBeenCalledTimes(1);
      for (const dispose of groundGlassDisposals) expect(dispose).not.toHaveBeenCalled();
    } finally {
      if (!observerReleased) release(observerSubject);
      release(groundGlassSubject);
    }
    for (const dispose of groundGlassDisposals) expect(dispose).toHaveBeenCalledTimes(1);
  });
});
