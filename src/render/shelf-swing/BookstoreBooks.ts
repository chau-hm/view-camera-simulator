import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { ShelfSwingPresentation } from "../../scenes/presentation/shelfSwing";
import type { SceneRandomStream, SceneVariationDescriptor } from "../../types/sceneVariation";
import { toWorld } from "../rttUtils";
import {
  createBookstoreComposition,
  type BookstoreCompartmentStyle,
  type BookstoreProfileId,
  type PublicationFamily,
} from "./BookstoreComposition";
import {
  getBookstoreLibrary,
  libraryBayCount,
  libraryBoardMm,
  libraryDepthMm,
  librarySteelMm,
} from "./BookstoreLayout";

const editions = [
  { title: "FORM", paper: 0xede0ca, ink: 0x342d29, image: 0xae674b, binding: "cloth" },
  { title: "GRID", paper: 0x434646, ink: 0xe9dcc1, image: 0xc49f69, binding: "cloth" },
  { title: "FIELD", paper: 0xbfc6ae, ink: 0x333930, image: 0x728475, binding: "paper" },
  { title: "ATLAS", paper: 0xc57e64, ink: 0x342d29, image: 0xe1d0ad, binding: "cloth" },
  { title: "INDEX", paper: 0xe8e3d6, ink: 0x824c3e, image: 0xc9a47d, binding: "journal" },
  { title: "PRINT", paper: 0x687783, ink: 0xf3e4cd, image: 0xa5b7bd, binding: "paper" },
  { title: "STILL", paper: 0xdfc37c, ink: 0x3b362a, image: 0xa66453, binding: "journal" },
  { title: "STUDIO", paper: 0xf1ded0, ink: 0x433530, image: 0x525d58, binding: "paper" },
  { title: "LIGHT", paper: 0x8f5448, ink: 0xf8e8c8, image: 0xdb976d, binding: "cloth" },
  { title: "LINES", paper: 0xdbd5bc, ink: 0x534a45, image: 0x728386, binding: "paper" },
  { title: "OBJECT", paper: 0x535845, ink: 0xe8dbc2, image: 0xbab798, binding: "cloth" },
  { title: "COLOR", paper: 0xcbd1d0, ink: 0x3d494e, image: 0xd59073, binding: "journal" },
  { title: "SAND", paper: 0xc5ad92, ink: 0x4b443e, image: 0x6a6766, binding: "cloth" },
  { title: "EDIT", paper: 0xefe8d7, ink: 0x2e3431, image: 0xb2aa7d, binding: "journal" },
] as const;

const letters: Readonly<Record<string, readonly number[]>> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
  J: [7, 2, 2, 2, 18, 18, 12],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  X: [17, 17, 10, 4, 10, 17, 17],
};

const tileWidth = 128;
const tileHeight = 128;
const atlasColumns = 8;
const atlasRows = 4;
const atlasWidth = atlasColumns * tileWidth;
const atlasHeight = atlasRows * tileHeight;
const whiteTile = atlasColumns * atlasRows - 1;
const satinTile = whiteTile - 1;
const brushedTile = satinTile - 1;
const printLayouts = [
  "collage", "typography", "landscape", "architecture", "catalogue", "architecture", "landscape",
  "typography", "collage", "architecture", "landscape", "periodical", "collage", "periodical",
] as const;

