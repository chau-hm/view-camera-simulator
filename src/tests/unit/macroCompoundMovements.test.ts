import { describe, it, expect } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import { deriveMacroFocusMetrics } from "../../core/optics/deriveMacroFocusMetrics";
import { cross, distance, dot, magnitude, subtract, vec } from "../../core/math/vec";
import { pointToPlaneDistance } from "../../core/math/plane";
import { getSceneById, getSceneFocusDistanceRange, sceneOrder } from "../../scenes/definitions";
import { macroCompoundMovementsScene as scene } from "../../scenes/definitions/macro-compound-movements";
import {
  macroCompoundMovementsPublicCalibration as calibrated,
  tuckBoxes,
  tuckFrame,
  macroCompoundMovementsCanonicalPlane,
} from "../../scenes/macroCompoundMovementsGeometry";
import {
  evaluateTuckBoxProjection as evaluate,
  measureTuckFace,
  separatedTuckSilhouettes,
} from "../../scenes/macroCompoundProjection";
import { projectWorldPointToFilmPlaneGroundGlass as project } from "../../render/groundGlassFilmPlaneProjection";
import { mapPhysicalFilmUvToGroundGlassDisplayUv as display } from "../../render/groundGlassTargetProjection";
import {
  CAMERA_CONTROL_STEPS as steps,
  CAMERA_CONSTANTS as limits,
  DEFAULT_CAMERA_STATE,
} from "../../utils/constants";
import type { CameraState } from "../../types/camera";
import type { DerivedOpticsState } from "../../types/optics";

const at = (settings: Partial<CameraState> = {}) =>
  deriveOpticsState(
    {
      ...DEFAULT_CAMERA_STATE,
      ...scene.cameraPreset,
      activeSceneId: scene.id,
      activeTaskId: null,
      mode: "free",
      ...settings,
    },
    scene,
  );
const statuses = (o: DerivedOpticsState) => o.focusTargets.map((t) => t.physicalPatchStatus);
const rear = { rearTiltDeg: 6.9, rearSwingDeg: -7.4 };
const joint = at(calibrated);
const range = getSceneFocusDistanceRange(scene.id, 150);

