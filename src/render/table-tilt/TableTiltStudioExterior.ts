import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { toWorld } from "../rttUtils";
import { createStudioPublication } from "./TableTiltEditorial";
import { batchStudioParts } from "./TableTiltStudioBatch";
import { studioBox, studioGroup, studioLathe, studioMesh } from "./TableTiltStudioParts";

type PositionMm = readonly [number, number, number];

function joinedGeometry(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const mesh = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  if (!mesh) throw new Error("Could not assemble Table Tilt studio courtyard geometry");
  return mesh;
}

function branch(
  start: THREE.Vector3, end: THREE.Vector3, baseRadius: number, tipRadius: number,
  radialSegments = 6, openEnded = false,
): THREE.BufferGeometry {
  const direction = end.clone().sub(start);
  const center = start.clone().lerp(end, 0.5);
  const orientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  return new THREE.CylinderGeometry(toWorld(tipRadius), toWorld(baseRadius), toWorld(direction.length()), radialSegments, 1, openEnded)
    .applyQuaternion(orientation)
    .translate(toWorld(center.x), toWorld(center.y), toWorld(center.z));
}

function planterShell({
  width, depth, height, rim, base,
}: {
  width: number;
  depth: number;
  height: number;
  rim: number;
  base: number;
}): THREE.BufferGeometry {
  const wallHeight = height - base;
  const parts = [studioBox(width, base, depth).translate(0, toWorld(base / 2), 0)];
  for (const sign of [-1, 1]) {
    parts.push(studioBox(rim, wallHeight, depth)
      .translate(toWorld(sign * (width - rim) / 2), toWorld(height - wallHeight / 2), 0));
    parts.push(studioBox(width - 2 * rim, wallHeight, rim)
      .translate(0, toWorld(height - wallHeight / 2), toWorld(sign * (depth - rim) / 2)));
  }
  return joinedGeometry(parts);
}

type PlantGeometry = {
  wood: THREE.BufferGeometry[];
  leafPositions: number[];
  leafColors: number[];
  leafIndices: number[];
};

type CrownLimb = readonly [trunkHeight: number, tip: PositionMm];

const courtyardOlives: readonly {
  root: readonly [x: number, z: number];
  fork: PositionMm;
  crown: readonly CrownLimb[];
}[] = [
  {
    root: [-1760, 545],
    fork: [-93, 1050, -120],
    crown: [
      [570, [-470, 1140, -435]],
      [705, [295, 1380, -485]],
      [817, [395, 1565, 215]],
      [920, [-55, 1535, 520]],
      [1040, [-440, 1885, 203]],
      [1080, [-335, 1960, -285]],
      [1170, [198, 2050, -298]],
      [1230, [5, 2230, 205]],
    ],
  },
  {
    root: [-2020, 1440],
    fork: [125, 900, 85],
    crown: [
      [480, [-335, 1075, -300]],
      [620, [275, 1294, -395]],
      [719, [475, 1470, 75]],
      [793, [16, 1350, 476]],
      [872, [-240, 1710, 325]],
      [953, [225, 1840, -310]],
      [982, [-234, 2045, -135]],
      [1013, [350, 1925, 315]],
    ],
  },
];

const courtyardShrubs: readonly {
  root: readonly [x: number, z: number];
  spread: readonly [x: number, z: number];
  height: number;
  bed: "planter" | "border";
}[] = [
  { root: [-1735, 275], spread: [218, 273], height: 685, bed: "planter" },
  { root: [-1985, 1000], spread: [310, 327], height: 820, bed: "planter" },
  { root: [-1710, 1718], spread: [233, 310], height: 540, bed: "planter" },
  { root: [-2480, 225], spread: [212, 322], height: 1110, bed: "border" },
  { root: [-2470, 700], spread: [209, 298], height: 875, bed: "border" },
  { root: [-2470, 1220], spread: [178, 322], height: 953, bed: "border" },
  { root: [-2470, 1830], spread: [198, 305], height: 1430, bed: "border" },
];

const oliveLeafColors = ["#65734d", "#758457", "#8f9766", "#a6a978", "#7b8974", "#a1ad8d"]
  .map(color => new THREE.Color(color));
const shrubLeafColors = ["#495a40", "#5d6d47", "#707e56", "#7e8862"]
  .map(color => new THREE.Color(color));
const borderLeafColors = ["#64734d", "#79865a", "#87926a", "#949a73"]
  .map(color => new THREE.Color(color));

const leafTriangles = [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4];
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

