import { describe, expect, it } from "vitest";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import {
  getAllScenes,
  getSceneFocusDistanceRange,
  getLazySceneAssets,
  getNextSceneId,
  getPreloadSceneAssets,
  getRequiredSceneAssets,
  sceneOrder,
  sceneRegistry,
} from "../../scenes/definitions";
import { architectureRiseScene } from "../../scenes/definitions/architecture-rise";
import { architectureForegroundScene } from "../../scenes/definitions/architecture-foreground";
import { interiorCornerScene } from "../../scenes/definitions/interior-corner";
import { focusFundamentalsTwoTargets } from "../../scenes/definitions/focus-fundamentals-two-targets";
import { understandingCameraMovementsScene } from "../../scenes/definitions/understanding-camera-movements";
import { shelfSwingScene } from "../../scenes/definitions/shelf-swing";
import { tableTiltScene } from "../../scenes/definitions/table-tilt";
import { mirrorShiftScene } from "../../scenes/definitions/mirror-shift";
import { obliqueArchitectureScene } from "../../scenes/definitions/oblique-architecture";
import { obliqueTabletopScene } from "../../scenes/definitions/oblique-tabletop";
import { viewCameraAnatomyScene } from "../../scenes/definitions/view-camera-anatomy";
import { stillLifeStudioScene } from "../../scenes/definitions/still-life-studio";
import shelfSwingGeometry from "../../scenes/shelfSwingGeometry";
import obliqueArchitectureGeometry from "../../scenes/obliqueArchitectureGeometry";
import obliqueTabletopGeometry from "../../scenes/obliqueTabletopGeometry";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";

