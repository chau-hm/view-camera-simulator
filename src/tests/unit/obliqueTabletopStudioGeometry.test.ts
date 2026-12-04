import * as THREE from "three";
import { OBB } from "three/addons/math/OBB.js";
import { expect, test } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import { OBLIQUE_TABLETOP_ASSET_KEY, createRegisteredSceneAsset, disposeRegisteredSceneAsset } from "../../render/assets/sceneAssetRegistry";
import { toWorld } from "../../render/rttUtils";
import { obliqueTabletopScene } from "../../scenes/definitions/oblique-tabletop";
import geometry from "../../scenes/obliqueTabletopGeometry";
import { obliqueTabletopCompoundCalibration } from "../../scenes/obliqueTabletopCompoundCalibration";
import { OBLIQUE_TABLETOP_PRESENTATION } from "../../scenes/presentation/obliqueTabletop";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";

const hasAncestorNamed = (object: THREE.Object3D, name: string): boolean => {
  let current: THREE.Object3D | null = object;
  while (current) {
    if (current.name === name) return true;
    current = current.parent;
  }
  return false;
};

const visibleMeshes = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    let current: THREE.Object3D | null = object;
    while (current) {
      if (!current.visible) return;
      current = current.parent;
    }
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (!materials.some((material) => material.visible && material.opacity > 0)) return;
    meshes.push(object);
  });
  return meshes;
};

const worldPoint = (point: { x: number; y: number; z: number }): THREE.Vector3 =>
  new THREE.Vector3(toWorld(point.x), toWorld(point.y), toWorld(point.z));

const findSurfaceNear = (
  meshes: THREE.Mesh[],
  point: THREE.Vector3,
  boardNormal: THREE.Vector3,
  label: string,
): THREE.Intersection<THREE.Object3D> => {
  const origin = point.clone().addScaledVector(boardNormal, toWorld(30));
  const hits = new THREE.Raycaster(
    origin,
    boardNormal.clone().negate(),
    0,
    toWorld(60),
  ).intersectObjects(meshes, false);
  const hit = hits[0];
  if (!hit) throw new Error(`${label} has no mounted surface within 60 mm`);
  if (!hasAncestorNamed(hit.object, "oblique-tabletop-subject-board-assembly")) {
    throw new Error(`${label} surface is blocked by ${hit.object.name || hit.object.type}`);
  }
  if (Math.abs(hit.distance - toWorld(30)) > toWorld(20)) {
    const offsetMm = 30 - hit.distance / toWorld(1);
    throw new Error(`${label} mounted surface is offset ${offsetMm} mm from its canonical point`);
  }
  return hit;
};

const firstLensHit = (
  meshes: THREE.Mesh[],
  lens: THREE.Vector3,
  surface: THREE.Intersection<THREE.Object3D>,
): THREE.Intersection<THREE.Object3D> | undefined => {
  const delta = surface.point.clone().sub(lens);
  return new THREE.Raycaster(
    lens,
    delta.clone().normalize(),
    0,
    delta.length() + toWorld(0.1),
  ).intersectObjects(meshes, false)[0];
};

const assertLensSeesSurface = (
  meshes: THREE.Mesh[],
  lens: THREE.Vector3,
  surface: THREE.Intersection<THREE.Object3D>,
  label: string,
): void => {
  const hit = firstLensHit(meshes, lens, surface);
  if (!hit) throw new Error(`${label} has no hit from the physical lens centre`);
  if (
    hit.object !== surface.object ||
    hit.point.distanceTo(surface.point) > toWorld(0.1)
  ) {
    throw new Error(
      `${label} is occluded by ${hit.object.name || hit.object.type} before its mounted surface`,
    );
  }
};

const worldBounds = (mesh: THREE.Mesh): THREE.Box3 => {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
};

const mountedObb = (mesh: THREE.Mesh): OBB => {
  mesh.geometry.computeBoundingBox();
  return new OBB().fromBox3(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld);
};

const namedMeshes = (root: THREE.Object3D, name: string): THREE.Mesh[] => {
  const matches: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh && object.name === name) matches.push(object);
  });
  return matches;
};

const withMountedSubject = (run: (root: THREE.Group) => void): void => {
  const root = createRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, {
    presentation: OBLIQUE_TABLETOP_PRESENTATION,
  });
  const scene = new THREE.Scene();
  scene.add(root);
  scene.updateMatrixWorld(true);
  try {
    run(root);
  } finally {
    scene.remove(root);
    disposeRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, root);
  }
};