function plantVariation(index: number) {
  const mixed = Math.imul(index ^ 0x21f0aaad, 0x735a2d97);
  return (Math.imul(mixed ^ (mixed >>> 15), 0x9e3779b1) >>> 0) / 0x100000000;
}

function addStem(
  plant: PlantGeometry, base: THREE.Vector3, tip: THREE.Vector3, baseRadius: number, tipRadius: number,
) {
  plant.wood.push(branch(base, tip, baseRadius, tipRadius, 5, true));
}

function addLeafPairs(
  plant: PlantGeometry, root: THREE.Vector3, tip: THREE.Vector3,
  leafLength: number, leafHalfWidth: number, pairs: number, palette: readonly THREE.Color[], key: number,
) {
  const stemDirection = tip.clone().sub(root).normalize();
  const fan = new THREE.Vector3(stemDirection.z, 0, -stemDirection.x).normalize();
  for (let row = 0; row < pairs; row++) {
    for (const side of [-1, 1]) {
      const sample = key + row * 14 + side * 3;
      const length = leafLength * (0.78 + 0.37 * plantVariation(sample));
      const width = leafHalfWidth * (0.7 + 0.5 * plantVariation(sample + 1));
      const where = root.clone().lerp(tip, (row + 0.63 + (side === 1 ? 0.18 : 0)) / pairs);
      const direction = stemDirection.clone()
        .addScaledVector(fan, side * (0.8 + 0.82 * plantVariation(sample + 2)));
      direction.y += (plantVariation(sample + 3) - 0.5) * 1.15;
      direction.normalize();
      const across = new THREE.Vector3(-direction.z, 0, direction.x)
        .normalize().applyAxisAngle(direction, (plantVariation(sample + 4) - 0.5) * 2.5);
      const belly = where.clone().addScaledVector(direction, length * 0.45);
      const ridge = across.clone().cross(direction);
      const points = [
        where,
        belly.clone().addScaledVector(across, width),
        where.clone().addScaledVector(direction, length),
        belly.clone().addScaledVector(across, -width),
        belly.clone().addScaledVector(ridge, width * 0.25),
      ];
      const color = palette[Math.floor(plantVariation(sample + 5) * palette.length)];
      const firstIndex = plant.leafPositions.length / 3;
      for (const [index, point] of points.entries()) {
        plant.leafPositions.push(toWorld(point.x), toWorld(point.y), toWorld(point.z));
        const tone = index === 4 ? 1.08 : 0.93;
        plant.leafColors.push(color.r * tone, color.g * tone, color.b * tone);
      }
      for (const index of leafTriangles) plant.leafIndices.push(firstIndex + index);
    }
  }
}

function growOlives(plant: PlantGeometry, soilY: number) {
  for (const [treeIndex, { root: [x, z], fork, crown }] of courtyardOlives.entries()) {
    const point = ([px, py, pz]: PositionMm) => new THREE.Vector3(x + px, soilY + py, z + pz);
    const trunkBase = point([0, -7, 0]);
    const trunkBend = point([-fork[0] * 0.39, fork[1] * 0.4, -fork[2] * 0.3]);
    const split = point(fork);
    const trunkTip = split.clone().add(new THREE.Vector3(fork[0] * 0.45, 345, fork[2] * 0.47));
    addStem(plant, trunkBase, trunkBend, 43, 34);
    addStem(plant, trunkBend, split, 35, 25);
    addStem(plant, split, trunkTip, 25, 12);
    const trunkPointAt = (height: number) => height <= fork[1]
      ? trunkBend.clone().lerp(split, (height - fork[1] * 0.4) / (fork[1] * 0.6))
      : split.clone().lerp(trunkTip, (height - fork[1]) / 345);

    for (const [limbIndex, [height, tipMm]] of crown.entries()) {
      const start = trunkPointAt(height);
      const tip = point(tipMm);
      const bend = start.clone().lerp(tip, 0.52);
      bend.y -= 120;
      addStem(plant, start, bend, 18, 10);
      addStem(plant, bend, tip, 10, 2.2);

      const direction = tip.clone().sub(bend).normalize();
      const fan = new THREE.Vector3(direction.z, 0, -direction.x).normalize();
      for (let shoot = 0; shoot < 9; shoot++) {
        const key = treeIndex * 5100 + limbIndex * 600 + shoot * 63;
        const along = (shoot + 0.85) / 9.8;
        const start = bend.clone().lerp(tip, along);
        const side = shoot % 2 === 0 ? 1 : -1;
        const end = start.clone()
          .addScaledVector(fan, side * (145 + 142 * plantVariation(key)))
          .addScaledVector(direction, 65 + 107 * plantVariation(key + 1));
        end.y += 28 + 95 * plantVariation(key + 2);
        addStem(plant, start, end, 4, 0.95);
        addLeafPairs(plant, start, end, 114, 20, 4, oliveLeafColors, key + 9);

        const offset = start.clone().lerp(end, 0.6);
        const twigTip = offset.clone().addScaledVector(direction, 68 + 54 * plantVariation(key + 3));
        twigTip.y += 41 + 67 * plantVariation(key + 4);
        addStem(plant, offset, twigTip, 1.6, 0.45);
        addLeafPairs(plant, offset, twigTip, 105, 18, 2, oliveLeafColors, key + 35);
      }
    }
  }
}

