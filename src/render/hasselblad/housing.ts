import { Group } from "three";
import { createParts, batchDetails, type Parts, type finishes } from "./parts";

type Profile = [number, number][];
// The two quarter bends continue across the entire back, including the
// coverings. Side rims surround an open recess on each side of the A12.
function back(inset: number): Profile {
  const r = 16 - inset;
  const path: Profile = [[-16.5, 29 + r]];
  for (const cy of [29, -29]) {
    for (let i = 0; i <= 12; i++) {
      const a = (cy > 0 ? Math.PI / 2 : Math.PI) + (Math.PI * i) / 24;
      path.push([-50 + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  path.push([-16.5, -29 - r]);
  return path;
}

export function housing(p: Parts) {
  const { box, disc, plate } = p;
  plate("a12-cassette", "black", back(1.8), 0, 62);
  const wrap = plate("a12-wrap", "leather", [...back(0), ...back(1.8).reverse()], 0, 77);
  // Unroll the leather grain around the back instead of stretching the
  // extrusion's default UV across the two quarter bends.
  const { position, uv } = wrap.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i);
    const run =
      x >= -50
        ? 29 + 8 * Math.PI + x + 50
        : Math.abs(y) <= 29
          ? Math.abs(y)
          : 29 + 16 * Math.atan2(Math.abs(y) - 29, -50 - x);
    uv.setXY(i, (run * Math.sign(y)) / 44, position.getZ(i) / 44);
  }
  for (const side of [-1, 1]) {
    plate("a12-rim", "chrome", [...back(0), ...back(1.8).reverse()], 39.5 * side, 2);
    plate("a12-return", "enamel", [...back(1.8), ...back(2.5).reverse()], 35.5 * side, 9);
    box("finder-wall", "black", 20.25, 32, 30 * side, 69.5, 20, 2);
    box("finder-ledge", "iron", 20, 38, 29 * side, 62, 1.2, 2);
    box("finder-frame", "enamel", 20.25, 43.5, 35 * side, 69.5, 3, 12, 0.45);
    box("finder-rail", "iron", 20, 45, 37 * side, 68, 1, 2, 0.3);
    for (const x of [-11, 51]) {
      disc("finder-pin", "chrome", x, 45.25, 32 * side, 1.3, 0.5).rotation.x = Math.PI / 2;
      box("finder-slot", "black", x, 45.53, 32 * side, 2, 0.1, 0.35);
    }
  }
  box("a12-film-gate", "black", -17.1, 0, 0, 1.2, 86, 80);
  box("body-flange", "steel", -15.2, 0, 0, 1.4, 90, 82, 0.3);
  box("light-trap", "black", -16.2, 0, 0, 0.6, 89, 81);
  box("mirror-box", "black", 20.25, -10, 0, 69.5, 64, 62);
  box("front-standard", "enamel", 56.5, 0, 0, 3, 89, 82, 1);
  box("finder-rear", "enamel", -12, 33.5, 0, 5, 23, 58);
  box("finder-front", "enamel", 52.25, 33.5, 0, 5.5, 23, 58);
  box("finder-well", "iron", 20, 22.4, 0, 58, 0.8, 57);
  box("finder-screen", "steel", 20, 22.85, 0, 55, 0.2, 54);
  box("finder-release", "steel", -12, 45.6, 0, 5, 1.2, 39, 0.45);
  for (const z of [-19, 19]) box("finder-release-stop", "chrome", -12, 46, z, 6, 2, 2, 0.35);
  disc("magazine-catch", "chrome", -26, 46, 0, 6.5, 2).rotation.x = Math.PI / 2;
  disc("magazine-button", "steel", -26, 47.7, 0, 5, 1.4).rotation.x = Math.PI / 2;
  disc("magazine-inset", "iron", -26, 48.45, 0, 3.9, 0.13).rotation.x = Math.PI / 2;
  box("base-rail", "chrome", 21, -43.5, 0, 74, 3, 83, 0.6);
  box("sole-cover", "leather", 21, -45.35, 0, 70, 0.72, 79, 0.3);
  for (const side of [-1, 1]) {
    box("front-trim", "chrome", 57.6, -39, side * 36, 2.9, 12, 11, 0.95);
    const z = side * 35.5;
    for (const [x, r, d] of [
      [60, 4.9, 2],
      [62, 4, 2],
      [64, 3.5, 2],
      [66.5, 2.8, 3],
    ]) {
      disc("front-release", side > 0 ? "chrome" : "steel", x, -38, z, r, d).rotation.y = Math.PI / 2;
    }
    disc("release-socket", "black", 68.1, -38, z, 1.4, 0.22).rotation.y = Math.PI / 2;
  }
}

// Drawn looking into the underside. Socket diameter follows the 3/8 inch
// production interface (manual Fig. 2). Foot and rail positions estimated.
export function tripod({ plate, box, ring, screw }: Parts) {
  const outline: Profile = [
    [-12, -16],
    [39, -16],
    [47, -14],
    [49, -12],
    [49, 12],
    [47, 14],
    [39, 16],
    [-12, 16],
  ];
  plate("tripod-shoe", "plate", outline, 46.75, 2.1, [[24, 0, 5.4]]);
  plate(
    "tripod-pad",
    "enamel",
    outline.map(([x, y]) => [x * 0.92 + 1, y * 0.87]),
    48.1,
    0.6,
    [[24, 0, 5.4]],
  );
  ring("tripod-socket", "iron", 24, 0, 47.1, 5.4, 4.76, 3);
  for (const side of [-1, 1]) {
    box("tripod-runner", "plate", 19, side * 8, 48.55, 39, 2.2, 0.45, 0.2);
    box("sole-catch", "steel", -13, side * 23, 46.3, 6, 12, 1.3, 0.32);
    screw("sole-rivet", -13, side * 25, 47, 1.5);
    for (const x of [-7, 43]) screw("foot-fastener", x, side * 10, 48.4, 1.35, side * 0.5);
  }
}

export function mount(parent: Group, m: ReturnType<typeof finishes>) {
  const { ring, disc, box, wire } = createParts(parent, m);
  // Local +Z is the lens axis in this subassembly.
  disc("bayonet", "iron", 0, 0, 59.5, 40.8, 3, 96);
  for (let i = 0; i < 120; i++) {
    const a = (i * Math.PI) / 60;
    box("ring-knurl", "black", 41 * Math.cos(a), 41 * Math.sin(a), 60, 1, 1.35, 1.95).rotation.z = a;
  }
  ring("speed-ring", "enamel", 0, 0, 64, 41.2, 37, 6, 112);
  ring("bayonet-bead", "chrome", 0, 0, 67.15, 40.9, 39.85, 0.3, 112);
  ring("cap-rim", "black", 0, 0, 66, 39.8, 37, 5, 96);
  disc("body-cap", "rubber", 0, 0, 63, 37, 4, 96);
  ring("cap-lip", "enamel", 0, 0, 68.45, 39.65, 38.9, 0.25, 96);
  box("cap-grip", "enamel", 0, 0, 67, 74, 6, 4, 0.6).rotation.z = 0.33;
  box("speed-lock", "black", 31, 28, 62, 6, 7, 7, 0.8).rotation.z = 0.68;
  // The red pointer and white shutter scale sit on the cylindrical surface.
  const arc = (angle: number, z: number): [number, number, number] => [
    -41.29 * Math.cos(angle),
    41.29 * Math.sin(angle),
    z,
  ];
  wire("speed-index", "red", [arc(-0.94, 62), arc(-0.9, 65), arc(-0.98, 65), arc(-0.94, 62)], 0.26);
  let a = 1.52;
  for (const label of ["1", "2", "4", "8", "15", "30", "60", "125", "250", "500", "1000", "2000"]) {
    for (const ch of label) {
      const mark = new Group();
      mark.rotation.y = -Math.PI / 2;
      mark.rotation.order = "ZXY";
      mark.rotation.z = -a;
      mark.position.set(...arc(a, 64));
      createParts(mark, m).digit("shutter-speed", "white", ch, 0, 0, 0, 2.8, -Math.PI / 2);
      // Flatten letter strokes into the mount's frame before batching.
      mark.updateMatrix();
      for (const child of [...mark.children]) {
        child.applyMatrix4(mark.matrix);
        parent.add(child);
      }
      a -= 0.062;
    }
    a -= 0.056;
  }
  batchDetails(parent);
}
