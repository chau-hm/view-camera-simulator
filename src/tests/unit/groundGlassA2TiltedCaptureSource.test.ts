import { describe, expect, it } from "vitest";
import {
  A2_TILTED_CAPTURE_SOURCE_PINS,
  isSupportedTiltedCaptureSource,
  isAuditedTiltedActivationDiff,
} from "../../../scripts/ground-glass-a2/assess-tilted.mjs";

describe("A2 tilted application capture source pins", () => {
  it("accepts only the exact production policy blob transition", () => {
    const diff = ":100644 100644 158625bf77d2eb7e60ceb9882061179a3be808b5 c781b01a618b9587e2ca7886a1af7e24c2b0bfe0 M\0src/render/GroundGlassRenderSurface.tsx\0";
    expect(isAuditedTiltedActivationDiff(A2_TILTED_CAPTURE_SOURCE_PINS.postMainRecapture, diff)).toBe(true);
    expect(isAuditedTiltedActivationDiff(A2_TILTED_CAPTURE_SOURCE_PINS.historicalClean, diff)).toBe(false);
    expect(isAuditedTiltedActivationDiff(A2_TILTED_CAPTURE_SOURCE_PINS.postMainRecapture, diff.replace("c781", "c780"))).toBe(false);
    expect(isAuditedTiltedActivationDiff(A2_TILTED_CAPTURE_SOURCE_PINS.postMainRecapture, diff + diff)).toBe(false);
  });
  it("accepts only the retained historical source and the explicit final-integration recapture", () => {
    expect(isSupportedTiltedCaptureSource(A2_TILTED_CAPTURE_SOURCE_PINS.historicalClean)).toBe(true);
    expect(isSupportedTiltedCaptureSource(A2_TILTED_CAPTURE_SOURCE_PINS.finalIntegrationRecapture)).toBe(true);
    expect(isSupportedTiltedCaptureSource(A2_TILTED_CAPTURE_SOURCE_PINS.postMainRecapture)).toBe(true);
    expect(isSupportedTiltedCaptureSource("d88525c4f8872606b1da582f21cfa692e67e4a03")).toBe(false);
    expect(isSupportedTiltedCaptureSource("not-a-commit")).toBe(false);
  });
});
