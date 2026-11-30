import * as THREE from "three";
import type { TableTiltStudioComposition } from "./TableTiltStudioComposition";
import { toWorld } from "../rttUtils";
import { createProceduralSurfaceMaterial } from "../ProceduralSurfaceMaterials";
import { createStudioPublication, type StudioArtwork } from "./TableTiltEditorial";
import { ceramicGlaze, easedBox, tintStonewareProfile } from "./TableTiltFinishes";
import { batchStudioParts } from "./TableTiltStudioBatch";
import { studioGroup, studioLathe, studioMesh } from "./TableTiltStudioParts";

function addArchiveLamp(
  top: THREE.Group,
  metal: THREE.Material,
  brass: THREE.Material,
) {
  const lamp = studioGroup(top, "archive-lamp", [-635, 0, 280]);
  studioMesh(lamp, "lamp-stand", studioLathe([
    [0, 0], [86, 0], [90, 4], [89, 12], [84, 19], [74, 23], [31, 23],
    [20, 26], [14, 36], [12, 132], [11, 266], [11, 376], [18, 388], [18, 392], [0, 392],
  ], 22), metal, [0, 0, 0]);
  studioMesh(lamp, "lamp-shade", studioLathe([
    [142, 280], [147, 281], [149, 286], [147, 305], [138, 332],
    [122, 356], [98, 376], [70, 391], [37, 398], [18, 398], [17, 392],
    [35, 392], [67, 385], [94, 370], [117, 350], [132, 328],
    [141, 303], [143, 287], [142, 280],
  ], 30), metal, [0, 0, 0]);
  studioMesh(lamp, "lamp-brass-fittings", studioLathe([
    [0, 0], [21, 0], [20, 3], [17, 9], [14, 12], [8, 14], [0, 14],
  ], 18), brass, [0, 397, 0]);
  studioMesh(lamp, "lamp-socket", studioLathe([
    [13, 0], [19, 0], [19, 14], [14, 18], [13, 18], [13, 0],
  ], 16), brass, [0, 274, 0]);
  // A socket cap and domed metal shade associate the object with practical
  // lighting without introducing a scene light or an emissive surface.
  batchStudioParts(lamp);
}

function addWorkingBooks(
  top: THREE.Group,
  editorial: THREE.MeshStandardMaterial,
  hardware: THREE.Material,
  composition?: TableTiltStudioComposition,
) {
  const folios = studioGroup(top, "folios", [216, 0, 189]);
  const editions = [
    { artwork: "volumes", width: 394, depth: 270, thickness: 34, x: 0, z: 0, yaw: -0.06 },
    { artwork: "contact", width: 343, depth: 228, thickness: 19, x: 23, z: -7, yaw: 0.06 },
    { artwork: "light", width: 308, depth: 202, thickness: 14, x: -5, z: -17, yaw: -0.105 },
  ] as const;
  let y = 0;
  for (const [index, { artwork, width, depth, thickness, x, z, yaw }] of editions.entries()) {
    const selectedArtwork = composition?.archive.kind === "photography"
      ? (["contact", "light", "field"] as const)[index]
      : composition?.archive.kind === "materials"
        ? (["forms", "botany", "field"] as const)[index]
        : composition?.archive.edition === 1
          ? (["shore", "method", "volumes"] as const)[index]
          : artwork;
    const volume = createStudioPublication(editorial, selectedArtwork, width, depth, thickness,
      index === 0 ? "hardback" : "softcover");
    volume.position.set(toWorld(x), toWorld(y), toWorld(z));
    volume.rotation.y = yaw;
    folios.add(volume);
    batchStudioParts(volume);
    y += thickness;
  }

  const bookRun = studioGroup(top, "reference-library", [-414, 0, 317]);
  const standingVolumes: readonly [StudioArtwork, number, number, number][] = [
    ["field", 232, 309, 41],
    ["method", 256, 350, 51],
    ["shore", 247, 323, 39],
    ["volumes", 212, 270, 32],
    ["contact", 197, 241, 24],
  ];
  let edgeX = 0;
  for (const [artwork, width, height, thickness] of standingVolumes) {
    const volume = createStudioPublication(editorial, artwork, width, height, thickness);
    volume.position.set(toWorld(edgeX + thickness), toWorld(height / 2), toWorld(-2));
    volume.rotation.set(Math.PI / 2, -Math.PI / 2, 0, "YXZ");
    bookRun.add(volume);
    batchStudioParts(volume);
    edgeX += thickness;
  }

  // Return legs point outwards so the books stand on the cabinet on both
  // sides of the visible spine run. The uprights meet each end volume.
  const bookends = studioGroup(bookRun, "bookends", [0, 0, 0]);
  for (const [edge, direction] of [[0, -1], [edgeX, 1]]) {
    studioMesh(bookends, "bookend-foot", easedBox(58, 8, 196, 2), hardware,
      [edge + direction * 29, 4, 0]);
    studioMesh(bookends, "bookend-upright", easedBox(10, 134, 136, 3), hardware,
      [edge + direction * 5, 67, -23]);
  }
  batchStudioParts(bookends);
}