function buildEditorialAtlas() {
  const color = new Uint8Array(atlasWidth * atlasHeight * 4).fill(255);
  const finish = new Uint8Array(color.length).fill(255);

  function pixelOffset(tile: number, x: number, y: number) {
    const column = (tile % atlasColumns) * tileWidth + x;
    const row = Math.floor(tile / atlasColumns) * tileHeight + y;
    return (row * atlasWidth + column) * 4;
  }

  function putColor(offset: number, tone: number, spread = 0) {
    color[offset] = THREE.MathUtils.clamp(((tone >> 16) & 255) + spread, 0, 255);
    color[offset + 1] = THREE.MathUtils.clamp(((tone >> 8) & 255) + spread, 0, 255);
    color[offset + 2] = THREE.MathUtils.clamp((tone & 255) + spread, 0, 255);
  }

  function rect(tile: number, x: number, y: number, width: number, height: number, tone: number) {
    const minX = Math.max(0, Math.round(x * 2));
    const maxX = Math.min(tileWidth, Math.round((x + width) * 2));
    const minY = Math.max(0, Math.round(y * tileHeight / 96));
    const maxY = Math.min(tileHeight, Math.round((y + height) * tileHeight / 96));
    for (let row = minY; row < maxY; row += 1) {
      for (let column = minX; column < maxX; column += 1) {
        putColor(pixelOffset(tile, column, row), tone);
      }
    }
  }

  function title(tile: number, copy: string, x: number, y: number, tone: number, scale: number, vertical = false) {
    for (const [index, character] of [...copy].entries()) {
      for (const [row, bits] of letters[character].entries()) {
        for (let column = 0; column < 5; column += 1) {
          if (!(bits & (1 << (4 - column)))) continue;
          const advance = (column + index * 6) * scale;
          const rise = (6 - row) * scale;
          rect(tile, x + (vertical ? rise : advance), y + (vertical ? advance : rise), scale, scale, tone);
        }
      }
    }
  }

  function roughness(tile: number, value: number) {
    for (let y = 0; y < tileHeight; y++) {
      for (let x = 0; x < tileWidth; x++) {
        finish[pixelOffset(tile, x, y) + 1] = value;
      }
    }
  }

  function plate(tile: number, edition: (typeof editions)[number], index: number) {
    const layout = printLayouts[index];
    if (layout === "typography") {
      rect(tile, 5, 30, 54, 35, edition.ink);
      rect(tile, 5, 31, 54, 1, edition.image);
      title(tile, edition.title, 8, 44, edition.paper, 1.15);
      return;
    }
    for (let row = 37; row < 99; row++) {
      for (let column = 12; column < 116; column++) {
        const x = (column - 12) / 104;
        const y = (row - 37) / 62;
        const grain = ((column * 73 ^ row * 137 ^ index * 59) & 15) - 7;
        let tone: number = edition.image;
        let value = grain * 0.8;
        if (layout === "landscape") {
          const ridge = 0.36 + 0.16 * Math.sin(x * 7 + index) + 0.045 * Math.cos(x * 28 + index);
          const foreground = y < ridge * 0.54 + 0.09 * Math.cos(x * 9);
          tone = foreground ? edition.ink : y < ridge ? edition.image : edition.paper;
          value += (y - .5) * 23 + (foreground ? Math.sin(x * 52 + y * 38) * 5 : 0);
        } else if (layout === "architecture") {
          const street = Math.abs(x - 0.51) < (1 - y) * 0.42;
          const course = ((y * (10 - 5 * Math.abs(x - 0.5)) + x * 6) % 1) > .75;
          const glazing = x < 0.42 && (12 * x + y * 2) % 1 > 0.35;
          tone = street ? edition.paper : glazing ? edition.ink : edition.image;
          value += (course ? 23 : -6) + (x - .5) * 29;
        } else if (layout === "collage") {
          const oval = ((x - .36) / .32) ** 2 + ((y - .59) / .38) ** 2 < 1;
          const diagonal = Math.abs(y - .16 - x * .63) < .11;
          tone = diagonal ? edition.ink : oval ? edition.paper : edition.image;
          value += Math.sin(x * 36 + y * 24) * 4;
        } else if (layout === "periodical") {
          tone = x > .59 ? edition.ink : y < .45 + x * .36 ? edition.image : edition.paper;
          value += x < .57 && (column + row) % 9 === 0 ? 8 : 0;
        } else {
          tone = y > .52 ? edition.paper : x > .62 ? edition.ink : edition.image;
          value += (row % 7 === 0 ? -11 : 0);
        }
        putColor(pixelOffset(tile, column, row), tone, value);
      }
    }
  }

  for (const [index, edition] of editions.entries()) {
    const spine = index * 2;
    const cover = spine + 1;
    for (const tile of [spine, cover]) {
      rect(tile, 0, 0, 64, 96, edition.paper);
      roughness(tile, edition.binding === "cloth" ? 241 : edition.binding === "journal" ? 147 : 188);
    }

    if (index % 3 === 0) rect(spine, 0, 66, 64, 20, edition.image);
    if (index % 3 === 1) rect(spine, 6, 8, 52, 11, edition.ink);
    title(spine, edition.title, 17, 19, edition.ink, index % 3 === 0 ? 1.6 : 2, true);
    rect(spine, 6, 12, 52, 4, edition.image);
    rect(spine, 7, 89, 50, 3, edition.image);
    rect(spine, 22, 5, 20, 2, edition.ink);

    plate(cover, edition, index);
    title(cover, edition.title, 6, 80, edition.ink, index % 3 === 1 ? 1.55 : 1.25);
    rect(cover, 6, 22, 36 + index % 11, 2, edition.ink);
    rect(cover, 6, 17, 24 + index % 16, 1, edition.ink);
    rect(cover, 6, 12, 19, 1, edition.ink);
    rect(cover, 49, 10, 8, 8, edition.ink);
    rect(cover, 51, 12, 4, 4, edition.image);
  }
  roughness(satinTile, 157);
  roughness(brushedTile, 205);
  return { color, finish };
}

