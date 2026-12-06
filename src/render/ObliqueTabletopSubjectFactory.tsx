import * as THREE from "three";
import type {
  ObliqueTabletopBoardMarker,
  ObliqueTabletopSubjectSample,
} from "../scenes/obliqueTabletopGeometry";
import type { ObliqueTabletopPresentation } from "../scenes/presentation/obliqueTabletop";
import type { SceneVariationDescriptor } from "../types/sceneVariation";
import { createProceduralSurfaceMaterial } from "./ProceduralSurfaceMaterials";
import { toWorld } from "./rttUtils";
import {
  disposeTeachingSubjectResources,
} from "./TeachingMaterials";
import { addBoardConstruction, addDraftingUnderframe } from "./oblique-tabletop/DraftingFurniture";
import { addStudioProps } from "./oblique-tabletop/StudioProps";
import { addStudioRoom, studioFootprint } from "./oblique-tabletop/StudioRoom";
import { createDraftingDetailMaterial, createReferenceTabMaterial } from "./oblique-tabletop/DetailPrints";
import { createWorktopOak } from "./oblique-tabletop/WorktopOak";
import { createDraftingSheetTexture } from "./oblique-tabletop/DraftingSheet";
import { createObliqueTabletopStudioPlan } from "../scenes/obliqueTabletopStudioVariation";
import { studioPalette } from "./oblique-tabletop/StudioPalette";

const standardMaterial = (color: string, roughness = 0.84) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });

const basicMaterial = (color: string) => new THREE.MeshBasicMaterial({ color });

type ObliqueTabletopGeometry = ObliqueTabletopPresentation["geometry"];
export type ObliqueTabletopAssetRequest = Readonly<{
  presentation: ObliqueTabletopPresentation;
  variationDescriptor?: SceneVariationDescriptor;
}>;

const setSubjectBoardTransform = (
  geometry: ObliqueTabletopGeometry,
  boardAssembly: THREE.Group,
): void => {
  const basis = geometry.subjectBoardTransformBasis;
  boardAssembly.matrixAutoUpdate = false;
  boardAssembly.matrix.makeBasis(
    new THREE.Vector3(basis.localX.x, basis.localX.y, basis.localX.z),
    new THREE.Vector3(basis.localY.x, basis.localY.y, basis.localY.z),
    new THREE.Vector3(basis.localZ.x, basis.localZ.y, basis.localZ.z),
  );
  boardAssembly.matrix.setPosition(
    new THREE.Vector3(
      toWorld(geometry.subjectBoard.center.x),
      toWorld(geometry.subjectBoard.center.y),
      toWorld(geometry.subjectBoard.center.z),
    ),
  );
  // r185 world-position queries require manually assigned matrices to be dirty.
  boardAssembly.matrixWorldNeedsUpdate = true;
};

const addBoardPlanSurface = (
  geometry: ObliqueTabletopGeometry,
  boardAssembly: THREE.Group,
): THREE.DataTexture => {
  const map = createDraftingSheetTexture();
  const surfaceMaterial = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.96,
    emissive: "#ffffff",
    emissiveMap: map,
    emissiveIntensity: 0.10,
  });
  const surface = new THREE.Mesh(
    new THREE.BoxGeometry(
      toWorld(geometry.subjectBoard.width - 80),
      toWorld(3),
      toWorld(geometry.subjectBoard.depth - 80),
    ),
    surfaceMaterial,
  );
  surface.name = "oblique-tabletop-subject-board-plan-surface";
  surface.position.y = toWorld(geometry.subjectBoardFaceLocalY + 1.5);
  boardAssembly.add(surface);
  return map;
};

const addAnalyticalSurfaceSamples = (
  geometry: ObliqueTabletopGeometry,
  boardAssembly: THREE.Group,
): void => {
  geometry.subjectBoardAnalyticalSurfaceSamples.forEach((sample) => {
    const sampleNode = new THREE.Object3D();
    sampleNode.name = `oblique-tabletop-board-surface-sample-${sample.id}`;
    sampleNode.position.set(
      toWorld(sample.localPosition.x),
      toWorld(geometry.subjectBoardFocusSurfaceLocalY),
      toWorld(sample.localPosition.z),
    );
    sampleNode.userData = {
      analyticalCoverageSampleId: sample.id,
      geometryAnchor: "canonical-subject-board-surface",
      focusSampleWorldMm: { ...sample.worldPosition },
    };
    boardAssembly.add(sampleNode);
  });
};

