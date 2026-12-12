import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createProceduralSurfaceMaterial } from "../ProceduralSurfaceMaterials";
import { toWorld } from "../rttUtils";
import { ceramicGlaze, tintStonewareProfile } from "../table-tilt/TableTiltFinishes";
import {
  modernistBox,
  modernistGroup,
  modernistLathe,
  modernistLayoutMm,
  modernistMesh,
  modernistStrut,
  type ModernistPalette,
} from "./ModernistParts";

type PointMm = readonly [x: number, y: number, z: number];
type LatheProfile = readonly (readonly [radius: number, y: number])[];

const pointToWorld = ([x, y, z]: PointMm) =>
  new THREE.Vector3(toWorld(x), toWorld(y), toWorld(z));

function addFloorLamp(root: THREE.Group, floorY: number, materials: ModernistPalette) {
  const { lamp: { x, z, height, shadeWidth } } = modernistLayoutMm;
  const lamp = modernistGroup(root, "lamp", [x, floorY, z]);
  const shadeBottom = 1410;
  const shadeTop = height - 32;
  const shadeRadius = shadeWidth / 2 - 2.5;
  const collarRadius = 31;
  const footRadius = 223;

  // Three tapered timber legs carry the metal hub directly beneath the shade.
  for (const [index, angle] of [Math.PI / 2, 7 * Math.PI / 6, 11 * Math.PI / 6].entries()) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const footX = cos * footRadius;
    const footZ = sin * footRadius;
    modernistMesh(lamp, `lamp-foot-${index}`, modernistLathe(
      [[0, 0], [15, 0], [16, 2], [16, 10], [12, 13], [0, 13]], 12,
    ), materials.umber, [footX, 0, footZ]);
    modernistStrut(lamp, `lamp-leg-${index}`, [footX, 9, footZ],
      [cos * 18, shadeBottom - 12, sin * 18], 13, 19, materials.walnut, 12);
  }
  modernistMesh(lamp, "lamp-lower-collar", modernistLathe([
    [0, shadeBottom - 32], [21, shadeBottom - 32], [23, shadeBottom - 27],
    [25, shadeBottom - 4], [35, shadeBottom + 1], [35, shadeBottom + 8],
    [0, shadeBottom + 8],
  ]), materials.umber, [0, 0, 0]);

  const paperProfile = (angle: number): readonly [number, number] => [
    Math.max(collarRadius, shadeRadius * Math.pow(Math.sin(angle), 0.76)),
    shadeBottom + (shadeTop - shadeBottom) * (1 - Math.cos(angle)) / 2,
  ];
  const meridian = Array.from({ length: 25 }, (_, index) => paperProfile(index * Math.PI / 24));
  const shadePaper = createProceduralSurfaceMaterial({
    color: "#ded1b8",
    pattern: "paper",
    repeat: [2, 1],
    roughness: 0.95,
    normalStrength: 0.055,
  });
  modernistMesh(lamp, "lamp-shade", modernistLathe([
    [0, shadeBottom], ...meridian, [0, shadeTop],
  ], 48), shadePaper, [0, 0, 0]);

  // Keep the fine rib profiles just proud of the faceted paper shell.
  // Lower contrast holds the ring pattern together in the smaller film view.
  const rings = Array.from({ length: 11 }, (_, index) => {
    const [radius, y] = paperProfile((index + 1) * Math.PI / 12);
    const ring = new THREE.TorusGeometry(toWorld(radius + 2.1), toWorld(1.25), 4, 48);
    return ring.rotateX(Math.PI / 2).translate(0, toWorld(y), 0);
  });
  const ribs = Array.from({ length: 8 }, (_, index) => {
    const angle = index * Math.PI / 4;
    const curve = new THREE.CatmullRomCurve3(meridian.map(([radius, y]) =>
      pointToWorld([(radius + 2.1) * Math.cos(angle), y, (radius + 2.1) * Math.sin(angle)])),
    );
    return new THREE.TubeGeometry(curve, 24, toWorld(1.05), 4, false);
  });
  const ribParts = [...rings, ...ribs];
  const ribGeometry = mergeGeometries(ribParts);
  ribParts.forEach((part) => part.dispose());
  if (ribGeometry) {
    const shadeTrim = new THREE.MeshStandardMaterial({ color: "#dcd0bb", roughness: 0.93 });
    modernistMesh(lamp, "lamp-shade-ribs", ribGeometry, shadeTrim, [0, 0, 0]);
  }
  modernistMesh(lamp, "lamp-top-cap", modernistLathe([
    [0, shadeTop - 3], [34, shadeTop - 3], [34, shadeTop + 4], [20, shadeTop + 7],
    [8, shadeTop + 12], [8, height - 4], [5, height], [0, height],
  ]), materials.umber, [0, 0, 0]);
}

