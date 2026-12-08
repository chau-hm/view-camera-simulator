import * as THREE from "three";
import { modernistBox, modernistGroup } from "./ModernistParts";
import { mapModernistTimberGrain } from "./ModernistSurfaces";

/** Preview-only daylight edge. The near portion stays open for the Observer. */
export const windowBoundaryMm = {
  x: -2705,
  nearZ: 7860,
  rearZ: 10910,
  headY: 4055,
  sillHeight: 250,
  mullionWidth: 72,
} as const;

export function addModernistDaylightBoundary(
  root: THREE.Group,
  floorY: number,
  timber: THREE.Material,
  lining: THREE.Material,
) {
  const { x, nearZ, rearZ, headY, sillHeight, mullionWidth } = windowBoundaryMm;
  const opening = modernistGroup(root, "daylight-window", [0, 0, 0]);
  const width = rearZ - nearZ;
  const middleZ = (nearZ + rearZ) / 2;
  const sillTop = floorY + sillHeight;
  const inset = new THREE.MeshStandardMaterial({ color: "#574435", roughness: 0.93 });
  const headDepth = 108;
  const jambHeight = headY - headDepth - sillTop;
  const jambY = sillTop + jambHeight / 2;

  modernistBox(opening, "window-plinth", [190, sillHeight - 62, width],
    [x, floorY + (sillHeight - 62) / 2, middleZ], lining);
  const sill = modernistBox(opening, "window-sill", [222, 62, width],
    [x - 12, sillTop - 31, middleZ], timber, 3);
  const head = modernistBox(opening, "window-head", [170, headDepth, width],
    [x, headY - headDepth / 2, middleZ], timber, 2);

  mapModernistTimberGrain(sill.geometry, "z");
  mapModernistTimberGrain(head.geometry, "z");

  const jambThickness = 103;
  const posts = [
    { z: nearZ + jambThickness / 2, width: jambThickness },
    { z: nearZ + width / 3, width: mullionWidth },
    { z: nearZ + 2 * width / 3, width: mullionWidth },
    { z: rearZ - jambThickness / 2, width: jambThickness },
  ];
  posts.forEach((post, index) => {
    const jamb = modernistBox(opening, `window-post-${index}`, [150, jambHeight, post.width],
      [x, jambY, post.z], timber, 2);
    mapModernistTimberGrain(jamb.geometry, "y", 280);
    for (const [side, sign] of [["near", -1], ["rear", 1]] as const) {
      if ((index === 0 && sign === -1) || (index === posts.length - 1 && sign === 1)) continue;
      modernistBox(opening, `window-post-rebate-${index}-${side}`, [42, jambHeight, 16],
        [x - 24, jambY, post.z + sign * (post.width / 2 + 8)], inset);
    }
  });

  for (const height of [720, 2440]) {
    for (let bay = 0; bay < posts.length - 1; bay++) {
      const left = posts[bay];
      const right = posts[bay + 1];
      const from = left.z + left.width / 2;
      const to = right.z - right.width / 2;
      const transom = modernistBox(opening, `window-transom-${height}-${bay}`, [125, 64, to - from],
        [x, height, (from + to) / 2], timber, 2);
      mapModernistTimberGrain(transom.geometry, "z", 280);
    }
  }
}

/** A qualitative window fill owned by the preview subject in both renderers. */
export function addModernistDaylightFill(root: THREE.Group) {
  const fill = new THREE.DirectionalLight("#f5f7ff", 0.72);
  fill.name = "interior-corner-window-daylight";
  fill.position.set(-5.1, 3.75, 7.55);
  fill.target.position.set(0.2, 0.65, 9.2);
  // The shared key still owns the contact shadows. The broad window fill
  // avoids adding a second, sharp mullion pattern over the teaching wall.
  fill.castShadow = false;
  root.add(fill, fill.target);
}
