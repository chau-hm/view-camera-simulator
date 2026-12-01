import * as THREE from "three";
import type { ObliqueTabletopPresentation } from "../../scenes/presentation/obliqueTabletop";
import { box, consolidateParts, matte, roundPart } from "./construction";
import { toWorld } from "../rttUtils";

export function addStudioRoom(root: THREE.Group, floor: ObliqueTabletopPresentation["geometry"]["floor"]) {
  const room = new THREE.Group();
  room.name = "oblique-tabletop-architecture-studio";
  const plaster = matte("#ddd8c9");
  const reveal = matte("#e4dfcb");
  const mullions = matte("#4f5851");
  const archive = matte("#6f796b");
  const timber = matte("#8d6b4d");

  // Two open edges keep the teaching setup accessible from front and rear.
  const windowWallX = -3640;
  const wallCenterZ = 5720;
  const sill = floor.center.y + 1860;
  const head = sill + 1700;
  const windowDepth = 2620;
  const wallDepth = 4680;
  box(room, plaster, [165, sill - floor.center.y, wallDepth],
    [windowWallX, (sill + floor.center.y) / 2, wallCenterZ]);
  box(room, plaster, [165, 380, wallDepth], [windowWallX, head + 190, wallCenterZ]);
  for (const sign of [-1, 1]) {
    const pierDepth = (wallDepth - windowDepth) / 2;
    box(room, plaster, [165, head - sill, pierDepth],
      [windowWallX, (sill + head) / 2, wallCenterZ + sign * (windowDepth + pierDepth) / 2]);
  }
  box(room, reveal, [310, 62, windowDepth + 150], [windowWallX, sill + 12, wallCenterZ]);
  for (const z of [-windowDepth / 2 + 24, -windowDepth / 6, windowDepth / 6, windowDepth / 2 - 24]) {
    box(room, mullions, [91, head - sill - 40, 48], [windowWallX, (sill + head + 40) / 2, wallCenterZ + z]);
  }
  for (const y of [sill + 48, sill + 980, head - 26]) {
    box(room, mullions, [91, 52, windowDepth], [windowWallX, y, wallCenterZ]);
  }

  const displayZ = 8140;
  const displayLeft = windowWallX - 82.5;
  const displayRight = 1790;
  const displaySpan = displayRight - displayLeft;
  const displayCenter = (displayLeft + displayRight) / 2;
  box(room, plaster, [displaySpan, head + 380 - floor.center.y, 165],
    [displayCenter, (head + 380 + floor.center.y) / 2, displayZ],
    "oblique-tabletop-drawing-display-wall");
  box(room, reveal, [displaySpan - 20, 105, 32], [displayCenter, floor.center.y + 53, displayZ - 86]);
  // A narrow finished return defines the open rear aisle.
  box(room, plaster, [165, head + 380 - floor.center.y, 370],
    [displayRight - 82.5, (head + 380 + floor.center.y) / 2, displayZ + 267.5]);

  const archiveZ = 7715;
  const archiveX = -2380;
  const worktop = floor.center.y + 1180;
  box(room, archive, [1920, 1140, 650], [archiveX, floor.center.y + 570, archiveZ]);
  box(room, timber, [2010, 42, 705], [archiveX, worktop - 21, archiveZ]);
  for (const offset of [-615, 0, 615]) {
    for (const level of [0, 1, 2]) {
      const y = floor.center.y + 285 + level * 310;
      box(room, archive, [590, 288, 21], [archiveX + offset, y, archiveZ - 330]);
      box(room, mullions, [200, 20, 30], [archiveX + offset, y + 70, archiveZ - 352]);
    }
  }
  const shelf = new THREE.Group();
  shelf.name = "oblique-tabletop-studio-archive";
  const oak = matte("#a4835f");
  const cardboard = matte("#e1d2ac");
  const stone = matte("#acaca1");
  const paper = matte("#e5dccc");

  // Wall-mounted uprights and two shelf boards above the plan drawers.
  for (const x of [archiveX - 885, archiveX + 885]) {
    box(shelf, mullions, [40, 1240, 42], [x, worktop + 782, displayZ - 103]);
  }
  for (const y of [worktop + 524, worktop + 1003]) {
    box(shelf, oak, [1870, 34, 373], [archiveX, y, displayZ - 270]);
    for (const x of [archiveX - 885, archiveX + 885]) {
      box(shelf, mullions, [45, 28, 340], [x, y - 31, displayZ - 266]);
    }
  }
  const bookCloths = ["#6f6957", "#88958d", "#91736a", "#cec2a3"].map((color) => matte(color));
  let bookLeft = archiveX - 849;
  const firstShelfTop = worktop + 541;
  for (const [index, width] of [62, 44, 55, 47, 70, 56, 80, 54, 69].entries()) {
    const height = 245 + (index % 3) * 42;
    const x = bookLeft + width / 2;
    const z = displayZ - 357 + (index % 3) * 13;
    const cloth = bookCloths[index % bookCloths.length];
    box(shelf, paper, [width - 12, height - 16, 177], [x, firstShelfTop + height / 2, z]);
    box(shelf, cloth, [width, height, 13], [x, firstShelfTop + height / 2, z - 91]);
    for (const side of [-1, 1]) {
      box(shelf, cloth, [5, height, 186],
        [x + side * (width - 5) / 2, firstShelfTop + height / 2, z + 4]);
    }
    box(shelf, paper, [width - 18, 19, 2], [x, firstShelfTop + height * 0.74, z - 98]);
    bookLeft += width + 4;
  }
  box(shelf, mullions, [25, 245, 174], [bookLeft + 6, firstShelfTop + 122.5, displayZ - 357]);
  box(shelf, mullions, [125, 13, 184], [bookLeft + 56, firstShelfTop + 6.5, displayZ - 357]);

  for (const x of [archiveX + 99, archiveX + 532]) {
    const base = worktop + 1020;
    box(shelf, archive, [388, 210, 318], [x, base + 105, displayZ - 269]);
    box(shelf, mullions, [405, 28, 335], [x, base + 224, displayZ - 269]);
    box(shelf, paper, [112, 43, 2], [x, base + 127, displayZ - 429]);
    box(shelf, mullions, [59, 10, 3], [x, base + 93, displayZ - 429]);
  }

  const rollFront = displayZ - 441;
  const rollMaterial = new THREE.MeshStandardMaterial({
    color: "#d8cfb8", roughness: 0.88, side: THREE.DoubleSide,
  });
  for (const [x, height] of [[archiveX + 335, 51], [archiveX + 452, 51], [archiveX + 569, 51], [archiveX + 510, 135]]) {
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(toWorld(51), toWorld(51), toWorld(320), 20, 1, true),
      rollMaterial,
    );
    roll.rotation.x = Math.PI / 2;
    roll.position.set(toWorld(x), toWorld(firstShelfTop + height), toWorld(rollFront + 160));
    shelf.add(roll);
    const lip = new THREE.Mesh(new THREE.RingGeometry(toWorld(44), toWorld(51), 20), paper);
    lip.rotation.y = Math.PI;
    lip.position.copy(roll.position);
    lip.position.z = toWorld(rollFront);
    shelf.add(lip);
  }

  // A closed drawing tube rests in two saddles on the archive worktop.
  for (const z of [archiveZ - 107, archiveZ + 111]) {
    box(shelf, timber, [170, 37, 48], [archiveX + 500, worktop + 18.5, z]);
  }
  const tube = roundPart(shelf, cardboard, 66, 66, 508,
    [archiveX + 500, worktop + 103, archiveZ]);
  tube.rotation.x = Math.PI / 2;
  for (const offset of [-246, 246]) {
    roundPart(shelf, mullions, 72, 72, 35,
      [archiveX + 500, worktop + 103, archiveZ + offset]).rotation.x = Math.PI / 2;
  }
  box(shelf, oak, [357, 31, 285], [archiveX - 662, worktop + 15.5, archiveZ - 114]);
  box(shelf, stone, [248, 35, 206], [archiveX - 685, worktop + 48.5, archiveZ - 94]);
  box(shelf, paper, [216, 23, 136], [archiveX - 647, worktop + 77.5, archiveZ - 112]);

  const pinups = new THREE.Group();
  pinups.name = "oblique-tabletop-studio-pinups";
  const insideWall = windowWallX + 82.5;
  const ink = matte("#59635d");
  for (const offset of [0, 550]) {
    const center = sill + 370 + offset;
    const z = wallCenterZ - windowDepth / 2 - 520;
    box(pinups, timber, [31, 464, 713], [insideWall + 15.5, center, z]);
    box(pinups, paper, [4, 436, 685], [insideWall + 33, center, z]);
    for (const lineY of [-135, -11, 105]) {
      box(pinups, ink, [1, 6, 508], [insideWall + 35.5, center + lineY, z]);
    }
    for (const mullion of [-225, -150, -75, 0, 75, 150, 225]) {
      box(pinups, ink, [1, 222, 4], [insideWall + 35.5, center - 10, z + mullion]);
    }
    box(pinups, ink, [1, 6, 248], [insideWall + 35.5, center - 165, z + 130]);
  }

  consolidateParts(shelf);
  consolidateParts(pinups);
  room.add(shelf, pinups);
  consolidateParts(room);
  root.add(room);
}
