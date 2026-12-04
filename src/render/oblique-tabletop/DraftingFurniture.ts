import * as THREE from "three";
import type { ObliqueTabletopPresentation } from "../../scenes/presentation/obliqueTabletop";
import { toWorld } from "../rttUtils";
import { beam, box, consolidateParts, matte, roundPart } from "./construction";

type Geometry = ObliqueTabletopPresentation["geometry"];

export function addDraftingUnderframe(root: THREE.Group, geometry: Geometry) {
  const { tabletop, tableSupports } = geometry;
  const frame = new THREE.Group();
  frame.name = "oblique-tabletop-worktable-underframe";
  const steel = matte("#525651", 0.57, 0.20);
  const feet = matte("#212725");
  const underside = tabletop.center.y - tabletop.thickness / 2;
  const [nearLeft, nearRight, farLeft] = tableSupports;
  const spanX = nearRight.x - nearLeft.x;
  const spanZ = farLeft.z - nearLeft.z;

  const hardware = matte("#afada0", 0.40, 0.56);
  for (const { id, center, width, depth, height } of tableSupports) {
    const { x, y, z } = center;
    box(frame, steel, [width, height - 44, depth], [x, y + 4, z],
      `oblique-tabletop-support-${id}`);
    box(frame, steel, [264, 18, 264], [x, underside - 9, z]);
    box(frame, feet, [142, 26, 142], [x, y - height / 2 + 13, z],
      `oblique-tabletop-foot-${id}`);
    for (const offset of [-90, 90]) {
      roundPart(frame, hardware, 12, 12, 7, [x + offset, underside - 21.5, z], 8);
    }
  }

  for (const z of [nearLeft.z, farLeft.z]) {
    box(frame, steel, [spanX - nearLeft.width, 148, 76], [0, underside - 91, tabletop.center.z + z]);
  }
  for (const x of [nearLeft.x, nearRight.x]) {
    box(frame, steel, [76, 148, spanZ - nearLeft.depth], [x, underside - 91, tabletop.center.z]);
    box(frame, steel, [64, 88, spanZ - nearLeft.depth], [x, geometry.floor.center.y + 380, tabletop.center.z]);
  }
  box(frame, steel, [spanX - nearLeft.width, 98, 77],
    [0, geometry.floor.center.y + 380, tabletop.center.z + farLeft.z]);
  consolidateParts(frame);
  root.add(frame);
}

