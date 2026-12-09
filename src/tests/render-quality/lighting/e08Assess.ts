import { codeMatches, geometricGain, knownCodes, mixedChannel, parallelFactors, sourceQuadrant, srgbEncode } from "./e08Reference";

type Observation = NonNullable<Window["e08Observation"]>;
type Orientation = "raw" | "upright" | "x-only" | "y-only";

export function wrongKnownTexels(frame: Observation, orientation: Orientation = "raw") {
  const [w, h] = frame.raster;
  return frame.texels.filter(texel => {
    const [x, y] = texel.xy;
    const u = (x + 0.5) / w;
    const v = (y + 0.5) / h;
    const q = sourceQuadrant(orientation === "raw" || orientation === "x-only" ? 1 - u : u,
      orientation === "raw" || orientation === "y-only" ? 1 - v : v);
    return knownCodes[q].some((code, c) => texel.source[c] !== code) || texel.source[3] !== 255;
  }).length;
}

function floatWord(word: number) {
  const b = new DataView(new ArrayBuffer(4));
  b.setUint32(0, word, true);
  return b.getFloat32(0, true);
}

export function summarizeStage(frame: Observation) {
  const color = (rows: readonly (readonly number[])[]) => [0, 1, 2].map(c =>
    rows.reduce((sum, rgba) => sum + rgba[c], 0) / rows.length);
  return {
    sampleCount: frame.samples.length, texelCount: frame.texels.length,
    sourceMean: color(frame.texels.map(t => t.source)), farMean: color(frame.texels.map(t => t.far)),
    nearMean: color(frame.texels.map(t => t.near)), compositeMean: color(frame.texels.map(t => t.composite)),
    displayMean: color(frame.samples.map(s => s.display)),
    nearAlphaMax: Math.max(...frame.texels.map(t => t.near[3])),
    depthResidualMax: Math.max(...frame.texels.map(t => Math.abs(floatWord(t.depthWord) - t.projectedDepth))),
  };
}

export function assessStage(frame: Observation) {
  const issues: string[] = [];
  const check = (condition: boolean, message: string) => { if (!condition) issues.push(message); };
  const { buffers, webgl } = frame;
  for (const [stage, sound] of Object.entries(buffers)) {
    check(sound.complete && sound.encoding === webgl.colorEncodingLinear, `${stage}: framebuffer encoding/completeness`);
    if (stage !== "coc") {
      check(sound.channelBits.slice(0, 3).every(bit => bit === 8) &&
        sound.componentType === webgl.normalizedComponent, `${stage}: expected normalized byte storage`);
    }
  }
  check(frame.depth.bits === 24, "D24 unavailable");
  check(frame.natural.mode <= 1.5 && frame.coverage.mode <= 1.5 && frame.film.width > 0 &&
    frame.film.height > 0 && frame.nearEnabled, "F06 parallel stage not observed");
  check(Math.abs(geometricGain(150, 8890, frame.aperture) - frame.relativeGain) <= 1e-9, "gain differs from independent thin-lens reference");

  const byLocation = new Map(frame.texels.map(t => [t.xy.join(","), t]));
  for (const t of frame.texels) {
    const label = t.xy.join(",");
    check(t.hitMaterial === "MeshLambertMaterial" && Math.abs(t.hitWorld[2] - 8.89) < 1e-6, `${label}: incorrect first hit`);
    check(Math.abs(floatWord(t.depthWord) - t.projectedDepth) <= 4 / (2 ** 24 - 1), `${label}: depth correspondence`);
    check(t.source[3] === 255 && t.far.every((value, i) => value === t.source[i]) &&
      t.near[3] === 0 && t.composite[3] === 255, `${label}: redistribution or nonopaque footprint`);
    const factors = parallelFactors(t.sourceXy, frame.raster, frame.film, frame.natural, frame.coverage);
    check(factors.coverage === 1, `${label}: coverage fringe`);
    for (let c = 0; c < 3; c++) {
      check(codeMatches(t.composite[c], mixedChannel(t.far, t.near, c) * frame.relativeGain *
        factors.falloff * factors.coverage), `${label}: composite channel ${c} outside half-code bin`);
    }
  }
  let srgbMismatches = 0;
  for (const s of frame.samples) {
    check(s.display[3] === 255, "display witness not opaque");
    for (let c = 0; c < 3; c++) {
      const sample = s.footprint.reduce((value, p) => value + p.weight * byLocation.get(p.xy.join(","))!.composite[c], 0);
      // Implementation precision of normalized texture interpolation can shift
      // rounding by one display code. The hypotheses are widely separated.
      check(Math.abs(s.display[c] - Math.round(sample)) <= 1, "linear-filtered numeric copy mismatch");
      if (Math.abs(s.display[c] - Math.round(255 * srgbEncode(sample / 255))) > 1) srgbMismatches++;
    }
  }
  return { issues, srgbMismatches, summary: summarizeStage(frame) };
}
