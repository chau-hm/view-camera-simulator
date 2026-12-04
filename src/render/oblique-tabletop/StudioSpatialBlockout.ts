import * as THREE from "three";
import type { ObliqueTabletopStudioPlan } from "../../scenes/obliqueTabletopStudioVariation";
import { toWorld } from "../rttUtils";
import { box, consolidateParts, matte } from "./construction";

/** Temporary neutral regional massing used for the Phase D.6 blockout gate.
 * Each composition is floor-supported and stays inside its planned envelope. */
export function addStudioSpatialBlockout(room: THREE.Group, plan: ObliqueTabletopStudioPlan): void {
  const item = plan.spatialAssemblies.find((entry) => entry.id === "spatial/rear-feature");
  if (!item) return;
  const group = new THREE.Group();
  group.name = "oblique-tabletop-spatial-rear-feature";
  group.userData.spatialAssembly = item;
  const body = matte("#b1aea5", 0.9);
  const edge = matte("#767c79", 0.85);
  const light = matte("#d7d6cf", 0.94);
  const { width: w, height: h, depth: d } = item.dimensionsMm;
  const bottom = -h / 2;
  const put = (material: THREE.Material, size: [number, number, number], p: [number, number, number], name = "") => box(group, material, size, p, name);
  const plinth = (width = w, x = 0) => put(edge, [width, 80, d], [x, bottom + 40, 0], "spatial-feature-floor-plinth");
  if (item.family === "presentation-display") {
    // Long low architectural display supported by a continuous plinth.
    plinth();
    put(body, [w, 900, d], [0, bottom + 530, 0]);
    put(light, [w, 80, d], [0, bottom + 1020, 0]);
    // A raised continuous showcase makes its horizontal presentation legible
    // above the teaching board, while the cabinet supports both uprights.
    for (const x of [-w * 0.38, w * 0.38]) {
      put(edge, [110, 640, d * 0.20], [x, bottom + 1380, d * 0.27]);
    }
    put(body, [w, 80, d * 0.70], [0, bottom + 1740, d * 0.10]);
    for (const [x, height] of [[-w * 0.31, 700], [0, 1100], [w * 0.31, 800]]) {
      put(light, [w * 0.2, height, d * 0.55], [x, bottom + 1780 + height / 2, d * 0.10]);
    }
  } else if (item.family === "drawing-archive") {
    // Tall archive tower with a lower adjoining flat-file mass.
    plinth();
    put(body, [w * 0.58, h - 80, d], [-w * 0.21, bottom + 80 + (h - 80) / 2, 0]);
    put(light, [w * 0.42, h * 0.58, d], [w * 0.29, bottom + 80 + h * 0.29, 0]);
    for (const level of [0.2, 0.34, 0.48, 0.62, 0.76]) {
      put(edge, [w * 0.53, 30, 22], [-w * 0.21, bottom + h * level, -d / 2]);
    }
  } else if (item.family === "fabrication-stock") {
    // Open structural rack with stacked board stock and working shelf.
    plinth();
    for (const x of [-w / 2 + 70, w / 2 - 70]) {
      put(edge, [140, h - 80, d], [x, bottom + 80 + (h - 80) / 2, 0]);
    }
    for (const y of [0.28, 0.53, 0.78, 0.98]) {
      put(body, [w - 280, 85, d], [0, bottom + h * y - 42.5, 0]);
    }
    for (const x of [-w * 0.3, -w * 0.13, w * 0.04]) {
      put(light, [w * 0.13, h * 0.4, d * 0.7], [x, bottom + h * 0.28 + h * 0.2, 0]);
    }
  } else if (item.family === "collaborative-critique") {
    // One solid, broad pin-up plane distinguishes critique from the open
    // fabrication rack. Two large sheets meet the plane's front face.
    plinth();
    for (const x of [-w * 0.38, w * 0.38]) {
      put(edge, [130, h * 0.39 - 80, d * 0.28], [x, bottom + 80 + (h * 0.39 - 80) / 2, 0]);
    }
    put(body, [w, h * 0.60, 180], [0, bottom + h * 0.69, 0]);
    for (const x of [-w * 0.24, w * 0.24]) {
      put(light, [w * 0.43, h * 0.42, 60], [x, bottom + h * 0.69, -120]);
      // Paired workstations share the plinth and stand below the critique board.
      put(body, [w * 0.40, 100, d * 0.75], [x, bottom + h * 0.27, -d * 0.08]);
      for (const dx of [-w * 0.15, w * 0.15]) {
        put(edge, [90, h * 0.27 - 130, 100], [x + dx, bottom + 80 + (h * 0.27 - 130) / 2, -d * 0.25]);
      }
    }
  } else {
    // Guided keeps a balanced lower archive and work-model display.
    plinth();
    put(body, [w * 0.48, 1100, d], [-w * 0.26, bottom + 630, 0]);
    put(light, [w * 0.43, 95, d], [w * 0.26, bottom + 1080, 0]);
    for (const x of [w * 0.09, w * 0.4]) put(edge, [120, 952.5, 120], [x, bottom + 556.25, 0]);
    put(light, [w * 0.2, 600, d * 0.7], [w * 0.26, bottom + 1427.5, 0]);
  }
  consolidateParts(group);
  group.position.set(toWorld(item.positionMm.x), toWorld(item.positionMm.y), toWorld(item.positionMm.z));
  group.rotation.y = THREE.MathUtils.degToRad(item.rotationYDeg);
  room.add(group);
}
