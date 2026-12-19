import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Millimetres from the populated face's upper left corner (KiCad origin 79,70).
const inserts = [4.25, 24.25, 42.25, 54.25];
const radio = [123.42, 125.96, 128.5];
export const mountingHoles: readonly [number, number, number][] = [
  ...[
    [11, 82],
    [3.5, 86.5],
    [3.5, 37.5],
    [61.5, 86.5],
    [61.5, 37.5],
    [132.5, 13],
    [11, 13],
    [132.5, 82],
    [116.5, 51.5],
    [116.5, 3.5],
    [83.5, 51.5],
    [83.5, 3.5],
  ].map(([u, v]): [number, number, number] => [u, v, 1.35]),
  ...inserts.map((v): [number, number, number] => [147.5, v, 1.85]),
  ...radio.map((u): [number, number, number] => [u, 2.5, 0.5]),
];

function finish(color: number, roughness: number, metalness = 0, lift = 0.14) {
  // Use the macro subjects' local ambient lift for the shaded component side.
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: color,
    emissiveIntensity: lift,
  });
}

export function addComponents(board: THREE.Group, thickness: number) {
  // Keep the rear solder relief independently measurable from the populated pins.
  const tin = finish(0xf5f3e7, 0.34, 0.42);
  const finishes = {
    shell: finish(0xfffefa, 0.32, 0.38, 0.26),
    steel: finish(0xbbbbb9, 0.43, 0.48),
    tin,
    solder: tin,
    gold: finish(0xffc259, 0.36, 0.48),
    nylon: finish(0x414449, 0.65),
    socket: finish(0x161e24, 0.84),
    ivory: finish(0xfff7e8, 0.54, 0, 0.28),
    blue: finish(0x168bea, 0.47, 0, 0.22),
    ceramic: finish(0xba906d, 0.72),
    red: finish(0xb95142, 0.42),
    led: finish(0xa7c554, 0.38),
  };
  type Finish = keyof typeof finishes;
  // Batch the small static parts by finish. Only the resulting meshes reach the GPU.
  const batches = new Map<Finish, THREE.BufferGeometry[]>();
  function part(key: Finish, g: THREE.BufferGeometry, u: number, v: number, z: number) {
    const batch = batches.get(key) ?? [];
    g.translate(u, -v, z);
    batch.push(g.index ? g.toNonIndexed() : g);
    batches.set(key, batch);
  }
  // Positive heights start at the component face. Rear hardware uses absolute z.
  function box(key: Finish, u: number, v: number, z: number, w: number, d: number, h: number, r = 0) {
    part(
      key,
      r ? new RoundedBoxGeometry(w, d, h, 1, r) : new THREE.BoxGeometry(w, d, h),
      u,
      v,
      thickness + z + h / 2,
    );
  }
  function turned(key: Finish, u: number, v: number, profile: number[][], steps = 24) {
    const points = profile.map(([radius, z]) => new THREE.Vector2(radius, z));
    part(key, new THREE.LatheGeometry(points, steps).rotateX(Math.PI / 2), u, v, 0);
  }
  for (const [u, v, r] of mountingHoles) {
    // Continuous plated wall and annular lands, including the empty J3 header.
    const outer = r === 0.5 ? 0.86 : r === 1.35 ? 2.68 : 2.9;
    turned("gold", u, v, [
      [outer, thickness],
      [outer, thickness + 0.04],
      [outer - 0.08, thickness + 0.055],
      [r, thickness + 0.055],
      [r - 0.025, thickness],
      [r - 0.025, 0],
      [r, -0.055],
      [outer - 0.08, -0.055],
      [outer, -0.04],
      [outer, 0],
    ]);
  }
  for (const v of inserts) {
    turned("steel", 147.5, v, [
      [1.15, thickness + 0.12],
      [1.15, -0.88],
      [2.45, -0.88],
      [2.78, -0.6],
      [2.78, -0.05],
      [1.84, -0.05],
      [1.84, thickness + 0.12],
      [1.15, thickness + 0.12],
    ]);
    turned("tin", 147.5, v, [
      [1.35, -0.9],
      [1.85, -0.9],
      [1.85, -0.86],
    ]);
  }
  // Retaining screw at the photographed 2242 position.
  turned(
    "shell",
    147.5,
    42.25,
    [
      [0, -0.82],
      [1, -0.82],
      [1, thickness + 0.12],
      [2.85, thickness + 0.12],
      [3.1, thickness + 0.4],
      [3.1, thickness + 2.65],
      [2.8, thickness + 2.95],
      [0, thickness + 2.95],
    ],
    40,
  );
  for (let i = 0; i < 28; i++) {
    const a = (i * Math.PI) / 14;
    box("steel", 147.5 + 3.08 * Math.cos(a), 42.25 + 3.08 * Math.sin(a), 0.5, 0.15, 0.15, 2);
  }
  // Low solder fillets. Filled pin holes and small vias are represented in the mask.
  function joint(u: number, v: number, r = 0.82) {
    turned(
      "solder",
      u,
      v,
      [
        [0, -0.54],
        [r * 0.35, -0.54],
        [r * 0.58, -0.37],
        [r, -0.11],
        [r, 0],
      ],
      12,
    );
  }
  function header(u: number, v: number, columns: number) {
    box("nylon", u + (columns - 1) * 1.27, v + 1.27, 0, columns * 2.54, 5.08, 2.5, 0.2);
    for (let i = 0; i < columns; i++)
      for (const y of [v, v + 2.54]) {
        const x = u + i * 2.54;
        box("gold", x, y, 2.45, 0.64, 0.64, 6.1);
        box("gold", x, y, 8.55, 0.48, 0.48, 0.29);
        joint(x, y);
      }
  }
  header(8.37, 36.23, 20);
  header(41.4, 30.66, 2);
  header(60.23, 79.23, 2);
  header(60, 1.96, 7);

  // Front cross-sections extruded toward the connector mouth (+v).
  function shield(u: number, end: number, depth: number, w: number, h: number, bevel: number) {
    const outline = (s: number) => {
      const x = w / 2 - s,
        y = bevel + s;
      return [
        new THREE.Vector2(-x, h - s),
        new THREE.Vector2(x, h - s),
        new THREE.Vector2(x, y),
        new THREE.Vector2(x - bevel, s),
        new THREE.Vector2(bevel - x, s),
        new THREE.Vector2(-x, y),
      ];
    };
    const shape = new THREE.Shape(outline(0));
    shape.holes.push(new THREE.Path(outline(0.38).reverse()));
    const shell = new THREE.ExtrudeGeometry(shape, {
      depth: depth - 0.16,
      bevelThickness: 0.08,
      bevelSize: 0.07,
      bevelSegments: 1,
    });
    part("shell", shell.rotateX(Math.PI / 2), u, end - depth + 0.08, thickness);
    box("socket", u, end - depth + 0.6, 0.4, w - 0.7, 1.2, h - 0.75);
  }
  function tab(u: number, v: number, length: number, w = 1.25) {
    box("solder", u, v, -thickness - 0.32, w, length, 0.33, 0.12);
  }
  // Raised spring tabs over narrow seams on the stamped socket roofs.
  function spring(x: number, v: number, z: number, w: number, d: number) {
    box("nylon", x, v, z, w, d, 0.04);
    box("steel", x, v - 0.18, z + 0.04, w - 0.36, d - 0.36, 0.13, 0.06);
    box("shell", x, v + d * 0.26, z + 0.16, w - 0.52, 0.5, 0.09);
  }
  for (const u of [23, 48]) {
    shield(u, 91, 10.75, 15.2, 6.1, 1.55);
    box("nylon", u, 85.45, 2.7, 11, 8.3, 0.86);
    for (let i = 0; i < 19; i++) {
      const x = u + (i - 9) * 0.5;
      box("tin", x, 79.65, 0, 0.28, 2.1, 0.32);
      box("gold", x, 87.85, i % 2 ? 2.63 : 3.56, 0.26, 3.4, 0.07);
    }
    for (const x of [u - 7.25, u + 7.25]) {
      tab(x, 80.45, 2.95);
      tab(x, 86.41, 2);
      box("steel", x, 81.4, 0, 0.8, 2.6, 3.6);
    }
    for (const x of [u - 3.8, u + 3.8]) spring(x, 86, 6.17, 1.65, 4.5);
  }
  // Stacked Type A shells share a centre divider, with separate tongues.
  shield(93, 92, 17.8, 13.9, 15.5, 0.25);
  box("nylon", 93, 75.8, 0.36, 13.2, 1.55, 14.72);
  box("steel", 93, 83.1, 7.35, 13.3, 17.6, 0.8);
  for (const z of [0, 7.75]) {
    box("blue", 93, 83.3, z + 4.6, 11.8, 14.9, 1.65);
    for (const x of [89.5, 92, 94, 96.5]) {
      box("gold", x, 88, z + 4.48, 0.7, 4, 0.12);
      joint(x, 79.45 - (z / 7.75) * 3.2, 0.52);
    }
    for (let i = 0; i < 5; i++) joint(89 + 2 * i, 77.95 - (z / 7.75) * 3.2, 0.52);
  }
  for (const x of [86.43, 99.57]) for (const y of [75.77, 81.45]) joint(x, y, 1.45);
  for (const x of [89.8, 96.2]) {
    spring(x, 86.8, 15.57, 2.4, 5.4);
    box("nylon", x, 83, 15.57, 1.55, 1.3, 0.05);
  }

  // RJ45 with recessed stepped latch, contact comb, LED windows and locating pegs.
  shield(74, 91.5, 21.6, 16.25, 13.5, 0.28);
  box("nylon", 74, 76, 0, 15.6, 12, 13);
  box("socket", 74, 86.5, 10.9, 15.6, 9.9, 2.2);
  for (let i = 0; i < 8; i++) box("gold", 70.445 + i * 1.016, 86.1, 10.68, 0.45, 8.3, 0.22);
  for (const sign of [-1, 1]) {
    box("nylon", 74 + sign * 6.94, 86.6, 0.35, 1.75, 9.75, 11);
    box("nylon", 74 + sign * 4.75, 86.6, 0.35, 4.1, 9.75, 2.65);
    box(sign < 0 ? "led" : "gold", 74 + sign * 5.65, 91.5, 0.85, 3, 0.24, 1.62);
    part(
      "nylon",
      new THREE.CylinderGeometry(1.55, 1.55, 0.55, 18).rotateX(Math.PI / 2),
      74 + sign * 5.715,
      80.5,
      -0.27,
    );
    joint(74 + sign * 7.875, 77.45, 1.19);
    joint(74 + sign * 5.715, 76.67);
    joint(74 + sign * 3.175, 77.94);
    for (const x of [4.09, 6.63]) joint(74 + sign * x, 84.56);
  }
  for (let i = 0; i < 10; i++) joint(68.285 + i * 1.27, i % 2 ? 74.15 : 71.61, 0.72);
  for (const x of [67, 81]) {
    box("steel", x, 80.5, 13.57, 0.84, 14, 0.08);
    for (const y of [74, 86.8]) box("nylon", x, y, 13.65, 0.6, 1.05, 0.04);
  }
  box("steel", 74, 89.9, 13.57, 15, 0.24, 0.07);
  box("steel", 74, 72.9, 13.57, 12, 0.22, 0.07);
  for (const x of [70, 78]) box("steel", x, 81.3, 13.57, 0.28, 8, 0.05);
  for (const x of [87.4, 98.6]) box("steel", x, 82.7, 15.57, 0.25, 14, 0.08);

  // USB-C oval shell.
  const oval = (r: number) => {
    const path = new THREE.Shape();
    path.absarc(2.96, 1.65, r, -Math.PI / 2, Math.PI / 2, false);
    path.absarc(-2.96, 1.65, r, Math.PI / 2, Math.PI * 1.5, false);
    return path;
  };
  const typeC = oval(1.65);
  typeC.holes.push(oval(1.32));
  part(
    "shell",
    new THREE.ExtrudeGeometry(typeC, { depth: 7.6, bevelEnabled: false, curveSegments: 8 }).rotateX(
      Math.PI / 2,
    ),
    108,
    83.9,
    thickness,
  );
  box("socket", 108, 85, 0, 8, 2, 3);
  box("nylon", 108, 88, 1.35, 6.7, 5, 0.6);
  for (let i = 0; i < 12; i++) box("gold", 105.25 + i * 0.5, 89.5, 1.95, 0.21, 1.8, 0.05);
  for (const x of [103.68, 112.32]) for (const v of [84.42, 88.6]) tab(x, v, 1.75, 0.9);

  // microSD card cage. Leave an open slot on the edge.
  box("nylon", 122.08, 82.65, 0, 13.4, 14.1, 0.34);
  box("nylon", 122.08, 76.5, 0.34, 13.4, 2, 1.2);
  for (const x of [115.65, 128.51]) box("steel", x, 82.5, 0.25, 0.62, 14, 1.45);
  box("shell", 122.08, 82, 1.54, 13.3, 12.7, 0.22, 0.1);
  for (let i = 0; i < 8; i++) {
    box("gold", 116.76 + i * 1.1, 84, 0.34, 0.55, 9, 0.09);
    box("steel", 116.76 + i * 1.1, 87.5, 1.76, 0.5, 1.6, 0.06);
  }
  for (const x of [117, 126.5]) box("socket", x, 78.5, 1.76, 1.6, 1, 0.04);
  box("steel", 122, 80.6, 1.76, 6.5, 1.4, 0.09);

  // Unoccupied 100-contact mezzanine sockets, 0.4 mm pitch.
  for (const u of [83, 117]) {
    box("socket", u, 25, 0, 2.85, 22.55, 0.48);
    box("nylon", u, 25, 0.46, 0.67, 20.45, 0.81);
    for (const sign of [-1, 1]) {
      box("nylon", u + sign * 1.15, 25, 0.44, 0.43, 22.5, 1.1);
      box("nylon", u, 25 + sign * 10.8, 0.44, 2.8, 0.92, 1.1);
      for (let i = 0; i < 50; i++) {
        const v = 15.2 + i * 0.4;
        box("tin", u + sign * 1.55, v, 0, 0.72, 0.2, 0.2);
        box("gold", u + sign * 0.92, v, 0.47, 0.16, 0.19, 0.88);
      }
    }
  }
  for (const u of [11.5, 47.5]) {
    box("ivory", u, 4.46, 0, 15.95, 4.3, 1.85, 0.23);
    box("socket", u, 2.3, 0.56, 12.8, 0.4, 0.68);
    box("nylon", u, 2.6, 1.48, 14.2, 2, 0.58, 0.14);
    for (let i = 0; i < 22; i++) box("tin", u - 5.25 + i * 0.5, 6.8, 0, 0.29, 1.47, 0.29);
    for (const x of [u - 7.55, u + 7.55]) box("steel", x, 3.6, 0, 1.4, 2.2, 1.17);
  }
  // M-key card enters from the mounting positions.
  box("nylon", 147.5, 84.35, 0, 21.95, 6.4, 1.86, 0.26);
  box("socket", 147.5, 86, 1.8, 21.8, 3.4, 1.1);
  box("nylon", 147.5, 84.54, 2.82, 21.95, 6.1, 1.1, 0.2);
  box("socket", 147.5, 83.15, 3.92, 21, 0.76, 0.04);
  box("nylon", 141.375, 82.5, 1.8, 1.7, 3.6, 1.1);
  for (let i = 0; i < 75; i++) {
    if (i >= 9 && i <= 16) continue;
    const x = 138.25 + i * 0.25;
    box("tin", x, i % 2 ? 80.74 : 87.8, 0, 0.28, 1.86, 0.23);
    if (i % 2) box("gold", x, 82.75, 1.86, 0.26, 3, 0.15);
  }
  for (const x of [137.25, 157.75]) box("steel", x, 86.8, 0, 1.2, 2.6, 3);

  // Empty coin cell clip, with stamped spring tongues and folded feet.
  turned(
    "gold",
    11,
    53.2,
    [
      [8.9, thickness],
      [8.9, thickness + 0.07],
      [0, thickness + 0.07],
    ],
    48,
  );
  for (const sign of [-1, 1]) {
    box("steel", 11, 53.2 + sign * 10.64, 0, 5, 1.7, 4);
    box("shell", 11, 53.2 + sign * 9.48, 3.75, 13, 2.5, 0.45, 0.21);
    box("shell", 11, 53.2 + sign * 4.9, 3.75, 13, 1.4, 0.45, 0.21);
    box("steel", 11, 53.2 + sign * 6.8, 3.57, 4, 3.7, 0.4, 0.17);
    box("shell", 11 + sign * 6.6, 53.2, 3.75, 2.45, 18.9, 0.45, 0.22);
  }
  box("shell", 11, 53.2, 3.75, 13, 8.5, 0.45, 0.22);
  for (const v of [46.4, 60]) {
    box("steel", 11, v, 3.86, 6.9, 2.55, 0.22, 0.1);
    box("shell", 11, v, 4.08, 5.6, 1.55, 0.3, 0.15);
  }

  box("nylon", 29.5, 3.15, 0, 7.4, 5.6, 6.1, 0.35);
  for (const x of [26.3, 32.7]) box("steel", x, 3.05, 5.98, 0.45, 5.1, 0.24);
  box("steel", 29.5, 0.45, 0, 7.25, 0.5, 6);
  part("nylon", new THREE.CylinderGeometry(1.55, 1.55, 3.7, 20), 29.5, -1.65, thickness + 3);
  for (const x of [27.25, 31.75]) joint(x, 2.9);
  for (const x of [26, 33.01]) joint(x, 5.39, 1);
  box("ivory", 126.3, 12.7, 0, 3.1, 6.1, 0.7);
  for (const sign of [-1, 1]) {
    box("ivory", 126.3 + sign * 1.34, 12.7, 0.7, 0.42, 6.1, 3.35);
    box("ivory", 126.3, 12.7 + sign * 2.8, 0.7, 2.4, 0.55, 3.35);
  }
  for (let i = 0; i < 4; i++) box("gold", 126.3, 11.2 + i, 0.7, 0.29, 0.29, 2.84);

  // Representative decoupling, indicators and power/control packages.
  function chip(key: Finish, x: number, y: number, w: number, d: number, h: number, vertical = false) {
    box(key, x, y, 0, vertical ? d : w, vertical ? w : d, h);
    for (const sign of [-1, 1]) {
      const shift = sign * w * 0.42;
      box(
        "tin",
        x + (vertical ? 0 : shift),
        y + (vertical ? shift : 0),
        0,
        vertical ? d + 0.05 : w * 0.22,
        vertical ? w * 0.22 : d + 0.05,
        h + 0.04,
      );
    }
  }
  for (const [x, y] of [
    [120.45, 73.75],
    [130.05, 72],
    [130.05, 70],
    [133.55, 70],
    [133.55, 66],
    [133.55, 68],
    [133.55, 72],
    [91.14, 69.5],
    [91.15, 71.9],
    [109.44, 59.7],
  ])
    chip("ceramic", x, y, 2, 1.25, 0.96);
  for (const [x, y] of [
    [32.55, 79.5],
    [37.8, 78.6],
    [73.3, 68.3],
    [127.5, 70.1],
  ])
    chip("ceramic", x, y, 1, 0.5, 0.53, true);
  for (const [x, y] of [
    [32.68, 24.6],
    [32.68, 26.1],
    [107.8, 66.1],
    [125.8, 67.9],
    [125.8, 68.9],
    [54.2, 9.7],
  ])
    chip("nylon", x, y, 1, 0.52, 0.42);
  for (const [x, y] of [
    [34.6, 86.4],
    [36.8, 86.4],
    [81.3, 68.2],
    [83.6, 68.2],
    [127.5, 67.4],
    [133.6, 86.8],
  ])
    chip("nylon", x, y, 1, 0.5, 0.4, true);
  chip("red", 33.7, 88.9, 1.6, 0.8, 0.65);
  for (const x of [37.35, 132.5]) chip("led", x, 88.9, 1.6, 0.8, 0.65);
  chip("nylon", 117, 11.5, 2, 1.25, 0.65);
  chip("nylon", 106.9, 71.59, 7.3, 4.3, 2.9, true);
  chip("steel", 132.55, 76.2, 3.2, 2.5, 0.9, true);
  box("nylon", 130.95, 62.1, 0, 5.2, 5.2, 2.7, 0.55);
  box("steel", 130.95, 62.1, 2.7, 4.7, 4.7, 0.14);
  for (const [x, y] of [
    [70.4, 68.28],
    [76.4, 68.28],
    [35.1, 77.6],
    [36.6, 83.3],
    [108.5, 63.26],
    [129.6, 67],
    [127.9, 23.35],
  ]) {
    box("nylon", x, y, 0, 1.75, 2.45, 1.1, 0.12);
    for (const sign of [-1, 1])
      for (const dy of [-0.8, 0, 0.8]) box("tin", x + sign * 1.1, y + dy, 0, 0.74, 0.35, 0.36);
  }
  for (const [key, parts] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), finishes[key]);
    mesh.name = "cm5-" + key;
    board.add(mesh);
  }
}
