import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createProceduralSurfaceMaterial } from "../ProceduralSurfaceMaterials";
import { toWorld } from "../rttUtils";
import { modernistBox, modernistGroup, modernistMesh } from "./ModernistParts";

type PointMm = readonly [number, number, number];

type PlantGeometry = {
  branches: THREE.BufferGeometry[];
  leafPositions: number[];
  leafColors: number[];
  leafIndices: number[];
};

const plantGeometry = (): PlantGeometry => ({
  branches: [],
  leafPositions: [],
  leafColors: [],
  leafIndices: [],
});

const oliveTones = ["#626e46", "#788154", "#8b9362", "#a4a473", "#b5ac78"].map(
  (tone) => new THREE.Color(tone),
);
const understoryTones = ["#475e42", "#61734c", "#778654", "#919b67"].map(
  (tone) => new THREE.Color(tone),
);

const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const leafFaces = [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4];

function variation(index: number) {
  const hash = Math.imul(index ^ 0x21f0aaad, 0x735a2d97);
  return (Math.imul(hash ^ (hash >>> 15), 0x9e3779b1) >>> 0) / 0x100000000;
}

// Branches are assembled in millimetres and merged by material after placement.
function addBranch(
  batch: PlantGeometry,
  start: THREE.Vector3,
  end: THREE.Vector3,
  baseRadius: number,
  endRadius: number,
  segments = 5,
) {
  const axis = end.clone().sub(start);
  const orientation = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), axis.clone().normalize(),
  );
  const midpoint = start.clone().lerp(end, 0.5).multiplyScalar(toWorld(1));
  const branch = new THREE.CylinderGeometry(
    toWorld(endRadius), toWorld(baseRadius), toWorld(axis.length()), segments, 1, true,
  ).applyQuaternion(orientation).translate(midpoint.x, midpoint.y, midpoint.z);
  // Mild longitudinal tone changes follow the taper without extra maps.
  const uv = branch.attributes.uv;
  const colors = new Float32Array(uv.count * 3);
  for (let i = 0; i < uv.count; i += 1) {
    const angle = uv.getX(i) * Math.PI * 2;
    const grain = Math.sin(angle * 3 + uv.getY(i) * 0.2) * 0.07;
    const tone = 0.95 + grain + Math.cos(angle * 5) * 0.04;
    colors.set([tone, tone, tone * 0.985], i * 3);
  }
  branch.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  batch.branches.push(branch);
}

function addLeafPairs(
  batch: PlantGeometry,
  start: THREE.Vector3,
  end: THREE.Vector3,
  pairs: number,
  size: number,
  palette: readonly THREE.Color[],
  key: number,
) {
  const axis = end.clone().sub(start).normalize();
  const fan = new THREE.Vector3(axis.z, 0, -axis.x).normalize();
  for (let row = 0; row < pairs; row += 1) {
    for (const side of [-1, 1]) {
      const sample = key + row * 19 + side * 4;
      const base = start.clone().lerp(end, (row + (side === 1 ? 0.77 : 0.57)) / pairs);
      const pointing = axis.clone().addScaledVector(fan, side * (0.7 + variation(sample)));
      pointing.y += (variation(sample + 1) - 0.5) * 0.9;
      pointing.normalize();
      const lateral = new THREE.Vector3(-pointing.z, 0, pointing.x).normalize();
      lateral.applyAxisAngle(pointing, (variation(sample + 2) - 0.5) * 2.5);

      const length = size * (0.64 + variation(sample + 3) * 0.52);
      const width = size * (0.13 + variation(sample + 4) * 0.08);
      const midrib = base.clone().addScaledVector(pointing, length * 0.48);
      const normal = pointing.clone().cross(lateral);
      const vertices = [
        base,
        midrib.clone().addScaledVector(lateral, width),
        base.clone().addScaledVector(pointing, length),
        midrib.clone().addScaledVector(lateral, -width),
        midrib.addScaledVector(normal, width * 0.24),
      ];
      const color = palette[Math.floor(variation(sample + 5) * palette.length)];
      const first = batch.leafPositions.length / 3;
      for (const [index, point] of vertices.entries()) {
        batch.leafPositions.push(toWorld(point.x), toWorld(point.y), toWorld(point.z));
        const tone = index === 4 ? 1.06 : 0.94;
        batch.leafColors.push(color.r * tone, color.g * tone, color.b * tone);
      }
      batch.leafIndices.push(...leafFaces.map((index) => index + first));
    }
  }
}

