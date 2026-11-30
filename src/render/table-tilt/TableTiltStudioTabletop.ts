import * as THREE from "three";
import type { TableTiltStudioComposition } from "./TableTiltStudioComposition";
import type { TableTiltPresentation } from "../../scenes/presentation/tableTilt";
import { toWorld, vecToWorld } from "../rttUtils";
import { createProceduralSurfaceMaterial } from "../ProceduralSurfaceMaterials";
import { createStudioPrintGeometry, createStudioPublication, type StudioArtwork } from "./TableTiltEditorial";
import { ceramicGlaze, recessedTray } from "./TableTiltFinishes";
import { mapStudioSmallTimber } from "./TableTiltStudioTimber";
import { batchStudioParts } from "./TableTiltStudioBatch";
import {
  addBoxLayer,
  addStudioFilmCamera,
  addStudioKnot,
  addStudioPencil,
  addStudioSpareLens,
  addStudioVase,
  addTabletopGroup,
  addTabletopPart,
  type TabletopPointMm,
} from "./TableTiltStudioTabletopObjects";

type EditorialMaterial = THREE.MeshStandardMaterial;

type PlaceEditorial = (name: string, localX: number, localDepth: number, yaw?: number) => THREE.Group;

const surface = (color: string, roughness = 0.85, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

function addLoosePrint(
  group: THREE.Group,
  name: string,
  artwork: StudioArtwork,
  [width, thickness, depth]: TabletopPointMm,
  offset: TabletopPointMm,
  yaw: number,
  editorial: EditorialMaterial,
) {
  const print = addTabletopGroup(group, `${group.name}-${name}`, offset, yaw);
  const stock = createStudioPrintGeometry(width, depth, artwork, thickness).rotateX(-Math.PI / 2);
  addTabletopPart(print, "stock", stock, editorial, [0, thickness / 2, 0]);
  return print;
}

function addEdition(
  group: THREE.Group,
  artwork: StudioArtwork,
  [width, height, depth]: TabletopPointMm,
  [x, bottom, z]: TabletopPointMm,
  yaw: number,
  editorial: EditorialMaterial,
  binding: "hardback" | "softcover" = "hardback",
) {
  const edition = createStudioPublication(editorial, artwork, width, depth, height, binding);
  edition.name = `${group.name}-${artwork}`;
  edition.position.set(toWorld(x), toWorld(bottom), toWorld(z));
  edition.rotation.y = yaw + Math.PI;
  group.add(edition);
  batchStudioParts(edition);
}

function addProofingStation(place: PlaceEditorial, wood: EditorialMaterial, editorial: EditorialMaterial, composition?: TableTiltStudioComposition) {
  const brass = surface("#bd9757", 0.55, 0.34);
  if (composition?.near.kind === "materials") {
    const study = place("near-material-study", 620, -1320, -0.05);
    const oak = surface("#a28262", 0.88);
    const flax = surface("#c8b597", 0.98);
    const rust = surface("#9c5e4c", 0.94);
    const stone = surface("#a8aaa0", 0.9);
    const clay = surface("#c6a28a", 0.83);
    addBoxLayer(study, "sample-board", [610, 12, 380], oak, [0, 0, 0], 4);
    addBoxLayer(study, "flax-swatch", [270, 8, 310], flax, [-150, 12, 0], 3);
    addBoxLayer(study, "folded-rust-swatch", [210, 15, 190], rust, [-150, 20, 12], 4);
    addBoxLayer(study, "stone-tile", [180, 24, 175], stone, [103, 12, -65], 4);
    addBoxLayer(study, "clay-tile", [164, 30, 135], clay, [106, 12, 91], 4);
  } else {
    const ivory = createProceduralSurfaceMaterial({
      pattern: "paper", color: "#f4f0e9", repeat: [2, 2], roughness: 0.96, normalStrength: 0.12,
    });
    ivory.color.set("#f2e5cc");
    const warmBoard = ivory.clone();
    warmBoard.color.set("#ccae8a");
    const photograph = composition?.profile === "photographers-archive";
    const proofs = place("near-proofs", photograph ? 600 : 575, -1330, photograph ? 0 : -0.11);
    if (photograph) {
      addBoxLayer(proofs, "mount-board", [580, 8, 376], warmBoard, [0, 0, 0], 2.5);
      addBoxLayer(proofs, "paper-backing", [530, 3, 330], ivory, [0, 8, 0]);
      addLoosePrint(proofs, "large-contact-sheet", "contact", [350, 3, 285],
        [-105, 11, -10], -0.04, editorial);
      addLoosePrint(proofs, "print-selection", composition.near.proof, [260, 3, 235],
        [127, 14, 25], 0.09, editorial);
      addLoosePrint(proofs, "editing-proof", "light", [222, 3, 196],
        [116, 17, 10], -0.08, editorial);
    } else {
      addBoxLayer(proofs, "mount-board", [404, 8, 360], warmBoard, [0, 0, 0], 2.5);
      addBoxLayer(proofs, "offset-paper-stack", [370, 13, 319], ivory, [-12, 8, -12]);
      addLoosePrint(proofs, "first-proof", composition?.near.proof ?? "contact", [340, 3, 288], [16, 21, 4], -0.065, editorial);
      const selection = addLoosePrint(proofs, "marked-proof", "shore", [301, 3, 255], [-5, 24, -11], 0.14, editorial);
      const pencil = addTabletopGroup(selection, `${proofs.name}-pencil`, [26, 3, -52], -0.24);
      addStudioPencil(pencil, brass, warmBoard, surface("#2f3430"));
    }
  }

  const tray = place("near-tray", 810, -805);
  const frame = addTabletopPart(tray, "timber", mapStudioSmallTimber(recessedTray(360, 70, 240)), wood, [0, 35, 0]);
  frame.name = "table-tilt-context-near-tray";
  // The original crib's recessed timber floor is 15 mm above the tabletop.
  // Short proof cards sit inside the sides, against a removable cork liner.
  const cork = createProceduralSurfaceMaterial({
    pattern: "concrete", color: "#ad8c62", repeat: [1, 1], roughness: 0.98, normalStrength: 0.15,
  });
  addBoxLayer(tray, "cork-liner", [326, 2, 207], cork, [0, 15, 0]);
  addLoosePrint(tray, "index-cards", "forms", [166, 11, 176], [-62, 17, 2], 0.04, editorial);
  addLoosePrint(tray, "contact-index", "contact", [101, 7, 145], [82, 17, -4], -0.04, editorial);
  addBoxLayer(tray, "label-pull", [62, 18, 4], brass, [0, 30, -120], 2);
}

function addMaterialStudies(place: PlaceEditorial) {
  const samples = place("middle-samples", 814, -234, -0.12);
  const board = surface("#aa8868");
  const unbleached = createProceduralSurfaceMaterial({
    pattern: "fabric", color: "#f4f0e9", repeat: [3.5, 3], roughness: 0.99, normalStrength: 0.28,
  });
  unbleached.color.set("#dfccad");
  const rust = unbleached.clone();
  rust.color.set("#a56651");
  const flint = surface("#959890", 0.46);
  const limestone = createProceduralSurfaceMaterial({
    pattern: "cut-stone", color: "#c5c2ae", repeat: [1, 1], roughness: 0.94, normalStrength: 0.38,
  });
  addBoxLayer(samples, "sample-board", [478, 9, 349], board, [0, 0, 0], 3);
  addBoxLayer(samples, "unbleached-cloth", [431, 7, 297], unbleached, [0, 9, 0], 3);
  const textile = addTabletopGroup(samples, `${samples.name}-folded-textile`, [-78, 16, -11], 0.10);
  addBoxLayer(textile, "cloth-fold", [240, 9, 244], rust, [0, 0, 0], 4);
  addBoxLayer(textile, "return-fold", [206, 6, 189], rust, [-12, 9, 8], 2.5);
  for (let thread = 0; thread < 10; thread++) {
    addBoxLayer(textile, `fringe-${thread}`, [10, 3, 19], rust, [-113 + 25 * thread, 0, -126], 1.25);
  }
  batchStudioParts(textile);

  const stones = addTabletopGroup(samples, `${samples.name}-stone-pair`, [136, 16, 31], -0.10);
  addBoxLayer(stones, "flint-slab", [139, 17, 162], flint, [4, 0, 0], 3);
  addBoxLayer(stones, "limestone-sample", [128, 28, 112], limestone, [-1, 17, 9], 4);
}

function addMiddleStudy(
  place: PlaceEditorial,
  accent: EditorialMaterial,
  editorial: EditorialMaterial,
  glaze: EditorialMaterial | undefined,
  composition?: TableTiltStudioComposition,
) {
  const volumes = place("middle-volume", -620,
    composition?.profile === "art-editorial" ? -480 : -212, 0.07);
  addEdition(volumes, composition?.middle.editions[0] ?? "light", [553, 53, 426], [0, 0, 0], 0, editorial);
  addEdition(volumes, composition?.middle.editions[1] ?? "volumes", [459, 34, 365], [13, 53, 9], 0.105, editorial, "softcover");
  addEdition(volumes, composition?.middle.editions[2] ?? "method", [419, 43, 331], [-15, 87, -7], -0.15, editorial);

  const housing = surface("#373b3a", 0.59);
  const alloy = surface("#bab3a4", 0.35, 0.54);
  if (!composition || (composition.middle.kind !== "materials" && composition.middle.kind !== "art")) {
    const rubber = surface("#242825", 0.94);
    const opticalGlass = surface("#253c41", 0.18, 0.15);
    const camera = place("middle-film-camera", -649, 355, 0.22);
    addStudioFilmCamera(camera, housing, alloy, rubber, opticalGlass);
    const lens = place("middle-spare-lens", -891, 288, 0.1);
    addStudioSpareLens(lens, housing, alloy, rubber, opticalGlass);
  } else if (composition.middle.kind === "art") {
    const sculpture = place("middle-art-sculpture", -640, 280, 0.22);
    const ceramic = surface("#bd684f", 0.48);
    const plinth = surface("#d5c6a9", 0.9);
    addStudioKnot(sculpture, ceramic, plinth);
    sculpture.scale.setScalar(1.55);
  } else {
    const study = place("middle-material-board", -649, 355, 0.22);
    const oak = surface("#a68463", 0.84);
    const slate = surface("#777a73", 0.88);
    const clay = surface("#ad8c76", 0.82);
    addBoxLayer(study, "backing", [290, 9, 212], oak, [0, 0, 0], 3);
    addBoxLayer(study, "slate", [116, 18, 170], slate, [-72, 9, 0], 3);
    addBoxLayer(study, "clay", [114, 24, 135], clay, [69, 9, 0], 4);
  }

  const caseGroup = place("middle-equipment-case", -752,
    composition?.profile === "art-editorial" ? 900 : 639, -0.09);
  const enclosure = addBoxLayer(caseGroup, "enclosure", [332, 63, 225], accent, [0, 0, 0], 8);
  enclosure.name = "table-tilt-context-middle-canister";
  addBoxLayer(caseGroup, "lid", [335, 22, 228], housing, [0, 63, 0], 6);
  addBoxLayer(caseGroup, "front-latch", [29, 39, 10], alloy, [0, 40, -113], 3);

  if (composition?.middle.kind === "photography") {
    const contact = place("middle-contact-editions", 742, 363, 0.14);
    addEdition(contact, "contact", [330, 25, 245], [0, 0, 0], 0, editorial, "softcover");
    addLoosePrint(contact, "contact-sheet", composition.middle.detail ? "contact" : "light",
      [285, 3, 205], [4, 25, 0], -0.08, editorial);
  } else {
    const specimen = place("middle-ceramic-study", 742, 363, 0.14);
    if (!glaze) throw new Error("The ceramic study requires its glaze");
    const glazedStoneware = glaze.clone();
    glazedStoneware.color.set("#555d54");
    glazedStoneware.roughness = 0.39;
    glazedStoneware.vertexColors = false;
    addStudioKnot(specimen, glazedStoneware, surface("#cec0a4"));
  }
}

function addFarStillLife(
  place: PlaceEditorial,
  wood: EditorialMaterial,
  editorial: EditorialMaterial,
  glaze: EditorialMaterial | undefined,
  composition?: TableTiltStudioComposition,
) {
  if (composition?.far.kind === "books" && composition.profile !== "art-editorial") {
    const folio = place("far-folio", 829, 1057, -0.1);
    addEdition(folio, composition.profile === "photographers-archive" ? "contact" : "shore",
      [328, 31, 249], [0, 0, 0], 0, editorial);
    addLoosePrint(folio, "selection", composition.far.detail ? "shore" : "forms",
      [272, 3, 201], [0, 31, 0], 0.09, editorial);
  } else {
    if (!glaze) throw new Error("The still-life vessel requires its glaze");
    const vessel = place("far-vessel", 829, 1057, -0.1);
    addStudioVase(
      vessel, glaze, surface("#8d7650", 0.96),
      surface("#8f8864", 0.94), surface("#dac099", 0.91),
    );
  }

  const box = place("far-archive-box", 823, 1483, 0.075);
  const base = addBoxLayer(box, "timber-base", [368, 61, 221], wood, [0, 0, 0], 4);
  base.name = "table-tilt-context-far-block";
  mapStudioSmallTimber(base.geometry);
  const seam = surface("#6e513a", 0.93);
  const brass = surface("#b59457", 0.5, 0.35);
  addBoxLayer(box, "lid-joint", [363, 3, 215], seam, [0, 61, 0]);
  const lid = addBoxLayer(box, "timber-lid", [375, 17, 227], wood, [0, 64, 0], 4);
  mapStudioSmallTimber(lid.geometry);
  addBoxLayer(box, "hasp", [32, 23, 5], brass, [0, 51, -113], 2.5);

  const plates = place("far-print-editions", -699,
    composition?.profile === "art-editorial" ? 1370 : 1222, -0.11);
  addEdition(plates, composition?.profile === "photographers-archive" ? "light" : "volumes", [464, 39, 372], [0, 0, 0], 0, editorial);
  addEdition(plates, composition?.profile === "art-editorial" ? "method" : "field", [414, 35, 315], [-8, 39, 14], 0.13, editorial);
  addLoosePrint(plates, "loose-study", "botany", [281, 3, 201], [-25, 74, -6], -0.2, editorial);
}

/** An authored working sequence along two sides of the protected diagnostic lane. */
export function addTableTiltStudioTabletop(
  parent: THREE.Group,
  { geometry }: TableTiltPresentation,
  wood: EditorialMaterial,
  accent: EditorialMaterial,
  editorial: EditorialMaterial,
  composition?: TableTiltStudioComposition,
): void {
  const place: PlaceEditorial = (name, localX, localDepth, yaw = 0) => {
    const group = new THREE.Group();
    group.name = `table-tilt-editorial-${name}`;
    group.position.set(...vecToWorld(geometry.tabletopLocalToWorld({ localX, localDepth })));
    group.rotation.set(geometry.tabletop.tiltAngleRad, yaw, 0);
    parent.add(group);
    return group;
  };
  addProofingStation(place, wood, editorial, composition);
  if (composition?.middle.kind === "photography") {
    const workingPrints = place("middle-proof-stack", 814, -234, -0.12);
    addEdition(workingPrints, "contact", [440, 28, 312], [0, 0, 0], 0, editorial, "softcover");
    addLoosePrint(workingPrints, "print", "light", [380, 4, 260], [0, 28, 0], 0.06, editorial);
    addLoosePrint(workingPrints, "contact", "contact", [320, 3, 218], [-15, 32, 5], -0.1, editorial);
  } else if (!composition || composition.profile === "editorial-still-life") {
    addMaterialStudies(place);
  }
  const glaze = composition?.middle.kind === "photography" && composition.far.kind === "books"
    ? undefined
    : ceramicGlaze();
  if (glaze) glaze.roughness = 0.61;
  addMiddleStudy(place, accent, editorial, glaze, composition);
  addFarStillLife(place, wood, editorial, glaze, composition);
}
