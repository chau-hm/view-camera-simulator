import * as THREE from "three";
import type { InteriorCornerModernistVariationPlan } from "../../scenes/interiorCornerModernistVariation";
import { modernistBox, modernistGroup, modernistLathe, modernistMesh, modernistStrut } from "./ModernistParts";
import { toWorld } from "../rttUtils";

/** Low-cost structural witnesses for the planned furniture dressing. */
export function addModernistCollection(root: THREE.Group, plan: InteriorCornerModernistVariationPlan) {
  const clay = new THREE.MeshStandardMaterial({ color: "#ab9d89", roughness: 0.9 });
  const collection = modernistGroup(root, "collection", [0, 0, 0]);
  for (const prop of plan.props) {
    const { x, y, z } = prop.positionMm;
    const { width, height, depth } = prop.dimensionsMm;
    const group = modernistGroup(collection, "v3-" + prop.id, [x, y, z]);
    group.rotation.y = THREE.MathUtils.degToRad(prop.yawDeg);
    switch (prop.family) {
      case "urn":
      case "bottle":
      case "bowl": {
        const neck = prop.family === "urn" ? 0.28 : prop.family === "bottle" ? 0.13 : 0.49;
        const belly = prop.family === "bowl" ? 0.89 : prop.family === "bottle" ? 0.27 : 0.46;
        const shape = modernistLathe([
          [0, 0], [width * 0.25, 0], [width / 2, height * belly],
          [width * neck, height], [width * (neck - 0.04), height],
          [width * (neck - 0.04), height * 0.8], [0, height * 0.8],
        ], 14);
        shape.scale(1, 1, depth / width);
        modernistMesh(group, prop.id + "-silhouette", shape, clay, [0, 0, 0]);
        break;
      }
      case "branch-vessel": {
        const heightVessel = height * 0.41;
        const profile = modernistLathe([
          [0, 0], [width * 0.12, 0], [width * 0.22, heightVessel * 0.47],
          [width * 0.12, heightVessel], [0, heightVessel],
        ], 14);
        modernistMesh(group, prop.id + "-silhouette", profile, clay, [0, 0, 0]);
        for (const [index, [side, along, lift]] of [
          [-0.46, -0.18, 0.89], [-0.28, 0.19, 0.99], [0.01, -0.33, 0.93],
          [0.26, 0.18, 0.75], [0.45, 0.27, 0.81],
        ].entries()) {
          modernistStrut(group, prop.id + "-stem-" + index, [0, heightVessel * 0.91, 0],
            [side * width, lift * height, along * depth], 4, 2, clay, 5);
        }
        break;
      }
      case "sculpture": {
        const plinth = height * 0.17;
        modernistBox(group, prop.id + "-plinth", [width, plinth, depth], [0, plinth / 2, 0], clay);
        const loop = new THREE.TorusGeometry(toWorld(1), toWorld(0.29), 6, 16);
        loop.scale(toWorld(width / 2) / toWorld(1.29), toWorld((height - plinth) / 2) / toWorld(1.29), depth / 3);
        modernistMesh(group, prop.id + "-form", loop, clay, [0, (height + plinth) / 2, 0]);
        break;
      }
      case "books": {
        let bottom = 0;
        for (const [index, volume] of (prop.volumes ?? []).entries()) {
          modernistBox(group, prop.id + "-volume-" + index,
            [volume.width, volume.height, volume.depth],
            [0, bottom + volume.height / 2, 0], clay, 2);
          bottom += volume.height;
        }
        break;
      }
      case "cushion":
        modernistBox(group, prop.id + "-silhouette", [width, height, depth], [0, height / 2, 0], clay, 27);
        break;
    }
  }
}
