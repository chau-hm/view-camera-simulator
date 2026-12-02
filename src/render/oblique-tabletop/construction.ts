import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { toWorld } from "../rttUtils";

export type PointMm = readonly [x: number, y: number, z: number];

export const matte = (color: string, roughness = 0.84, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

export function box(
  parent: THREE.Group,
  material: THREE.Material,
  size: PointMm,
  center: PointMm,
  name = "",
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size.map(toWorld)), material);
  mesh.name = name;
  mesh.position.set(toWorld(center[0]), toWorld(center[1]), toWorld(center[2]));
  parent.add(mesh);
  return mesh;
}

export function roundPart(
  parent: THREE.Group,
  material: THREE.Material,
  topRadius: number,
  bottomRadius: number,
  length: number,
  center: PointMm,
  sides = 16,
) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(toWorld(topRadius), toWorld(bottomRadius), toWorld(length), sides),
    material,
  );
  mesh.position.set(toWorld(center[0]), toWorld(center[1]), toWorld(center[2]));
  parent.add(mesh);
  return mesh;
}

export function beam(
  parent: THREE.Group,
  material: THREE.Material,
  width: number,
  depth: number,
  from: THREE.Vector3,
  to: THREE.Vector3,
  name: string,
) {
  const delta = to.clone().sub(from);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(toWorld(width), delta.length(), toWorld(depth)),
    material,
  );
  mesh.name = name;
  mesh.position.copy(from).lerp(to, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  parent.add(mesh);
  return mesh;
}

// Batch details within one physical assembly; keep named construction meshes
// and independently inspectable subassemblies on their own.
export function consolidateParts(assembly: THREE.Group) {
  const byMaterial = new Map<THREE.Material, THREE.Mesh[]>();
  for (const child of assembly.children) {
    if (!(child instanceof THREE.Mesh) || child.name || Array.isArray(child.material)) continue;
    const parts = byMaterial.get(child.material) ?? [];
    parts.push(child);
    byMaterial.set(child.material, parts);
  }
  for (const [material, meshes] of byMaterial) {
    if (meshes.length < 2) continue;
    const transformed = meshes.map((mesh) => {
      mesh.updateMatrix();
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      return geometry.applyMatrix4(mesh.matrix);
    });
    const merged = mergeGeometries(transformed);
    transformed.forEach((geometry) => geometry.dispose());
    if (!merged) continue;
    for (const mesh of meshes) {
      assembly.remove(mesh);
      mesh.geometry.dispose();
    }
    assembly.add(new THREE.Mesh(merged, material));
  }
}