let editorialAtlas: ReturnType<typeof buildEditorialAtlas> | undefined;

export function createBookstoreEditorialMaterial(): THREE.MeshStandardMaterial {
  // Texture objects are owned and disposed by one subject instance. The
  // deterministic, immutable pixel bytes are reused across those instances.
  const { color, finish } = editorialAtlas ??= buildEditorialAtlas();
  const texture = (bytes: Uint8Array, name: string) => {
    const map = new THREE.DataTexture(bytes, atlasWidth, atlasHeight, THREE.RGBAFormat);
    map.name = name;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
  };
  const map = texture(color, "bookstore-original-editorial-atlas");
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map, roughnessMap: texture(finish, "bookstore-editorial-finish-atlas"),
    vertexColors: true, roughness: 0.99,
  });
}

type MmSize = Readonly<{ width: number; height: number; depth: number }>;
type Region = Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number; maxY: number }>;
type PlacementObject = Readonly<{
  kind: "upright" | "leaning" | "stacked" | "face-out" | "easel" | "bookend" | "archive" | "sculpture";
  family?: PublicationFamily;
  edition?: number;
  supportId?: number;
  bracesId?: number;
  tiltRad?: number;
}>;

type Compartment = Readonly<{
  profile: BookstoreProfileId;
  bay: number;
  row: number;
  lane: string;
  region: Region;
  supportYmm: number;
  mode: BookstoreCompartmentStyle["mode"];
  density: BookstoreCompartmentStyle["density"];
}>;

type AddObject = (object: PlacementObject, parts: THREE.BufferGeometry[]) => number;

/** The observer sees individual, transformed geometries before batching and disposal. */
export type BookstorePlacementObserver = (
  placement: PlacementObject & { id: number; compartment: Compartment },
  parts: readonly THREE.BufferGeometry[],
) => void;

