import { afterEach, describe, expect, it } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import { evaluateTask } from "../../core/tasks/evaluateTask";
import { getTaskById } from "../../core/tasks/taskRegistry";
import { macroCompoundMovementsScene as scene } from "../../scenes/definitions/macro-compound-movements";
import {
  canEnterCompoundStage,
  evaluateCompoundStage,
} from "../../scenes/macroCompoundGuidedLesson";
import {
  compoundTaskIds as ids,
  compoundStages,
  type CompoundStage,
} from "../../scenes/macroCompoundLesson";
import { macroCompoundMovementsPublicCalibration as joint } from "../../scenes/macroCompoundMovementsGeometry";
import { useAppStore } from "../../state/appStore";
import type { CameraState } from "../../types/camera";
import type { DerivedOpticsState } from "../../types/optics";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";

const rear = { rearTiltDeg: 6.9, rearSwingDeg: -7.4 };
const neutral: CameraState = {
  ...DEFAULT_CAMERA_STATE,
  ...scene.cameraPreset,
  activeSceneId: scene.id,
  mode: "guided",
  activeTaskId: null,
};
const check = (
  stage: CompoundStage,
  pose: Partial<CameraState>,
  bad?: Partial<DerivedOpticsState>,
) => {
  const camera = { ...neutral, ...pose, activeTaskId: ids[stage] };
  const task = getTaskById(ids[stage])!;
  return evaluateTask(task, scene, camera, { ...deriveOpticsState(camera, scene), ...bad });
};

describe("Compound macro physical progression", () => {
  it("measures side taper before requiring the other axis, in both preview orientations", () => {
    for (const groundGlassAssistEnabled of [true, false]) {
      const low = check("rearTilt", { groundGlassAssistEnabled, rearTiltDeg: -1 });
      const high = check("rearTilt", { groundGlassAssistEnabled, rearTiltDeg: 10 });
      expect([low.status, high.status]).toEqual(["failed", "failed"]);
      expect(low.criteria[0].message.values?.value).toBe(-0.9);
      expect(high.criteria[0].message.values?.value).toBe(9.9);
      expect(check("rearTilt", { rearSwingDeg: -7.4, groundGlassAssistEnabled }).status).toBe(
        "failed",
      );
      const partial = { rearTiltDeg: 6.9, groundGlassAssistEnabled };
      expect(check("rearTilt", partial).status).toBe("passed");
      expect(check("rearSwing", partial).status).toBe("failed");
      expect(check("rearSwing", partial).criteria[0].message.values?.value).toBe(-0.1);
    }
  });
  it("separates two directional slopes from placement at 500 mm", () => {
    const tilt = { ...rear, frontTiltDeg: 3.4 };
    const oriented = { ...tilt, frontSwingDeg: 3.2 };
    expect(check("rearSwing", rear).status).toBe("passed");
    for (const pose of [rear, { ...rear, frontTiltDeg: -3.4 }, { ...rear, frontSwingDeg: 3.2 }]) {
      expect(check("frontTilt", pose).status).toBe("failed");
    }
    expect(check("frontTilt", tilt).status).toBe("passed");
    expect(check("frontSwing", tilt).status).toBe("failed");
    expect(check("frontSwing", { ...tilt, frontSwingDeg: -3.2 }).status).toBe("failed");
    expect(check("frontSwing", oriented).status).toBe("passed");
    expect(check("refine", oriented).status).toBe("failed");
    expect(check("refine", oriented).criteria[0].message.values?.value).toBe(490);
    const frontOnly = { frontTiltDeg: -1.5, frontSwingDeg: 8.4, focusDistanceMm: 470 };
    for (const stage of compoundStages.slice(1)) {
      expect(check(stage, frontOnly).status).toBe("failed");
    }
  });
  it("retains real solutions on Previous, including one close to the shear limit", () => {
    for (const pose of [
      joint,
      {
        rearTiltDeg: 5.7,
        rearSwingDeg: -6.5,
        frontTiltDeg: 2.7,
        frontSwingDeg: 3.8,
        focusDistanceMm: 490,
      },
    ]) {
      for (const stage of compoundStages.slice(0, -1))
        expect(check(stage, pose).status).toBe("passed");
      expect(check("refine", { ...pose, aperture: 11 }).status).toBe("failed");
      for (const aperture of [5.6, 8, 11, 16] as const) {
        expect(check("aperture", { ...pose, aperture }).status).toBe(
          aperture === 11 ? "passed" : "failed",
        );
      }
    }
    const miss = check("aperture", { ...joint, frontTiltDeg: 3.6, aperture: 16 });
    expect(miss.secondaryFeedback[0].values).toMatchObject({ count: 3, wide: 0 });
    expect(miss.status).toBe("failed");
    expect(check("aperture", { ...joint, frontTiltDeg: 3.6, aperture: 11 }).status).toBe("failed");
  });
  it("rejects malformed coverage, fallback, missing patches and invalid planes despite sharp scores", () => {
    const o = deriveOpticsState({ ...neutral, ...joint }, scene);
    const g = o.groundGlassCoverage;
    if (g.kind !== "nonparallel-conic") throw Error("expected a finite conic");
    const invalid: Partial<DerivedOpticsState>[] = [
      { lensCoverage: null },
      { groundGlassCoverage: { ...g, quadratic: { ...g.quadratic, a: NaN } } },
      { groundGlassCoverage: { kind: "neutral", reason: "invalid-geometry" } },
      { focusPlane: null },
      { focusPlane: { ...o.focusPlane!, distance: NaN } },
      { focusTargets: o.focusTargets.slice(1) },
      { focusTargets: o.focusTargets.map((t) => ({ ...t, patchEquivalentCoCDiameterMm: NaN })) },
      { diagnostics: { ...o.diagnostics, fallbackApplied: true } },
      { diagnostics: { ...o.diagnostics, focusObjectDistanceMm: NaN } },
      {
        filmPlaneCornersWorld: {
          ...o.filmPlaneCornersWorld,
          topLeft: o.filmPlaneCornersWorld.bottomRight,
        },
      },
    ];
    for (const data of invalid) expect(check("refine", joint, data).status).toBe("failed");
  });
  it("can recover from a passing boundary rear pose using only the live one-step suggestions", () => {
    const camera = { ...neutral, rearTiltDeg: 8.5, rearSwingDeg: -6 };
    expect(check("rearSwing", camera).status).toBe("passed");
    for (const stage of ["rearSwing", "frontTilt", "frontSwing", "refine"] as const) {
      for (let n = 0; n < 100; n++) {
        const step = evaluateCompoundStage(stage, camera, deriveOpticsState(camera, scene))!;
        if (!step.direction) break;
        camera[step.direction.field] = step.direction.value;
      }
      expect(check(stage, camera).status).toBe("passed");
    }
    expect(check("aperture", { ...camera, aperture: 11 }).status).toBe("passed");
  });
});

