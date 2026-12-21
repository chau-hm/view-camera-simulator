import { dot, isFiniteVec3, magnitude } from "../core/math/vec";
import { deriveOpticsState } from "../core/optics/deriveOpticsState";
import type { CameraState } from "../types/camera";
import type { DerivedOpticsState, Vec3 } from "../types/optics";
import { CAMERA_CONSTANTS as limits, CAMERA_CONTROL_STEPS as steps } from "../utils/constants";
import { macroCompoundMovementsScene as scene } from "./definitions/macro-compound-movements";
import {
  compoundEdits,
  compoundMovementControls,
  compoundStageFor,
  compoundStages,
  type CompoundStage,
} from "./macroCompoundLesson";
import {
  MACRO_COMPOUND_MOVEMENTS_APERTURE as wide,
  MACRO_COMPOUND_MOVEMENTS_FOCUS_DISTANCE_RANGE_MM as focusRange,
  macroCompoundMovementsCanonicalPlane as anchorPlane,
} from "./macroCompoundMovementsGeometry";
import { resolveMacroCompoundMovementsTeaching } from "./macroCompoundMovementsTeaching";
import { tuckProjectionLimits } from "./macroCompoundProjection";

// The preview deliberately treats malformed coverage as neutral gain.
// Such a preview cannot certify that all corners are inside the image circle.
function validCoverage({ lensCoverage: lens, groundGlassCoverage: coverage }: DerivedOpticsState) {
  if (
    lens?.kind !== "angular" ||
    ![
      lens.fullCoverageAngleDeg,
      lens.halfCoverageAngleDeg,
      lens.imageDistanceMm,
      lens.imageCircleRadiusMm,
      lens.imageCircleDiameterMm,
    ].every((v) => Number.isFinite(v) && v > 0)
  )
    return false;
  if (coverage?.kind === "parallel-circle") {
    return (
      coverage.imageCircleRadiusMm > 0 &&
      [
        coverage.imageCircleRadiusMm,
        coverage.opticalAxisOffsetXMm,
        coverage.opticalAxisOffsetYMm,
      ].every(Number.isFinite)
    );
  }
  if (coverage?.kind !== "nonparallel-conic" || !coverage.quadratic || !coverage.axial)
    return false;
  const { a, b, c, d, e, f } = coverage.quadratic;
  const { x, y, constant } = coverage.axial;
  return [a, b, c, d, e, f, x, y, constant].every(Number.isFinite);
}

// Compare sections through the live film normal. Taking ratios cancels normal
// polarity and plane offset. The frozen plane contains all three print anchors.
function measure(camera: CameraState, optics: DerivedOpticsState) {
  const { focusPlane: plane, rearStandardFrame: frame } = optics;
  if (
    camera.activeSceneId !== scene.id ||
    camera.focusMode !== "finite" ||
    !Number.isFinite(camera.focusDistanceMm) ||
    !Number.isFinite(camera.aperture) ||
    !plane?.point ||
    !plane.normal ||
    !isFiniteVec3(plane.normal) ||
    !isFiniteVec3(plane.point) ||
    !Number.isFinite(plane.distance) ||
    Math.abs(magnitude(plane.normal) - 1) > 1e-6 ||
    optics.diagnostics?.fallbackApplied !== false ||
    !optics.focusTargets ||
    !validCoverage(optics)
  )
    return null;

  const model = resolveMacroCompoundMovementsTeaching(scene, camera, optics);
  if (!model?.projection.valid) return null;
  const section = (normal: Vec3, axis: Vec3) =>
    Math.atan(dot(normal, axis) / dot(normal, frame.normalWorld));
  const differenceDeg = (axis: Vec3) =>
    (Math.abs(section(plane.normal, axis) - section(anchorPlane.normal, axis)) * 180) / Math.PI;
  const side = differenceDeg(frame.upWorld);
  const top = differenceDeg(frame.rightWorld);
  if (!Number.isFinite(side + top)) return null;
  const { projection: p } = model;
  return {
    ...model,
    side,
    top,
    rectangular: p.corrected && p.framed,
    shapeError: Math.hypot(p.verticalConvergenceDeg, p.horizontalConvergenceDeg),
    blur: Math.hypot(...model.patches.map((patch) => patch.equivalentCoCDiameterMm)),
  };
}