function finishPart(
  source: THREE.BufferGeometry,
  tone: THREE.ColorRepresentation,
  artwork: Readonly<Record<number, number>> = {},
  unprintedTile: number = whiteTile,
): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  if (geometry !== source) source.dispose();
  const uv = geometry.getAttribute("uv");
  const color = new THREE.Color(tone);
  const colors = new Float32Array(uv.count * 3);

  const paint = (start: number, count: number, tile?: number) => {
    const texel = tile ?? unprintedTile;
    const x = (texel % atlasColumns) * tileWidth;
    const y = Math.floor(texel / atlasColumns) * tileHeight;
    for (let index = start; index < start + count; index += 1) {
      const u = tile === undefined ? 0.5 : uv.getX(index);
      const v = tile === undefined ? 0.5 : uv.getY(index);
      uv.setXY(index, (x + 4 + u * (tileWidth - 8)) / atlasWidth,
        (y + 4 + v * (tileHeight - 8)) / atlasHeight);
      if (tile === undefined) color.toArray(colors, index * 3);
      else colors.fill(1, index * 3, index * 3 + 3);
    }
  };
  if (geometry.groups.length === 0 || Object.keys(artwork).length === 0) paint(0, uv.count);
  else geometry.groups.forEach(({ start, count, materialIndex }) => paint(start, count, artwork[materialIndex ?? -1]));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function box(width: number, height: number, depth: number): THREE.BoxGeometry {
  return new THREE.BoxGeometry(toWorld(width), toWorld(height), toWorld(depth));
}

function place(parts: THREE.BufferGeometry[], geometry: THREE.BufferGeometry, x: number, y: number, z: number) {
  parts.push(geometry.translate(toWorld(x), toWorld(y), toWorld(z)));
}

function makeBook({ width, height, depth }: MmSize, index: number): THREE.BufferGeometry[] {
  const edition = editions[index];
  const cloth = edition.binding === "cloth";
  const board = cloth ? 3 : edition.binding === "paper" ? 1.5 : 0.8;
  const spineDepth = cloth ? 7 : 3.2;
  const endMargin = cloth ? 2.4 : 0.9;
  const parts: THREE.BufferGeometry[] = [];
  const coverDepth = depth - spineDepth;
  // Covers and the paper block meet the spine. The fore-edge is visibly inset.
  place(parts, finishPart(box(board, height, coverDepth), edition.paper, { 0: index * 2 + 1 }),
    (width - board) / 2, 0, spineDepth / 2);
  place(parts, finishPart(box(board, height, coverDepth), edition.paper),
    -(width - board) / 2, 0, spineDepth / 2);
  place(parts, finishPart(box(width - 2 * board, height - 2 * endMargin, coverDepth - endMargin), 0xe6decb),
    0, 0, (spineDepth - endMargin) / 2);

  const spine = new THREE.BoxGeometry(toWorld(width), toWorld(height), toWorld(spineDepth), cloth ? 4 : 1, 1, 1);
  if (cloth) {
    const positions = spine.getAttribute("position");
    // Recess the shoulders while keeping the frontmost point within the designed footprint.
    for (let i = 0; i < positions.count; i += 1) {
      if (positions.getZ(i) < 0) {
        const ratio = positions.getX(i) / toWorld(width / 2);
        positions.setZ(i, positions.getZ(i) + toWorld(1.8) * ratio * ratio);
      }
    }
    spine.computeVertexNormals();
  }
  place(parts, finishPart(spine, edition.paper, { 5: index * 2 }), 0, 0, (spineDepth - depth) / 2);
  return parts;
}

/** The same assembled book and UVs, laid flat on a browsing table. */
export function makeBookstoreDisplayBook(
  width: number, depth: number, thickness: number, edition: number,
): THREE.BufferGeometry {
  const parts = makeBook({ width: thickness, height: width, depth }, edition);
  const book = mergeGeometries(parts)!;
  parts.forEach((part) => part.dispose());
  return book.rotateZ(Math.PI / 2).translate(0, toWorld(thickness / 2), 0);
}


type PublicationFormat = {
  editions: readonly number[];
  thickness: readonly [number, number];
  height: readonly [number, number];
  aspect: readonly [number, number];
};

