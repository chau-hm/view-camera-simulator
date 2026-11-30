import * as THREE from "three";
import type { TableTiltMaterialVariations, TableTiltSurfaceVariation } from "../../scenes/tableTiltMaterialVariation";
import type { SceneVariationDescriptor } from "../../types/sceneVariation";
import { toWorld } from "../rttUtils";

type TimberRecipe = Omit<TableTiltSurfaceVariation, "variationSeed"> & { variationSeed?: number };
type Page = Readonly<{ x: number; y: number; width: number; height: number }>;

const size = 512;
const plankFace = { x: 0, y: 0, width: 384, height: 432 };
const endGrain = { x: 0, y: 448, width: 384, height: 64 };
const longEdge = { x: 400, y: 0, width: 112, height: 432 };
const defaultTimber: TimberRecipe = {
  color: "#c09264",
  repeat: [2, 4],
  roughness: 0.80,
  normalStrength: 0.14,
};

const unit = (value: number) => THREE.MathUtils.clamp(value, 0, 1);
const byte = (value: number) => THREE.MathUtils.clamp(Math.round(value), 0, 255);
const turn = 2 * Math.PI;

function timberNoise(x: number, y: number, seed: number): number {
  let bits = Math.imul(x ^ seed, 0x21f0aaad) + Math.imul(y ^ seed, 0x735a2d97);
  bits = Math.imul(bits ^ (bits >>> 15), 0x9e3779b1);
  return ((bits ^ (bits >>> 13)) >>> 0) / 0xffffffff;
}

function atlasTexture(data: Uint8Array, resolution: number, colorSpace: string, name: string) {
  const map = new THREE.DataTexture(data, resolution, resolution);
  map.name = name;
  map.colorSpace = colorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

type TimberPixels = { albedo: Uint8Array; roughness: Uint8Array; normals: Uint8Array };

function makeTimberPixels(recipe: TimberRecipe, plankCount: number): TimberPixels {
  const seed = recipe.variationSeed ?? 19937;
  const boards = Array.from({ length: plankCount + 1 }, (_, board) => ({
    tone: (timberNoise(board, 0, seed) - 0.5) * 16,
    phase: timberNoise(board, 1, seed) * turn,
    slope: (timberNoise(board, 2, seed) - 0.5) * 0.28,
    knotX: 0.22 + timberNoise(board, 3, seed) * 0.56,
    knotY: 0.08 + timberNoise(board, 4, seed) * 0.84,
    knotStrength: 0.18 + timberNoise(board, 5, seed) ** 2 * 0.82,
  }));
  const acrossGrain = 15 + 2.6 * recipe.repeat[1];
  const alongGrain = recipe.repeat[0] * 1.4;
  const base = new THREE.Color(recipe.color).convertLinearToSRGB()
    .lerp(new THREE.Color("#ad875e").convertLinearToSRGB(), 0.15);
  const albedo = new Uint8Array(size * size * 4);
  const relief = new Float32Array(size * size);

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      // Extend each page into the gutter to keep coarse mips from picking up
      // contrasting pixels from an adjoining face of the slab.
      const isSide = col >= 392;
      const isCut = !isSide && row >= 440;
      const page = isSide ? longEdge : isCut ? endGrain : plankFace;
      const u = unit((col - page.x) / (page.width - 1));
      const v = unit((row - page.y) / (page.height - 1));
      const boardPosition = Math.min(u * plankCount, plankCount - 0.0001);
      const boardIndex = Math.floor(boardPosition);
      const board = boards[isSide ? plankCount : boardIndex];
      const x = isSide ? 0.34 + u * 0.33 : boardPosition - boardIndex;
      const noise = timberNoise(col, row, seed) - 0.5;
      let grain: number;

      if (isCut) {
        const rings = Math.hypot(x - board.knotX * 1.7, 0.66 + (1 - v) * 0.38);
        grain = 5.4 * Math.sin(turn * rings * 15 + board.phase);
      } else {
        const dx = x - board.knotX;
        const dy = v - board.knotY;
        const distance = dx * dx * 39 + dy * dy * 255;
        const knot = Math.exp(-distance) * board.knotStrength;
        const drift = 0.028 * Math.sin(v * alongGrain + board.phase) +
          0.014 * Math.sin(v * 19 + board.phase * 0.6);
        const growth = (x + drift + v * board.slope + knot * dx * 0.81) * acrossGrain;
        const darkVein = Math.max(0, Math.sin(turn * growth + board.phase)) ** 5;
        const pores = Math.sin(turn * (growth * 1.83 + v * 0.26));
        grain = 3.9 * Math.sin(growth * 1.44) - 7.1 * darkVein +
          2.1 * pores - 13 * knot ** 3;
      }

      const tone = board.tone + grain + noise * 3.8 + (isCut ? -8 : 2);
      const index = row * size + col;
      albedo[index * 4] = byte(base.r * 255 + tone);
      albedo[index * 4 + 1] = byte(base.g * 255 + tone * 0.92);
      albedo[index * 4 + 2] = byte(base.b * 255 + tone * 0.81);
      albedo[index * 4 + 3] = 255;
      relief[index] = grain;
    }
  }

  const half = size / 2;
  const roughness = new Uint8Array(half * half * 4);
  const normals = new Uint8Array(half * half * 4);
  const reliefAt = (x: number, y: number) => relief[
    THREE.MathUtils.clamp(y, 0, size - 1) * size + THREE.MathUtils.clamp(x, 0, size - 1)
  ];
  for (let row = 0; row < half; row++) {
    for (let col = 0; col < half; col++) {
      const x = col * 2;
      const y = row * 2;
      const offset = (row * half + col) * 4;
      const value = byte(226 - reliefAt(x, y) * 0.53);
      roughness.set([value, value, value, 255], offset);
      const dx = reliefAt(x + 2, y) - reliefAt(x - 2, y);
      const dy = reliefAt(x, y + 2) - reliefAt(x, y - 2);
      normals.set([byte(128 - dx * 1.4), byte(128 - dy * 1.4), 255, 255], offset);
    }
  }

  return { albedo, roughness, normals };
}