export function addBoardConstruction(root: THREE.Group, board: THREE.Group, geometry: Geometry) {
  const { subjectBoard, subjectBoardFaceLocalY: face, tabletop } = geometry;
  const steel = matte("#58605e", 0.52, 0.22);
  const aluminum = matte("#c2c5bd", 0.38, 0.55);
  const timber = matte("#946943");
  const laminate = matte("#c69864");
  const grip = matte("#353936", 0.79);
  const halfWidth = subjectBoard.width / 2;
  const halfDepth = subjectBoard.depth / 2;

  // Flush edge lippings meet the substrate inside its canonical envelope.
  for (const side of [-1, 1]) {
    box(board, timber, [24, 60, subjectBoard.depth], [side * (halfWidth - 12), 0, 0]);
    box(board, laminate, [18, 11, subjectBoard.depth - 8], [side * (halfWidth - 12), 28, 0]);
    box(board, laminate, [subjectBoard.width - 48, 12, 24], [0, 29, side * (halfDepth - 12)]);
  }

  // Straightedge sits in the paper margin at the low edge of the board.
  box(board, steel, [subjectBoard.width - 74, 10, 27], [0, face + 5, -halfDepth + 14],
    "oblique-tabletop-parallel-straightedge");
  box(board, aluminum, [subjectBoard.width - 130, 5, 16], [0, face + 12.5, -halfDepth + 16]);

  for (const x of [-640, 640]) {
    // The clamp jaw meets the paper edge; the rolled hinge and lifted handle
    // stay over the far margin, outside the analytical sample row.
    box(board, steel, [100, 8, 52], [x, face + 4, halfDepth - 35]);
    box(board, aluminum, [78, 5, 30], [x, face + 10.5, halfDepth - 34]);
    roundPart(board, aluminum, 9, 9, 80, [x, face + 17, halfDepth - 19]).rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) {
      box(board, aluminum, [12, 9, 39],
        [x + side * 35, face + 29, halfDepth - 20]).rotation.x = -0.72;
    }
    roundPart(board, aluminum, 9, 9, 81,
      [x, face + 42, halfDepth - 5]).rotation.z = Math.PI / 2;
  }

  for (const x of [-1178, 1178]) {
    box(board, steel, [39, 6, 23], [x, face + 13, -halfDepth + 14]);
    roundPart(board, aluminum, 7, 8, 4, [x, face + 18, -halfDepth + 14], 8);
  }

  // Use the board's canonical transform for the underside pivots.
  const worldPoint = (x: number, y: number, z: number) => {
    const point = geometry.subjectBoardLocalPointToWorld({ x, y, z });
    return new THREE.Vector3(toWorld(point.x), toWorld(point.y), toWorld(point.z));
  };
  const tableTop = tabletop.center.y + tabletop.thickness / 2;
  for (const x of [-940, 940]) {
    const mountDepth = 560;
    const localUnderside = -subjectBoard.thickness / 2;
    box(board, steel, [135, 18, 176], [x, localUnderside - 9, mountDepth]);
    const bracket = roundPart(board, steel, 37, 37, 106,
      [x, localUnderside - 55, mountDepth]);
    bracket.rotation.z = Math.PI / 2;
    beam(board, steel, 76, 45,
      new THREE.Vector3(toWorld(x), toWorld(localUnderside - 17), toWorld(mountDepth)),
      new THREE.Vector3(toWorld(x), toWorld(localUnderside - 55), toWorld(mountDepth)),
      "oblique-tabletop-board-pivot-bracket");
    const side = Math.sign(x);
    roundPart(board, aluminum, 21, 21, 31,
      [x + side * 59, localUnderside - 55, mountDepth], 12).rotation.z = Math.PI / 2;
    roundPart(board, grip, 40, 40, 22,
      [x + side * 76, localUnderside - 55, mountDepth], 12).rotation.z = Math.PI / 2;
    roundPart(board, aluminum, 18, 18, 4,
      [x + side * 88, localUnderside - 55, mountDepth], 12).rotation.z = Math.PI / 2;

    const front = worldPoint(x, localUnderside, -1370);
    const rear = worldPoint(x, localUnderside, 1060);
    front.y = rear.y = toWorld(tableTop + 18);
    const midpoint = front.clone().lerp(rear, 0.5);
    const skid = box(root, steel, [102, 36, front.distanceTo(rear) / toWorld(1)],
      [midpoint.x / toWorld(1), tableTop + 18, midpoint.z / toWorld(1)],
      "oblique-tabletop-board-skid");
    skid.rotation.y = Math.atan2(rear.x - front.x, rear.z - front.z);
    const pivot = worldPoint(x, localUnderside - 55, mountDepth);
    rear.y = toWorld(tableTop + 36);
    beam(root, steel, 76, 62, rear, pivot, "oblique-tabletop-board-rear-strut");
    // A telescoping channel and its keeper follow the existing strut axis.
    const sleeveStart = rear.clone().lerp(pivot, 0.51);
    const sleeveEnd = rear.clone().lerp(pivot, 0.86);
    beam(root, aluminum, 82, 66, sleeveStart, sleeveEnd, "oblique-tabletop-strut-sleeve");
    beam(root, grip, 90, 74, sleeveStart, rear.clone().lerp(pivot, 0.55),
      "oblique-tabletop-strut-keeper");
    for (const z of [mountDepth - 57, mountDepth + 57]) {
      roundPart(board, aluminum, 11, 11, 6, [x, localUnderside - 21, z], 8);
    }

    const lowerPivot = worldPoint(x, localUnderside - 28, -1240);
    front.y = toWorld(tableTop + 36);
    box(board, steel, [101, 12, 96], [x, localUnderside - 6, -1240]);
    roundPart(board, steel, 19, 19, 94,
      [x, localUnderside - 28, -1240]).rotation.z = Math.PI / 2;
    beam(root, steel, 64, 51, front, lowerPivot, "oblique-tabletop-board-front-hinge");
  }
}