const formats: Readonly<Record<PublicationFamily, PublicationFormat>> = {
  art: { editions: [0, 1, 3, 8, 10, 12], thickness: [27, 52], height: [232, 347], aspect: [0.69, 0.86] },
  design: { editions: [0, 2, 3, 7, 9, 11], thickness: [17, 39], height: [207, 327], aspect: [0.66, 0.83] },
  photography: { editions: [1, 5, 7, 9, 10, 13], thickness: [28, 54], height: [250, 355], aspect: [0.74, 0.91] },
  journal: { editions: [4, 6, 11, 13], thickness: [9, 19], height: [235, 313], aspect: [0.68, 0.78] },
  catalogue: { editions: [2, 4, 6, 9, 12, 13], thickness: [14, 29], height: [186, 306], aspect: [0.62, 0.81] },
};

type Shelf = {
  add: AddObject;
  rng: SceneRandomStream;
  y: number;
  height: number;
  frontMin: number;
};

function putUprights(
  { add, rng, y, height, frontMin }: Shelf, from: number, to: number,
  family: PublicationFamily, mainFamily: PublicationFamily, withSupport: boolean,
) {
  const bookHeight = Math.min(height, rng.nextInt(...formats[family].height));
  const rowFront = frontMin + rng.nextInt(0, 16);
  const support = withSupport && to - from >= 280 ? rng.pick(["leaning", "bookend", null] as const) : null;
  const runEnd = to - (support === "leaning" ? 72 : support === "bookend" ? 45 : 0);
  let edge = from;
  let last: { id: number; right: number; high: number; front: number; depth: number } | undefined;
  const seriesEdition = rng.pick(formats[family].editions);

  while (runEnd - edge >= 11) {
    const localFamily = rng.nextFloat() < 0.85 ? family : mainFamily;
    const format = formats[localFamily];
    const edition = family === "journal" && localFamily === family && rng.nextFloat() < 0.73
      ? seriesEdition : rng.pick(format.editions);
    const width = Math.min(runEnd - edge, rng.nextInt(...format.thickness));
    const high = Math.min(height, bookHeight + (family === "journal" ? rng.nextInt(-10, 10) : rng.nextInt(-36, 41)));
    const depth = Math.min(273, Math.round(high * rng.nextRange(...format.aspect)));
    const front = rowFront + rng.nextInt(0, 14);
    const parts: THREE.BufferGeometry[] = [];
    for (const part of makeBook({ width, height: high, depth }, edition)) {
      place(parts, part, edge + width / 2, y + high / 2, front + depth / 2);
    }
    const id = add({ kind: "upright", family: localFamily, edition }, parts);
    last = { id, right: edge + width, high, front, depth };
    edge += width + rng.nextInt(1, 5);
  }

  if (!last || !support) return;
  const front = last.front + 4;
  if (support === "bookend") {
    const base: THREE.BufferGeometry[] = [];
    place(base, finishPart(box(40, 4, 112), 0x52514a), last.right + 20, y + 2, front + 59);
    place(base, finishPart(box(4, 108, 112), 0x52514a), last.right + 2, y + 58, front + 59);
    add({ kind: "bookend", bracesId: last.id }, base);
    return;
  }

  // The top-left corner bears against the previous book and the lower edge
  // rests on the deck. Their covers share a depth interval.
  const tiltRad = 0.14;
  const high = last.high - 24;
  const width = rng.nextInt(19, 27);
  const depth = last.depth - 12;
  const edition = rng.pick(formats[family].editions);
  const centerX = last.right + (high * Math.sin(tiltRad) + width * Math.cos(tiltRad)) / 2;
  const centerY = y + (high * Math.cos(tiltRad) + width * Math.sin(tiltRad)) / 2;
  const parts: THREE.BufferGeometry[] = [];
  for (const part of makeBook({ width, height: high, depth }, edition)) {
    place(parts, part.rotateZ(tiltRad), centerX, centerY, front + depth / 2);
  }
  add({ kind: "leaning", family, edition, supportId: last.id, tiltRad }, parts);
}

