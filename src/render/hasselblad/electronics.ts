import { CatmullRomCurve3, Vector3 } from "three";
import type { Parts } from "./parts";

// Seen from the electrical side (+x towards the A12). Estimates from photo 02.
// The amber disc and pickup pattern describe visible layers only.
function contactAssembly(p: Parts) {
  const x = -31, y = 12;
  const pitch = 17.4, pinion = 5.22;
  // Allow backlash between the trapezoidal tooth flanks.
  const spacing = pitch + pinion + 0.12;
  const dx = -18, dy = -Math.sqrt(spacing ** 2 - dx ** 2);
  const phase = Math.atan2(dy, dx);
  p.disc("contact-bearing", "iron", x, y, 33, 14, 4);
  p.gear("contact-wheel", "ivory", x, y, 35.8, pitch, 1.6, 60, phase);
  p.disc("pinion-bearing", "iron", x + dx, y + dy, 33, 3, 4);
  p.gear("yellow-pinion", "yellow", x + dx, y + dy, 35.8, pinion, 1.6, 18, phase + Math.PI + Math.PI / 18);
  p.disc("pinion-hub", "black", x + dx, y + dy, 36.95, 2.2, 0.7);
  p.screw("pinion-axle", x + dx, y + dy, 37.3, 1.55, -1.3);

  p.disc("contact-insulator", "ivory", x, y, 36.8, 16.9, 0.4, 56);
  p.disc("amber-contact-board", "amber", x, y, 37.2, 15.8, 0.4, 56);
  for (let i = 0; i < 6; i++) {
    const r = 9.45 + 0.58 * i;
    p.ring("etched-track", "gold", x, y, 37.44, r, r - 0.28, 0.08);
  }
  p.ring("outer-track", "gold", x, y, 37.46, 15.6, 14.1, 0.12);
  p.disc("commutator", "copper", x, y, 37.65, 8.5, 0.5);
  p.disc("contact-hub", "brass", x, y, 38.04, 3.6, 0.28);
  p.screw("hub-fastener", x, y, 38.18, 2.3, 1.4);
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    const c = Math.cos(a), s = Math.sin(a);
    p.box("contact-blade", "gold", x + 6 * c, y + 6 * s, 38.04, 4.25, 0.8, 0.28).rotation.z = a;
    p.box("contact-spacer", i % 4 ? "red" : "enamel", x + 5 * c, y + 5 * s, 38.3, 1, 0.84, 0.24).rotation.z = a;
    p.disc("contact-tip", "chrome", x + 7.85 * c, y + 7.85 * s, 38.46, 0.67, 0.63, 9);
  }
  for (const side of [-1, 1]) {
    // Bent copper tails seated on the two screw posts, crossing the wheel
    // with clearance above the contacts before turning down onto the board.
    const postX = x + side * 14;
    const endX = x + side * 3;
    p.disc("pickup-post", "brass", postX, y, 38.3, 1.75, 1.56);
    p.plate("pickup-strap", "copper", [
      [postX + side * 1.8, y], [postX + side * 1.25, y + 1.4],
      [postX - side, y + 1.4], [endX - side * 2.4, -3],
      [endX - side * 2.4, -9], [endX + side * 2.4, -9], [endX + side * 2.4, -4],
    ], 39.26, 0.42);
    p.screw("pickup-screw", postX, y, 39.47, 1.22, side * 0.65);
    p.box("pickup-terminal", "copper", endX, -9, 38.2, 4.8, 3, 2.54);
    p.screw("pickup-screw", endX, -9, 39.47, 1);
  }
}

function terminalBoard(p: Parts) {
  for (const [x, y] of [[-38, -10], [-4, -10], [-4, -23], [-32, -20.8]]) {
    p.disc("board-standoff", "black", x, y, 33.5, 2, 5);
    p.screw("board-fastener", x, y, 37, 1.3, x + y);
  }
  p.plate("terminal-board", "brass", [
    [-40, -8], [-3, -8], [-1, -11], [-1, -24], [-4, -26], [-14, -26],
    [-19, -24], [-24, -29], [-31, -29], [-35, -20], [-41, -17],
  ], 36.5, 1);
  p.box("terminal-insulator", "iron", -23, -15, 37.14, 21, 8.7, 0.28);
  for (let i = 0; i < 6; i++) {
    const y = -11.6 - 1.34 * i;
    const x = -10 + (i % 3);
    p.wire("board-trace", "gold", [
      [-31 + i % 2, y, 37.43], [-22, y, 37.43],
      [-16, y + 0.5, 37.43], [x, y + 1.9, 37.43],
    ], 0.16);
    p.disc("solder-pad", "chrome", x, y + 1.9, 37.32, 0.54, 0.64, 10);
  }
  p.plate("contact-bracket", "plate", [
    [-14, 12], [-12, 13], [-10.6, 12], [-10, -9.5], [-21, -9.5],
    [-21, -7], [-14, -7],
  ], 37.8, 0.6);
  p.disc("contact-bracket-post", "steel", -11.75, 11.3, 34.25, 1.15, 6.5);
  p.screw("bracket-pivot", -11.75, 11.3, 38.1, 1.05);
  p.disc("bracket-foot", "iron", -19.5, -8.2, 37.25, 1.25, 0.5);
  p.screw("bracket-lock", -19.5, -8.2, 38.1, 1);
  p.box("terminal-lug", "copper", -9, -21, 37.5, 5.5, 6, 1);
  p.screw("lug-screw", -9, -21, 38, 1.82, 0.72);

  p.box("terminal-block", "black", -26, -38, 35, 15.5, 8, 8, 0.75);
  (["green", "yellow", "red", "blue"] as const).forEach((color, i) => {
    const x = -30.8 + i * 2.6;
    p.disc("solder-terminal", "chrome", x, -23, 37.55, 0.78, 1.1, 10);
    p.wire("insulated-lead", color, [
      [x, -23, 38.1], [x - 0.4, -26, 39], [x - 2.4, -30, 38.5],
      [x - 2, -33, 37.5], [x - 1, -34, 37],
    ], 0.42);
    p.box("terminal-tab", "gold", x - 1, -37.8, 39.25, 1.9, 4, 0.5);
    p.screw("terminal-screw", x - 1, -38, 39.5, 0.82, i);
  });
}

