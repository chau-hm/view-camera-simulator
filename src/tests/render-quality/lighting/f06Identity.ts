import {
  canPublishGroundGlassFrame,
  type GroundGlassAcceptedRequestIdentity,
  type GroundGlassFrameResult,
  type GroundGlassRendererGenerationIdentity,
} from "../../../render/backend/groundGlassBackendContracts";
import type { GroundGlassRuntimeInfoObservation } from "../../../render/groundGlassRuntimeObservation";

type Sample = {
  runtimeOwnerId: string; runtimeSampledAtMs: number; runtimeGenerationId: string; runtimeRequestId: string;
  resourceGeneration: number; target: [number, number]; gain: number; rendererPixelRatio: number;
};

const sameAllocation = (a: Sample, b: Sample) =>
  a.runtimeOwnerId === b.runtimeOwnerId && a.resourceGeneration === b.resourceGeneration &&
  a.target[0] === b.target[0] && a.target[1] === b.target[1] && a.rendererPixelRatio === b.rendererPixelRatio;

// One gate per mounted research renderer. Diagnostics emit after the standard blit on sampled
// frames; other request observations can carry a copied, older rendererStats timestamp.
export class F06CaptureGate {
  readonly generation: GroundGlassRendererGenerationIdentity;
  private mounted = false;
  private request?: GroundGlassAcceptedRequestIdentity;
  private newestSampleMs = -Infinity;
  private newestFrame = 0;
  private sample?: Sample;
  private ready?: Sample;
  private armed?: Sample;
  private consumed = false;

  constructor(generation: GroundGlassRendererGenerationIdentity) { this.generation = generation; }

  rendererMounted(generation: GroundGlassRendererGenerationIdentity, api: string) {
    this.mounted = generation.generationId === this.generation.generationId &&
      generation.channelId === this.generation.channelId && api === "webgl2";
  }

  accept(request?: GroundGlassAcceptedRequestIdentity) {
    this.request = request;
    this.sample = this.ready = this.armed = undefined;
    this.consumed = false;
  }

  observe(observation: GroundGlassRuntimeInfoObservation) {
    const { generation, ownerId, info } = observation;
    if (!this.mounted || generation.generationId !== this.generation.generationId ||
        generation.channelId !== this.generation.channelId || observation.channelId !== generation.channelId) return;
    const stamp = info?.rendererStats?.sampledAtMs;
    if (stamp === undefined || !Number.isFinite(stamp) || stamp <= this.newestSampleMs) return;
    this.newestSampleMs = stamp;
    this.sample = undefined;
    if (observation.scope !== "request" || !this.request ||
        observation.requestIdentity.channelId !== this.request.channelId ||
        observation.requestIdentity.requestId !== this.request.requestId ||
        observation.requestIdentity.sceneId !== this.request.sceneId || !info ||
        !ownerId || info.ownerId !== ownerId || info.channel !== observation.channelId ||
        info.frameExecutionError || info.failedPass) return;
    const resourceGeneration = info.resourceGeneration;
    const target: [number, number] = [info.colorTargetWidthPx, info.colorTargetHeightPx];
    const gain = info.groundGlassIlluminanceGain;
    if (!resourceGeneration || !Number.isSafeInteger(resourceGeneration) || resourceGeneration < 1 ||
        !target.every(x => Number.isSafeInteger(x) && x > 0) ||
        target[0] !== info.internalWidthPx || target[1] !== info.internalHeightPx ||
        !Number.isFinite(info.rendererPixelRatio) || info.rendererPixelRatio <= 0 ||
        gain === undefined || !Number.isFinite(gain) || gain <= 0) return;
    this.sample = {
      runtimeOwnerId: ownerId, runtimeSampledAtMs: stamp, runtimeGenerationId: generation.generationId,
      runtimeRequestId: observation.requestIdentity.requestId, resourceGeneration, target, gain,
      rendererPixelRatio: info.rendererPixelRatio,
    };
  }

  arm(generationId: string, requestId: string) {
    if (!this.mounted || this.consumed || this.armed || !this.ready ||
        this.generation.generationId !== generationId || this.request?.requestId !== requestId) return false;
    this.armed = this.ready;
    return true;
  }

  finish(frame: GroundGlassFrameResult): { sample: Sample; capture: boolean } | undefined {
    const sample = this.sample;
    this.sample = undefined; // a runtime update can qualify at most the immediately following completion
    if (frame.status !== "completed" || !canPublishGroundGlassFrame(frame, {
      mounted: this.mounted, activeGeneration: this.generation, latestAcceptedRequest: this.request ?? null,
    })) return;
    const prefix = this.generation.generationId + ":frame:";
    const ordinal = Number(frame.frameId.slice(prefix.length));
    if (!frame.frameId.startsWith(prefix) || !Number.isSafeInteger(ordinal) || ordinal <= this.newestFrame) return;
    this.newestFrame = ordinal;
    if (!sample || this.consumed) return;
    const armed = this.armed;
    if (armed && (!sameAllocation(armed, sample) || armed.gain !== sample.gain)) {
      // Invalidate the arm. A caller must explicitly arm again for the changed allocation.
      this.ready = this.armed = undefined;
      return;
    }
    this.ready = sample;
    if (armed) {
      this.armed = undefined;
      this.consumed = true;
    }
    return { sample, capture: Boolean(armed) };
  }
}
