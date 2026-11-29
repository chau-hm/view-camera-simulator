import * as THREE from "three";
import type { TableTiltPresentation } from "../../scenes/presentation/tableTilt";
import { toWorld, vecToWorld } from "../rttUtils";
import { createStudioPrintGeometry, createStudioPublication, type StudioArtwork } from "./TableTiltEditorial";
import { recessedTray } from "./TableTiltFinishes";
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
  stock: EditorialMaterial,
  editorial: EditorialMaterial,
) {
  const print = addTabletopGroup(group, `${group.name}-${name}`, offset, yaw);
  addBoxLayer(print, "stock", [width, thickness, depth], stock, [0, 0, 0]);
  const image = createStudioPrintGeometry(width - 0.5, depth - 0.5, artwork);
  image.rotateX(-Math.PI / 2);
  addTabletopPart(print, "ink", image, editorial, [0, thickness + 0.06, 0]);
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
  edition.rotation.y = yaw;
  group.add(edition);
  batchStudioParts(edition);
}

function addProofingStation(place: PlaceEditorial, wood: EditorialMaterial, editorial: EditorialMaterial) {
  const ivory = surface("#e8d9be");
  const warmBoard = surface("#c0a88a");
  const brass = surface("#bd9757", 0.55, 0.34);
  const pencilInk = surface("#2f3430");
  const proofs = place("near-proofs", 575, -1330, -0.11);
  addBoxLayer(proofs, "mount-board", [404, 8, 360], warmBoard, [0, 0, 0], 2.5);
  addBoxLayer(proofs, "offset-paper-stack", [370, 13, 319], ivory, [-12, 8, -12]);
  addLoosePrint(proofs, "first-proof", "contact", [340, 3, 288], [16, 21, 4], -0.065, ivory, editorial);
  const selection = addLoosePrint(proofs, "marked-proof", "shore", [301, 3, 255], [-5, 24, -11], 0.14, ivory, editorial);
  const pencil = addTabletopGroup(selection, `${proofs.name}-pencil`, [26, 3, -52], -0.24);
  addStudioPencil(pencil, brass, warmBoard, pencilInk);

  const tray = place("near-tray", 810, -805);
  const frame = addTabletopPart(tray, "timber", recessedTray(360, 70, 240), wood, [0, 35, 0]);
  frame.name = "table-tilt-context-near-tray";
  // The original crib's recessed timber floor is 15 mm above the tabletop.
  // Short proof cards sit inside the sides, against a removable cork liner.
  const cork = surface("#a78c67", 0.98);
  addBoxLayer(tray, "cork-liner", [326, 2, 207], cork, [0, 15, 0]);
  addLoosePrint(tray, "index-cards", "forms", [166, 11, 176], [-62, 17, 2], 0.04, ivory, editorial);
  addLoosePrint(tray, "contact-index", "contact", [101, 7, 145], [82, 17, -4], -0.04, ivory, editorial);
  addBoxLayer(tray, "label-pull", [62, 18, 4], brass, [0, 30, -120], 2);
}

function addMaterialStudies(place: PlaceEditorial) {
  const samples = place("middle-samples", 814, -234, -0.12);
  const board = surface("#aa8868");
  const unbleached = surface("#d7c7a7", 0.99);
  const rust = surface("#925144", 0.96);
  const flint = surface("#98968e", 0.92);
  const limestone = surface("#c5c2ae", 0.91);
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

function addMiddleStudy(place: PlaceEditorial, accent: EditorialMaterial, editorial: EditorialMaterial) {
  const volumes = place("middle-volume", -620, -212, 0.07);
  addEdition(volumes, "light", [553, 53, 426], [0, 0, 0], 0, editorial);
  addEdition(volumes, "volumes", [459, 34, 365], [13, 53, 9], 0.105, editorial, "softcover");
  addEdition(volumes, "method", [419, 43, 331], [-15, 87, -7], -0.15, editorial);

  const housing = surface("#2b3030", 0.7);
  const alloy = surface("#a29782", 0.46, 0.35);
  const opticalGlass = surface("#25383b", 0.27, 0.18);
  const camera = place("middle-film-camera", -649, 355, 0.22);
  addStudioFilmCamera(camera, housing, alloy, opticalGlass);
  const lens = place("middle-spare-lens", -891, 288, 0.1);
  addStudioSpareLens(lens, housing, alloy, opticalGlass);

  const caseGroup = place("middle-equipment-case", -752, 639, -0.09);
  const enclosure = addBoxLayer(caseGroup, "enclosure", [332, 63, 225], accent, [0, 0, 0], 8);
  enclosure.name = "table-tilt-context-middle-canister";
  addBoxLayer(caseGroup, "lid", [335, 22, 228], housing, [0, 63, 0], 6);
  addBoxLayer(caseGroup, "front-latch", [29, 39, 10], alloy, [0, 40, -113], 3);

  const specimen = place("middle-ceramic-study", 742, 363, 0.14);
  addStudioKnot(specimen, surface("#414b47", 0.47), surface("#cec0a4"));
}

function addFarStillLife(place: PlaceEditorial, wood: EditorialMaterial, editorial: EditorialMaterial) {
  const vessel = place("far-vessel", 829, 1057, -0.1);
  addStudioVase(
    vessel, surface("#d9cbb7", 0.69), surface("#8d7650", 0.96),
    surface("#8f8864", 0.94), surface("#dac099", 0.91),
  );

  const box = place("far-archive-box", 823, 1483, 0.075);
  const base = addBoxLayer(box, "timber-base", [368, 61, 221], wood, [0, 0, 0], 4);
  base.name = "table-tilt-context-far-block";
  const seam = surface("#6e513a", 0.93);
  const brass = surface("#b59457", 0.5, 0.35);
  addBoxLayer(box, "lid-joint", [363, 3, 215], seam, [0, 61, 0]);
  addBoxLayer(box, "timber-lid", [375, 17, 227], wood, [0, 64, 0], 4);
  addBoxLayer(box, "hasp", [32, 23, 5], brass, [0, 51, -113], 2.5);

  const plates = place("far-print-editions", -699, 1222, -0.11);
  addEdition(plates, "volumes", [464, 39, 372], [0, 0, 0], 0, editorial);
  addEdition(plates, "field", [414, 35, 315], [-8, 39, 14], 0.13, editorial);
  const ivory = surface("#e4d8c0");
  addLoosePrint(plates, "loose-study", "botany", [281, 3, 201], [-25, 74, -6], -0.2, ivory, editorial);
}

/** An authored working sequence along two sides of the protected diagnostic lane. */
export function addTableTiltStudioTabletop(
  parent: THREE.Group,
  { geometry }: TableTiltPresentation,
  wood: EditorialMaterial,
  accent: EditorialMaterial,
  editorial: EditorialMaterial,
): void {
  const place: PlaceEditorial = (name, localX, localDepth, yaw = 0) => {
    const group = new THREE.Group();
    group.name = `table-tilt-editorial-${name}`;
    group.position.set(...vecToWorld(geometry.tabletopLocalToWorld({ localX, localDepth })));
    group.rotation.set(geometry.tabletop.tiltAngleRad, yaw, 0);
    parent.add(group);
    return group;
  };
  addProofingStation(place, wood, editorial);
  addMaterialStudies(place);
  addMiddleStudy(place, accent, editorial);
  addFarStillLife(place, wood, editorial);
}
