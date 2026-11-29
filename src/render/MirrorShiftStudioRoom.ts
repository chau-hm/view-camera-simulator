import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createPlanarReflection } from "../core/math/planarReflection";
import {
  MIRROR_SHIFT_FRONT_SHIFT_RANGE_MM,
  MIRROR_SHIFT_RIG_LATERAL_RANGE_MM,
} from "../scenes/mirrorShiftLessonState";
import type { Bounds3 } from "../types/optics";
import type { MirrorShiftPresentation } from "../scenes/presentation/mirrorShift";
import { createProceduralSurfaceMaterial } from "./ProceduralSurfaceMaterials";
import { toWorld } from "./rttUtils";

type Millimetres = readonly [number, number, number];
type StudioGeometry = MirrorShiftPresentation["geometry"];

export function addStudioBox(
  parent: THREE.Object3D,
  name: string,
  [width, height, depth]: Millimetres,
  position: Millimetres,
  material: THREE.Material,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(toWorld(width), toWorld(height), toWorld(depth)),
    material,
  );
  mesh.name = name;
  mesh.position.set(toWorld(position[0]), toWorld(position[1]), toWorld(position[2]));
  parent.add(mesh);
  return mesh;
}

function addStudioPanel(
  parent: THREE.Object3D,
  name: string,
  width: number,
  height: number,
  position: Millimetres,
  material: THREE.Material,
  rotationY = 0,
) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(toWorld(width), toWorld(height)), material);
  mesh.name = name;
  mesh.position.set(toWorld(position[0]), toWorld(position[1]), toWorld(position[2]));
  mesh.rotation.y = rotationY;
  parent.add(mesh);
  return mesh;
}

const rearWallZ = -3100;
const ceilingY = 2240;
const floorSeamDropMm = 2;
const mirrorWallDepthMm = 280;
const windowBackdropOffsetMm = 325;

/** Static physical extent, including the window backdrop and the shared rig's lateral travel. */
export function resolveMirrorShiftStudioPhysicalBounds(geometry: StudioGeometry): Bounds3 {
  const { floor, mirror, wall, camera } = geometry;
  const floorHalfWidth = floor.widthMm / 2;
  const wallHalfWidth = wall.widthMm / 2;
  const standardHalfWidth = Math.max(camera.frontStandard.widthMm, camera.rearStandard.widthMm) / 2;
  const frontTravel = Math.max(Math.abs(MIRROR_SHIFT_FRONT_SHIFT_RANGE_MM.min), MIRROR_SHIFT_FRONT_SHIFT_RANGE_MM.max);
  const cameraHalfWidth = standardHalfWidth + frontTravel;
  return {
    min: {
      x: Math.min(-floorHalfWidth - windowBackdropOffsetMm, -wallHalfWidth,
        MIRROR_SHIFT_RIG_LATERAL_RANGE_MM.min - cameraHalfWidth),
      y: floor.y - floorSeamDropMm,
      z: rearWallZ,
    },
    max: {
      x: Math.max(floorHalfWidth, wallHalfWidth, MIRROR_SHIFT_RIG_LATERAL_RANGE_MM.max + cameraHalfWidth),
      y: ceilingY,
      z: mirror.plane.point.z + mirrorWallDepthMm,
    },
  };
}

/** Bound the direct studio and its virtual image before Ground Glass configures either projection. */
export function resolveMirrorShiftStudioRenderBounds(geometry: StudioGeometry): Bounds3 {
  const physical = resolveMirrorShiftStudioPhysicalBounds(geometry);
  const { min, max } = physical;
  const { point, normal } = geometry.mirror.plane;
  const reflection = createPlanarReflection({ pointMm: point, normal });
  const apparent = new THREE.Box3();
  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) {
        apparent.expandByPoint(new THREE.Vector3().copy(reflection.reflectPoint({ x, y, z })));
      }
    }
  }
  const effective = apparent.union(new THREE.Box3(new THREE.Vector3().copy(min), new THREE.Vector3().copy(max)));
  return {
    min: { x: effective.min.x, y: effective.min.y, z: effective.min.z },
    max: { x: effective.max.x, y: effective.max.y, z: effective.max.z },
  };
}

