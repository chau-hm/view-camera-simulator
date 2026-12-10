import { describe, expect, it, vi } from "vitest";
import { observeF06Resolution, validateF06Resolution, type F06ResolutionProvenance } from "../render-quality/lighting/f06Resolution";

describe("RQ1-B.0 supplementary F06 resolution", () => {
  function observe(w = 500, h = 400, target: readonly [number, number] = [638, 510]) {
    const canvas = document.createElement("canvas");
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, w, h));
    canvas.width = Math.floor(w * 1.5);
    canvas.height = Math.floor(h * 1.5);
    return observeF06Resolution(canvas, target, 1.5);
  }
  const legacy = { requested: [500, 400], image: [750, 600], target: [638, 510], dpr: window.devicePixelRatio } as const;

  it("keeps browser, configured renderer, measured backing and real target separate after serialization", () => {
    const p = JSON.parse(JSON.stringify(observe())) as F06ResolutionProvenance;
    expect(p).toMatchObject({
      browserDpr: window.devicePixelRatio, configuredRendererDpr: 1.5, observedRendererDpr: 1.5,
      canvasLogical: [500, 400], canvasBacking: [750, 600], effectiveBackingScale: [1.5, 1.5],
      internalRtt: [638, 510], configuredGroundGlassScale: 0.85, rttSizing: { wasClamped: false },
    });
    validateF06Resolution(p, legacy, [750, 600]);
  });

  it("rejects substitutions across PNG, backing, DPR, allocated target, scale and sizing provenance", () => {
    const p = observe();
    expect(() => validateF06Resolution(p, legacy, [638, 510])).toThrow("PNG");
    expect(() => validateF06Resolution(p, { ...legacy, dpr: 2 }, legacy.image)).toThrow("browser");
    expect(() => validateF06Resolution({ ...p, observedRendererDpr: 1 }, legacy, legacy.image)).toThrow("renderer");
    expect(() => validateF06Resolution({ ...p, configuredGroundGlassScale: 1 }, legacy, legacy.image)).toThrow("quality");
    expect(() => validateF06Resolution({ ...p, effectiveBackingScale: [1.5, 1] }, legacy, legacy.image)).toThrow("backing scale");
    const wrongTarget = observe(500, 400, [637, 510]);
    expect(wrongTarget.internalRtt).toEqual([637, 510]);
    expect(() => validateF06Resolution(wrongTarget, { ...legacy, target: [637, 510] }, legacy.image)).toThrow("allocated RTT");
    expect(() => validateF06Resolution({ ...p, rttSizing: { ...p.rttSizing, wasClamped: true } }, legacy, legacy.image)).toThrow("sizing rule");
  });

  it("distinguishes two measured backing scales after flooring and records a bounded RTT", () => {
    const p = observe(2001, 1000, [1600, 800]);
    expect(p.rttSizing.wasClamped).toBe(true);
    expect(p.effectiveBackingScale).toEqual([3001 / 2001, 1.5]);
    validateF06Resolution(p, { requested: [2001, 1000], image: [3001, 1500], target: [1600, 800], dpr: window.devicePixelRatio }, [3001, 1500]);
  });
});
