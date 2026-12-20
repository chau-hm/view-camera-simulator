import type { Parts } from "./parts";

export function mechanism(p: Parts) {
  const { disc, box, gear, plate } = p;
  // Main clockwork behind the large folded handle. The lower portion of the
  // winding wheel remains in view below the crank and above the release link.
  disc("winding-pedestal", "iron", 33, -9, 35.5, 7, 9);
  gear("winding-wheel", "brass", 33, -9, 41, 11, 2, 44);
  plate(
    "indicator-lever",
    "ivory",
    [
      [-10, -31],
      [-10, -18],
      [-7, -12],
      [-7, 6],
      [-6, 7],
      [-3, 7],
      [0, -2],
      [-3, -31],
    ],
    41.4,
    1.2,
  );
  box("plate-backing", "iron", 18, 13, 33.75, 64, 48, 5.5, 1);
  plate(
    "movement-plate",
    "steel",
    [
      [-14, -11],
      [-14, 36],
      [34, 36],
      [54, 23],
      [54, -7],
      [45, -11],
    ],
    37.5,
    2,
  );
  box("plate-rim", "chrome", 10, 36, 38.55, 48, 0.42, 0.4);
  box("plate-side", "iron", -13.8, 13, 38.54, 0.6, 44, 0.4);
  box("plate-seam", "plate", 44, 29.48, 38.57, 23.8, 0.46, 0.34).rotation.z = -0.576;
  disc("crank-spindle", "steel", 31, 11, 41.5, 8, 6);
  disc("crank-drum", "rubber", 31, 11, 47.5, 22, 6, 72);
  crank(p);
  escapement(p);
  lowerTrain(p);
}

function crank({ disc, box, ring }: Parts) {
  const a = -0.615;
  const c = Math.cos(a),
    s = Math.sin(a);
  disc("crank-face", "leather", 31, 11, 50.9, 21, 0.8, 72);
  ring("crank-bezel", "enamel", 31, 11, 50.95, 22, 20.8, 1, 72);
  ring("crank-step", "iron", 31, 11, 51.39, 21.75, 21.48, 0.1, 72);
  // The closed arm lies diagonally across its drum, with a hinged, ribbed return.
  box("folding-crank", "black", 31, 11, 53, 46, 15, 3.4, 1.45).rotation.z = a;
  box("crank-handle", "enamel", 31 + s * 3, 11 - c * 3, 56.1, 46, 9.4, 4.6, 2).rotation.z = a;
  box("crank-grip", "rubber", 31 - s * 4.5, 11 + c * 4.5, 55.2, 43, 5, 2.4, 0.8).rotation.z = a;
  for (let i = -19; i <= 19; i++) {
    if (Math.abs(i) < 7) continue;
    box("grip-flute", "iron", 31 + c * i - s * 4.5, 11 + s * i + c * 4.5, 56.47, 0.42, 3.9, 0.32, 0.15).rotation.z =
      a;
  }
  box("handle-edge", "iron", 31 - s * 1.7, 11 + c * 1.7, 58.1, 41, 0.36, 0.25, 0.1).rotation.z = a;
  box("handle-inlay", "steel", 31 - c * 15 + s * 2, 11 - s * 15 - c * 2, 58.43, 7, 1.7, 0.3, 0.12).rotation.z = a;
  for (const sign of [-1, 1]) {
    box("crank-ear", "plate", 31 + sign * c * 22.3, 11 + sign * s * 22.3, 51.75, 2.4, 5, 1.25, 0.4).rotation.z = a;
  }
}