function growOlive(batch: PlantGeometry, soilY: number) {
  const point = ([x, y, z]: PointMm) => new THREE.Vector3(x - 900, soilY + y, z + 2600);
  const trunkPath: readonly PointMm[] = [
    [0, -8, 0], [48, 560, 63], [-59, 1160, 40],
    [-88, 1700, -66], [-132, 2260, -149],
  ];
  const trunk = trunkPath.map(point);
  const trunkRadii = [92, 73, 51, 33, 15];
  for (let i = 1; i < trunk.length; i += 1) {
    addBranch(batch, trunk[i - 1], trunk[i], trunkRadii[i - 1], trunkRadii[i], 10);
  }

  const branches: readonly [number, number, PointMm][] = [
    [1, 0.76, [-552, 1860, -558]],
    [2, 0.32, [300, 2310, -626]],
    [2, 0.45, [-485, 2390, 565]],
    [2, 0.88, [321, 2630, 502]],
    [3, 0.29, [-735, 2795, -39]],
    [3, 0.41, [-420, 3149, -645]],
    [3, 0.65, [186, 3370, 360]],
    [3, 0.94, [-203, 3570, 91]],
  ];
  for (const [index, [joint, share, tipMm]] of branches.entries()) {
    const origin = trunk[joint].clone().lerp(trunk[joint + 1], share);
    const tip = point(tipMm);
    const bend = origin.clone().lerp(tip, 0.52);
    bend.y -= 111;
    addBranch(batch, origin, bend, 32 - index * 1.4, 16 - index * 0.8, 8);
    addBranch(batch, bend, tip, 16 - index * 0.8, 3, 8);

    const direction = tip.clone().sub(bend).normalize();
    const fan = new THREE.Vector3(direction.z, 0, -direction.x).normalize();
    for (let shoot = 0; shoot < 8; shoot += 1) {
      const key = index * 1300 + shoot * 127;
      const side = shoot % 2 === 0 ? 1 : -1;
      const start = bend.clone().lerp(tip, (shoot + 0.5) / 8.7);
      const end = start.clone()
        .addScaledVector(fan, side * (125 + variation(key) * 120))
        .addScaledVector(direction, 112 + variation(key + 1) * 105);
      end.y += 24 + variation(key + 2) * 62;
      addBranch(batch, start, end, 4.8, 0.8);
      addLeafPairs(batch, start, end, 5, 126, oliveTones, key + 13);

      const spurBase = start.clone().lerp(end, 0.57);
      const spurTip = spurBase.clone().addScaledVector(direction, 84 + variation(key + 3) * 59);
      spurTip.y += 34 + variation(key + 4) * 49;
      addBranch(batch, spurBase, spurTip, 2.3, 0.5);
      addLeafPairs(batch, spurBase, spurTip, 3, 111, oliveTones, key + 99);
    }
  }
}

function growUnderstory(batch: PlantGeometry, soilY: number) {
  const clusters = [
    { x: -1510, z: 650, radius: 360, height: 710 },
    { x: -1900, z: 1350, radius: 358, height: 1040 },
    { x: -1190, z: 1720, radius: 275, height: 660 },
    { x: -2045, z: 2850, radius: 290, height: 1170 },
    { x: -1530, z: 3460, radius: 335, height: 820 },
  ];
  for (const [cluster, { x, z, radius, height }] of clusters.entries()) {
    const root = new THREE.Vector3(x, soilY - 7, z);
    for (let stem = 0; stem < 12; stem += 1) {
      const key = 18000 + cluster * 2400 + stem * 116;
      const angle = stem * goldenAngle + cluster * 0.79;
      const reach = radius * (0.38 + 0.62 * variation(key));
      const end = root.clone().add(new THREE.Vector3(
        Math.cos(angle) * reach,
        height * (0.4 + 0.6 * variation(key + 1)),
        Math.sin(angle) * reach,
      ));
      const elbow = root.clone().lerp(end, 0.57);
      elbow.x = THREE.MathUtils.lerp(x, elbow.x, 0.63);
      elbow.z = THREE.MathUtils.lerp(z, elbow.z, 0.63);
      addBranch(batch, root, elbow, 7, 3.6);
      addBranch(batch, elbow, end, 3.6, 0.75);
      addLeafPairs(batch, elbow, end, 6, 94, understoryTones, key + 8);
      const side = elbow.clone().lerp(end, 0.29);
      const sideTip = side.clone().add(new THREE.Vector3(
        99 * Math.cos(angle + 0.85), height * 0.21, 99 * Math.sin(angle + 0.85),
      ));
      addBranch(batch, side, sideTip, 2.3, 0.65);
      addLeafPairs(batch, side, sideTip, 3, 82, understoryTones, key + 97);
    }
  }
}

