import * as THREE from "three";
import { FoilPlate } from "./tuckBoxArtworkPlate";

export const tuckPaperColors = [0x243a5c, 0x1f513f, 0x742a37] as const;
const gold = [0xffd184, 0xffd88a, 0xffe3cf];
const cx = 32.5;
const sides = [-1, 1];

function frame(p: FoilPlate, rear: boolean) {
  for (const d of [1.8, 3.15]) {
    const w = d === 1.8 ? 0.6 : 0.34;
    const r = 6.8;
    const x = Math.sqrt(r * r - d * d);
    p.line(w, cx - x, d, d, d, d, 90 - d, 65 - d, 90 - d, 65 - d, d, cx + x, d);
    if (rear) p.line(w, cx - x, d, cx - 3, d, cx, 3 + d, cx + 3, d, cx + x, d);
    else {
      const a = (Math.asin(d / r) * 180) / Math.PI;
      p.arc(0.32, cx, 0, r, a, 180 - a);
    }
  }
  if (rear) p.diamond(cx, 2.8, 1.5, 1.5);
  for (const s of sides) {
    for (const t of sides) {
      const x = cx + 27.3 * s,
        y = 45 + t * 39.8;
      for (let i = 0; i <= 10; i++) {
        const a = (i * Math.PI) / 20;
        p.line(i % 5 === 0 ? 0.45 : 0.21, x, y, x - s * 11 * Math.cos(a), y - t * 11 * Math.sin(a));
      }
      p.arc(
        0.35,
        x,
        y,
        11,
        (Math.atan2(-t, -s) * 180) / Math.PI - 45,
        (Math.atan2(-t, -s) * 180) / Math.PI + 45,
      );
    }
  }
}

function sunrise(p: FoilPlate, y: number) {
  const horizon = y + 2.6;
  for (let i = -9; i <= 9; i++) {
    const a = (i * Math.PI) / 19;
    const dx = Math.sin(a),
      dy = -Math.cos(a);
    const length = 22 / (Math.abs(dx) + Math.abs(dy));
    const width = i % 2 === 0 ? 0.64 : 0.28;
    p.wedge(
      cx + dx * 6 - dy * width,
      horizon + dy * 6 + dx * width,
      cx + dx * 6 + dy * width,
      horizon + dy * 6 - dx * width,
      cx + dx * length,
      horizon + dy * length,
    );
  }
  p.arc(0.55, cx, horizon, 6, 180, 360);
  for (let i = -9; i <= 9; i++) {
    const x = i * 0.52;
    p.line(0.32, cx + x, horizon, cx + x, horizon - Math.sqrt(25 - x * x));
  }
  p.line(0.58, cx - 18, horizon, cx + 18, horizon);
  for (const s of sides) {
    for (let i = 1; i <= 3; i++) {
      const x = cx + i * 3.3 * s;
      p.line(
        0.48,
        x - 3.3 * s,
        62 - (i - 1) * 3.45,
        x - 3.3 * s,
        46 + i * 1.3,
        x,
        46 + i * 1.3,
        x,
        62 - i * 3.45,
      );
    }
    for (let i = 0; i < 8; i++) {
      const x = cx + s * ((i % 2) * 3.1 + 2);
      p.line(0.2, x, 43.9 + i * 0.53, x + 5 * s, 43.9 + i * 0.53);
    }
  }
}

function compass(p: FoilPlate, y: number) {
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      dx = Math.cos(a),
      dy = Math.sin(a);
    const r = i % 4 === 0 ? 20 : i % 2 === 0 ? 14 : 11.5;
    const w = i % 4 === 0 ? 1.9 : i % 2 === 0 ? 1.15 : 0.55;
    const x = cx + dx * r,
      h = y + dy * r;
    p.wedge(cx + dx * 0.6, y + dy * 0.6, cx + dx * 4 - dy * w, y + dy * 4 + dx * w, x, h);
    p.line(0.26, x, h, cx + dx * 4 + dy * w, y + dy * 4 - dx * w);
  }
  p.arc(0.32, cx, y, 1);
  p.diamond(cx, y, 0.23, 0.23, 0.35);
}

