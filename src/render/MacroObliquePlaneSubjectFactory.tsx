import * as THREE from "three";
import { unzlibSync } from "three/addons/libs/fflate.module.js";
import { toWorld } from "./rttUtils";
import { disposeTeachingSubjectResources } from "./TeachingMaterials";
import { createMacroMaterial } from "./MacroSubjectMaterials";
import type { MacroObliquePlanePresentation } from "../scenes/presentation/macroObliquePlane";
import { addComponents, mountingHoles } from "./macro-oblique/components";
import front from "./macro-oblique/front.rgba.b64?raw";
import rear from "./macro-oblique/rear.rgba.b64?raw";

export type MacroObliquePlaneAssetRequest = Readonly<{
  presentation: MacroObliquePlanePresentation;
}>;

// Synchronous, bottom-up albedo maps. No external loader or partially textured frame.
function mask(side: "front" | "rear", width: number, height: number) {
  const scale = side === "rear" ? 16 : 12;
  const packed = Uint8Array.from(atob(side === "rear" ? rear : front), (c) => c.charCodeAt(0));
  const pixels = unzlibSync(packed);
  if (pixels.length !== width * height * scale ** 2 * 4) throw new Error("Invalid PCB mask");
  const map = new THREE.DataTexture(pixels, width * scale, height * scale);
  map.name = "cm5-" + side;
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  const material = createMacroMaterial({
    color: 0xffffff,
    metalness: 0.04,
    roughness: 0.52,
    // Preserve the component-side print through the material-local ambient lift.
    emissiveIntensity: side === "front" ? 0.16 : 0,
    seed: 101,
    repeat: [12, 7],
  });
  material.map = map;
  if (side === "front") material.emissiveMap = map;
  return material;
}

function substrate(width: number, height: number, depth: number) {
  const shape = new THREE.Shape();
  const r = 3.5;
  shape.moveTo(r, 0);
  shape.lineTo(width - r, 0);
  shape.absarc(width - r, -r, r, Math.PI / 2, 0, true);
  shape.lineTo(width, r - height);
  shape.absarc(width - r, r - height, r, 0, -Math.PI / 2, true);
  shape.lineTo(r, -height);
  shape.absarc(r, r - height, r, -Math.PI / 2, -Math.PI, true);
  shape.lineTo(0, -r);
  shape.absarc(r, -r, r, Math.PI, Math.PI / 2, true);
  for (const [u, v, radius] of mountingHoles) {
    const hole = new THREE.Path();
    hole.absarc(u, -v, radius, 0, Math.PI * 2);
    shape.holes.push(hole);
  }
  const solid = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 });
  // ExtrudeGeometry emits the two equal cap ranges followed by the walls.
  const [caps, walls] = solid.groups;
  solid.clearGroups();
  solid.addGroup(0, caps.count / 2, 0);
  solid.addGroup(caps.count / 2, caps.count / 2, 1);
  solid.addGroup(walls.start, walls.count, 2);
  const { position, uv } = solid.attributes;
  for (let i = 0; i < caps.count; i++) {
    uv.setXY(i, position.getX(i) / width, 1 + position.getY(i) / height);
  }
  const edge = new THREE.MeshStandardMaterial({ color: 0xc9b078, roughness: 0.8 });
  const board = new THREE.Mesh(solid, [mask("rear", width, height), mask("front", width, height), edge]);
  board.name = "macro-oblique-base-plate";
  return board;
}

export function createMacroObliquePlaneGroup({ presentation }: MacroObliquePlaneAssetRequest): THREE.Group {
  const geometry = presentation.geometry;
  const { x: height, y: width, thickness } = geometry.MACRO_OBLIQUE_PLATE_DIMENSIONS_MM;
  const root = new THREE.Group();
  root.name = "macro-oblique-plane-subject";
  root.position.z = toWorld(geometry.MACRO_OBLIQUE_PLANE_SURFACE_CENTER_Z_MM);
  root.rotation.x = geometry.MACRO_OBLIQUE_PLANE_SURFACE_ANGLE_RAD;

  // Turn over about local +u, then turn into portrait. In the tilted frame,
  // (u, -v, z) maps to (datum.v - v, u - datum.u, thickness - z).
  // Thus the populated cap (z = thickness) is exactly on the teaching plane.
  const datum = geometry.MACRO_OBLIQUE_BOARD_DATUM_MM;
  const assembly = new THREE.Group();
  assembly.name = "macro-oblique-plane-plate-assembly";
  assembly.rotation.set(Math.PI, 0, Math.PI / 2, "ZXY");
  assembly.position.set(toWorld(datum.v), toWorld(-datum.u), toWorld(thickness));
  assembly.scale.setScalar(toWorld(1));
  assembly.add(substrate(width, height, thickness));
  addComponents(assembly, thickness);
  root.add(assembly);
  return root;
}

export const disposeMacroObliquePlaneGroup = (group: THREE.Group): void => {
  disposeTeachingSubjectResources(group);
};
