import * as THREE from "three";
import { toWorld } from "../rttUtils";

type PositionMm = readonly [number, number, number];

export function studioGroup(parent: THREE.Group, name: string, [x, y, z]: PositionMm) {
  const group = new THREE.Group();
  group.name = "table-tilt-studio-" + name;
  group.position.set(toWorld(x), toWorld(y), toWorld(z));
  parent.add(group);
  return group;
}

export function studioMesh(
  parent: THREE.Group,
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  [x, y, z]: PositionMm,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "table-tilt-studio-" + name;
  mesh.position.set(toWorld(x), toWorld(y), toWorld(z));
  parent.add(mesh);
  return mesh;
}

export const studioBox = (width: number, height: number, depth: number) =>
  new THREE.BoxGeometry(toWorld(width), toWorld(height), toWorld(depth));

export const studioLathe = (profile: readonly (readonly [number, number])[], segments: number) =>
  new THREE.LatheGeometry(profile.map(([radius, y]) => new THREE.Vector2(toWorld(radius), toWorld(y))), segments);