function putStack(
  { add, rng, y, frontMin }: Shelf, x: number, width: number, family: PublicationFamily, count: number,
) {
  const baseWidth = width - 10;
  const front = frontMin + rng.nextInt(2, 24);
  const format = formats[family];
  const series = rng.pick(format.editions);
  const baseDepth = Math.min(276, Math.round(baseWidth * rng.nextRange(0.82, 0.98)));
  let supportId: number | undefined;
  let depth = baseDepth;
  let bookWidth = baseWidth;
  for (let index = 0; index < count; index += 1) {
    const edition = family === "journal" && rng.nextFloat() < 0.82 ? series : rng.pick(format.editions);
    const thick = rng.nextInt(...format.thickness);
    const offset = index === 0 ? 0 : rng.nextInt(-4, 4);
    const parts: THREE.BufferGeometry[] = [];
    for (const part of makeBook({ width: thick, height: bookWidth, depth }, edition)) {
      place(parts, part.rotateZ(Math.PI / 2), x + offset, y + thick / 2, front + baseDepth / 2);
    }
    supportId = add({ kind: "stacked", family, edition, supportId }, parts);
    y += thick;
    bookWidth -= rng.nextInt(3, 7);
    depth -= rng.nextInt(2, 5);
  }
}

function putFaceOut({ add, rng, y, height, frontMin }: Shelf, x: number, laneWidth: number, family: PublicationFamily) {
  const format = formats[family];
  const high = Math.min(height - 11, rng.nextInt(...format.height));
  const width = Math.min(laneWidth - 6, Math.round(high * rng.nextRange(...format.aspect)));
  const thick = rng.nextInt(...format.thickness);
  const angle = 0.17;
  const front = frontMin + 2;
  const elevation = (high * Math.cos(angle) + thick * Math.sin(angle)) / 2;
  const centerZ = front + (high * Math.sin(angle) + thick * Math.cos(angle)) / 2;
  const edition = rng.pick(format.editions);
  const parts: THREE.BufferGeometry[] = [];
  for (const part of makeBook({ width: thick, height: high, depth: width }, edition)) {
    place(parts, part.rotateY(Math.PI / 2).rotateX(angle), x, y + elevation, centerZ);
  }
  const book = add({ kind: "face-out", family, edition, tiltRad: angle }, parts);

  // The front edge of the easel follows the plane of the back cover.
  const rearFoot = centerZ - high * Math.sin(angle) / 2 + thick * Math.cos(angle) / 2;
  const braceHeight = high * 0.52;
  const brace = new THREE.Shape();
  brace.moveTo(0, 0);
  brace.lineTo(-toWorld(braceHeight * Math.tan(angle)), toWorld(braceHeight));
  brace.lineTo(-toWorld(84), 0);
  brace.closePath();
  const stand = new THREE.ExtrudeGeometry(brace, { depth: toWorld(15), bevelEnabled: false });
  const standParts: THREE.BufferGeometry[] = [];
  place(standParts, finishPart(stand.rotateY(Math.PI / 2), 0x4d4944), x - 7.5, y, rearFoot);
  add({ kind: "easel", bracesId: book }, standParts);
}

function putArchiveBox(parts: THREE.BufferGeometry[], rng: SceneRandomStream, x: number, y: number, width: number) {
  const height = rng.nextInt(132, 212);
  const depth = 231;
  const z = 171;
  const tone = rng.pick([0xa5a092, 0xc6baab, 0x777972, 0xb4a393]);
  place(parts, finishPart(box(width - 4, height - 13, depth - 4), tone), x, y + (height - 13) / 2, z);
  place(parts, finishPart(box(width, 13, depth), tone), x, y + height - 6.5, z);
  // Flush front label holder, clear of the lifted lid.
  const face = z - (depth - 4) / 2;
  place(parts, finishPart(box(36, 12, 1), 0x464440), x, y + height - 41, face - 0.5);
  place(parts, finishPart(box(26, 5, 1), 0xc9c3b5), x, y + height - 41, face - 1.5);
}

