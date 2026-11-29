import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { ShelfSwingPresentation } from "../../scenes/presentation/shelfSwing";
import { createProceduralSurfaceMaterial } from "../ProceduralSurfaceMaterials";
import { toWorld } from "../rttUtils";
import { easedBoard, makeSeededShowroomProp, showroomFinish } from "../shelfSwingShowroom";
import { makeBookstoreDisplayBook } from "./BookstoreBooks";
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

function addExteriorTerrace(room: THREE.Group) {
  const edge = bookstoreRoom.maxX;
  const sky = new THREE.PlaneGeometry(toWorld(8900), toWorld(5200), 1, 2);
  const color = new Float32Array(sky.getAttribute("position").count * 3);
  const horizon = new THREE.Color("#d9dfd6");
  const zenith = new THREE.Color("#abc5cd");
  const tint = new THREE.Color();
  for (let index = 0; index < color.length / 3; index += 1) {
    const height = sky.getAttribute("position").getY(index);
    tint.copy(horizon).lerp(zenith, THREE.MathUtils.clamp(height / 5.2 + 0.5, 0, 1));
    tint.toArray(color, index * 3);
  }
  sky.setAttribute("color", new THREE.BufferAttribute(color, 3));
  const skyPanel = addMesh(room, "bookstore-terrace-sky", sky, new THREE.MeshBasicMaterial({
    vertexColors: true,
  }), [edge + 3480, 2140, -2630]);
  skyPanel.rotation.y = -Math.PI / 2;

  const terraceStone = showroomFinish("#a9afa8", 0.94);
  const facade = showroomFinish("#b9b2a0", 0.92);
  const trim = showroomFinish("#686e68", 0.84);
  addBoxes(room, "bookstore-terrace-paving-and-parapet", terraceStone, [
    { size: [2780, 113, 6600], center: [edge + 1450, -129, -2580] },
    { size: [240, 650, 6600], center: [edge + 2600, 228, -2580] },
    { size: [320, 55, 6600], center: [edge + 2600, 581, -2580] },
  ]);
  addBoxes(room, "bookstore-terrace-backed-facade", facade, [
    { size: [225, 2140, 2170], center: [edge + 2850, 1070, -4590] },
    { size: [210, 2550, 1010], center: [edge + 2850, 1275, -800] },
    ...[-5060, -4220, -3510, -645].map((z) => ({
      size: [295, 2170, 94] as const, center: [edge + 2700, 1085, z] as const,
    })),
  ]);
  addBoxes(room, "bookstore-terrace-planters", trim, [
    { size: [375, 386, 815], center: [edge + 630, 95, -3180] },
    { size: [420, 405, 1080], center: [edge + 1220, 106, -1640] },
  ]);

  const leaves = [
    [520, 750, -3390, 245], [715, 620, -3180, 270], [590, 980, -3010, 243],
    [700, 476, -3030, 215], [1070, 632, -1910, 292], [1250, 923, -1760, 315],
    [1140, 705, -1450, 290], [1320, 553, -1270, 230], [1220, 1150, -1560, 228],
  ];
  const foliage = leaves.map(([x, y, z, radius], index) =>
    new THREE.IcosahedronGeometry(toWorld(radius), 1).scale(0.7, 1.16, 0.88)
      .rotateY(index * 0.67).translate(toWorld(edge + x), toWorld(y), toWorld(z)));
  const stems = leaves.map(([x, y, z, radius], index) => {
    const baseX = index < 4 ? 625 : 1220;
    const baseZ = index < 4 ? -3190 : -1650;
    const start = new THREE.Vector3(toWorld(edge + baseX), toWorld(285), toWorld(baseZ));
    const end = new THREE.Vector3(toWorld(edge + x), toWorld(y - radius * 0.32), toWorld(z));
    const direction = end.clone().sub(start);
    const stem = new THREE.CylinderGeometry(toWorld(6), toWorld(10), direction.length(), 6);
    stem.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()));
    const center = start.lerp(end, 0.5);
    return stem.translate(center.x, center.y, center.z);
  });
  const branches = mergeGeometries(stems)!;
  stems.forEach((part) => part.dispose());
  addMesh(room, "bookstore-terrace-shrub-branches", branches, showroomFinish("#6e6354", 0.94), [0, 0, 0]);

  const grouped = mergeGeometries(foliage)!;
  foliage.forEach((shape) => shape.dispose());
  const foliageColor = new Float32Array(grouped.getAttribute("position").count * 3);
  const leafColors = ["#687659", "#86916b", "#576f58", "#9c9e77"].map((tone) => new THREE.Color(tone));
  let vertex = 0;
  const vertsPerCanopy = foliageColor.length / (leaves.length * 3);
  for (let index = 0; index < leaves.length; index++) {
    const tone = leafColors[index % leafColors.length];
    for (let step = 0; step < vertsPerCanopy; step++) {
      tone.toArray(foliageColor, vertex * 3);
      vertex++;
    }
  }
  grouped.setAttribute("color", new THREE.BufferAttribute(foliageColor, 3));
  addMesh(room, "bookstore-terrace-foliage", grouped, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, flatShading: true,
  }), [0, 0, 0]);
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
  // Recessed seals sit inside the posts. The unglazed aperture reveals
  // owned room geometry without adding a transparent compositing surface.
  const seal = showroomFinish("#1f2422", 0.82);
  addBoxes(room, "shelf-bookstore-inner-window-seals", seal, [
    ...[opening.frontZ + jamb, opening.backZ - jamb, z - depth / 6 - 27, z + depth / 6 + 27]
      .map(z => ({ size: [22, height - 72, 8] as const, center: [maxX + 31, y, z] as const })),
    ...[opening.bottomY + jamb, opening.topY - jamb, 1900]
      .map(y => ({ size: [22, 8, depth - jamb * 2] as const, center: [maxX + 31, y, z] as const })),
  ]);
  addExteriorTerrace(room);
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

