import type { Region } from "./measurement";
import type { RasterFixtureId } from "./fixtures";

type Area = Readonly<{ point: string; id: string; half: readonly [number, number]; purpose: string; shiftX?: number; shiftY?: number }>;

const areas: Readonly<Record<RasterFixtureId, readonly Area[]>> = {
  "direct-illumination-calibration": [
    { point: "coupon", id: "pilot-coupon-area", half: [0.025, 0.025], purpose: "Nearly uniform interior of the neutral coupon" },
  ],
  "occlusion-contact-shadows": [
    { point: "lit", id: "pilot-lit-floor", half: [0.018, 0.014], purpose: "Exposed floor away from the blocker" },
    { point: "shadow", id: "pilot-shadow-floor", half: [0.018, 0.014], purpose: "Core of the direct box shadow on the same floor" },
    { point: "contact", id: "pilot-contact-floor", half: [0.020, 0.012], shiftY: 0.012, purpose: "Floor immediately beyond the box footprint, inside the contact shadow" },
    { point: "contact", id: "pilot-shadow-edge", half: [0.018, 0.014], shiftX: -0.047, shiftY: 0.023, purpose: "Lateral shadow transition on the floor beside the box contact" },
  ],
  "cornell-box": [
    { point: "direct", id: "pilot-direct-gradient", half: [0.022, 0.036], purpose: "Exposed neutral floor along the projected point-source gradient" },
    { point: "occluded", id: "pilot-cornell-shadow-edge", half: [0.011, 0.009], shiftY: 0.009, purpose: "One neutral floor near the blocker; the ROI spans a direct-light boundary" },
  ],
  "window-lit-interior": [
    { point: "window-lit", id: "pilot-window-floor", half: [0.030, 0.017], purpose: "Floor inside the direct window footprint" },
    { point: "occluded", id: "pilot-outside-window", half: [0.024, 0.017], purpose: "Floor outside the window footprint" },
  ],
  "material-response": [
    { point: "test-material", id: "pilot-material-highlight", half: [0.055, 0.066], purpose: "Interior of middle sphere including its highlight distribution" },
    { point: "left-reference", id: "pilot-left-reference", half: [0.055, 0.066], purpose: "Same screen-space sampling extent around the unchanged left sphere" },
    { point: "right-reference", id: "pilot-right-reference", half: [0.055, 0.066], purpose: "Same screen-space sampling extent around the unchanged right sphere" },
  ],
};

export function pilotRegions(id: RasterFixtureId, points: readonly Region[]): Region[] {
  return [...points, ...areas[id].map(({ point, id: areaId, half: [dx, dy], purpose, shiftX = 0, shiftY = 0 }): Region => {
    const source = points.find((region) => region.id === point);
    if (!source) throw new RangeError(`Missing pilot point: ${id}/${point}`);
    const [left, top, right, bottom] = source.bounds;
    const x = (left + right) / 2 + shiftX;
    const y = (top + bottom) / 2 + shiftY;
    return {
      ...source, id: areaId, purpose,
      bounds: [x - dx, y - dy, x + dx, y + dy],
      exclusions: "Area must stay on the named fixture surface. A 3×3 first-hit sample verifies interior, not every pixel.",
    };
  })];
}
