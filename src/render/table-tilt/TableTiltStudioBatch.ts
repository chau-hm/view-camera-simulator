import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Merge compatible direct mesh parts in one decorative assembly. Call with
 * subject-owned geometries. The group and nested placement anchors stay intact.
 */
export function batchStudioParts(group: THREE.Group): void {
  const buckets = new Map<string, THREE.Mesh[]>();
  for (const child of group.children) {
    if (!(child instanceof THREE.Mesh) || Array.isArray(child.material) || child.children.length || !child.visible) {
      continue;
    }
    const geometry: THREE.BufferGeometry = child.geometry;
    const layout = Object.entries(geometry.attributes)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, attribute]) => [name, attribute.itemSize, attribute.normalized, attribute.array.constructor.name]);
    const key = JSON.stringify([
      child.material.uuid, layout, child.layers.mask, child.castShadow, child.receiveShadow, child.renderOrder,
    ]);
    const bucket = buckets.get(key) ?? [];
    bucket.push(child);
    buckets.set(key, bucket);
  }

  const removed = new Set<THREE.BufferGeometry>();
  for (const parts of buckets.values()) {
    if (parts.length < 2) continue;
    const transformed = parts.map(part => {
      part.updateMatrix();
      const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
      return geometry.applyMatrix4(part.matrix);
    });
    const combined = mergeGeometries(transformed);
    transformed.forEach(geometry => geometry.dispose());
    if (!combined) throw new Error(`Incompatible mesh parts in ${group.name}`);

    const first = parts[0];
    const mesh = new THREE.Mesh(combined, first.material);
    mesh.name = first.name ? `${first.name}-batch` : `${group.name}-batch`;
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.layers.mask = first.layers.mask;
    mesh.renderOrder = first.renderOrder;
    group.add(mesh);
    for (const part of parts) {
      removed.add(part.geometry);
      group.remove(part);
    }
  }

  let root: THREE.Object3D = group;
  while (root.parent) root = root.parent;
  root.traverse(object => {
    if (object instanceof THREE.Mesh) removed.delete(object.geometry);
  });
  removed.forEach(geometry => geometry.dispose());
}
