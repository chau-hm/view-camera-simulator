import * as THREE from "three";
import type { TableTiltPresentation } from "../../scenes/presentation/tableTilt";
import { createProceduralSurfaceMaterial } from "../ProceduralSurfaceMaterials";
import { batchStudioParts } from "./TableTiltStudioBatch";
import { studioBox, studioGroup, studioMesh } from "./TableTiltStudioParts";

type Floor = TableTiltPresentation["geometry"]["floor"];

const floorTextureSize = 1024;
const boardWidthMm = 183;
let oakPixels: Uint8Array<ArrayBuffer> | undefined;

function surfaceNoise(x: number, y: number, channel: number): number {
  const value = Math.imul(x + 1, 0x9e3779b9) ^ Math.imul(y + 1, 0x85ebca6b) ^ Math.imul(channel + 1, 0xc2b2ae35);
  const mixed = Math.imul(value ^ (value >>> 16), 0x21f0aaad);
  return ((mixed ^ (mixed >>> 15)) >>> 0) / 0xffffffff;
}

function createOakPixels({ width, depth }: Floor): Uint8Array<ArrayBuffer> {
  const pixels = new Uint8Array(floorTextureSize * floorTextureSize * 4);
  const pixelWidth = width / floorTextureSize;
  const pixelDepth = depth / floorTextureSize;

  for (let column = 0; column < Math.ceil(width / boardWidthMm); column++) {
    const startX = column * boardWidthMm;
    const startPixel = Math.ceil(startX / pixelWidth - 0.5);
    const endPixel = Math.min(floorTextureSize, Math.ceil((startX + boardWidthMm) / pixelWidth - 0.5));
    let startZ = -surfaceNoise(column, 0, 1) * 1940;
    let startRow = 0;
    for (let board = 0; startRow < floorTextureSize; board++) {
      const boardLength = 1370 + surfaceNoise(column, board, 2) * 1200;
      const endZ = startZ + boardLength;
      const endRow = Math.min(floorTextureSize, Math.ceil(endZ / pixelDepth - 0.5));
      const boardTone = (surfaceNoise(column, board, 3) - 0.5) * 24;
      const phase = surfaceNoise(column, board, 4) * Math.PI * 2;
      const knotX = boardWidthMm * (0.25 + surfaceNoise(column, board, 5) * 0.5);
      const knotZ = boardLength * (0.2 + surfaceNoise(column, board, 6) * 0.6);
      const hasKnot = surfaceNoise(column, board, 7) > 0.68;

      for (let row = startRow; row < endRow; row++) {
        const z = (row + 0.5) * pixelDepth - startZ;
        const endJoint = Math.min(z, boardLength - z);
        const knotZDistance = ((z - knotZ) / 61) ** 2;
        const drift = Math.sin(z / 186 + phase) * 0.62 + Math.sin(z / 72 + phase) * 0.18;
        for (let pixelX = startPixel; pixelX < endPixel; pixelX++) {
          const x = (pixelX + 0.5) * pixelWidth - startX;
          const longJoint = Math.min(x, boardWidthMm - x);
          // The texture includes the sub-texel join by weighting the nearest samples.
          const seam = Math.max(0, 1 - longJoint / pixelWidth, 1 - endJoint / pixelDepth);
          const knotDistance = hasKnot ? ((x - knotX) / 17) ** 2 + knotZDistance : Infinity;
          const knot = knotDistance < 1 ? 1 - Math.sqrt(knotDistance) : 0;
          const curl = Math.exp(-knotDistance * 0.42) * Math.sign(x - knotX);
          const ring = Math.sin(x * 0.203 + drift + phase + curl * 2.8);
          const latewood = Math.max(0, ring) ** 5 * 8;
          const fibers = Math.sin(x * 0.348 + drift * 1.35 + phase) * 1.6;
          const pore = surfaceNoise(pixelX, row, 8) > 0.92 ? 2.8 : 0;
          const weathering = Math.sin(z / 330 + phase) * Math.sin(x / 42 + phase) * 3;
          const variation = boardTone + weathering + fibers - latewood - pore - seam * 25 - knot * 29;
          const offset = (row * floorTextureSize + pixelX) * 4;
          pixels[offset] = Math.round(176 + variation);
          pixels[offset + 1] = Math.round(144 + variation * 0.85);
          pixels[offset + 2] = Math.round(111 + variation * 0.72);
          pixels[offset + 3] = 255;
        }
      }
      startZ = endZ;
      startRow = Math.max(startRow, endRow);
    }
  }
  return pixels;
}