test("mounted Oblique Tabletop exposes its canonical board targets from the physical lens", () => {
  withMountedSubject((root) => {
    const compound = obliqueTabletopCompoundCalibration.public;
    const states = [
      ["neutral", {}],
      ["Tilt-only", geometry.tiltOnlyCalibration],
      ["compound", compound],
      ["guided f/22", { ...compound, aperture: 22 as const }],
    ] as const;
    const lenses = states.map(([label, state]) => ({
      label,
      center: worldPoint(deriveOpticsState({
        ...DEFAULT_CAMERA_STATE,
        ...obliqueTabletopScene.cameraPreset,
        ...state,
        activeSceneId: obliqueTabletopScene.id,
      }, obliqueTabletopScene).lensCenterWorld),
    }));
    const basis = geometry.subjectBoardTransformBasis;
    const boardNormal = new THREE.Vector3(basis.localY.x, basis.localY.y, basis.localY.z).normalize();
    const board = root.getObjectByName("oblique-tabletop-subject-board-assembly");
    expect(board).toBeInstanceOf(THREE.Group);

    root.updateMatrixWorld(true);
    const boardCenter = board!.getWorldPosition(new THREE.Vector3());
    expect(boardCenter.distanceTo(worldPoint(geometry.subjectBoard.center))).toBeLessThan(toWorld(0.01));
    const transformedAxes = [
      [new THREE.Vector3(1, 0, 0), basis.localX],
      [new THREE.Vector3(0, 1, 0), basis.localY],
      [new THREE.Vector3(0, 0, 1), basis.localZ],
    ] as const;
    for (const [localAxis, expectedAxis] of transformedAxes) {
      const worldAxis = board!.localToWorld(localAxis.clone()).sub(boardCenter).normalize();
      const expected = new THREE.Vector3(expectedAxis.x, expectedAxis.y, expectedAxis.z).normalize();
      expect(worldAxis.distanceTo(expected)).toBeLessThan(1e-7);
    }

    const meshes = visibleMeshes(root);
    const checkLensVisibility = (surface: THREE.Intersection<THREE.Object3D>, label: string) => {
      for (const lens of lenses) {
        assertLensSeesSurface(meshes, lens.center, surface, `${lens.label}: ${label}`);
      }
    };
    for (const sample of geometry.subjectBoardAnalyticalSurfaceSamples) {
      const surface = findSurfaceNear(meshes, worldPoint(sample.worldPosition), boardNormal, `Analytical sample ${sample.id}`);
      checkLensVisibility(surface, `Analytical sample ${sample.id}`);
    }

    for (const sample of geometry.subjectBoardVisibleFocusSamples) {
      const label = `Visible focus target ${sample.id}`;
      const surface = findSurfaceNear(meshes, worldPoint(sample.worldPosition), boardNormal, label);
      expect(hasAncestorNamed(surface.object, `oblique-tabletop-board-detail-${sample.id}`), label).toBe(true);
      checkLensVisibility(surface, label);
    }

    for (const marker of geometry.boardMarkers) {
      const label = `Board marker ${marker.id}`;
      const surface = findSurfaceNear(meshes, worldPoint(marker.worldPosition), boardNormal, label);
      expect(hasAncestorNamed(surface.object, `oblique-tabletop-marker-${marker.id}`), label).toBe(true);
      checkLensVisibility(surface, label);
    }
  });
});

test("the mounted-target visibility check detects an opaque lens-path blocker", () => {
  withMountedSubject((root) => {
    const optics = deriveOpticsState(
      {
        ...DEFAULT_CAMERA_STATE,
        ...obliqueTabletopScene.cameraPreset,
        activeSceneId: obliqueTabletopScene.id,
      },
      obliqueTabletopScene,
    );
    const lens = worldPoint(optics.lensCenterWorld);
    const basis = geometry.subjectBoardTransformBasis.localY;
    const normal = new THREE.Vector3(basis.x, basis.y, basis.z).normalize();
    const sample = geometry.subjectBoardVisibleFocusSamples.find(({ id }) => id === "middle");
    if (!sample) throw new Error("Missing canonical middle focus sample");
    const meshes = visibleMeshes(root);
    const surface = findSurfaceNear(meshes, worldPoint(sample.worldPosition), normal, "Middle focus target");
    assertLensSeesSurface(meshes, lens, surface, "Middle focus target");

    const blocker = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, 0.18),
      new THREE.MeshBasicMaterial({ color: "#ff00ff" }),
    );
    blocker.name = "test-only lens-path blocker";
    blocker.position.copy(lens).lerp(surface.point, 0.5);
    root.add(blocker);
    root.updateMatrixWorld(true);
    try {
      expect(() => assertLensSeesSurface(visibleMeshes(root), lens, surface, "Middle focus target"))
        .toThrow("occluded by test-only lens-path blocker");
    } finally {
      blocker.removeFromParent();
      blocker.geometry.dispose();
      blocker.material.dispose();
    }
  });
});