let canonicalPixels: { plankCount: number; pixels: TimberPixels } | undefined;

const seededPixels = new WeakMap<SceneVariationDescriptor, {
  plankCount: number;
  tabletop: TimberPixels;
  context: TimberPixels;
}>();

function createTimberMaterial(recipe: TimberRecipe, pixels: TimberPixels): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    map: atlasTexture(pixels.albedo, size, THREE.SRGBColorSpace, "table-tilt-joinery-albedo"),
    roughnessMap: atlasTexture(pixels.roughness, size / 2, THREE.NoColorSpace, "table-tilt-joinery-roughness"),
    normalMap: atlasTexture(pixels.normals, size / 2, THREE.NoColorSpace, "table-tilt-joinery-relief"),
    roughness: recipe.roughness,
  });
  material.normalScale.setScalar(recipe.normalStrength);
  return material;
}

export function createStudioTimberMaterials(
  plankCount: number,
  descriptor: SceneVariationDescriptor | undefined,
  variations: Pick<TableTiltMaterialVariations, "tabletopWood" | "contextWood"> | undefined,
): { tabletop: THREE.MeshStandardMaterial; context: THREE.MeshStandardMaterial } {
  if (!descriptor || !variations) {
    if (canonicalPixels?.plankCount !== plankCount) {
      canonicalPixels = { plankCount, pixels: makeTimberPixels(defaultTimber, plankCount) };
    }
    const canonical = createTimberMaterial(defaultTimber, canonicalPixels.pixels);
    return { tabletop: canonical, context: canonical };
  }

  // Observer and Ground Glass share the live descriptor. Keep immutable bytes
  // with its lifetime while each subject owns its own materials and textures.
  let pixels = seededPixels.get(descriptor);
  if (pixels?.plankCount !== plankCount) {
    pixels = {
      plankCount,
      tabletop: makeTimberPixels(variations.tabletopWood, plankCount),
      context: makeTimberPixels(variations.contextWood, plankCount),
    };
    seededPixels.set(descriptor, pixels);
  }
  return {
    tabletop: createTimberMaterial(variations.tabletopWood, pixels.tabletop),
    context: createTimberMaterial(variations.contextWood, pixels.context),
  };
}

function setTimberUv(
  uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  index: number,
  page: Page,
  u: number,
  v: number,
) {
  uv.setXY(index, (page.x + 0.5 + unit(u) * (page.width - 1)) / size,
    (page.y + 0.5 + unit(v) * (page.height - 1)) / size);
}

export function mapStudioSlabTimber(
  geometry: THREE.BufferGeometry,
  { width, depth, thickness }: { width: number; depth: number; thickness: number },
) {
  const { position, uv } = geometry.attributes;
  const widthWorld = toWorld(width);
  const depthWorld = toWorld(depth);
  const thicknessWorld = toWorld(thickness);
  // The rounded box has the standard six box-face groups. Set UVs from metric
  // positions so seams cross the same boards on the top and both exposed ends.
  for (const { start, count, materialIndex } of geometry.groups) {
    const isSide = materialIndex === 0 || materialIndex === 1;
    const isTop = materialIndex === 2 || materialIndex === 3;
    const page = isSide ? longEdge : isTop ? plankFace : endGrain;
    for (let index = start; index < start + count; index++) {
      const x = position.getX(index) / widthWorld + 0.5;
      const y = position.getY(index) / thicknessWorld + 0.5;
      const z = position.getZ(index) / depthWorld + 0.5;
      setTimberUv(uv, index, page, isSide ? y : x, isSide || isTop ? z : y);
    }
  }
}

export function mapStudioJoineryTimber<T extends THREE.BufferGeometry>(geometry: T): T {
  const { uv } = geometry.attributes;
  for (let index = 0; index < uv.count; index++) {
    setTimberUv(uv, index, endGrain, 0.424 + uv.getX(index) * 0.036, 0.12 + uv.getY(index) * 0.68);
  }
  return geometry;
}

export function mapStudioSmallTimber<T extends THREE.BufferGeometry>(geometry: T): T {
  const { uv } = geometry.attributes;
  const bounds = new THREE.Box2();
  const uvPoint = new THREE.Vector2();
  for (let index = 0; index < uv.count; index++) {
    bounds.expandByPoint(uvPoint.set(uv.getX(index), uv.getY(index)));
  }
  const { min, max } = bounds;
  const scale = max.sub(min);
  for (let index = 0; index < uv.count; index++) {
    const along = (uv.getX(index) - min.x) / scale.x;
    const across = (uv.getY(index) - min.y) / scale.y;
    // Reuse only the uninterrupted long-grain page on the small components.
    setTimberUv(uv, index, longEdge, 0.18 + across * 0.64, 0.27 + along * 0.33);
  }
  return geometry;
}
