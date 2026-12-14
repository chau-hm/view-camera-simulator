import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computePhysicalBlurFootprint } from "../../core/optics/computePhysicalBlurFootprint";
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
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";
import geometry from "../../scenes/interiorCornerGeometry";
import { INTERIOR_CORNER_PRESENTATION } from "../../scenes/presentation/interiorCorner";
import { CAMERA_CONSTANTS, DEFAULT_CAMERA_STATE } from "../../utils/constants";
import type { Vec3 } from "../../types/optics";

const previewFlag = "VITE_INTERIOR_CORNER_BLOCKOUT";
const worldVector = ({ x, y, z }: Vec3) => new THREE.Vector3(toWorld(x), toWorld(y), toWorld(z));
const firstIntersection = (group: THREE.Group, origin: THREE.Vector3, point: Vec3) =>
  new THREE.Raycaster(origin, worldVector(point).sub(origin).normalize())
    .intersectObject(group, true)[0];
const firstHit = (group: THREE.Group, origin: THREE.Vector3, point: Vec3) =>
  firstIntersection(group, origin, point)?.object.name;

const toMm = ({ x, y, z }: THREE.Vector3): Vec3 => ({
  x: x / toWorld(1), y: y / toWorld(1), z: z / toWorld(1),
});

afterEach(() => vi.unstubAllEnvs());

const previewSubject = () => {
  vi.stubEnv(previewFlag, "true");
  const root = createInteriorCornerGroup({ presentation: INTERIOR_CORNER_PRESENTATION });
  root.updateMatrixWorld(true);
  return root;
};

