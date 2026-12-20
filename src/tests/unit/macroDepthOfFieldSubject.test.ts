import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  createMacroDepthOfFieldGroup,
  disposeMacroDepthOfFieldGroup,
} from "../../render/MacroDepthOfFieldSubjectFactory";
import { MacroDepthOfFieldSubject } from "../../render/SceneAssetSubjects";
import { getSceneSubjectRegistration } from "../../render/sceneSubjectRegistry";
import { isGroundGlassRttScene } from "../../render/groundGlassRttScenes";
import {
  MACRO_DEPTH_FOCUS_ZONE_SPECS,
  macroDepthOfFieldFocusTargets,
  macroDepthOfFieldCameraPlacement,
  macroDepthOfFieldSubjectBoundsMm,
} from "../../scenes/macroDepthOfFieldGeometry";
import { macroDepthOfFieldScene } from "../../scenes/definitions/macro-depth-of-field";
import { MACRO_DEPTH_OF_FIELD_PRESENTATION } from "../../scenes/presentation/macroDepthOfField";

describe("Macro Scene 2 physical renderer contract", () => {
  it("registers the typed subject slot for viewport and RTT with bounds and cleanup", () => {
    const registration = getSceneSubjectRegistration("macro-depth-of-field");

    expect(registration).toBeDefined();
    expect(isGroundGlassRttScene("macro-depth-of-field")).toBe(true);
    expect(registration?.SceneSubject).toBe(MacroDepthOfFieldSubject);
    expect(registration?.createRttGroup).toBeDefined();
    expect(registration?.disposeRttGroup).toBeDefined();
    expect(registration?.rttBounds).toBe(macroDepthOfFieldSubjectBoundsMm);
  });

  it("renders a connected three-dimensional specimen with valid physical focus surfaces", () => {
    const group = createMacroDepthOfFieldGroup({ presentation: MACRO_DEPTH_OF_FIELD_PRESENTATION });
    group.updateMatrixWorld(true);

    const bounds = new THREE.Box3().setFromObject(group, true);
    expect(bounds.min.x).toBeGreaterThanOrEqual(macroDepthOfFieldSubjectBoundsMm.min.x / 1000 - 1e-6);
    expect(bounds.max.x).toBeLessThanOrEqual(macroDepthOfFieldSubjectBoundsMm.max.x / 1000 + 1e-6);
    expect(bounds.min.y).toBeGreaterThanOrEqual(macroDepthOfFieldSubjectBoundsMm.min.y / 1000 - 1e-6);
    expect(bounds.max.y).toBeLessThanOrEqual(macroDepthOfFieldSubjectBoundsMm.max.y / 1000 + 1e-6);
    expect(bounds.min.z).toBeGreaterThanOrEqual(macroDepthOfFieldSubjectBoundsMm.min.z / 1000 - 1e-6);
    expect(bounds.max.z).toBeLessThanOrEqual(macroDepthOfFieldSubjectBoundsMm.max.z / 1000 + 1e-6);

    const sceneBounds = macroDepthOfFieldScene.bounds;
    expect(sceneBounds.max.z).toBeGreaterThanOrEqual(bounds.max.z * 1000);
    for (const axis of ["x", "y", "z"] as const) {
      expect(macroDepthOfFieldSubjectBoundsMm.max[axis] - bounds.max[axis] * 1000).toBeLessThan(1);
      expect(bounds.min[axis] * 1000 - macroDepthOfFieldSubjectBoundsMm.min[axis]).toBeLessThan(1);
    }
    const mesh = (name: string) => {
      const part = group.getObjectByName(name);
      expect(part, name).toBeInstanceOf(THREE.Mesh);
      return part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    };
    for (const name of [
      "a12-wrap",
      "a12-frame-number",
      "a12-drive-wheel",
      "folding-crank",
      "reduction-wheel",
      "tension-spring",
      "amber-contact-board",
      "yellow-pinion",
      "dark-slide-grip",
      "shutter-speed",
      "body-cap",
      "tripod-socket",
    ]) {
      const part = mesh(name);
      expect(part.visible).toBe(true);
      expect(part.material.emissive.getHex()).toBe(0);
    }
    expect(mesh("a12-wrap").material.bumpMap).toBeInstanceOf(THREE.DataTexture);
    expect(mesh("a12-gear-carrier").material.metalness).toBeGreaterThan(
      mesh("crank-face").material.metalness,
    );
    // Rays in body coordinates test real cavities, asymmetry and layering.
    const firstPart = (start: THREE.Vector3, direction: THREE.Vector3) => {
      const worldStart = group.localToWorld(start);
      const hit = new THREE.Raycaster(
        worldStart,
        direction.transformDirection(group.matrixWorld),
      ).intersectObject(group, true)[0]!;
      return { part: hit.object.name, local: group.worldToLocal(hit.point) };
    };
    const fromSide = (x: number, y: number, sign = 1) =>
      firstPart(new THREE.Vector3(x, y, sign * 80), new THREE.Vector3(0, 0, -sign));
    const wheels = new THREE.Box3().setFromObject(mesh("reduction-wheel"), true);
    expect(wheels.isEmpty()).toBe(false);
    const train = mesh("reduction-wheel").geometry.attributes.position;
    let minZ = Infinity;
    for (let i = 0; i < train.count; i++) minZ = Math.min(minZ, train.getZ(i));
    expect(minZ).toBeGreaterThan(31); // Exposed side of the mirror box.
    const window = fromSide(-43.4, 11.2);
    expect(window.part).toBe("a12-drive-wheel");
    expect(window.local.z).toBeLessThan(40);
    expect(fromSide(-43.4, 11.2, -1).part).toBe("a12-cassette");
    expect(fromSide(31, 11).part).toBe("crank-handle");
    expect(fromSide(31, 12, -1).part).toBe("hub-fastener-slot");
    const finder = firstPart(new THREE.Vector3(20, 80, 0), new THREE.Vector3(0, -1, 0));
    expect(finder.part).toBe("finder-screen");
    expect(finder.local.y).toBeLessThan(30);
    const bore = firstPart(new THREE.Vector3(24, -80, 0), new THREE.Vector3(0, 1, 0));
    expect(bore.part).toBe("sole-cover");
    disposeMacroDepthOfFieldGroup(group);
  });

  it("hits each intended surface first from the lens and default Observer, including all patch samples", () => {
    const group = createMacroDepthOfFieldGroup({ presentation: MACRO_DEPTH_OF_FIELD_PRESENTATION });
    group.updateMatrixWorld(true);
    expect(macroDepthOfFieldScene.cameraPlacement).toBe(macroDepthOfFieldCameraPlacement);
    const observer = new THREE.Vector3()
      .copy(macroDepthOfFieldCameraPlacement.position)
      .multiplyScalar(0.001);
    expect(MACRO_DEPTH_FOCUS_ZONE_SPECS.map((zone) => zone.part)).toEqual([
      "winding-wheel",
      "indicator-lever",
      "a12-gear-carrier",
    ]);
    for (const [index, target] of macroDepthOfFieldFocusTargets.entries()) {
      const points = [target.worldPosition, ...(target.sampleWorldPositions ?? [])];
      expect(points).toHaveLength(5);
      for (const point of points) {
        const destination = new THREE.Vector3().copy(point).multiplyScalar(0.001);
        for (const origin of [new THREE.Vector3(), observer]) {
          const ray = new THREE.Raycaster(origin, destination.clone().sub(origin).normalize());
          const hit = ray.intersectObject(group, true)[0];
          expect(hit?.object.name, target.id).toBe(MACRO_DEPTH_FOCUS_ZONE_SPECS[index].part);
          expect(hit?.point.distanceTo(destination)).toBeLessThan(1e-7);
          expect(hit?.object.visible).toBe(true);
        }
      }
    }
    disposeMacroDepthOfFieldGroup(group);
  });
});
