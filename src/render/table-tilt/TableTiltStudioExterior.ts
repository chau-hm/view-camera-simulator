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
): THREE.BufferGeometry {
  const direction = end.clone().sub(start);
  const center = start.clone().lerp(end, 0.5);
  const orientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  return new THREE.CylinderGeometry(toWorld(tipRadius), toWorld(baseRadius), toWorld(direction.length()), 6)
    .applyQuaternion(orientation)
    .translate(toWorld(center.x), toWorld(center.y), toWorld(center.z));
}

function planterShell(): THREE.BufferGeometry {
  const width = 690;
  const depth = 1990;
  const height = 425;
  const rim = 47;
  const base = 62;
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

const oliveSprays = [
  // Height on the trunk and the branch tip in the tree's local millimetres.
  [440, -135, 1360, -445],
  [630, 265, 1610, -283],
  [940, 340, 1880, 85],
  [1110, -250, 2040, 300],
  [1300, -230, 2260, -116],
  [1530, 170, 2330, 218],
  [1620, 35, 2510, -90],
] as const;
const leafTriangles = [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4];

function addCourtyardOlives(courtyard: THREE.Group, soilY: number): void {
  const bark = new THREE.MeshStandardMaterial({ color: "#78634d", roughness: 0.94 });
  const palette = ["#677348", "#7c8350", "#a09862", "#8e945c", "#566449"]
    .map(color => new THREE.Color(color));
  const branches: THREE.BufferGeometry[] = [];
  const positions: number[] = [];
  const colors: number[] = [];
  const trees = [
    { x: -1780, z: 635, angle: -0.41, scale: 1 },
    { x: -2020, z: 1450, angle: 1.28, scale: 0.88 },
  ];
  const worldUp = new THREE.Vector3(0, 1, 0);
  const trunkXAt = (height: number) => 67 * Math.sin(height / 960);
  const trunkZAt = (height: number) => height * 0.035;

  for (const [treeIndex, { x, z, angle, scale }] of trees.entries()) {
    const base = new THREE.Vector3(x, soilY, z);
    const relative = (px: number, py: number, pz: number) =>
      new THREE.Vector3(px, py, pz).multiplyScalar(scale).applyAxisAngle(worldUp, angle).add(base);
    const trunkAt = (height: number) => relative(trunkXAt(height), height, trunkZAt(height));
    const elbow = trunkAt(1010);
    branches.push(branch(base, elbow, 37 * scale, 24 * scale));
    branches.push(branch(elbow, trunkAt(1770), 24 * scale, 8 * scale));

    for (const [sprayIndex, [startY, tipX, tipY, tipZ]] of oliveSprays.entries()) {
      const start = trunkAt(startY);
      const tip = relative(tipX, tipY, tipZ);
      const elbow = start.clone().lerp(tip, 0.54).add(new THREE.Vector3(0, -110 * scale, 0));
      branches.push(branch(start, elbow, 14 * scale, 7 * scale));
      branches.push(branch(elbow, tip, 7 * scale, 2.4 * scale));
      const direction = tip.clone().sub(elbow).normalize();
      const fan = new THREE.Vector3(direction.z, 0, -direction.x).normalize();

      for (const side of [-1, 1]) {
        for (let shoot = 0; shoot < 5; shoot++) {
          const along = 0.18 + shoot * 0.173 + (side === 1 ? 0.062 : 0);
          const shootStart = elbow.clone().lerp(tip, along);
          const shootDirection = fan.clone().multiplyScalar(side).addScaledVector(direction, 0.48);
          shootDirection.y += 0.34 + 0.19 * Math.sin(sprayIndex * 3.2 + shoot * 1.8);
          shootDirection.normalize();
          const shootLength = scale * (190 - shoot * 21 + 36 * Math.sin(sprayIndex + shoot));
          const shootTip = shootStart.clone().addScaledVector(shootDirection, shootLength);
          branches.push(branch(shootStart, shootTip, 2.8 * scale, 0.7 * scale));

          for (let row = 0; row < 4; row++) {
            for (const pair of [-1, 1]) {
              const shade = (sprayIndex * 13 + shoot * 7 + row * 3 + pair + side + treeIndex * 4 + 10);
              const where = shootStart.clone().lerp(shootTip, 0.23 + row * 0.213);
              const blade = shootDirection.clone().addScaledVector(direction, pair * (0.7 + 0.13 * row))
                .normalize();
              const bladeLength = (66 + 14 * Math.sin(shade * 1.34)) * scale;
              const halfWidth = (10 + 4 * Math.cos(shade * 0.83)) * scale;
              const across = new THREE.Vector3(-blade.z, 0.65 * Math.sin(shade * 0.91), blade.x).normalize();
              const belly = where.clone().addScaledVector(blade, bladeLength * 0.43);
              const corners = [
                where,
                belly.clone().addScaledVector(across, halfWidth),
                where.clone().addScaledVector(blade, bladeLength),
                belly.clone().addScaledVector(across, -halfWidth),
                belly.clone().add(new THREE.Vector3(0, 3.6 * scale, 0)),
              ];
              const color = palette[shade % palette.length];
              for (const index of leafTriangles) {
                const point = corners[index];
                positions.push(toWorld(point.x), toWorld(point.y), toWorld(point.z));
                const tone = index === 4 ? 1.04 : 0.94;
                colors.push(color.r * tone, color.g * tone, color.b * tone);
              }
            }
          }
        }
      }
    }
  }

  studioMesh(courtyard, "courtyard-olive-branches", joinedGeometry(branches), bark, [0, 0, 0]);
  const foliage = new THREE.BufferGeometry();
  foliage.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  foliage.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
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
  studioMesh(courtyard, "courtyard-planter", planterShell(),
    planterFinish, [planterCenter.x, pavingY, planterCenter.z]);
  const soilY = pavingY + 393;
  studioMesh(courtyard, "courtyard-planter-soil", studioBox(596, 25, 1896),
    soil, [planterCenter.x, soilY - 12.5, planterCenter.z]);
  addCourtyardOlives(courtyard, soilY);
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
