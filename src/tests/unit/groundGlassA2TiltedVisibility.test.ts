import { describe, expect, it } from "vitest";
import { evaluateA2TiltedVisibilityRecovery } from "../../../scripts/ground-glass-a2/assess-tilted.mjs";

const SURVEY_WIDTH = 80;
const SURVEY_HEIGHT = 64;
const SOURCE_WIDTH = 655;
const SOURCE_HEIGHT = 524;
const CLEAR_DEPTH_BITS = 1065353216;
const SURFACE_WORLD_M = [0, 0, 14];
const SURFACE_TRIANGLE_WORLD_M = [[-1, -1, 14], [1, -1, 14], [0, 1, 14]];

const makeRow = (index: number, kind: string) => {
  const row = Math.floor(index / SURVEY_WIDTH);
  const col = index % SURVEY_WIDTH;
  const isVisible = kind === "architecture";
  const isClipped = kind === "clipped";
  return {
    row,
    col,
    pixelX: Math.floor((col + 0.5) * SOURCE_WIDTH / SURVEY_WIDTH),
    pixelY: SOURCE_HEIGHT - 1 - Math.floor((row + 0.5) * SOURCE_HEIGHT / SURVEY_HEIGHT),
    kind,
    name: isVisible || isClipped ? "courtyard-building" : null,
    faceIndex: isVisible || isClipped ? 3 : undefined,
    instanceId: isVisible || isClipped ? null : undefined,
    hitWorldM: isVisible || isClipped ? SURFACE_WORLD_M : undefined,
    triangleWorldM: isVisible || isClipped ? SURFACE_TRIANGLE_WORLD_M : undefined,
    rayOriginWorldM: [0, 0, 0],
    rayDirectionWorld: [0, 0, 1],
    normalizedDepth: isVisible ? 0.9997 : 1,
    sampledDepthBits: isVisible ? 1065351200 : CLEAR_DEPTH_BITS,
    firstHit: isVisible ? {
      name: "courtyard-building",
      faceIndex: 3,
      hitWorldM: SURFACE_WORLD_M,
      depthM: 14,
    } : undefined,
  };
};

const makeSurvey = (recovered: boolean) => ({
  observation: {
    width: SOURCE_WIDTH,
    height: SOURCE_HEIGHT,
    attachmentDepthBits: 24,
    depthEncoding: "float32-bits-rgba8-le",
    nearM: 0.01,
    farM: recovered ? 18 : 13.53,
    pose: { forwardWorld: [0, 0, 1] },
  },
  survey: {
    rows: Array.from({ length: SURVEY_WIDTH * SURVEY_HEIGHT }, (_, index) =>
      makeRow(index, recovered && index === 0 ? "architecture" : index === 0 ? "clipped" : "open")),
  },
});

describe("A2 tilted full-survey visibility recovery", () => {
  it("derives preserved open samples and a depth-backed recovered first hit", () => {
    const result = evaluateA2TiltedVisibilityRecovery(makeSurvey(false), makeSurvey(true), "stress");
    expect(result.accepted).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.ledger.sampleCount).toBe(5120);
    expect(result.ledger.openSamples).toBe(5119);
    expect(result.ledger.newlyVisibleByKind).toEqual({ architecture: 1 });
    expect(result.ledger.unexpectedFirstHitChanges).toBe(0);
  });

  it("rejects a recovered classification without a finite actual depth sample", () => {
    const extended = makeSurvey(true);
    extended.survey.rows[0] = { ...extended.survey.rows[0]!, normalizedDepth: 1 };
    const result = evaluateA2TiltedVisibilityRecovery(makeSurvey(false), extended, "stress");
    expect(result.accepted).toBe(false);
    expect(result.issues).toContain("stress:visibility-transition-ledger-unqualified");
    expect(result.ledger.newlyVisibleByKind).toEqual({});
  });

  it("rejects changed pixel-center ownership and contradictory far clips", () => {
    const legacy = makeSurvey(false);
    const extended = makeSurvey(true);
    legacy.survey.rows[2] = { ...legacy.survey.rows[2]!, pixelX: 99 };
    extended.observation.farM = 13.53;
    const result = evaluateA2TiltedVisibilityRecovery(legacy, extended, "calibrated");
    expect(result.accepted).toBe(false);
    expect(result.issues).toContain("calibrated:visibility-survey-pose-or-clip-pair-is-inconsistent");
    expect(result.ledger.unexpectedFirstHitChanges).toBeGreaterThan(0);
  });
});