function addPlantMeshes(
  garden: THREE.Group,
  name: string,
  batch: PlantGeometry,
  bark: THREE.Material,
  leaves: THREE.Material,
) {
  const branches = mergeGeometries(batch.branches);
  batch.branches.forEach((geometry) => geometry.dispose());
  if (!branches) throw new Error("Could not assemble Interior Corner garden branches");
  modernistMesh(garden, `${name}-branches`, branches, bark, [0, 0, 0]);

  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute("position", new THREE.Float32BufferAttribute(batch.leafPositions, 3));
  mesh.setAttribute("color", new THREE.Float32BufferAttribute(batch.leafColors, 3));
  mesh.setIndex(batch.leafIndices);
  mesh.computeVertexNormals();
  modernistMesh(garden, `${name}-foliage`, mesh, leaves, [0, 0, 0]);
}

export function addModernistGarden(root: THREE.Group, floorY: number): void {
  // The terrace starts at the room's open-side cutaway. Geometry stays
  // exterior to x = -2800 and inside the existing photographic far clip.
  const garden = modernistGroup(root, "garden", [-2800, floorY - 90, 7900]);
  const substrate = new THREE.MeshStandardMaterial({ color: "#8a7e67", roughness: 0.98 });
  const paving = createProceduralSurfaceMaterial({
    color: "#bcae97",
    pattern: "cut-stone",
    repeat: [1.65, 1.9],
    roughness: 0.88,
    normalStrength: 0.15,
  });
  const coping = paving.clone();
  coping.color.set("#e5e0d8");
  coping.roughness = 0.91;
  const plaster = createProceduralSurfaceMaterial({
    color: "#bcb09d",
    pattern: "plaster",
    repeat: [3.5, 2.4],
    roughness: 0.96,
    normalStrength: 0.13,
  });
  const soil = createProceduralSurfaceMaterial({
    color: "#655640",
    pattern: "concrete",
    repeat: [4.6, 8.3],
    roughness: 1,
    normalStrength: 0.11,
  });

  modernistBox(garden, "garden-floor-base", [2540, 110, 4000], [-1270, -72, 2000], substrate);
  for (let index = 0; index < 5; index += 1) {
    modernistBox(garden, `garden-terrace-slab-${index}`, [650, 17, 792],
      [-325, -8.5, index * 800 + 400], paving);
  }

  // A narrow riser closes the exposed joint beneath the 80 mm room slab.
  modernistBox(garden, "garden-terrace-riser", [42, 40, 3100],
    [-21, -2, 1550], paving);

  const soilY = 34;
  modernistBox(garden, "garden-soil-bed", [1620, 51, 3680], [-1590, 8.5, 1960], soil);
  modernistBox(garden, "garden-terrace-edge", [95, 85, 3750], [-705, 25.5, 1955], coping);
  modernistBox(garden, "garden-near-bed-edge", [1585, 68, 80], [-1545, 17, 80], coping);

  // The taller boundary is at the far end. The near entrance remains open.
  modernistBox(garden, "garden-side-wall", [158, 622, 2850], [-2461, 294, 2425], plaster);
  modernistBox(garden, "garden-side-coping", [172, 32, 2850], [-2454, 621, 2425], coping);
  modernistBox(garden, "garden-rear-wall", [2540, 1827, 150], [-1270, 896.5, 3925], plaster);
  modernistBox(garden, "garden-rear-coping", [2540, 36, 158], [-1270, 1828, 3921], coping);

  const bark = new THREE.MeshStandardMaterial({ color: "#796651", roughness: 0.96, vertexColors: true });
  const leaves = new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: 0.85,
  });
  const olive = plantGeometry();
  const understory = plantGeometry();
  growOlive(olive, soilY);
  growUnderstory(understory, soilY);
  addPlantMeshes(garden, "garden-olive", olive, bark, leaves);
  addPlantMeshes(garden, "garden-understory", understory, bark, leaves);
}
