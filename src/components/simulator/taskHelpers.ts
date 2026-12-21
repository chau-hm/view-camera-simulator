import type { TaskEvaluation, TaskCriteriaEvaluation } from "../../types/task";
import {
  simulatorMessageKeys,
  type FreePracticeMessageKey,
} from "../../i18n/simulatorMessageKeys";
import {
  guidedTaskMessageKeys,
  type GuidedTaskMessageKey,
} from "../../i18n/guidedTaskMessageKeys";

export type FreePracticeGuidanceKeys = {
  objectiveKey: FreePracticeMessageKey;
  bulletKeys: readonly FreePracticeMessageKey[];
};

export type FreePracticeFeedbackKey = {
  observationKey: FreePracticeMessageKey;
};

const genericGuidance: FreePracticeGuidanceKeys = {
  objectiveKey: simulatorMessageKeys.freePractice.generic.objective,
  bulletKeys: [],
};

const guidanceByScene: Record<string, FreePracticeGuidanceKeys> = {
  "macro-bellows-extension": {
    objectiveKey: simulatorMessageKeys.freePractice.macroBellowsExtension.objective,
    bulletKeys: [
      simulatorMessageKeys.freePractice.macroBellowsExtension.bullets.focus,
      simulatorMessageKeys.freePractice.macroBellowsExtension.bullets.grid,
      simulatorMessageKeys.freePractice.macroBellowsExtension.bullets.consequences,
      simulatorMessageKeys.freePractice.macroBellowsExtension.bullets.capacity,
    ],
  },
  "understanding-camera-movements": {
    objectiveKey: simulatorMessageKeys.freePractice.understanding.objective,
    bulletKeys: [
      simulatorMessageKeys.freePractice.understanding.bullets.viewpoint,
      simulatorMessageKeys.freePractice.understanding.bullets.tilt,
      simulatorMessageKeys.freePractice.understanding.bullets.verticalFraming,
      simulatorMessageKeys.freePractice.understanding.bullets.compare,
    ],
  },
  "focus-fundamentals-two-targets": {
    objectiveKey: simulatorMessageKeys.freePractice.focusFundamentals.objective,
    bulletKeys: [
      simulatorMessageKeys.freePractice.focusFundamentals.bullets.focusDistance,
      simulatorMessageKeys.freePractice.focusFundamentals.bullets.readouts,
      simulatorMessageKeys.freePractice.focusFundamentals.bullets.compare,
    ],
  },
  "architecture-rise": {
    objectiveKey: simulatorMessageKeys.freePractice.architectureRise.objective,
    bulletKeys: [
      simulatorMessageKeys.freePractice.architectureRise.bullets.rise,
      simulatorMessageKeys.freePractice.architectureRise.bullets.level,
      simulatorMessageKeys.freePractice.architectureRise.bullets.focus,
    ],
  },
  "architecture-foreground": {
    objectiveKey: simulatorMessageKeys.freePractice.architectureForeground.objective,
    bulletKeys: [
      simulatorMessageKeys.freePractice.architectureForeground.bullets.framing,
      simulatorMessageKeys.freePractice.architectureForeground.bullets.rise,
      simulatorMessageKeys.freePractice.architectureForeground.bullets.tilt,
      simulatorMessageKeys.freePractice.architectureForeground.bullets.focus,
      simulatorMessageKeys.freePractice.architectureForeground.bullets.aperture,
    ],
  },
  "interior-corner": {
    objectiveKey: simulatorMessageKeys.freePractice.interiorCorner.objective,
    bulletKeys: [
      simulatorMessageKeys.freePractice.interiorCorner.bullets.framing,
      simulatorMessageKeys.freePractice.interiorCorner.bullets.rise,
      simulatorMessageKeys.freePractice.interiorCorner.bullets.depth,
      simulatorMessageKeys.freePractice.interiorCorner.bullets.focus,
    ],
  },
  "oblique-architecture": {
    objectiveKey: simulatorMessageKeys.freePractice.obliqueArchitecture.objective,
    bulletKeys: [
      simulatorMessageKeys.freePractice.obliqueArchitecture.bullets.level,
      simulatorMessageKeys.freePractice.obliqueArchitecture.bullets.framing,
      simulatorMessageKeys.freePractice.obliqueArchitecture.bullets.depth,
    ],
  },
  "table-tilt": {
    objectiveKey: simulatorMessageKeys.freePractice.tableTilt.objective,
    bulletKeys: [
      simulatorMessageKeys.freePractice.tableTilt.bullets.focus,
      simulatorMessageKeys.freePractice.tableTilt.bullets.tilt,
      simulatorMessageKeys.freePractice.tableTilt.bullets.patches,
      simulatorMessageKeys.freePractice.tableTilt.bullets.aperture,
    ],
  },
  "shelf-swing": {
    objectiveKey: simulatorMessageKeys.freePractice.shelfSwing.objective,
    bulletKeys: [
      simulatorMessageKeys.freePractice.shelfSwing.bullets.start,
      simulatorMessageKeys.freePractice.shelfSwing.bullets.geometry,
      simulatorMessageKeys.freePractice.shelfSwing.bullets.refine,
      simulatorMessageKeys.freePractice.shelfSwing.bullets.compare,
    ],
  },
  "oblique-tabletop": {
    objectiveKey: simulatorMessageKeys.freePractice.obliqueTabletop.objective,
    bulletKeys: [
      simulatorMessageKeys.freePractice.obliqueTabletop.bullets.focusDistance,
      simulatorMessageKeys.freePractice.obliqueTabletop.bullets.tilt,
      simulatorMessageKeys.freePractice.obliqueTabletop.bullets.refocus,
      simulatorMessageKeys.freePractice.obliqueTabletop.bullets.remaining,
      simulatorMessageKeys.freePractice.obliqueTabletop.bullets.geometry,
    ],
  },
  "mirror-shift": {
    objectiveKey: simulatorMessageKeys.freePractice.mirrorShift.objective,
    bulletKeys: [
      simulatorMessageKeys.freePractice.mirrorShift.bullets.position,
      simulatorMessageKeys.freePractice.mirrorShift.bullets.viewpoint,
      simulatorMessageKeys.freePractice.mirrorShift.bullets.framing,
      simulatorMessageKeys.freePractice.mirrorShift.bullets.parallax,
    ],
  },
};