describe("tuck-box still life", () => {
  it("retains the finite macro camera, scene and public steps", () => {
    expect(getSceneById(scene.id)).toBe(scene);
    expect(sceneOrder.at(-1)).toBe(scene.id);
    expect(scene.cameraPreset).toMatchObject({
      focalLengthMm: 150,
      focusDistanceMm: 500,
      aperture: 5.6,
      frontRiseMm: 0,
      frontShiftMm: 0,
      rearRiseMm: 0,
      rearShiftMm: 0,
      frontTiltDeg: 0,
      frontSwingDeg: 0,
      rearTiltDeg: 0,
      rearSwingDeg: 0,
    });
    expect(scene.finiteFocusStrategy).toEqual({
      kind: "rear-standard-thin-lens",
      lensDatum: "baseline-origin",
      focusDistanceReference: "lens-to-focus-plane",
      filmDepthReference: "optical-axis-conjugate",
    });
    expect(scene.macroFocusMetricsCapability?.enabled).toBe(true);
    expect(scene.movementCapabilities?.selectionMode).toBe("multiple");
    expect(scene.movementCapabilities?.available).toEqual([
      "frontTiltDeg",
      "frontSwingDeg",
      "rearTiltDeg",
      "rearSwingDeg",
    ]);
    expect(scene.cameraControlPolicy?.aperture).toBeUndefined();
    expect(range).toEqual({ min: 450, max: 540 });
    for (const [angle, step] of [
      [calibrated.frontTiltDeg, steps.tiltDeg],
      [calibrated.frontSwingDeg, steps.swingDeg],
      [calibrated.rearTiltDeg, steps.tiltDeg],
      [calibrated.rearSwingDeg, steps.swingDeg],
    ]) {
      expect(Math.abs(angle)).toBeLessThanOrEqual(10);
      expect(angle / step).toBeCloseTo(Math.round(angle / step), 10);
    }
    expect((calibrated.focusDistanceMm - range.min) % steps.focusDistanceMm).toBe(0);
    const metrics = deriveMacroFocusMetrics({
      focalLengthMm: 150,
      objectDistanceMm: joint.diagnostics.focusObjectDistanceMm!,
      imageDistanceMm: joint.diagnostics.imageDistanceMm!,
    });
    expect(metrics?.magnification).toBeCloseTo(0.4411764706, 9);
    expect(metrics?.bellowsExtensionMm).toBeCloseTo(216.1764705882, 9);
  });

  it("intersects three separate parallel fronts, never flattening patch samples onto the focus plane", () => {
    const { u, v, normal } = tuckFrame;
    const plane = joint.focusPlane!;
    expect(Math.abs(dot(normal, plane.normal))).toBeLessThan(0.9);
    expect(Math.abs(dot(plane.normal, u))).toBeGreaterThan(0.45);
    expect(Math.abs(dot(plane.normal, v))).toBeGreaterThan(0.15);
    expect(dot(normal, joint.filmNormalWorld)).toBeCloseTo(1, 12);
    const anchors = scene.focusTargets.map((t) => t.worldPosition);
    expect(
      magnitude(cross(subtract(anchors[1], anchors[0]), subtract(anchors[2], anchors[0]))),
    ).toBeGreaterThan(6000);
    for (const [i, box] of tuckBoxes.entries()) {
      const [a, b, c, , back] = box.corners;
      expect(distance(a, b)).toBeCloseTo(65, 10);
      expect(distance(b, c)).toBeCloseTo(90, 10);
      expect(distance(a, back)).toBeCloseTo(18, 10);
      expect(dot(subtract(b, a), subtract(c, b))).toBeCloseTo(0, 9);
      if (i > 0) {
        expect(box.offsetMm - tuckBoxes[i - 1].offsetMm).toBeGreaterThan(30);
        expect(anchors[i].z - anchors[i - 1].z).toBeGreaterThan(30);
      }
      const target = scene.focusTargets[i];
      expect(pointToPlaneDistance(target.worldPosition, plane)).toBeLessThan(1e-8);
      expect(
        pointToPlaneDistance(target.worldPosition, macroCompoundMovementsCanonicalPlane),
      ).toBeLessThan(1e-8);
      expect(target.sampleWorldPositions).toHaveLength(4);
      for (const p of target.sampleWorldPositions!) {
        expect(dot(subtract(p, a), normal)).toBeCloseTo(0, 10);
        expect(pointToPlaneDistance(p, plane)).toBeGreaterThan(0.05);
      }
    }
  });

  it("measures both kinds of taper in physical film millimetres, separately from focus", () => {
    expect(statuses(at())).toEqual(["soft", "acceptable", "soft"]);
    const neutral = evaluate(at());
    expect(neutral.horizontalConvergenceDeg).toBeCloseTo(1.479, 2);
    expect(neutral.verticalConvergenceDeg).toBeCloseTo(0.932, 2);
    expect(neutral.lengthMismatchPercent).toBeGreaterThan(2);
    expect(neutral.aspectErrorPercent).toBeGreaterThan(2);
    expect(neutral.shearDeg).toBeGreaterThan(2);
    const front = at({ frontTiltDeg: -1.5, frontSwingDeg: 8.4, focusDistanceMm: 470 });
    expect(statuses(front)).toEqual(["sharp", "sharp", "sharp"]);
    expect(evaluate(front).corrected).toBe(false);
    expect(evaluate(at({ rearTiltDeg: 6.9 })).horizontalConvergenceDeg).toBeGreaterThan(1);
    expect(evaluate(at({ rearSwingDeg: -7.4 })).verticalConvergenceDeg).toBeGreaterThan(0.95);
    expect(evaluate(at(rear)).corrected).toBe(true);
    expect(statuses(at(rear))).toEqual(["soft", "soft", "soft"]);
    expect(evaluate(at({ ...calibrated, rearTiltDeg: 6.8 })).corrected).toBe(true);
    for (const change of [{ rearTiltDeg: 2 }, { rearSwingDeg: -3 }])
      expect(evaluate(at({ ...calibrated, ...change })).corrected).toBe(false);
  });

  it("projects complete, covered boxes as unequal but similar rectangles in both previews", () => {
    expect(joint.diagnostics.fallbackApplied).toBe(false);
    expect(joint.groundGlassCoverage.kind).toBe("nonparallel-conic");
    expect(joint.groundGlassNaturalIllumination.kind).toBe("nonparallel-geometric");
    expect(joint.lensCoverage?.imageCircleRadiusMm).toBeCloseTo(157.0614, 3);
    expect(evaluate(joint)).toMatchObject({ valid: true, corrected: true, framed: true });
    expect(evaluate(joint).aspectErrorPercent).toBeLessThan(1e-8);
    expect(statuses(joint)).toEqual(["sharp", "sharp", "sharp"]);
    const bounds = scene.compositionTargets[0].worldBounds;
    const widths = tuckBoxes.map((box, i) => {
      const t = scene.focusTargets[i];
      const pixels = [...box.corners, t.worldPosition, ...t.sampleWorldPositions!].map(
        (worldPoint) => {
          const q = project({
            worldPoint,
            lensCenterWorld: joint.lensCenterWorld,
            filmPlaneCornersWorld: joint.filmPlaneCornersWorld,
          });
          expect(q.visible).toBe(true);
          const uv = { u: q.uRaw, v: q.vRaw },
            upright = display(uv, "upright"),
            raw = display(uv, "raw");
          expect(upright.u + raw.u).toBeCloseTo(1, 10);
          expect(upright.v + raw.v).toBeCloseTo(1, 10);
          for (const k of ["x", "y", "z"] as const) {
            expect(worldPoint[k]).toBeGreaterThanOrEqual(bounds.min[k]);
            expect(worldPoint[k]).toBeLessThanOrEqual(bounds.max[k]);
          }
          return upright.u * 450;
        },
      );
      expect(pixels[1]).toBeCloseTo([40, 182, 304][i], 0);
      return pixels[0] - pixels[1];
    });
    expect(widths[0] - widths[2]).toBeGreaterThan(18);
  });

  it("fails closed for invalid film, winding, crop, coverage loss and occlusion", () => {
    expect(evaluate(undefined).corrected).toBe(false);
    const f = joint.filmPlaneCornersWorld;
    expect(
      evaluate({ ...joint, filmPlaneCornersWorld: { ...f, topLeft: f.bottomRight } }).valid,
    ).toBe(false);
    expect(
      evaluate({ ...joint, filmPlaneCornersWorld: { ...f, bottomRight: vec(NaN, 0, 0) } }).valid,
    ).toBe(false);
    const rect = [vec(65, 90, 0), vec(0, 90, 0), vec(0, 0, 0), vec(65, 0, 0)];
    const silhouette = [...rect, ...rect.map((p) => vec(p.x + 2, p.y, 0))];
    expect(
      separatedTuckSilhouettes(
        silhouette,
        silhouette.map((p) => vec(p.x + 66, p.y, 0)),
      ),
    ).toBe(false);
    expect(
      separatedTuckSilhouettes(
        silhouette,
        silhouette.map((p) => vec(p.x + 68, p.y, 0)),
      ),
    ).toBe(true);
    expect(measureTuckFace(rect)?.aspectErrorPercent).toBe(0);
    expect(measureTuckFace([...rect].reverse())).toBeNull();
    expect(measureTuckFace(rect.map(() => rect[0]))).toBeNull();
    expect(measureTuckFace([rect[1], rect[2], rect[3], rect[0]])).toBeNull();
    expect(evaluate(at({ ...calibrated, rearShiftMm: 50 }))).toMatchObject({
      corrected: true,
      framed: false,
    });
    expect(
      evaluate({
        ...joint,
        groundGlassCoverage: {
          kind: "parallel-circle",
          imageCircleRadiusMm: 20,
          opticalAxisOffsetXMm: 0,
          opticalAxisOffsetYMm: 0,
        },
      }).framed,
    ).toBe(false);
  });

  it("rejects every single front axis plus refocus with rear corrected", () => {
    for (const axis of ["frontTiltDeg", "frontSwingDeg"] as const) {
      const tilt = axis === "frontTiltDeg";
      const max = tilt ? limits.tiltMaxDeg : limits.swingMaxDeg;
      const step = tilt ? steps.tiltDeg : steps.swingDeg;
      let best = Infinity;
      for (let i = -Math.round(max / step); i <= Math.round(max / step); i++) {
        for (let focus = range.min; focus <= range.max; focus += steps.focusDistanceMm) {
          const state = at({ ...rear, [axis]: i * step, focusDistanceMm: focus });
          const worst = Math.max(
            ...state.focusTargets.map((t) => t.patchEquivalentCoCDiameterMm ?? Infinity),
          );
          best = Math.min(best, worst);
          if (!i) expect(worst).toBeGreaterThan(0.4);
        }
      }
      expect(best).toBeGreaterThan(0.15);
      expect(best).toBeLessThan(0.35);
    }
  });
  it("requires both front angles and focus, and improves physical CoC on stopping down", () => {
    for (const change of [
      { frontTiltDeg: 2.9 },
      { frontTiltDeg: 3.9 },
      { frontSwingDeg: 2.7 },
      { frontSwingDeg: 3.7 },
      { frontTiltDeg: -3.4 },
      { frontSwingDeg: -3.2 },
      { focusDistanceMm: 470 },
      { focusDistanceMm: 510 },
    ]) {
      expect(statuses(at({ ...calibrated, ...change }))).not.toEqual(["sharp", "sharp", "sharp"]);
    }
    const stopped = at({ ...calibrated, aperture: 16 });
    joint.focusTargets.forEach((target, i) => {
      expect(target.patchEquivalentCoCDiameterMm).toBeLessThan(0.02);
      expect(stopped.focusTargets[i].patchEquivalentCoCDiameterMm!).toBeLessThan(
        target.patchEquivalentCoCDiameterMm! * 0.4,
      );
    });
  });
});
