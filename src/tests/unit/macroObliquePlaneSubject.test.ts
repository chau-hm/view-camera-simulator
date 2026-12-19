import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  createMacroObliquePlaneGroup,
  disposeMacroObliquePlaneGroup,
} from "../../render/MacroObliquePlaneSubjectFactory";
import {
  MACRO_OBLIQUE_BOARD_DATUM_MM,
  macroObliquePlaneCompositionTargetBounds,
  MACRO_OBLIQUE_PLANE_SURFACE_NORMAL,
  MACRO_OBLIQUE_PLANE_SURFACE_CENTER_Z_MM,
  MACRO_OBLIQUE_PLATE_DIMENSIONS_MM,
  macroObliquePlaneCameraPlacement,
  macroObliquePlaneFocusTargets,
  macroObliquePlaneSubjectBoundsMm,
} from "../../scenes/macroObliquePlaneGeometry";
import { getSceneSubjectRegistration } from "../../render/sceneSubjectRegistry";
import { isGroundGlassRttScene } from "../../render/groundGlassRttScenes";
import { MacroObliquePlaneSubject } from "../../render/SceneAssetSubjects";
import { MACRO_OBLIQUE_PLANE_PRESENTATION } from "../../scenes/presentation/macroObliquePlane";

describe("Macro Scene 3 planar PCB subject contract", () => {
  it("registers the typed viewport/RTT subject with bounds and cleanup", () => {
    const registration = getSceneSubjectRegistration("macro-oblique-plane");

    expect(registration).toBeDefined();
    expect(isGroundGlassRttScene("macro-oblique-plane")).toBe(true);
    expect(registration?.SceneSubject).toBe(MacroObliquePlaneSubject);
    expect(registration?.createRttGroup).toBeDefined();
    expect(registration?.disposeRttGroup).toBeDefined();
    expect(registration?.rttBounds).toBe(macroObliquePlaneSubjectBoundsMm);
  });

  it("renders a genuinely oblique planar surface and keeps every focus sample on it", () => {
    const group = createMacroObliquePlaneGroup({ presentation: MACRO_OBLIQUE_PLANE_PRESENTATION });
    group.updateMatrixWorld(true);

    const plateAssembly = group.getObjectByName("macro-oblique-plane-plate-assembly");
    const basePlate = group.getObjectByName("macro-oblique-base-plate");

    expect(plateAssembly).toBeInstanceOf(THREE.Group);
    expect(basePlate).toBeInstanceOf(THREE.Mesh);

    const renderedNormal = new THREE.Vector3(0, 0, 1).transformDirection(plateAssembly!.matrixWorld);
    expect(renderedNormal.x).toBeCloseTo(MACRO_OBLIQUE_PLANE_SURFACE_NORMAL.x, 10);
    expect(renderedNormal.y).toBeCloseTo(MACRO_OBLIQUE_PLANE_SURFACE_NORMAL.y, 10);
    expect(renderedNormal.z).toBeCloseTo(MACRO_OBLIQUE_PLANE_SURFACE_NORMAL.z, 10);

    const { u, v } = MACRO_OBLIQUE_BOARD_DATUM_MM;
    const renderedSurfacePoint = new THREE.Vector3(u, -v, 1.6).applyMatrix4(plateAssembly!.matrixWorld);
    expect(renderedSurfacePoint.x).toBeCloseTo(0, 10);
    expect(renderedSurfacePoint.y).toBeCloseTo(0, 10);
    expect(renderedSurfacePoint.z).toBeCloseTo(MACRO_OBLIQUE_PLANE_SURFACE_CENTER_Z_MM / 1000, 10);
    expect(MACRO_OBLIQUE_PLATE_DIMENSIONS_MM).toEqual({ x: 90, y: 160, thickness: 1.6 });
    const pcb = basePlate as THREE.Mesh;
    pcb.geometry.computeBoundingBox();
    const size = pcb.geometry.boundingBox!.getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(160, 5);
    expect(size.y).toBeCloseTo(90, 5);
    expect(size.z).toBeCloseTo(1.6, 5);

    // Check the populated cap itself, excluding component and edge vertices.
    const cap = pcb.geometry.groups[1];
    const frontBounds = new THREE.Box3();
    for (let i = cap.start; i < cap.start + cap.count; i++) {
      const vertex = new THREE.Vector3().fromBufferAttribute(pcb.geometry.attributes.position, i);
      frontBounds.expandByPoint(vertex.applyMatrix4(pcb.matrixWorld).multiplyScalar(1000));
    }
    for (const axis of ["x", "y", "z"] as const) {
      expect(frontBounds.min[axis]).toBeCloseTo(macroObliquePlaneCompositionTargetBounds.min[axis], 5);
      expect(frontBounds.max[axis]).toBeCloseTo(macroObliquePlaneCompositionTargetBounds.max[axis], 5);
    }
    expect(pcb.matrixWorld.determinant()).toBeGreaterThan(0);
    expect(new THREE.Vector3(1, 0, 0).transformDirection(pcb.matrixWorld).y).toBeGreaterThan(0.95);

    const subjectBounds = new THREE.Box3().setFromObject(group);
    expect(subjectBounds.min.x).toBeGreaterThanOrEqual(macroObliquePlaneSubjectBoundsMm.min.x / 1000 - 1e-6);
    expect(subjectBounds.max.x).toBeLessThanOrEqual(macroObliquePlaneSubjectBoundsMm.max.x / 1000 + 1e-6);
    expect(subjectBounds.min.y).toBeGreaterThanOrEqual(macroObliquePlaneSubjectBoundsMm.min.y / 1000 - 1e-6);
    expect(subjectBounds.max.y).toBeLessThanOrEqual(macroObliquePlaneSubjectBoundsMm.max.y / 1000 + 1e-6);
    expect(subjectBounds.min.z).toBeGreaterThanOrEqual(macroObliquePlaneSubjectBoundsMm.min.z / 1000 - 1e-6);
    expect(subjectBounds.max.z).toBeLessThanOrEqual(macroObliquePlaneSubjectBoundsMm.max.z / 1000 + 1e-6);

    for (const target of macroObliquePlaneFocusTargets) {
      for (const sample of [target.worldPosition, ...(target.sampleWorldPositions ?? [])]) {
        const point = new THREE.Vector3(sample.x, sample.y, sample.z).multiplyScalar(0.001);
        const observer = macroObliquePlaneCameraPlacement.position;
        for (const origin of [
          new THREE.Vector3(point.x, point.y, 0),
          new THREE.Vector3(),
          new THREE.Vector3(observer.x, observer.y, observer.z).multiplyScalar(0.001),
        ]) {
          const hit = new THREE.Raycaster(origin, point.clone().sub(origin).normalize()).intersectObject(
            group,
            true,
          )[0];
          expect(hit?.object.name, JSON.stringify(sample)).toBe("macro-oblique-base-plate");
          expect(hit.face?.materialIndex).toBe(1);
          expect(pcb.worldToLocal(hit.point.clone()).z).toBeCloseTo(1.6, 6);
          expect(hit.point.distanceTo(point)).toBeCloseTo(0, 6);
          const normal = hit.face!.normal.clone().transformDirection(hit.object.matrixWorld);
          expect(normal.distanceTo(renderedNormal)).toBeLessThan(1e-9);
        }
      }
    }
    disposeMacroObliquePlaneGroup(group);
  });

  it("drills both faces and registers the solder, sockets and port interiors to one board", () => {
    const group = createMacroObliquePlaneGroup({ presentation: MACRO_OBLIQUE_PLANE_PRESENTATION });
    group.updateMatrixWorld(true);
    const pcb = group.getObjectByName("macro-oblique-base-plate") as THREE.Mesh<
      THREE.ExtrudeGeometry,
      THREE.MeshStandardMaterial[]
    >;
    const [rear, front, edge] = pcb.material;
    expect(edge.map).toBeNull();
    expect(rear.map?.image).toMatchObject({ width: 2560, height: 1440 });
    expect(front.map?.image).toMatchObject({ width: 1920, height: 1080 });
    expect(rear.map).not.toBe(front.map);
    expect(rear.emissiveIntensity).toBe(0);
    expect((pcb.geometry.parameters.shapes as THREE.Shape).holes).toHaveLength(19);
    const cast = (u: number, v: number, z: number, direction = new THREE.Vector3(0, 0, z < 0 ? 1 : -1)) => {
      const origin = pcb.localToWorld(new THREE.Vector3(u, -v, z));
      const hit = new THREE.Raycaster(origin, direction.transformDirection(pcb.matrixWorld)).intersectObject(
        group,
        true,
      )[0];
      return hit && { key: hit.object.name, point: pcb.worldToLocal(hit.point.clone()) };
    };
    for (const [x, y] of [
      [11, 13],
      [83.5, 51.5],
      [132.5, 82],
      [147.5, 24.25],
      [125.96, 2.5],
      [0.4, 0.4],
    ]) {
      expect(cast(x, y, -3)).toBeUndefined();
      expect(cast(x, y, 22)).toBeUndefined();
    }
    const solder = group.getObjectByName("cm5-solder") as THREE.Mesh;
    solder.geometry.computeBoundingBox();
    expect(solder.geometry.boundingBox!.min.z).toBeCloseTo(-0.54, 5);
    expect(solder.geometry.boundingBox!.max.z).toBeLessThanOrEqual(0.011);
    for (let i = 0; i < 20; i++)
      for (const y of [36.23, 38.77]) {
        const x = 8.37 + i * 2.54;
        expect(cast(x, y, -3)?.key).toBe("cm5-solder");
        const pin = cast(x, y, 22);
        expect(pin?.key).toBe("cm5-gold");
        expect(pin.point.z).toBeCloseTo(10.44, 4);
      }
    for (const x of [83, 117]) {
      expect(cast(x, 25, 22)?.key).toBe("cm5-nylon");
      expect(cast(x + 0.65, 25, 22)?.key).toBe("cm5-socket");
    }
    // Rays into the mouths should travel past the lip before meeting the back wall.
    for (const [x, z] of [
      [23, 1.5],
      [48, 1.5],
      [74, 6],
      [93, 2],
      [93, 10],
      [108, 0.9],
      [122, 1],
    ]) {
      const hit = cast(x, 95, 1.6 + z, new THREE.Vector3(0, 1, 0));
      expect(hit?.point.y).toBeGreaterThan(-87);
      expect(hit?.point.y).toBeLessThan(-68);
      expect(cast(x, 86, 22)?.key).toBe("cm5-shell");
    }
    expect(cast(93, 90, 22)?.point.z).toBeCloseTo(17.17, 4);
    expect(cast(147.5, 42.25, 22)?.key).toBe("cm5-shell");
    expect(cast(147.5, 85, 22)?.key).toBe("cm5-nylon");
    disposeMacroObliquePlaneGroup(group);
  });

  it("disposes every owned surface exactly once without affecting the second view", () => {
    const create = () => createMacroObliquePlaneGroup({ presentation: MACRO_OBLIQUE_PLANE_PRESENTATION });
    const observe = (group: THREE.Group) => {
      const counts = new Map<THREE.BufferGeometry | THREE.Material | THREE.Texture, number>();
      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        counts.set(obj.geometry, 0);
        for (const material of [obj.material].flat()) {
          counts.set(material, 0);
          for (const field of Object.values(material))
            if (field instanceof THREE.Texture) counts.set(field, 0);
        }
      });
      for (const resource of counts.keys())
        resource.addEventListener("dispose", () => counts.set(resource, counts.get(resource)! + 1));
      return counts;
    };
    const observer = create(),
      rtt = create();
    const a = observe(observer),
      b = observe(rtt);
    expect(a.size).toBeGreaterThan(0);
    disposeMacroObliquePlaneGroup(observer);
    expect(new Set(a.values())).toEqual(new Set([1]));
    expect(new Set(b.values())).toEqual(new Set([0]));
    disposeMacroObliquePlaneGroup(rtt);
    expect(new Set(b.values())).toEqual(new Set([1]));
  });

  it("shows each semantic detail region from the default Scene observer", () => {
    const group = createMacroObliquePlaneGroup({ presentation: MACRO_OBLIQUE_PLANE_PRESENTATION });
    group.updateMatrixWorld(true);
    const observer = new THREE.Vector3(
      macroObliquePlaneCameraPlacement.position.x / 1000,
      macroObliquePlaneCameraPlacement.position.y / 1000,
      macroObliquePlaneCameraPlacement.position.z / 1000,
    );

    for (const target of macroObliquePlaneFocusTargets) {
      const targetPoint = new THREE.Vector3(
        target.worldPosition.x / 1000,
        target.worldPosition.y / 1000,
        target.worldPosition.z / 1000,
      );
      const direction = targetPoint.clone().sub(observer).normalize();
      const hit = new THREE.Raycaster(observer, direction).intersectObject(group, true)[0];

      expect(hit, `${target.id} is not visible from the default observer`).toBeDefined();
      expect(hit?.point.z).toBeCloseTo(target.worldPosition.z / 1000, 6);
    }

    disposeMacroObliquePlaneGroup(group);
  });
});