test("worktable feet, legs, mounting plates, skids, and rear struts form mounted contacts", () => {
  withMountedSubject((root) => {
    root.updateMatrixWorld(true);
    const underframe = root.getObjectByName("oblique-tabletop-worktable-underframe");
    expect(underframe).toBeInstanceOf(THREE.Group);
    const floorY = toWorld(geometry.floor.center.y);
    const tabletopTopY = toWorld(geometry.tabletop.center.y + geometry.tabletop.thickness / 2);
    const tabletopUndersideY = toWorld(geometry.tabletop.center.y - geometry.tabletop.thickness / 2);

    for (const support of geometry.tableSupports) {
      const leg = namedMeshes(root, `oblique-tabletop-support-${support.id}`)[0];
      const foot = namedMeshes(root, `oblique-tabletop-foot-${support.id}`)[0];
      expect(leg, `Missing worktable leg ${support.id}`).toBeDefined();
      expect(foot, `Missing worktable foot ${support.id}`).toBeDefined();
      const legBounds = worldBounds(leg!);
      const footBounds = worldBounds(foot!);
      const expected = worldPoint(support.center);
      const legCenter = leg!.getWorldPosition(new THREE.Vector3());
      const footCenter = foot!.getWorldPosition(new THREE.Vector3());
      expect(legCenter.x).toBeCloseTo(expected.x, 7);
      expect(legCenter.z).toBeCloseTo(expected.z, 7);
      expect(footCenter.x).toBeCloseTo(expected.x, 7);
      expect(footCenter.z).toBeCloseTo(expected.z, 7);
      expect(footBounds.min.y).toBeCloseTo(floorY, 7);
      expect(footBounds.max.y).toBeCloseTo(legBounds.min.y, 7);

      const underframeMeshes = visibleMeshes(underframe!);
      const bearingContact = new THREE.Raycaster(
        new THREE.Vector3(expected.x + toWorld(200), tabletopUndersideY - toWorld(0.5), expected.z),
        new THREE.Vector3(-1, 0, 0),
        0,
        toWorld(400),
      ).intersectObjects(underframeMeshes, false)[0];
      expect(bearingContact, `No underframe reaches the tabletop underside at ${support.id}`).toBeDefined();
      expect(Math.abs(bearingContact!.point.x - expected.x)).toBeLessThan(toWorld(160));
      expect(bearingContact!.point.y).toBeCloseTo(tabletopUndersideY - toWorld(0.5), 7);
    }

    const skids = namedMeshes(root, "oblique-tabletop-board-skid");
    const rearStruts = namedMeshes(root, "oblique-tabletop-board-rear-strut");
    const pivots = namedMeshes(root, "oblique-tabletop-board-pivot-bracket");
    const frontHinges = namedMeshes(root, "oblique-tabletop-board-front-hinge");
    expect(skids).toHaveLength(2);
    expect(rearStruts).toHaveLength(2);
    expect(pivots).toHaveLength(2);
    expect(frontHinges).toHaveLength(2);
    for (const skid of skids) {
      const bounds = worldBounds(skid);
      expect(bounds.min.y).toBeCloseTo(tabletopTopY, 7);
      expect(bounds.min.x).toBeGreaterThanOrEqual(toWorld(-geometry.tabletop.width / 2));
      expect(bounds.max.x).toBeLessThanOrEqual(toWorld(geometry.tabletop.width / 2));
      expect(bounds.min.z).toBeGreaterThanOrEqual(toWorld(geometry.tabletop.center.z - geometry.tabletop.depth / 2));
      expect(bounds.max.z).toBeLessThanOrEqual(toWorld(geometry.tabletop.center.z + geometry.tabletop.depth / 2));
    }
    for (const strut of rearStruts) {
      const strutObb = mountedObb(strut);
      expect(skids.some((skid) => strutObb.intersectsOBB(mountedObb(skid)))).toBe(true);
      expect(pivots.some((pivot) => strutObb.intersectsOBB(mountedObb(pivot)))).toBe(true);
    }

    const board = root.getObjectByName("oblique-tabletop-subject-board");
    expect(board).toBeInstanceOf(THREE.Mesh);
    for (const hinge of frontHinges) {
      const hingeObb = mountedObb(hinge);
      expect(hingeObb.intersectsOBB(mountedObb(board as THREE.Mesh))).toBe(true);
      expect(skids.some((skid) => hingeObb.intersectsOBB(mountedObb(skid)))).toBe(true);
    }
    const supportedEdge = geometry.subjectBoardLocalPointToWorld({
      x: 0,
      y: -geometry.subjectBoard.thickness / 2,
      z: geometry.subjectBoard.nearLocalDepth,
    });
    expect(toWorld(supportedEdge.y)).toBeCloseTo(tabletopTopY, 7);
    const edgeInBoard = (board as THREE.Mesh).worldToLocal(worldPoint(supportedEdge));
    expect(Math.abs(edgeInBoard.y + toWorld(geometry.subjectBoard.thickness / 2))).toBeLessThan(toWorld(0.01));
  });
});