function tower(p: FoilPlate, rear: boolean) {
  const base = rear ? 60 : 62;
  if (!rear) {
    // Engraved disc behind the mast.
    for (let i = -19; i <= 19; i++) {
      const x = i * 0.42;
      const h = Math.sqrt(64 - x * x);
      p.line(0.35, cx + x, 26 - h, cx + x, 26 + Math.min(h, Math.abs(x) * 3 - 3));
    }
    p.arc(0.34, cx, 26, 8, 118, 422);
  }
  const tiers = [1.2, 3, 6, 9, 13];
  for (const s of sides) {
    for (const [i, offset] of tiers.entries()) {
      const x = cx + offset * s,
        y = (rear ? 10 : 24) + i * 4.4;
      const bottom = base - offset;
      p.line(0.5, x, bottom, x, y + 3, cx + (tiers[i - 1] ?? 0) * s, y);
      if (i % 2 !== 0) p.line(0.25, x - s * 0.8, bottom, x - s * 0.8, y + 3);
    }
    p.wedge(cx + 0.5 * s, rear ? 12 : 26, cx + 0.63 * s, 42, cx + 1.2 * s, rear ? 14 : 28);
    p.line(0.55, cx, base - 18, cx + 8 * s, base - 10, cx + 8 * s, base - 8);
    for (let i = 1; i <= 9; i++)
      p.line(0.22, cx + s * 0.8 * i, base - 18 + 0.8 * i, cx + s * 0.8 * i, base - 0.8 * i);
    for (const r of [8, 9.2, 10.6, 11.3]) {
      p.arc(0.36, cx + s * 19, base + 1, r, 212, 328);
    }
  }
  p.line(0.38, cx, rear ? 10 : 24, cx, base);
}

function front(p: FoilPlate, i: number) {
  frame(p, false);
  if (i !== 2) for (const r of [13, 14.3]) p.arc(0.36, cx, 23, r, 180, 360);
  for (const s of sides) {
    const x = (n: number) => cx + s * n;
    for (const k of [0, 1.3]) {
      p.line(k ? 0.3 : 0.58, cx, 13 - k, x(24 + k), 37, cx, 62 + k);
    }
    for (let j = 0; j < 4; j++) {
      const a = 16 + j * 3,
        b = 21 + j * 3;
      if (i !== 2) p.line(0.34, x(a), 11 + a, x(a), b, x(a + 2), b, x(a + 2), 13 + a);
      if (i !== 2) p.line(0.32, x(a), 64 - a, x(a), 44 + a, x(a + 2), 46 + a, x(a + 2), 62 - a);
      if (j === 2 && i !== 2) p.line(0.44, x(a + 1), 58, x(a + 1), 45 + a);
    }
    if (i === 2) {
      for (let j = 0; j < 5; j++)
        p.line(0.3, x(10 + j * 3), 21 + j * 3, x(11 + j * 4.5), 6 + j * 5.2);
      p.line(0.42, x(23), 42, x(23), 51);
      for (const a of [20, 22, 23]) p.line(0.34, x(a), 56, x(a), 69 + a - 20);
    } else p.line(0.37, x(28.4), 19, x(28.4), 72.4, x(15), 59);
    for (const y of [34, 37, 40]) p.diamond(x(27.5), y, 0.54, 0.82, 0.32);
    p.line(0.52, x(1), 7, x(1), 12);
  }
  if (i === 0) sunrise(p, 40);
  if (i === 1) compass(p, 38);
  if (i === 2) tower(p, false);
  p.label("PLAYING", cx, 65.2, 3.8, 5.15);
  p.label("CARDS", cx, 71, 3.8, 5.45);
  imprint(p);
}

function imprint(p: FoilPlate) {
  p.diamond(cx, 78.2, 1.6, 1.6, 0.55);
  p.arc(0.36, cx, 78.2, 0.26);
  for (const s of sides) p.line(0.36, cx + 3 * s, 78.2, cx + 11 * s, 78.2);
  p.label("52+2", cx, 81.2, 2.9, 4.5);
}

function back(p: FoilPlate, i: number) {
  frame(p, true);
  if (i === 0) {
    for (let row = 0; row < 5; row++) {
      const y = 21 + row * 10;
      for (const x of row === 0 ? [32.5] : row % 2 ? [22.5, 42.5] : [12.5, 32.5, 52.5]) {
        p.arc(0.48, x, y, 9.25, 180, 360);
        p.arc(0.22, x, y, 8.45, 180, 360);
        for (let j = -4; j <= 4; j++) {
          const a = j * 0.31;
          p.line(0.26, x, y, x + 9 * Math.sin(a), y - 9 * Math.cos(a));
        }
      }
    }
  } else if (i === 1) {
    for (const r of [20, 21.3, 22.3]) p.arc(0.4, cx, 35, r);
    compass(p, 35);
    for (const r of [24, 25]) p.arc(0.3, cx, 35, r, 188, 352);
    for (const s of sides) {
      for (let j = 0; j < 4; j++)
        p.line(0.33, cx + s * (10 + j * 3), 56 - j * 2, cx + s * (10 + j * 3), 64);
    }
  } else {
    tower(p, true);
    for (const s of sides)
      for (let j = 0; j < 6; j++) {
        p.line(0.28, cx + s * (2 + j * 2.3), 12 + j * 4, cx + s * (9 + j * 3.8), 7 + j * 3);
      }
  }
  for (const s of sides) {
    p.line(
      0.5,
      cx,
      61,
      cx + s * 5,
      66,
      cx + s * 23,
      66,
      cx + s * 23,
      68,
      cx + s * 25,
      68,
      cx + s * 25,
      74,
    );
    if (i !== 0) p.diamond(cx + 27 * s, 39, 1.6, 2);
  }
  p.diamond(cx, 65, 1.6, 1.6);
  p.label("PLAYING", cx - 9.3, 70.8, 2.4, 3.26);
  p.label("CARDS", cx + 11.8, 70.8, 2.4, 3.26);
  imprint(p);
}

