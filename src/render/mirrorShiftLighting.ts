import { mirrorShiftGeometry } from "../scenes/mirrorShiftGeometry";
import { TEACHING_PRESENTATION_LIGHTING_PROFILE } from "./presentationLightingContract";
import type { ScenePresentationLightingIntent } from "./presentationLighting";

const studioProfile = {
  ...TEACHING_PRESENTATION_LIGHTING_PROFILE,
  id: "mirror-shift-window-daylight",
  fill: { skyColor: "#f3f6ff", groundColor: "#c6ad93", intensity: 1.09 },
  key: { ...TEACHING_PRESENTATION_LIGHTING_PROFILE.key, color: "#fff1db", intensity: 1.58 },
} as const;

export const resolveMirrorShiftPresentationLighting = (): ScenePresentationLightingIntent => ({
  targetMm: { x: 0, y: -380, z: mirrorShiftGeometry.floor.centerZ - 1100 },
  keyOffsetWorld: { x: -3.95, y: 2.53, z: -1.28 },
  profile: studioProfile,
});
