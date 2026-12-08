import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import {
  createInteriorCornerGroup,
  disposeInteriorCornerGroup,
} from "../../render/InteriorCornerSubjectFactory";
import { configureTeachingShadowParticipation } from "../../render/TeachingLighting";
import { collectSceneGraphCapacity } from "../../render/sceneCapacityProfiling";
import { projectWorldPointToFilmPlaneGroundGlass } from "../../render/groundGlassFilmPlaneProjection";
import { createRegisteredRttSubject } from "../../render/sceneSubjectRegistry";
import { toWorld } from "../../render/rttUtils";
import { interiorCornerScene } from "../../scenes/definitions/interior-corner";
import geometry from "../../scenes/interiorCornerGeometry";
import { INTERIOR_CORNER_PRESENTATION } from "../../scenes/presentation/interiorCorner";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";
import type { Vec3 } from "../../types/optics";

const previewFlag = "VITE_INTERIOR_CORNER_BLOCKOUT";
const worldVector = ({ x, y, z }: Vec3) => new THREE.Vector3(toWorld(x), toWorld(y), toWorld(z));
const firstHit = (group: THREE.Group, origin: THREE.Vector3, point: Vec3) =>
  new THREE.Raycaster(origin, worldVector(point).sub(origin).normalize())
    .intersectObject(group, true)[0]?.object.name;

afterEach(() => vi.unstubAllEnvs());

const previewSubject = () => {
  vi.stubEnv(previewFlag, "true");
  const root = createInteriorCornerGroup({ presentation: INTERIOR_CORNER_PRESENTATION });
  root.updateMatrixWorld(true);
  return root;
};

const part = (root: THREE.Group, suffix: string) => {
  const object = root.getObjectByName(`interior-corner-${suffix}`);
  if (!object) throw new Error(`Missing preview part ${suffix}`);
  return object;
};

const bounds = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object);

function restsOn(object: THREE.Object3D, support: THREE.Box3) {
  const base = bounds(object);
  const tolerance = toWorld(1);
  return Math.abs(base.min.y - support.max.y) <= tolerance &&
    base.min.x >= support.min.x - tolerance && base.max.x <= support.max.x + tolerance &&
    base.min.z >= support.min.z - tolerance && base.max.z <= support.max.z + tolerance;
}

function ownedResources(group: THREE.Group) {
  const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    resources.add(object.geometry);
    const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      resources.add(material);
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) resources.add(value);
      }
    }
  });
  return resources;
}

afterEach(() => vi.restoreAllMocks());

