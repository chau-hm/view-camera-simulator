import * as THREE from "three";
import type { ShelfSwingPresentation } from "../../scenes/presentation/shelfSwing";
import { toWorld } from "../rttUtils";

export const bookstoreRoom = {
  minX: -4150,
  maxX: 3650,
  frontZ: -5400,
  backZ: 535,
  ceilingY: 3350,
  wallThickness: 145,
} as const;

export const libraryDepthMm = 450;
export const libraryBoardMm = 22;
export const librarySteelMm = 28;
export const libraryBayCount = 7;

export const displayTables = [
  { id: "reading-table", x: -1140, z: -3170, width: 1420, depth: 690, topY: 612 },
  { id: "editions-table", x: 2580, z: -2240, width: 1060, depth: 530, topY: 566 },
] as const;

/** Local X follows the canonical focus trace. Local Z points through the wall. */
export function createBookstoreFrame(presentation: ShelfSwingPresentation): THREE.Group {
  const middle = presentation.geometry.subjects[1];
  const group = new THREE.Group();
  group.position.set(
    toWorld(middle.worldPosition.x),
    toWorld(middle.worldPosition.y),
    toWorld(middle.worldPosition.z),
  );
  group.rotation.y = THREE.MathUtils.degToRad(middle.yawDeg);
  return group;
}

export function getBookstoreLibrary(presentation: ShelfSwingPresentation) {
  const { subjects, detailGeometry } = presentation.geometry;
  const middle = subjects[1];
  const far = subjects[2];
  const stationStep = Math.hypot(
    far.worldPosition.x - middle.worldPosition.x,
    far.worldPosition.z - middle.worldPosition.z,
  );
  const bayWidth = stationStep / 2;
  const halfWidth = bayWidth * libraryBayCount / 2;
  const chartBottom = middle.focusChart.centerLocal.y - middle.focusChart.height / 2;
  const chartTop = middle.focusChart.centerLocal.y + middle.focusChart.height / 2;
  return {
    bayWidth,
    halfWidth,
    shelfTops: [
      detailGeometry.shelfThickness,
      chartBottom - 18,
      chartTop + 36,
      1120,
      1494,
      1868,
      2242,
    ],
    zones: new Map([[1, subjects[0]], [3, middle], [5, far]]),
  };
}