export function getFreePracticeGuidanceKeys(sceneId: string | undefined): FreePracticeGuidanceKeys {
  return (sceneId && guidanceByScene[sceneId]) || genericGuidance;
}

const genericFeedback: FreePracticeFeedbackKey = {
  observationKey: simulatorMessageKeys.freePractice.generic.observation,
};

const feedbackByScene: Record<string, FreePracticeFeedbackKey> = {
  "macro-bellows-extension": {
    observationKey: simulatorMessageKeys.freePractice.macroBellowsExtension.observation,
  },
  "understanding-camera-movements": {
    observationKey: simulatorMessageKeys.freePractice.understanding.observation,
  },
  "focus-fundamentals-two-targets": {
    observationKey: simulatorMessageKeys.freePractice.focusFundamentals.observation,
  },
  "architecture-rise": {
    observationKey: simulatorMessageKeys.freePractice.architectureRise.observation,
  },
  "architecture-foreground": {
    observationKey: simulatorMessageKeys.freePractice.architectureForeground.observation,
  },
  "interior-corner": {
    observationKey: simulatorMessageKeys.freePractice.interiorCorner.observation,
  },
  "oblique-architecture": {
    observationKey: simulatorMessageKeys.freePractice.obliqueArchitecture.observation,
  },
  "table-tilt": {
    observationKey: simulatorMessageKeys.freePractice.tableTilt.observation,
  },
  "shelf-swing": {
    observationKey: simulatorMessageKeys.freePractice.shelfSwing.observation,
  },
  "oblique-tabletop": {
    observationKey: simulatorMessageKeys.freePractice.obliqueTabletop.observation,
  },
  "mirror-shift": {
    observationKey: simulatorMessageKeys.freePractice.mirrorShift.observation,
  },
};

export function getFreePracticeFeedbackKey(sceneId: string | undefined): FreePracticeFeedbackKey {
  return (sceneId && feedbackByScene[sceneId]) || genericFeedback;
}

export function getFeedbackStatus(mode: string, evaluation: TaskEvaluation | null): GuidedTaskMessageKey {
  if (mode !== "guided") return guidedTaskMessageKeys.common.notStarted;
  if (!evaluation) return guidedTaskMessageKeys.common.notStarted;
  if (evaluation.status === "passed") return guidedTaskMessageKeys.common.completed;
  return guidedTaskMessageKeys.common.inProgress;
}

export function getPassedCriteriaCount(evaluation: TaskEvaluation | null): {
  passed: number;
  total: number;
} {
  if (!evaluation) return { passed: 0, total: 0 };
  const total = evaluation.criteria.length;
  const passed = evaluation.criteria.filter((c) => c.passed).length;
  return { passed, total };
}

export function getPrimaryFailedCriterion(
  evaluation: TaskEvaluation | null,
): TaskCriteriaEvaluation | null {
  if (!evaluation) return null;
  const failed = evaluation.criteria.find((c) => !c.passed);
  return failed ?? null;
}

export type FinalCameraStateLine = {
  labelKey: GuidedTaskMessageKey;
  value: string;
};

export function formatFinalCameraState(finalState?: {
  rearTiltDeg?: number;
  rearSwingDeg?: number;
  frontRiseMm?: number;
  frontTiltDeg?: number;
  frontSwingDeg?: number;
  focusDistanceMm?: number;
  aperture?: number;
  frontShiftMm?: number;
  mirrorShiftLessonState?: { rigLateralMm?: number };
} | null): FinalCameraStateLine[] {
  if (!finalState) return [];
  const lines: FinalCameraStateLine[] = [
    { labelKey: guidedTaskMessageKeys.controls.rise, value: `${finalState.frontRiseMm ?? 0} mm` },
    { labelKey: guidedTaskMessageKeys.controls.tilt, value: `${finalState.frontTiltDeg ?? 0}°` },
    { labelKey: guidedTaskMessageKeys.controls.swing, value: `${finalState.frontSwingDeg ?? 0}°` },
    { labelKey: guidedTaskMessageKeys.controls.focusDistance, value: `${finalState.focusDistanceMm ?? 0} mm` },
    { labelKey: guidedTaskMessageKeys.controls.aperture, value: `f/${finalState.aperture ?? 11}` },
  ];
  if (finalState.rearTiltDeg !== undefined && finalState.rearSwingDeg !== undefined) {
    lines.splice(0, 1,
      { labelKey: guidedTaskMessageKeys.controls.rearTilt, value: `${finalState.rearTiltDeg}°` },
      { labelKey: guidedTaskMessageKeys.controls.rearSwing, value: `${finalState.rearSwingDeg}°` },
    );
  }
  if (finalState.mirrorShiftLessonState || finalState.frontShiftMm !== undefined) {
    lines.push(
      {
        labelKey: guidedTaskMessageKeys.controls.cameraPosition,
        value: `${finalState.mirrorShiftLessonState?.rigLateralMm ?? 0} mm`,
      },
      { labelKey: guidedTaskMessageKeys.controls.frontShift, value: `${finalState.frontShiftMm ?? 0} mm` },
    );
  }
  return lines;
}
