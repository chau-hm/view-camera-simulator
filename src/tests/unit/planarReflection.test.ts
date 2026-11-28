import { describe, expect, it } from "vitest";
import { createPlanarReflection, tracePlanarReflection } from "../../core/math/planarReflection";
import { dot, magnitude, subtract } from "../../core/math/vec";
import type { Vec3 } from "../../types/optics";
import { Plane as ThreePlane, Vector3 } from "three";

const expectVec3Close = (actual: Vec3 | undefined, expected: Vec3, precision = 12): void => {
  expect(actual).toBeDefined();
  expect(actual?.x).toBeCloseTo(expected.x, precision);
  expect(actual?.y).toBeCloseTo(expected.y, precision);
  expect(actual?.z).toBeCloseTo(expected.z, precision);
};

const obliquePlane = {
  pointMm: { x: 2, y: -1, z: 4 },
  normal: { x: 2, y: -1, z: 2 },
};

const determinantFromColumns = (columns: readonly [Vec3, Vec3, Vec3]): number => {
  const [a, b, c] = columns;
  return (
    a.x * (b.y * c.z - b.z * c.y) -
    b.x * (a.y * c.z - a.z * c.y) +
    c.x * (a.y * b.z - a.z * b.y)
  );
};

describe("planar reflection geometry", () => {
  it("reflects a translated oblique-plane point using the plane equation", () => {
    const reflection = createPlanarReflection(obliquePlane);
    const source = { x: 5, y: 0, z: 3 };

    // n=(2,-1,2)/3 and signed distance(source, plane)=1 mm.
    // Subtracting twice the signed normal offset gives this independent result.
    expectVec3Close(reflection.reflectPoint(source), {
      x: 11 / 3,
      y: 2 / 3,
      z: 5 / 3,
    });
    expect(reflection.plane.point).toEqual(obliquePlane.pointMm);
    expect(reflection.plane.normal.x).toBeCloseTo(2 / 3, 12);
    expect(reflection.plane.normal.y).toBeCloseTo(-1 / 3, 12);
    expect(reflection.plane.normal.z).toBeCloseTo(2 / 3, 12);
    expect(reflection.translationMm.x).toBeCloseTo(52 / 9, 12);
    expect(reflection.translationMm.y).toBeCloseTo(-26 / 9, 12);
    expect(reflection.translationMm.z).toBeCloseTo(52 / 9, 12);
  });

  it("preserves plane coordinates and metric properties, reverses signed distance, and has odd parity", () => {
    const reflection = createPlanarReflection(obliquePlane);
    const normal = reflection.plane.normal;
    const source = { x: 5, y: 0, z: 3 };
    const reflected = reflection.reflectPoint(source);
    const originalOffset = subtract(source, obliquePlane.pointMm);
    const reflectedOffset = subtract(reflected, obliquePlane.pointMm);
    const originalDistance = dot(originalOffset, normal);
    const reflectedDistance = dot(reflectedOffset, normal);
    const tangent = { x: 1, y: 2, z: 0 };
    const second = { x: -1, y: 4, z: 8 };

    expect(originalDistance).toBeCloseTo(1, 12);
    expect(reflectedDistance).toBeCloseTo(-originalDistance, 12);
    expect(dot(reflectedOffset, tangent)).toBeCloseTo(dot(originalOffset, tangent), 12);
    expectVec3Close(reflection.reflectPoint(obliquePlane.pointMm), obliquePlane.pointMm);
    expectVec3Close(reflection.reflectPoint(reflected), source);
    expect(magnitude(subtract(reflection.reflectPoint(second), reflected))).toBeCloseTo(
      magnitude(subtract(second, source)),
      12,
    );

    const direction = { x: 3, y: -4, z: 7 };
    const otherDirection = { x: 4, y: 3, z: 0 };
    const reflectedDirection = reflection.reflectDirection(direction);
    expect(magnitude(reflectedDirection)).toBeCloseTo(magnitude(direction), 12);
    expect(dot(reflectedDirection, reflection.reflectDirection(otherDirection))).toBeCloseTo(
      dot(direction, otherDirection),
      12,
    );
    expect(reflection.orientationParity).toBe(-1);
    expect(
      determinantFromColumns([
        reflection.reflectDirection({ x: 1, y: 0, z: 0 }),
        reflection.reflectDirection({ x: 0, y: 1, z: 0 }),
        reflection.reflectDirection({ x: 0, y: 0, z: 1 }),
      ]),
    ).toBeCloseTo(-1, 12);
  });

  it("is independent of normal scale and orientation", () => {
    const original = createPlanarReflection(obliquePlane);
    const longerNormal = createPlanarReflection({
      ...obliquePlane,
      normal: { x: 20, y: -10, z: 20 },
    });
    const reversedNormal = createPlanarReflection({
      ...obliquePlane,
      normal: { x: -2, y: 1, z: -2 },
    });
    const point = { x: 9, y: 7, z: -4 };

    expectVec3Close(longerNormal.reflectPoint(point), original.reflectPoint(point));
    expectVec3Close(reversedNormal.reflectPoint(point), original.reflectPoint(point));
    expectVec3Close(
      reversedNormal.reflectDirection({ x: 1, y: 2, z: 3 }),
      original.reflectDirection({ x: 1, y: 2, z: 3 }),
    );
  });

  it("rejects a degenerate or non-finite mirror plane", () => {
    expect(() => createPlanarReflection({
      pointMm: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 0 },
    })).toThrow();
    expect(() => createPlanarReflection({
      pointMm: { x: 0, y: Number.NaN, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
    })).toThrow();
    expect(() => createPlanarReflection({
      pointMm: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: Number.POSITIVE_INFINITY, z: 1 },
    })).toThrow();
  });

  it("maps the oriented source side to an explicit Three.js clip-plane sign", () => {
    const reflection = createPlanarReflection(obliquePlane);
    const sourceMm = { x: 4, y: -3, z: 6 };
    const virtualMm = reflection.reflectPoint(sourceMm);
    const clipPlane = new ThreePlane(
      new Vector3(reflection.plane.normal.x, reflection.plane.normal.y, reflection.plane.normal.z),
      -reflection.plane.distance * 0.001,
    );
    const toWorld = ({ x, y, z }: Vec3): Vector3 =>
      new Vector3(x * 0.001, y * 0.001, z * 0.001);

    expect(reflection.plane.distance === dot(reflection.plane.normal, obliquePlane.pointMm)).toBe(true);
    expect(clipPlane.distanceToPoint(toWorld(sourceMm))).toBeGreaterThan(0);
    expect(clipPlane.distanceToPoint(toWorld(virtualMm))).toBeLessThan(0);
  });
});

