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
import { addStudioSpatialBlockout } from "./StudioSpatialBlockout";

export const studioFootprint = obliqueTabletopStudio;

/** Floor-supported storage makes the window bench a working region, while
 * leaving its middle open for the existing seated position and daylight. */
function addWindowBenchStorage(room: THREE.Group, plan: ObliqueTabletopStudioPlan, base: number, timber: THREE.Material, cabinet: THREE.Material, metal: THREE.Material) {
  const group = new THREE.Group();
  group.name = "oblique-tabletop-window-bench-storage";
  const paper = matte("#e2d8c3", 0.95);
  const accent = matte(plan.wallPanelStyle === "school-critique" ? "#749094" : "#b6a183", 0.9);
  for (const item of plan.spatialAssemblies.filter((entry) => entry.id.startsWith("spatial/window-storage-"))) {
    const pedestal = new THREE.Group();
    pedestal.name = item.id;
    pedestal.userData.spatialAssembly = item;
    const x = item.positionMm.x;
    const centerZ = item.positionMm.z;
    const frontX = x + 330;
    // Side panels touch the floor and support a top immediately below the bench.
    box(pedestal, cabinet, [700, 42, 650], [x, base + 21, centerZ]);
    box(pedestal, cabinet, [700, 42, 650], [x, base + 909, centerZ]);
    for (const side of [-1, 1]) box(pedestal, cabinet, [700, 846, 38], [x, base + 465, centerZ + side * 306]);
    if (item.family === "window-flatfile") {
      // Flat files, each with its own front and pull.
      for (let row = 0; row < 4; row++) {
        const y = base + 147 + row * 197;
        box(pedestal, timber, [25, 173, 570], [frontX, y, centerZ]);
        box(pedestal, metal, [18, 20, 180], [frontX + 11, y + 35, centerZ]);
      }
    } else if (item.family === "window-cabinet") {
      // Clean paired archive doors.
      for (const side of [-1, 1]) {
        box(pedestal, cabinet, [26, 810, 279], [frontX, base + 465, centerZ + side * 145]);
        box(pedestal, metal, [15, 130, 18], [frontX + 11, base + 510, centerZ + side * 30]);
      }
    } else {
      // Open shelves hold materially legible fabrication stock or portfolios.
      box(pedestal, timber, [680, 35, 570], [x, base + 455, centerZ]);
      if (plan.spatialAssemblies.some((entry) => entry.family === "fabrication-activity")) {
        for (let item = 0; item < 4; item++) {
          box(pedestal, item % 2 ? paper : accent, [480, 72, 110], [x + 60, base + 78, centerZ - 210 + item * 135]);
          box(pedestal, timber, [440, 55, 105], [x + 40, base + 500, centerZ - 210 + item * 135]);
        }
      } else {
        for (let item = 0; item < 3; item++) {
          box(pedestal, item === 1 ? accent : paper, [470, 75, 390], [x + 60, base + 79 + item * 75, centerZ]);
          box(pedestal, item === 1 ? paper : accent, [470, 62, 390], [x + 60, base + 503 + item * 62, centerZ]);
        }
      }
    }
    consolidateParts(pedestal);
    group.add(pedestal);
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

  // Workstations and floor supports are selected and placed by the semantic plan.
  const windowWorkstations = new THREE.Group();
  windowWorkstations.name = "oblique-tabletop-window-workstations";
  for (const item of curation.spatialAssemblies.filter((entry) => entry.id.startsWith("spatial/window-workstation-"))) {
    const station = new THREE.Group();
    station.name = item.id;
    station.userData.spatialAssembly = item;
    const { width: w, height: h, depth: d } = item.dimensionsMm;
    const { x, z } = item.positionMm;
    const top = item.positionMm.y + h / 2;
    box(station, timber, [w, 70, d], [x, top - 35, z], "oblique-tabletop-window-bench-top");
    if (item.family === "fabrication-cart") {
      // A low separate working cart, physically borne by its broad base.
      box(station, archive, [w, 80, d], [x, base + 40, z], "window-cart-floor-base");
      for (const dz of [-d / 2 + 100, d / 2 - 100]) {
        box(station, archive, [w - 100, h - 150, 90], [x, base + 80 + (h - 150) / 2, z + dz]);
      }
      box(station, timber, [w - 100, 55, d - 100], [x, base + 500, z]);
    } else {
      // Individual desks have independent legs; School has a real 700 mm gap.
      for (const dz of [-d / 2 + 160, d / 2 - 160]) {
        for (const dx of [-w / 2 + 140, w / 2 - 140]) {
          box(station, archive, [78, h - 70, 120], [x + dx, base + (h - 70) / 2, z + dz]);
        }
        box(station, archive, [w - 260, 90, 110], [x, base + 235, z + dz]);
      }
      if (item.family === "guided-workstation" || item.family === "fabrication-workstation") {
        box(station, archive, [65, 140, d - 580], [x - w / 2 + 140, base + 850, z]);
      } else if (item.family === "presentation-workstation") {
        // Continuous high apron forms a restrained horizontal presentation line.
        box(station, archive, [45, 210, d - 240], [x - w / 2 + 35, base + 825, z]);
      }
    }
    consolidateParts(station);
    windowWorkstations.add(station);
  }
  room.add(windowWorkstations);
  addWindowBenchStorage(room, curation, base, timber, archive, mullions);
  const oak = matte("#a4835f");
  const paper = matte("#e5dccc");
  addStudioSpatialBlockout(room, curation);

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
  const projectWall = curation.spatialAssemblies.find((entry) => entry.id === "spatial/rear-project-wall");
  if (projectWall) rearProjects.userData.spatialAssembly = projectWall;
  const wallFace = projectWall ? projectWall.positionMm.z + projectWall.dimensionsMm.depth / 2 : displayZ - thickness / 2;
  const displayY = projectWall?.positionMm.y ?? base + 2330;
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
  if (projectWall?.family === "fabrication-tool-wall") {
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
  } else if (projectWall?.family === "traditional-project-wall") {
    for (const [i, x] of [-1510, -500, 510, 1520].entries()) frameStudy(x, 940, 1260, i % 2 ? 0.48 : 0.05, i % 2 ? 0.08 : 0.48, oak);
  } else if (projectWall?.family === "professional-project-wall") {
    // A single continuous professional presentation rail holds two large,
    // aligned drawings, instead of the school studio's individual pin-ups.
    box(rearProjects, mullions, [3910, 1260, 62], [-20, displayY, wallFace - 31]);
    frameStudy(-1010, 1800, 1120, 0.05, 0.48, mullions, true);
    frameStudy(950, 1800, 1120, 0.48, 0.08, mullions, true);
  } else {
    for (const [i, x] of [-1340, 15, 1370].entries()) {
      frameStudy(x, 1280, 1260, [0.05, 0.48, 0.51][i], [0.48, 0.08, 0.53][i], projectWall?.family === "school-project-wall" ? schoolColors[i] : oak);
    }
  }
  consolidateParts(rearProjects);
  room.add(rearProjects);

  // At the window the school uses a pair of seats for a shared critique;
  // the other profiles retain the single seated drawing position.
  const seating = new THREE.Group();
  seating.name = "oblique-tabletop-window-seating";
  for (const seat of curation.spatialAssemblies.filter((entry) => entry.id.startsWith("spatial/window-seat-"))) {
    const chair = new THREE.Group();
    chair.name = seat.id;
    chair.userData.spatialAssembly = seat;
    const stoolX = seat.positionMm.x;
    const stoolZ = seat.positionMm.z;
    roundPart(chair, oak, 210, 205, 48, [stoolX, base + 650, stoolZ], 32);
    roundPart(chair, mullions, 42, 52, 496, [stoolX, base + 378, stoolZ]);
    roundPart(chair, archive, 106, 46, 46, [stoolX, base + 603, stoolZ]);
    roundPart(chair, mullions, 58, 235, 110, [stoolX, base + 75, stoolZ], 24);
    roundPart(chair, mullions, 235, 235, 20, [stoolX, base + 10, stoolZ], 24);
    if (seat.family === "school-chair") {
      // Rear uprights meet the seat and carry a broad shared-work chair back.
      for (const dz of [-125, 125]) box(chair, mullions, [32, 486, 32], [stoolX + 145, base + 917, stoolZ + dz]);
      box(chair, archive, [45, 180, 290], [stoolX + 145, base + 1100, stoolZ]);
    }
    consolidateParts(chair);
    seating.add(chair);
  }
  consolidateParts(seating);
  room.add(seating);

  consolidateParts(pinups);
  room.add(pinups);
  addStudioSurfaceGroups(room, curation);
  addStudioWallDisplays(room, curation);
  if (variation) addStudioVariationFurnishings(room, variation);
  else addStudioFurnishings(room, base);
  consolidateParts(room);
  root.add(room);
}