describe("Interior Corner canonical preview", () => {
  it("fits the built furniture and props to their supports", () => {
    const root = previewSubject();
    const object = (suffix: string) => part(root, suffix);
    const box = (suffix: string) => bounds(object(suffix));
    try {
      const floor = box("floor");
      for (const foot of [
        "credenza-support-left-front", "credenza-support-left-rear",
        "credenza-support-right-front", "credenza-support-right-rear",
        "daybed-foot-front-left", "daybed-foot-front-right",
        "daybed-foot-back-left", "daybed-foot-back-right",
        "lamp-foot-0", "lamp-foot-1", "lamp-foot-2", "rug",
      ]) expect(restsOn(object(foot), floor), foot).toBe(true);
      for (const side of ["left", "right"]) {
        expect(box(`console-side-${side}`).max.y).toBeCloseTo(box("console-top").min.y, 6);
        expect(box(`console-side-${side}`).min.y).toBeCloseTo(box("console-bottom").max.y, 6);
        expect(box(`credenza-support-${side}-front`).max.y).toBeCloseTo(box("console-bottom").min.y, 6);
      }
      expect(box("credenza-door-left").intersectsBox(box("credenza-drawer-middle"))).toBe(false);
      expect(box("daybed-support-front").max.y).toBeCloseTo(box("daybed-platform").min.y, 6);
      expect(restsOn(object("daybed-seat"), box("daybed-platform"))).toBe(true);
      expect(box("daybed-bolster").min.y).toBeCloseTo(box("daybed-quilt-left-5").max.y, 6);
      for (const index of [0, 1, 2]) {
        expect(box(`lamp-leg-${index}`).intersectsBox(box(`lamp-foot-${index}`))).toBe(true);
        expect(box(`lamp-leg-${index}`).intersectsBox(box("lamp-lower-collar"))).toBe(true);
      }
      expect(box("lamp-lower-collar").intersectsBox(box("lamp-shade"))).toBe(true);
      for (const end of ["front", "back"]) {
        const name = `coffee-support-${end}`;
        expect(restsOn(object(name), box("rug-pile"))).toBe(true);
        expect(box(name).max.y).toBeCloseTo(box("coffee-top").min.y, 6);
      }
      for (const name of ["display-vessel", "display-bowl", "display-book-lower-lower-cover", "collector-sculpture-plinth"]) {
        expect(restsOn(object(name), box("console-top")), name).toBe(true);
      }
      for (const name of ["coffee-vessel", "coffee-book-lower-lower-cover"]) {
        expect(restsOn(object(name), box("coffee-top")), name).toBe(true);
      }
      for (const stack of ["display", "coffee"]) {
        expect(box(`${stack}-book-upper-lower-cover`).min.y).toBeCloseTo(box(`${stack}-book-lower-upper-cover`).max.y, 6);
      }
      expect(restsOn(object("collector-sculpture-loop"), box("collector-sculpture-plinth"))).toBe(true);
      const furniture = ["credenza", "daybed", "coffee-table", "lamp"];
      furniture.forEach((name, index) => {
        for (const neighbor of furniture.slice(index + 1)) {
          expect(box(name).intersectsBox(box(neighbor)), `${name} and ${neighbor}`).toBe(false);
        }
      });

      const vessel = object("coffee-vessel");
      vessel.position.y += toWorld(10);
      expect(restsOn(vessel, box("coffee-top"))).toBe(false);
    } finally {
      disposeInteriorCornerGroup(root);
    }
  });

  it("keeps the sculptural and storage openings in the built geometry", () => {
    const root = previewSubject();
    try {
      const door = part(root, "credenza-door-left");
      const pocket = part(root, "credenza-door-left-core");
      const center = door.getWorldPosition(new THREE.Vector3());
      const castFromFront = (object: THREE.Object3D, point: THREE.Vector3) =>
        new THREE.Raycaster(point, new THREE.Vector3(0, 0, 1)).intersectObject(object);
      const frontOfPull = center.clone().add(worldVector({ x: 310, y: 111, z: -80 }));
      expect(castFromFront(door, frontOfPull)).toHaveLength(0);
      expect(castFromFront(pocket, frontOfPull).length).toBeGreaterThan(0);
      expect(castFromFront(door, frontOfPull.clone().add(worldVector({ x: -40, y: 0, z: 0 }))).length).toBeGreaterThan(0);

      const loop = part(root, "collector-sculpture-loop");
      const insideLoop = loop.getWorldPosition(new THREE.Vector3()).add(worldVector({ x: 0, y: 129, z: -100 }));
      expect(castFromFront(loop, insideLoop)).toHaveLength(0);
      expect(castFromFront(loop, insideLoop.clone().add(worldVector({ x: -59, y: 0, z: 0 }))).length).toBeGreaterThan(0);
      for (const name of ["display-vessel", "coffee-vessel", "display-bowl"]) {
        const vessel = part(root, name);
        const opening = vessel.getWorldPosition(new THREE.Vector3());
        const vesselBounds = bounds(vessel);
        opening.y = vesselBounds.max.y + toWorld(20);
        const bottom = new THREE.Raycaster(opening, new THREE.Vector3(0, -1, 0)).intersectObject(vessel)[0];
        expect(bottom).toBeDefined();
        expect(bottom.point.y).toBeLessThan(vesselBounds.getCenter(new THREE.Vector3()).y);
      }
    } finally {
      disposeInteriorCornerGroup(root);
    }
  });

  it("limits the shared shadow exclusions to the preview ceiling and vertical window framing", () => {
    const root = previewSubject();
    vi.stubEnv(previewFlag, "false");
    const legacy = createInteriorCornerGroup({ presentation: INTERIOR_CORNER_PRESENTATION });
    try {
      configureTeachingShadowParticipation(root);
      configureTeachingShadowParticipation(legacy);
      for (const name of ["ceiling", "daylight-edge-beam", "preview-upper-trim",
        "ceiling-beam-4000", "ceiling-beam-6300", "ceiling-beam-8600", "ceiling-beam-10760"]) {
        expect(part(root, name).castShadow, name).toBe(false);
      }
      const window = part(root, "daylight-window");
      const verticalFraming = window.children.filter(object => object.name.startsWith("interior-corner-window-post-"));
      expect(verticalFraming).toHaveLength(10);
      for (const object of verticalFraming) expect(object.castShadow, object.name).toBe(false);
      expect(part(root, "window-sill").castShadow).toBe(true);
      expect(part(root, "window-transom-720-0").castShadow).toBe(true);
      expect(part(root, "garden-rear-wall").castShadow).toBe(true);
      expect(part(legacy, "side-cornice").castShadow).toBe(true);
      expect(root.getObjectByName("interior-wall-near-frame-top")?.castShadow).toBe(true);
      expect(part(root, "credenza-support-left-front").castShadow).toBe(true);
      expect(part(root, "floor").receiveShadow).toBe(true);
    } finally {
      disposeInteriorCornerGroup(root);
      disposeInteriorCornerGroup(legacy);
    }
  });

  it("builds equivalent independent subject resources and releases each one once", () => {
    const preview = previewSubject();
    const rtt = createRegisteredRttSubject("interior-corner");
    if (!rtt) {
      disposeInteriorCornerGroup(preview);
      throw new Error("Missing registered Ground Glass subject");
    }
    let previewReleased = false;
    let rttReleased = false;
    try {
      expect(collectSceneGraphCapacity(rtt)).toEqual(collectSceneGraphCapacity(preview));
      const viewportResources = ownedResources(preview);
      const rttResources = ownedResources(rtt);
      for (const resource of viewportResources) expect(rttResources.has(resource)).toBe(false);
      for (const geometry of viewportResources) {
        if (!(geometry instanceof THREE.BufferGeometry)) continue;
        expect(geometry.attributes.position.count).toBeGreaterThan(0);
        expect(geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
      }
      const viewportDisposals = [...viewportResources].map(resource => vi.spyOn(resource, "dispose"));
      const rttDisposals = [...rttResources].map(resource => vi.spyOn(resource, "dispose"));
      disposeInteriorCornerGroup(preview);
      previewReleased = true;
      for (const spy of viewportDisposals) expect(spy).toHaveBeenCalledOnce();
      for (const spy of rttDisposals) expect(spy).not.toHaveBeenCalled();
      disposeInteriorCornerGroup(rtt);
      rttReleased = true;
      for (const spy of rttDisposals) expect(spy).toHaveBeenCalledOnce();
    } finally {
      if (!previewReleased) disposeInteriorCornerGroup(preview);
      if (!rttReleased) disposeInteriorCornerGroup(rtt);
    }
  });

  it("preserves the first artwork surface reached by every teaching ray", () => {
    const request = { presentation: INTERIOR_CORNER_PRESENTATION };
    vi.stubEnv(previewFlag, "false");
    const legacy = createInteriorCornerGroup(request);
    vi.stubEnv(previewFlag, "true");
    const preview = createInteriorCornerGroup(request);
    const rtt = createRegisteredRttSubject("interior-corner");
    if (!rtt) throw new Error("Missing registered Ground Glass subject");
    try {
      for (const group of [legacy, preview, rtt]) group.updateMatrixWorld(true);
      expect(legacy.getObjectByName("interior-corner-coffee-top")).toBeUndefined();
      const coffeeTop = preview.getObjectByName("interior-corner-coffee-top") as THREE.Mesh;
      const rttCoffeeTop = rtt.getObjectByName("interior-corner-coffee-top") as THREE.Mesh;
      expect(coffeeTop).toBeInstanceOf(THREE.Mesh);
      expect(rttCoffeeTop).toBeInstanceOf(THREE.Mesh);
      expect(rttCoffeeTop.geometry).not.toBe(coffeeTop.geometry);
      expect(rttCoffeeTop.material).not.toBe(coffeeTop.material);

      const reset = { ...DEFAULT_CAMERA_STATE, ...interiorCornerScene.cameraPreset };
      const film = deriveOpticsState(reset, interiorCornerScene);
      const filmCorners = film.filmPlaneCornersWorld;
      if (!filmCorners) throw new Error("Missing physical film corners");
      const projections = geometry.wallDetails.map(detail => {
        const liveSurface = preview.getObjectByName(`${detail.id}-artwork`);
        if (!liveSurface) throw new Error(`Missing live surface ${detail.id}`);
        const face = new THREE.Box3().setFromObject(liveSurface);
        return [face.min.y, face.max.y].flatMap(y => [face.min.z, face.max.z].map(z =>
          projectWorldPointToFilmPlaneGroundGlass({
            worldPoint: { x: face.min.x / toWorld(1), y: y / toWorld(1), z: z / toWorld(1) },
            lensCenterWorld: film.lensCenterWorld,
            filmPlaneCornersWorld: filmCorners,
          }),
        ));
      });
      expect(projections[0].some(corner => corner.visible)).toBe(true);
      expect(projections[0].some(corner => !corner.visible)).toBe(true);
      expect(projections.slice(1).every(patch => patch.every(corner => corner.visible))).toBe(true);
      const width = (corners: typeof projections[number]) =>
        Math.max(...corners.map(corner => corner.uRaw)) - Math.min(...corners.map(corner => corner.uRaw));
      expect(width(projections[0])).toBeGreaterThan(width(projections[1]));
      expect(width(projections[1])).toBeGreaterThan(width(projections[2]));

      const origins = [
        worldVector(geometry.observerCamera.position),
        ...[
          reset,
          { ...reset, frontRiseMm: 33 },
          { ...reset, frontRiseMm: 33, frontSwingDeg: 3.6, focusDistanceMm: 38140 },
          { ...reset, frontRiseMm: 33, frontSwingDeg: -3.6, focusDistanceMm: 38140 },
        ].map(camera => worldVector(deriveOpticsState(camera, interiorCornerScene).lensCenterWorld)),
      ];
      for (const origin of origins) {
        for (const target of geometry.focusTargets) {
          expect(firstHit(legacy, origin, target.worldPosition)).toMatch(
            new RegExp(`^${target.id}-artwork(?:-|$)`),
          );
          for (const sample of target.sampleWorldPositions ?? []) {
            // At grazing angles a legacy frame rail can be the first hit at
            // the panel's edge. Keep that baseline geometry as well as the
            // exposed center rather than changing the diagnostic surface.
            const baselineHit = firstHit(legacy, origin, sample);
            expect(baselineHit).toMatch(new RegExp(`^${target.id}-(?:artwork|frame)(?:-|$)`));
            expect(firstHit(preview, origin, sample)).toBe(baselineHit);
            expect(firstHit(rtt, origin, sample)).toBe(baselineHit);
          }
        }
      }
      const target = geometry.focusTargets[1];
      const lens = origins[1];
      const blocker = new THREE.Mesh(
        new THREE.BoxGeometry(toWorld(400), toWorld(400), toWorld(400)),
        new THREE.MeshBasicMaterial(),
      );
      blocker.name = "inserted-occluder";
      blocker.position.copy(lens).lerp(worldVector(target.worldPosition), 0.55);
      preview.add(blocker);
      preview.updateMatrixWorld(true);
      expect(firstHit(preview, lens, target.worldPosition)).toBe(blocker.name);
    } finally {
      for (const group of [legacy, preview, rtt]) disposeInteriorCornerGroup(group);
    }
  });
});
