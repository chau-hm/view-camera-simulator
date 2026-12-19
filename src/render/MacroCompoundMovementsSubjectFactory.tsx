import * as THREE from "three";
import type { MacroCompoundMovementsPresentation } from "../scenes/presentation/macroCompoundMovements";
import { disposeTeachingSubjectResources } from "./TeachingMaterials";
import { createTuckMaterials, tuckPaperColors } from "./tuckBoxArtwork";
import { createTuckGeometry } from "./tuckBoxGeometry";
import { createTuckDisplay } from "./tuckDisplay";

export type MacroCompoundMovementsAssetRequest = Readonly<{
  presentation: MacroCompoundMovementsPresentation;
}>;

export function createMacroCompoundMovementsGroup({
  presentation,
}: MacroCompoundMovementsAssetRequest): THREE.Group {
  const { tuckBoxes, tuckDimensionsMm } = presentation.geometry;
  const root = new THREE.Group();
  root.name = "macro-compound-movements-subject";
  // This is the common millimetre coordinate frame for both the packages
  // and their supports. Keep all reusable resources within this one mount.
  const display = createTuckDisplay(presentation);
  root.add(display);

  // Supplement the fixed teaching lights at tabletop scale. Keep the
  // shadow camera and light targets in metres outside the mm display.
  const key = new THREE.DirectionalLight(0xfff6e9, 1.42);
  key.position.set(0.36, 0.43, 0.02);
  key.target.position.copy(display.position);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.00008;
  key.shadow.normalBias = 0.00009;
  Object.assign(key.shadow.camera, {
    left: -0.23,
    right: 0.23,
    top: 0.22,
    bottom: -0.22,
    near: 0.1,
    far: 1.2,
  });
  key.shadow.camera.updateProjectionMatrix();
  root.add(key, key.target, new THREE.HemisphereLight(0xfff8eb, 0xcfc2b4, 0.85));

  const parts = createTuckGeometry(tuckDimensionsMm);
  const lining = new THREE.MeshStandardMaterial({ color: 0x161112, roughness: 0.96 });

  for (const [index, box] of tuckBoxes.entries()) {
    const pack = new THREE.Group();
    pack.name = box.targetId;
    pack.position.set(box.u, box.v, box.offsetMm);
    display.add(pack);

    const artwork = createTuckMaterials(index);
    const paper = new THREE.MeshStandardMaterial({
      color: tuckPaperColors[index],
      roughness: 0.82,
    });
    const cut = new THREE.MeshStandardMaterial({
      color: paper.color.clone().lerp(new THREE.Color(0xceac89), 0.3),
      roughness: 0.94,
    });
    const materials: Record<keyof typeof parts, THREE.Material | THREE.Material[]> = {
      front: [artwork.front, cut],
      back: [artwork.back, paper],
      left: [artwork.spine, paper],
      right: [artwork.spine, paper],
      top: [artwork.top, cut],
      bottom: [artwork.bottom, cut],
      flap: paper,
      folds: paper,
      upperLining: lining,
      lowerLining: lining,
    };
    for (const part of Object.keys(parts) as (keyof typeof parts)[]) {
      const mesh = new THREE.Mesh(parts[part], materials[part]);
      mesh.name = `${box.targetId}-${part}`;
      mesh.castShadow = mesh.receiveShadow = true;
      pack.add(mesh);
    }
  }
  return root;
}

export const disposeMacroCompoundMovementsGroup = (group: THREE.Group): void => {
  for (const child of group.children) {
    if (child instanceof THREE.Light) child.dispose();
  }
  disposeTeachingSubjectResources(group);
};
