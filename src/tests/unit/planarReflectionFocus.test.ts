import { describe, expect, it } from "vitest";
import { computePhysicalBlurFootprint, deriveOrthonormalPlaneBasis } from "../../core/optics/computePhysicalBlurFootprint";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import { createPlanarReflection, tracePlanarReflection } from "../../core/math/planarReflection";
import { mirrorShiftScene } from "../../scenes/definitions/mirror-shift";
import { mirrorShiftGeometry, mirrorShiftMirrorPlane } from "../../scenes/mirrorShiftGeometry";
import type { CameraState } from "../../types/camera";
import type { DerivedOpticsState, Vec3 } from "../../types/optics";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";
import * as THREE from "three";
import { resolveGroundGlassRadianceContributions } from "../../render/groundGlassRadianceContribution";

const FOCAL_LENGTH_MM = 120;
const APERTURE_F_NUMBER = 11;
const TALL_MARKER_VIRTUAL_CENTER = { x: -900, y: -450, z: 6000 };
const ROUND_STOOL_VIRTUAL_CENTER = { x: 850, y: -850, z: 5300 };

const expectPositionClose = (actual: Vec3, expected: Vec3, precision = 10): void => {
  expect(actual.x).toBeCloseTo(expected.x, precision);
  expect(actual.y).toBeCloseTo(expected.y, precision);
  expect(actual.z).toBeCloseTo(expected.z, precision);
};

const cameraForMirrorShift = (rigLateralMm: number, frontShiftMm: number): CameraState => ({
  ...DEFAULT_CAMERA_STATE,
  ...mirrorShiftScene.cameraPreset,
  activeSceneId: mirrorShiftScene.id,
  activeTaskId: null,
  mode: "free",
  mirrorShiftLessonState: { rigLateralMm },
  frontShiftMm,
});

const physicalFootprint = (optics: DerivedOpticsState, objectPoint: Vec3) => {
  const lensBasis = deriveOrthonormalPlaneBasis(
    optics.lensPlane.normal,
    optics.rearStandardFrame.rightWorld,
    optics.rearStandardFrame.upWorld,
  );
  const filmBasis = deriveOrthonormalPlaneBasis(
    optics.filmPlane.normal,
    optics.rearStandardFrame.rightWorld,
    optics.rearStandardFrame.upWorld,
  );
  if (!lensBasis || !filmBasis) {
    throw new Error("Mirror Shift canonical optical planes need usable focus bases");
  }
  return computePhysicalBlurFootprint({
    objectPoint,
    lensCenter: optics.lensCenterWorld,
    lensPlaneNormal: optics.lensPlane.normal,
    lensPlaneBasisX: lensBasis.x,
    lensPlaneBasisY: lensBasis.y,
    filmPlane: optics.filmPlane,
    filmPlaneBasisX: filmBasis.x,
    filmPlaneBasisY: filmBasis.y,
    focalLengthMm: FOCAL_LENGTH_MM,
    apertureFNumber: APERTURE_F_NUMBER,
  });
};

const sourcePoint = (id: "tall-marker" | "round-stool"): Vec3 => {
  const prop = mirrorShiftGeometry.props.find((candidate) => candidate.id === id);
  if (!prop) throw new Error(`Mirror Shift is missing its ${id} reference prop`);
  return prop.position;
};

const reflection = createPlanarReflection({
  pointMm: mirrorShiftMirrorPlane.point,
  // The camera and both physical props lie at z < 4200 mm, on this oriented side.
  normal: { x: 0, y: 0, z: -1 },
});

const mirrorAperture = {
  centerMm: mirrorShiftGeometry.mirror.center,
  right: { x: 1, y: 0, z: 0 },
  halfWidthMm: mirrorShiftGeometry.mirror.widthMm / 2,
  halfHeightMm: mirrorShiftGeometry.mirror.heightMm / 2,
};

