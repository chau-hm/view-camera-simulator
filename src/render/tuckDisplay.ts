import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { MacroCompoundMovementsPresentation } from "../scenes/presentation/macroCompoundMovements";
import { createMacroMaterial } from "./MacroSubjectMaterials";
import { toWorld } from "./rttUtils";

export function createTuckDisplay({ geometry }: MacroCompoundMovementsPresentation) {
  const { tuckFrame, displayOriginMm, displayStageMm, tuckBoxes, tuckDimensionsMm } = geometry;
  const { halfWidth, floor, front, back, top, bottom, lip } = displayStageMm;
  const stage = new THREE.Group();
  stage.name = "tuck-display";
  stage.position.copy(displayOriginMm).multiplyScalar(toWorld(1));
  stage.scale.setScalar(toWorld(1));
  stage.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(
      new THREE.Vector3().copy(tuckFrame.u),
      new THREE.Vector3().copy(tuckFrame.v),
      new THREE.Vector3().copy(tuckFrame.normal),
    ),
  );
  const slate = createMacroMaterial({
    color: "#675c53",
    roughness: 0.91,
    metalness: 0,
    seed: 290,
    repeat: [12, 8],
  });
  const wall = createMacroMaterial({
    color: "#554d48",
    roughness: 0.94,
    metalness: 0,
    seed: 299,
    repeat: [18, 12],
  });
  // Vary the stone pigment without baking light or shadows.
  const grain = new Uint8Array(256 * 256 * 4);
  let seed = 30219;
  for (let i = 0; i < grain.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const tint = 192 + (seed >>> 26);
    grain.set([tint, tint, tint, 255], i);
  }
  const stone = new THREE.DataTexture(grain, 256, 256);
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  stone.minFilter = THREE.LinearMipmapLinearFilter;
  stone.magFilter = THREE.LinearFilter;
  stone.generateMipmaps = true;
  stone.needsUpdate = true;
  stone.repeat.set(2, 2);
  slate.map = stone;
  wall.map = stone;
  // Single sided studio flats leave the back and underside inspectable.
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2 * halfWidth, top - bottom), wall);
  backdrop.name = "studio-flat";
  backdrop.rotation.y = Math.PI;
  backdrop.position.set(0, (top + bottom) / 2, back);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(2 * halfWidth, back - front), slate);
  table.name = "slate-shelf";
  table.rotation.x = -Math.PI / 2;
  table.position.set(0, floor, (back + front) / 2);
  table.receiveShadow = true;
  const edge = new THREE.Mesh(new THREE.PlaneGeometry(2 * halfWidth, floor - lip), slate);
  edge.name = "slate-fascia";
  edge.rotation.y = Math.PI;
  edge.position.set(0, (floor + lip) / 2, front);
  stage.add(backdrop, table, edge);

  for (const box of tuckBoxes) {
    const rise = box.riserHeightMm;
    if (!rise) continue;
    const plinth = new THREE.Mesh(
      new RoundedBoxGeometry(
        tuckDimensionsMm.width + 4,
        rise,
        tuckDimensionsMm.depth + 10,
        2,
        0.65,
      ),
      slate,
    );
    plinth.position.set(box.u, floor + rise / 2, box.offsetMm + tuckDimensionsMm.depth / 2);
    plinth.name = box.targetId + "-plinth";
    plinth.castShadow = plinth.receiveShadow = true;
    stage.add(plinth);
  }
  return stage;
}