function addCameraAndCase(
  top: THREE.Group,
  hardware: THREE.Material,
  brass: THREE.Material,
  composition?: TableTiltStudioComposition,
) {
  const caseCloth = createProceduralSurfaceMaterial({
    pattern: "fabric", color: "#a99c87", repeat: [3, 2], roughness: 0.96, normalStrength: 0.24,
  });
  caseCloth.color.set("#827568");
  const cap = caseCloth.clone();
  cap.color.set("#a09787");
  cap.roughness = 0.8;
  const equipment = studioGroup(top, "archive-case", [732, 0, 351]);
  if (composition?.archive.kind === "photography") {
    const archiveCloth = new THREE.MeshStandardMaterial({ color: "#484743", roughness: 0.91 });
    studioMesh(equipment, "archive-box-lower", easedBox(400, 126, 235, 5), caseCloth, [0, 63, 0]);
    studioMesh(equipment, "archive-box-lower-lid", easedBox(404, 14, 239, 3), cap, [0, 133, 0]);
    studioMesh(equipment, "archive-box-upper", easedBox(360, 112, 213, 5), archiveCloth, [0, 196, 0]);
    studioMesh(equipment, "archive-box-upper-lid", easedBox(364, 14, 217, 3), hardware, [0, 259, 0]);
    for (const [y, width, z] of [[68, 84, -119], [200, 72, -108]] as const) {
      studioMesh(equipment, "archive-box-label", easedBox(width, 23, 5, 1), brass, [0, y, z]);
    }
  } else if (composition?.profile === "art-editorial") {
    studioMesh(equipment, "display-plinth", easedBox(330, 26, 208, 5), caseCloth, [0, 13, 0]);
    studioMesh(equipment, "art-panel-back", easedBox(284, 268, 22, 4), hardware, [0, 160, 40]);
    studioMesh(equipment, "art-panel-mount", easedBox(250, 232, 6, 2), cap, [0, 160, 26]);
    const art = new THREE.MeshStandardMaterial({ color: "#a54f3f", roughness: 0.8 });
    studioMesh(equipment, "art-panel-print", easedBox(199, 180, 4, 2), art, [0, 160, 21]);
  } else {
    studioMesh(equipment, "case-shell", easedBox(328, 84, 213, 8), caseCloth, [0, 42, 0]);
    studioMesh(equipment, "case-rim", easedBox(327, 6, 212, 2), hardware, [0, 86, 0]);
    studioMesh(equipment, "case-lid", easedBox(330, 23, 215, 5), cap, [0, 100.5, 0]);
    for (const x of [-105, 105]) {
      studioMesh(equipment, "case-latch", easedBox(27, 32, 8, 2), brass, [x, 85, -107]);
      studioMesh(equipment, "case-latch-tab", easedBox(20, 8, 6, 1), hardware, [x, 81, -111]);
    }
    const gripCurve = new THREE.CatmullRomCurve3([
      [-43, 112, 0], [-37, 124, 0], [-24, 134, 0], [24, 134, 0], [37, 124, 0], [43, 112, 0],
    ].map(([x, y, z]) => new THREE.Vector3(toWorld(x), toWorld(y), toWorld(z))));
    studioMesh(equipment, "case-handle",
      new THREE.TubeGeometry(gripCurve, 14, toWorld(5), 6, false), hardware, [0, 0, 0]);
  }
  batchStudioParts(equipment);

  if (composition?.archive.kind === "materials") {
    const samples = studioGroup(top, "archive-material-samples", [724, 0, 133]);
    const stone = new THREE.MeshStandardMaterial({ color: "#aaa496", roughness: 0.87 });
    const clay = new THREE.MeshStandardMaterial({ color: "#a27059", roughness: 0.8 });
    const backing = new THREE.MeshStandardMaterial({ color: "#b7a081", roughness: 0.9 });
    studioMesh(samples, "archive-sample-base", easedBox(260, 12, 125, 3), backing, [0, 6, 0]);
    studioMesh(samples, "archive-stone-sample", easedBox(116, 348, 24, 3), stone, [-63, 186, 10]);
    studioMesh(samples, "archive-clay-sample", easedBox(110, 294, 26, 4), clay, [61, 159, 10]);
    return;
  }

  const camera = studioGroup(top, "display-camera", [724, 0, 133]);
  camera.rotation.y = -0.19;
  const alloy = new THREE.MeshStandardMaterial({ color: "#a89a82", roughness: 0.54, metalness: 0.30 });
  const glass = new THREE.MeshStandardMaterial({ color: "#384744", roughness: 0.24, metalness: 0.35 });
  studioMesh(camera, "display-camera-body", easedBox(196, 102, 77, 8), hardware, [0, 51, 0]);
  studioMesh(camera, "display-camera-top", easedBox(185, 18, 73, 3), alloy, [0, 102, 0]);
  studioMesh(camera, "display-camera-viewfinder", easedBox(32, 14, 6, 2), glass, [-54, 102, -37]);
  for (const x of [-64, 59]) {
    studioMesh(camera, "display-camera-dial", studioLathe([
      [0, 0], [13, 0], [15, 2], [15, 7], [12, 8], [0, 8],
    ], 14), alloy, [x, 111, 1]);
  }
  const lens = studioMesh(camera, "display-camera-lens", studioLathe([
    [0, 0], [40, 0], [44, 5], [44, 13], [39, 15], [38, 26],
    [42, 29], [42, 42], [38, 46], [33, 46], [32, 42], [30, 31], [0, 31],
  ], 22), hardware, [15, 51, -37]);
  lens.rotation.x = -Math.PI / 2;
  studioMesh(camera, "display-camera-lens-rim", new THREE.TorusGeometry(toWorld(36), toWorld(2.6), 6, 22),
    alloy, [15, 51, -83]);
  const objective = studioMesh(camera, "display-camera-objective",
    studioLathe([[0, 0], [31, 0], [31, 3], [24, 5], [0, 6]], 20), glass, [15, 51, -69]);
  objective.rotation.x = -Math.PI / 2;
  batchStudioParts(camera);
}