function putPottery(parts: THREE.BufferGeometry[], rng: SceneRandomStream, x: number, y: number) {
  const bowl = rng.nextFloat() < 0.48;
  const radius = bowl ? rng.nextInt(54, 75) : rng.nextInt(47, 62);
  const height = bowl ? rng.nextInt(55, 85) : rng.nextInt(141, 209);
  const profile = bowl
    ? [[0, 0], [0.50, 0], [0.53, 0.09], [0.74, 0.33], [0.92, 0.68], [1, 0.96], [0.97, 1],
      [0.88, 0.96], [0.77, 0.54], [0.54, 0.23], [0.29, 0.15], [0, 0.15]]
    : [[0, 0], [0.59, 0], [0.63, 0.05], [0.81, 0.17], [0.98, 0.37], [1, 0.52], [0.9, 0.64],
      [0.63, 0.76], [0.47, 0.84], [0.44, 0.93], [0.52, 0.99], [0.47, 1], [0.36, 0.97],
      [0.36, 0.87], [0.49, 0.77], [0.74, 0.64], [0.85, 0.48], [0.70, 0.26], [0.44, 0.13], [0, 0.13]];
  const geometry = new THREE.LatheGeometry(profile.map(([r, h]) =>
    new THREE.Vector2(toWorld(radius * r), toWorld(height * h))), 20);
  const tone = rng.pick([0xd7c8aa, 0x9e664f, 0xb9b4a4, 0x808779]);
  place(parts, finishPart(geometry, tone, {}, bowl ? satinTile : brushedTile), x, y, radius + 60);
}

function putSculpture(parts: THREE.BufferGeometry[], rng: SceneRandomStream, x: number, y: number) {
  if (rng.nextFloat() < 0.68) {
    putPottery(parts, rng, x, y);
    return;
  }

  const radius = rng.nextInt(32, 45);
  const rim = rng.nextInt(12, 17);
  const foot = 13;
  const tone = rng.pick([0xbca68b, 0x7e7c72, 0xd8cab0]);
  const torus = new THREE.TorusGeometry(toWorld(radius), toWorld(rim), 10, 24);
  const center = y + foot + radius + rim;
  place(parts, finishPart(torus, tone, {}, brushedTile), x, center, 110);
  place(parts, finishPart(box(radius * 1.7, foot, rim * 2.7), tone), x, y + foot / 2, 110);
}

