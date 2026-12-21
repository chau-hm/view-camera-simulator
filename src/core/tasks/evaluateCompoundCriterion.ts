import { guidedTaskMessageKeys } from "../../i18n/guidedTaskMessageKeys";
import { evaluateCompoundStage } from "../../scenes/macroCompoundGuidedLesson";
import { compoundTaskIds, type CompoundStage } from "../../scenes/macroCompoundLesson";
import type { CameraState } from "../../types/camera";
import type { DerivedOpticsState } from "../../types/optics";
import type { GuidedTaskMessageRef, TaskCriteriaEvaluation } from "../../types/task";

const copy = guidedTaskMessageKeys.compound;

export function evaluateCompoundCriterion(
  stage: CompoundStage,
  camera: CameraState,
  optics: DerivedOpticsState,
  label: GuidedTaskMessageRef,
): TaskCriteriaEvaluation {
  const criterionId = compoundTaskIds[stage];
  const result = evaluateCompoundStage(stage, camera, optics);
  if (!result)
    return {
      criterionId,
      label,
      passed: false,
      score: 0,
      message: { key: copy.unavailable },
      observation: { key: copy.unavailable },
    };
  const { reading: m, direction, passed } = result;
  const rear = stage === "rearTilt" || stage === "rearSwing";
  const orientation = stage === "frontTilt" || stage === "frontSwing";
  const observation: GuidedTaskMessageRef =
    rear || orientation
      ? {
          key: rear ? copy.shape : copy.orientation,
          values: {
            side: (rear ? m.projection.verticalConvergenceDeg : m.side).toFixed(2),
            top: (rear ? m.projection.horizontalConvergenceDeg : m.top).toFixed(2),
          },
        }
      : {
          key: copy.focus,
          values: {
            aperture: m.aperture,
            count: m.sharpCount,
            wide: m.wideOpenCount,
            blur: Math.max(...m.patches.map((patch) => patch.equivalentCoCDiameterMm)).toFixed(3),
          },
        };
  const message = (): GuidedTaskMessageRef => {
    if (direction) return { key: copy[direction.field], values: { value: direction.value } };
    if (passed) return { key: copy[stage].pass };
    if (!rear && !m.rectangular) return { key: copy.repair };
    if (stage === "aperture")
      return { key: m.wideOpenCount === 3 ? copy.finish : copy.refine.fail };
    return { key: stage === "refine" ? copy.stuck : copy[stage].note };
  };
  return { criterionId, label, passed, score: passed ? 1 : 0, message: message(), observation };
}