// Twist around the local normal to the cable run so the strands remain
// separated even as they turn down the side of the board.
function supplyLeads(p: Parts) {
  p.box("supply-block", "black", -51, 35, 35.8, 7.5, 8, 9.6, 0.6);
  p.box("supply-clip", "copper", -50.6, 35, 41.3, 8.5, 4.6, 1.4, 0.25);
  p.screw("clip-screw", -48, 35, 42, 1.2);
  const run = new CatmullRomCurve3([
    new Vector3(-48, 35, 40.9), new Vector3(-41, 37, 37),
    new Vector3(-24, 36, 34), new Vector3(-11, 31, 34),
    new Vector3(-4, 18, 34), new Vector3(-6, 2, 34),
    new Vector3(-7, -8.6, 34), new Vector3(-7, -10, 36),
  ]);
  for (const sign of [-1, 1]) {
    const strand: [number, number, number][] = [];
    for (let i = 0; i <= 84; i++) {
      const t = i / 84;
      const point = run.getPointAt(t);
      const tangent = run.getTangentAt(t);
      const normal = new Vector3(-tangent.y, tangent.x, 0).normalize();
      const binormal = new Vector3().crossVectors(tangent, normal);
      point.addScaledVector(normal, sign * 0.46 * Math.cos(t * 16 * Math.PI));
      point.addScaledVector(binormal, sign * 0.46 * Math.sin(t * 16 * Math.PI));
      strand.push([point.x, point.y, point.z]);
    }
    p.wire("supply-lead", sign === 1 ? "white" : "red", strand, 0.44);
  }
}

function lowerDrive(p: Parts) {
  p.box("relay-case", "black", -44, -33.5, 36, 20, 17, 10, 0.7);
  p.box("relay-panel", "enamel", -44, -33.5, 41.17, 16.6, 13, 0.34);
  for (let i = 0; i < 14; i++) {
    p.box("panel-rib", "iron", -44, -39 + i * 0.84, 41.46, 15.3, 0.35, 0.24);
  }
  p.box("rocker", "enamel", -50, -16.5, 34, 5, 17, 6, 0.5);
  p.screw("rocker-pivot", -50, -18, 37, 1.8, 0.76);
  p.box("rocker-link", "steel", -44, -15, 33, 2, 13.5, 4).rotation.z = -0.7;
  const coil: [number, number, number][] = [[-50, -18, 37.4]];
  for (let i = 0; i <= 72; i++) {
    const a = i * Math.PI / 4;
    const offset = Math.sin(a) * 0.82;
    coil.push([-48 + i / 9 - offset * 0.6, -17 + i / 12 + offset * 0.8, 37 + Math.cos(a)]);
  }
  coil.push([-38, -10, 37.25]);
  p.wire("return-spring", "steel", coil, 0.19);

  // Lower wheels share a vertical shaft between the sole and bearing plate.
  p.box("bearing-plate", "steel", 0, -28, 36.5, 15, 1, 11, 0.3);
  p.disc("vertical-shaft", "steel", 0, -35.25, 37, 1.6, 13.5).rotation.x = Math.PI / 2;
  for (const y of [-31, -35.5, -40]) {
    p.gear("lower-wheel", y === -40 ? "brass" : "plate", 0, y, 37, 5.55, 1.42, 34).rotation.x = Math.PI / 2;
    p.disc("wheel-boss", "iron", 0, y + 1.15, 37, 3.9, 0.88).rotation.x = Math.PI / 2;
  }
  p.disc("rear-column", "enamel", 10.6, 0, 34.9, 3.5, 84).rotation.x = Math.PI / 2;
  for (const y of [-37, 35]) {
    p.disc("column-collar", "iron", 10.6, y, 34.9, 3.8, 1.7).rotation.x = Math.PI / 2;
  }
}

function magazine(p: Parts) {
  // The reverse of the A12 is mostly empty, with a few recessed bushings.
  for (const [x, y, radius] of [[43, 36, 5.5], [32, 14, 3.8], [42, 14, 2.6], [53, 9, 2.2]]) {
    p.ring("magazine-bushing", "brass", x, y, 32.6, radius, radius * 0.66, 3.2);
    p.ring("bushing-lip", "plate", x, y, 34.23, radius, radius * 0.87, 0.07);
  }
  for (const [x, y] of [[30, 26], [52, 29], [38, -8], [44, -18], [27, 5]]) {
    p.screw("plate-fastener", x, y, 31, 0.95, y);
  }
  p.box("dark-slide-edge", "steel", 18.5, 0, 36, 1.6, 68, 10);
  p.wire("dark-slide-grip", "chrome", [
    [18.5, 23, 40], [18.5, 24, 43], [20, 25, 44], [24.5, 25, 44],
    [26, 23, 44], [26, 17, 44], [26, -17, 44], [26, -23, 44],
    [24.5, -25, 44], [20, -25, 44], [18.5, -24, 43], [18.5, -23, 40],
  ], 0.7);
}

export function electronics(p: Parts) {
  contactAssembly(p);
  terminalBoard(p);
  supplyLeads(p);
  lowerDrive(p);
  magazine(p);
}
