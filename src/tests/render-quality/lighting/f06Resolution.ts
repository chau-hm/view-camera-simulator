import { resolveGroundGlassRttDimensions } from "../../../render/groundGlassRttDimensions";
import { getRenderQualitySettings } from "../../../render/renderQuality";
import type { RunManifest } from "./manifest";

type Pair = readonly [number, number];

const rounding = "nearest integer, minimum one pixel; proportionally clamp width then height" as const;

export type F06ResolutionProvenance = {
  browserDpr: number;
  configuredRendererDpr: number;
  observedRendererDpr: number;
  canvasLogical: Pair;
  canvasBacking: Pair;
  effectiveBackingScale: Pair;
  internalRtt: Pair;
  configuredGroundGlassScale: number;
  rttSizing: { rounding: typeof rounding; wasClamped: boolean };
};

function expectedTarget(logical: Pair, rendererDpr: number) {
  return resolveGroundGlassRttDimensions({
    logicalWidth: logical[0], logicalHeight: logical[1], renderQuality: "standard", devicePixelRatio: rendererDpr,
  });
}

/** Called post-blit with the allocated color target and gl.getPixelRatio() from the scoped runtime observation. */
export function observeF06Resolution(canvas: HTMLCanvasElement, target: Pair, rendererDpr: number): F06ResolutionProvenance {
  const { width, height } = canvas.getBoundingClientRect();
  const quality = getRenderQualitySettings("standard");
  return {
    browserDpr: window.devicePixelRatio,
    configuredRendererDpr: quality.dpr,
    observedRendererDpr: rendererDpr,
    canvasLogical: [width, height],
    canvasBacking: [canvas.width, canvas.height],
    effectiveBackingScale: [canvas.width / width, canvas.height / height],
    internalRtt: [target[0], target[1]],
    configuredGroundGlassScale: quality.groundGlassScale,
    rttSizing: { rounding, wasClamped: expectedTarget([width, height], rendererDpr).wasClamped },
  };
}

function samePair(a: Pair | null, b: Pair) {
  return a?.length === 2 && b.length === 2 && a[0] === b[0] && a[1] === b[1];
}

/** Validates supplementary F06 records. Historical v2 manifests require no supplement. */
export function validateF06Resolution(p: F06ResolutionProvenance, legacy: RunManifest["resolution"], decodedPng: Pair) {
  const quality = getRenderQualitySettings("standard");
  if (!Number.isFinite(p.browserDpr) || p.browserDpr <= 0 || p.browserDpr !== legacy.dpr ||
      p.configuredRendererDpr !== quality.dpr || p.observedRendererDpr !== p.configuredRendererDpr ||
      p.configuredGroundGlassScale !== quality.groundGlassScale) {
    throw new RangeError("Contradictory F06 browser or renderer quality provenance");
  }
  // This experiment fixes the untransformed logical surface to the requested size.
  if (![p.canvasLogical, p.canvasBacking, p.internalRtt].every(size =>
    size.length === 2 && size.every(n => Number.isSafeInteger(n) && n > 0)) ||
      !samePair(legacy.requested, p.canvasLogical) || !samePair(legacy.image, p.canvasBacking) ||
      !samePair(decodedPng, p.canvasBacking) || !samePair(legacy.target, p.internalRtt)) {
    throw new RangeError("Contradictory F06 canvas, PNG or target dimensions");
  }
  const [w, h] = p.canvasLogical;
  const [bw, bh] = p.canvasBacking;
  if (!samePair(p.effectiveBackingScale, [bw / w, bh / h]) ||
      !samePair(p.canvasBacking, [Math.floor(w * p.observedRendererDpr), Math.floor(h * p.observedRendererDpr)])) {
    throw new RangeError("Contradictory F06 backing scale");
  }
  const dims = expectedTarget(p.canvasLogical, p.observedRendererDpr);
  if (!samePair(p.internalRtt, [dims.internalWidthPx, dims.internalHeightPx]) ||
      p.rttSizing.rounding !== rounding || p.rttSizing.wasClamped !== dims.wasClamped) {
    throw new RangeError("Contradictory F06 allocated RTT or sizing rule");
  }
}
