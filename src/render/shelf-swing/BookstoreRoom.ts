import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { ShelfSwingPresentation } from "../../scenes/presentation/shelfSwing";
import { createProceduralSurfaceMaterial } from "../ProceduralSurfaceMaterials";
import { toWorld } from "../rttUtils";
import { easedBoard, makeSeededShowroomProp, showroomFinish } from "../shelfSwingShowroom";
import { bookstoreRoom, createBookstoreFrame, displayTables } from "./BookstoreLayout";

type Dimensions = readonly [number, number, number];
type BoxPart = Readonly<{ size: Dimensions; center: Dimensions }>;

const box = ([w, h, d]: Dimensions) =>
  new THREE.BoxGeometry(toWorld(w), toWorld(h), toWorld(d));

const setPosition = (object: THREE.Object3D, [x, y, z]: Dimensions) =>
  object.position.set(toWorld(x), toWorld(y), toWorld(z));

function addMesh(
  parent: THREE.Group,
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  center: Dimensions,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  setPosition(mesh, center);
  parent.add(mesh);
  return mesh;
}

function addBoxes(
  parent: THREE.Group,
  name: string,
  material: THREE.Material,
  parts: readonly BoxPart[],
) {
  const boxes = parts.map(({ size, center: [x, y, z] }) => (
    box(size).translate(toWorld(x), toWorld(y), toWorld(z))
  ));
  const geometry = mergeGeometries(boxes)!;
  boxes.forEach(part => part.dispose());
  return addMesh(parent, name, geometry, material, [0, 0, 0]);
}

