import * as THREE from "three";
import { toWorld } from "../rttUtils";
import { paperEdges } from "./TableTiltFinishes";

const editions = {
  field: { tile: 0, title: "FIELD", stock: 0xe6d7b9, ink: 0x20392e, accent: 0x879576 },
  method: { tile: 1, title: "METHOD", stock: 0xb65d42, ink: 0x32251f, accent: 0xf2d5a3 },
  volumes: { tile: 2, title: "VOLUMES", stock: 0x3e4a45, ink: 0xf3e5c8, accent: 0xc79a6b },
  light: { tile: 3, title: "LIGHT", stock: 0xd8dbe0, ink: 0x263941, accent: 0x728f9b },
  contact: { tile: 4, title: "CONTACT", stock: 0xe7ddc9, ink: 0x332d28, accent: 0x9c775e },
  shore: { tile: 5, title: "SHORE", stock: 0xd2c6af, ink: 0x313a36, accent: 0x888a80 },
  botany: { tile: 6, title: "BOTANY", stock: 0xe6d7b9, ink: 0x4e4a2f, accent: 0x96916d },
  forms: { tile: 7, title: "FORMS", stock: 0xdacbb9, ink: 0x47372e, accent: 0xb7815d },
} as const;

export type StudioArtwork = keyof typeof editions;

const glyphs: Record<string, readonly number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 14],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 25, 21, 19, 19, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  Y: [17, 17, 10, 4, 4, 4, 4],
};

const tileSize = 128;
const atlasSize = tileSize * 4;
const clothTile = 13;
const coatedStockTile = 14;
const whiteTile = 15;
const spineOffset = 8;
const inset = 4;
let atlasPixels: Uint8Array<ArrayBuffer> | undefined;
let atlasRoughness: Uint8Array<ArrayBuffer> | undefined;

function createAtlasPixels(): Uint8Array<ArrayBuffer> {
  const pixels = new Uint8Array(atlasSize * atlasSize * 4).fill(255);
  const set = (tile: number, x: number, y: number, color: number, grain = 0) => {
    const col = tile % 4 * tileSize + x;
    const row = Math.floor(tile / 4) * tileSize + tileSize - 1 - y;
    const offset = (row * atlasSize + col) * 4;
    for (const [channel, shift] of [16, 8, 0].entries()) {
      pixels[offset + channel] = THREE.MathUtils.clamp(((color >> shift) & 255) + grain, 0, 255);
    }
  };
  const rect = (tile: number, x: number, y: number, width: number, height: number, color: number) => {
    for (let row = y; row < y + height; row++) {
      for (let column = x; column < x + width; column++) set(tile, column, row, color);
    }
  };
  const label = (tile: number, text: string, x: number, y: number, color: number, scale: number) => {
    [...text].forEach((letter, index) => glyphs[letter].forEach((bits, row) => {
      for (let column = 0; column < 5; column++) {
        if (bits & (1 << (4 - column))) {
          rect(tile, x + (column + index * 6) * scale, y + row * scale, scale, scale, color);
        }
      }
    }));
  };

  for (const [style, edition] of Object.entries(editions)) {
    const { tile, title, stock, ink, accent } = edition;
    rect(tile, 0, 0, tileSize, tileSize, stock);
    const artwork = tile >= 5;
    const [left, top, width, height] = artwork ? [10, 10, 108, 108] : [12, 36, 104, 70];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const v = y / height;
        const texture = ((x * 29 ^ y * 73 ^ tile * 67) & 15) - 7;
        let color: number = accent;
        if (style === "shore" || style === "field") {
          const ridge = 0.38 + 0.12 * Math.sin(u * 8 + tile) + 0.045 * Math.sin(u * 22);
          const bank = 0.71 + 0.12 * Math.cos(u * 5);
          color = v < ridge ? stock : v > bank ? ink : accent;
        } else if (style === "contact") {
          const cellX = u * 3 % 1;
          const cellY = v * 2 % 1;
          const pad = cellX < 0.06 || cellX > 0.93 || cellY < 0.08 || cellY > 0.9;
          const cut = cellY > 0.4 + 0.21 * Math.sin(u * 35);
          color = pad ? stock : cut ? ink : accent;
        } else if (style === "botany") {
          const stemX = 0.51 + (0.7 - v) * 0.15 + 0.045 * Math.sin(v * 10);
          const stem = v > 0.15 && v < 0.95 && Math.abs(u - stemX) < 0.012;
          let leaf = false;
          for (let k = 0; k < 7; k++) {
            const yy = 0.26 + k * 0.083;
            const sign = k % 2 ? 1 : -1;
            const xx = 0.51 + (0.7 - yy) * 0.15 + sign * 0.09;
            const a = (u - xx) * sign;
            const b = v - yy;
            if (((a - b) / 0.111) ** 2 + ((a + b) / 0.043) ** 2 < 1) leaf = true;
          }
          color = stem ? ink : leaf ? accent : stock;
        } else if (style === "method" || style === "light") {
          const offset = style === "light" ? 0.34 : 0.6;
          const shape = ((u - offset) / 0.3) ** 2 + ((v - 0.42) / 0.35) ** 2 < 1;
          const line = Math.abs(u * 0.42 + v - 0.75) < 0.07;
          color = line ? accent : shape ? ink : stock;
        } else {
          const arch = ((u - 0.43) / 0.26) ** 2 + ((v - 0.53) / 0.43) ** 2 < 1;
          const bowl = v > 0.58 && ((u - 0.67) / 0.27) ** 2 + ((v - 0.58) / 0.25) ** 2 < 1;
          color = bowl ? accent : arch ? ink : stock;
        }
        set(tile, x + left, y + top, color, texture);
      }
    }
    if (!artwork) {
      label(tile, title, 12, 14, ink, 2);
      rect(tile, 12, 30, 104, 2, ink);
      rect(tile, 12, 111, 46, 2, ink);
      rect(tile, 12, 116, 26, 2, ink);
      rect(tile, 100, 111, 16, 8, ink);
      const spine = tile + spineOffset;
      rect(spine, 0, 0, tileSize, tileSize, stock);
      rect(spine, 12, 18, 104, 13, accent);
      label(spine, title, 12, 51, ink, 2);
      rect(spine, 14, 97, 100, 5, ink);
    }
  }
  return pixels;
}

