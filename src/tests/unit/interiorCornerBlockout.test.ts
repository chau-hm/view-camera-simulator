import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import {
  createInteriorCornerGroup,
  disposeInteriorCornerGroup,
} from "../../render/InteriorCornerSubjectFactory";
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

describe("Interior Corner blockout", () => {
  it("grounds the major masses and connects the tabletop to its supports", () => {
    vi.stubEnv(previewFlag, "true");
    const subject = createInteriorCornerGroup({ presentation: INTERIOR_CORNER_PRESENTATION });
    const bounds = (suffix: string) => {
      const object = subject.getObjectByName(`interior-corner-${suffix}`);
      if (!object) throw new Error(`Missing blockout part ${suffix}`);
      return new THREE.Box3().setFromObject(object);
    };
    try {
      const ground = toWorld(geometry.room.floorY);
      for (const name of ["credenza-support-left", "daybed-support-front", "lamp-foot", "rug"]) {
        expect(bounds(name).min.y).toBeCloseTo(ground, 6);
      }
      expect(bounds("credenza-support-left").max.y).toBeCloseTo(bounds("console").min.y, 6);
      expect(bounds("daybed-support-front").max.y).toBeCloseTo(bounds("daybed-platform").min.y, 6);
      expect(bounds("coffee-support-front").min.y).toBeCloseTo(bounds("rug").max.y, 6);
      expect(bounds("coffee-support-front").max.y).toBeCloseTo(bounds("coffee-top").min.y, 6);
      expect(bounds("coffee-vessel").min.y).toBeCloseTo(bounds("coffee-top").max.y, 6);
      expect(bounds("coffee-top").intersectsBox(bounds("daybed-seat"))).toBe(false);
    } finally {
      disposeInteriorCornerGroup(subject);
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
