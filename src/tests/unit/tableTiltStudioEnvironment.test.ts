import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import {
  createRegisteredSceneAsset,
  disposeRegisteredSceneAsset,
  TABLE_TILT_ASSET_KEY,
} from "../../render/assets/sceneAssetRegistry";
import { toWorld } from "../../render/rttUtils";
import { resolveSceneViewportFraming } from "../../render/sceneViewFraming";
import { tableTiltScene } from "../../scenes/definitions/table-tilt";
import { TABLE_TILT_PRESENTATION } from "../../scenes/presentation/tableTilt";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";
import geometry from "../../scenes/tableTiltGeometry";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";

type Resource = THREE.BufferGeometry | THREE.Material | THREE.Texture;

const bounds = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object, true);
const center = (box: THREE.Box3) => box.getCenter(new THREE.Vector3());
const down = new THREE.Vector3(0, -1, 0);

function mount(seed?: number) {
  const scene = new THREE.Scene();
  const variationDescriptor = seed === undefined ? undefined : resolveSceneVariationDescriptor(
    tableTiltScene, createSceneVariantIdentity(tableTiltScene.id, seed, 1),
  );
  if (variationDescriptor === null) throw new Error(`Missing schema-v1 descriptor for ${seed}`);
  const subject = createRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, {
    presentation: TABLE_TILT_PRESENTATION, variationDescriptor,
  });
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

const productionObserver = () => {
  const cameraState = {
    ...DEFAULT_CAMERA_STATE,
    ...tableTiltScene.cameraPreset,
    activeSceneId: tableTiltScene.id,
  };
  const optics = deriveOpticsState(cameraState, tableTiltScene);
  const view = resolveSceneViewportFraming({
    scene: tableTiltScene,
    focalLengthMm: cameraState.focalLengthMm,
    cameraRigTransform: optics.cameraRigTransform,
  }).scene;
  // SceneRenderer's perspective at the selected desktop capture's 5:4 aspect.
  const camera = new THREE.PerspectiveCamera(45, 5 / 4, 0.01, 200);
  camera.position.fromArray(view.position);
  camera.lookAt(new THREE.Vector3().fromArray(view.target));
  camera.updateMatrixWorld(true);
  return camera;
};

const inObserverFrame = (camera: THREE.PerspectiveCamera, point: THREE.Vector3) =>
  point.clone().project(camera).toArray().every(coordinate => Math.abs(coordinate) < 1);

