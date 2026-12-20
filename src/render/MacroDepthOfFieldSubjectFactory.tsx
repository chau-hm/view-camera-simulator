import { Group, Matrix4, Vector3 } from "three";
import { vecToWorld, WORLD_SCALE } from "./rttUtils";
import { disposeTeachingSubjectResources } from "./TeachingMaterials";
import type { MacroDepthOfFieldPresentation } from "../scenes/presentation/macroDepthOfField";
import { batchDetails, createParts, finishes, type Parts } from "./hasselblad/parts";
import { housing, mount, tripod } from "./hasselblad/housing";
import { magazine } from "./hasselblad/magazine";
import { electronics } from "./hasselblad/electronics";
import { mechanism } from "./hasselblad/mechanism";

export type MacroDepthOfFieldAssetRequest = Readonly<{
  presentation: MacroDepthOfFieldPresentation;
}>;

export function createMacroDepthOfFieldGroup({ presentation }: MacroDepthOfFieldAssetRequest): Group {
  const { macroBodyFrame: frame, macroBodyToWorldMm } = presentation.geometry;
  const root = new Group();
  root.name = "macro-depth-of-field-subject";
  root.scale.setScalar(WORLD_SCALE);
  root.position.set(...vecToWorld(macroBodyToWorldMm({ x: 0, y: 0, z: 0 })));
  root.setRotationFromMatrix(
    new Matrix4().makeBasis(new Vector3().copy(frame.x), new Vector3().copy(frame.y), new Vector3().copy(frame.z)),
  );
  const palette = finishes();
  function assembly(name: string, build: (p: Parts) => void) {
    const group = new Group();
    group.name = name;
    root.add(group);
    build(createParts(group, palette));
    batchDetails(group);
    return group;
  }
  assembly("body-and-back", housing);
  assembly("tripod", tripod).rotation.x = Math.PI / 2;
  assembly("a12-winding", magazine);
  assembly("body-winding", mechanism);
  assembly("electronic-side", electronics).rotation.y = Math.PI;
  const front = new Group();
  front.name = "lens-mount";
  front.rotation.y = Math.PI / 2;
  mount(front, palette);
  root.add(front);
  return root;
}
export const disposeMacroDepthOfFieldGroup = (group: Group): void => {
  disposeTeachingSubjectResources(group);
};
