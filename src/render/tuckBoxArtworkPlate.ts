// Draw in millimetres from the upper left of the unfolded panel. Rasterise
// locally so the same foil plates work without DOM, font loading or a GPU.
export class FoilPlate {
  readonly width: number;
  readonly height: number;
  readonly mask: Uint8Array;
  readonly density: number;

  constructor(w: number, h: number, pixelsPerMm: number) {
    this.width = w * pixelsPerMm;
    this.height = h * pixelsPerMm;
    this.mask = new Uint8Array(this.width * this.height);
    this.density = pixelsPerMm;
  }

  // Pixel-centre distance to each line segment, with a one-texel AA fringe.
  line(weight: number, ...path: number[]) {
    const { density, width, height, mask } = this;
    const radius = (weight * density + 1) / 2;
    for (let i = 2; i < path.length; i += 2) {
      const x = path[i - 2] * density - 0.5,
        y = path[i - 1] * density - 0.5;
      const u = path[i] * density - 0.5,
        v = path[i + 1] * density - 0.5;
      const dx = u - x,
        dy = v - y;
      const l2 = dx * dx + dy * dy || 1;
      const x0 = Math.max(0, Math.ceil(Math.min(x, u) - radius));
      const x1 = Math.min(width - 1, Math.max(x, u) + radius);
      const y0 = Math.max(0, Math.ceil(Math.min(y, v) - radius));
      const y1 = Math.min(height - 1, Math.max(y, v) + radius);
      for (let row = y0; row <= y1; row++) {
        for (let col = x0; col <= x1; col++) {
          const a = col - x,
            b = row - y;
          const t = Math.min(1, Math.max(0, (a * dx + b * dy) / l2));
          const ex = a - t * dx,
            ey = b - t * dy;
          const dist2 = ex * ex + ey * ey;
          if (dist2 >= radius * radius) continue;
          const k = row * width + col;
          mask[k] = Math.max(mask[k], Math.min(255, 255 * (radius - Math.sqrt(dist2))));
        }
      }
    }
  }

  arc(weight: number, x: number, y: number, r: number, from = 0, to = 360) {
    const path: number[] = [];
    const count = Math.ceil(Math.abs(to - from) / 4);
    for (let j = 0; j <= count; j++) {
      const a = ((from + ((to - from) * j) / count) * Math.PI) / 180;
      path.push(x + r * Math.cos(a), y + r * Math.sin(a));
    }
    this.line(weight, ...path);
  }

  diamond(x: number, y: number, w: number, h: number, weight = 0.44) {
    this.line(weight, x - w, y, x, y - h, x + w, y, x, y + h, x - w, y);
  }

  // Tapered foil strokes for the sun and compass. Horizontal spans inside
  // each triangle are bounded by the thin antialiased perimeter.
  wedge(x: number, y: number, u: number, v: number, w: number, h: number) {
    this.line(0.12, x, y, u, v, w, h, x, y);
    const points = [
      [x, y],
      [u, v],
      [w, h],
    ].sort((a, b) => a[1] - b[1]);
    const [a, b, c] = points;
    const { density: d, width, height } = this;
    for (
      let j = Math.max(0, Math.ceil(a[1] * d - 0.5));
      j < Math.min(height, c[1] * d - 0.5);
      j++
    ) {
      const rowY = (j + 0.5) / d;
      const intercept = (p: number[], q: number[]) =>
        d * (p[0] + ((q[0] - p[0]) * (rowY - p[1])) / (q[1] - p[1]));
      const l = intercept(a, c),
        r = rowY < b[1] ? intercept(a, b) : intercept(b, c);
      this.mask.fill(
        255,
        j * width + Math.max(0, Math.round(Math.min(l, r))),
        j * width + Math.min(width, Math.round(Math.max(l, r))),
      );
    }
  }

  // Bespoke engraved Roman capitals. Thin serifs and bowls are overprinted
  // by heavier vertical stems. All labels share this small, fixed alphabet.
  label(text: string, x: number, y: number, height: number, advance: number) {
    let left = x - (advance * (text.length - 1) + height * 0.78) / 2;
    for (const ch of text) {
      for (const [weight, ...points] of glyphs[ch]) {
        this.line(
          Math.max(0.14, (height * weight) / 10),
          ...points.map((n, i) => (i % 2 ? y : left) + (height * n) / 10),
        );
      }
      left += advance;
    }
  }
}