function renderCompartment(
  parent: THREE.Group, material: THREE.Material, rng: SceneRandomStream,
  compartment: Compartment, style: BookstoreCompartmentStyle, observe?: BookstorePlacementObserver,
) {
  const { bay, row, lane, mode, density, region, supportYmm } = compartment;
  const { minX, maxX, maxY } = region;
  const span = maxX - minX;
  const { family, mainFamily, featureFirst } = style;
  const parts: THREE.BufferGeometry[] = [];
  let count = 0;
  const add: AddObject = (object, objectParts) => {
    const id = count++;
    observe?.({ ...object, id, compartment }, objectParts);
    parts.push(...objectParts);
    return id;
  };
  const shelf = { add, rng, y: supportYmm, height: maxY - supportYmm, frontMin: lane ? 72 : 47 };
  const xAt = (fraction: number) => featureFirst ? minX + fraction * span : maxX - fraction * span;
  const upright = (from: number, to: number, support = false, type = family) => {
    const a = xAt(from);
    const b = xAt(to);
    putUprights(shelf, Math.min(a, b), Math.max(a, b), type, mainFamily, support);
  };
  const stack = (from: number, to: number, type = family, copies = rng.nextInt(2, 4)) => {
    putStack(shelf, xAt((from + to) / 2), (to - from) * span, type, copies);
  };

  switch (mode) {
    case "library": {
      const range = density === "dense" ? rng.nextRange(0.86, 0.96)
        : density === "medium" ? rng.nextRange(0.59, 0.70) : rng.nextRange(0.35, 0.43);
      upright(0.022, range, !lane && density === "dense");
      break;
    }
    case "editions":
      stack(0.032, density === "dense" ? 0.36 : 0.35);
      upright(density === "dense" ? 0.405 : 0.44, density === "dense" ? 0.963 : 0.84);
      break;
    case "face-out": {
      // Give the large feature enough room to read from an oblique viewpoint.
      putFaceOut(shelf, xAt(density === "sparse" ? 0.42 : 0.205), span * 0.36, family);
      if (density === "medium") upright(0.425, 0.86, false, mainFamily);
      break;
    }
    case "periodicals":
      if (density === "dense") {
        stack(0.03, 0.34, "journal", rng.nextInt(4, 7));
        stack(0.39, 0.70, "journal", rng.nextInt(5, 8));
        upright(0.735, 0.97, false, family);
      } else {
        stack(0.09, 0.44, "journal", rng.nextInt(5, 7));
        stack(0.52, 0.88, "journal", rng.nextInt(4, 8));
      }
      break;
    case "archive": {
      const boxParts: THREE.BufferGeometry[] = [];
      putArchiveBox(boxParts, rng, xAt(0.16), supportYmm, span * 0.25);
      add({ kind: "archive" }, boxParts);
      const secondBoxParts: THREE.BufferGeometry[] = [];
      putArchiveBox(secondBoxParts, rng, xAt(0.425), supportYmm, span * 0.25);
      add({ kind: "archive" }, secondBoxParts);
      if (row === 0) stack(0.60, 0.85, "catalogue", rng.nextInt(2, 4));
      else upright(0.60, 0.85, false, "catalogue");
      break;
    }
    case "objects": {
      const sculptureParts: THREE.BufferGeometry[] = [];
      putSculpture(sculptureParts, rng, xAt(0.66), supportYmm);
      add({ kind: "sculpture" }, sculptureParts);
      upright(0.043, 0.47, false, mainFamily);
      break;
    }
  }

  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  if (!geometry) return;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `bookstore-contents-${bay}-${row}${lane}`;
  mesh.userData.bookstoreContents = { ...compartment, parts: parts.length };
  parent.add(mesh);
}

/** Build an appearance layer using its own streams alongside the historical V1/V2 prop plans. */
export function addBookstoreContents(
  parent: THREE.Group, presentation: ShelfSwingPresentation, descriptor?: SceneVariationDescriptor,
  observe?: BookstorePlacementObserver,
  material = createBookstoreEditorialMaterial(),
) {
  const composition = createBookstoreComposition(descriptor);
  const { bayWidth, shelfTops, zones } = getBookstoreLibrary(presentation);
  const halfUsableBay = bayWidth / 2 - librarySteelMm / 2 - 11;
  composition.rows.forEach((styles, row) => {
    for (let bay = 0; bay < libraryBayCount; bay += 1) {
      const center = (bay - (libraryBayCount - 1) / 2) * bayWidth;
      const style = styles[bay];
      const common = { minZ: 36, maxZ: libraryDepthMm - librarySteelMm,
        maxY: shelfTops[row + 1] - libraryBoardMm - 8 };
      const render = (minX: number, maxX: number, lane = "") => {
        renderCompartment(parent, material, composition.localStream(row, bay, lane), {
          profile: composition.id, bay, row, region: { ...common, minX, maxX }, lane,
          supportYmm: shelfTops[row], mode: lane ? "library" : style.mode,
          density: lane ? "dense" : style.density,
        }, style, observe);
      };
      // Leave the complete chart and historical prop run open in the central lane.
      if (row <= 1 && zones.has(bay)) {
        render(center - halfUsableBay, center - 235, "-left");
        render(center + 235, center + halfUsableBay, "-right");
      } else {
        render(center - halfUsableBay, center + halfUsableBay);
      }
    }
  });
}
