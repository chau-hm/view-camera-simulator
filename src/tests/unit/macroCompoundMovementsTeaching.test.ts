import { describe, expect, it } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import { macroBellowsExtensionScene } from "../../scenes/definitions/macro-bellows-extension";
import { macroCompoundMovementsScene as scene } from "../../scenes/definitions/macro-compound-movements";
import { macroDepthOfFieldScene } from "../../scenes/definitions/macro-depth-of-field";
import { macroObliquePlaneScene } from "../../scenes/definitions/macro-oblique-plane";
import { macroCompoundMovementsPublicCalibration as joint } from "../../scenes/macroCompoundMovementsGeometry";
import { resolveMacroCompoundMovementsTeaching as teach } from "../../scenes/macroCompoundMovementsTeaching";
import type { CameraState } from "../../types/camera";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";

const initial: CameraState = {
  ...DEFAULT_CAMERA_STATE,
  ...scene.cameraPreset,
  activeSceneId: scene.id,
  mode: "free",
  activeTaskId: null,
};
const teachingAt = (settings: Partial<CameraState>) => {
  const camera = { ...initial, ...settings };
  return teach(scene, camera, deriveOpticsState(camera, scene));
};

describe("Compound product photography", () => {
  it("is limited to the compound macro lesson", () => {
    for (const other of [
      macroBellowsExtensionScene,
      macroDepthOfFieldScene,
      macroObliquePlaneScene,
    ]) {
      expect(teach(other, initial, deriveOpticsState(initial, scene))).toBeNull();
    }
    const neutral = teachingAt({});
    expect(neutral).toMatchObject({
      stage: "shape",
      projection: { corrected: false, framed: true },
      strongestRegion: "centre",
      sharpCount: 0,
    });
    expect(neutral?.patches.map((patch) => patch.status)).toEqual(["soft", "acceptable", "soft"]);
  });

  it("distinguishes sharp but skewed print from rectangular but soft fronts", () => {
    expect(
      teachingAt({ frontTiltDeg: -1.5, frontSwingDeg: 8.4, focusDistanceMm: 470 }),
    ).toMatchObject({
      stage: "shape",
      projection: { corrected: false, framed: true },
      sharpCount: 3,
    });
    expect(
      teachingAt({ rearTiltDeg: joint.rearTiltDeg, rearSwingDeg: joint.rearSwingDeg }),
    ).toMatchObject({
      stage: "focus",
      projection: { corrected: true, framed: true },
      sharpCount: 0,
    });
    expect(teachingAt(joint)).toMatchObject({
      stage: "aligned",
      projection: { corrected: true, framed: true },
      sharpCount: 3,
    });
  });

  it("checks the same pose wide open when depth of field masks a focus miss", () => {
    expect(teachingAt({ ...joint, aperture: 16 })).toMatchObject({
      stage: "aperture",
      sharpCount: 3,
      wideOpenCount: 3,
    });
    const missed = { ...joint, frontTiltDeg: 3.6 };
    expect(teachingAt(missed)).toMatchObject({ stage: "focus", sharpCount: 0 });
    expect(teachingAt({ ...missed, aperture: 16 })).toMatchObject({
      stage: "reopen",
      sharpCount: 3,
      wideOpenCount: 0,
    });
  });

  it("withholds success without valid projection, coverage or physical patch data", () => {
    const camera = { ...initial, ...joint };
    const optics = deriveOpticsState(camera, scene);
    expect(
      teach(scene, camera, {
        ...optics,
        filmPlaneCornersWorld: {
          ...optics.filmPlaneCornersWorld,
          topLeft: optics.filmPlaneCornersWorld.bottomLeft,
        },
      })?.stage,
    ).toBe("unavailable");
    expect(
      teach(scene, camera, {
        ...optics,
        groundGlassCoverage: { kind: "neutral", reason: "invalid-coverage" },
      })?.stage,
    ).toBe("framing");
    expect(
      teach(scene, camera, { ...optics, focusTargets: optics.focusTargets.slice(0, 2) }),
    ).toBeNull();
    expect(
      teach(scene, camera, {
        ...optics,
        focusTargets: optics.focusTargets.map((target) => ({
          ...target,
          patchEquivalentCoCDiameterMm: null,
        })),
      }),
    ).toBeNull();
    expect(
      teach(scene, camera, {
        ...optics,
        diagnostics: { ...optics.diagnostics, focusObjectDistanceMm: null },
      }),
    ).toBeNull();
  });
});