describe("scene definitions", () => {
  it("opts the Wave 1 scenes into schema-v1 while preserving existing variation contracts", () => {
    expect(architectureForegroundScene.sceneVariation).toEqual({ enabled: true, schemaVersion: 1 });
    expect(tableTiltScene.sceneVariation).toEqual({ enabled: true, schemaVersion: 1 });
    expect(architectureRiseScene.sceneVariation).toEqual({ enabled: true, schemaVersion: 1 });
    expect(interiorCornerScene.sceneVariation).toEqual({
      enabled: true,
      schemaVersion: 3,
      supportedSchemaVersions: [1, 2, 3],
    });
    expect(shelfSwingScene.sceneVariation).toEqual({
      enabled: true,
      schemaVersion: 1,
      supportedSchemaVersions: [1, 2],
    });
    expect(stillLifeStudioScene.sceneVariation).toEqual({ enabled: true, schemaVersion: 1 });
  });

  it("registers the core scenes", () => {
    // allow additional debug scenes to be registered in tests/environments
    expect(Object.keys(sceneRegistry)).toEqual(
      expect.arrayContaining([
        "architecture-rise",
        "oblique-architecture",
        "table-tilt",
        "shelf-swing",
      ]),
    );
    expect(sceneRegistry["table-tilt"]).toBe(tableTiltScene);
    expect(sceneRegistry["mirror-shift"]).toBe(mirrorShiftScene);
    expect(sceneRegistry["oblique-architecture"]).toBe(obliqueArchitectureScene);
    expect(sceneOrder).toContain("table-tilt");
    expect(sceneOrder).toContain("mirror-shift");
    expect(getAllScenes().length).toBeGreaterThanOrEqual(3);
  });

  it("restricts shift and rear swing to their supported scenes", () => {
    for (const scene of getAllScenes().filter((candidate) =>
      ![viewCameraAnatomyScene.id, stillLifeStudioScene.id].includes(candidate.id),
    )) {
      expect(scene.movementCapabilities?.available ?? []).not.toContain("frontShiftMm");
      expect(scene.movementCapabilities?.available ?? []).not.toContain("rearShiftMm");
      expect(scene.movementCapabilities?.available.includes("rearSwingDeg") ?? false).toBe(
        scene.id === "macro-compound-movements",
      );
    }
  });

  it("defines Still-Life Studio as seeded Free Practice with front and rear movements", () => {
    expect(stillLifeStudioScene.sceneVariation).toEqual({ enabled: true, schemaVersion: 1 });
    expect(stillLifeStudioScene.movementCapabilities?.available).toEqual([
      "frontRiseMm",
      "frontShiftMm",
      "frontTiltDeg",
      "frontSwingDeg",
      "rearRiseMm",
      "rearShiftMm",
      "rearTiltDeg",
      "rearSwingDeg",
    ]);
    expect(stillLifeStudioScene.movementCapabilities?.selectionMode).toBe("single");
    expect(stillLifeStudioScene.focusTargets.map(({ id }) => id)).toEqual([
      "still-life-near",
      "still-life-middle",
      "still-life-far",
    ]);
    expect(stillLifeStudioScene.cameraPreset.focusDistanceMm).toBe(4100);
    expect(stillLifeStudioScene.cameraPreset.aperture).toBe(11);
  });

  it("exposes only the front movement controls needed by Lesson 0", () => {
    expect(viewCameraAnatomyScene.movementCapabilities).toEqual({
      available: [
        "frontRiseMm",
        "frontShiftMm",
        "frontTiltDeg",
        "frontSwingDeg",
      ],
      selectionMode: "multiple",
      defaultMovement: "frontRiseMm",
    });
    expect(viewCameraAnatomyScene.movementCapabilities?.available).not.toContain("rearShiftMm");
    expect(viewCameraAnatomyScene.movementCapabilities?.available).not.toContain("rearSwingDeg");
  });

  it("declares Lesson 0's selectable focus as travel relative to its scene baseline", () => {
    expect(viewCameraAnatomyScene.focusStandardCapability?.placement).toBe("scene-baseline");
    expect(focusFundamentalsTwoTargets.focusStandardCapability?.placement).toBe("rear-datum");
  });

  it("defines architecture composition targets for top and main building", () => {
    const compositionTargetIds = architectureRiseScene.compositionTargets.map(
      (target) => target.id,
    );
    expect(compositionTargetIds).toContain("building-top");
    expect(compositionTargetIds).toContain("building-main-body");
    expect(architectureRiseScene.cameraPreset.frontRiseMm).toBe(0);
  });

  it("keeps real-image finite-focus ranges strictly beyond the current focal length", () => {
    expect(architectureRiseScene.finiteFocusStrategy?.focusDistanceReference).toBe(
      "lens-to-focus-plane",
    );
    expect(getSceneFocusDistanceRange(architectureRiseScene.id, 150).min).toBe(3090);
    expect(getSceneFocusDistanceRange(tableTiltScene.id, 150).min).toBe(160);
    expect(getSceneFocusDistanceRange(architectureRiseScene.id, 150).min).toBeGreaterThan(150);
    expect(getSceneFocusDistanceRange(tableTiltScene.id, 150).min).toBeGreaterThan(150);
    expect(getSceneFocusDistanceRange(architectureRiseScene.id, 150).max).toBe(13000);
    expect(architectureRiseScene.cameraPreset.focusDistanceMm).toBeGreaterThanOrEqual(3090);
    expect(architectureRiseScene.cameraPreset.focusDistanceMm).toBeLessThanOrEqual(13000);
  });

  it("keeps Architecture Rise minimum focus at a scene-scale real-image distance", () => {
    const minimumFocusMm = getSceneFocusDistanceRange(architectureRiseScene.id, 150).min;
    const optics = deriveOpticsState({
      ...DEFAULT_CAMERA_STATE,
      ...architectureRiseScene.cameraPreset,
      activeSceneId: architectureRiseScene.id,
      focusDistanceMm: minimumFocusMm,
    }, architectureRiseScene);

    expect(minimumFocusMm).toBe(3090);
    expect(optics.diagnostics.focusObjectDistanceMm).toBeCloseTo(3090, 8);
    expect(optics.diagnostics.imageDistanceMm).toBeCloseTo(150 * 3090 / (3090 - 150), 8);
    expect(optics.diagnostics.imageDistanceMm).toBeLessThan(160);
    expect(optics.diagnostics.imageDistanceMm).not.toBeCloseTo(2400, 0);
  });

  it("defines near/mid/far table focus targets", () => {
    const focusTargetIds = tableTiltScene.focusTargets.map((target) => target.id);
    expect(focusTargetIds).toEqual(["near-cup", "mid-notebook", "far-book"]);
  });

  it("defines Oblique Tabletop as a compound-focus scene", () => {
    expect(obliqueTabletopScene.name).toBe("Oblique Tabletop");
    expect(obliqueTabletopScene.cameraPreset.focusDistanceMm).toBe(
      obliqueTabletopGeometry.canonicalFocusDistanceMm,
    );
    expect(obliqueTabletopScene.cameraPreset.aperture).toBe(11);
    expect(obliqueTabletopScene.movementCapabilities).toEqual({
      available: ["frontTiltDeg", "frontSwingDeg"],
      selectionMode: "multiple",
      defaultMovement: "frontTiltDeg",
    });
    expect(obliqueTabletopScene.cameraControlPolicy).toEqual({
      aperture: "fixed",
      infinityReset: false,
    });
    expect(obliqueTabletopScene.focusDistanceRangeMm).toEqual(
      obliqueTabletopGeometry.focusDistanceRangeMm,
    );
    expect(obliqueTabletopScene.focusTargets).toEqual(
      obliqueTabletopGeometry.subjectBoardVisibleFocusTargets,
    );
    expect(obliqueTabletopScene.focusTargets).not.toEqual(
      obliqueTabletopGeometry.subjectBoardAnalyticalFocusTargets,
    );
    expect(obliqueTabletopScene.compositionTargets.map((target) => target.id)).toEqual([
      "subject-board-plane",
    ]);
    expect(sceneOrder).toContain("oblique-tabletop");
  });

  it("keeps the table level while the subject board is oblique in both directions", () => {
    const nearToFarDepthVariation = Math.abs(
      obliqueTabletopGeometry.subjectBoardExtents.far.surfaceCenterWorld.z -
        obliqueTabletopGeometry.subjectBoardExtents.near.surfaceCenterWorld.z,
    );
    const leftToRightDepthVariation = Math.abs(
      obliqueTabletopGeometry.subjectBoardExtents.right.surfaceCenterWorld.z -
        obliqueTabletopGeometry.subjectBoardExtents.left.surfaceCenterWorld.z,
    );
    const tableNormal = obliqueTabletopGeometry.tabletopTopSurfacePlane.normal;
    const boardNormal = obliqueTabletopGeometry.subjectBoardPlane.normal;

    expect(nearToFarDepthVariation).toBeGreaterThan(2000);
    expect(leftToRightDepthVariation).toBeGreaterThan(200);
    expect(tableNormal).toEqual({ x: 0, y: 1, z: 0 });
    expect(Math.abs(boardNormal.x)).toBeGreaterThan(0.1);
    expect(Math.abs(boardNormal.z)).toBeGreaterThan(0.1);
    expect(Math.hypot(boardNormal.x, boardNormal.y, boardNormal.z)).toBeCloseTo(1, 8);
  });

  it("keeps the inclined subject board supported within the level table footprint", () => {
    const tableHalfWidth = obliqueTabletopGeometry.tabletop.width / 2;
    const tableHalfDepth = obliqueTabletopGeometry.tabletop.depth / 2;
    const tableTopY =
      obliqueTabletopGeometry.tabletop.center.y +
      obliqueTabletopGeometry.tabletop.thickness / 2;
    const boardCorners = obliqueTabletopGeometry.getSubjectBoardWorldCorners();

    boardCorners.forEach((corner) => {
      expect(Math.abs(corner.x - obliqueTabletopGeometry.tabletop.center.x)).toBeLessThanOrEqual(
        tableHalfWidth,
      );
      expect(Math.abs(corner.z - obliqueTabletopGeometry.tabletop.center.z)).toBeLessThanOrEqual(
        tableHalfDepth,
      );
    });

    const supportedEdgeBottom = obliqueTabletopGeometry.subjectBoardLocalPointToWorld({
      x: 0,
      y: -obliqueTabletopGeometry.subjectBoard.thickness / 2,
      z: obliqueTabletopGeometry.subjectBoard.nearLocalDepth,
    });
    expect(supportedEdgeBottom.y).toBeCloseTo(tableTopY, 8);
    expect(obliqueTabletopGeometry.subjectBoardSupports.every((support) => support.height > 0)).toBe(true);
  });

  it("locks Focus Fundamentals to its fixed f/11 working aperture", () => {
    expect(focusFundamentalsTwoTargets.cameraPreset.aperture).toBe(11);
    expect(focusFundamentalsTwoTargets.cameraControlPolicy?.aperture).toBe("fixed");
  });

  it("keeps Mirror Shift in a fixed neutral camera state", () => {
    expect(mirrorShiftScene.name).toBe("Mirror Shift");
    expect(mirrorShiftScene.cameraPreset.focalLengthMm).toBe(120);
    expect(mirrorShiftScene.cameraPreset.focusDistanceMm).toBe(6000);
    expect(mirrorShiftScene.cameraPreset.aperture).toBe(11);
    expect(mirrorShiftScene.finiteFocusStrategy).toEqual({
      kind: "rear-standard-thin-lens",
      lensDatum: "baseline-origin",
      focusDistanceReference: "lens-to-focus-plane",
      filmDepthReference: "rear-standard-z",
    });
    expect(mirrorShiftScene.cameraControlPolicy).toEqual({
      movement: "fixed",
      focusDistance: "fixed",
      aperture: "fixed",
      infinityReset: false,
    });
    expect(mirrorShiftScene.focusTargets).toHaveLength(0);
    expect(mirrorShiftScene.compositionTargets).toHaveLength(0);
  });

  it("keeps Understanding Camera Movements at its fixed f/11 working aperture", () => {
    expect(understandingCameraMovementsScene.cameraPreset.aperture).toBe(11);
    expect(understandingCameraMovementsScene.cameraControlPolicy?.aperture).toBe("fixed");
  });

  it("defines the Oblique Architecture scene with the shared Rise/Swing capability", () => {
    expect(obliqueArchitectureScene.description).toBe(
      "Combine Front Rise and Front Swing to frame an oblique building while keeping verticals parallel and the receding façade sharp.",
    );
    expect(obliqueArchitectureScene.cameraPreset.focusDistanceMm).toBe(
      obliqueArchitectureGeometry.canonicalFocusDistanceMm,
    );
    expect(obliqueArchitectureScene.focusDistanceRangeMm).toEqual(
      obliqueArchitectureGeometry.focusDistanceRangeMm,
    );
    expect(getSceneFocusDistanceRange(obliqueArchitectureScene.id)).toEqual(
      obliqueArchitectureGeometry.focusDistanceRangeMm,
    );
    expect(obliqueArchitectureScene.cameraControlPolicy).toEqual({
      aperture: "fixed",
      infinityReset: false,
    });
    expect(obliqueArchitectureScene.movementCapabilities).toEqual({
      available: ["frontRiseMm", "frontSwingDeg"],
      selectionMode: "multiple",
      defaultMovement: "frontRiseMm",
    });
    expect(obliqueArchitectureScene.focusTargets).toEqual(
      obliqueArchitectureGeometry.focusTargets,
    );
    expect(obliqueArchitectureScene.compositionTargets.map((target) => target.id)).toEqual([
      "building-top",
      "building-base",
      "target-facade",
    ]);
    expect(sceneOrder).toContain("oblique-architecture");
  });

  it("preserves larger explicit focus ranges above the physical floor", () => {
    expect(getSceneFocusDistanceRange("architecture-foreground", 150).min).toBe(
      3500,
    );
    expect(getSceneFocusDistanceRange(obliqueArchitectureScene.id, 150)).toEqual(
      obliqueArchitectureGeometry.focusDistanceRangeMm,
    );
  });

  it("derives the table range from scene bounds while applying the real-image floor", () => {
    expect(getSceneFocusDistanceRange(tableTiltScene.id)).toEqual({
      min: Math.max(160, tableTiltScene.bounds.min.z),
      max: Math.max(tableTiltScene.bounds.min.z, tableTiltScene.bounds.max.z),
    });
  });

  it("defines near/mid/far shelf focus targets", () => {
    const focusTargetIds = shelfSwingScene.focusTargets.map((target) => target.id);
    expect(focusTargetIds).toEqual(["shelf-front", "shelf-middle", "shelf-back"]);
    expect(shelfSwingScene.cameraPreset.focusDistanceMm).toBe(
      shelfSwingGeometry.canonicalFocusDistanceMm,
    );
    expect(shelfSwingScene.cameraPreset).toMatchObject({
      frontRiseMm: 0,
      frontTiltDeg: 0,
      frontSwingDeg: 0,
      aperture: 11,
    });
    expect(shelfSwingScene.bounds).toEqual(shelfSwingGeometry.sceneBounds);
    expect(shelfSwingScene.focusTargets).toEqual(shelfSwingGeometry.focusTargets);
    expect(shelfSwingScene.compositionTargets[0].worldBounds).toEqual(
      shelfSwingGeometry.compositionTargetBounds,
    );
  });

  it("keeps three table targets not all sharp at zero tilt and f/22", () => {
    const opticsState = deriveOpticsState(
      {
        ...DEFAULT_CAMERA_STATE,
        activeSceneId: tableTiltScene.id,
        aperture: 22,
        frontTiltDeg: 0,
      },
      tableTiltScene,
    );

    const allSharp = opticsState.focusTargets.every((target) => target.sharpness >= 0.8);
    expect(allSharp).toBe(false);
  });

  it("keeps three shelf targets not all sharp at zero swing and f/22", () => {
    const opticsState = deriveOpticsState(
      {
        ...DEFAULT_CAMERA_STATE,
        activeSceneId: shelfSwingScene.id,
        aperture: 22,
        frontSwingDeg: 0,
      },
      shelfSwingScene,
    );

    const allSharp = opticsState.focusTargets.every((target) => target.sharpness >= 0.8);
    expect(allSharp).toBe(false);
  });

  it("keeps the oblique tabletop neutral setup physically out of focus across depth", () => {
    const opticsState = deriveOpticsState(
      {
        ...DEFAULT_CAMERA_STATE,
        ...obliqueTabletopScene.cameraPreset,
        activeSceneId: obliqueTabletopScene.id,
        activeTaskId: null,
        mode: "free",
      },
      obliqueTabletopScene,
    );

    expect(opticsState.diagnostics.fallbackApplied).toBe(false);
    const sharpnessById = new Map(
      opticsState.focusTargets.map((target) => [target.id, target.physicalPointSharpness]),
    );
    expect(opticsState.focusTargets).toHaveLength(7);
    expect(sharpnessById.get("middle")).toBeGreaterThan(
      sharpnessById.get("near-left") ?? 1,
    );
    expect(sharpnessById.get("middle")).toBeGreaterThan(
      sharpnessById.get("far-right") ?? 1,
    );
    expect(opticsState.focusTargets.some((target) => target.status !== "sharp")).toBe(true);
    expect(
      opticsState.focusTargets.some((target) =>
        (target.physicalPointSharpness ?? 1) < 0.8,
      ),
    ).toBe(true);
  });

  it("exposes required, lazy, and preload scene assets", () => {
    const required = getRequiredSceneAssets("architecture-rise");
    const lazy = getLazySceneAssets("architecture-rise");
    const nextSceneId = getNextSceneId("architecture-rise");
    const preload = getPreloadSceneAssets("architecture-rise");

    expect(required.length).toBeGreaterThan(0);
    expect(lazy.length).toBeGreaterThan(0);
    expect(nextSceneId).toBe("architecture-foreground");
    expect(preload.length).toBeGreaterThan(0);
    expect(sceneOrder.at(-1)).toBe("macro-compound-movements");
    expect(getNextSceneId("mirror-shift")).toBe("oblique-architecture");
    expect(getNextSceneId("oblique-architecture")).toBe("interior-corner");
    expect(getNextSceneId("interior-corner")).toBe("macro-bellows-extension");
    expect(getNextSceneId("macro-bellows-extension")).toBe("macro-depth-of-field");
    expect(getNextSceneId("macro-depth-of-field")).toBe("macro-oblique-plane");
    expect(getNextSceneId("macro-oblique-plane")).toBe("macro-compound-movements");
    expect(getNextSceneId("macro-compound-movements")).toBeNull();
  });
});
