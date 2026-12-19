import type { Parts } from "./parts";

type Axis = [number, number];

// Axle locations estimated from the demonstrator's mechanical side, in mm.
// Each mating pair is one sum of pitch radii apart. The upper pair drives
// the large pierced wheel via a pinion underneath the left winding wheel.
const winding: Axis = [-28.936, 32.5];
const compound: Axis = [-45.084, 25.5];
const drive: Axis = [-32, 12];
const spindle: Axis = [-44, -1.416];
const idler: Axis = [-24.7, -4.453];
const counter: Axis = [-43, -24.194];

// A tooth on the driver faces a space on its mate at the line of centres.
function meshPhase(driver: Axis, teeth: number, mate: Axis, mateTeeth: number) {
  const angle = Math.atan2(mate[1] - driver[1], mate[0] - driver[0]);
  return angle + Math.PI + (teeth * angle - Math.PI) / mateTeeth;
}

function windingTrain(p: Parts) {
  // Fine counter reduction below the main train.
  p.disc("a12-counter-bearing", "steel", ...counter, 31.9, 5, 1.8);
  p.disc("a12-spindle-bearing", "steel", ...spindle, 31.9, 3, 1.8);
  p.gear("a12-counter-rim", "steel", ...counter, 33.6, 15, 1.6, 75);
  p.gear("a12-counter-pinion", "brass", ...spindle, 33.6, 7.8, 1.6, 39,
    meshPhase(counter, 75, spindle, 39));
  p.disc("a12-counter-arbor", "iron", ...counter, 35.8, 4, 2.8);
  p.disc("a12-spindle-collar", "steel", ...spindle, 34.6, 3.2, 0.4);

  for (const axis of [drive, compound, idler]) {
    p.disc("a12-bearing", "brass", ...axis, 32.9, 2.5, 3.8);
  }
  const windows: [number, number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (i + 0.5) * Math.PI / 3;
    windows.push([7.9 * Math.cos(angle), 7.9 * Math.sin(angle), 2.8]);
  }
  p.gear("a12-drive-wheel", "ivory", ...drive, 35.8, 12.8, 2, 32, 0, windows);
  p.gear("a12-compound-pinion", "brass", ...compound, 35.8, 6, 2, 15,
    meshPhase(drive, 32, compound, 15));
  for (const axis of [spindle, idler]) {
    p.gear("a12-transfer-pinion", "gold", ...axis, 35.8, 5.2, 2, 13,
      meshPhase(drive, 32, axis, 13));
  }

  p.disc("a12-winding-bearing", "iron", ...winding, 34.2, 3, 6.4);
  p.disc("a12-compound-collar", "gold", ...compound, 37.1, 3.7, 0.6);
  p.gear("a12-winding-wheel", "gold", ...winding, 38.6, 8, 2.4, 20);
  p.gear("a12-compound-wheel", "ivory", ...compound, 38.6, 9.6, 2.4, 24,
    meshPhase(winding, 20, compound, 24));
  p.disc("a12-winding-hub", "brass", ...winding, 40.1, 4.5, 0.6);
  p.disc("a12-compound-hub", "plate", ...compound, 40.1, 6.6, 0.6);
  p.ring("a12-compound-lip", "brass", ...compound, 40.1, 7.65, 7.2, 0.6);
  for (const axis of [spindle, idler, drive]) {
    p.disc("a12-arbor", "steel", ...axis, 38.6, 2.8, 3.6);
  }
}

function frameCounter(p: Parts) {
  const [x, y] = counter;
  p.disc("a12-counter-drum", "rubber", x, y, 38.4, 14.9, 2.4, 64);
  p.disc("a12-counter-dial", "enamel", x, y, 39.8, 14.4, 0.4, 64);
  p.ring("a12-counter-rule", "white", x, y, 40.03, 8.4, 8.15, 0.06);
  // The numerals follow the dial around the bearing, including the two-digit frames.
  const degrees = [-40, 93, 119, 135, 151, 167, 183, 199, 215, 231, 250, 269, 288];
  degrees.forEach((deg, frame) => {
    const label = String(frame);
    for (let i = 0; i < label.length; i++) {
      const angle = deg * Math.PI / 180 + (i - (label.length - 1) / 2) * 0.145;
      p.digit("a12-frame-number", "white", label[i],
        x + 11.55 * Math.cos(angle), y + 11.55 * Math.sin(angle),
        40.03, 2.65, angle + Math.PI / 2);
    }
  });
  p.disc("a12-counter-hub", "steel", x, y, 40.2, 5, 0.4);
  for (const sign of [-1, 1]) {
    p.screw("a12-counter-fastener", x + 5.8 * sign, y - 3.3, 40, 1.45, sign * 1.1);
  }
}

