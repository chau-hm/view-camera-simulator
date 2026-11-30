import * as THREE from "three";
import { OBB } from "three/addons/math/OBB.js";
import { describe, expect, it } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import {
  createRegisteredSceneAsset,
  disposeRegisteredSceneAsset,
  TABLE_TILT_ASSET_KEY,
} from "../../render/assets/sceneAssetRegistry";
import { configureGroundGlassCamera } from "../../render/configureGroundGlassCamera";
import { getGroundGlassClipRangeWorld } from "../../render/groundGlassRttScenes";
import { toWorld } from "../../render/rttUtils";
import { configureTeachingShadowParticipation } from "../../render/TeachingLighting";
import { resolveTableTiltComposition } from "../../render/table-tilt/TableTiltStudioComposition";
import { getSceneSubjectRegistration } from "../../render/sceneSubjectRegistry";
import { TEACHING_PRESENTATION_LIGHTING_PROFILE } from "../../render/presentationLightingContract";
import { tableTiltScene } from "../../scenes/definitions/table-tilt";
import { TABLE_TILT_PRESENTATION } from "../../scenes/presentation/tableTilt";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";
import geometry, { getTabletopWorldCorners, type TableTiltVec3 } from "../../scenes/tableTiltGeometry";
import { CAMERA_CONSTANTS, DEFAULT_CAMERA_STATE } from "../../utils/constants";

const registration = { presentation: TABLE_TILT_PRESENTATION };
const calibration = geometry.tableTiltCalibration;
const vectorInWorld = ({ x, y, z }: TableTiltVec3) =>
  new THREE.Vector3(toWorld(x), toWorld(y), toWorld(z));

function withMountedTableTilt(assert: (group: THREE.Group) => void, seed?: number) {
  const scene = new THREE.Scene();
  const variationDescriptor = seed === undefined ? undefined : resolveSceneVariationDescriptor(
    tableTiltScene, createSceneVariantIdentity(tableTiltScene.id, seed, 1),
  );
  if (variationDescriptor === null) throw new Error(`Missing Table Tilt schema-v1 seed ${seed}`);
  const subject = createRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, { ...registration, variationDescriptor });
  scene.add(subject);
  scene.updateMatrixWorld(true);
  try {
    assert(subject);
  } finally {
    scene.remove(subject);
    disposeRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, subject);
  }
}

const opticsFor = (frontTiltDeg: number, focusDistanceMm: number) =>
  deriveOpticsState({
    ...DEFAULT_CAMERA_STATE,
    ...tableTiltScene.cameraPreset,
    activeSceneId: tableTiltScene.id,
    frontTiltDeg,
    focusDistanceMm,
  }, tableTiltScene);

const lensFor = (frontTiltDeg: number, focusDistanceMm: number) =>
  vectorInWorld(opticsFor(frontTiltDeg, focusDistanceMm).lensCenterWorld);

const lensStates = [
  ["reset", DEFAULT_CAMERA_STATE.frontTiltDeg, DEFAULT_CAMERA_STATE.focusDistanceMm],
  ["calibrated", calibration.frontTiltDeg, calibration.focusDistanceMm],
  ["lower public stop", CAMERA_CONSTANTS.tiltMinDeg, calibration.focusDistanceMm],
  ["upper public stop", CAMERA_CONSTANTS.tiltMaxDeg, calibration.focusDistanceMm],
] as const;

const diagnosticNames = [
  /-focus-card-(?:surface|(?:fine-)?band-\d+)$/,
  /-(?:line-pattern-surface|(?:fine-)?line-\d+)$/,
  /-(?:focus-chart-surface|chart-\d+-\d+|fine-grid-\d+-\d+)$/,
];