const legacyObserver = new THREE.Vector3(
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
      const observer = productionObserver();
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
        expect(inObserverFrame(observer, probe), prop.name).toBe(true);
        for (const [label, origin] of [["production", observer.position], ["legacy", legacyObserver]] as const) {
          const hit = firstVisibleMesh(subject, origin, probe);
          expect(hit && prop.getObjectById(hit.object.id), `${label}: ${prop.name}`).toBeDefined();
        }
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
      // Cast from the historical interior vantage through the actual window
      // extent. First hits on the frame, walls or sill props cannot count.
      const samples = 12;
      for (let row = 0; row < samples; row++) {
        for (let column = 0; column < samples; column++) {
          const point = new THREE.Vector3(
            frame.max.x,
            THREE.MathUtils.lerp(frame.min.y, frame.max.y, (row + 0.5) / samples),
            THREE.MathUtils.lerp(frame.min.z, frame.max.z, (column + 0.5) / samples),
          );
          const hit = firstVisibleMesh(subject, legacyObserver, point);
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

  it("seats the added planting in the planter and the paved courtyard border", () => {
    const subject = mount();
    try {
      const courtyard = studio(subject, "courtyard");
      const paving = studio(courtyard, "courtyard-paving");
      const planter = studio(courtyard, "courtyard-planter");
      const border = studio(courtyard, "courtyard-border-edging");
      const borderBounds = bounds(border);
      const pavingBounds = bounds(paving);
      expect(supportAt(paving, center(borderBounds), borderBounds.min.y + 0.01))
        .toBeCloseTo(borderBounds.min.y, 6);
      expect(borderBounds.min.x).toBeGreaterThan(pavingBounds.min.x);
      expect(borderBounds.max.x).toBeLessThan(pavingBounds.max.x);
      expect(borderBounds.min.z).toBeGreaterThan(pavingBounds.min.z);
      expect(borderBounds.max.z).toBeLessThan(pavingBounds.max.z);
      expect(borderBounds.intersectsBox(bounds(planter))).toBe(false);

      const wood = studio(courtyard, "courtyard-olive-branches");
      if (!(wood instanceof THREE.Mesh)) throw new Error("Missing the mounted courtyard stems");
      const backdrop = bounds(studio(courtyard, "courtyard-boundary-wall"));
      const returnWall = bounds(studio(courtyard, "courtyard-return-wall"));
      for (const part of [planter, border, wood, studio(courtyard, "courtyard-foliage")]) {
        const partBounds = bounds(part);
        expect(partBounds.min.x, part.name).toBeGreaterThan(backdrop.max.x);
        expect(partBounds.max.z, part.name).toBeLessThan(returnWall.min.z);
      }
      const vertices = wood.geometry.getAttribute("position");
      const point = new THREE.Vector3();
      for (const [bed, soilName] of [
        [planter, "courtyard-planter-soil"],
        [border, "courtyard-border-soil"],
      ] as const) {
        const soil = studio(courtyard, soilName);
        const soilBounds = bounds(soil);
        const bedBounds = bounds(bed);
        expect(bedBounds.containsBox(soilBounds), soil.name).toBe(true);
        expect(soilBounds.max.y, soil.name).toBeLessThan(bedBounds.max.y);

        // Locate the lowest stem vertices over the actual soil footprint.
        // The roots must reach the soil without passing through its bottom.
        const root = new THREE.Vector3(0, Infinity, 0);
        for (let index = 0; index < vertices.count; index++) {
          point.fromBufferAttribute(vertices, index).applyMatrix4(wood.matrixWorld);
          if (
            point.x > soilBounds.min.x && point.x < soilBounds.max.x &&
            point.z > soilBounds.min.z && point.z < soilBounds.max.z &&
            point.y < root.y
          ) root.copy(point);
        }
        expect(root.y, soil.name).toBeGreaterThanOrEqual(soilBounds.min.y - 1e-6);
        expect(root.y, soil.name).toBeLessThan(soilBounds.max.y);
        expect(supportAt(soil, root, soilBounds.max.y + 0.01), soil.name)
          .toBeCloseTo(soilBounds.max.y, 6);
      }

      const borderSoil = bounds(studio(courtyard, "courtyard-border-soil"));
      expect(supportAt(border, center(borderSoil), borderSoil.min.y + 0.01))
        .toBeCloseTo(borderSoil.min.y, 6);
    } finally {
      release(subject);
    }
  });

  it("sees four courtyard openings and foreground and background depth in the production Observer frame", () => {
    const subject = mount();
    try {
      const observer = productionObserver();
      const courtyard = studio(subject, "courtyard");
      const frame = bounds(studio(subject, "window-frame"));
      const mullion = studio(subject, "window-mullion");
      const transom = studio(subject, "window-transom");
      const mullionBounds = bounds(mullion);
      const transomBounds = bounds(transom);
      const sideWall = bounds(studio(subject, "side-wall"));
      const foreground = studio(courtyard, "courtyard-foliage");
      const background = ["courtyard-boundary-wall", "courtyard-boundary-coping"]
        .map(name => studio(courtyard, name));
      const foregroundDepths: number[] = [];
      const backgroundDepths: number[] = [];

      const paneHeights = [[frame.min.y, transomBounds.min.y], [transomBounds.max.y, frame.max.y]];
      const paneWidths = [[frame.min.z, mullionBounds.min.z], [mullionBounds.max.z, frame.max.z]];
      const samples = 8;
      for (const [rowIndex, [minY, maxY]] of paneHeights.entries()) {
        for (const [columnIndex, [minZ, maxZ]] of paneWidths.entries()) {
          let clearRays = 0;
          let exteriorHits = 0;
          for (let row = 0; row < samples; row++) {
            for (let column = 0; column < samples; column++) {
              const point = new THREE.Vector3(
                frame.max.x,
                THREE.MathUtils.lerp(minY, maxY, (row + 0.5) / samples),
                THREE.MathUtils.lerp(minZ, maxZ, (column + 0.5) / samples),
              );
              if (!inObserverFrame(observer, point)) continue;
              const hit = firstVisibleMesh(subject, observer.position, point);
              if (!hit) {
                clearRays++;
                continue;
              }
              if (!courtyard.getObjectById(hit.object.id) || hit.point.x >= sideWall.min.x) continue;
              clearRays++;
              exteriorHits++;
              if (foreground.getObjectById(hit.object.id)) foregroundDepths.push(hit.point.x);
              if (background.some(part => part.getObjectById(hit.object.id))) backgroundDepths.push(hit.point.x);
            }
          }
          const pane = `pane ${rowIndex + 1}, ${columnIndex + 1}`;
          expect(clearRays, pane).toBeGreaterThan(samples * samples / 2);
          expect(exteriorHits, pane).toBeGreaterThan(0);
        }
      }
      expect(foregroundDepths.length).toBeGreaterThanOrEqual(samples);
      expect(backgroundDepths.length).toBeGreaterThanOrEqual(samples);
      const revealDepth = sideWall.max.x - sideWall.min.x;
      expect(Math.min(...backgroundDepths)).toBeLessThan(Math.max(...foregroundDepths) - revealDepth);

      const transomProbe = center(transomBounds);
      transomProbe.z = (transomBounds.min.z + mullionBounds.min.z) / 2;
      for (const [divider, point] of [[mullion, center(mullionBounds)], [transom, transomProbe]] as const) {
        expect(inObserverFrame(observer, point), divider.name).toBe(true);
        expect(firstVisibleMesh(subject, observer.position, point)?.object.name).toBe(divider.name);
      }
    } finally {
      release(subject);
    }
  });

  it.each([undefined, 0, 1, 2, 284719, 0xffff_ffff, 3992625827])(
    "keeps each primary diagnostic visible in the production Observer frame for seed %s",
    seed => {
    const subject = mount(seed);
    try {
      const observer = productionObserver();
      const diagnosticNames = [/-focus-card-/, /-line-/, /-chart-/];
      for (const [index, assembly] of geometry.subjects.entries()) {
        const { x, y, z } = assembly.focusDetailProbeWorld;
        const sample = new THREE.Vector3(toWorld(x), toWorld(y), toWorld(z));
        const diagnostic = new THREE.Raycaster(sample, down, 0, toWorld(10))
          .intersectObject(named(subject, assembly.semanticName + "-anchor"), true)[0];
        expect(diagnostic?.object.name, assembly.semanticName).toMatch(diagnosticNames[index]);
        expect(inObserverFrame(observer, diagnostic.point), assembly.semanticName).toBe(true);
        expect(firstVisibleMesh(subject, observer.position, diagnostic.point)?.object.name)
          .toBe(diagnostic.object.name);
      }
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
