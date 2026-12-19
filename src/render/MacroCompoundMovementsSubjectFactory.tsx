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
  disposeTeachingSubjectResources(group);
};
