import type { CompoundStage } from "../scenes/macroCompoundLesson";
import type { CameraState } from "./camera";
import type { ApertureValue } from "./camera";
import type { SceneDefinition } from "./scene";
import type { GuidedTaskMessageKey } from "../i18n/guidedTaskMessageKeys";

export type MessageValues = Record<string, string | number>;

export type MessageRef<Key extends string = string> = {
  key: Key;
  values?: MessageValues;
};

export type GuidedTaskMessageRef = MessageRef<GuidedTaskMessageKey>;

export type TaskInitialCameraState = Pick<
  CameraState,
  | "frontRiseMm"
  | "frontTiltDeg"
  | "frontSwingDeg"
  | "rearRiseMm"
  | "rearTiltDeg"
  | "focusDistanceMm"
  | "aperture"
  | "groundGlassAssistEnabled"
  | "gridEnabled"
> &
  Partial<
    Pick<
      CameraState,
      | "geometryView"
      | "focusMode"
      | "frontShiftMm"
      | "rearShiftMm"
      | "rearSwingDeg"
      | "mirrorShiftLessonState"
    >
  >;

export type TaskDefinition = {
  id: string;
  sceneId: string;
  mode: "guided" | "free";
  enabledControls: Array<
    | "rearTilt"
    | "rearSwing"
    | "rise"
    | "tilt"
    | "swing"
    | "focusDistance"
    | "aperture"
    | "geometryView"
    | "cameraPosition"
    | "frontShift"
  >;
  constraints: {
    movement?: "rise-only" | "tilt-only" | "swing-only";
  };
  criteria: TaskSuccessCriterion[];
  initialCameraState?: TaskInitialCameraState;
  initialViewState?: {
    showOpticalGeometry?: boolean;
  };
};

export type MovementAxis = "rise" | "tilt" | "swing";

export type FocusTargetsSharpCriterion = {
  id: string;
  type: "focus-targets-sharp";
  targetIds: string[];
  minimumSharpness: number;
};

export type MovementUsedCriterion = {
  id: string;
  type: "movement-used";
  movement: MovementAxis;
  minimumAbs: number;
};

export type FocusUsedCriterion = {
  id: string;
  type: "focus-used";
  minimumAbsMm: number;
};

export type MovementRangeCriterion = {
  id: string;
  type: "movement-range";
  movement: MovementAxis;
  min: number;
  max: number;
  valueMode?: "absolute" | "signed";
};

export type AllowedApertureCriterion = {
  id: string;
  type: "allowed-aperture";
  allowedApertures: ApertureValue[];
};

export type CompositionVisibleCriterion = {
  id: string;
  type: "composition-visible";
  targetId: string;
  minimumCoverage: number;
  /** Use projected target corners when a target spans meaningful depth. */
  coverageMode?: "frame-area" | "projected-corners";
};

/** Requires the camera and rear standard to remain in the neutral level state. */
export type CameraLevelCriterion = {
  id: string;
  type: "camera-level";
};

export type InteriorCornerRiseCompositionCriterion = {
  id: string;
  type: "interior-corner-rise-composition";
};

export type InteriorCornerSwingOrientationCriterion = {
  id: string;
  type: "interior-corner-swing-orientation";
};

export type InteriorCornerWallFocusCriterion = {
  id: string;
  type: "interior-corner-wall-focus";
};

export type InteriorCornerFocusPreservedCriterion = {
  id: string;
  type: "interior-corner-focus-preserved";
};

export type InteriorCornerGuidedCriterion =
  | InteriorCornerRiseCompositionCriterion
  | InteriorCornerSwingOrientationCriterion
  | InteriorCornerWallFocusCriterion
  | InteriorCornerFocusPreservedCriterion;

export type MirrorReflectionClearCriterion = {
  id: string;
  type: "mirror-reflection-clear";
  /** Clearance used to normalize progress; geometric mirror intersection determines pass/fail. */
  clearanceForFullProgressMm: number;
};

export type MirrorFramingRestoredCriterion = {
  id: string;
  type: "mirror-framing-restored";
  maximumCenterErrorNormalized: number;
};

export type MirrorViewpointRetainedCriterion = {
  id: string;
  type: "mirror-viewpoint-retained";
  minimumParallaxDeltaNormalized: number;
};

export type TaskSuccessCriterion =
  | { type: "macro-compound"; id: string; stage: CompoundStage }
  | FocusTargetsSharpCriterion
  | MovementUsedCriterion
  | FocusUsedCriterion
  | MovementRangeCriterion
  | AllowedApertureCriterion
  | CompositionVisibleCriterion
  | CameraLevelCriterion
  | InteriorCornerRiseCompositionCriterion
  | InteriorCornerSwingOrientationCriterion
  | InteriorCornerWallFocusCriterion
  | InteriorCornerFocusPreservedCriterion
  | MirrorReflectionClearCriterion
  | MirrorFramingRestoredCriterion
  | MirrorViewpointRetainedCriterion;

export type TaskCriteriaEvaluation = {
  criterionId: string;
  label: GuidedTaskMessageRef;
  passed: boolean;
  score: number;
  message: GuidedTaskMessageRef;
  observation?: GuidedTaskMessageRef;
};

export type TaskEvaluation = {
  taskId: string;
  status: "passed" | "failed";
  score: number;
  criteria: TaskCriteriaEvaluation[];
  primaryFeedback: GuidedTaskMessageRef;
  secondaryFeedback: GuidedTaskMessageRef[];
  finalCameraState?: Pick<
    CameraState,
    "frontRiseMm" | "frontTiltDeg" | "frontSwingDeg" | "focusDistanceMm" | "aperture"
  > &
    Partial<
      Pick<
        CameraState,
        "frontShiftMm" | "rearShiftMm" | "rearSwingDeg" | "rearTiltDeg" | "mirrorShiftLessonState"
      >
    >;
};

export type TaskEvaluationContext = {
  task: TaskDefinition;
  scene: SceneDefinition;
};