export function addTableTiltArchiveDisplay(
  cabinet: THREE.Group,
  cabinetTopHeightMm: number,
  hardware: THREE.Material,
  brass: THREE.Material,
  editorial: THREE.MeshStandardMaterial,
  composition?: TableTiltStudioComposition,
) {
  const top = studioGroup(cabinet, "archive-display", [0, cabinetTopHeightMm, 0]);
  addWorkingBooks(top, editorial, hardware, composition);
  addCameraAndCase(top, hardware, brass, composition);
  addArchiveLamp(top, hardware, brass);
  const glaze = ceramicGlaze();
  glaze.roughness = 0.68;
  const bowl = studioLathe([
    [0, 4], [52, 4], [54, 0], [62, 0], [65, 4], [65, 11], [70, 15],
    [88, 27], [104, 46], [114, 69], [118, 89], [118, 95], [114, 99],
    [109, 97], [108, 91], [103, 63], [95, 46], [81, 32], [65, 25], [52, 24], [0, 24],
  ], 28);
  tintStonewareProfile(bowl, 99, "#d3b798", "#a17d5b", "#e1c9aa", "#ad8b67", 13 / 20);
  studioMesh(top, "ceramic-storage", bowl, glaze, [-931, 0, 247]);
}

function rackBar(
  rack: THREE.Group,
  metal: THREE.Material,
  start: [number, number, number],
  end: [number, number, number],
  radius: number,
) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const delta = b.clone().sub(a);
  const rod = studioMesh(rack, "roll-rack-wire",
    new THREE.CylinderGeometry(toWorld(radius), toWorld(radius), toWorld(delta.length()), 8),
    metal, a.lerp(b, 0.5).toArray());
  rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
}

