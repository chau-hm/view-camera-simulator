import { describe, expect, it } from "vitest";
import type { GroundGlassFrameResult } from "../../render/backend/groundGlassBackendContracts";
import type { GroundGlassRttRuntimeInfo } from "../../render/groundGlassRttDimensions";
import type { GroundGlassRuntimeInfoObservation } from "../../render/groundGlassRuntimeObservation";
import { F06CaptureGate } from "../render-quality/lighting/f06Identity";

const generation = { channelId: "default", generationId: "mounted-2" } as const;
const earlierGeneration = { ...generation, generationId: "mounted-1" };
const current = { channelId: "default", requestId: "restored-f11", sceneId: "architecture-rise" };
const earlier = { ...current, requestId: "initial-f11" };
const completed = (n: number, request = current, instance: typeof generation | typeof earlierGeneration = generation): GroundGlassFrameResult => ({
  status: "completed", generation: instance, request, requiredOperations: "all-completed", frameId: instance.generationId + ":frame:" + n,
});
const observation = (stamp: number, info: Partial<GroundGlassRttRuntimeInfo> = {}): GroundGlassRuntimeInfoObservation => ({
  scope: "request", channelId: "default", ownerId: "mounted-owner", generation, requestIdentity: current,
  info: {
    ownerId: "mounted-owner", channel: "default", resourceGeneration: 1, groundGlassIlluminanceGain: 0.9,
    colorTargetWidthPx: 638, colorTargetHeightPx: 510, internalWidthPx: 638, internalHeightPx: 510,
    rendererPixelRatio: 1.5, rendererStats: { sampledAtMs: stamp }, ...info,
  } as GroundGlassRttRuntimeInfo,
});

function warmed() {
  const gate = new F06CaptureGate(generation);
  gate.rendererMounted(generation, "webgl2");
  gate.accept(current);
  gate.observe(observation(1));
  expect(gate.finish(completed(1))?.capture).toBe(false);
  expect(gate.arm(generation.generationId, current.requestId)).toBe(true);
  return gate;
}

describe("F06 armed post-blit capture", () => {
  it("rejects an earlier f/11 completion or observation while restored f/11 is armed", () => {
    const gate = warmed();
    gate.observe(observation(2));
    expect(gate.finish(completed(2, earlier))).toBeUndefined();
    gate.observe({ ...observation(3), scope: "request", requestIdentity: earlier });
    expect(gate.finish(completed(3))).toBeUndefined();
    gate.observe(observation(4));
    expect(gate.finish(completed(4))?.capture).toBe(true);
  });

  it("rejects an earlier renderer completion or observation even when the request and resource IDs match", () => {
    const gate = warmed();
    gate.observe(observation(2));
    expect(gate.finish(completed(2, current, earlierGeneration))).toBeUndefined();
    gate.observe({ ...observation(3), generation: earlierGeneration });
    expect(gate.finish(completed(3))).toBeUndefined();
  });

  it.each([{ resourceGeneration: 2 }, { ownerId: "other-owner" }, { internalWidthPx: 300 }])(
    "rejects mismatched allocation or runtime ownership %o", (mismatch) => {
      const gate = warmed();
      gate.observe(observation(2, mismatch));
      expect(gate.finish(completed(2))).toBeUndefined();
    });

  it("rejects failed completion and does not reuse that frame's sample", () => {
    const gate = warmed();
    gate.observe(observation(2));
    expect(gate.finish({ status: "failed", generation, request: current, failedStage: null, failureReason: "synthetic failure" })).toBeUndefined();
    expect(gate.finish(completed(3))).toBeUndefined();
  });

  it("requires a fresh post-blit sample and consumes the intended arm once", () => {
    const gate = warmed();
    gate.observe(observation(1)); // old rendererStats copied into a later diagnostics update
    expect(gate.finish(completed(2))).toBeUndefined();
    gate.observe(observation(3));
    expect(gate.finish(completed(3))?.capture).toBe(true);
    expect(gate.finish(completed(3))).toBeUndefined();
    expect(gate.arm(generation.generationId, current.requestId)).toBe(false);
    gate.observe(observation(4));
    expect(gate.finish(completed(4))).toBeUndefined();
  });

  it("invalidates the arm as the transaction ends and requires an actual mounted WebGL2 renderer", () => {
    const gate = warmed();
    gate.accept(undefined);
    gate.observe(observation(2));
    expect(gate.finish(completed(2))).toBeUndefined();
    const unmounted = new F06CaptureGate(generation);
    unmounted.accept(current);
    unmounted.observe(observation(3));
    expect(unmounted.finish(completed(3))).toBeUndefined();
    expect(unmounted.arm(generation.generationId, current.requestId)).toBe(false);
  });
});