// Profiles run from the outer foot up over the rim and back down the inner
// wall to the well. Opaque finishes still expose the true opening and lip.
const displayVaseProfile = [
  [0, 6], [57, 6], [60, 0], [69, 0], [71, 5], [72, 13], [83, 22],
  [102, 44], [116, 73], [122, 108], [120, 137], [107, 167], [87, 191],
  [60, 210], [44, 225], [41, 246], [43, 259], [48, 264], [48, 269],
  [44, 272], [38, 272], [36, 268], [36, 249], [33, 228], [46, 207],
  [72, 189], [94, 165], [107, 137], [111, 109], [105, 77], [92, 49],
  [73, 30], [53, 20], [0, 20],
] as const satisfies LatheProfile;

const tableVaseProfile = [
  [0, 5], [40, 5], [42, 0], [52, 0], [54, 8], [64, 18], [79, 39], [88, 70],
  [87, 99], [79, 125], [63, 148], [45, 159], [34, 168], [33, 181],
  [37, 186], [37, 192], [34, 194], [29, 194], [27, 189], [26, 174],
  [29, 164], [42, 151], [60, 137], [73, 113], [79, 94], [79, 70],
  [69, 42], [55, 22], [37, 16], [0, 16],
] as const satisfies LatheProfile;

const bowlProfile = [
  [0, 5], [45, 5], [48, 0], [61, 0], [65, 5], [65, 10], [53, 15],
  [54, 24], [82, 37], [109, 56], [126, 76], [133, 90], [132, 95],
  [127, 96], [124, 92], [119, 79], [104, 64], [81, 49], [53, 37],
  [30, 32], [0, 30],
] as const satisfies LatheProfile;

export const modernistVesselProfiles = {
  urn: displayVaseProfile, bottle: tableVaseProfile, bowl: bowlProfile,
} as const;

export function createBookPageMaterial() {
  const width = 8;
  const height = 64;
  const pixels = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    // A handful of fine paper strata still read when the edge is minified.
    const edge = row % 7 === 2 ? 14 : row % 9 === 5 ? 7 : 0;
    for (let column = 0; column < width; column += 1) {
      const shade = 232 - edge + (column * 3 + row) % 4;
      pixels.set([shade, shade - 8, shade - 21, 255], (row * width + column) * 4);
    }
  }
  const map = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.93 });
}

export function addBook(
  stack: THREE.Group,
  name: string,
  dimensions: Readonly<{ width: number; depth: number; thickness: number }>,
  [x, y, z]: PointMm,
  angle: number,
  cover: THREE.Material,
  pages: THREE.Material,
) {
  const { width, depth, thickness } = dimensions;
  const board = 3;
  const book = modernistGroup(stack, name, [x, y, z]);
  book.rotation.y = angle;
  modernistBox(book, `${name}-lower-cover`, [width, board, depth], [0, board / 2, 0], cover, 1);
  modernistBox(book, `${name}-pages`, [width - 9, thickness - 2 * board, depth - 9],
    [0, thickness / 2, 0], pages, 1);
  modernistBox(book, `${name}-upper-cover`, [width, board, depth],
    [0, thickness - board / 2, 0], cover, 1);
  modernistBox(book, `${name}-spine`, [width - 2, thickness - 2 * board, 6],
    [0, thickness / 2, -depth / 2 + 3], cover, 2);
}