const historicalSubject = () => {
  const identity = createSceneVariantIdentity("interior-corner", 0, 1);
  const variationDescriptor = resolveSceneVariationDescriptor(interiorCornerScene, identity);
  if (!variationDescriptor) throw new Error("Missing historical Interior Corner descriptor");
  return createInteriorCornerGroup({ presentation: INTERIOR_CORNER_PRESENTATION, variationDescriptor });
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

  it("preserves contact shadows while excluding exact preview ceiling and window members", () => {
    const root = previewSubject();
    const legacy = historicalSubject();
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
      expect(part(root, "window-head").castShadow).toBe(false);
      for (const bay of [0, 1, 2]) {
        expect(part(root, `window-transom-720-${bay}`).castShadow).toBe(true);
        expect(part(root, `window-transom-2440-${bay}`).castShadow).toBe(bay !== 1);
      }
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

  it("puts each complete upright print on the outward face with the correct horizontal orientation", () => {
    const preview = previewSubject();
    const rtt = createRegisteredRttSubject("interior-corner");
    if (!rtt) throw new Error("Missing registered Ground Glass subject");
    try {
      rtt.updateMatrixWorld(true);
      for (const [name, identity, dimensions, axis] of [
        ["interior-wall-near-artwork", "near", [558, 738], "x"],
        ["interior-wall-middle-artwork", "middle", [532, 722], "x"],
        ["interior-wall-far-artwork", "far", [500, 700], "x"],
        ["interior-corner-rear-art-paper", "rear", [916, 816], "z"],
      ] as const) {
        const panel = preview.getObjectByName(name);
        const filmPanel = rtt.getObjectByName(name);
        if (!(panel instanceof THREE.Mesh) || !(filmPanel instanceof THREE.Mesh)) {
          throw new Error(`Missing mounted print ${name}`);
        }
        const map = (panel.material[1] as THREE.MeshStandardMaterial).map;
        const filmMap = (filmPanel.material[1] as THREE.MeshStandardMaterial).map;
        if (!(map instanceof THREE.DataTexture) || !(filmMap instanceof THREE.DataTexture)) {
          throw new Error(`Missing complete pixel texture for ${name}`);
        }
        expect(filmMap === map).toBe(false);
        expect(filmMap.image.data === map.image.data).toBe(true);
        expect(map.name).toBe(`interior-corner-print-${identity}`);
        expect([map.image.width, map.image.height]).toEqual(dimensions);
        expect(map.image.data?.byteLength).toBe(dimensions[0] * dimensions[1] * 4);
        expect(map.colorSpace).toBe(THREE.SRGBColorSpace);
        expect(map.generateMipmaps).toBe(true);
        expect(map.flipY).toBe(false);

        const face = bounds(panel);
        if (axis === "x") {
          const target = name.replace(/-artwork$/, "");
          const top = preview.getObjectByName(target + "-frame-top");
          const bottom = preview.getObjectByName(target + "-frame-bottom");
          const near = preview.getObjectByName(target + "-frame-near-edge");
          const far = preview.getObjectByName(target + "-frame-far-edge");
          if (!top || !bottom || !near || !far) throw new Error(`Incomplete frame ${target}`);
          for (const rail of [top, bottom]) {
            expect(bounds(rail).min.z).toBeCloseTo(bounds(near).min.z, 6);
            expect(bounds(rail).max.z).toBeCloseTo(bounds(far).max.z, 6);
          }
          expect(bounds(top).min.y).toBeCloseTo(face.max.y, 6);
          expect(bounds(bottom).max.y).toBeCloseTo(face.min.y, 6);
          expect(bounds(near).max.z).toBeCloseTo(face.min.z, 6);
          expect(bounds(far).min.z).toBeCloseTo(face.max.z, 6);
        }
        const center = face.getCenter(new THREE.Vector3());
        const horizontal = axis === "x" ? "z" : "x";
        const halfWidth = (face.max[horizontal] - face.min[horizontal]) / 2;
        const halfHeight = (face.max.y - face.min.y) / 2;
        for (const [u, v] of [[0.25, 0.25], [0.75, 0.75]]) {
          const rayOrigin = center.clone();
          rayOrigin[axis] = face.min[axis] - 1;
          rayOrigin[horizontal] += (2 * u - 1) * halfWidth * (axis === "x" ? 1 : -1);
          rayOrigin.y += (2 * v - 1) * halfHeight;
          const direction = new THREE.Vector3();
          direction[axis] = 1;
          const hit = new THREE.Raycaster(rayOrigin, direction).intersectObject(panel)[0];
          expect(hit.face?.materialIndex).toBe(1);
          expect(hit.point[axis]).toBeCloseTo(face.min[axis], 6);
          expect(hit.uv?.x).toBeCloseTo(u, 6);
          expect(hit.uv?.y).toBeCloseTo(v, 6);
        }
      }
    } finally {
      disposeInteriorCornerGroup(preview);
      disposeInteriorCornerGroup(rtt);
    }
  });

  it("preserves the first artwork surface reached by every teaching ray", () => {
    const request = { presentation: INTERIOR_CORNER_PRESENTATION };
    const legacy = historicalSubject();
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

      const lensStates = [
        reset,
        { ...reset, frontRiseMm: 33 },
        { ...reset, frontRiseMm: 33, frontSwingDeg: 3.6, focusDistanceMm: 38140 },
        { ...reset, frontRiseMm: 33, frontSwingDeg: -3.6, focusDistanceMm: 38140 },
        { ...reset, frontRiseMm: 33, frontSwingDeg: 3.6, focusDistanceMm: 38140, aperture: 11 as const },
      ].map(camera => ({
        optics: deriveOpticsState(camera, interiorCornerScene), aperture: camera.aperture,
      }));
      const views = [
        { origin: worldVector(geometry.observerCamera.position), lensState: null },
        ...lensStates.map(lensState => ({
          origin: worldVector(lensState.optics.lensCenterWorld), lensState,
        })),
      ];
      let replacedReliefHits = 0;
      let maximumDiameterDeltaPx = 0;
      for (const { origin, lensState } of views) {
        for (const target of geometry.focusTargets) {
          const panelName = `${target.id}-artwork`;
          expect(firstHit(preview, origin, target.worldPosition)).toBe(panelName);
          for (const sample of target.sampleWorldPositions ?? []) {
            const baseline = firstIntersection(legacy, origin, sample);
            const selected = firstIntersection(preview, origin, sample);
            const filmHit = firstIntersection(rtt, origin, sample);
            expect(baseline.object.name).toMatch(new RegExp(`^${target.id}-(?:artwork|frame)(?:-|$)`));

            // Preserve grazing-angle frame interceptions and the main face.
            // Only the two former raised colored strips resolve to flat paper.
            const formerRelief = [panelName + "-accent", panelName + "-line"].includes(baseline.object.name);
            const expectedName = formerRelief ? panelName : baseline.object.name;
            expect(selected.object.name).toBe(expectedName);
            expect(filmHit.object.name).toBe(expectedName);
            expect(selected.point.distanceTo(filmHit.point)).toBeLessThan(toWorld(0.001));
            if (!formerRelief) {
              expect(selected.point.distanceTo(baseline.point)).toBeLessThan(toWorld(0.001));
              continue;
            }
            replacedReliefHits++;
            expect(selected.point.x).toBeCloseTo(toWorld(2373), 6);
            expect(selected.point.x - baseline.point.x).toBeLessThanOrEqual(toWorld(29.001));
            if (!lensState) continue;
            const { optics, aperture } = lensState;
            const footprint = (point: THREE.Vector3) => computePhysicalBlurFootprint({
              objectPoint: toMm(point),
              lensCenter: optics.lensCenterWorld,
              lensPlaneNormal: optics.lensPlane.normal,
              lensPlaneBasisX: optics.rearStandardFrame.rightWorld,
              lensPlaneBasisY: optics.rearStandardFrame.upWorld,
              filmPlane: optics.filmPlane,
              filmPlaneBasisX: optics.rearStandardFrame.rightWorld,
              filmPlaneBasisY: optics.rearStandardFrame.upWorld,
              focalLengthMm: reset.focalLengthMm,
              apertureFNumber: aperture,
            });
            const oldFootprint = footprint(baseline.point);
            const newFootprint = footprint(selected.point);
            expect(oldFootprint.valid && newFootprint.valid).toBe(true);
            const semiAxisDelta = Math.max(
              Math.abs(oldFootprint.majorRadiusMm - newFootprint.majorRadiusMm),
              Math.abs(oldFootprint.minorRadiusMm - newFootprint.minorRadiusMm),
            );
            const diameterDeltaPx = 2 * semiAxisDelta * 655 / CAMERA_CONSTANTS.filmWidthMm;
            maximumDiameterDeltaPx = Math.max(maximumDiameterDeltaPx, diameterDeltaPx);
          }
        }
      }
      expect(replacedReliefHits).toBeGreaterThan(0);
      expect(maximumDiameterDeltaPx).toBeLessThan(0.125);

      const target = geometry.focusTargets[1];
      const lens = views[1].origin;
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