describe("reflected apparent-position focus semantics", () => {
  it("uses the virtual Tall Marker depth for focus and rejects mirror-surface depth", () => {
    expect(mirrorShiftMirrorPlane.point.z).toBe(4200);
    expect(sourcePoint("tall-marker").z).toBe(2400);
    expect(sourcePoint("round-stool").z).toBe(3100);
    expect(mirrorShiftScene.cameraPreset.focalLengthMm).toBe(120);
    expect(mirrorShiftScene.cameraPreset.focusDistanceMm).toBe(6000);
    expect(mirrorShiftScene.cameraPreset.aperture).toBe(11);

    const optics = deriveOpticsState(cameraForMirrorShift(0, 0), mirrorShiftScene);
    const trace = tracePlanarReflection(
      reflection,
      mirrorAperture,
      optics.lensCenterWorld,
      sourcePoint("tall-marker"),
    );
    expect(trace).not.toBeNull();
    if (!trace) return;

    const explicitVirtualCenter = TALL_MARKER_VIRTUAL_CENTER;
    expect(sourcePoint("tall-marker")).toEqual({ x: -900, y: -450, z: 2400 });
    expect(explicitVirtualCenter.z).toBeCloseTo(6000, 10);
    expect(trace.apparentPositionMm.z).toBeCloseTo(6000, 10);
    const explicitGeometryFootprint = physicalFootprint(optics, explicitVirtualCenter);
    const reflectedSourceFootprint = physicalFootprint(optics, trace.apparentPositionMm);
    const incorrectMirrorSurfaceFootprint = physicalFootprint(optics, trace.mirrorIntersectionMm);

    expect(explicitGeometryFootprint.valid).toBe(true);
    expect(reflectedSourceFootprint.valid).toBe(true);
    expect(reflectedSourceFootprint.signedCoCDiameterMm).toBeCloseTo(
      explicitGeometryFootprint.signedCoCDiameterMm,
      10,
    );
    expect(Math.abs(reflectedSourceFootprint.signedCoCDiameterMm)).toBeLessThan(1e-7);
    expect(Math.abs(incorrectMirrorSurfaceFootprint.signedCoCDiameterMm)).toBeGreaterThan(0.01);
    expect(incorrectMirrorSurfaceFootprint.signedCoCDiameterMm).not.toBeCloseTo(
      reflectedSourceFootprint.signedCoCDiameterMm,
      4,
    );

    const directPosition = new THREE.DataTexture(
      new Float32Array([
        trace.mirrorIntersectionMm.x * 0.001,
        trace.mirrorIntersectionMm.y * 0.001,
        trace.mirrorIntersectionMm.z * 0.001,
        1,
      ]),
      1,
      1,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    const reflectedPosition = new THREE.DataTexture(
      new Float32Array([
        trace.apparentPositionMm.x * 0.001,
        trace.apparentPositionMm.y * 0.001,
        trace.apparentPositionMm.z * 0.001,
        1,
      ]),
      1,
      1,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    const radiance = new THREE.DataTexture(
      new Uint8Array([64, 96, 128, 255]),
      1,
      1,
      THREE.RGBAFormat,
      THREE.UnsignedByteType,
    );
    const contribution = {
      id: "mirror-shift-virtual-marker",
      radianceSemantics: "preweighted-linear-radiance" as const,
      radiance,
      apparentWorldPosition: reflectedPosition,
    };
    const resolved = resolveGroundGlassRadianceContributions({
      id: "direct-marker",
      radianceSemantics: "preweighted-linear-radiance",
      radiance,
      apparentWorldPosition: directPosition,
    }, [contribution]);
    expect(resolved.omittedOptionalIds).toEqual([]);
    expect(resolved.contributions[1]?.apparentWorldPosition).toBe(reflectedPosition);
    const directPositionSample = directPosition.image.data as Float32Array;
    expectPositionClose({
      x: directPositionSample[0] / 0.001,
      y: directPositionSample[1] / 0.001,
      z: directPositionSample[2] / 0.001,
    }, trace.mirrorIntersectionMm, 3);
    const worldPositionSample = reflectedPosition.image.data as Float32Array;
    const focusInput = {
      x: worldPositionSample[0] / 0.001,
      y: worldPositionSample[1] / 0.001,
      z: worldPositionSample[2] / 0.001,
    };
    expectPositionClose(focusInput, trace.apparentPositionMm, 4);
    expectPositionClose(focusInput, explicitVirtualCenter, 4);
    expect(physicalFootprint(optics, focusInput).signedCoCDiameterMm).toBeCloseTo(
      explicitGeometryFootprint.signedCoCDiameterMm,
      10,
    );
  });

  it("keeps the Round Stool at its own apparent depth with distinct blur", () => {
    const optics = deriveOpticsState(cameraForMirrorShift(0, 0), mirrorShiftScene);
    const trace = tracePlanarReflection(
      reflection,
      mirrorAperture,
      optics.lensCenterWorld,
      sourcePoint("round-stool"),
    );
    expect(trace).not.toBeNull();
    if (!trace) return;

    const explicitVirtualCenter = ROUND_STOOL_VIRTUAL_CENTER;
    expect(sourcePoint("round-stool")).toEqual({ x: 850, y: -850, z: 3100 });
    expect(explicitVirtualCenter.z).toBeCloseTo(5300, 10);
    expect(trace.apparentPositionMm.z).toBeCloseTo(5300, 10);
    const footprint = physicalFootprint(optics, trace.apparentPositionMm);
    const explicitFootprint = physicalFootprint(optics, explicitVirtualCenter);
    const mirrorDepthFootprint = physicalFootprint(optics, trace.mirrorIntersectionMm);

    expect(footprint.valid).toBe(true);
    expect(Math.abs(footprint.signedCoCDiameterMm)).toBeGreaterThan(1e-6);
    expect(footprint.signedCoCDiameterMm).toBeCloseTo(explicitFootprint.signedCoCDiameterMm, 10);
    expect(footprint.signedCoCDiameterMm).not.toBeCloseTo(mirrorDepthFootprint.signedCoCDiameterMm, 4);
  });

  it.each([
    { rigLateralMm: 2000, frontShiftMm: 0, label: "whole-camera translation" },
    { rigLateralMm: 0, frontShiftMm: -55, label: "Front Shift" },
    { rigLateralMm: 2000, frontShiftMm: -55, label: "combined translation and Front Shift" },
  ])("preserves reflected focus through $label", ({ rigLateralMm, frontShiftMm }) => {
    const camera = cameraForMirrorShift(rigLateralMm, frontShiftMm);
    const optics = deriveOpticsState(camera, mirrorShiftScene);
    const tallTrace = tracePlanarReflection(
      reflection,
      mirrorAperture,
      optics.lensCenterWorld,
      sourcePoint("tall-marker"),
    );
    const stoolTrace = tracePlanarReflection(
      reflection,
      mirrorAperture,
      optics.lensCenterWorld,
      sourcePoint("round-stool"),
    );

    expect(camera.focusDistanceMm).toBe(6000);
    expect(camera.aperture).toBe(11);
    expect(optics.diagnostics.focusObjectDistanceMm).toBeCloseTo(6000, 10);
    expect(optics.cameraBodyLocalGeometry.lensCenterLocal.x).toBeCloseTo(frontShiftMm, 10);
    expect(optics.lensCenterWorld.x).toBeCloseTo(rigLateralMm + frontShiftMm, 10);
    expect(optics.filmCenterWorld.x).toBeCloseTo(rigLateralMm, 10);
    expect(tallTrace).not.toBeNull();
    expect(stoolTrace).not.toBeNull();
    if (!tallTrace || !stoolTrace) return;

    const expectedTallMirrorX =
      optics.lensCenterWorld.x +
      (TALL_MARKER_VIRTUAL_CENTER.x - optics.lensCenterWorld.x) * (4200 / 6000);
    expect(tallTrace.mirrorIntersectionMm.x).toBeCloseTo(expectedTallMirrorX, 10);
    if (rigLateralMm !== 0 || frontShiftMm !== 0) {
      expect(tallTrace.mirrorIntersectionMm.x).not.toBeCloseTo(-630, 4);
    }

    const tall = physicalFootprint(optics, tallTrace.apparentPositionMm);
    const stool = physicalFootprint(optics, stoolTrace.apparentPositionMm);
    expect(Math.abs(tall.signedCoCDiameterMm)).toBeLessThan(1e-7);
    expect(Math.abs(stool.signedCoCDiameterMm)).toBeGreaterThan(1e-6);
    expect(stool.signedCoCDiameterMm).not.toBeCloseTo(tall.signedCoCDiameterMm, 5);
  });
});
