import * as THREE from "three";
import { box, consolidateParts, matte, roundPart } from "./construction";

/** Authored peripheral working areas. Coordinates are canonical millimetres. */
export function addStudioFurnishings(root: THREE.Group, floorY: number): void {
  const studio = new THREE.Group();
  studio.name = "oblique-tabletop-curated-studio-furnishings";
  const timber = matte("#a98c6c", 0.82);
  const edge = matte("#d3bd99", 0.9);
  const steel = matte("#535c59", 0.66, 0.18);
  const paper = matte("#e8e1d1", 0.96);
  const cardboard = matte("#d0c2a7", 0.93);
  const mat = matte("#496b60", 0.9);
  const charcoal = matte("#64675f", 0.85);
  const books = [matte("#66756e"), matte("#a27f6b"), matte("#a79a7c"), matte("#58686b")];

  // A model-making station along the east wall: a real top, four legs,
  // cross rails, cutting surface, stored stock and a study in progress.
  const bench = new THREE.Group();
  bench.name = "oblique-tabletop-model-workstation";
  const bx = 7380;
  const bz = 8350;
  const top = floorY + 990;
  box(bench, timber, [1250, 70, 2700], [bx, top - 35, bz]);
  for (const x of [bx - 520, bx + 520]) {
    for (const z of [bz - 1180, bz + 1180]) {
      box(bench, steel, [65, 920, 65], [x, floorY + 460, z]);
    }
    box(bench, steel, [60, 65, 2400], [x, floorY + 230, bz]);
  }
  for (const z of [bz - 1180, bz + 1180]) {
    box(bench, steel, [1080, 65, 60], [bx, floorY + 230, z]);
  }
  box(bench, mat, [760, 14, 940], [bx - 50, top + 7, bz - 510]);
  // The massing study has a plinth, two contrasting volumes and a roof plate.
  box(bench, cardboard, [540, 24, 630], [bx - 30, top + 12, bz + 600]);
  box(bench, paper, [370, 185, 300], [bx - 65, top + 116.5, bz + 590]);
  box(bench, edge, [250, 105, 220], [bx + 80, top + 76.5, bz + 720]);
  box(bench, paper, [410, 14, 330], [bx - 65, top + 216, bz + 590]);
  // Flat stock is stored on the lower rails with a visible layered edge.
  for (const [index, material] of [cardboard, paper, edge].entries()) {
    box(bench, material, [850, 24, 1060], [bx, floorY + 275 + index * 24, bz - 600]);
  }
  // A tray groups material samples instead of scattering them across the table.
  box(bench, edge, [400, 20, 490], [bx + 300, top + 10, bz - 150]);
  for (const [index, material] of [charcoal, paper, timber].entries()) {
    box(bench, material, [105, 22, 370], [bx + 170 + index * 125, top + 31, bz - 150]);
  }
  consolidateParts(bench);
  studio.add(bench);

  // A standing reference library: grounded carcass, shelves and book groups.
  // The front faces inward, with books and storage boxes on different levels.
  const library = new THREE.Group();
  library.name = "oblique-tabletop-material-reference-library";
  const lx = 8200;
  const lz = 11150;
  const w = 930;
  const d = 2250;
  box(library, timber, [w, 55, d], [lx, floorY + 27.5, lz]);
  box(library, timber, [w, 55, d], [lx, floorY + 2250, lz]);
  for (const z of [lz - d / 2 + 27.5, lz + d / 2 - 27.5]) {
    box(library, timber, [w, 2250, 55], [lx, floorY + 1125, z]);
  }
  box(library, timber, [45, 2250, d], [lx + w / 2 - 22.5, floorY + 1125, lz]);
  for (const height of [560, 1120, 1680]) {
    box(library, timber, [w - 45, 38, d - 110], [lx - 22, floorY + height, lz]);
  }
  // Books have paper blocks and separate cover/spine material.
  let bookZ = lz - 910;
  for (const [index, width] of [82, 64, 96, 72, 84, 58, 100, 70, 88].entries()) {
    const height = 300 + (index % 3) * 35;
    const centerZ = bookZ + width / 2;
    box(library, paper, [270, height - 12, width - 10], [lx - 255, floorY + 1139 + height / 2, centerZ]);
    box(library, books[index % books.length], [12, height, width], [lx - 397, floorY + 1139 + height / 2, centerZ]);
    for (const side of [-1, 1]) {
      box(library, books[index % books.length], [286, height, 5], [lx - 255, floorY + 1139 + height / 2, centerZ + side * (width - 5) / 2]);
    }
    bookZ += width + 8;
  }
  for (const z of [lz + 380, lz + 900]) {
    box(library, cardboard, [430, 290, 430], [lx - 230, floorY + 704, z]);
    box(library, edge, [446, 25, 446], [lx - 230, floorY + 861.5, z]);
    box(library, paper, [4, 55, 150], [lx - 447, floorY + 720, z]);
  }
  // Upright material samples on the top shelf; each has a separate backing.
  for (const [index, material] of [edge, charcoal, paper].entries()) {
    const z = lz - 660 + index * 400;
    box(library, steel, [120, 18, 330], [lx - 270, floorY + 1708, z]);
    box(library, material, [24, 360, 290], [lx - 270, floorY + 1897, z]);
  }
  consolidateParts(library);
  studio.add(library);

  // A work stool with a seat, centre post, foot ring and five splayed feet.
  const stool = new THREE.Group();
  stool.name = "oblique-tabletop-model-workstation-stool";
  const sx = 6260;
  const sz = 8120;
  roundPart(stool, timber, 230, 215, 55, [sx, floorY + 695, sz], 24);
  roundPart(stool, steel, 43, 52, 570, [sx, floorY + 382, sz]);
  roundPart(stool, steel, 170, 170, 22, [sx, floorY + 245, sz], 24);
  roundPart(stool, steel, 185, 185, 60, [sx, floorY + 68, sz], 24);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const x = sx + Math.cos(a) * 155;
    const z = sz + Math.sin(a) * 155;
    roundPart(stool, steel, 60, 60, 46, [x, floorY + 23, z], 12);
  }
  consolidateParts(stool);
  studio.add(stool);
  root.add(studio);
}