const stem = [1.65, 1.5, 0.4, 1.5, 9.6];
const foot = [0.85, 0, 10, 3.4, 10];
const bowl = [1, 0, 0, 5, 0, 6.7, 0.7, 7.4, 2.5, 6.7, 4.3, 5, 5.1, 1.5, 5.1];
const glyphs: Record<string, number[][]> = {
  P: [stem, foot, bowl, [1.5, 7, 1.3, 7, 3.6]],
  L: [stem, [0.85, 0, 0, 3.4, 0], [0.9, 0, 10, 7.1, 10, 7.7, 8.2]],
  A: [
    [1, 0.3, 10, 4.1, 0, 7.6, 10],
    [1.6, 4.1, 0.8, 7.4, 9.5],
    [1, 1.6, 6.4, 6.1, 6.4],
    [0.9, -0.6, 10, 1.7, 10],
    [0.9, 5.8, 10, 8.5, 10],
  ],
  Y: [
    [1.5, 0.4, 0.3, 4, 5.5, 4, 9.7],
    [1, 4, 5.5, 7.5, 0],
    [0.9, 2.4, 10, 5.6, 10],
    [0.9, -0.4, 0, 1.8, 0],
    [0.9, 6, 0, 8.5, 0],
  ],
  I: [
    [1.65, 4, 0.4, 4, 9.6],
    [0.9, 2, 0, 6, 0],
    [0.9, 2, 10, 6, 10],
  ],
  N: [
    [1, 1, 10, 1, 0],
    [1.5, 1, 0.2, 7, 9.8],
    [1, 7, 10, 7, 0],
    [0.9, -0.2, 0, 1, 0],
    [0.9, -0.2, 10, 2.3, 10],
    [0.9, 5.8, 0, 8.2, 0],
  ],
  C: [
    [
      1, 7.7, 2.1, 7.5, 0.5, 5.4, 0, 3.1, 0.1, 1.25, 1.5, 0.55, 3.5, 0.55, 6.5, 1.25, 8.5, 3.1, 9.9,
      5.4, 10, 7.7, 8.6,
    ],
    [1.6, 1.3, 2.1, 0.8, 4, 0.8, 6, 1.3, 7.9],
  ],
  D: [
    stem,
    [1, 0, 0, 4.5, 0, 6.6, 1, 7.65, 3.5, 7.65, 6.5, 6.6, 9, 4.5, 10, 0, 10],
    [1.55, 6.6, 1.5, 7.3, 3.5, 7.3, 6.5, 6.6, 8.5],
  ],
  R: [stem, foot, bowl, [1.55, 4.1, 5.1, 7.3, 9.7], [0.9, 7, 10, 8.3, 10]],
  S: [
    [
      1, 6.8, 2, 6.5, 0.7, 4.6, 0, 2.5, 0.1, 1, 1.5, 1, 3.3, 2.3, 4.3, 5.5, 5.7, 6.9, 6.9, 6.9, 8.6,
      5.4, 9.8, 3.2, 10, 1, 9.3, 0.6, 7.6,
    ],
    [1.6, 1.25, 3.35, 6.55, 6.6],
  ],
  "5": [
    [1.5, 2, 0, 7, 0],
    [1, 2, 0, 1.35, 4.5, 4.6, 3.9, 6.4, 4.7, 7, 6.8, 6.1, 9, 4.6, 10, 2.2, 9.8, 0.9, 8.6],
  ],
  "2": [
    [1, 0.9, 2.5, 1.5, 1, 3, 0, 5.2, 0.1, 6.7, 1.3, 6.9, 3.4, 5.8, 5.4, 1, 10, 7.2, 10, 7.6, 8.7],
    [1.65, 1.6, 9.6, 6.8, 9.6],
  ],
  "+": [
    [1.12, 0.5, 5, 7.5, 5],
    [1.12, 4, 1.5, 4, 8.5],
  ],
};
glyphs.G = [...glyphs.C, [1.4, 7, 5.5, 7, 9], [0.95, 4.8, 5.5, 8.5, 5.5]];