function addDisplayStems(vase: THREE.Group) {
  const stemsMaterial = new THREE.MeshStandardMaterial({ color: "#6e4c31", roughness: 0.96 });
  const budsMaterial = new THREE.MeshStandardMaterial({ color: "#9a583f", roughness: 0.84 });
  const stems: ReadonlyArray<Readonly<{
    stem: readonly PointMm[];
    forkAt: number;
    tips: readonly PointMm[];
  }>> = [
    {
      stem: [[-5, 235, 7], [-29, 308, 5], [-70, 382, -6], [-151, 475, -29], [-194, 514, -44]],
      forkAt: 0.63,
      tips: [[-158, 437, -5], [-206, 458, 17]],
    },
    {
      stem: [[3, 237, -4], [22, 321, 13], [50, 403, 24], [86, 500, 5], [117, 571, -19]],
      forkAt: 0.65,
      tips: [[123, 497, 38], [166, 502, 62]],
    },
    {
      stem: [[8, 229, 8], [7, 328, -30], [-1, 419, -52], [-24, 512, -88], [-62, 590, -116]],
      forkAt: 0.65,
      tips: [[-75, 495, -89], [-110, 535, -112]],
    },
  ];
  for (const [index, { stem, forkAt, tips }] of stems.entries()) {
    const stalk = new THREE.CatmullRomCurve3(stem.map(pointToWorld));
    const split = new THREE.CatmullRomCurve3([stalk.getPoint(forkAt), ...tips.map(pointToWorld)]);
    for (const [branchIndex, curve] of [stalk, split].entries()) {
      const branchName = `display-vase-stem-${index}-${branchIndex}`;
      modernistMesh(vase, branchName, new THREE.TubeGeometry(
        curve, 14, toWorld(branchIndex === 0 ? 2.25 : 1.35), 5, false,
      ), stemsMaterial, [0, 0, 0]);
      for (const [budIndex, bud] of [0.72, 0.89, 0.99].entries()) {
        const pos = curve.getPoint(bud);
        const node = modernistMesh(vase, `${branchName}-bud-${budIndex}`,
          new THREE.SphereGeometry(toWorld(4.2), 6, 4), budsMaterial, [0, 0, 0]);
        node.position.copy(pos);
        node.scale.set(1, 1.45, 0.92);
      }
    }
  }
}

export function createCollectorSculptureForm() {
  const silhouette = new THREE.Shape()
    .moveTo(toWorld(-57), toWorld(5))
    .bezierCurveTo(toWorld(-107), toWorld(59), toWorld(-101), toWorld(150), toWorld(-69), toWorld(224))
    .bezierCurveTo(toWorld(-45), toWorld(274), toWorld(16), toWorld(341), toWorld(61), toWorld(317))
    .bezierCurveTo(toWorld(110), toWorld(291), toWorld(82), toWorld(225), toWorld(80), toWorld(188))
    .bezierCurveTo(toWorld(74), toWorld(109), toWorld(94), toWorld(44), toWorld(49), toWorld(5))
    .closePath();
  const opening = new THREE.Path()
    .moveTo(toWorld(-33), toWorld(66))
    .bezierCurveTo(toWorld(-48), toWorld(107), toWorld(-31), toWorld(179), toWorld(3), toWorld(232))
    .bezierCurveTo(toWorld(24), toWorld(265), toWorld(46), toWorld(254), toWorld(43), toWorld(218))
    .bezierCurveTo(toWorld(36), toWorld(168), toWorld(52), toWorld(80), toWorld(22), toWorld(62))
    .bezierCurveTo(toWorld(1), toWorld(48), toWorld(-24), toWorld(48), toWorld(-33), toWorld(66))
    .closePath();
  silhouette.holes.push(opening);
  return new THREE.ExtrudeGeometry(silhouette, {
    depth: toWorld(49),
    bevelEnabled: true,
    bevelSize: toWorld(5),
    bevelThickness: toWorld(5),
    bevelSegments: 2,
    curveSegments: 10,
  });
}