const roughnessTileSize = 32;
const roughnessAtlasSize = roughnessTileSize * 4;

function createEditorialRoughnessPixels(): Uint8Array<ArrayBuffer> {
  // Matte clothbound editions, coated proofs and page stock have their own
  // finish while using the same authored RGB art and UV layout.
  const stockValues = [
    236, 222, 232, 212, 183, 207, 242, 236,
    242, 226, 237, 212, 215, 243, 196, 250,
  ];
  const pixels = new Uint8Array(roughnessAtlasSize * roughnessAtlasSize * 4);
  for (let y = 0; y < roughnessAtlasSize; y++) {
    for (let x = 0; x < roughnessAtlasSize; x++) {
      const tile = Math.floor(y / roughnessTileSize) * 4 + Math.floor(x / roughnessTileSize);
      const cloth = tile === 0 || tile === 2 || tile === 8 || tile === 10 || tile === clothTile;
      const tooth = cloth ? ((x % 4 === 0 ? -3 : 2) + (y % 4 === 0 ? -3 : 2)) : 0;
      const roughness = stockValues[tile] + tooth;
      pixels.set([roughness, roughness, roughness, 255], (y * roughnessAtlasSize + x) * 4);
    }
  }
  return pixels;
}

export function createStudioEditorialMaterial(): THREE.MeshStandardMaterial {
  // Each subject owns its own texture wrapper and material. Only the immutable
  // authored pixels are reused across mounts.
  const map = new THREE.DataTexture(atlasPixels ??= createAtlasPixels(), atlasSize, atlasSize);
  map.name = "table-tilt-original-studio-editorial-atlas";
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const roughnessMap = new THREE.DataTexture(
    atlasRoughness ??= createEditorialRoughnessPixels(), roughnessAtlasSize, roughnessAtlasSize,
  );
  roughnessMap.name = "table-tilt-editorial-stock-roughness";
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.generateMipmaps = true;
  roughnessMap.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughnessMap, roughness: 0.93, vertexColors: true });
}

