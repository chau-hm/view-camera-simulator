import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import {
  createMacroCompoundMovementsGroup,
  disposeMacroCompoundMovementsGroup,
} from "../../render/MacroCompoundMovementsSubjectFactory";
import { MacroCompoundMovementsSubject } from "../../render/SceneAssetSubjects";
import {
  createRegisteredRttSubject,
  disposeRegisteredRttSubject,
  getSceneSubjectRegistration,
} from "../../render/sceneSubjectRegistry";
import { isGroundGlassRttScene } from "../../render/groundGlassRttScenes";
import { toWorld, vecToWorld } from "../../render/rttUtils";
import {
  macroCompoundMovementsCameraPlacement,
  macroCompoundMovementsFocusTargets,
  macroCompoundMovementsSubjectBoundsMm,
  tuckBoxes,
} from "../../scenes/macroCompoundMovementsGeometry";
import { MACRO_COMPOUND_MOVEMENTS_PRESENTATION as presentation } from "../../scenes/presentation/macroCompoundMovements";

const { sceneId } = presentation;
const mm = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const world = (p: THREE.Vector3Like) => new THREE.Vector3(...vecToWorld(p));

describe("Compound Macro Still Life", () => {
  let subject: THREE.Group;
  beforeAll(() => {
    subject = createMacroCompoundMovementsGroup({ presentation });
    subject.updateMatrixWorld(true);
  });
  afterAll(() => disposeMacroCompoundMovementsGroup(subject));

  it("registers the two views with bounds enclosing the entire display", () => {
    const registration = getSceneSubjectRegistration(sceneId);
    expect(isGroundGlassRttScene(sceneId)).toBe(true);
    expect(registration?.SceneSubject).toBe(MacroCompoundMovementsSubject);
    expect(registration?.rttBounds).toBe(macroCompoundMovementsSubjectBoundsMm);
    const { min, max } = macroCompoundMovementsSubjectBoundsMm;
    const actual = new THREE.Box3().setFromObject(subject, true);
    expect(actual.min.distanceTo(world(min))).toBeLessThan(1e-7);
    expect(actual.max.distanceTo(world(max))).toBeLessThan(1e-7);
  });

  it("hits every physical patch first from both the lens and default Observer", () => {
    const lens = new THREE.Vector3();
    const observer = world(macroCompoundMovementsCameraPlacement.position);
    for (const target of macroCompoundMovementsFocusTargets) {
      for (const p of [target.worldPosition, ...target.sampleWorldPositions!]) {
        const expected = world(p);
        for (const origin of [lens, observer]) {
          const ray = new THREE.Raycaster(origin, expected.clone().sub(origin).normalize());
          const hit = ray.intersectObject(subject, true)[0];
          expect(hit?.object.name).toBe(`${target.id}-front`);
          expect(hit.point.distanceTo(expected)).toBeLessThan(toWorld(0.00001));
          expect(hit.face?.materialIndex).toBe(0);
        }
      }
    }
  });

  it("places printed foil contrast inside each focus patch", () => {
    for (const box of tuckBoxes) {
      const front = subject.getObjectByName(`${box.targetId}-front`) as THREE.Mesh;
      const [print] = front.material as THREE.MeshStandardMaterial[];
      const { width, height, data } = (print.metalnessMap as THREE.DataTexture).image;
      if (!data) throw new Error("Missing physical finish map");
      const samples: number[] = [];
      for (let y = 0; y < height; ++y) {
        if (Math.abs(((y + 0.5) / height - 0.5) * 90 - box.detailV) > 0.85) continue;
        for (let x = 0; x < width; ++x) {
          if (Math.abs(((x + 0.5) / width - 0.5) * 65) <= 0.55) {
            samples.push(data[(y * width + x) * 4 + 2]);
          }
        }
      }
      expect(Math.max(...samples) - Math.min(...samples), box.id).toBeGreaterThan(60);
    }
  });

  it("wraps all six panels upright and closes the recessed notch and folded bottom", () => {
    const pack = subject.getObjectByName(tuckBoxes[0].targetId)!;
    const hitAt = (p: THREE.Vector3, outward: THREE.Vector3) => {
      const origin = pack.localToWorld(p.clone().addScaledVector(outward, 10));
      const direction = pack.localToWorld(p.clone()).sub(origin).normalize();
      return new THREE.Raycaster(origin, direction).intersectObject(pack, true)[0];
    };
    // The same off-centre UV (0.6, 0.65), viewed from outside each panel.
    const panels = [
      ["front", mm(-6.5, 13.5, 0), mm(0, 0, -1)],
      ["back", mm(6.5, 13.5, 18), mm(0, 0, 1)],
      ["left", mm(32.5, 13.5, 7.2), mm(1, 0, 0)],
      ["right", mm(-32.5, 13.5, 10.8), mm(-1, 0, 0)],
      ["top", mm(-6.5, 45, 11.7), mm(0, 1, 0)],
      ["bottom", mm(-6.5, -45, 6.3), mm(0, -1, 0)],
    ] as const;
    for (const [panel, p, normal] of panels) {
      const hit = hitAt(p, normal);
      expect(hit.object.name).toBe(`${pack.name}-${panel}`);
      expect(hit.distance).toBeCloseTo(toWorld(10), 8);
      expect(hit.uv?.x).toBeCloseTo(0.6, 6);
      expect(hit.uv?.y).toBeCloseTo(0.65, 6);
      const [print] = (hit.object as THREE.Mesh).material as THREE.MeshStandardMaterial[];
      expect(print.map).toBeInstanceOf(THREE.Texture);
      expect(print.metalnessMap).toBeInstanceOf(THREE.Texture);
      expect(print.metalnessMap).not.toBe(print.map);
      expect(print.emissive.getHex()).toBe(0);
    }
    const notch = hitAt(mm(0, 42, 0), mm(0, 0, -1));
    expect(notch.object.name).toBe(`${pack.name}-flap`);
    expect(notch.distance).toBeGreaterThan(toWorld(10.3));
    expect(notch.distance).toBeLessThan(toWorld(11));
    const seam = hitAt(mm(0, -45, 9), mm(0, -1, 0));
    expect(seam.object.name).toBe(`${pack.name}-lowerLining`);
    expect(seam.distance).toBeCloseTo(toWorld(10.32), 7);
  });

  it("matches the registered RTT pose and disposes its shared parts and maps once per mount", () => {
    const rtt = createRegisteredRttSubject(sceneId)!;
    rtt.updateMatrixWorld(true);
    const resources = new Set<THREE.Material | THREE.BufferGeometry | THREE.Texture>();
    rtt.traverse((mesh) => {
      if (!(mesh instanceof THREE.Mesh)) return;
      resources.add(mesh.geometry);
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        resources.add(material);
        for (const texture of Object.values(material)) {
          if (texture instanceof THREE.Texture) resources.add(texture);
        }
      }
    });
    for (const { targetId } of tuckBoxes) {
      const front = subject.getObjectByName(targetId + "-front") as THREE.Mesh;
      const copy = rtt.getObjectByName(front.name) as THREE.Mesh;
      expect(copy.matrixWorld.elements).toEqual(front.matrixWorld.elements);
      expect(resources.has(front.geometry)).toBe(false);
      const [print] = front.material as THREE.MeshStandardMaterial[];
      expect(resources.has(print)).toBe(false);
      expect(resources.has(print.map!)).toBe(false);
      expect(resources.has(print.metalnessMap!)).toBe(false);
    }
    const releases = Array.from(resources, (resource) => vi.spyOn(resource, "dispose"));
    const light = rtt.children.find((child) => child instanceof THREE.DirectionalLight)!;
    const releaseShadow = vi.spyOn(light.shadow, "dispose");
    disposeRegisteredRttSubject(sceneId, rtt);
    expect(releaseShadow).toHaveBeenCalledTimes(1);
    for (const release of releases) expect(release).toHaveBeenCalledTimes(1);
  });
});