function verifySampleRay(
  root: THREE.Group,
  lens: THREE.Vector3,
  target: THREE.Vector3,
  subjectName: string,
  diagnosticName: RegExp,
) {
  const isDiagnostic = (object: THREE.Object3D) =>
    object.name.startsWith(subjectName + "-") && diagnosticName.test(object.name);
  // The canonical markers are above the ink. Locate the rendered patch at the
  // exact sample X/Z before casting from the lens. Extending a shallow ray
  // through an elevated far-edge marker would overshoot the physical chart.
  const surface = new THREE.Raycaster(target, new THREE.Vector3(0, -1, 0), 0, toWorld(10))
    .intersectObject(root, true).find(({ object }) => isDiagnostic(object));
  if (!surface) throw new Error(subjectName + " has no diagnostic under its canonical sample");
  const direction = surface.point.clone().sub(lens).normalize();
  const ray = new THREE.Raycaster(lens, direction);
  const hit = ray.intersectObject(root, true).find(({ object }) =>
    object.visible && object instanceof THREE.Mesh &&
    [object.material].flat().some((material) => material.visible && material.opacity > 0),
  );
  if (!hit || !isDiagnostic(hit.object)) {
    throw new Error(subjectName + " diagnostic was occluded by " + (hit?.object.name ?? "a missing surface"));
  }
  const mesh = hit.object as THREE.Mesh<THREE.BoxGeometry>;
  mesh.geometry.computeBoundingBox();
  const inverse = mesh.matrixWorld.clone().invert();
  const localRay = ray.ray.clone().applyMatrix4(inverse);
  // Intersect the diagnostic's Float32 bounds independently of its triangles.
  // This includes the vertical faces of raised bands and chart cells.
  const localEntry = localRay.intersectBox(mesh.geometry.boundingBox!, new THREE.Vector3());
  expect(localEntry).not.toBeNull();
  const expected = mesh.localToWorld(localEntry!);
  expect(hit.point.distanceTo(expected)).toBeLessThan(1e-10);
  expect(hit.distance).toBeCloseTo(lens.distanceTo(expected), 10);
  expect(hit.distance).toBeLessThanOrEqual(lens.distanceTo(surface.point) + 1e-10);
  // Even the bottom of the deepest diagnostic panel is within 10 mm of the
  // canonical probe. A mesh with the right name but moved away must fail.
  expect(target.y - hit.point.y).toBeLessThanOrEqual(toWorld(10));
  return hit.distance;
}

function countDecorativeKeyOcclusion(root: THREE.Group) {
  const lighting = getSceneSubjectRegistration("table-tilt")?.presentationLighting;
  if (!lighting) throw new Error("Missing Table Tilt daylight placement");
  const { x, y, z } = lighting.keyOffsetWorld;
  const direction = new THREE.Vector3(x, y, z).normalize();
  const context = root.getObjectByName("table-tilt-context-structure");
  if (!context) throw new Error("Missing tabletop context");
  const decorations = context.children.filter(child => child.name.startsWith("table-tilt-editorial-"));
  configureTeachingShadowParticipation(root);
  return geometry.subjects.map(target => {
    let blocked = 0;
    const patch = target.focusPatch;
    for (let row = 0; row < 9; row++) {
      for (let column = 0; column < 9; column++) {
        const point = geometry.subjectLocalToWorld(target, {
          x: patch.centerLocal.x + ((column + 0.5) / 9 - 0.5) * patch.width,
          y: patch.visibleSurfaceHeightLocalMm + 0.2,
          z: patch.centerLocal.z + ((row + 0.5) / 9 - 0.5) * patch.depth,
        });
        const ray = new THREE.Raycaster(vectorInWorld(point), direction, 0, 32);
        if (ray.intersectObjects(decorations, true).some(({ object }) =>
          object instanceof THREE.Mesh && object.castShadow,
        )) blocked++;
      }
    }
    return blocked;
  });
}

