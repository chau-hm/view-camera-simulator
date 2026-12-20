import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createMacroMaterial, createMacroRoughnessTexture } from "../MacroSubjectMaterials";

// The teaching rig has no reflection dome. Retain a diffuse component even on bright edges.
export function finishes() {
  const metal = (color: string, metalness: number, roughness: number, seed: number) =>
    createMacroMaterial({ color, metalness, roughness, seed, roughnessVariation: 0.24, repeat: [3, 2] });
  const coat = (color: string, roughness = 0.58) => new T.MeshStandardMaterial({ color, roughness });
  const leather = metal("#444349", 0.04, 0.83, 83);
  // Low-frequency albedo variation survives the loupe's mip selection.
  // These grayscale grain maps contain no light, shadow or image content.
  function grain(seed: number, amplitude: number, brushed = false) {
    const texture = createMacroRoughnessTexture({
      seed,
      baseMultiplier: 1 - amplitude / 2,
      variation: amplitude,
      repeat: brushed ? [0.04, 0.16] : [2, 2],
    });
    return texture;
  }
  leather.map = grain(83, 0.86);
  leather.bumpMap = leather.map;
  leather.bumpScale = 0.45;
  const steel = metal("#d2cdc6", 0.24, 0.44, 31);
  steel.map = grain(31, 0.28, true);
  const bronze = metal("#998562", 0.23, 0.54, 15);
  bronze.map = grain(15, 0.24, true);
  return {
    leather,
    black: coat("#16151b"),
    enamel: coat("#46444a", 0.36),
    rubber: coat("#27262a", 0.74),
    iron: metal("#787574", 0.33, 0.48, 12),
    steel,
    chrome: metal("#fbfbff", 0.32, 0.28, 56),
    plate: metal("#f3e7d6", 0.18, 0.52, 45),
    bronze,
    brass: metal("#e6be77", 0.32, 0.4, 22),
    gold: metal("#ffbc45", 0.34, 0.33, 92),
    ivory: coat("#fff1d7"),
    red: coat("#ee3016"),
    orange: coat("#ff5713"),
    yellow: coat("#ffdf00"),
    amber: coat("#db872a", 0.35),
    copper: coat("#ae5522", 0.38),
    white: coat("#fffdf4"),
    blue: coat("#256ad1"),
    green: coat("#13916a"),
  };
}
type Palette = ReturnType<typeof finishes>;
type Finish = keyof Palette;
type Hole = [number, number, number];
const tau = Math.PI * 2;