describe("finite planar mirror paths", () => {
  const reflection = createPlanarReflection({
    pointMm: { x: 0, y: 0, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
  });
  const aperture = {
    centerMm: { x: 0, y: 0, z: 0 },
    right: { x: 1, y: 0, z: 0 },
    halfWidthMm: 2,
    halfHeightMm: 1.5,
  };
  const viewpoint = { x: 1, y: 0.5, z: 5 };

  it("returns the forward mirror hit and virtual source position for an interior path", () => {
    const source = { x: -1, y: 1, z: 4 };
    const trace = tracePlanarReflection(reflection, aperture, viewpoint, source);

    expect(trace).not.toBeNull();
    expectVec3Close(trace?.mirrorIntersectionMm, { x: -1 / 9, y: 7 / 9, z: 0 });
    expectVec3Close(trace?.apparentPositionMm, { x: -1, y: 1, z: -4 });
  });

  it("includes aperture edges and corners within the stated tolerance", () => {
    const edgeSource = { x: 18 / 5, y: 0, z: 4 };
    const cornerSource = { x: 18 / 5, y: 27 / 10, z: 4 };
    const edgeTrace = tracePlanarReflection(
      reflection,
      aperture,
      { x: 0, y: 0, z: 5 },
      edgeSource,
    );
    const cornerTrace = tracePlanarReflection(
      reflection,
      aperture,
      { x: 0, y: 0, z: 5 },
      cornerSource,
    );

    expectVec3Close(edgeTrace?.mirrorIntersectionMm, { x: 2, y: 0, z: 0 });
    expectVec3Close(cornerTrace?.mirrorIntersectionMm, { x: 2, y: 1.5, z: 0 });
  });

  it("rejects paths outside the aperture, on the wrong side, or ending on the mirror plane", () => {
    expect(tracePlanarReflection(
      reflection,
      aperture,
      { x: 0, y: 0, z: 5 },
      { x: 3.60001, y: 0, z: 4 },
    )).toBeNull();
    expect(tracePlanarReflection(
      reflection,
      aperture,
      viewpoint,
      { x: 0, y: 0, z: -1 },
    )).toBeNull();
    expect(tracePlanarReflection(
      reflection,
      aperture,
      { x: 0, y: 0, z: -5 },
      { x: 0, y: 0, z: 4 },
    )).toBeNull();
    expect(tracePlanarReflection(
      reflection,
      aperture,
      viewpoint,
      { x: 0, y: 0, z: 0 },
    )).toBeNull();
  });

  it("rejects a numerically near-parallel valid-side path even with a large aperture", () => {
    const largeAperture = {
      centerMm: { x: 0, y: 0, z: 0 },
      right: { x: 1, y: 0, z: 0 },
      halfWidthMm: 2e10,
      halfHeightMm: 10,
    };
    const trace = tracePlanarReflection(
      reflection,
      largeAperture,
      { x: 0, y: 0, z: 1 },
      { x: 2e10, y: 0, z: 1 },
    );

    // Both physical endpoints are 1 mm in the oriented source half-space.
    // Their reflected ray spans 20,000 km laterally, so its normalized plane
    // direction is below the ray-plane parallel tolerance.
    expect(trace).toBeNull();
  });

  it("rejects invalid finite apertures explicitly", () => {
    expect(() => tracePlanarReflection(
      reflection,
      { ...aperture, halfWidthMm: 0 },
      viewpoint,
      { x: 0, y: 0, z: 4 },
    )).toThrow();
    expect(() => tracePlanarReflection(
      reflection,
      { ...aperture, right: { x: 0, y: 0, z: 2 } },
      viewpoint,
      { x: 0, y: 0, z: 4 },
    )).toThrow();
  });
});

describe("oblique translated mirror aperture", () => {
  const centerMm = new Vector3(27, -15, 33);
  // The three integer numerators are orthogonal and each has length three.
  const normal = new Vector3(2 / 3, -1 / 3, 2 / 3);
  const right = new Vector3(2 / 3, 2 / 3, -1 / 3);
  const up = new Vector3(-1 / 3, 2 / 3, 2 / 3);
  const reflection = createPlanarReflection({ pointMm: centerMm, normal });
  const aperture = { centerMm, right, halfWidthMm: 6, halfHeightMm: 3 };
  const fromLocalMm = (widthMm: number, heightMm: number, signedNormalMm: number) =>
    centerMm.clone()
      .addScaledVector(right, widthMm)
      .addScaledVector(up, heightMm)
      .addScaledVector(normal, signedNormalMm);
  const viewpointMm = fromLocalMm(3, -3, 6);

  // The source has normal coordinate +12 mm, so its virtual position is at
  // −12 mm. The ray reaches the aperture one third of the way from +6 to −12.
  it.each([
    { label: "interior", source: [6, 10.5], hit: [4, 1.5] },
    { label: "width edge", source: [12, 1.5], hit: [6, -1.5] },
  ])("accepts the $label hit in mirror-local coordinates", ({ source, hit }) => {
    const trace = tracePlanarReflection(
      reflection, aperture, viewpointMm, fromLocalMm(source[0], source[1], 12),
    );

    expectVec3Close(trace?.mirrorIntersectionMm, fromLocalMm(hit[0], hit[1], 0));
    expectVec3Close(trace?.apparentPositionMm, fromLocalMm(source[0], source[1], -12));
  });

  it.each([
    { label: "width", source: [12.75, 1.5] },  // Hit (6.25, −1.5).
    { label: "height", source: [-12, 15.75] }, // Hit (−2, 3.25) lies inside the world X/Y box.
  ])("rejects a hit beyond the $label bound", ({ source }) => {
    expect(tracePlanarReflection(
      reflection, aperture, viewpointMm, fromLocalMm(source[0], source[1], 12),
    )).toBeNull();
  });
});