function growShrubs(plant: PlantGeometry, soilY: number, borderY: number) {
  for (const [index, { root: [x, z], spread, height, bed }] of courtyardShrubs.entries()) {
    const isBorder = bed === "border";
    const root = new THREE.Vector3(x, (isBorder ? borderY : soilY) - 5, z);
    const palette = isBorder ? borderLeafColors : shrubLeafColors;
    for (let stem = 0; stem < 9; stem++) {
      const key = 11000 + index * 1700 + stem * 160;
      const angle = stem * goldenAngle + index * 0.57;
      const reach = 0.65 + 0.35 * plantVariation(key);
      const tip = root.clone().add(new THREE.Vector3(
        spread[0] * Math.cos(angle) * reach,
        height * (0.45 + 0.55 * plantVariation(key + 1)),
        spread[1] * Math.sin(angle) * reach,
      ));
      const elbow = root.clone().lerp(tip, 0.58);
      elbow.x += (root.x - elbow.x) * 0.38;
      elbow.z += (root.z - elbow.z) * 0.38;
      addStem(plant, root, elbow, 5.2, 3.1);
      addStem(plant, elbow, tip, 3.1, 0.9);
      addLeafPairs(plant, elbow, tip, 77, 22, 5, palette, key + 8);

      const join = elbow.clone().lerp(tip, 0.24);
      const tuft = join.clone().add(new THREE.Vector3(
        84 * Math.cos(angle + 0.85), height * 0.2, 84 * Math.sin(angle + 0.85),
      ));
      addStem(plant, join, tuft, 1.8, 0.6);
      addLeafPairs(plant, join, tuft, 69, 20, 3, palette, key + 86);
    }
  }
}

function addCourtyardPlants(courtyard: THREE.Group, soilY: number, borderY: number): void {
  const plants: PlantGeometry = { wood: [], leafPositions: [], leafColors: [], leafIndices: [] };
  growOlives(plants, soilY);
  growShrubs(plants, soilY, borderY);

  studioMesh(courtyard, "courtyard-olive-branches", joinedGeometry(plants.wood),
    new THREE.MeshStandardMaterial({ color: "#705f4c", roughness: 0.94 }), [0, 0, 0]);
  const foliage = new THREE.BufferGeometry();
  foliage.setAttribute("position", new THREE.Float32BufferAttribute(plants.leafPositions, 3));
  foliage.setAttribute("color", new THREE.Float32BufferAttribute(plants.leafColors, 3));
  foliage.setIndex(plants.leafIndices);
  foliage.computeVertexNormals();
  studioMesh(courtyard, "courtyard-foliage", foliage, new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.84,
  }), [0, 0, 0]);
}

