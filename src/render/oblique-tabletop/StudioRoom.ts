import * as THREE from "three";
import type { ObliqueTabletopPresentation } from "../../scenes/presentation/obliqueTabletop";
import { box, consolidateParts, matte, roundPart } from "./construction";
import { addStudioFurnishings } from "./StudioFurnishings";
import { addStudioVariationFurnishings } from "./StudioVariationFurnishings";
import { createObliqueTabletopStudioPlan, type ObliqueTabletopStudioPlan } from "../../scenes/obliqueTabletopStudioVariation";
import { addStudioSurfaceGroups } from "./StudioSurfaceGroups";
import { addStudioWallDisplays } from "./StudioWallDisplays";
import { createProceduralSurfaceMaterial } from "../ProceduralSurfaceMaterials";
import { toWorld } from "../rttUtils";
import { obliqueTabletopStudio } from "../../scenes/presentation/obliqueTabletopStudioExtent";
import { studioPalette } from "./StudioPalette";

export const studioFootprint = obliqueTabletopStudio;

/** Floor-supported storage makes the window bench a working region, while
 * leaving its middle open for the existing seated position and daylight. */
function addWindowBenchStorage(room: THREE.Group, x: number, z: number, base: number, profile: ObliqueTabletopStudioPlan["profileId"], timber: THREE.Material, cabinet: THREE.Material, metal: THREE.Material) {
  const group = new THREE.Group();
  group.name = "oblique-tabletop-window-bench-storage";
  const paper = matte("#e2d8c3", 0.95);
  const accent = matte(profile === "architecture-school" ? "#749094" : "#b6a183", 0.9);
  for (const [index, offset] of [-970, 970].entries()) {
    const centerZ = z + offset;
    const frontX = x + 351;
    // Side panels touch the floor and support a top immediately below the bench.
    box(group, cabinet, [700, 42, 650], [x, base + 21, centerZ]);
    box(group, cabinet, [700, 42, 650], [x, base + 909, centerZ]);
    for (const side of [-1, 1]) box(group, cabinet, [700, 846, 38], [x, base + 465, centerZ + side * 306]);
    if (profile === "traditional-drafting" || (profile === "guided" && index === 0)) {
      // Flat files, each with its own front and pull.
      for (let row = 0; row < 4; row++) {
        const y = base + 147 + row * 197;
        box(group, timber, [25, 173, 570], [frontX, y, centerZ]);
        box(group, metal, [18, 20, 180], [frontX + 20, y + 35, centerZ]);
      }
    } else if (profile === "contemporary-studio") {
      // Clean paired archive doors.
      for (const side of [-1, 1]) {
        box(group, cabinet, [26, 810, 279], [frontX, base + 465, centerZ + side * 145]);
        box(group, metal, [15, 130, 18], [frontX + 21, base + 510, centerZ + side * 30]);
      }
    } else {
      // Open shelves hold materially legible fabrication stock or portfolios.
      box(group, timber, [680, 35, 570], [x, base + 455, centerZ]);
      if (profile === "model-making-workshop") {
        for (let item = 0; item < 4; item++) {
          box(group, item % 2 ? paper : accent, [480, 72, 110], [x + 60, base + 78, centerZ - 210 + item * 135]);
          box(group, timber, [440, 55, 105], [x + 40, base + 500, centerZ - 210 + item * 135]);
        }
      } else {
        for (let item = 0; item < 3; item++) {
          box(group, item === 1 ? accent : paper, [470, 75, 390], [x + 60, base + 79 + item * 75, centerZ]);
          box(group, item === 1 ? paper : accent, [470, 62, 390], [x + 60, base + 503 + item * 62, centerZ]);
        }
      }
    }
  }
  consolidateParts(group);
  room.add(group);
}