describe("the registered Table Tilt subject seen by the physical lens", () => {
  it.each(lensStates)("keeps all 15 %s sample rays on their diagnostic surfaces", (_, tilt, focus) => {
    withMountedTableTilt((root) => {
      const lens = lensFor(tilt, focus);
      let precedingFarEdge = 0;
      for (const [index, subject] of geometry.subjects.entries()) {
        expect(subject.focusSamples).toHaveLength(5);
        const distances = subject.focusSamples.map((sample) => {
          const node = root.getObjectByName(subject.semanticName + "-focus-sample-" + sample.id);
          expect(node?.userData.focusTargetId).toBe(subject.id);
          const target = vectorInWorld(sample.worldPosition);
          expect(node!.getWorldPosition(new THREE.Vector3()).distanceTo(target)).toBeLessThan(1e-10);
          return verifySampleRay(root, lens, target, subject.semanticName, diagnosticNames[index]);
        });
        expect(Math.min(...distances)).toBeGreaterThan(precedingFarEdge);
        precedingFarEdge = Math.max(...distances);
      }
    });
  });

  const profiles = new Map<string, number>();
  for (const seed of [0, 1, 284719, 0xffff_ffff, 3992625827, ...Array.from({ length: 128 }, (_, index) => index)]) {
    const descriptor = resolveSceneVariationDescriptor(
      tableTiltScene, createSceneVariantIdentity(tableTiltScene.id, seed, 1),
    );
    if (!descriptor) throw new Error(`Missing Table Tilt schema-v1 seed ${seed}`);
    const profile = resolveTableTiltComposition(descriptor)!.profile;
    if (!profiles.has(profile)) profiles.set(profile, seed);
  }
  const denseSeeds = [...new Set([undefined, 0, 1, 284719, 0xffff_ffff, 3992625827, ...profiles.values()])];

  it.each(denseSeeds)(
    "keeps a dense lens view of each chart with schema-v1 seed %s",
    (seed) => {
      withMountedTableTilt((root) => {
        for (const [tilt, focus] of [[0, 6130], [9, 6130], [-9, 6130]]) {
          const lens = lensFor(tilt, focus);
          for (const [index, subject] of geometry.subjects.entries()) {
            const { centerLocal, width, depth } = subject.focusPatch;
            for (let row = 0; row < 9; row++) {
              for (let column = 0; column < 9; column++) {
                const target = geometry.subjectLocalToWorld(subject, {
                  x: centerLocal.x + ((column + 0.5) / 9 - 0.5) * width,
                  y: centerLocal.y,
                  z: centerLocal.z + ((row + 0.5) / 9 - 0.5) * depth,
                });
                verifySampleRay(root, lens, vectorInWorld(target), subject.semanticName, diagnosticNames[index]);
              }
            }
          }
        }
      }, seed);
    },
  );

  it.each([0, 1, 2, 284719, 0xffff_ffff, 3992625827])(
    "keeps diagnostic key-light paths clear of decorative casters for seed %s",
    seed => {
      withMountedTableTilt(root => expect(countDecorativeKeyOcclusion(root)).toEqual([0, 0, 0]), seed);
    },
  );

  it("detects and recovers from a temporary decorative key-light blocker", () => {
    withMountedTableTilt(root => {
      expect(countDecorativeKeyOcclusion(root)).toEqual([0, 0, 0]);
      const target = geometry.subjects[1];
      const point = geometry.subjectLocalToWorld(target, {
        x: target.focusPatch.centerLocal.x,
        y: target.focusPatch.visibleSurfaceHeightLocalMm + 0.2,
        z: target.focusPatch.centerLocal.z,
      });
      const lighting = getSceneSubjectRegistration("table-tilt")!.presentationLighting!;
      const { x, y, z } = lighting.keyOffsetWorld;
      const direction = new THREE.Vector3(x, y, z).normalize();
      const blocker = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.04, 0.04),
        new THREE.MeshStandardMaterial(),
      );
      blocker.name = "test-only-key-blocker";
      const group = new THREE.Group();
      group.name = "table-tilt-editorial-test-key-blocker";
      group.position.copy(vectorInWorld(point)).addScaledVector(direction, 0.2);
      group.add(blocker);
      root.getObjectByName("table-tilt-context-structure")!.add(group);
      root.updateMatrixWorld(true);
      try {
        expect(countDecorativeKeyOcclusion(root)[1]).toBeGreaterThan(0);
      } finally {
        group.removeFromParent();
        blocker.geometry.dispose();
        (blocker.material as THREE.Material).dispose();
      }
      expect(countDecorativeKeyOcclusion(root)).toEqual([0, 0, 0]);
    }, 0);
  });

  it("rejects a temporary lens-side blocker and recovers when it is removed", () => {
    withMountedTableTilt((root) => {
      const lens = lensFor(calibration.frontTiltDeg, calibration.focusDistanceMm);
      const subject = geometry.nearSubject;
      const target = vectorInWorld(subject.focusDetailProbeWorld);
      const verify = () => verifySampleRay(root, lens, target, subject.semanticName, diagnosticNames[0]);
      expect(verify()).toBeGreaterThan(0);
      const blocker = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), new THREE.MeshBasicMaterial());
      blocker.name = "test-only blocker";
      blocker.position.copy(lens).lerp(target, 0.5);
      root.add(blocker);
      root.updateMatrixWorld(true);
      try {
        expect(verify).toThrow("diagnostic was occluded by test-only blocker");
      } finally {
        root.remove(blocker);
        blocker.geometry.dispose();
        blocker.material.dispose();
      }
      expect(verify()).toBeGreaterThan(0);
    });
  });

  it("mounts a horizontal tabletop at the canonical elevation and extents", () => {
    withMountedTableTilt((root) => {
      const tabletop = root.getObjectByName("table-tilt-tabletop")!;
      const bounds = new THREE.Box3().setFromObject(tabletop, true);
      const plane = geometry.tabletopTopSurfacePlane;
      const { center, width, depth, thickness } = geometry.tabletop;
      expect(bounds.min.x).toBeCloseTo(toWorld(center.x - width / 2), 7);
      expect(bounds.max.x).toBeCloseTo(toWorld(center.x + width / 2), 7);
      expect(bounds.min.z).toBeCloseTo(toWorld(center.z - depth / 2), 7);
      expect(bounds.max.z).toBeCloseTo(toWorld(center.z + depth / 2), 7);
      expect(bounds.min.y).toBeCloseTo(toWorld(plane.point.y - thickness), 7);
      expect(bounds.max.y).toBeCloseTo(toWorld(plane.point.y), 7);
      const down = vectorInWorld(plane.normal).normalize().negate();
      for (const z of [bounds.min.z + 0.1, center.z / 1000, bounds.max.z - 0.1]) {
        const [hit] = new THREE.Raycaster(new THREE.Vector3(0, 0, z), down).intersectObject(tabletop);
        expect(hit?.point.y).toBeCloseTo(toWorld(plane.point.y), 7);
      }
    });
  });
});