function carrier(p: Parts) {
  p.disc("a12-carrier-pillar", "iron", -56.7, 15.1, 35.7, 2.6, 9.4);
  // This single tapered bridge retains the winding wheels and extends
  // across the frame counter. The large apertures expose separate layers.
  p.plate("a12-gear-carrier", "bronze", [
    [-59.5, 15.2], [-59, 17], [-53, 23.9], [-51, 25.9], [-48.7, 27.1],
    [-31, 35], [-29, 35.7], [-27.2, 35.5], [-26.1, 34.4], [-25.7, 32.6],
    [-25.9, 4], [-25.3, 1.4], [-24.2, 0.6], [-22.1, -0.1], [-20.4, -1.7],
    [-19.7, -4.4], [-20.4, -7], [-22.2, -8.8], [-24.7, -9.3], [-27.7, -9.3],
    [-29, -9.8], [-40.1, -25.8], [-41.4, -27.2], [-43, -27.6], [-44.7, -27],
    [-46, -25.2], [-52.2, 1], [-52.4, 9.5], [-53.2, 11], [-57.4, 12.5],
    [-59, 13.5],
  ], 41.2, 1.6, [
    [-35.9, 22.9, 5.35], [-43.4, 11.2, 5.15], [-33.2, -1.4, 4.55],
    [-41, -14.1, 5.3], [...spindle, 3.8], [...idler, 3.55],
  ]);
  for (const axis of [spindle, idler]) {
    p.ring("a12-axle-bushing", "black", ...axis, 41.2, 3.5, 2.2, 1.6);
    p.disc("a12-axle-end", "iron", ...axis, 41.1, 2.1, 1.4);
  }
  p.gear("a12-spindle-star", "chrome", ...spindle, 42.28, 3.4, 0.56, 16, 0, [[0, 0, 2]]);
  p.disc("a12-spindle-cap", "black", ...spindle, 42.18, 1.9, 0.76);
  p.ring("a12-idler-collar", "gold", ...idler, 42.08, 3.85, 3.15, 0.16);
  p.screw("a12-idler-lock", ...idler, 41.8, 1.95, -0.7);
  p.disc("a12-drive-rivet", "ivory", ...drive, 42.12, 1.1, 0.24);
  p.screw("a12-carrier-lock", ...winding, 42, 1.75, 0.85);
  p.screw("a12-carrier-lock", -56.7, 15.1, 42, 1.65, 0.5);
  p.screw("a12-carrier-lock", ...counter, 42, 1.45, -0.2);
  p.screw("a12-carrier-lock", -30.3, -6.7, 42, 1, -0.95);
  p.screw("a12-carrier-lock", -29.1, 27.5, 42, 0.9, 0.1);
}

function latch(p: Parts) {
  // Stop lever and return spring on the rear side of the carrier.
  p.plate("a12-stop-lever", "plate", [
    [-61, 29], [-57.8, 29], [-56.4, 26], [-57.5, 21], [-59.1, 20],
    [-59.1, 12.7], [-56, 11], [-55.8, 3.8], [-58.7, 3.8], [-59, 10],
    [-60.4, 13.2], [-60.4, 24.5], [-61.8, 25.2], [-61.8, 28.2],
  ], 38, 1);
  p.disc("a12-stop-post", "steel", -57.4, 5, 34.25, 1.2, 6.5);
  p.disc("a12-stop-post", "steel", -59, 27, 34.25, 1.6, 6.5);
  p.screw("a12-stop-screw", -57.4, 5, 38.5, 1, 0.6);
  p.disc("a12-spring-pin", "brass", -56.8, -5, 35.7, 1.8, 9.4);
  p.ring("a12-spring-eye", "plate", -56.8, -5, 39.4, 2.6, 1.85, 0.9);
  p.wire("a12-return-spring", "chrome", [
    [-60.4, 5.4, 39.6], [-57.7, 5.4, 39.18], [-56.8, 4.9, 39.18],
    [-56.8, -2.4, 39.6], [-55.7, -4.5, 40.9], [-56.5, -6.7, 41],
    [-58.3, -5, 41], [-56.8, -3.9, 41.2], [-56.8, -7.7, 41.2],
  ], 0.27);

  p.plate("a12-reset-arm", "plate", [
    [-22.1, -10.1], [-19.6, -8.7], [-19.6, -24], [-18.4, -25.4], [-18.4, -28],
    [-23.6, -28], [-26, -29], [-25.8, -32.5], [-31.5, -34.4],
    [-27.6, -27], [-22.1, -24.3],
  ], 35.5, 1.5);
  p.disc("a12-reset-pivot", "iron", -21.4, -26.5, 32.9, 2, 3.8);
  p.screw("a12-reset-lock", -21.4, -26.5, 36.25, 1.3, 0.25);
  p.disc("a12-index-post", "brass", -21, -36, 34.7, 2.35, 7.4);
  p.box("a12-index-arm", "steel", -24, -36, 39, 9, 3.8, 1.2, 0.4);
  p.screw("a12-index-lock", -21, -36, 39.6, 1.4, 1.2);
  p.box("a12-index-flag", "ivory", -27.8, -35.3, 40.1, 4.5, 6.2, 1, 0.45);
  p.box("a12-index-tip", "red", -28.15, -36.9, 40.7, 3.8, 3, 0.3, 0.1);
}

export function magazine(p: Parts) {
  windingTrain(p);
  frameCounter(p);
  carrier(p);
  latch(p);
}
