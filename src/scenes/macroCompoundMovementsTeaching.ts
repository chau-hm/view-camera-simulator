import { deriveOpticsState } from "../core/optics/deriveOpticsState";
import { resolvePhysicalFocusTargetPresentationMetric } from "../render/postprocessing/FocusAssistPass";
import type { CameraState } from "../types/camera";
import type { DerivedOpticsState } from "../types/optics";
import type { SceneDefinition } from "../types/scene";
import { compareFocusTargetPresentationMetrics } from "./focusTargetPresentationMetrics";
import { MACRO_COMPOUND_MOVEMENTS_APERTURE } from "./macroCompoundMovementsGeometry";
import { evaluateTuckBoxProjection } from "./macroCompoundProjection";

const regions = ["near-left", "centre", "far-right"] as const;
type Region = (typeof regions)[number];

const readPatches = (optics: DerivedOpticsState) => {
  if (optics.diagnostics.fallbackApplied) return null;
  const patches = [];
  for (const region of regions) {
    const target = optics.focusTargets.find((item) => item.id === `macro-compound-${region}`);
    if (!target) return null;
    const metric = resolvePhysicalFocusTargetPresentationMetric(target, "patch");
    if (metric.equivalentCoCDiameterMm === null) return null;
    patches.push({ region, ...metric, equivalentCoCDiameterMm: metric.equivalentCoCDiameterMm });
  }
  return patches;
};

type Stage = "unavailable" | "shape" | "focus" | "framing" | "reopen" | "aligned" | "aperture";

export type MacroCompoundMovementsTeachingModel = {
  stage: Stage;
  projection: ReturnType<typeof evaluateTuckBoxProjection>;
  aperture: number;
  patches: NonNullable<ReturnType<typeof readPatches>>;
  sharpCount: number;
  wideOpenCount: number;
  strongestRegion: Region;
};

export const resolveMacroCompoundMovementsTeaching = (
  scene: SceneDefinition,
  camera: CameraState,
  optics: DerivedOpticsState,
): MacroCompoundMovementsTeachingModel | null => {
  if (scene.macroTeachingCapability?.kind !== "compound-movements") return null;

  const focus = optics.diagnostics.focusObjectDistanceMm;
  if (focus == null || !Number.isFinite(focus) || focus <= 0) return null;
  const patches = readPatches(optics);
  if (!patches) return null;

  // Check the current pose at full aperture even during depth-of-field exploration.
  // A previous success must not survive a change of plane or missed focus.
  const stoppedDown = camera.aperture !== MACRO_COMPOUND_MOVEMENTS_APERTURE;
  const wideOpen = stoppedDown
    ? readPatches(
        deriveOpticsState({ ...camera, aperture: MACRO_COMPOUND_MOVEMENTS_APERTURE }, scene),
      )
    : patches;
  if (!wideOpen) return null;

  const projection = evaluateTuckBoxProjection(optics);
  const sharpCount = patches.filter((patch) => patch.status === "sharp").length;
  const wideOpenCount = wideOpen.filter((patch) => patch.status === "sharp").length;
  const strongest = patches.reduce((best, current) =>
    compareFocusTargetPresentationMetrics(current, best) > 0 ? current : best,
  );

  let stage: Stage;
  if (!projection.valid) stage = "unavailable";
  else if (!projection.corrected) stage = "shape";
  else if (!projection.framed) stage = "framing";
  else if (wideOpenCount !== regions.length || sharpCount !== regions.length) {
    stage = stoppedDown ? "reopen" : "focus";
  } else {
    stage = stoppedDown ? "aperture" : "aligned";
  }

  return {
    stage,
    projection,
    aperture: camera.aperture,
    patches,
    sharpCount,
    wideOpenCount,
    strongestRegion: strongest.region,
  };
};