function edge(p: FoilPlate, panel: "top" | "bottom" | "spine") {
  if (panel === "spine") {
    for (const d of [0, 1.2]) {
      p.line(
        0.42,
        9,
        6 + d * 2,
        14 - d,
        13 + d,
        14 - d,
        77 - d,
        9,
        84 - d * 2,
        4 + d,
        77 - d,
        4 + d,
        13 + d,
        9,
        6 + d * 2,
      );
    }
    p.diamond(9, 45, 2.8, 6, 0.65);
    p.diamond(9, 45, 1, 2);
  } else {
    const lid = panel === "top";
    for (const s of sides) {
      p.line(
        0.42,
        cx + 3 * s,
        7.2,
        cx + 22 * s,
        7.2,
        cx + 24 * s,
        9,
        cx + 22 * s,
        10.8,
        cx + 3 * s,
        10.8,
      );
      if (lid) p.line(0.37, cx, 3, cx + 28 * s, 3, cx + 28 * s, 15, cx, 15);
    }
    p.diamond(cx, 9, 3.4, 2.6, 0.65);
    p.diamond(cx, 9, 1.25, 1, 0.44);
  }
}
type Panel = "front" | "back" | "spine" | "top" | "bottom";

function printPanel(index: number, panel: Panel) {
  const p = new FoilPlate(
    panel === "spine" ? 18 : 65,
    panel === "top" || panel === "bottom" ? 18 : 90,
    panel === "front" ? 10 : 7,
  );
  if (panel === "front") front(p, index);
  else if (panel === "back") back(p, index);
  else edge(p, panel);
  const paper = tuckPaperColors[index],
    foil = gold[index];
  const { width, height, mask } = p;
  const color = new Uint8ClampedArray(width * height * 4),
    finish = new Uint8ClampedArray(color.length);
  let seed = (index + 1) * 8039;
  // A short horizontal correlation gives the board a subtle fibre grain.
  let fibre = 0;
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 4294967296 - 0.5;
      fibre = fibre * 0.66 + noise;
      const grain = 8 * fibre + 14 * noise;
      const a = mask[row * width + col] / 255;
      const k = ((height - 1 - row) * width + col) * 4;
      for (let c = 0; c < 3; c++) {
        const shift = (2 - c) * 8;
        color[k + c] = ((paper >> shift) & 255) * (1 - a) + ((foil >> shift) & 255) * a + grain;
      }
      color[k + 3] = 255;
      // RGB packs height, roughness and foil coverage for the same UVs.
      finish[k] = 60 + 160 * a + grain * 3;
      finish[k + 1] = 204 - 119 * a + grain;
      finish[k + 2] = 145 * a;
      finish[k + 3] = 255;
    }
  }
  function texture(data: Uint8ClampedArray, role: string) {
    const t = new THREE.DataTexture(new Uint8Array(data.buffer), width, height);
    t.name = `tuck-${index}-${panel}-${role}`;
    t.generateMipmaps = true;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
  const map = texture(color, "print");
  map.colorSpace = THREE.SRGBColorSpace;
  const surface = texture(finish, "foil");
  return new THREE.MeshStandardMaterial({
    name: `tuck-${index}-${panel}`,
    map,
    metalness: 1,
    roughness: 1,
    bumpScale: 0.11,
    bumpMap: surface,
    metalnessMap: surface,
    roughnessMap: surface,
  });
}

export function createTuckMaterials(index: number): Record<Panel, THREE.MeshStandardMaterial> {
  return {
    front: printPanel(index, "front"),
    back: printPanel(index, "back"),
    spine: printPanel(index, "spine"),
    top: printPanel(index, "top"),
    bottom: printPanel(index, "bottom"),
  };
}