function addStudioFloor(root: THREE.Group, geometry: StudioGeometry) {
  const { floor, mirror } = geometry;
  const frontZ = mirror.plane.point.z + 5;
  const depth = frontZ - rearWallZ;
  const boardCount = 28;
  const boardWidth = floor.widthMm / boardCount;
  const boardLength = 1850;
  const timber = createProceduralSurfaceMaterial({
    pattern: "wood",
    color: "#b08b70",
    repeat: [0.65, 1.72],
    roughness: 0.61,
    normalStrength: 0.16,
  });
  timber.vertexColors = true;

  // Bake the strips into one mesh. A narrow physical seam keeps the plank
  // pattern stable when seen along the floor or in the reflected view.
  const boards: THREE.BufferGeometry[] = [];
  for (let row = 0; row < boardCount; row++) {
    const x = -floor.widthMm / 2 + (row + 0.5) * boardWidth;
    const offset = (row * 530) % boardLength;
    for (let start = rearWallZ - offset; start < frontZ; start += boardLength) {
      const near = Math.max(start, rearWallZ);
      const far = Math.min(start + boardLength, frontZ);
      if (far - near < 6) continue;
      const board = new THREE.PlaneGeometry(toWorld(boardWidth - 3), toWorld(far - near - 3));
      const shade = 0.79 + ((row * 23 + Math.round((start - rearWallZ) / boardLength) * 17 + 85) % 22) / 100;
      board.setAttribute("color", new THREE.Float32BufferAttribute(new Array(12).fill(shade), 3));
      board.rotateX(-Math.PI / 2);
      board.translate(toWorld(x), toWorld(floor.y), toWorld((near + far) / 2));
      boards.push(board);
    }
  }
  const joined = mergeGeometries(boards);
  boards.forEach((board) => board.dispose());
  if (!joined) throw new Error("Mirror Shift floor boards must share a vertex layout");
  const floorBoards = new THREE.Mesh(joined, timber);
  floorBoards.name = "mirror-shift-floor";
  root.add(floorBoards);

  const seams = new THREE.Mesh(
    new THREE.PlaneGeometry(toWorld(floor.widthMm), toWorld(depth)),
    new THREE.MeshStandardMaterial({ color: "#69574a", roughness: 0.87 }),
  );
  seams.name = "mirror-shift-floor-seams";
  seams.rotation.x = -Math.PI / 2;
  seams.position.set(0, toWorld(floor.y - floorSeamDropMm), toWorld((rearWallZ + frontZ) / 2));
  root.add(seams);
}