export function addTableTiltStudioCourtyard(
  room: THREE.Group, outerWallX: number, floorY: number, windowCenterZ: number,
): void {
  const courtyard = studioGroup(room, "courtyard", [outerWallX, floorY, windowCenterZ]);
  const pavingY = -80;
  const stone = new THREE.MeshStandardMaterial({ color: "#b8ab94", roughness: 0.91 });
  const wall = new THREE.MeshStandardMaterial({
    color: "#e0d1b1",
    // A low ambient term represents open-sky bounce borrowed by the courtyard.
    emissive: "#dfcaaa",
    emissiveIntensity: 0.23,
    roughness: 0.95,
  });
  const planterFinish = new THREE.MeshStandardMaterial({ color: "#9c785a", roughness: 0.89 });
  const soil = new THREE.MeshStandardMaterial({ color: "#605749", roughness: 1 });

  studioMesh(courtyard, "courtyard-paving", studioBox(3000, 112, 3200),
    stone, [-1500, pavingY - 56, 875]);

  // The two masonry runs provide a farther plane and a sunlit return.
  // The open top shows the existing neutral background above the coping.
  studioMesh(courtyard, "courtyard-boundary-wall", studioBox(160, 2070, 3040),
    wall, [-2820, pavingY + 1035, 955]);
  studioMesh(courtyard, "courtyard-return-wall", studioBox(1520, 1620, 110),
    wall, [-1980, pavingY + 810, 2420]);
  studioMesh(courtyard, "courtyard-boundary-coping", studioBox(202, 57, 3040),
    stone, [-2820, pavingY + 2070 + 28.5, 955]);
  studioMesh(courtyard, "courtyard-return-coping", studioBox(1520, 49, 152),
    stone, [-1980, pavingY + 1620 + 24.5, 2400]);

  const planterCenter = { x: -1890, z: 1060 };
  const planter = planterShell({ width: 690, depth: 1990, height: 425, rim: 47, base: 62 });
  studioMesh(courtyard, "courtyard-planter", planter,
    planterFinish, [planterCenter.x, pavingY, planterCenter.z]);
  const soilY = pavingY + 393;
  studioMesh(courtyard, "courtyard-planter-soil", studioBox(596, 25, 1896),
    soil, [planterCenter.x, soilY - 12.5, planterCenter.z]);
  // A narrow planting strip softens the wall at a separate depth. Its soil
  // sits over the paving inside a low stone edge, below the planter's rim.
  const border = { x: -2480, z: 1010, width: 390, depth: 2350, edgeHeight: 70 };
  const borderEdging = planterShell({
    width: border.width, depth: border.depth, height: border.edgeHeight, rim: 28, base: border.edgeHeight - 22,
  });
  studioMesh(courtyard, "courtyard-border-edging", borderEdging,
    stone, [border.x, pavingY, border.z]);
  const borderY = pavingY + border.edgeHeight - 6;
  studioMesh(courtyard, "courtyard-border-soil", studioBox(border.width - 56, 16, border.depth - 56),
    soil, [border.x, borderY - 8, border.z]);
  addCourtyardPlants(courtyard, soilY, borderY);
}

export function addTableTiltStudioSillDressing(
  room: THREE.Group,
  [x, y, openingStartZ]: PositionMm,
  editorial: THREE.MeshStandardMaterial,
): void {
  const vaseZ = openingStartZ + 400;
  const clay = new THREE.MeshStandardMaterial({ color: "#9d826b", roughness: 0.73 });
  const vase = studioLathe([
    [0, 0], [31, 0], [34, 4], [40, 22], [43, 62], [41, 94], [35, 116],
    [25, 136], [17, 148], [16, 162], [18, 171], [17, 175], [13, 175],
    [12, 171], [11, 149], [17, 134], [28, 113], [35, 83], [34, 41], [27, 12], [0, 12],
  ], 24);
  studioMesh(room, "sill-vase", vase, clay, [x, y, vaseZ]);

  const twigs = new THREE.MeshStandardMaterial({ color: "#817354", roughness: 0.94 });
  const first = new THREE.Vector3(-2, 189, -7);
  const second = new THREE.Vector3(2, 201, 6);
  const twigGeometry = joinedGeometry([
    branch(new THREE.Vector3(-2, 31, -4), first, 1.7, 1.3),
    branch(first, new THREE.Vector3(13, 322, -106), 1.3, 0.6),
    branch(first, new THREE.Vector3(3, 263, -65), 1.3, 0.55),
    branch(new THREE.Vector3(0, 31, 5), second, 1.8, 1.4),
    branch(second, new THREE.Vector3(-13, 288, 94), 1.4, 0.6),
    branch(second, new THREE.Vector3(-7, 267, 48), 1.4, 0.55),
  ]);
  studioMesh(room, "sill-dried-stems", twigGeometry, twigs, [x, y, vaseZ]);

  const stack = studioGroup(room, "sill-publications", [x, y, openingStartZ + 1260]);
  const bottom = createStudioPublication(editorial, "light", 82, 198, 18, "softcover");
  bottom.rotation.y = 0.025;
  const top = createStudioPublication(editorial, "contact", 73, 172, 13, "softcover");
  top.position.set(0, toWorld(18), toWorld(7));
  top.rotation.y = -0.04;
  stack.add(bottom, top);
  batchStudioParts(bottom);
  batchStudioParts(top);
}