function spring(p: Parts, x: number, y: number, z: number, length: number, horizontal = false) {
  const points: [number, number, number][] = [];
  const steps = Math.round(length * 8);
  for (let i = 0; i <= steps; i++) {
    const u = (length * i) / steps,
      v = 0.7 * Math.cos((i * Math.PI) / 3);
    points.push([x + (horizontal ? u : v), y + (horizontal ? v : u), z + 0.7 * Math.sin((i * Math.PI) / 3)]);
  }
  p.wire("tension-spring", "steel", points, 0.215);
}
function escapement(p: Parts) {
  const { box, plate, disc, screw, wire, ring, gear } = p;
  // Idler engages the winding wheel at the pitch circles.
  const dx = -Math.sqrt(16 ** 2 - 8 ** 2);
  const phase = Math.atan2(-8, dx);
  const x = 33 + dx;
  disc("idler-bearing", "iron", x, -17, 35.5, 3.6, 9);
  gear("idler-wheel", "ivory", x, -17, 41, 5, 2, 20, phase + Math.PI + (44 * phase - Math.PI) / 20);
  ring("idler-bush", "steel", x, -17, 42.2, 3.3, 2.4, 0.4);
  screw("idler-lock", x, -17, 42, 2.05, 0.1);
  disc("winding-hub", "iron", 33, -9, 42.55, 5.5, 1.1);
  ring("wheel-bead", "steel", 33, -9, 42.08, 9.7, 9.3, 0.16);
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * i) / 3;
    disc("winding-rivet", "iron", 33 + 7.5 * Math.cos(a), -9 + 7.5 * Math.sin(a), 42.12, 0.7, 0.24, 12);
  }
  for (const [px, py, r] of [
    [-12, 33, 1.3],
    [-12, -9, 1.4],
    [5, 27, 1.9],
    [3, 21, 2],
    [5, -6, 1],
    [-2, 9, 1.8],
    [34, 33, 1.5],
    [51, 21, 1.4],
    [11, 31, 0.95],
  ]) {
    screw("movement-screw", px, py, 38.5, r, px / 8);
  }
  plate(
    "upper-strap",
    "steel",
    [
      [13, 37],
      [15, 40],
      [53, 40],
      [54, 38],
      [54, 26],
      [50, 26],
      [35, 37],
    ],
    36.9,
    1.6,
  );
  for (const px of [17, 42, 52]) screw("strap-lock", px, 38.4, 37.7, 1.25, -0.7);
  wire(
    "bent-spring",
    "brass",
    [
      [3, 19, 39],
      [6, 23, 39],
      [6, 28, 39],
      [4, 29, 39],
      [3, 27, 39],
    ],
    0.38,
  );
  wire(
    "release-rod",
    "plate",
    [
      [10, 31, 39.5],
      [10, 23, 39.5],
      [10, -8, 39.5],
      [13, -11, 39.5],
      [13, -23, 39.5],
    ],
    0.46,
  );
  box("rod-guide", "steel", 9.3, -10, 39.6, 6, 2.5, 2, 0.3);
  // Spring-loaded flag at the magazine interface.
  disc("flag-detent", "iron", -4.8, -2.55, 42.21, 1.15, 0.42);
  ring("detent-lip", "brass", -4.8, -2.55, 42.44, 1.22, 0.94, 0.12);
  disc("flag-pivot", "iron", -5.1, 3, 39.96, 1.9, 2.92);
  screw("flag-stud", -5.1, 3, 42, 1.14, 1.2);
  plate(
    "flag-paint",
    "red",
    [
      [-10, -24],
      [-10, -18],
      [-7, -12],
      [-6.9, -7],
      [-0.71, -9],
      [-2.4, -25],
    ],
    42.04,
    0.085,
  );
  box("flag-tab", "ivory", -6.6, -28, 42.09, 6.4, 5.9, 0.2, 0.09);
  spring(p, -5, 7, 41.55, 28);
  box("spring-foot", "iron", -5, 6.5, 41, 1.8, 1.4, 1.5, 0.2);
  box("spring-hook", "iron", -5, 35.5, 40, 2, 1.5, 3);
  screw("spring-lock", -5, 35.6, 41.5, 0.9, 0.25);
}
function lowerTrain(p: Parts) {
  const { gear, disc, box, plate, screw, wire } = p;
  // Stacked shafts run vertically between the sole and lower release rail.
  // The 6.875 mm tooth tips clear the mirror-box wall at Z = 31.
  const shaftZ = 38;
  for (const x of [6, 17]) {
    const radius = x === 6 ? 6.6 : 4.4;
    disc("lower-shaft", "iron", x, -33, shaftZ, 1.5, 18).rotation.x = Math.PI / 2;
    for (const y of [-40, -36, -32]) {
      gear(
        "reduction-wheel",
        y === -36 ? "steel" : "brass",
        x,
        y,
        shaftZ,
        radius,
        1.25,
        x === 6 ? 36 : 24,
        x === 6 ? 0 : Math.PI / 24,
      ).rotation.x = Math.PI / 2;
      disc("reduction-collar", "bronze", x, y + 1.3, shaftZ, 2.9, 1.4).rotation.x = Math.PI / 2;
    }
  }
  box("link-support", "iron", -12, -27, 36, 3, 29, 7, 0.45);
  box("cross-member", "iron", 20, -25, 38.6, 68, 3.4, 3.8, 0.66);
  box("cross-member-edge", "steel", 20, -23.44, 40.5, 67, 0.34, 0.22);
  box("spring-bracket", "plate", -0.5, -27, 41.5, 1.4, 5, 2, 0.3);
  spring(p, 0, -28.5, 42, 27, true);
  plate(
    "lower-bridge",
    "plate",
    [
      [26, -41],
      [26, -29],
      [29, -26],
      [44, -26],
      [49, -30],
      [52, -34],
      [52, -41],
    ],
    39.5,
    2.6,
    [
      [35, -32, 4.1],
      [44, -36, 3],
    ],
  );
  for (const [x, y] of [
    [27.6, -29],
    [38, -39],
    [50, -38],
  ]) {
    disc("bridge-post", "iron", x, y, 34.6, 1.8, 7.2);
    screw("bridge-lock", x, y, 40.8, 1.35, x);
  }
  disc("release-cam", "red", 35, -32, 34, 4.9, 6);
  wire(
    "release-link",
    "iron",
    [
      [28, -29, 41.3],
      [31, -29, 41.3],
      [36, -33, 41.3],
      [40, -35, 41.3],
    ],
    0.7,
  );
  plate(
    "pawl",
    "iron",
    [
      [41, -26],
      [43, -26],
      [45, -33],
      [50, -38],
      [54, -38],
      [54, -40],
      [49, -40],
      [43, -35],
    ],
    41.6,
    1,
  );
  screw("pawl-lock", 52, -39, 42.1, 1.5, 0.2);
  plate(
    "trigger",
    "steel",
    [
      [36, -23],
      [48, -15],
      [54, -15],
      [54, -23],
      [51, -23],
      [48, -19],
      [42, -23],
    ],
    39,
    2,
  );
  disc("trigger-bearing", "iron", 51, -17, 34.5, 2.8, 7);
  screw("trigger-lock", 51, -17, 40, 2, 0.8);
  for (const x of [-12, 1, 42, 52]) screw("rail-lock", x, -25, 40.5, 1.3, 0.25);
}
