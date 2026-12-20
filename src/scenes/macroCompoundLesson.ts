import type { TaskDefinition } from "../types/task";
import type { CameraMovementField } from "../types/scene";
import { MACRO_COMPOUND_MOVEMENTS_ID } from "./macroCompoundMovementsGeometry";

// Observe is the standard free scene entry with ?lesson=1.
export const compoundStages = [
  "rearTilt",
  "rearSwing",
  "frontTilt",
  "frontSwing",
  "refine",
  "aperture",
] as const;
export type CompoundStage = (typeof compoundStages)[number];

export const compoundTaskIds = {
  rearTilt: "macro-compound-rear-tilt-01",
  rearSwing: "macro-compound-rear-swing-01",
  frontTilt: "macro-compound-front-tilt-01",
  frontSwing: "macro-compound-front-swing-01",
  refine: "macro-compound-refine-01",
  aperture: "macro-compound-aperture-01",
} as const;

export const compoundStageFor = (id: string | null | undefined) =>
  compoundStages.find((stage) => compoundTaskIds[stage] === id);

type Control = TaskDefinition["enabledControls"][number];
export const compoundMovementControls: Partial<Record<CameraMovementField, Control>> = {
  rearTiltDeg: "rearTilt",
  rearSwingDeg: "rearSwing",
  frontTiltDeg: "tilt",
  frontSwingDeg: "swing",
};

export const compoundEdits: Record<CompoundStage, Control[]> = {
  rearTilt: ["rearTilt"],
  rearSwing: ["rearTilt", "rearSwing"],
  frontTilt: ["tilt"],
  frontSwing: ["tilt", "swing"],
  refine: ["tilt", "swing", "focusDistance"],
  aperture: ["aperture"],
};

export const compoundTasks = compoundStages.map((stage): TaskDefinition => ({
  id: compoundTaskIds[stage],
  sceneId: MACRO_COMPOUND_MOVEMENTS_ID,
  mode: "guided",
  enabledControls: [...compoundEdits[stage], "geometryView"],
  constraints: {},
  criteria: [{ type: "macro-compound", stage, id: compoundTaskIds[stage] }],
  initialViewState: { showOpticalGeometry: stage === "frontTilt" || stage === "frontSwing" },
}));
