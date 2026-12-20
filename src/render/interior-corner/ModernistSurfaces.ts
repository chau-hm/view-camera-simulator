import * as THREE from "three";
import { createProceduralSurfaceMaterial } from "../ProceduralSurfaceMaterials";
import { toWorld } from "../rttUtils";

type SurfaceSample = readonly [tone: number, roughness: number, relief: number];
type SurfacePixels = Readonly<{
  size: number;
  albedo: Uint8Array;
  roughness: Uint8Array;
  normal: Uint8Array;
}>;

const tau = 2 * Math.PI;
const byte = (value: number) => THREE.MathUtils.clamp(Math.round(value), 0, 255);
const wrap = (index: number, size: number) => ((index % size) + size) % size;
const fract = (value: number) => value - Math.floor(value);

// The established timber noise hash gives each board a stable set of traits.
function timberNoise(x: number, y: number, seed: number) {
  let bits = Math.imul(x ^ seed, 0x21f0aaad) + Math.imul(y ^ seed, 0x735a2d97);
  bits = Math.imul(bits ^ (bits >>> 15), 0x9e3779b1);
  return ((bits ^ (bits >>> 13)) >>> 0) / 0xffffffff;
}

function tileNoise(u: number, v: number, columns: number, rows: number, seed: number) {
  const x = u * columns;
  const y = v * rows;
  const nearX = Math.floor(x);
  const nearY = Math.floor(y);
  const tx = THREE.MathUtils.smoothstep(fract(x), 0, 1);
  const ty = THREE.MathUtils.smoothstep(fract(y), 0, 1);
  const at = (column: number, row: number) => timberNoise(wrap(column, columns), wrap(row, rows), seed);
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(at(nearX, nearY), at(nearX + 1, nearY), tx),
    THREE.MathUtils.lerp(at(nearX, nearY + 1), at(nearX + 1, nearY + 1), tx),
    ty,
  );
}

function bakeSurface(size: number, sample: (u: number, v: number) => SurfaceSample): SurfacePixels {
  const albedo = new Uint8Array(size ** 2 * 4);
  const detailSize = size / 2;
  const roughness = new Uint8Array(detailSize ** 2 * 4);
  const normal = new Uint8Array(detailSize ** 2 * 4);
  const relief = new Float32Array(detailSize ** 2);

  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const [tone, matte, height] = sample((column + 0.5) / size, (row + 0.5) / size);
      const shade = byte(tone);
      albedo.set([shade, shade, shade, 255], (row * size + column) * 4);
      if (row % 2 === 0 && column % 2 === 0) {
        const detail = row / 2 * detailSize + column / 2;
        const rough = byte(matte);
        roughness.set([rough, rough, rough, 255], detail * 4);
        relief[detail] = height;
      }
    }
  }

  const heightAt = (x: number, y: number) => relief[wrap(y, detailSize) * detailSize + wrap(x, detailSize)];
  for (let row = 0; row < detailSize; row += 1) {
    for (let column = 0; column < detailSize; column += 1) {
      const dx = heightAt(column + 1, row) - heightAt(column - 1, row);
      const dy = heightAt(column, row + 1) - heightAt(column, row - 1);
      normal.set([byte(128 - dx * 2), byte(128 - dy * 2), 255, 255], (row * detailSize + column) * 4);
    }
  }
  return { size, albedo, roughness, normal };
}