const studio = (root: THREE.Group) => root.getObjectByName("table-tilt-studio-environment")!;
const boundsOf = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object, true);
const cornersOf = ({ min, max }: THREE.Box3) =>
  [min.x, max.x].flatMap(x => [min.y, max.y].flatMap(y =>
    [min.z, max.z].map(z => new THREE.Vector3(x, y, z)),
  ));

describe("the mounted Table Tilt studio", () => {
  it("supports the editorial prop groups clear of the diagnostic assemblies and one another", () => {
    withMountedTableTilt(root => {
      const table = boundsOf(root.getObjectByName("table-tilt-tabletop")!);
      const diagnosticBounds = geometry.subjects.map(subject =>
        boundsOf(root.getObjectByName(subject.semanticName + "-anchor")!),
      );
      const editorials = ["near-proofs", "middle-volume", "middle-samples", "far-vessel"].map(name =>
        root.getObjectByName("table-tilt-editorial-" + name)!,
      );
      const placedBounds = editorials.map(object => boundsOf(object));
      const existingProps = ["near-tray", "middle-canister", "far-block"].map(name =>
        boundsOf(root.getObjectByName("table-tilt-context-" + name)!),
      );
      editorials.forEach((group, index) => {
        const bounds = placedBounds[index];
        const [contact] = new THREE.Raycaster(
          new THREE.Vector3(group.position.x, bounds.min.y + 0.001, group.position.z),
          new THREE.Vector3(0, -1, 0), 0, 0.002,
        ).intersectObject(root.getObjectByName("table-tilt-tabletop")!);
        expect(contact?.point.y, group.name).toBeCloseTo(bounds.min.y, 6);
        expect(bounds.min.x).toBeGreaterThan(table.min.x);
        expect(bounds.max.x).toBeLessThan(table.max.x);
        expect(bounds.min.z).toBeGreaterThan(table.min.z);
        expect(bounds.max.z).toBeLessThan(table.max.z);
        for (const occupied of [...diagnosticBounds, ...existingProps, ...placedBounds.slice(0, index)]) {
          expect(bounds.intersectsBox(occupied), group.name).toBe(false);
        }
      });
    });
  });

  it("rests the archive display on the sideboard, floor, and rear wall", () => {
    withMountedTableTilt(root => {
      const part = (name: string) => boundsOf(root.getObjectByName("table-tilt-studio-" + name)!);
      const cabinetTop = part("sideboard-top");
      const fixtures = ["display-camera", "folios", "archive-case", "ceramic-storage"].map(part);
      fixtures.forEach((fixture, index) => {
        expect(fixture.min.y).toBeCloseTo(cabinetTop.max.y, 6);
        expect(fixture.min.x).toBeGreaterThan(cabinetTop.min.x);
        expect(fixture.max.x).toBeLessThan(cabinetTop.max.x);
        expect(fixture.min.z).toBeGreaterThan(cabinetTop.min.z);
        expect(fixture.max.z).toBeLessThan(cabinetTop.max.z);
        fixtures.slice(0, index).forEach(other => expect(fixture.intersectsBox(other)).toBe(false));
      });
      const leaningFrames = ["leaning-print", "leaning-study"].map(name =>
        root.getObjectByName("table-tilt-studio-" + name)!,
      );
      const rearBaseboard = part("rear-baseboard");
      for (const group of leaningFrames) {
        const frame = boundsOf(group);
        expect(frame.min.y).toBeCloseTo(toWorld(geometry.floor.center.y), 6);
        expect(frame.max.z).toBeCloseTo(part("rear-wall").min.z, 6);
        expect(frame.intersectsBox(part("sideboard"))).toBe(false);
        // The leaning frame's upper edge reaches the wall above the baseboard.
        // Check the oriented volumes so empty space below that edge is excluded.
        for (const mesh of group.children as THREE.Mesh[]) {
          mesh.geometry.computeBoundingBox();
          const panel = new OBB().fromBox3(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld);
          expect(panel.intersectsBox3(rearBaseboard), mesh.name).toBe(false);
        }
      }
      expect(boundsOf(leaningFrames[0]).intersectsBox(boundsOf(leaningFrames[1]))).toBe(false);
      const apron = part("sill-apron");
      expect(apron.max.y).toBeCloseTo(part("window-sill").min.y, 6);
      expect(apron.min.x).toBeCloseTo(part("side-wall").max.x, 6);
    });
  });

  it("joins two solid walls to the original single floor and clears the table and subjects", () => {
    withMountedTableTilt(root => {
      const room = studio(root);
      expect(room).toBeInstanceOf(THREE.Group);
      const mounted = [root, ...root.children, ...room.children];
      const unique = (name: string) => {
        const matches = mounted.filter(object => object.name === name);
        expect(matches, name).toHaveLength(1);
        return matches[0];
      };
      expect(unique("table-tilt-studio-environment")).toBe(room);
      const floor = unique("table-tilt-floor");
      const planes: THREE.Mesh[] = [];
      root.traverse(object => {
        if (!(object instanceof THREE.Mesh) || !(object.geometry instanceof THREE.PlaneGeometry)) return;
        // Count floor-height planes from actual normals. An editorial print
        // can have a horizontal orientation baked into vertices above the table.
        const normal = new THREE.Vector3().fromBufferAttribute(object.geometry.attributes.normal, 0)
          .transformDirection(object.matrixWorld);
        const point = new THREE.Vector3().fromBufferAttribute(object.geometry.attributes.position, 0)
          .applyMatrix4(object.matrixWorld);
        if (Math.abs(normal.y) > 0.99999 && Math.abs(point.y - toWorld(geometry.floor.center.y)) < 1e-6) {
          planes.push(object);
        }
      });
      expect(planes).toEqual([floor]);
      const floorBounds = boundsOf(floor);
      expect(floorBounds.min.y).toBeCloseTo(toWorld(geometry.floor.center.y), 7);
      expect(floorBounds.getSize(new THREE.Vector3()).toArray()).toEqual([
        toWorld(geometry.floor.width), expect.closeTo(0, 7), toWorld(geometry.floor.depth),
      ]);

      const rear = boundsOf(unique("table-tilt-studio-rear-wall"));
      const side = boundsOf(unique("table-tilt-studio-side-wall"));
      expect(rear.min.z).toBeCloseTo(side.max.z, 6);
      expect(rear.max.z).toBeCloseTo(floorBounds.max.z, 6);
      expect(side.min.x).toBeCloseTo(floorBounds.min.x, 6);
      expect(side.min.z).toBeCloseTo(floorBounds.min.z, 6);
      for (const wall of [rear, side]) {
        expect(wall.min.y).toBeCloseTo(floorBounds.max.y, 6);
        expect(wall.max.y - wall.min.y).toBeCloseTo(toWorld(4000), 6);
        expect(wall.getSize(new THREE.Vector3()).toArray().every(size => Number.isFinite(size) && size > 0)).toBe(true);
      }
      expect(rear.max.z - rear.min.z).toBeCloseTo(toWorld(180), 6);
      expect(side.max.x - side.min.x).toBeCloseTo(toWorld(180), 6);

      const occupied = [
        root.getObjectByName("table-tilt-tabletop")!,
        ...geometry.subjects.map(subject => root.getObjectByName(subject.semanticName + "-anchor")!),
      ];
      for (const part of room.children) {
        for (const subject of occupied) expect(boundsOf(part).intersectsBox(boundsOf(subject))).toBe(false);
      }
    });
  });

  it("opens the entire wall thickness and has outward solid geometry around the window", () => {
    withMountedTableTilt(root => {
      const ray = (origin: number[], direction: number[]) =>
        new THREE.Raycaster(new THREE.Vector3().fromArray(origin), new THREE.Vector3().fromArray(direction), 0, 2)
          .intersectObject(studio(root), true);
      // The centre is now divided by the mullion. Verify every open pane
      // from both sides and separately prove that the frame is physical.
      for (const y of [-0.36, 0.62]) for (const z of [5.83, 6.73]) {
        expect(ray([-3.25, y, z], [-1, 0, 0])).toHaveLength(0);
        expect(ray([-4.4, y, z], [1, 0, 0])).toHaveLength(0);
      }
      expect(ray([-3.25, 0.10, 6.275], [-1, 0, 0])[0]?.object.name)
        .toBe("table-tilt-studio-window-mullion");
      expect(ray([-3.25, 0.30, 5.83], [-1, 0, 0])[0]?.object.name)
        .toBe("table-tilt-studio-window-transom");
      const [jamb] = ray([-3.25, 0.10, 5.38], [-1, 0, 0]);
      expect(jamb?.object.name).toBe("table-tilt-studio-window-frame");
      for (const [origin, direction, name, expectedNormal] of [
        [[-3.25, 1.25, 6.275], [-1, 0, 0], "side", [1, 0, 0]],
        [[0, 1.25, 8], [0, 0, 1], "rear", [0, 0, -1]],
      ] as const) {
        const [hit] = ray([...origin], [...direction]);
        expect(hit?.object.name).toBe(`table-tilt-studio-${name}-wall`);
        const normal = hit.face!.normal.clone().transformDirection(hit.object.matrixWorld);
        expect(normal.distanceTo(new THREE.Vector3(...expectedNormal))).toBeLessThan(1e-7);
      }
    });
  });

  it("aims the daylight key through a mounted pane with the existing shadow policy", () => {
    withMountedTableTilt(root => {
      const lighting = getSceneSubjectRegistration("table-tilt")?.presentationLighting;
      if (!lighting?.profile) throw new Error("Missing Table Tilt daylight recipe");
      const sharedKey = TEACHING_PRESENTATION_LIGHTING_PROFILE.key;
      const { color, intensity, ...shadows } = lighting.profile.key;
      const { color: baseColor, intensity: baseIntensity, ...baseShadows } = sharedKey;
      expect(shadows).toEqual(baseShadows);
      expect([color, intensity]).not.toEqual([baseColor, baseIntensity]);

      const from = vectorInWorld(lighting.targetMm);
      const { x, y, z } = lighting.keyOffsetWorld;
      const direction = new THREE.Vector3(x, y, z).normalize();
      const wall = boundsOf(root.getObjectByName("table-tilt-studio-side-wall")!);
      expect(direction.x).toBeLessThan(0);
      const beyond = (wall.min.x - toWorld(50) - from.x) / direction.x;
      const ray = new THREE.Raycaster(from, direction, 0, beyond);
      expect(ray.intersectObject(studio(root), true)).toHaveLength(0);
    });
  });

  it("mounts the sideboard on the floor with a supported camera and a fixed wall print", () => {
    withMountedTableTilt(root => {
      const part = (name: string) => {
        const object = root.getObjectByName("table-tilt-studio-" + name);
        expect(object, name).toBeDefined();
        const bounds = boundsOf(object!);
        expect(bounds.getSize(new THREE.Vector3()).toArray().every(size =>
          Number.isFinite(size) && size > 0,
        )).toBe(true);
        return bounds;
      };
      const plinth = part("sideboard-plinth");
      const carcass = part("sideboard-carcass");
      const top = part("sideboard-top");
      const camera = part("display-camera");
      const frame = part("landscape-print");
      const rear = part("rear-wall");
      expect(plinth.min.y).toBeCloseTo(toWorld(geometry.floor.center.y), 6);
      expect(plinth.max.y).toBeCloseTo(carcass.min.y, 6);
      expect(carcass.max.y).toBeCloseTo(top.min.y, 6);
      expect(camera.min.y).toBeCloseTo(top.max.y, 6);
      expect(camera.min.x).toBeGreaterThan(top.min.x);
      expect(camera.max.x).toBeLessThan(top.max.x);
      expect(camera.min.z).toBeGreaterThan(top.min.z);
      expect(camera.max.z).toBeLessThan(top.max.z);
      expect(frame.max.z).toBeCloseTo(rear.min.z, 6);
      expect(top.max.z).toBeLessThan(rear.min.z);
    });
  });

  it.each(lensStates)("fits mounted room depth and keeps the window outside the %s film", (_, tilt, focus) => {
    withMountedTableTilt(root => {
      const optics = opticsFor(tilt, focus);
      const initial = getGroundGlassClipRangeWorld(tableTiltScene, optics.lensCenterWorld);
      const camera = new THREE.PerspectiveCamera();
      const config = configureGroundGlassCamera(camera, optics, initial.near, initial.far);
      if (!config.ok) throw new Error(config.reason);
      const [x, y, z] = config.pose.forwardWorld;
      const clip = getGroundGlassClipRangeWorld(tableTiltScene, optics.lensCenterWorld, { x, y, z });
      expect(configureGroundGlassCamera(camera, optics, clip.near, clip.far).ok).toBe(true);
      const depths = cornersOf(boundsOf(studio(root))).map(point => -point.applyMatrix4(camera.matrixWorldInverse).z);
      expect(Math.max(...depths)).toBeLessThan(clip.far);
      const frame = root.getObjectByName("table-tilt-studio-window-frame")!;
      const windowXs = cornersOf(boundsOf(frame)).map(point => point.project(camera).x);
      expect(Math.min(...windowXs)).toBeGreaterThan(1);
    });
  });

  it("keeps the mounted architecture behind all tabletop and diagnostic sightlines", () => {
    withMountedTableTilt(root => {
      const positions = [
        vectorInWorld(geometry.observerCamera.position),
        vectorInWorld(tableTiltScene.cameraPlacement.position),
        new THREE.Vector3(-3.25, 0.8, 1.35),
        new THREE.Vector3(3.6, 1, 2.75),
        new THREE.Vector3(2.7, 3.3, 2.15),
      ];
      const targets = [
        ...getTabletopWorldCorners(),
        ...geometry.subjects.flatMap(subject => subject.focusSamples.map(sample => sample.worldPosition)),
      ].map(vectorInWorld);
      for (const position of positions) {
        for (const target of targets) {
          const direction = target.clone().sub(position).normalize();
          const ray = new THREE.Raycaster(position, direction, 0, position.distanceTo(target));
          expect(ray.intersectObject(studio(root), true)).toHaveLength(0);
        }
      }
    });
  });

  it("detects a wall inserted within the mounted environment", () => {
    withMountedTableTilt(root => {
      const lens = lensFor(calibration.frontTiltDeg, calibration.focusDistanceMm);
      const subject = geometry.farSubject;
      const target = vectorInWorld(subject.focusDetailProbeWorld);
      const verify = () => verifySampleRay(root, lens, target, subject.semanticName, diagnosticNames[2]);
      expect(verify()).toBeGreaterThan(0);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.18), new THREE.MeshStandardMaterial());
      wall.name = "test-only studio wall";
      wall.position.copy(lens).lerp(target, 0.5);
      studio(root).add(wall);
      root.updateMatrixWorld(true);
      try {
        expect(verify).toThrow("diagnostic was occluded by test-only studio wall");
      } finally {
        wall.removeFromParent();
        wall.geometry.dispose();
        wall.material.dispose();
      }
      expect(verify()).toBeGreaterThan(0);
    });
  });
});
