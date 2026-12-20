import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { toWorld } from "../rttUtils";

export { modernistLayoutMm } from "../../scenes/interiorCornerModernistLayout";

export type ModernistPalette = Readonly<{
  walnut: THREE.Material;
  cabinet: THREE.Material;
  tabletop: THREE.Material;
  darkWalnut: THREE.Material;
  leather: THREE.Material;
  paper: THREE.Material;
  umber: THREE.Material;
  rug: THREE.Material;
  rugEdge: THREE.Material;
}>;

type CoordinatesMm = readonly [number, number, number];

export function modernistGroup(parent: THREE.Group, name: string, [x, y, z]: CoordinatesMm) {
  const group = new THREE.Group();
  group.name = `interior-corner-${name}`;
  group.position.set(toWorld(x), toWorld(y), toWorld(z));
  parent.add(group);
  return group;
}

export function modernistMesh(
  parent: THREE.Group,
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  [x, y, z]: CoordinatesMm,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `interior-corner-${name}`;
  mesh.position.set(toWorld(x), toWorld(y), toWorld(z));
  parent.add(mesh);
  return mesh;
}

export function modernistBox(
  parent: THREE.Group,
  name: string,
  [width, height, depth]: CoordinatesMm,
  position: CoordinatesMm,
  material: THREE.Material,
  radius = 0,
) {
  const geometry = radius
    ? new RoundedBoxGeometry(toWorld(width), toWorld(height), toWorld(depth), 1, toWorld(radius))
    : new THREE.BoxGeometry(toWorld(width), toWorld(height), toWorld(depth));
  return modernistMesh(parent, name, geometry, material, position);
}

export function modernistLathe(profile: readonly (readonly [radius: number, y: number])[], segments = 32) {
  return new THREE.LatheGeometry(
    profile.map(([radius, y]) => new THREE.Vector2(toWorld(radius), toWorld(y))),
    segments,
  );
}

// A short tapered member follows its two structural attachment points.
export function modernistStrut(
  parent: THREE.Group,
  name: string,
  start: CoordinatesMm,
  end: CoordinatesMm,
  startRadiusMm: number,
  endRadiusMm: number,
  material: THREE.Material,
  segments = 10,
) {
  const lower = new THREE.Vector3(toWorld(start[0]), toWorld(start[1]), toWorld(start[2]));
  const upper = new THREE.Vector3(toWorld(end[0]), toWorld(end[1]), toWorld(end[2]));
  const direction = upper.clone().sub(lower);
  const mesh = modernistMesh(parent, name, new THREE.CylinderGeometry(
    toWorld(endRadiusMm), toWorld(startRadiusMm), direction.length(), segments,
  ), material, [0, 0, 0]);
  mesh.position.addVectors(lower, upper).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}
