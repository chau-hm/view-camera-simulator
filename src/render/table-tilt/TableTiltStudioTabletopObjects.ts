import * as THREE from "three";
import { toWorld } from "../rttUtils";
import { easedBox, tintStonewareProfile } from "./TableTiltFinishes";
import { batchStudioParts } from "./TableTiltStudioBatch";

export type TabletopPointMm = readonly [number, number, number];

type TabletopMaterial = THREE.MeshStandardMaterial;

export function addTabletopPart(
  parent: THREE.Group,
  name: string,
  geometry: THREE.BufferGeometry,
  material: TabletopMaterial,
  [x, y, z]: TabletopPointMm,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `${parent.name}-${name}`;
  mesh.position.set(toWorld(x), toWorld(y), toWorld(z));
  parent.add(mesh);
  return mesh;
}

export function addTabletopGroup(
  parent: THREE.Group,
  name: string,
  [x, y, z]: TabletopPointMm,
  yaw = 0,
) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(toWorld(x), toWorld(y), toWorld(z));
  group.rotation.y = yaw;
  parent.add(group);
  return group;
}

export function addBoxLayer(
  parent: THREE.Group,
  name: string,
  [width, height, depth]: TabletopPointMm,
  material: TabletopMaterial,
  [x, bottom, z]: TabletopPointMm,
  radius = 0,
) {
  const geometry = radius > 0 ? easedBox(width, height, depth, radius)
    : new THREE.BoxGeometry(toWorld(width), toWorld(height), toWorld(depth));
  return addTabletopPart(parent, name, geometry, material, [x, bottom + height / 2, z]);
}

export function addStudioPencil(
  pencil: THREE.Group,
  barrel: TabletopMaterial,
  tip: TabletopMaterial,
  graphite: TabletopMaterial,
) {
  const radius = 4.8;
  const addSection = (name: string, end: number, start: number, length: number, x: number, material: TabletopMaterial) => {
    const section = new THREE.CylinderGeometry(toWorld(start), toWorld(end), toWorld(length), 6);
    section.rotateY(Math.PI / 6);
    section.rotateZ(Math.PI / 2);
    addTabletopPart(pencil, name, section, material, [x, radius, 0]);
  };
  addSection("barrel", radius, radius, 152, -11, barrel);
  addSection("sharpened-wood", 1.5, radius, 18, 74, tip);
  addSection("lead", 0.4, 1.5, 5, 85.5, graphite);
}

export function addStudioFilmCamera(
  camera: THREE.Group,
  housing: TabletopMaterial,
  alloy: TabletopMaterial,
  rubber: TabletopMaterial,
  opticalGlass: TabletopMaterial,
) {
  addBoxLayer(camera, "body", [223, 108, 97], housing, [0, 6, 0], 8);
  addBoxLayer(camera, "base-plate", [218, 9, 94], alloy, [0, 0, 0], 4);
  addBoxLayer(camera, "top-deck", [218, 24, 94], alloy, [0, 110, 0], 5);
  addBoxLayer(camera, "finder-window", [37, 20, 6], opticalGlass, [67, 102, -48], 3);
  addBoxLayer(camera, "exposure-window", [18, 21, 5], opticalGlass, [-73, 99, -48], 2);
  addBoxLayer(camera, "grip", [28, 82, 12], rubber, [-91, 14, -47], 5);
  addTabletopPart(camera, "advance-dial", new THREE.CylinderGeometry(toWorld(22), toWorld(22), toWorld(13), 20), housing, [-70, 140.5, 7]);
  addTabletopPart(camera, "shutter-button", new THREE.CylinderGeometry(toWorld(10), toWorld(11), toWorld(8), 16), alloy, [73, 138, 7]);
  addTabletopPart(camera, "rewind-dial", new THREE.CylinderGeometry(toWorld(15), toWorld(15), toWorld(9), 16), housing, [45, 138.5, -22]);

  const barrelX = 3;
  const barrelY = 65;
  const section = (name: string, radius: number, depth: number, z: number, material: TabletopMaterial, segments = 24) => {
    const geometry = new THREE.CylinderGeometry(toWorld(radius), toWorld(radius), toWorld(depth), segments);
    geometry.rotateX(Math.PI / 2);
    addTabletopPart(camera, name, geometry, material, [barrelX, barrelY, z]);
  };
  section("mount", 51, 12, -51, alloy);
  section("barrel", 44, 42, -77, housing);
  section("focus-grip", 49, 21, -82, rubber, 32);
  section("recessed-glass", 42, 6, -98, opticalGlass);
  addTabletopPart(camera, "front-ring", new THREE.TorusGeometry(toWorld(45), toWorld(4), 7, 28), alloy, [barrelX, barrelY, -104]);
  batchStudioParts(camera);
}

