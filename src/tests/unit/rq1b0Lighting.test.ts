import { describe, expect, it } from "vitest";
import { fixtures, resolveFixture, type RasterFixtureId } from "../render-quality/lighting/fixtures";
import { resolveRegion } from "../render-quality/lighting/measurement";
import { pilotRegions } from "../render-quality/lighting/pilotRegions";
import { constructFixture, rasterSize } from "../render-quality/lighting/scene";

describe("RQ1-B.0 area sampling", () => {
  it.each(Object.keys(fixtures) as RasterFixtureId[])("keeps %s point probes and uses distinct area identities", (id) => {
    const mounted = constructFixture(resolveFixture(id, "baseline"));
    try {
      const original = JSON.stringify(mounted.regions);
      const regions = pilotRegions(id, mounted.regions);
      expect(JSON.stringify(mounted.regions)).toBe(original);
      expect(regions.slice(0, mounted.regions.length)).toEqual(mounted.regions);
      expect(new Set(regions.map(region => region.id)).size).toBe(regions.length);
      const areaRegions = regions.filter(region => region.id.startsWith("pilot-"));
      expect(areaRegions.length).toBeGreaterThan(0);
      for (const region of areaRegions) {
        expect(region.orientation).toBe("camera-upright");
        expect(region.subjectId).toBe(id);
        const [x0, y0, x1, y1] = resolveRegion(region, ...rasterSize);
        const [width, height] = rasterSize;
        const [a, b, c, d] = resolveRegion(region, width * 2, height * 2);
        expect(c - a).toBeGreaterThan(x1 - x0);
        expect(d - b).toBeGreaterThan(y1 - y0);
      }
    } finally {
      mounted.dispose();
    }
  });

  it("rejects an area specification without its authored point", () => {
    expect(() => pilotRegions("direct-illumination-calibration", [])).toThrow("Missing pilot point");
  });
});