type Reading = NonNullable<ReturnType<typeof measure>>;

// At 500 mm the reference path misses by 0.095° in Side before swing
// and by 0.27° / 0.61° afterwards. Allow coarse orientation, then use
// the actual patch scores for placement. Sharp later poses remain valid.
const orientationToleranceDeg = 1;
function passes(stage: CompoundStage, m: Reading) {
  if (stage === "aperture") return m.aperture === 11 && m.stage === "aperture";
  if (m.aperture !== wide) return false;
  if (stage === "rearTilt")
    return (
      m.projection.verticalConvergenceDeg <= tuckProjectionLimits.verticalConvergenceDeg &&
      m.projection.topBottomMismatchPercent <= tuckProjectionLimits.lengthMismatchPercent
    );
  if (!m.rectangular) return false;
  if (stage === "rearSwing" || m.stage === "aligned") return true;
  if (stage === "frontTilt") return m.side <= orientationToleranceDeg;
  if (stage === "frontSwing") return Math.max(m.side, m.top) <= orientationToleranceDeg;
  return false;
}

export function canEnterCompoundStage(
  camera: CameraState,
  route: string | null | undefined,
  id: string,
) {
  const next = compoundStageFor(id);
  if (!next || camera.activeSceneId !== scene.id || !route?.endsWith(":lesson")) return false;
  const current = compoundStageFor(camera.activeTaskId);
  if (!current) return camera.mode === "free" && next === "rearTilt";
  const from = compoundStages.indexOf(current);
  const to = compoundStages.indexOf(next);
  // Re-rendering or moving back must stay possible even after an unsuccessful edit.
  if (to <= from) return true;
  if (to !== from + 1) return false;
  const m = measure(camera, deriveOpticsState(camera, scene));
  return !!m && passes(current, m);
}

const tilt = [steps.tiltDeg, limits.tiltMinDeg, limits.tiltMaxDeg] as const;
const swing = [steps.swingDeg, limits.swingMinDeg, limits.swingMaxDeg] as const;
const ranges = {
  rearTiltDeg: tilt,
  rearSwingDeg: swing,
  frontTiltDeg: tilt,
  frontSwingDeg: swing,
  focusDistanceMm: [steps.focusDistanceMm, focusRange.min, focusRange.max],
} as const;
type Field = keyof typeof ranges;
const fields = Object.keys(ranges) as Field[];

function error(stage: CompoundStage, m: Reading) {
  switch (stage) {
    case "rearTilt":
      return m.projection.verticalConvergenceDeg;
    case "rearSwing":
      return m.shapeError;
    case "frontTilt":
      return m.side;
    case "frontSwing":
      return Math.hypot(m.side, m.top);
    case "refine":
      return m.blur;
    case "aperture":
      return 0;
  }
}

// At most six one-step comparisons. Never mutate the camera or promise
// that a local improvement guarantees a complete solution on the lattice.
function nextAdjustment(stage: CompoundStage, camera: CameraState, m: Reading) {
  let best = error(stage, m);
  let suggestion: { field: Field; value: number } | undefined;
  for (const field of fields) {
    const control = field === "focusDistanceMm" ? "focusDistance" : compoundMovementControls[field];
    if (!control || !compoundEdits[stage].includes(control)) continue;
    const [step, min, max] = ranges[field];
    for (const delta of [-step, step]) {
      const value = Number((camera[field] + delta).toFixed(1));
      if (value < min || value > max) continue;
      const probe = { ...camera, [field]: value };
      const trial = measure(probe, deriveOpticsState(probe, scene));
      if (!trial || (m.rectangular && !trial.rectangular)) continue;
      const residual = error(stage, trial);
      if (residual < best - 1e-8) {
        best = residual;
        suggestion = { field, value };
      }
    }
  }
  return suggestion;
}

export function evaluateCompoundStage(
  stage: CompoundStage,
  camera: CameraState,
  optics: DerivedOpticsState,
) {
  const m = measure(camera, optics);
  if (!m) return null;
  const passed = passes(stage, m);
  const rear = stage === "rearTilt" || stage === "rearSwing";
  const direction =
    stage === "rearSwing" || (!passed && (rear || m.rectangular))
      ? nextAdjustment(stage, camera, m)
      : undefined;
  return { passed, reading: m, direction };
}