function surfaceTexture(bytes: Uint8Array, size: number, name: string, colorSpace: string) {
  const texture = new THREE.DataTexture(bytes, size, size);
  texture.name = `interior-corner-preview-${name}`;
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function surfaceMaps(name: string, pixels: SurfacePixels) {
  return {
    map: surfaceTexture(pixels.albedo, pixels.size, `${name}-color`, THREE.SRGBColorSpace),
    roughnessMap: surfaceTexture(pixels.roughness, pixels.size / 2, `${name}-roughness`, THREE.NoColorSpace),
    normalMap: surfaceTexture(pixels.normal, pixels.size / 2, `${name}-normal`, THREE.NoColorSpace),
  };
}

function boardTraits(index: number, seed: number) {
  return {
    tone: (timberNoise(index, 0, seed) - 0.5) * 14,
    phase: timberNoise(index, 1, seed),
    veinOffset: timberNoise(index, 2, seed),
    knotU: 0.24 + timberNoise(index, 3, seed) * 0.52,
    knotV: 0.14 + timberNoise(index, 4, seed) * 0.72,
    knotStrength: 0.2 + timberNoise(index, 5, seed) * 0.65,
  };
}

function walnutGrain(u: number, v: number, board: ReturnType<typeof boardTraits>): SurfaceSample {
  const fromKnotU = fract(u - board.knotU + 0.5) - 0.5;
  const fromKnotV = fract(v - board.knotV + 0.5) - 0.5;
  const knot = Math.exp(-(fromKnotU ** 2 * 46 + fromKnotV ** 2 * 112)) * board.knotStrength;
  const drift = 0.032 * Math.sin(tau * (v + board.phase)) +
    0.014 * Math.sin(tau * (2 * v + board.veinOffset));
  const warpedU = u + drift + knot * fromKnotU * 1.08;
  // Two scales of lateral warp alternate broad bands with tighter growth.
  const growth = warpedU * 14 + 0.85 * Math.sin(tau * (warpedU + board.phase)) +
    0.42 * Math.sin(tau * (3 * warpedU + board.veinOffset));
  const grainWidth = 0.09 + 0.2 * (0.5 + 0.5 * Math.sin(tau * (3 * u + v + board.phase)));
  const vein = 1 - THREE.MathUtils.smoothstep(Math.abs(fract(growth) - 0.5), 0, grainWidth);
  const streak = Math.sin(tau * (4 * warpedU + board.veinOffset));
  const pores = tileNoise(u, v, 42, 8, 891) - 0.5;
  const variation = 3.8 * streak - 7.8 * vein + 3.4 * pores - 12.5 * knot ** 3;
  return [246 + variation, 231 - 3 * streak + vein * 4, variation];
}

function bakeFloor() {
  const boardCount = 18;
  const boards = Array.from({ length: boardCount }, (_, index) => boardTraits(index, 21431));
  return bakeSurface(512, (u, v) => {
    const boardCoordinate = u * boardCount;
    const board = boards[Math.floor(boardCoordinate)];
    const [tone, roughness, relief] = walnutGrain(fract(boardCoordinate), v, board);
    const run = fract(v * 3 + board.phase);
    const buttSeam = 1 - THREE.MathUtils.smoothstep(Math.min(run, 1 - run), 0, 0.0065);
    return [tone + board.tone - 11 * buttSeam, roughness + board.tone / 2, relief * 0.62];
  });
}

function bakeLeather() {
  return bakeSurface(128, (u, v) => {
    const grain = tileNoise(u, v, 29, 33, 614);
    const pores = tileNoise(u, v, 61, 57, 181);
    const tension = tileNoise(u, v, 5, 4, 1786) - 0.5;
    const creases = Math.min(0.24, Math.abs(grain - 0.44)) / 0.24;
    return [244 + 6 * tension - 5 * (1 - creases) + 2.5 * pores,
      217 - 13 * tension + 5 * grain, 7 * (creases + 0.31 * pores)];
  });
}

function bakeWeave() {
  return bakeSurface(128, (u, v) => {
    const column = Math.floor(u * 16);
    const row = Math.floor(v * 20);
    const warp = Math.sin(Math.PI * fract(u * 16));
    const weft = Math.sin(Math.PI * fract(v * 20));
    const over = (column + row) % 2 === 0 ? warp : weft;
    const under = (column + row) % 2 === 0 ? weft : warp;
    const fiber = tileNoise(u, v, 29, 24, 152) - 0.5;
    const slub = tileNoise(u, v, 8, 4, 823) - 0.5;
    const height = 3.8 * over + 1.9 * under + 1.4 * fiber;
    return [228 + 2.5 * height + 6 * slub, 249 - 2 * over, height];
  });
}

let floorPixels: SurfacePixels | undefined;
let joineryPixels: SurfacePixels | undefined;
let leatherPixels: SurfacePixels | undefined;
let weavePixels: SurfacePixels | undefined;

function finish(
  name: string,
  color: string,
  roughness: number,
  normalStrength: number,
  maps?: ReturnType<typeof surfaceMaps>,
) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, ...maps });
  material.name = `interior-corner-preview-${name}`;
  material.normalScale.setScalar(normalStrength);
  return material;
}