function windowFinish() {
  // A frosted pane with a restrained sky-to-ground tint, fully opaque to the
  // teaching renderer. Its projected brightness adds no light to the room.
  const strips = 32;
  const pixels = new Uint8Array(strips * 4);
  for (let row = 0; row < strips; row++) {
    const amount = row / (strips - 1);
    pixels.set([196 + 32 * amount, 207 + 25 * amount, 208 + 26 * amount, 255], row * 4);
  }
  const map = new THREE.DataTexture(pixels, 1, strips, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.MeshBasicMaterial({ map });
}

function addStorefront(
  room: THREE.Group,
  plaster: THREE.Material,
  stone: THREE.Material,
  charcoal: THREE.Material,
) {
  const { frontZ, backZ, maxX, ceilingY, wallThickness } = bookstoreRoom;
  const opening = { frontZ: frontZ + 410, backZ: -480, bottomY: 320, topY: 2930 };
  const depth = opening.backZ - opening.frontZ;
  const height = opening.topY - opening.bottomY;
  const z = (opening.frontZ + opening.backZ) / 2;
  const y = (opening.bottomY + opening.topY) / 2;
  const wallX = maxX + wallThickness / 2;
  const jamb = 53;

  // These solids form an opening with plaster returns on all four sides.
  addBoxes(room, "shelf-bookstore-storefront-wall", plaster, [
    { size: [wallThickness, ceilingY, opening.frontZ - frontZ], center: [wallX, ceilingY / 2, (opening.frontZ + frontZ) / 2] },
    { size: [wallThickness, ceilingY, backZ - opening.backZ], center: [wallX, ceilingY / 2, (backZ + opening.backZ) / 2] },
    { size: [wallThickness, opening.bottomY, depth], center: [wallX, opening.bottomY / 2, z] },
    { size: [wallThickness, ceilingY - opening.topY, depth], center: [wallX, (ceilingY + opening.topY) / 2, z] },
  ]);
  addBoxes(room, "shelf-bookstore-window-frames", charcoal, [
    ...[opening.frontZ + jamb / 2, opening.backZ - jamb / 2, z - depth / 6, z + depth / 6]
      .map(z => ({ size: [88, height, jamb] as const, center: [maxX + 69, y, z] as const })),
    ...[opening.bottomY + jamb / 2, opening.topY - jamb / 2, 1930]
      .map(y => ({ size: [88, jamb, depth - 2 * jamb] as const, center: [maxX + 69, y, z] as const })),
  ]);
  addMesh(
    room,
    "shelf-bookstore-storefront-sill",
    easedBoard(wallThickness + 59, 30, depth + 36, 2),
    stone,
    [wallX - 29.5, opening.bottomY - 15, z],
  );
  const pane = addMesh(
    room,
    "shelf-bookstore-frosted-glazing",
    new THREE.PlaneGeometry(toWorld(depth - jamb), toWorld(height - jamb)),
    windowFinish(),
    [maxX + 76, y, z],
  );
  pane.rotation.y = -Math.PI / 2;
}

function addTrack(room: THREE.Group, charcoal: THREE.Material) {
  const { minX, maxX, ceilingY } = bookstoreRoom;
  const trackY = ceilingY - 242;
  const trackZ = -620;
  const startX = minX + 580;
  const endX = maxX - 450;
  const fixtures = [-2710, -1520, -330, 860, 2050, 3060];
  const runner = {
    size: [endX - startX, 28, 34] as const,
    center: [(startX + endX) / 2, trackY, trackZ] as const,
  };
  addBoxes(room, "shelf-bookstore-ceiling-track", charcoal, [
    runner,
    ...[startX + 330, -1220, 1230, endX - 330].map(x => ({
      size: [16, ceilingY - trackY, 16] as const,
      center: [x, (ceilingY + trackY) / 2, trackZ] as const,
    })),
    ...fixtures.map(x => ({
      size: [44, 46, 36] as const,
      center: [x, trackY - 28, trackZ] as const,
    })),
  ]);
  const heads = fixtures.map(x => (
    new THREE.CylinderGeometry(toWorld(35), toWorld(32), toWorld(100), 16)
      .rotateX(-0.68)
      .translate(toWorld(x), toWorld(trackY - 95), toWorld(trackZ + 20))
  ));
  const housing = mergeGeometries(heads)!;
  heads.forEach(head => head.dispose());
  addMesh(room, "shelf-bookstore-track-heads", housing, charcoal, [0, 0, 0]);
}

type Edition = Readonly<{
  x: number;
  z: number;
  width: number;
  depth: number;
  thickness: number;
  rotation: number;
  cover: THREE.Material;
  graphic: THREE.Material;
}>;

function addTableEdition(
  table: THREE.Group,
  baseY: number,
  name: string,
  edition: Edition,
  paper: THREE.Material,
) {
  const { x, z, width, depth, thickness, rotation, cover, graphic } = edition;
  const book = new THREE.Group();
  book.name = name;
  setPosition(book, [x, baseY, z]);
  book.rotation.y = rotation;
  table.add(book);
  const coverThickness = 2.5;
  addBoxes(book, name + "-binding", cover, [
    { size: [width, coverThickness, depth], center: [0, coverThickness / 2, 0] },
    { size: [width, coverThickness, depth], center: [0, thickness - coverThickness / 2, 0] },
    { size: [6, thickness - coverThickness * 2, depth], center: [6 / 2 - width / 2, thickness / 2, 0] },
  ]);
  addMesh(book, name + "-pages", box([width - 9, thickness - coverThickness * 2, depth - 5]),
    paper, [1.5, thickness / 2, 0]);
  // A relief-printed abstract image and title rules share the cover plane.
  const printDepth = 0.32;
  const printY = thickness + printDepth / 2;
  addBoxes(book, name + "-original-art", graphic, [
    { size: [width * 0.64, printDepth, depth * 0.51], center: [0, printY, depth * 0.11] },
    { size: [width * 0.50, printDepth, 4], center: [-width * 0.07, printY, -depth * 0.31] },
    { size: [width * 0.31, printDepth, 2], center: [-width * 0.16, printY, -depth * 0.355] },
  ]);
}

function addBrowsingTables(room: THREE.Group, charcoal: THREE.Material) {
  const board = createProceduralSurfaceMaterial({
    pattern: "wood", color: "#e2d8c3", repeat: [1.1, 1.5], roughness: 0.79, normalStrength: 0.10,
  });
  const paper = showroomFinish("#e9e0c9", 0.91);
  const rust = showroomFinish("#a55c38", 0.83);
  const ink = showroomFinish("#424c58", 0.88);
  const pale = showroomFinish("#d2c9b6", 0.93);
  const ochre = showroomFinish("#b2a07a", 0.91);
  for (const [index, spec] of displayTables.entries()) {
    const { id, x, z, width, depth, topY } = spec;
    const table = new THREE.Group();
    table.name = "shelf-bookstore-" + id;
    setPosition(table, [x, 0, z]);
    room.add(table);

    const steel = 23;
    const deck = 19;
    const inset = 25;
    const lowerY = 185;
    const xPost = width / 2 - inset - steel / 2;
    const zPost = depth / 2 - inset - steel / 2;
    const rails: BoxPart[] = [];
    for (const x of [-xPost, xPost]) {
      for (const z of [-zPost, zPost]) {
        rails.push({ size: [steel, topY - deck, steel], center: [x, (topY - deck) / 2, z] });
      }
    }
    for (const y of [lowerY - steel / 2 - deck, topY - steel / 2 - deck]) {
      for (const z of [-zPost, zPost]) {
        rails.push({ size: [2 * xPost - steel, steel, steel], center: [0, y, z] });
      }
      for (const x of [-xPost, xPost]) {
        rails.push({ size: [steel, steel, 2 * zPost - steel], center: [x, y, 0] });
      }
    }
    addBoxes(table, table.name + "-steel-base", charcoal, rails);
    for (const [role, y, edgeInset] of [["tabletop", topY, 0], ["magazine-shelf", lowerY, inset]] as const) {
      addMesh(table, table.name + "-" + role,
        easedBoard(width - edgeInset * 2, deck, depth - edgeInset * 2, 2.5),
        board, [0, y - deck / 2, 0]);
    }

    const folio = {
      x: -width * 0.25, z: 20, width: 298, depth: 297,
      thickness: 32, rotation: -0.10, cover: ink, graphic: ochre,
    };
    addTableEdition(table, topY, table.name + "-folio", folio, paper);
    addTableEdition(table, topY + folio.thickness, table.name + "-catalogue",
      { ...folio, x: folio.x + 17, z: 13, width: 263, depth: 252, thickness: 17,
        rotation: 0.13, cover: pale, graphic: rust }, paper);
    addTableEdition(table, topY, table.name + "-gallery-edition",
      { x: index === 0 ? 105 : width * 0.24, z: -depth * 0.17,
        width: 245, depth: 235, thickness: 23, rotation: -0.24,
        cover: index === 0 ? rust : ochre, graphic: index === 0 ? pale : ink }, paper);
    addTableEdition(table, lowerY, table.name + "-magazine",
      { x: width * 0.22, z: 30, width: 300, depth: 257, thickness: 14,
        rotation: 0.10, cover: pale, graphic: ink }, paper);

    if (index === 0) {
      const bowl = makeSeededShowroomProp({
        id: "reading-table-clay-bowl",
        family: "bowl",
        dimensionsMm: { width: 162, height: 68, depth: 162 },
        positionMm: { x: 0, y: 0, z: 0 },
        rotationYDeg: 0,
        palette: { body: "#a66c50" },
      });
      bowl.name = "shelf-bookstore-reading-table-clay-bowl";
      setPosition(bowl, [width * 0.32, topY + 34, 45]);
      table.add(bowl);
    }
  }
}

export function createBookstoreRoom(presentation: ShelfSwingPresentation): THREE.Group {
  const room = createBookstoreFrame(presentation);
  room.name = "shelf-bookstore-room";
  const { minX, maxX, frontZ, backZ, ceilingY, wallThickness } = bookstoreRoom;
  const width = maxX - minX;
  const depth = backZ - frontZ;
  const centerX = (minX + maxX) / 2;
  const plaster = createProceduralSurfaceMaterial({
    pattern: "plaster", color: "#f4f0e8", repeat: [2.1, 1.1], roughness: 0.96, normalStrength: 0.09,
  });
  const concrete = createProceduralSurfaceMaterial({
    pattern: "concrete", color: "#b9b5ad", repeat: [2.6, 2.1], roughness: 0.68, normalStrength: 0.11,
  });
  const charcoal = showroomFinish("#343336", 0.68);
  const skirting = showroomFinish("#ded9ce", 0.86);

  const floor = addMesh(room, "shelf-swing-floor", new THREE.PlaneGeometry(toWorld(width), toWorld(depth)),
    concrete, [centerX, 0, (frontZ + backZ) / 2]);
  floor.rotation.x = -Math.PI / 2;

  // Backing joins a glazed end wall, with the camera side open in section.
  addMesh(room, "shelf-bookstore-plaster-wall", box([width + wallThickness, ceilingY, wallThickness]),
    plaster, [centerX + wallThickness / 2, ceilingY / 2, backZ + wallThickness / 2]);
  addBoxes(room, "shelf-bookstore-skirting-and-ceiling-return", skirting, [
    { size: [width, 82, 17], center: [centerX, 41, backZ - 8.5] },
    { size: [17, 82, depth], center: [maxX - 8.5, 41, (frontZ + backZ) / 2] },
    { size: [width + wallThickness, 190, 280], center: [centerX + wallThickness / 2, ceilingY - 95, backZ - 13] },
    { size: [210, 190, depth], center: [maxX + 40, ceilingY - 95, (frontZ + backZ) / 2] },
  ]);
  addStorefront(room, plaster, concrete, charcoal);
  addTrack(room, charcoal);
  addBrowsingTables(room, charcoal);
  return room;
}