const addBoardFocusDetail = (
  geometry: ObliqueTabletopGeometry,
  boardAssembly: THREE.Group,
  sample: ObliqueTabletopSubjectSample,
  detailGeometry: THREE.BoxGeometry,
  material: THREE.MeshStandardMaterial,
): void => {
  const detailGroup = new THREE.Group();
  detailGroup.name = `oblique-tabletop-board-detail-${sample.id}`;
  detailGroup.position.set(
    toWorld(sample.localPosition.x),
    0,
    toWorld(sample.localPosition.z),
  );
  detailGroup.userData = {
    focusTargetId: sample.id,
    geometryAnchor: "visible-subject-board-detail",
    focusSampleWorldMm: { ...sample.worldPosition },
  };

  const detail = new THREE.Mesh(detailGeometry, material);
  detail.name = `oblique-tabletop-board-detail-${sample.id}-surface`;
  detail.position.y = toWorld(
    geometry.subjectBoardFaceLocalY + geometry.focusDetailGeometry.height / 2,
  );
  detailGroup.add(detail);

  const focusProbe = new THREE.Object3D();
  focusProbe.name = `oblique-tabletop-focus-detail-${sample.id}`;
  focusProbe.position.y = toWorld(geometry.subjectBoardFocusSurfaceLocalY);
  focusProbe.userData = {
    focusTargetId: sample.id,
    geometryAnchor: "visible-subject-board-focus-probe",
    focusProbeWorldMm: { ...sample.worldPosition },
  };
  detailGroup.add(focusProbe);
  boardAssembly.add(detailGroup);
};

const addMarker = (
  geometry: ObliqueTabletopGeometry,
  boardAssembly: THREE.Group,
  marker: ObliqueTabletopBoardMarker,
): void => {
  const markerGroup = new THREE.Group();
  markerGroup.name = `oblique-tabletop-marker-${marker.id}`;
  markerGroup.position.set(
    toWorld(marker.localPosition.x),
    0,
    toWorld(marker.localPosition.z),
  );
  markerGroup.userData = {
    markerId: marker.id,
    geometryAnchor: "visible-subject-board-marker",
    focusProbeWorldMm: { ...marker.worldPosition },
  };

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(
      toWorld(geometry.markerGeometry.width),
      toWorld(geometry.markerGeometry.height),
      toWorld(geometry.markerGeometry.depth),
    ),
    basicMaterial(marker.color),
  );
  base.name = `oblique-tabletop-marker-${marker.id}-base`;
  base.position.y = toWorld(
    geometry.subjectBoardFaceLocalY + geometry.markerGeometry.height / 2,
  );
  markerGroup.add(base);

  const top = new THREE.Mesh(
    new THREE.BoxGeometry(
      toWorld(geometry.markerGeometry.width - 24),
      toWorld(geometry.markerGeometry.topThickness),
      toWorld(geometry.markerGeometry.depth - 24),
    ),
    createReferenceTabMaterial(marker, geometry.markerGeometry.stripeCount),
  );
  top.name = `oblique-tabletop-marker-${marker.id}-surface`;
  top.position.y = toWorld(
    geometry.subjectBoardFaceLocalY +
      geometry.markerGeometry.height +
      geometry.markerGeometry.topThickness / 2,
  );
  markerGroup.add(top);

  const focusProbe = new THREE.Object3D();
  focusProbe.name = `oblique-tabletop-focus-${marker.id}`;
  focusProbe.position.y = toWorld(geometry.subjectBoardFocusSurfaceLocalY);
  focusProbe.userData = {
    markerId: marker.id,
    geometryAnchor: "visible-subject-board-marker-focus-probe",
    focusProbeWorldMm: { ...marker.worldPosition },
  };
  markerGroup.add(focusProbe);

  marker.focusSampleWorldPositions.forEach((worldPosition, index) => {
    const sampleNode = new THREE.Object3D();
    sampleNode.name = `oblique-tabletop-marker-${marker.id}-focus-sample-${index + 1}`;
    sampleNode.position.set(
      toWorld(
        index === 1
          ? -geometry.markerGeometry.width * 0.28
          : index === 2
            ? geometry.markerGeometry.width * 0.28
            : 0,
      ),
      toWorld(geometry.subjectBoardFocusSurfaceLocalY),
      toWorld(
        index === 3
          ? -geometry.markerGeometry.depth * 0.28
          : index === 4
            ? geometry.markerGeometry.depth * 0.28
            : 0,
      ),
    );
    sampleNode.userData = {
      markerId: marker.id,
      focusSampleIndex: index,
      focusSampleWorldMm: { ...worldPosition },
    };
    markerGroup.add(sampleNode);
  });

  boardAssembly.add(markerGroup);
};

