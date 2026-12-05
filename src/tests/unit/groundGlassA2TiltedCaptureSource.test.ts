import { describe, expect, it } from "vitest";
import {
  A2_TILTED_CAPTURE_SOURCE_PINS,
  isSupportedTiltedCaptureSource,
} from "../../../scripts/ground-glass-a2/assess-tilted.mjs";

describe("A2 tilted application capture source pins", () => {
  it("accepts only the retained historical source and the explicit final-integration recapture", () => {
    expect(isSupportedTiltedCaptureSource(A2_TILTED_CAPTURE_SOURCE_PINS.historicalClean)).toBe(true);
    expect(isSupportedTiltedCaptureSource(A2_TILTED_CAPTURE_SOURCE_PINS.finalIntegrationRecapture)).toBe(true);
    expect(isSupportedTiltedCaptureSource(A2_TILTED_CAPTURE_SOURCE_PINS.postMainRecapture)).toBe(true);
    expect(isSupportedTiltedCaptureSource("d88525c4f8872606b1da582f21cfa692e67e4a03")).toBe(false);
    expect(isSupportedTiltedCaptureSource("not-a-commit")).toBe(false);
  });
});
