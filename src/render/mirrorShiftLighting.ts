import { mirrorShiftGeometry } from "../scenes/mirrorShiftGeometry";
import { DEFAULT_PRESENTATION_LIGHTING_PLACEMENT } from "./presentationLightingContract";
import type { ScenePresentationLightingIntent } from "./presentationLighting";

const [keyX, keyY, keyZ] = DEFAULT_PRESENTATION_LIGHTING_PLACEMENT.keyOffsetWorld;

export const resolveMirrorShiftPresentationLighting = (): ScenePresentationLightingIntent => ({
  targetMm: {
    x: mirrorShiftGeometry.mirror.center.x,
    y: mirrorShiftGeometry.mirror.center.y,
    z: mirrorShiftGeometry.floor.centerZ,
  },
  keyOffsetWorld: { x: keyX, y: keyY, z: keyZ },
});
