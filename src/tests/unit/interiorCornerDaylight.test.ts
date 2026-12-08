import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import {
  createInteriorCornerGroup,
  disposeInteriorCornerGroup,
} from "../../render/InteriorCornerSubjectFactory";
import { configureGroundGlassCamera } from "../../render/configureGroundGlassCamera";
import { getGroundGlassClipRangeWorld } from "../../render/groundGlassRttScenes";
import { toWorld } from "../../render/rttUtils";
import { interiorCornerScene } from "../../scenes/definitions/interior-corner";
import { INTERIOR_CORNER_PRESENTATION } from "../../scenes/presentation/interiorCorner";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";

const request = { presentation: INTERIOR_CORNER_PRESENTATION };
const prefix = "interior-corner-";
const find = (root: THREE.Group, name: string) => {
  const part = root.getObjectByName(prefix + name);
  if (!part) throw Error(`Missing daylight part ${name}`);
  return part;
};
const bounds = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object);
const preview = () => {
  vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", "true");
  const root = createInteriorCornerGroup(request);
  root.updateMatrixWorld(true);
  return root;
};
const reset = { ...DEFAULT_CAMERA_STATE, ...interiorCornerScene.cameraPreset };
const rise = { ...reset, frontRiseMm: 33 };
const aligned = { ...rise, frontSwingDeg: 3.6, focusDistanceMm: 38140 };

afterEach(() => vi.unstubAllEnvs());

describe("Interior Corner daylight context", () => {
  it("connects the timber opening to the floor, ceiling header and rear wall", () => {
    const root = preview();
    try {
      const sill = bounds(find(root, "window-sill"));
      const head = bounds(find(root, "window-head"));
      const plinth = bounds(find(root, "window-plinth"));
      expect(plinth.min.y).toBeCloseTo(bounds(find(root, "floor")).max.y, 6);
      expect(plinth.max.y).toBeCloseTo(sill.min.y, 6);
      expect(head.max.y).toBeCloseTo(bounds(find(root, "daylight-edge-beam")).min.y, 6);
      expect(head.max.z).toBeCloseTo(bounds(find(root, "back-wall")).min.z, 6);
      for (const index of [0, 1, 2, 3]) {
        const post = bounds(find(root, `window-post-${index}`));
        expect(post.min.y).toBeCloseTo(sill.max.y, 6);
        expect(post.max.y).toBeCloseTo(head.min.y, 6);
      }
      const garden = bounds(find(root, "garden"));
      const floor = bounds(find(root, "floor"));
      expect(garden.max.x).toBeCloseTo(floor.min.x, 6);
      const terrace = bounds(find(root, "garden-terrace-slab-0"));
      const step = floor.max.y - terrace.max.y;
      expect(step).toBeGreaterThan(toWorld(40));
      expect(step).toBeLessThan(toWorld(150));
      const riser = bounds(find(root, "garden-terrace-riser"));
      expect(riser.max.x).toBeCloseTo(floor.min.x, 6);
      expect(riser.max.y).toBeGreaterThan(floor.min.y);
      expect(riser.min.y).toBeLessThan(terrace.max.y);
    } finally {
      disposeInteriorCornerGroup(root);
    }
  });

  it("renders a physically reachable rear garden sightline through the open bay", () => {
    const root = preview();
    const optics = deriveOpticsState(reset, interiorCornerScene);
    const camera = new THREE.PerspectiveCamera();
    const clip = getGroundGlassClipRangeWorld(interiorCornerScene, optics.lensCenterWorld);
    try {
      expect(configureGroundGlassCamera(camera, optics, clip.near, clip.far).ok).toBe(true);
      const point = new THREE.Vector3(toWorld(-3720), toWorld(170), toWorld(11760));
      const ray = new THREE.Raycaster(camera.position, point.clone().sub(camera.position).normalize());
      const hit = ray.intersectObject(root, true)[0];
      expect(hit.object.name).toBe(prefix + "garden-rear-wall");
      const ndc = hit.point.clone().project(camera);
      expect(Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z))).toBeLessThan(1);

      // Move a real timber post into the same clear sightline to validate
      // that the visibility test detects a blocked aperture.
      const post = find(root, "window-post-0");
      const windowCrossing = (post.position.x - camera.position.x) / (point.x - camera.position.x);
      post.position.z = THREE.MathUtils.lerp(camera.position.z, point.z, windowCrossing);
      root.updateMatrixWorld(true);
      expect(ray.intersectObject(root, true)[0].object).toBe(post);
    } finally {
      disposeInteriorCornerGroup(root);
    }
  });

  it("fits the actual garden assembly inside the existing film depth across guided states", () => {
    const root = preview();
    const garden = find(root, "garden");
    try {
      for (const value of [reset, rise, aligned, { ...rise, frontSwingDeg: -3.6 }]) {
        const optics = deriveOpticsState(value, interiorCornerScene);
        const camera = new THREE.PerspectiveCamera();
        const clip = getGroundGlassClipRangeWorld(interiorCornerScene, optics.lensCenterWorld);
        expect(configureGroundGlassCamera(camera, optics, clip.near, clip.far).ok).toBe(true);
        const box = bounds(garden);
        const depths = [box.min.x, box.max.x].flatMap(x => [box.min.y, box.max.y].flatMap(y =>
          [box.min.z, box.max.z].map(z => -new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse).z),
        ));
        expect(Math.min(...depths)).toBeGreaterThan(clip.near);
        expect(Math.max(...depths)).toBeLessThan(clip.far);
        const beyondFar = new THREE.Vector3(box.min.x, box.min.y, box.max.z + toWorld(600)).project(camera);
        expect(beyondFar.z).toBeGreaterThan(1);
      }
    } finally {
      disposeInteriorCornerGroup(root);
    }
  });
});