function addTablePublications(
  table: THREE.Group,
  editorial: THREE.MeshStandardMaterial,
  width: number,
  depth: number,
  shelfY: number,
  isReadingTable: boolean,
) {
  const scale = isReadingTable ? 1 : 0.86;
  const layout = [
    { x: width * -0.26, z: depth * 0.02, y: shelfY, w: 294, d: 258, thickness: 26, angle: -0.11, edition: 9 },
    { x: width * -0.26 + 8, z: depth * 0.02 + 5, y: shelfY + 26, w: 247, d: 216, thickness: 17, angle: 0.05, edition: 2 },
    { x: width * 0.100, z: -depth * 0.14, y: shelfY, w: 281, d: 231, thickness: 29, angle: 0.10, edition: 5 },
    { x: width * 0.100 - 6, z: -depth * 0.14 - 4, y: shelfY + 29, w: 247, d: 201, thickness: 14, angle: -0.03, edition: 1 },
    { x: width * -0.29, z: 12, y: 185, w: 298, d: 263, thickness: 22, angle: 0.11, edition: 11 },
    { x: width * 0.23, z: -12, y: 185, w: 266, d: 232, thickness: 20, angle: -0.09, edition: 8 },
  ];
  if (isReadingTable) {
    layout.push({ x: width * 0.31, z: depth * 0.12, y: shelfY, w: 231, d: 204, thickness: 19, angle: -0.08, edition: 13 });
  }
  const parts = layout.map((book) => makeBookstoreDisplayBook(
    book.w * scale, book.d * scale, book.thickness, book.edition,
  ).rotateY(book.angle).translate(toWorld(book.x), toWorld(book.y), toWorld(book.z)));
  const geometry = mergeGeometries(parts)!;
  parts.forEach((part) => part.dispose());
  addMesh(table, table.name + "-editorial-volumes", geometry, editorial, [0, 0, 0]);
}

function addBrowsingTables(
  room: THREE.Group, charcoal: THREE.Material, editorial: THREE.MeshStandardMaterial,
) {
  const board = createProceduralSurfaceMaterial({
    pattern: "wood", color: "#e2d8c3", repeat: [1.1, 1.5], roughness: 0.79, normalStrength: 0.10,
  });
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

    addTablePublications(table, editorial, width, depth, topY, index === 0);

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
      setPosition(bowl, [width * 0.32, topY + 34, -depth * 0.26]);
      table.add(bowl);
    }
  }
}

/** Strengthen the mineral grain using this subject's own procedural albedo. */
function defineMineralGrain(material: THREE.MeshStandardMaterial, amplitude: number) {
  const map = material.map;
  if (!(map instanceof THREE.DataTexture)) return;
  const { data, width, height } = map.image;
  if (!data) return;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      const grit = ((Math.imul(x + 17, 374761393) ^ Math.imul(y + 29, 668265263)) >>> 26) / 63 - 0.5;
      const diffuse = Math.sin(2 * Math.PI * x / width) * Math.cos(2 * Math.PI * y / height) * 0.32;
      for (let channel = 0; channel < 3; channel++) {
        data[index + channel] = THREE.MathUtils.clamp(data[index + channel] + amplitude * (grit + diffuse), 0, 255);
      }
    }
  }
  map.needsUpdate = true;
}

export function createBookstoreRoom(
  presentation: ShelfSwingPresentation, editorial: THREE.MeshStandardMaterial,
): THREE.Group {
  const room = createBookstoreFrame(presentation);
  room.name = "shelf-bookstore-room";
  const { minX, maxX, frontZ, backZ, ceilingY, wallThickness } = bookstoreRoom;
  const width = maxX - minX;
  const depth = backZ - frontZ;
  const centerX = (minX + maxX) / 2;
  const plaster = createProceduralSurfaceMaterial({
    pattern: "plaster", color: "#f0e6d7", repeat: [3.0, 1.4], roughness: 0.94, normalStrength: 0.12,
  });
  const concrete = createProceduralSurfaceMaterial({
    pattern: "concrete", color: "#c0b8a9", repeat: [3.8, 2.7], roughness: 0.76, normalStrength: 0.15,
  });
  defineMineralGrain(plaster, 9);
  defineMineralGrain(concrete, 17);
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
    { size: [width + wallThickness, 45, 1060], center: [centerX + wallThickness / 2, ceilingY - 22.5, backZ - 455] },
    { size: [210, 190, depth], center: [maxX + 40, ceilingY - 95, (frontZ + backZ) / 2] },
  ]);
  addStorefront(room, plaster, concrete, charcoal);
  addTrack(room, charcoal);
  addBrowsingTables(room, charcoal, editorial);
  return room;
}