// Camera positions and canvas aspect ratios measured through the public orbit,
// wheel, reset and expand controls on PR #407. Camera coordinates are metres.
const measuredObserverViews = [
  ["left", [0.147012, 3.0794, -0.778178], 514 / 410],
  ["right", [5.330149, 3.0794, 4.574504], 514 / 410],
  ["wide", [4.897347, 4.654102, -0.415366], 514 / 410],
  ["elevated", [2.389798, 5.570733, 3.683408], 514 / 410],
  ["lower", [6.068006, -1.03386, 3.736147], 514 / 410],
  ["rear", [4.549246, 0.575353, 8.705451], 514 / 410],
  ["default", [3.6, 3.4, 0.9], 514 / 410],
  ["expanded", [3.6, 3.4, 0.9], 1074 / 763],
  ["compact", [3.6, 3.4, 0.9], 115 / 91],
  ["phase-c-default", [3.273, 2.316, -0.134], 514 / 410],
  ["phase-c-expanded", [3.273, 2.316, -0.134], 1074 / 763],
] as const;

test("the studio covers the measured Observer views and keeps the station in sight", () => {
  withMountedSubject((root) => {
    const meshes = visibleMeshes(root);
    const misses: string[] = [];
    const blocked: string[] = [];
    const stationCenter = worldPoint(geometry.subjectBoard.center);

    for (const [label, [cameraX, cameraY, cameraZ], aspect] of measuredObserverViews) {
      const camera = new THREE.PerspectiveCamera(45, aspect, 0.01, 200);
      camera.position.set(cameraX, cameraY, cameraZ);
      camera.lookAt(worldPoint(geometry.observerCamera.target));
      camera.updateMatrixWorld();

      // A real window can pass a ray through its opening to the courtyard.
      // Only rays that miss all represented surfaces expose the world background.
      const ray = new THREE.Raycaster(undefined, undefined, camera.near, camera.far);
      let empty = 0;
      for (const x of [-0.97, -0.72, -0.48, -0.24, 0, 0.24, 0.48, 0.72, 0.97]) {
        for (const y of [-0.97, -0.65, -0.32, 0, 0.32, 0.65, 0.97]) {
          ray.setFromCamera(new THREE.Vector2(x, y), camera);
          if (ray.intersectObjects(meshes, false).length === 0) empty += 1;
        }
      }
      if (empty) misses.push(`${label}: ${empty}/63 exposed rays`);

      ray.set(camera.position, stationCenter.clone().sub(camera.position).normalize());
      const hit = ray.intersectObjects(meshes, false)[0];
      if (!hit || !hasAncestorNamed(hit.object, "oblique-tabletop-subject-board-assembly")) {
        blocked.push(`${label}: ${hit?.object.name || "no board hit"}`);
      }
    }
    expect(misses, "Uncovered Observer view sectors").toEqual([]);
    expect(blocked, "Observer sightlines to the central board").toEqual([]);
  });
});