function addCollectorSculpture(display: THREE.Group, materials: ModernistPalette) {
  const plinthHeight = 33;
  const sculpture = modernistGroup(display, "collector-sculpture", [875, 0, 24]);
  modernistBox(sculpture, "collector-sculpture-plinth", [209, plinthHeight, 146],
    [0, plinthHeight / 2, 0], materials.darkWalnut, 3);
  const form = createCollectorSculptureForm();
  // The sculpted loop is anchored through the plinth at its flat lower edge.
  const bronze = new THREE.MeshStandardMaterial({
    color: "#695137",
    roughness: 0.65,
    metalness: 0.42,
  });
  modernistMesh(sculpture, "collector-sculpture-loop", form, bronze, [0, plinthHeight, -24.5]);
}

export function addModernistAccents(
  root: THREE.Group,
  floorY: number,
  materials: ModernistPalette,
  { includeAuthoredDisplay = true } = {},
) {
  addFloorLamp(root, floorY, materials);
  if (!includeAuthoredDisplay) return;
  const { credenza, rug, table } = modernistLayoutMm;
  const display = modernistGroup(root, "collector-display", [credenza.x, floorY + credenza.height, credenza.z]);
  const tallVase = modernistGroup(display, "display-vase", [-805, 0, 40]);
  const stoneware = ceramicGlaze();
  const darkGlaze = stoneware.clone();
  darkGlaze.roughness = 0.51;

  const vase = modernistLathe(displayVaseProfile);
  tintStonewareProfile(vase, 272, "#b99c7d", "#977553", "#d3b793", "#8f7559", 0.61);
  modernistMesh(tallVase, "display-vessel", vase, stoneware, [0, 0, 0]);
  addDisplayStems(tallVase);
  const bowl = modernistLathe(bowlProfile);
  tintStonewareProfile(bowl, 96, "#674630", "#4e3426", "#846242", "#4b3528", 0.68);
  modernistMesh(display, "display-bowl", bowl, darkGlaze, [339, 0, 12]);

  const linen = createProceduralSurfaceMaterial({
    color: "#b09c81",
    pattern: "fabric",
    repeat: [3, 2],
    roughness: 0.92,
    normalStrength: 0.11,
  });
  const darkCloth = linen.clone();
  darkCloth.color.set("#736c62");
  const bookPages = createBookPageMaterial();
  addBook(display, "display-book-lower", { width: 320, depth: 210, thickness: 38 },
    [-270, 0, -17], 0.025, darkCloth, bookPages);
  addBook(display, "display-book-upper", { width: 283, depth: 180, thickness: 29 },
    [-278, 38, -19], -0.095, linen, bookPages);
  addCollectorSculpture(display, materials);

  const tabletop = modernistGroup(root, "coffee-table-display",
    [table.x, floorY + rug.thickness + table.height, table.z]);
  const tableGlaze = stoneware.clone();
  tableGlaze.color.set("#d6d5cd");
  tableGlaze.roughness = 0.82;
  const tableVase = modernistLathe(tableVaseProfile);
  tintStonewareProfile(tableVase, 194, "#d3c3a4", "#a98665", "#ead8b6", "#b6a284", 0.61);
  modernistMesh(tabletop, "coffee-vessel", tableVase, tableGlaze, [195, 0, 91]);
  addBook(tabletop, "coffee-book-lower", { width: 264, depth: 170, thickness: 33 },
    [-217, 0, -123], 0.11, darkCloth, bookPages);
  addBook(tabletop, "coffee-book-upper", { width: 226, depth: 144, thickness: 25 },
    [-218, 33, -124], -0.03, linen, bookPages);
}