// Simple single-stroke numeral outlines, shared by the frame counter and speed ring.
const numerals: Record<string, string> = {
  "0": "105061685919080110",
  "1": "123039",
  "2": "02105062640969",
  "3": "0060345465685909",
  "4": "59500565",
  "5": "6000045465685909",
  "6": "50100108195968655404",
  "7": "006019",
  "8": "145461501001031405081959686554",
  "9": "64140301105061685919",
};
export function createParts(parent: T.Group, m: Palette) {
  function mesh(name: string, color: Finish, g: T.BufferGeometry, x: number, y: number, z: number) {
    const obj = new T.Mesh(g, m[color]);
    obj.name = name;
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }
  function box(
    name: string,
    color: Finish,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    round = 0,
  ) {
    return mesh(
      name,
      color,
      round ? new RoundedBoxGeometry(w, h, d, 1, round) : new T.BoxGeometry(w, h, d),
      x,
      y,
      z,
    );
  }
  function disc(name: string, color: Finish, x: number, y: number, z: number, r: number, d: number, segments = 32) {
    return mesh(name, color, new T.CylinderGeometry(r, r, d, segments).rotateX(Math.PI / 2), x, y, z);
  }
  function extrude(shape: T.Shape, d: number, holes: Hole[]) {
    for (const [cx, cy, r] of holes) {
      const path = new T.Path();
      path.absarc(cx, cy, r, 0, tau, false);
      shape.holes.push(path);
    }
    return new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 12 }).translate(
      0,
      0,
      -d / 2,
    );
  }
  function ring(
    name: string,
    color: Finish,
    x: number,
    y: number,
    z: number,
    r: number,
    inner: number,
    d: number,
    segments = 48,
  ) {
    const profile = [
      [inner, -d / 2],
      [inner, d / 2],
      [r, d / 2],
      [r, -d / 2],
      [inner, -d / 2],
    ];
    // Separate faces to keep square shoulders at the bore and outside edge.
    const strips = profile.slice(1).map(
      (point, i) =>
        new T.LatheGeometry(
          [point, profile[i]].map(([a, b]) => new T.Vector2(a, b)),
          segments,
        ),
    );
    return mesh(name, color, mergeGeometries(strips).rotateX(Math.PI / 2), x, y, z);
  }
  function plate(
    name: string,
    color: Finish,
    points: [number, number][],
    z: number,
    d: number,
    holes: Hole[] = [],
  ) {
    return mesh(name, color, extrude(new T.Shape(points.map(([x, y]) => new T.Vector2(x, y))), d, holes), 0, 0, z);
  }
  function gear(
    name: string,
    color: Finish,
    x: number,
    y: number,
    z: number,
    r: number,
    d: number,
    n: number,
    phase = 0,
    holes: Hole[] = [],
  ) {
    const path = new T.Shape();
    const pitch = (2 * r) / n;
    for (let i = 0; i < n; i++) {
      for (const [f, a] of [
        [-0.29, -0.86],
        [-0.13, 0.75],
        [0.13, 0.75],
        [0.29, -0.86],
      ]) {
        const angle = phase + ((i + f) * tau) / n;
        const radius = r + a * pitch;
        if (i === 0 && f === -0.29) path.moveTo(radius * Math.cos(angle), radius * Math.sin(angle));
        else path.lineTo(radius * Math.cos(angle), radius * Math.sin(angle));
      }
    }
    return mesh(name, color, extrude(path, d, holes), x, y, z);
  }
  function wire(name: string, color: Finish, points: [number, number, number][], r: number) {
    const path = new T.CatmullRomCurve3(points.map((point) => new T.Vector3(...point)));
    return mesh(name, color, new T.TubeGeometry(path, Math.max(8, points.length * 2), r, 6), 0, 0, 0);
  }
  function screw(name: string, x: number, y: number, z: number, r = 1.2, angle = 0) {
    disc(name + "-seat", "black", x, y, z + 0.06, r * 1.15, 0.15, 20);
    disc(name, "iron", x, y, z + 0.27, r, 0.4, 20);
    box(name + "-slot", "black", x, y, z + 0.48, r * 1.72, r * 0.28, 0.06).rotation.z = angle;
    box(
      name + "-lip",
      "steel",
      x - Math.sin(angle) * r * 0.16,
      y + Math.cos(angle) * r * 0.16,
      z + 0.48,
      r * 1.65,
      r * 0.055,
      0.05,
    ).rotation.z = angle;
  }
  function digit(name: string, color: Finish, char: string, x: number, y: number, z: number, h: number, angle = 0) {
    const points = numerals[char]?.match(/../g);
    if (!points) return;
    const path = points.map(([a, b]) =>
      new T.Vector2(((Number(a) - 3) * h) / 10, ((4.5 - Number(b)) * h) / 10).rotateAround(new T.Vector2(), angle),
    );
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      box(
        name,
        color,
        x + (a.x + b.x) / 2,
        y + (a.y + b.y) / 2,
        z,
        a.distanceTo(b) + h * 0.06,
        h * 0.11,
        0.065,
      ).rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
    }
  }
  return { box, disc, ring, plate, gear, wire, screw, digit };
}
export type Parts = ReturnType<typeof createParts>;

// Bake repeated static details in their assembly frame. Retain named subassemblies
// and first-hit surfaces, with one draw per repeated part and finish.
export function batchDetails(parent: T.Group) {
  const buckets = new Map<string, T.Mesh[]>();
  for (const part of parent.children) {
    if (!(part instanceof T.Mesh)) continue;
    const key = part.name + ":" + part.material.uuid;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(part);
  }
  for (const parts of buckets.values()) {
    if (parts.length < 2) continue;
    const geometries = parts.map((part) => {
      part.updateMatrix();
      const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
      return geometry.applyMatrix4(part.matrix);
    });
    const combined = new T.Mesh(mergeGeometries(geometries), parts[0].material);
    combined.name = parts[0].name;
    parent.remove(...parts);
    parent.add(combined);
  }
}