export function addStudioRoom(root: THREE.Group, floor: ObliqueTabletopPresentation["geometry"]["floor"], drawing: THREE.DataTexture, variation?: ObliqueTabletopStudioPlan) {
  const room = new THREE.Group();
  room.name = "oblique-tabletop-architecture-studio";
  const curation = variation ?? createObliqueTabletopStudioPlan();
  const palette = studioPalette(variation);
  const plaster = createProceduralSurfaceMaterial({
    pattern: "plaster", color: palette.wall, repeat: [4, 3], roughness: 0.94, normalStrength: 0.22,
  });
  const reveal = matte("#e7e4d9", 0.93);
  const mullions = matte("#505858", 0.54, 0.22);
  const archive = matte(palette.cabinet, 0.65, 0.13);
  const timber = createProceduralSurfaceMaterial({
    pattern: "wood", color: palette.timber, repeat: [2, 3], roughness: 0.80, normalStrength: 0.18,
  });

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
  const brick = createProceduralSurfaceMaterial({
    pattern: "limestone", color: "#d1c2ab", repeat: [10, 7], roughness: 0.92, normalStrength: 0.22,
  });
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
  box(room, timber, [920, 70, 3680], [benchX, base + benchHeight, benchZ], "oblique-tabletop-window-bench-top");
  for (const z of [benchZ - 1520, benchZ + 1520]) {
    for (const x of [benchX - 320, benchX + 320]) {
      box(room, archive, [78, 930, 120], [x, base + 465, z]);
    }
    box(room, archive, [660, 90, 110], [benchX, base + 235, z]);
  }
  box(room, archive, [65, 140, 3100], [benchX - 320, base + 850, benchZ]);
  // The forward inset keeps the cabinets clear of the existing rear rail.
  addWindowBenchStorage(room, benchX + 80, benchZ, base, curation.profileId, timber, archive, mullions);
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

  // The existing rear project wall is curated as a whole, rather than placing
  // the same three pictures behind every studio identity.  All backings meet
  // the interior wall and occupy the original project-display bay.
  let print: THREE.MeshStandardMaterial | undefined;
  const rearProjects = new THREE.Group();
  rearProjects.name = "oblique-tabletop-rear-project-wall";
  const wallFace = displayZ - thickness / 2;
  const displayY = base + 2330;
  const projectInk = matte("#495b5a");
  const boardCard = matte("#d1b58b");
  const schoolColors = [matte("#b78d70"), matte("#779997"), matte("#b4a67a")];
  const frameStudy = (x: number, width: number, height: number, u: number, v: number, frame: THREE.Material, sharedBacking = false) => {
    if (!sharedBacking) box(rearProjects, frame, [width, height, 62], [x, displayY, wallFace - 31]);
    box(rearProjects, paper, [width - 100, height - 100, 5], [x, displayY, wallFace - 64.5]);
    const plate = new THREE.PlaneGeometry(toWorld(width - 180), toWorld(height - 180));
    const uv = plate.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u + 0.44 * uv.getX(i), v + 0.37 * uv.getY(i));
    print ??= new THREE.MeshStandardMaterial({ map: drawing, roughness: 0.96 });
    const study = new THREE.Mesh(plate, print);
    study.position.set(toWorld(x), toWorld(displayY), toWorld(wallFace - 68));
    study.rotation.y = Math.PI;
    rearProjects.add(study);
  };
  if (curation.profileId === "model-making-workshop") {
    // A wall-mounted fabrication tool board replaces the print gallery.
    box(rearProjects, boardCard, [3910, 1260, 48], [-20, displayY, wallFace - 24]);
    const toolZ = wallFace - 56;
    for (const x of [-1610, -1120, -630, -140, 350, 840, 1330]) {
      box(rearProjects, projectInk, [70, 45, 16], [x, displayY + 430, toolZ]);
    }
    // Long stock rule, saw blade, try-square and a pair of clamps.
    box(rearProjects, paper, [110, 850, 18], [-1610, displayY - 40, toolZ - 1]);
    box(rearProjects, projectInk, [270, 520, 22], [-1120, displayY - 30, toolZ - 3]);
    box(rearProjects, paper, [195, 340, 8], [-1120, displayY - 30, toolZ - 18]);
    box(rearProjects, projectInk, [70, 700, 20], [-630, displayY - 10, toolZ - 2]);
    box(rearProjects, projectInk, [320, 70, 20], [-505, displayY - 325, toolZ - 2]);
    for (const x of [-140, 350]) {
      box(rearProjects, projectInk, [65, 690, 20], [x, displayY - 30, toolZ - 2]);
      box(rearProjects, projectInk, [245, 75, 20], [x + 90, displayY - 300, toolZ - 2]);
    }
    for (const [index, x] of [840, 1330].entries()) {
      box(rearProjects, index ? timber : paper, [330, 480, 18], [x, displayY - 70, toolZ - 1]);
      box(rearProjects, projectInk, [220, 12, 10], [x, displayY - 220, toolZ - 15]);
    }
  } else if (curation.profileId === "traditional-drafting") {
    for (const [i, x] of [-1510, -500, 510, 1520].entries()) frameStudy(x, 940, 1260, i % 2 ? 0.48 : 0.05, i % 2 ? 0.08 : 0.48, oak);
  } else if (curation.profileId === "contemporary-studio") {
    // A single continuous professional presentation rail holds two large,
    // aligned drawings, instead of the school studio's individual pin-ups.
    box(rearProjects, mullions, [3910, 1260, 62], [-20, displayY, wallFace - 31]);
    frameStudy(-1010, 1800, 1120, 0.05, 0.48, mullions, true);
    frameStudy(950, 1800, 1120, 0.48, 0.08, mullions, true);
  } else {
    for (const [i, x] of [-1340, 15, 1370].entries()) {
      frameStudy(x, 1280, 1260, [0.05, 0.48, 0.51][i], [0.48, 0.08, 0.53][i], curation.profileId === "architecture-school" ? schoolColors[i] : oak);
    }
  }
  consolidateParts(rearProjects);
  room.add(rearProjects);

  // The long model-making bench remains below the mounted project work.
  box(room, timber, [4160, 95, 860], [0, base + 1050, displayZ - 660]);
  for (const x of [-1840, 1840]) {
    for (const z of [displayZ - 330, displayZ - 970]) {
      box(room, archive, [110, 1003, 110], [x, base + 501.5, z]);
    }
  }
  // At the window the school uses a pair of seats for a shared critique;
  // the other profiles retain the single seated drawing position.
  const stoolX = benchX + 630;
  const seating = new THREE.Group();
  seating.name = "oblique-tabletop-window-seating";
  for (const offset of curation.profileId === "architecture-school" ? [-315, 315] : [315]) {
    const stoolZ = benchZ + offset;
    roundPart(seating, oak, 210, 205, 48, [stoolX, base + 650, stoolZ], 32);
    roundPart(seating, mullions, 42, 52, 496, [stoolX, base + 378, stoolZ]);
    roundPart(seating, archive, 106, 46, 46, [stoolX, base + 603, stoolZ]);
    roundPart(seating, mullions, 58, 235, 110, [stoolX, base + 75, stoolZ], 24);
    roundPart(seating, mullions, 235, 235, 20, [stoolX, base + 10, stoolZ], 24);
    if (curation.profileId === "architecture-school") {
      // Rear uprights meet the seat and carry a broad shared-work chair back.
      for (const dz of [-125, 125]) box(seating, mullions, [32, 486, 32], [stoolX + 145, base + 917, stoolZ + dz]);
      box(seating, archive, [45, 180, 290], [stoolX + 145, base + 1100, stoolZ]);
    }
  }
  consolidateParts(seating);
  room.add(seating);

  // A swatch tray and paired massing studies identify the model-making bench.
  const benchTop = base + 1097.5;
  const workZ = displayZ - 660;
  box(room, oak, [780, 22, 432], [-1100, benchTop + 11, workZ]);
  for (const [i, sample] of [stone, timber, cardboard].entries()) {
    box(room, sample, [220, 31, 335], [-1345 + i * 245, benchTop + 37.5, workZ]);
  }
  for (const [x, height] of [[140, 194], [575, 283]]) {
    box(room, cardboard, [420, 25, 325], [x, benchTop + 12.5, workZ]);
    box(room, paper, [270, height, 176], [x - 22, benchTop + 25 + height / 2, workZ + 18]);
    box(room, cardboard, [320, 13, 214], [x - 22, benchTop + height + 31.5, workZ + 10]);
    box(room, paper, [125, 83, 100], [x + 85, benchTop + 66.5, workZ - 66]);
  }
  consolidateParts(shelf);
  consolidateParts(pinups);
  room.add(shelf, pinups);
  addStudioSurfaceGroups(room, curation);
  addStudioWallDisplays(room, curation);
  if (variation) addStudioVariationFurnishings(room, variation);
  else addStudioFurnishings(room, base);
  consolidateParts(room);
  root.add(room);
}