export function addStudioSpareLens(
  lens: THREE.Group,
  housing: TabletopMaterial,
  alloy: TabletopMaterial,
  rubber: TabletopMaterial,
  opticalGlass: TabletopMaterial,
) {
  // The rear cap is the contact surface. Successive sleeves widen toward the
  // exposed front element, with a recessed glass face inside the filter ring.
  const section = (name: string, outerRadius: number, height: number, bottom: number, material: TabletopMaterial, segments = 24) =>
    addTabletopPart(lens, name, new THREE.CylinderGeometry(
      toWorld(outerRadius), toWorld(outerRadius), toWorld(height), segments,
    ), material, [0, bottom + height / 2, 0]);
  section("rear-cap", 52, 14, 0, housing);
  section("mount", 48, 6, 14, alloy);
  section("barrel", 53, 83, 20, housing);
  section("focus-ring", 58, 26, 46, rubber, 28);
  section("markings-ring", 54, 4, 75, alloy);
  section("recessed-glass", 50, 5, 103, opticalGlass);
  const lip = new THREE.TorusGeometry(toWorld(53), toWorld(4), 7, 28);
  lip.rotateX(-Math.PI / 2);
  addTabletopPart(lens, "filter-ring", lip, housing, [0, 110, 0]);
  batchStudioParts(lens);
}

export function addStudioKnot(knot: THREE.Group, ceramic: TabletopMaterial, mount: TabletopMaterial) {
  addBoxLayer(knot, "sample-mount", [286, 19, 233], mount, [0, 0, 0], 5);
  const loop = new THREE.TorusKnotGeometry(toWorld(56), toWorld(29), 60, 9, 2, 3);
  loop.rotateX(0.54);
  loop.rotateY(0.31);
  loop.computeBoundingBox();
  // Seat the actual ceramic low point against the mount, including the glaze
  // profile of the swept tube.
  loop.translate(0, toWorld(19) - loop.boundingBox!.min.y, 0);
  addTabletopPart(knot, "continuous-ceramic-loop", loop, ceramic, [0, 0, 0]);
}

const ceramicsProfile = [
  [0, 7], [60, 7], [64, 0], [75, 0], [82, 5], [85, 14],
  [103, 33], [127, 62], [137, 109], [129, 151], [103, 193],
  [64, 223], [43, 250], [37, 278], [39, 293], [37, 300],
  [29, 300], [27, 293], [28, 277], [33, 247], [53, 220],
  [92, 189], [117, 148], [124, 109], [116, 66], [93, 37], [68, 23], [0, 23],
];

const darkStems: readonly (readonly TabletopPointMm[])[] = [
  [[0, 23, 0], [-12, 298, -1], [-55, 391, -22], [-117, 457, -28]],
  [[4, 23, 4], [7, 297, 5], [17, 405, 13], [-10, 522, 3]],
  [[-5, 23, 9], [11, 300, 12], [72, 395, 10], [144, 443, 48]],
  [[-55, 391, -22], [-121, 410, -2], [-154, 438, 15]],
  [[17, 405, 13], [-19, 434, 57], [-38, 463, 75]],
  [[72, 395, 10], [92, 450, -21], [115, 487, -36]],
];

function addStemSegment(
  group: THREE.Group, name: string, start: TabletopPointMm, end: TabletopPointMm, material: TabletopMaterial,
) {
  const begin = new THREE.Vector3(...start.map(toWorld));
  const tip = new THREE.Vector3(...end.map(toWorld));
  const axis = tip.clone().sub(begin);
  const geometry = new THREE.CylinderGeometry(toWorld(2.5), toWorld(3.4), axis.length(), 5);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `${group.name}-${name}`;
  mesh.position.copy(begin).lerp(tip, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  group.add(mesh);
}

export function addStudioVase(
  vase: THREE.Group,
  glaze: TabletopMaterial,
  stem: TabletopMaterial,
  leaf: TabletopMaterial,
  seedHead: TabletopMaterial,
) {
  const shell = new THREE.LatheGeometry(ceramicsProfile.map(([r, y]) => new THREE.Vector2(toWorld(r), toWorld(y))), 36);
  tintStonewareProfile(shell, 300, "#dfcfb6", "#ab8d72", "#eadbc0", "#c6ae91", 16 / 26);
  addTabletopPart(vase, "body", shell, glaze, [0, 0, 0]);

  const branches = addTabletopGroup(vase, `${vase.name}-dried-branches`, [0, 0, 0]);
  darkStems.forEach((branch, index) => {
    branch.slice(1).forEach((tip, segment) => addStemSegment(branches, `stem-${index}-${segment}`, branch[segment], tip, stem));
    addTabletopPart(branches, `seed-head-${index}`, new THREE.SphereGeometry(toWorld(14), 8, 6), seedHead, branch[branch.length - 1]);
  });

  for (const [index, [x, y, z, lean]] of [
    [-31, 336, -10, 0.92], [-68, 408, -23, 0.85], [-117, 412, -3, 1.16],
    [13, 358, 10, -0.81], [13, 421, 12, 0.96], [3, 466, 8, -0.88],
    [48, 359, 11, -1.03], [86, 405, 18, -1.36], [92, 447, -20, 0.70],
    [-20, 436, 58, 0.66],
  ].entries()) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(toWorld(-19), toWorld(18), toWorld(3), toWorld(43));
    shape.quadraticCurveTo(toWorld(17), toWorld(16), 0, 0);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: toWorld(1.6), bevelEnabled: false, curveSegments: 4 });
    const blade = addTabletopPart(branches, `leaf-${index}`, geometry, leaf, [x, y, z]);
    blade.rotation.set(index % 2 ? 0.58 : -0.38, 0.18, lean);
  }
  batchStudioParts(branches);
}