function tileUv(uv: THREE.BufferAttribute, index: number, tile: number, u: number, v: number) {
  const usable = tileSize - 2 * inset;
  uv.setXY(index,
    (tile % 4 * tileSize + inset + u * usable) / atlasSize,
    (Math.floor(tile / 4) * tileSize + inset + v * usable) / atlasSize,
  );
}

export function createStudioPrintGeometry(
  widthMm: number, heightMm: number, artwork: StudioArtwork, stockMm: number,
): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(toWorld(widthMm), toWorld(heightMm), toWorld(stockMm));
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  const normals = geometry.attributes.normal;
  const color = new Float32Array(uv.count * 3);
  const paper = new THREE.Color("#e8dbc0");
  for (let index = 0; index < uv.count; index++) {
    if (normals.getZ(index) > 0.5) {
      tileUv(uv, index, editions[artwork].tile, uv.getX(index), uv.getY(index));
      color.set([1, 1, 1], index * 3);
    } else {
      tileUv(uv, index, whiteTile, 0.5, 0.5);
      color.set([paper.r, paper.g, paper.b], index * 3);
    }
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  return geometry;
}

export function createStudioPublication(
  editorial: THREE.MeshStandardMaterial,
  artwork: StudioArtwork,
  widthMm: number,
  depthMm: number,
  thicknessMm: number,
  binding: "hardback" | "softcover" = "hardback",
): THREE.Group {
  const group = new THREE.Group();
  group.name = `table-tilt-publication-${artwork}`;
  const edition = editions[artwork];
  const cover = binding === "hardback" ? 3.4 : 1.35;
  const overhang = binding === "hardback" ? 4 : 1.1;
  const paper = new THREE.Color("#e4d7bb");
  const stock = new THREE.Color(edition.stock);
  const width = toWorld(widthMm);
  const depth = toWorld(depthMm);

  function addPart(
    name: string,
    geometry: THREE.BufferGeometry,
    y: number,
    x: number,
    selectedTile: number | undefined,
    face: "top" | "spine" | "plain",
    tint: THREE.Color,
    unprintedTile = whiteTile,
  ) {
    const uv = geometry.attributes.uv as THREE.BufferAttribute;
    const normal = geometry.attributes.normal;
    const positions = geometry.attributes.position;
    const previousColor = geometry.getAttribute("color");
    const colors = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) {
      const printed = selectedTile !== undefined &&
        ((face === "top" && normal.getY(i) > 0.5) || (face === "spine" && normal.getX(i) < -0.5));
      const shade = printed ? 1 : previousColor?.getX(i) ?? 1;
      colors.set(printed ? [1, 1, 1] : [tint.r * shade, tint.g * shade, tint.b * shade], i * 3);
      const atlasU = face === "spine" ? positions.getZ(i) / depth + 0.5 : uv.getX(i);
      tileUv(uv, i, printed ? selectedTile : unprintedTile, printed ? atlasU : 0.5, printed ? uv.getY(i) : 0.5);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const part = new THREE.Mesh(geometry, editorial);
    part.name = name;
    part.position.set(toWorld(x), toWorld(y), 0);
    group.add(part);
  }

  const pageHeight = thicknessMm - 2 * cover;
  const pageWidth = widthMm - 2 * overhang - 3;
  const coverGeometry = () => new THREE.BoxGeometry(width, toWorld(cover), depth);
  const bindingStock = binding === "hardback" ? clothTile : coatedStockTile;
  addPart("back-cover", coverGeometry(), cover / 2, 0, undefined, "plain", stock, bindingStock);
  addPart("page-block", paperEdges(pageWidth, pageHeight, depthMm - 2 * overhang, 10),
    thicknessMm / 2, 1.5, undefined, "plain", paper);
  addPart("front-cover", coverGeometry(), thicknessMm - cover / 2, 0, edition.tile, "top", stock, bindingStock);
  const spineWidth = overhang + 3;
  const spineTile = edition.tile <= 4 ? edition.tile + spineOffset : undefined;
  addPart("bound-spine", new THREE.BoxGeometry(toWorld(spineWidth), toWorld(pageHeight), depth),
    thicknessMm / 2, (spineWidth - widthMm) / 2, spineTile, "spine", stock, bindingStock);

  return group;
}
