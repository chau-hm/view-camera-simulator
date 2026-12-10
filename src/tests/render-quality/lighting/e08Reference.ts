export type Pixel = readonly [x: number, y: number];
export type Codes = readonly number[];
export type Footprint = readonly { xy: Pixel; weight: number }[];

// Positive coordinates are right/up in source texture storage. These are
// authored linear byte-grid inputs, not values estimated from F06 observations.
export const knownCodes = [
  [12, 12, 12], [40, 40, 40], [120, 120, 120], [173, 61, 27],
] as const;
export const wrongInputCodes = [79, 81, 83] as const;
export const sourceQuadrant = (u: number, v: number) => Number(u >= 0.5) + 2 * Number(v >= 0.5);
export const srgbDecode = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
export const srgbEncode = (v: number) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
export const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
export const codeMatches = (actual: number, predictedBeforeRounding: number) =>
  Number.isInteger(actual) && actual >= 0 && actual <= 255 &&
  Math.abs(actual - Math.max(0, Math.min(255, predictedBeforeRounding))) <= 0.501;

export function textureFootprint(topPixel: Pixel, canvas: Pixel, target: Pixel): Footprint {
  const x = (topPixel[0] + 0.5) * target[0] / canvas[0] - 0.5;
  const y = (1 - (topPixel[1] + 0.5) / canvas[1]) * target[1] - 0.5;
  const col = Math.floor(x);
  const row = Math.floor(y);
  const a = x - col;
  const b = y - row;
  const texel = (u: number, v: number): Pixel => [
    Math.max(0, Math.min(target[0] - 1, u)),
    Math.max(0, Math.min(target[1] - 1, v)),
  ];
  return [
    { xy: texel(col, row), weight: (1 - a) * (1 - b) },
    { xy: texel(col + 1, row), weight: a * (1 - b) },
    { xy: texel(col, row + 1), weight: (1 - a) * b },
    { xy: texel(col + 1, row + 1), weight: a * b },
  ];
}

export const rawSourceTexel = ([x, y]: Pixel, [w, h]: Pixel): Pixel => [w - 1 - x, h - 1 - y];

export function mixedChannel(far: Codes, near: Codes, channel: number) {
  return far[channel] + (near[channel] - far[channel]) * near[3] / 255;
}

export const thinLensImageMm = (f: number, objectMm: number) => f * objectMm / (objectMm - f);
export const geometricGain = (f: number, objectMm: number, aperture: number) =>
  (f / thinLensImageMm(f, objectMm)) ** 2 * (11 / aperture) ** 2;

export function parallelFactors(
  source: Pixel, size: Pixel,
  film: { width: number; height: number; x: number; y: number },
  natural: { enabled: boolean; distance: number; x: number; y: number },
  coverage: { enabled: boolean; radius: number; feather: number; x: number; y: number },
) {
  const x = film.x + ((source[0] + 0.5) / size[0] - 0.5) * film.width;
  const y = film.y - ((source[1] + 0.5) / size[1] - 0.5) * film.height;
  const falloff = natural.enabled
    ? (1 + ((x - natural.x) ** 2 + (y - natural.y) ** 2) / natural.distance ** 2) ** -2 : 1;
  const distance = Math.hypot(x - coverage.x, y - coverage.y);
  const lo = Math.max(0, coverage.radius - coverage.feather / 2);
  const hi = coverage.radius + coverage.feather / 2;
  const t = hi === lo ? Number(distance > hi) : Math.min(1, Math.max(0, (distance - lo) / (hi - lo)));
  return { falloff, coverage: coverage.enabled ? 1 - t * t * (3 - 2 * t) : 1 };
}

export const displayLuma = (rgb: Codes, shift = 0) =>
  [0.2126, 0.7152, 0.0722].reduce((lum, weight, c) =>
    lum + weight * srgbDecode(Math.max(0, Math.min(255, rgb[c] + shift)) / 255), 0);

export function matchesCompletion(
  before: { token: string; requestId: string; generationId: string; frameId: string; aperture: number; resourceGeneration: number },
  after: { requestId: string; generationId: string; frameId: string; aperture: number; resourceGeneration: number },
  token: string,
) {
  return before.token === token && before.requestId === after.requestId &&
    before.generationId === after.generationId && before.frameId === after.frameId &&
    before.aperture === after.aperture && before.resourceGeneration === after.resourceGeneration;
}