test("representative seeded studio assemblies preserve mounted targets and the window key path", async () => {
  const { resolveSceneVariationDescriptor, createSceneVariantIdentity } = await import("../../scenes/sceneVariation");
  const seeds = [null, 0, 4, 1, 3, 2, 5, 9, 15];
  for (const seed of seeds) {
    const descriptor = seed === null ? undefined : (resolveSceneVariationDescriptor(obliqueTabletopScene, createSceneVariantIdentity("oblique-tabletop", seed, 1)) ?? undefined);
    if (seed !== null && !descriptor) throw new Error("Expected variation descriptor");
    const root = createRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, {
      presentation: OBLIQUE_TABLETOP_PRESENTATION, variationDescriptor: descriptor,
    });
    const scene = new THREE.Scene(); scene.add(root); scene.updateMatrixWorld(true);
    try {
      const meshes = visibleMeshes(root);
      const added = meshes.filter((mesh) => hasAncestorNamed(mesh, "oblique-tabletop-variant-studio-furnishings") || hasAncestorNamed(mesh, "oblique-tabletop-window-work-groups") || hasAncestorNamed(mesh, "oblique-tabletop-project-display-groups") || hasAncestorNamed(mesh, "oblique-tabletop-window-bench-storage") || hasAncestorNamed(mesh, "oblique-tabletop-rear-project-wall") || hasAncestorNamed(mesh, "oblique-tabletop-window-seating") || hasAncestorNamed(mesh, "oblique-tabletop-spatial-rear-feature") || hasAncestorNamed(mesh, "oblique-tabletop-window-workstations"));
      expect(added.length, `seed ${seed}`).toBeGreaterThan(0);
      const planned = await import("../../scenes/obliqueTabletopStudioVariation");
      const assemblies: THREE.Object3D[] = [];
      root.traverse((object) => { if (object.userData.studioAssembly) assemblies.push(object); });
      expect(assemblies.length).toBe(planned.createObliqueTabletopStudioPlan(descriptor).objects.length);
      for (const assembly of assemblies) {
        const actual = new THREE.Box3().setFromObject(assembly);
        const bound = planned.getStudioAssemblyBoundsMm(assembly.userData.studioAssembly);
        const envelope = new THREE.Box3(worldPoint(bound.min), worldPoint(bound.max)).expandByScalar(0.00001);
        expect(envelope.containsBox(actual), `seed ${seed}: ${assembly.name} actual ${JSON.stringify(actual)} envelope ${JSON.stringify(envelope)}`).toBe(true);
      }
      const stationCenter = worldPoint(geometry.subjectBoard.center);
      for (const [label, [x, y, z]] of measuredObserverViews) {
        const camera = new THREE.Vector3(x, y, z);
        const ray = new THREE.Raycaster(camera, stationCenter.clone().sub(camera).normalize());
        const hit = ray.intersectObjects(meshes, false)[0];
        expect(hit && hasAncestorNamed(hit.object, "oblique-tabletop-subject-board-assembly"), `seed ${seed}: ${label} Observer sightline`).toBe(true);
      }
      const normalBasis = geometry.subjectBoardTransformBasis.localY;
      const normal = new THREE.Vector3(normalBasis.x, normalBasis.y, normalBasis.z).normalize();
      const lenses = [{}, geometry.tiltOnlyCalibration, obliqueTabletopCompoundCalibration.public, { ...obliqueTabletopCompoundCalibration.public, aperture: 22 as const }].map((state) =>
        worldPoint(deriveOpticsState({ ...DEFAULT_CAMERA_STATE, ...obliqueTabletopScene.cameraPreset, ...state, activeSceneId: obliqueTabletopScene.id }, obliqueTabletopScene).lensCenterWorld));
      for (const sample of [...geometry.subjectBoardAnalyticalSurfaceSamples, ...geometry.subjectBoardVisibleFocusSamples, ...geometry.boardMarkers]) {
        const point = worldPoint(sample.worldPosition);
        const surface = findSurfaceNear(meshes, point, normal, `seed ${seed}: ${sample.id}`);
        for (const lens of lenses) assertLensSeesSurface(meshes, lens, surface, `seed ${seed}: ${sample.id}`);
        const lightDirection = new THREE.Vector3(-8.8, 2.7, 0);
        const hits = new THREE.Raycaster(point.clone().addScaledVector(normal, 0.002), lightDirection.clone().normalize(), 0, lightDirection.length()).intersectObjects(added, false);
        expect(hits, `seed ${seed}: ${sample.id} added object in key path`).toHaveLength(0);
      }
    } finally { scene.remove(root); disposeRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, root); }
  }
});