export function createModernistSurfaceMaterials() {
  // Cache only immutable texels. Each constructed subject owns its textures.
  floorPixels ??= bakeFloor();
  const walnut = boardTraits(0, 19937);
  joineryPixels ??= bakeSurface(256, (u, v) => walnutGrain(u, v, walnut));
  leatherPixels ??= bakeLeather();
  weavePixels ??= bakeWeave();

  const floorMaps = surfaceMaps("floor", floorPixels);
  const timberMaps = surfaceMaps("walnut", joineryPixels);
  const leatherMaps = surfaceMaps("leather", leatherPixels);
  const weaveMaps = surfaceMaps("weave", weavePixels);

  // Wall, ceiling and painted trim reuse the accepted plaster maps at
  // restrained strengths. Material tint separates the three roles.
  const plaster = createProceduralSurfaceMaterial({
    color: "#fbf7ed",
    pattern: "plaster",
    repeat: [2.3, 2.1],
    roughness: 0.97,
    normalStrength: 0.075,
  });
  plaster.name = "interior-corner-preview-plaster";
  for (const [slot, texture] of [["color", plaster.map], ["roughness", plaster.roughnessMap],
    ["normal", plaster.normalMap]] as const) {
    if (texture) texture.name = `interior-corner-preview-plaster-${slot}`;
  }
  plaster.color.set("#c1b9af");
  // The teaching wall receives the strongest contribution from the fixed
  // interior point. A warmer, lower-reflectance plaster keeps its wash in tone.
  const teachingPlaster = plaster.clone();
  teachingPlaster.name = "interior-corner-preview-teaching-plaster";
  teachingPlaster.color.set("#b3a491");
  const ceiling = plaster.clone();
  ceiling.name = "interior-corner-preview-ceiling";
  ceiling.color.set("#e5d3bb");
  ceiling.normalScale.setScalar(0.045);
  const trim = plaster.clone();
  trim.name = "interior-corner-preview-trim";
  trim.color.set("#dfcdb4");
  trim.roughness = 0.87;
  trim.normalScale.setScalar(0.035);

  return {
    plaster,
    teachingPlaster,
    ceiling,
    trim,
    floor: finish("floor", "#94745c", 0.96, 0.085, floorMaps),
    floorJoint: finish("floor-joint", "#73543d", 0.98, 0),
    cabinet: finish("cabinet", "#996e50", 0.83, 0.10, timberMaps),
    walnut: finish("solid-walnut", "#815a42", 0.92, 0.085, timberMaps),
    window: finish("window-timber", "#77513a", 0.91, 0.065, timberMaps),
    tabletop: finish("opaque-tabletop", "#986b46", 0.82, 0.09, timberMaps),
    leather: finish("cognac-leather", "#aa6e49", 0.78, 0.11, leatherMaps),
    rug: finish("rug", "#b7a280", 0.99, 0.09, weaveMaps),
    rugEdge: finish("rug-edge", "#9d886b", 0.97, 0.03, weaveMaps),
  };
}

type GrainAxis = "x" | "y" | "z";
const axes = ["x", "y", "z"] as const;
const component = (attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  index: number, axis: GrainAxis) => attribute.getComponent(index, axes.indexOf(axis));

/** Map each timber face in millimetres, with the long fibers running along V. */
export function mapModernistTimberGrain(
  geometry: THREE.BufferGeometry,
  grainAxis: GrainAxis,
  acrossMm = 650,
  alongMm = 1700,
) {
  const { position, normal, uv } = geometry.attributes;
  const alongScale = toWorld(alongMm);
  const acrossScale = toWorld(acrossMm);
  const remap = (index: number, faceAxis: GrainAxis) => {
    const alongAxis = grainAxis === faceAxis
      ? axes.find((axis) => axis !== faceAxis) ?? grainAxis
      : grainAxis;
    const acrossAxis = axes.find((axis) => axis !== faceAxis && axis !== alongAxis) ?? faceAxis;
    uv.setXY(index, component(position, index, acrossAxis) / acrossScale + 0.5,
      component(position, index, alongAxis) / alongScale + 0.5);
  };

  const indices = geometry.getIndex();
  const groups = geometry.groups;
  // Box and rounded-box face groups carry an axis even on eased corners.
  if (groups.length === 6 && groups.every((group, index) => group.materialIndex === index)) {
    for (const [face, group] of groups.entries()) {
      const axis = axes[Math.floor(face / 2)];
      for (let offset = group.start; offset < group.start + group.count; offset += 1) {
        remap(indices?.getX(offset) ?? offset, axis);
      }
    }
  } else {
    for (let index = 0; index < position.count; index += 1) {
      const nx = Math.abs(normal.getX(index));
      const ny = Math.abs(normal.getY(index));
      const nz = Math.abs(normal.getZ(index));
      remap(index, nx >= ny && nx >= nz ? "x" : ny >= nz ? "y" : "z");
    }
  }
  uv.needsUpdate = true;
}


/** Align the floor texture's eighteen 320 mm lanes with the built joints. */
export function mapModernistFloorGrain(geometry: THREE.BufferGeometry, depthMm: number): void {
  const { position, uv } = geometry.attributes;
  const atlasWidth = toWorld(18 * 320);
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / atlasWidth + 0.5,
      position.getZ(i) / toWorld(depthMm) + 0.5);
  }
  uv.needsUpdate = true;
}