function addMirrorWall(root: THREE.Group, geometry: StudioGeometry, plaster: THREE.Material, trim: THREE.Material) {
  const { mirror, floor, wall } = geometry;
  const z = mirror.plane.point.z + mirrorWallDepthMm / 2;
  const sideX = mirror.widthMm / 2 + mirror.frameMm + wall.sidePanelWidthMm / 2;
  const top = mirror.innerBounds.max.y + mirror.frameMm;
  const bottom = mirror.innerBounds.min.y;
  const molding: THREE.Mesh[] = [];
  for (const [name, x] of [["left", -sideX], ["right", sideX]] as const) {
    addStudioBox(root, `mirror-shift-wall-${name}`,
      [wall.sidePanelWidthMm, ceilingY - floor.y, mirrorWallDepthMm], [x, (ceilingY + floor.y) / 2, z], plaster);
    const width = wall.sidePanelWidthMm - 280;
    const panelBottom = floor.y + 200;
    const panelTop = ceilingY - 310;
    for (const y of [panelBottom, panelTop]) {
      molding.push(addStudioBox(root, "mirror-shift-wall-panel-rail", [width, 32, 22], [x, y, mirror.center.z - 5], trim));
    }
    for (const side of [-1, 1]) {
      molding.push(addStudioBox(root, "mirror-shift-wall-panel-stile", [28, panelTop - panelBottom, 20],
        [x + side * (width / 2 - 13), (panelTop + panelBottom) / 2, mirror.center.z - 7], trim));
    }
  }
  const mergedMolding = mergeGeometries(molding.map((part) => {
    part.geometry.translate(part.position.x, part.position.y, part.position.z);
    return part.geometry;
  }));
  for (const part of molding) {
    root.remove(part);
    part.geometry.dispose();
  }
  if (!mergedMolding) throw new Error("Mirror Shift wall moldings must share a vertex layout");
  const wallMolding = new THREE.Mesh(mergedMolding, trim);
  wallMolding.name = "mirror-shift-wall-panel-molding";
  root.add(wallMolding);
  const apertureSpan = mirror.widthMm + 2 * mirror.frameMm;
  addStudioBox(root, "mirror-shift-wall-top", [apertureSpan, ceilingY - top, mirrorWallDepthMm],
    [0, (ceilingY + top) / 2, z], plaster);
  addStudioBox(root, "mirror-shift-wall-bottom", [apertureSpan, bottom - floor.y, mirrorWallDepthMm],
    [0, (bottom + floor.y) / 2, z], plaster);
  addStudioBox(root, "mirror-shift-wall-baseboard", [wall.widthMm, 68, 26],
    [0, floor.y + 34, mirror.center.z - 5], trim);
  addStudioBox(root, "mirror-shift-wall-cornice", [wall.widthMm, 52, 36],
    [0, ceilingY - 26, mirror.center.z - 12], trim);
}

/** Original, deterministic artwork for the soft garden seen through the sash. */
function createWindowGarden(): THREE.DataTexture {
  const width = 256, height = 192;
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const sky = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      pixels[i] = 116 + 79 * sky;
      pixels[i + 1] = 145 + 63 * sky;
      pixels[i + 2] = 121 + 82 * sky;
      pixels[i + 3] = 255;
    }
  }
  let seed = 3491;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let leaf = 0; leaf < 145; leaf++) {
    const cx = next() * width;
    const hedge = 58 + 52 * Math.sin(cx * 0.014) ** 2;
    const cy = next() * (hedge + 51);
    const rx = 4 + next() * 26;
    const ry = rx * (0.7 + next() * 0.6);
    const shade = next();
    const color = [49 + 127 * shade, 78 + 107 * shade, 47 + 92 * shade];
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(height, cy + ry); y++) {
      for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(width, cx + rx); x++) {
        const distance = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        const opacity = Math.max(0, 1 - distance) ** 1.5 * 0.57;
        const index = 4 * (y * width + x);
        for (let channel = 0; channel < 3; channel++) {
          pixels[index + channel] = Math.round(pixels[index + channel]! * (1 - opacity) + color[channel]! * opacity);
        }
      }
    }
  }
  const map = new THREE.DataTexture(pixels, width, height);
  map.name = "mirror-shift-window-garden";
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function addWindowWall(root: THREE.Group, geometry: StudioGeometry, plaster: THREE.Material, trim: THREE.Material) {
  const sideX = -geometry.floor.widthMm / 2;
  const floorY = geometry.floor.y;
  const frontZ = geometry.mirror.plane.point.z;
  const nearZ = -1250, farZ = 1300;
  const windowBottom = -430, windowTop = 1600;
  const centerZ = (nearZ + farZ) / 2;
  const centerY = (windowBottom + windowTop) / 2;
  const windowWidth = farZ - nearZ;
  const windowHeight = windowTop - windowBottom;
  const sidePanel = (name: string, fromY: number, toY: number, fromZ: number, toZ: number) =>
    addStudioPanel(root, name, toZ - fromZ, toY - fromY,
      [sideX, (fromY + toY) / 2, (fromZ + toZ) / 2], plaster, Math.PI / 2);
  sidePanel("mirror-shift-window-wall-rear", floorY, ceilingY, rearWallZ, nearZ);
  sidePanel("mirror-shift-window-wall-front", floorY, ceilingY, farZ, frontZ);
  sidePanel("mirror-shift-window-wall-sill", floorY, windowBottom, nearZ, farZ);
  sidePanel("mirror-shift-window-wall-header", windowTop, ceilingY, nearZ, farZ);

  const iron = new THREE.MeshStandardMaterial({ color: "#3e4541", roughness: 0.43, metalness: 0.26 });
  for (const y of [windowBottom, centerY, windowTop]) {
    addStudioBox(root, "mirror-shift-window-rail", [90, 44, windowWidth + 45], [sideX + 8, y, centerZ], iron);
  }
  for (const z of [nearZ, centerZ, farZ]) {
    addStudioBox(root, "mirror-shift-window-stile", [90, windowHeight, 48], [sideX + 8, centerY, z], iron);
  }
  addStudioBox(root, "mirror-shift-window-sill", [235, 38, windowWidth + 115],
    [sideX + 45, windowBottom - 12, centerZ], trim);
  addStudioBox(root, "mirror-shift-window-apron", [42, 78, windowWidth + 35],
    [sideX + 16, windowBottom - 68, centerZ], trim);
  const daylight = new THREE.MeshBasicMaterial({ map: createWindowGarden() });
  addStudioPanel(root, "mirror-shift-window-exterior", windowWidth + 620, windowHeight + 430,
    [sideX - windowBackdropOffsetMm, centerY, centerZ], daylight, Math.PI / 2);
  addStudioBox(root, "mirror-shift-side-wall-baseboard", [28, 68, frontZ - rearWallZ],
    [sideX + 12, floorY + 34, (frontZ + rearWallZ) / 2], trim);
}