/** Create the canonical Oblique Tabletop subject for R3F and Ground Glass RTT. */
export function createObliqueTabletopGroup(
  request: ObliqueTabletopAssetRequest,
): THREE.Group {
  const { geometry } = request.presentation;
  const plan = request.variationDescriptor ? createObliqueTabletopStudioPlan(request.variationDescriptor) : undefined;
  const palette = studioPalette(plan);
  const root = new THREE.Group();
  root.name = "oblique-tabletop-subject";

  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(
      toWorld(studioFootprint.width),
      toWorld(studioFootprint.depth),
    ),
    createProceduralSurfaceMaterial({
      pattern: "concrete", color: palette.floor, repeat: [6, 6], roughness: 0.91, normalStrength: 0.32,
    }),
  );
  floorMesh.name = "oblique-tabletop-floor";
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(
    toWorld(geometry.floor.center.x),
    toWorld(geometry.floor.center.y),
    toWorld(studioFootprint.centerZ),
  );
  root.add(floorMesh);

  const tabletopAssembly = new THREE.Group();
  tabletopAssembly.name = "oblique-tabletop-tabletop-assembly";
  tabletopAssembly.position.set(
    toWorld(geometry.tabletop.center.x),
    toWorld(geometry.tabletop.center.y),
    toWorld(geometry.tabletop.center.z),
  );

  const tabletopEdge = createProceduralSurfaceMaterial({
    pattern: "wood", color: "#b0916c", repeat: [3, 0.85], roughness: 0.86, normalStrength: 0.24,
  });
  const endGrain = tabletopEdge.clone();
  endGrain.color.set("#d5bca0");
  const worktop = createWorktopOak();
  worktop.color.set(palette.table);
  const tabletopMesh = new THREE.Mesh(
    new THREE.BoxGeometry(
      toWorld(geometry.tabletop.width),
      toWorld(geometry.tabletop.thickness),
      toWorld(geometry.tabletop.depth),
    ),
    [
      endGrain,
      endGrain,
      worktop,
      standardMaterial("#896642"),
      tabletopEdge,
      tabletopEdge,
    ],
  );
  tabletopMesh.name = "oblique-tabletop-tabletop";
  tabletopAssembly.add(tabletopMesh);
  addStudioProps(tabletopAssembly, geometry.tabletop.thickness / 2, palette.mat);
  root.add(tabletopAssembly);

  const boardAssembly = new THREE.Group();
  boardAssembly.name = "oblique-tabletop-subject-board-assembly";
  setSubjectBoardTransform(geometry, boardAssembly);
  const boardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(
      toWorld(geometry.subjectBoard.width - 48),
      toWorld(geometry.subjectBoard.thickness),
      toWorld(geometry.subjectBoard.depth),
    ),
    tabletopEdge,
  );
  boardMesh.name = "oblique-tabletop-subject-board";
  boardAssembly.add(boardMesh);
  // The same physical upper board face is used by the observer and the
  // photographic camera, Ground Glass RTT, focus probes, and plan details.
  const mapForDisplay = addBoardPlanSurface(geometry, boardAssembly);
  addAnalyticalSurfaceSamples(geometry, boardAssembly);
  const detailGeometry = new THREE.BoxGeometry(
    toWorld(geometry.focusDetailGeometry.width),
    toWorld(geometry.focusDetailGeometry.height),
    toWorld(geometry.focusDetailGeometry.depth),
  );
  const detailMaterial = createDraftingDetailMaterial();
  geometry.subjectBoardVisibleFocusSamples.forEach((sample) =>
    addBoardFocusDetail(geometry, boardAssembly, sample, detailGeometry, detailMaterial),
  );
  geometry.boardMarkers.forEach((marker) =>
    addMarker(geometry, boardAssembly, marker),
  );
  root.add(boardAssembly);

  addDraftingUnderframe(root, geometry);
  addBoardConstruction(root, boardAssembly, geometry);
  addStudioRoom(root, geometry.floor, mapForDisplay, plan);

  return root;
}

export function disposeObliqueTabletopGroup(group: THREE.Group): void {
  disposeTeachingSubjectResources(group);
}