export function createTableTiltStudioFloorMaterial(floor: Floor): THREE.MeshStandardMaterial {
  // The floor dimensions are canonical. Mounts reuse the immutable pixels and
  // own separate texture wrappers, just as they do for the editorial atlas.
  const map = new THREE.DataTexture(oakPixels ??= createOakPixels(floor), floorTextureSize, floorTextureSize);
  map.name = "table-tilt-studio-oak-floor";
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.79, metalness: 0 });
}

export function createTableTiltStudioPlaster(): THREE.MeshStandardMaterial {
  // Extruded wall faces use world-unit UVs, so both walls share one physical scale.
  const plaster = createProceduralSurfaceMaterial({
    pattern: "plaster",
    color: "#e7d7c2",
    repeat: [0.68, 0.68],
    roughness: 0.95,
    normalStrength: 0.16,
  });
  const map = plaster.map;
  if (!(map instanceof THREE.DataTexture)) return plaster;
  const { data, width, height } = map.image;
  if (!data) return plaster;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = 2 * Math.PI * x / width;
      const v = 2 * Math.PI * y / height;
      const trowel = Math.sin(2 * u + 3 * v + Math.sin(u - 2 * v))
        + Math.cos(3 * u - v + Math.sin(2 * v) * 0.6) * 0.6;
      const mineral = (surfaceNoise(x, y, 9) - 0.5) * 5;
      const offset = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        data[offset + channel] += Math.round(trowel * 2.2 + mineral);
      }
    }
  }
  map.anisotropy = 4;
  map.needsUpdate = true;
  return plaster;
}

export function addTableTiltStudioRunner(room: THREE.Group, floorY: number): void {
  // A narrow runner occupies the space between the leg rows. The workbench
  // feet continue to sit directly on the original floor.
  const runner = studioGroup(room, "runner", [0, floorY, 4560]);
  const width = 1670;
  const depth = 4240;
  const thickness = 7;
  const hem = 17;
  const jute = createProceduralSurfaceMaterial({
    pattern: "fabric", color: "#b6a07a", repeat: [4, 10], roughness: 0.97, normalStrength: 0.26,
  });
  const weave = jute.map;
  if (weave instanceof THREE.DataTexture && weave.image.data) {
    const { data, width, height } = weave.image;
    // Broad bundles and alternating over-under strands survive the normal
    // Observer mip level. Fine fiber detail comes from the fabric recipe.
    for (let y = 0; y < height; y++) {
      const weft = Math.cos((y + 0.5) * Math.PI / 4);
      for (let x = 0; x < width; x++) {
        const warp = Math.cos((x + 0.5) * Math.PI / 2);
        const over = (Math.floor(x / 4) + Math.floor(y / 8)) % 2 === 0;
        const bundle = Math.cos((x + 0.5) * Math.PI / 8) * 5;
        const shade = Math.round(bundle + (over ? 9 * warp + 2 * weft : 9 * weft + 2 * warp));
        const pixel = (y * width + x) * 4;
        for (let channel = 0; channel < 3; channel++) {
          data[pixel + channel] += shade;
        }
      }
    }
    weave.anisotropy = 4;
    weave.needsUpdate = true;
  }
  const binding = new THREE.MeshStandardMaterial({ color: "#927f61", roughness: 0.94 });
  studioMesh(runner, "runner-weave", studioBox(width - 2 * hem, thickness, depth - 2 * hem),
    jute, [0, thickness / 2, 0]);
  for (const sign of [-1, 1]) {
    studioMesh(runner, "runner-binding", studioBox(hem, thickness, depth),
      binding, [sign * (width - hem) / 2, thickness / 2, 0]);
    studioMesh(runner, "runner-binding", studioBox(width - 2 * hem, thickness, hem),
      binding, [0, thickness / 2, sign * (depth - hem) / 2]);
  }
  batchStudioParts(runner);
}