function addRearFurnishings(root: THREE.Group, geometry: StudioGeometry, plaster: THREE.Material, trim: THREE.Material) {
  const floorY = geometry.floor.y;
  const width = geometry.floor.widthMm;
  // The room-facing panel presents its interior to the reflected camera.
  // Its back face is culled from the exterior Observer on every view path.
  addStudioPanel(root, "mirror-shift-rear-wall", width, ceilingY - floorY,
    [0, (ceilingY + floorY) / 2, rearWallZ], plaster);
  for (const y of [floorY + 42, -220, ceilingY - 160]) {
    addStudioPanel(root, "mirror-shift-rear-wall-molding", width, y < -1000 ? 84 : 28,
      [0, y, rearWallZ + 4], trim);
  }

  const timber = createProceduralSurfaceMaterial({
    pattern: "wood", color: "#82664f", repeat: [1.3, 0.62], roughness: 0.56, normalStrength: 0.19,
  });
  const caseX = -1460, caseZ = rearWallZ + 225;
  const caseWidth = 1240, caseDepth = 390, caseHeight = 2140;
  addStudioBox(root, "mirror-shift-bookcase-back", [caseWidth, caseHeight, 26],
    [caseX, floorY + caseHeight / 2, caseZ - caseDepth / 2], timber);
  for (const x of [caseX - caseWidth / 2, caseX + caseWidth / 2]) {
    addStudioBox(root, "mirror-shift-bookcase-upright", [40, caseHeight, caseDepth],
      [x, floorY + caseHeight / 2, caseZ], timber);
  }
  addStudioBox(root, "mirror-shift-bookcase-cornice", [caseWidth + 94, 52, caseDepth + 54],
    [caseX, floorY + caseHeight + 29, caseZ], timber);
  const books = ["#46574b", "#795b47", "#55616b", "#c7b593", "#685056"].map((color) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.88 }));
  const pages = new THREE.MeshStandardMaterial({ color: "#c9c4b9", roughness: 0.9 });
  const bookGeometry = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const addBookPiece = (size: Millimetres, position: Millimetres, material: THREE.Material) => {
    const piece = new THREE.BoxGeometry(toWorld(size[0]), toWorld(size[1]), toWorld(size[2]));
    piece.translate(toWorld(position[0]), toWorld(position[1]), toWorld(position[2]));
    const pieces = bookGeometry.get(material) ?? [];
    pieces.push(piece);
    bookGeometry.set(material, pieces);
  };
  const rowHeights = [152, 645, 1156, 1651, caseHeight];
  rowHeights.forEach((height, row) => {
    const y = floorY + height;
    addStudioBox(root, "mirror-shift-bookcase-shelf", [caseWidth + 40, 36, caseDepth + 24],
      [caseX, y, caseZ], timber);
    if (row === rowHeights.length - 1) return;
    for (let index = 0; index < 7; index++) {
      const x = caseX - 465 + index * 88 + (index > 3 ? 180 : 0);
      const bookHeight = 210 + ((row * 73 + index * 37) % 144);
      const w = 54 + ((index * 21 + row * 3) % 24);
      const bookY = y + 18 + bookHeight / 2;
      addBookPiece([w, bookHeight, 24], [x, bookY, caseZ + 124], books[(row + index) % books.length]!);
      addBookPiece([w - 8, bookHeight - 12, 169], [x, bookY, caseZ + 31], pages);
    }
  });

  // Books share a draw by material, including in the reflected shadow pass.
  for (const [material, pieces] of bookGeometry) {
    const joined = mergeGeometries(pieces);
    pieces.forEach((piece) => piece.dispose());
    if (!joined) throw new Error("Mirror Shift book parts must share a vertex layout");
    const mesh = new THREE.Mesh(joined, material);
    mesh.name = "mirror-shift-shelved-books";
    root.add(mesh);
  }

  const printX = 840, printY = 530;
  const matte = new THREE.MeshStandardMaterial({ color: "#dedbd0", roughness: 0.88 });
  addStudioPanel(root, "mirror-shift-print-frame", 820, 580, [printX, printY, rearWallZ + 37], timber);
  addStudioPanel(root, "mirror-shift-print-matte", 756, 516, [printX, printY, rearWallZ + 40], matte);
  // An original monochrome study of layered ridgelines, built as flat print artwork.
  const picture = new THREE.Group();
  picture.name = "mirror-shift-framed-ridge-print";
  picture.position.set(toWorld(printX), toWorld(printY), toWorld(rearWallZ + 42));
  root.add(picture);
  addStudioPanel(picture, "mirror-shift-print-sky", 570, 338, [0, 0, 0], pages);
  const horizon = [
    { color: "#9d9d95", heights: [-25, 50, 109, 48, 18, 91, 41, 12] },
    { color: "#6d6f69", heights: [19, 58, 20, -38, -62, 23, 52, -17] },
    { color: "#4f5655", heights: [-53, -80, -96, -65, -44, -70, -92, -73] },
  ];
  horizon.forEach(({ color, heights }, index) => {
    const ridge = new THREE.Shape();
    ridge.moveTo(toWorld(-285), toWorld(-169));
    heights.forEach((y, column) => ridge.lineTo(toWorld(-285 + column * 570 / 7), toWorld(y)));
    ridge.lineTo(toWorld(285), toWorld(-169));
    ridge.closePath();
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(ridge), new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    mesh.position.z = toWorld(1 + index);
    picture.add(mesh);
  });
}

export function addMirrorShiftStudioRoom(root: THREE.Group, geometry: StudioGeometry): void {
  const plaster = createProceduralSurfaceMaterial({
    pattern: "plaster", color: "#fff0de", repeat: [1.35, 1.35], roughness: 0.87, normalStrength: 0.08,
  });
  const trim = new THREE.MeshStandardMaterial({ color: "#d8c8b1", roughness: 0.68 });
  addStudioFloor(root, geometry);
  addMirrorWall(root, geometry, plaster, trim);
  addWindowWall(root, geometry, plaster, trim);
  addRearFurnishings(root, geometry, plaster, trim);
}
