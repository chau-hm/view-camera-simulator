import { mirrorShiftGeometry } from "../scenes/mirrorShiftGeometry";
import { TEACHING_PRESENTATION_LIGHTING_PROFILE } from "./presentationLightingContract";
import type { ScenePresentationLightingIntent } from "./presentationLighting";

const studioProfile = {
  ...TEACHING_PRESENTATION_LIGHTING_PROFILE,
  id: "mirror-shift-window-daylight",
  fill: { skyColor: "#f2f5ff", groundColor: "#bdb8ad", intensity: 0.87 },
  key: { ...TEACHING_PRESENTATION_LIGHTING_PROFILE.key, color: "#fff7eb", intensity: 1.28 },
} as const;

export const resolveMirrorShiftPresentationLighting = (): ScenePresentationLightingIntent => ({
  targetMm: { x: 0, y: -380, z: mirrorShiftGeometry.floor.centerZ - 1100 },
  keyOffsetWorld: { x: -3.95, y: 2.53, z: -1.28 },
  profile: studioProfile,
});