export function addTableTiltPaperRack(
  room: THREE.Group,
  [x, floorY, z]: [number, number, number],
  timber: THREE.Material,
  wire: THREE.Material,
) {
  const rack = studioGroup(room, "paper-roll-rack", [x, floorY, z]);
  const basket = studioGroup(rack, "roll-basket", [0, 0, 0]);
  const trayHeight = 26;
  const halfWidth = 148;
  const halfDepth = 232;
  const railHeight = 372;
  const railRadius = 5;
  studioMesh(basket, "roll-rack-base", easedBox(312, trayHeight, 483, 4), timber, [0, trayHeight / 2, 0]);
  for (const y of [trayHeight + 8, 139, 250, railHeight]) {
    for (const x of [-halfWidth, halfWidth]) {
      rackBar(basket, wire, [x, y, -halfDepth], [x, y, halfDepth], railRadius);
    }
    for (const z of [-halfDepth, halfDepth]) {
      rackBar(basket, wire, [-halfWidth, y, z], [halfWidth, y, z], railRadius);
    }
  }
  for (const x of [-halfWidth, halfWidth]) for (const z of [-halfDepth, -116, 0, 116, halfDepth]) {
    rackBar(basket, wire, [x, trayHeight, z], [x, railHeight, z], 4.5);
  }
  for (const z of [-halfDepth, halfDepth]) {
    rackBar(basket, wire, [0, trayHeight, z], [0, railHeight, z], 4.5);
  }
  batchStudioParts(basket);

  const papers = [
    { z: -150, radius: 54, length: 832, lean: 0.14, color: "#dfcaa9" },
    { z: -14, radius: 59, length: 1030, lean: 0.17, color: "#b18961" },
    { z: 124, radius: 57, length: 707, lean: 0.20, color: "#e9d9be" },
  ];
  for (const { z, radius, length, lean, color } of papers) {
    const baseY = trayHeight + radius * Math.sin(lean);
    const innerRail = -halfWidth + railRadius;
    const baseX = innerRail + (railHeight - baseY) * Math.tan(lean) + radius / Math.cos(lean);
    const roll = studioMesh(rack, "rolled-paper", studioLathe([
      [radius - 7, 0], [radius, 0], [radius, length - 2], [radius - 1, length],
      [radius - 3.5, length], [radius - 4, length - 4], [radius - 7, length - 4],
      [radius - 7, 0],
    ], 20), new THREE.MeshStandardMaterial({ color, roughness: 0.94 }), [baseX, baseY, z]);
    roll.rotation.z = lean;
  }
}
