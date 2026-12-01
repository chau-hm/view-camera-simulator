import * as THREE from "three";
import type { ObliqueTabletopPresentation } from "../../scenes/presentation/obliqueTabletop";
import { box, consolidateParts, matte, roundPart } from "./construction";
import { toWorld } from "../rttUtils";
import { obliqueTabletopStudio } from "../../scenes/presentation/obliqueTabletopStudioExtent";

export const studioFootprint = obliqueTabletopStudio;

export function addStudioRoom(root: THREE.Group, floor: ObliqueTabletopPresentation["geometry"]["floor"]) {
  const room = new THREE.Group();
  room.name = "oblique-tabletop-architecture-studio";
  const plaster = matte("#ddd8c9");
  const reveal = matte("#e4dfcb");
  const mullions = matte("#4f5851");
  const archive = matte("#6f796b");
  const timber = matte("#8d6b4d");

  const { width, depth, centerZ } = studioFootprint;
  const base = floor.center.y;
  const ceiling = obliqueTabletopStudio.ceilingY;
  const thickness = obliqueTabletopStudio.wallThickness;
  const wallHeight = ceiling - base;
  const middle = (ceiling + base) / 2;
  const windowWallX = -width / 2;
  const front = centerZ - depth / 2;
  const displayZ = centerZ + depth / 2;
  const wallCenterZ = 7220;
  const windowDepth = 9250;
  const sill = base + 1450;
  const head = base + 5850;
  const leftJamb = wallCenterZ - windowDepth / 2;
  const rightJamb = wallCenterZ + windowDepth / 2;

  // Four continuous walls and a high soffit enclose the orbit volume.
  box(room, plaster, [width + thickness, wallHeight, thickness],
    [0, middle, displayZ], "oblique-tabletop-drawing-display-wall");
  const doorX = 4000;
  const doorHalfWidth = 1190;
  const doorHeight = 2740;
  for (const [start, end] of [
    [-(width + thickness) / 2, doorX - doorHalfWidth],
    [doorX + doorHalfWidth, (width + thickness) / 2],
  ]) {
    box(room, plaster, [end - start, wallHeight, thickness], [(start + end) / 2, middle, front]);
  }
  box(room, plaster, [2 * doorHalfWidth, wallHeight - doorHeight, thickness],
    [doorX, (ceiling + base + doorHeight) / 2, front]);
  box(room, plaster, [thickness, wallHeight, depth], [width / 2, middle, centerZ]);
  box(room, reveal, [width + thickness, thickness, depth + thickness],
    [0, ceiling + thickness / 2, centerZ]);
  box(room, plaster, [thickness, sill - base, depth], [windowWallX, (sill + base) / 2, centerZ]);
  box(room, plaster, [thickness, ceiling - head, depth], [windowWallX, (ceiling + head) / 2, centerZ]);
  for (const [start, end] of [[front, leftJamb], [rightJamb, displayZ]]) {
    box(room, plaster, [thickness, head - sill, end - start], [windowWallX, (head + sill) / 2, (end + start) / 2]);
  }

  box(room, reveal, [415, 75, windowDepth + 150], [windowWallX, sill, wallCenterZ]);
  const bays = 7;
  for (let bay = 0; bay <= bays; bay++) {
    box(room, mullions, [118, head - sill, 64], [windowWallX, (sill + head) / 2, leftJamb + bay * windowDepth / bays]);
  }
  for (const y of [sill + 41, head - 980, head - 36]) {
    box(room, mullions, [118, 72, windowDepth], [windowWallX, y, wallCenterZ]);
  }

  // A covered service court beyond the glazing has its own floor, end
  // returns and opposite workshop facade, including recessed sash panels.
  const brick = matte("#cebea4");
  const sash = new THREE.MeshStandardMaterial({
    color: "#c4d4d1", emissive: "#849b9b", emissiveIntensity: 0.26, roughness: 0.32,
  });
  const courtWidth = obliqueTabletopStudio.courtWidth;
  const oppositeX = windowWallX - courtWidth;
  const courtX = (oppositeX + windowWallX) / 2;
  box(room, brick, [thickness, wallHeight, depth], [oppositeX, middle, centerZ]);
  for (const z of [front, displayZ]) {
    box(room, brick, [courtWidth, wallHeight, thickness], [courtX, middle, z]);
  }
  for (const y of [base - 80, ceiling + 80]) {
    box(room, reveal, [courtWidth, 160, depth], [courtX, y, centerZ]);
  }
  for (const y of [base + 1650, base + 4850]) {
    for (let z = front + 1160; z < displayZ - 700; z += 2350) {
      box(room, reveal, [66, 1710, 1280], [oppositeX + 143, y, z]);
      for (const offset of [-298, 298]) {
        box(room, sash, [28, 1510, 541], [oppositeX + 188, y, z + offset]);
      }
      box(room, reveal, [240, 96, 1450], [oppositeX + 197, y - 895, z]);
    }
  }

  // Structural bays continue around the perimeter and across the ceiling.
  for (const z of [front + 250, leftJamb - 210, rightJamb + 210, displayZ - 250]) {
    for (const x of [windowWallX + 160, width / 2 - 160]) {
      box(room, reveal, [330, wallHeight, 370], [x, middle, z]);
    }
    box(room, reveal, [width, 390, 370], [0, ceiling - 195, z]);
  }
  box(room, archive, [width - thickness, 190, 52], [0, base + 95, displayZ - 130]);
  for (const [start, end] of [
    [windowWallX + thickness / 2, doorX - doorHalfWidth],
    [doorX + doorHalfWidth, width / 2 - thickness / 2],
  ]) {
    box(room, archive, [end - start, 190, 52], [(start + end) / 2, base + 95, front + 130]);
  }
  for (const x of [windowWallX + 130, width / 2 - 130]) {
    box(room, archive, [52, 190, depth - thickness], [x, base + 95, centerZ]);
  }
  // The framed opening is occupied by two closed workshop door leaves.
  box(room, mullions, [2380, 100, 245], [doorX, base + 2690, front]);
  for (const sign of [-1, 1]) {
    box(room, mullions, [90, 2640, 245], [doorX + sign * 1145, base + 1320, front]);
    const x = doorX + sign * 550;
    box(room, timber, [1100, 2640, 85], [x, base + 1320, front]);
    box(room, mullions, [705, 780, 35], [x, base + 1790, front + 60]);
    box(room, sash, [634, 705, 24], [x, base + 1790, front + 87]);
    box(room, mullions, [32, 325, 63], [doorX + sign * 150, base + 1060, front + 74]);
  }
  box(room, mullions, [40, 2640, 18], [doorX, base + 1320, front + 50]);

  // A continuous worktop sits below the courtyard sill. Two trestle ends
  // support it and leave the middle open for a seated drawing position.
  const benchX = windowWallX + thickness / 2 + 520;
  const benchZ = wallCenterZ + 730;
  const benchHeight = 965;
  box(room, timber, [920, 70, 3680], [benchX, base + benchHeight, benchZ]);
  for (const z of [benchZ - 1520, benchZ + 1520]) {
    for (const x of [benchX - 320, benchX + 320]) {
      box(room, archive, [78, 930, 120], [x, base + 465, z]);
    }
    box(room, archive, [660, 90, 110], [benchX, base + 235, z]);
  }
  box(room, archive, [65, 140, 3100], [benchX - 320, base + 850, benchZ]);
  const archiveZ = displayZ - 470;
  const archiveX = -3960;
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
  const insideWall = windowWallX + thickness / 2;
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

  // Drawing boards and a long model-making bench occupy the rear bay.
  for (const x of [-1340, 15, 1370]) {
    const y = base + 2330;
    const z = displayZ - 154;
    box(room, oak, [1280, 1260, 62], [x, y, z]);
    box(room, paper, [1160, 1150, 6], [x, y, z - 34]);
    for (let level = 0; level < 5; level++) {
      box(room, ink, [790, 13, 4], [x, y - 335 + 135 * level, z - 40]);
    }
    for (const dx of [-390, -190, 85, 390]) {
      box(room, ink, [12, 565, 4], [x + dx, y - 60, z - 40]);
    }
  }
  box(room, timber, [4160, 95, 860], [0, base + 1050, displayZ - 660]);
  for (const x of [-1840, 1840]) {
    for (const z of [displayZ - 330, displayZ - 970]) {
      box(room, archive, [110, 1003, 110], [x, base + 501.5, z]);
    }
  }
  consolidateParts(shelf);
  consolidateParts(pinups);
  room.add(shelf, pinups);
  consolidateParts(room);
  root.add(room);
}