describe("Compound store and entry policy", () => {
  const store = useAppStore.getState;
  const enter = (stage?: CompoundStage) =>
    store().initializeSimulatorRoute({
      sceneId: scene.id,
      mode: stage ? "guided" : "free",
      taskId: stage ? ids[stage] : null,
      lessonEntry: true,
    });
  const allowed = (stage: CompoundStage) =>
    canEnterCompoundStage(store().camera, store().lastInitializedRouteKey, ids[stage]);
  afterEach(() => store().resetCamera());
  it("locks camera edits even through setters, rechecks progression, and preserves prerequisites on reset", () => {
    enter();
    const set = store();
    set.setTilt(4);
    set.setSwing(3);
    set.setRearTilt(7);
    set.setRearSwing(-7);
    set.setFocusDistance(450);
    set.setAperture(11);
    expect(store().camera).toMatchObject(scene.cameraPreset);
    expect(allowed("rearTilt")).toBe(true);
    expect(allowed("rearSwing")).toBe(false);
    enter("rearTilt");
    set.setRearTilt(6.9);
    set.setRearSwing(-7.4);
    expect(store().camera.rearSwingDeg).toBe(0);
    expect(allowed("rearSwing")).toBe(true);
    enter("rearSwing");
    set.setRearSwing(-7.4);
    expect(allowed("refine")).toBe(false);
    enter("frontTilt");
    set.setRearSwing(0);
    set.setTilt(3.4);
    set.setSwing(3.2);
    expect(store().camera.frontSwingDeg).toBe(0);
    enter("frontSwing");
    set.setSwing(3.2);
    set.setFocusDistance(490);
    expect(store().camera.focusDistanceMm).toBe(500);
    expect(allowed("refine")).toBe(true);
    enter("refine");
    set.setFocusDistance(490);
    set.restartTask();
    expect(store().camera).toMatchObject({
      ...rear,
      frontTiltDeg: 0,
      frontSwingDeg: 0,
      focusDistanceMm: 500,
    });
    set.setTilt(3.4);
    set.setSwing(3.2);
    set.setFocusDistance(490);
    expect(allowed("aperture")).toBe(true);
    enter("aperture");
    set.setAperture(11);
    set.setTilt(0);
    set.setFocusDistance(450);
    expect(store().camera).toMatchObject({ ...joint, aperture: 11 });
    set.resetMovements();
    expect(store().camera).toMatchObject(joint);
    set.setAperture(16);
    enter("refine");
    expect(store().camera).toMatchObject(joint);
    enter("rearSwing");
    set.setRearSwing(-4);
    expect(allowed("frontTilt")).toBe(false);
    enter();
    expect(store().camera).toMatchObject(scene.cameraPreset);
  });
});
