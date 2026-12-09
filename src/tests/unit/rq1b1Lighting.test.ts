import { describe, expect, it } from "vitest";
import {
  byte, codeMatches, displayLuma, geometricGain, matchesCompletion, mixedChannel, parallelFactors,
  rawSourceTexel, srgbDecode, srgbEncode, textureFootprint, thinLensImageMm,
} from "../render-quality/lighting/e08Reference";

describe("E08 independent stage references", () => {
  it("separates byte-domain copying and sRGB transfer at known linear levels", () => {
    expect([0.25, 0.5, 0.75].map(byte)).toEqual([64, 128, 191]);
    expect([0.25, 0.5, 0.75].map(x => byte(srgbEncode(x)))).toEqual([137, 188, 225]);
    expect([39, 39, 38].map(c => byte(c / 255 / 4))).toEqual([10, 10, 10]);
    expect([39, 39, 38].map(c => byte(srgbEncode(srgbDecode(c / 255) / 4)))).toEqual([16, 16, 15]);
    expect(displayLuma([10, 10, 9]) / displayLuma([39, 39, 38])).toBeCloseTo(0.1490053, 6);
    expect(codeMatches(9, 9.5)).toBe(true);
    expect(codeMatches(9, 9.5011)).toBe(false);
  });

  it("maps top-origin pixel centres through both Raw flips and a noninteger backing scale", () => {
    expect(textureFootprint([0, 0], [2, 2], [2, 2])[0]).toEqual({ xy: [0, 1], weight: 1 });
    const weights = textureFootprint([0, 0], [2, 2], [4, 4]);
    expect(weights.map(x => x.weight)).toEqual([0.25, 0.25, 0.25, 0.25]);
    expect(weights.map(x => rawSourceTexel(x.xy, [4, 4]))).toEqual([[3, 1], [2, 1], [3, 0], [2, 0]]);
  });

  it("checks independent aperture gain and physical-film masks", () => {
    expect(thinLensImageMm(150, 8890)).toBeCloseTo(152.5743707, 7);
    expect(geometricGain(150, 8890, 11)).toBeCloseTo(0.966538913, 8);
    expect(geometricGain(150, 8890, 22) / geometricGain(150, 8890, 11)).toBe(0.25);
    expect(mixedChannel([40, 0, 0, 255], [100, 0, 0, 0], 0)).toBe(40);
    expect(mixedChannel([40, 0, 0, 255], [100, 0, 0, 255], 0)).toBe(100);
    const factors = parallelFactors([1, 1], [3, 3], { width: 127, height: 101.6, x: 0, y: 0 },
      { enabled: true, distance: 152, x: 0, y: 0 }, { enabled: true, radius: 50, feather: 1, x: 0, y: 0 });
    expect(factors).toEqual({ falloff: 1, coverage: 1 });
  });

  it("rejects substituted token, aperture, frame, request and resource or renderer identity", () => {
    const a = { token: "fresh", frameId: "1", requestId: "f11", aperture: 11, resourceGeneration: 1, generationId: "g" };
    expect(matchesCompletion(a, a, a.token)).toBe(true);
    expect(matchesCompletion(a, a, "old")).toBe(false);
    for (const mutation of [
      { frameId: "0" }, { requestId: "f22" }, { aperture: 22 }, { resourceGeneration: 2 }, { generationId: "old" },
    ]) expect(matchesCompletion(a, { ...a, ...mutation }, a.token)).toBe(false);
  });
});
