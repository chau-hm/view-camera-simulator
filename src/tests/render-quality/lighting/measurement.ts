export type Surface = "fixture-webgl" | "observer" | "ground-glass";
export type Orientation = "camera-upright" | "raw" | "upright";
export type Contribution = {
  categories: readonly ("direct" | "environment" | "indirect" | "teaching" | "optical-throughput" | "display-transform" | "material-response")[];
  separation: "isolated" | "composite" | "uncertain" | "unavailable";
  notes: string;
};

export type Signal =
  | { domain: "display-referred"; encoding: "srgb" | "linear-srgb"; units: "relative-display"; calibration: "none" }
  | { domain: "scene-linear-relative"; encoding: "linear-srgb"; units: "relative-scene"; calibration: "none" }
  | { domain: "physically-calibrated"; encoding: "linear-srgb"; units: string; calibration: "verified"; reference: string };

export type Provenance = Signal & {
  surface: Surface;
  orientation: Orientation;
  stage: string;
  transforms: readonly string[];
  acquisition: string;
  limitations: readonly string[];
};

export type Region = {
  id: string;
  subjectId: string;
  surface: Surface;
  orientation: Orientation;
  coordinates: "normalized-top-left";
  bounds: readonly [left: number, top: number, right: number, bottom: number];
  purpose: string;
  exclusions: string;
};

export type Image = {
  subjectId: string;
  width: number;
  height: number;
  origin: "top-left" | "bottom-left";
  rgba: ArrayLike<number>; // RGB in declared encoding, alpha normalized to [0, 1].
  provenance: Provenance;
};

export function resolveRegion(region: Region, width: number, height: number) {
  const [left, top, right, bottom] = region.bounds;
  if (![width, height].every((size) => Number.isSafeInteger(size) && size > 0) ||
      ![left, top, right, bottom].every((value) => Number.isFinite(value) && value >= 0 && value <= 1) ||
      left >= right || top >= bottom || region.coordinates !== "normalized-top-left") {
    throw new RangeError("Invalid normalized image region or dimensions");
  }
  // Include pixel centers inside the half-open rectangle.
  const pixel = (edge: number, size: number) => Math.ceil(edge * size - 0.5) || 0;
  const bounds = [pixel(left, width), pixel(top, height), pixel(right, width), pixel(bottom, height)] as const;
  if (bounds[0] === bounds[2] || bounds[1] === bounds[3]) throw new RangeError("Region contains no pixel centers");
  return bounds;
}

export function isRelativeSignal(signal: Provenance) {
  return Boolean(signal.stage && signal.acquisition && Array.isArray(signal.transforms) &&
    Array.isArray(signal.limitations) && signal.calibration === "none" && (
    (signal.domain === "display-referred" && signal.units === "relative-display" &&
      (signal.encoding === "srgb" || signal.encoding === "linear-srgb")) ||
    (signal.domain === "scene-linear-relative" && signal.units === "relative-scene" && signal.encoding === "linear-srgb")
  ));
}

const decodeSrgb = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

export function measureRegion(image: Image, region: Region, threshold = 1) {
  const { provenance, width, height, origin, rgba } = image;
  if (image.subjectId !== region.subjectId || provenance.surface !== region.surface ||
      provenance.orientation !== region.orientation || !isRelativeSignal(provenance) ||
      !["top-left", "bottom-left"].includes(origin) || rgba.length !== width * height * 4 ||
      !Number.isFinite(threshold) || threshold <= 0) throw new RangeError("Incompatible image or threshold");
  const bounds = resolveRegion(region, width, height);
  const [left, top, right, bottom] = bounds;
  const sum = [0, 0, 0];
  const luminance: number[] = [];
  const display = provenance.domain === "display-referred";
  let thresholdCount = 0;
  for (let y = top; y < bottom; y++) {
    const row = origin === "bottom-left" ? height - 1 - y : y;
    for (let x = left; x < right; x++) {
      const index = (row * width + x) * 4;
      const input = [rgba[index], rgba[index + 1], rgba[index + 2]];
      if (rgba[index + 3] !== 1 || input.some((value) =>
        !Number.isFinite(value) || value < 0 || (display && value > 1))) continue;
      if (input.some((value) => value >= threshold)) thresholdCount++;
      const rgb = provenance.encoding === "srgb" ? input.map(decodeSrgb) : input;
      rgb.forEach((value, channel) => { sum[channel] += value; });
      luminance.push(0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]);
    }
  }
  const count = luminance.length;
  const coverage = { bounds, count, excludedCount: (right - left) * (bottom - top) - count };
  if (!count) return { status: "UNAVAILABLE", reason: "no-valid-samples", provenance, ...coverage } as const;
  luminance.sort((a, b) => a - b);
  const percentile = (p: number) => {
    const index = (count - 1) * p;
    const lower = Math.floor(index);
    return luminance[lower] + (luminance[Math.ceil(index)] - luminance[lower]) * (index - lower);
  };
  return {
    status: "SUPPORTED", ...coverage, provenance,
    luminanceSpace: display ? "display-linear-srgb" : "scene-linear-srgb",
    meanRgb: sum.map((value) => value / count),
    meanLuminance: luminance.reduce((total, value) => total + value, 0) / count,
    min: luminance[0], max: luminance[count - 1], median: percentile(0.5),
    p05: percentile(0.05), p95: percentile(0.95),
    threshold, thresholdFraction: thresholdCount / count,
    thresholdMeaning: display && threshold === 1 ? "display-channel-saturation" : "input-channel-at-or-above-threshold",
  } as const;
}

export function brightnessRatio(lit: number, shadow: number, minimum = 1e-9): number | null {
  if (![lit, shadow, minimum].every(Number.isFinite) || lit < 0 || minimum <= 0 || shadow <= minimum) return null;
  const ratio = lit / shadow;
  return Number.isFinite(ratio) ? ratio : null;
}

function positiveSquareRatio(reference: number, sample: number) {
  const ratio = (reference / sample) ** 2;
  if (![reference, sample, ratio].every((value) => Number.isFinite(value) && value > 0)) {
    throw new RangeError("Expected positive finite reference, sample, and result");
  }
  return ratio;
}

export const inverseSquare = positiveSquareRatio;
export const apertureThroughput = positiveSquareRatio;
export function diffuseIncidence(degrees: number) {
  if (!Number.isFinite(degrees) || degrees < 0 || degrees > 180) throw new RangeError("Incidence must be in [0, 180] degrees");
  return degrees >= 90 ? 0 : Math.cos(degrees * Math.PI / 180);
}
