import * as THREE from 'three';

type Point = readonly [x: number, y: number];
type Color = readonly [red: number, green: number, blue: number];

// Artwork coordinates read from the front edge of the board, with the paper
// proportioned to its physical 2520 × 2920 mm surface.
const WIDTH = 840;
const HEIGHT = 974;
const PIXELS_PER_UNIT = 2;
const PAPER: Color = [242, 237, 225];
const INK: Color = [43, 48, 49];
const BLUEPRINT: Color = [91, 108, 111];
const GRID: Color = [155, 151, 139];
const GLASS: Color = [221, 226, 218];
const TIMBER: Color = [222, 207, 182];
const SECTION_FILL: Color = [233, 224, 207];

const FONT: Readonly<Record<string, string>> = {
  A: '0E111F11111111', B: '1E111E1111111E', C: '0F10101010100F',
  D: '1E11111111111E', E: '1F101E1010101F', F: '1F101E10101010',
  G: '0F10101311110F', H: '1111111F111111', I: '1F04040404041F',
  J: '0702020202120C', K: '11121418141211', L: '1010101010101F',
  M: '111B1515111111', N: '11191515131311', O: '0E11111111110E',
  P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211',
  S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E',
  V: '11111111110A04', W: '11111115151B11', X: '11110A040A1111',
  Y: '11110A04040404', Z: '1F01020408101F',
  0: '0E11131519110E', 1: '040C040404040E', 2: '0E11010204081F',
  3: '1E01010601011E', 4: '02060A121F0202', 5: '1F10101E01011E',
  6: '0E10101E11110E', 7: '1F010204080808', 8: '0E11110E11110E',
  9: '0E11110F01010E', '.': '00000000000004', ':': '00040000040000',
  '/': '01010204081010', '-': '0000001F000000', '+': '0004041F040400',
};

class SheetRaster {
  readonly pixelWidth = WIDTH * PIXELS_PER_UNIT;
  readonly pixelHeight = HEIGHT * PIXELS_PER_UNIT;
  readonly bytes = new Uint8Array(this.pixelWidth * this.pixelHeight * 4);

  constructor() {
    for (let y = 0; y < this.pixelHeight; y++) {
      for (let x = 0; x < this.pixelWidth; x++) {
        const grain = ((Math.imul(x + 67, 1877) ^ Math.imul(y + 29, 25447)) & 15) / 5 - 1.5;
        const fiber = Math.sin(y * 0.39 + Math.sin(x * 0.012) * 1.6) * 0.65;
        this.pixel(x, y, [PAPER[0] + grain + fiber, PAPER[1] + grain + fiber, PAPER[2] + grain + fiber]);
      }
    }
  }

  private pixel(x: number, y: number, color: Color, opacity = 1) {
    if (x < 0 || y < 0 || x >= this.pixelWidth || y >= this.pixelHeight) return;
    // The upper face UV increases toward camera-left and decreases toward the
    // far edge. Reverse X in storage so the drawing reads from the near edge.
    const index = (y * this.pixelWidth + this.pixelWidth - 1 - x) * 4;
    this.bytes[index] += (color[0] - this.bytes[index]) * opacity;
    this.bytes[index + 1] += (color[1] - this.bytes[index + 1]) * opacity;
    this.bytes[index + 2] += (color[2] - this.bytes[index + 2]) * opacity;
    this.bytes[index + 3] = 255;
  }

  fill(x: number, y: number, width: number, height: number, color: Color) {
    for (let py = Math.round(y * PIXELS_PER_UNIT); py < Math.round((y + height) * PIXELS_PER_UNIT); py++) {
      for (let px = Math.round(x * PIXELS_PER_UNIT); px < Math.round((x + width) * PIXELS_PER_UNIT); px++) {
        this.pixel(px, py, color);
      }
    }
  }

  line(from: Point, to: Point, width = 1.25, color = INK) {
    const x0 = from[0] * PIXELS_PER_UNIT;
    const y0 = from[1] * PIXELS_PER_UNIT;
    const x1 = to[0] * PIXELS_PER_UNIT;
    const y1 = to[1] * PIXELS_PER_UNIT;
    const radius = width * PIXELS_PER_UNIT / 2;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const lengthSquared = dx * dx + dy * dy;
    const pad = radius + 1;
    for (let y = Math.floor(Math.min(y0, y1) - pad); y < Math.ceil(Math.max(y0, y1) + pad); y++) {
      for (let x = Math.floor(Math.min(x0, x1) - pad); x < Math.ceil(Math.max(x0, x1) + pad); x++) {
        const projection = lengthSquared
          ? Math.max(0, Math.min(1, ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / lengthSquared))
          : 0;
        const distance = Math.hypot(x + 0.5 - x0 - projection * dx, y + 0.5 - y0 - projection * dy);
        const opacity = Math.min(1, radius + 0.5 - distance);
        if (opacity > 0) this.pixel(x, y, color, opacity);
      }
    }
  }

  path(points: readonly Point[], width = 1.25, color = INK) {
    for (let i = 1; i < points.length; i++) this.line(points[i - 1], points[i], width, color);
  }

  outline(points: readonly Point[], width = 1.25, color = INK) {
    this.path([...points, points[0]], width, color);
  }

  rect(x: number, y: number, width: number, height: number, weight = 1.25, color = INK) {
    this.outline([[x, y], [x + width, y], [x + width, y + height], [x, y + height]], weight, color);
  }

  arc(x: number, y: number, radius: number, start: number, end: number, weight = 1.3, color = INK) {
    const segments = Math.max(4, Math.ceil(Math.abs(end - start) * radius / 5));
    const points: Point[] = [];
    for (let i = 0; i <= segments; i++) {
      const angle = start + (end - start) * i / segments;
      points.push([x + Math.cos(angle) * radius, y + Math.sin(angle) * radius]);
    }
    this.path(points, weight, color);
  }

  text(value: string, x: number, y: number, size = 1.05, color = INK) {
    for (const [index, character] of [...value].entries()) {
      const glyph = FONT[character];
      if (!glyph) continue;
      for (let row = 0; row < 7; row++) {
        const bits = Number.parseInt(glyph.slice(row * 2, row * 2 + 2), 16);
        for (let column = 0; column < 5; column++) {
          if (bits & (16 >> column)) this.fill(x + (index * 6 + column) * size, y + row * size, size, size, color);
        }
      }
    }
  }
}

function panelLabel(sheet: SheetRaster, number: string, title: string, scale: string, x: number, y: number, width: number) {
  sheet.line([x, y], [x + width, y], 1.1, BLUEPRINT);
  sheet.text(number, x, y + 8, 1.6, BLUEPRINT);
  sheet.text(title, x + 24, y + 8, 1.35);
  sheet.text(scale, x + width - scale.length * 6, y + 10, 1, BLUEPRINT);
}

function horizontalDimensions(sheet: SheetRaster, axes: readonly number[], y: number, dimensions: readonly string[]) {
  sheet.line([axes[0] - 7, y], [axes[axes.length - 1] + 7, y], 1.15, BLUEPRINT);
  for (const [index, x] of axes.entries()) {
    sheet.line([x, y - 9], [x, y + 12], 1.1, GRID);
    sheet.line([x - 3, y + 4], [x + 3, y - 4], 1.8, BLUEPRINT);
    const label = dimensions[index];
    if (label) sheet.text(label, (x + axes[index + 1]) / 2 - label.length * 3, y - 11, 1, BLUEPRINT);
  }
}

function verticalDimensions(sheet: SheetRaster, x: number, entries: readonly (readonly [number, string])[]) {
  sheet.line([x, entries[0][0] - 5], [x, entries[entries.length - 1][0] + 5], 1, GRID);
  for (const [y, label] of entries) {
    sheet.line([x - 11, y], [x + 9, y], 1, BLUEPRINT);
    sheet.line([x - 3, y + 4], [x + 3, y - 4], 1.7, BLUEPRINT);
    sheet.text(label, x + 10, y - 8, 0.95, BLUEPRINT);
  }
}

function treePlan(sheet: SheetRaster, x: number, y: number, radius: number) {
  const canopy: Point[] = [];
  for (let i = 0; i < 24; i++) {
    const angle = Math.PI * 2 * i / 24;
    const spread = radius * (0.89 + 0.12 * Math.sin(i * 2.8 + x));
    canopy.push([x + Math.cos(angle) * spread, y + Math.sin(angle) * spread]);
  }
  sheet.outline(canopy, 1.1, BLUEPRINT);
  for (let i = 0; i < canopy.length; i += 3) {
    const [outerX, outerY] = canopy[i];
    sheet.line([x, y], [x + (outerX - x) * 0.72, y + (outerY - y) * 0.72], 0.8, GRID);
  }
  sheet.arc(x, y, radius * 0.56, 0, Math.PI * 2, 0.8, GRID);
  sheet.fill(x - 1.4, y - 1.4, 2.8, 2.8, INK);
}

function planDoor(sheet: SheetRaster, x: number, y: number, size: number, direction: 1 | -1) {
  sheet.line([x, y], [x, y - size], 1.8);
  sheet.arc(x, y, size, -Math.PI / 2, direction > 0 ? 0 : -Math.PI, 1.1, BLUEPRINT);
}

function planTable(sheet: SheetRaster, x: number, y: number, width: number, height: number, seats: number) {
  sheet.rect(x, y, width, height, 1.4, BLUEPRINT);
  for (let index = 0; index < seats; index++) {
    const chair = x + width * (index + 0.5) / seats - 4;
    sheet.rect(chair, y - 9, 8, 6, 1.1, BLUEPRINT);
    sheet.rect(chair, y + height + 3, 8, 6, 1.1, BLUEPRINT);
  }
}

function drawPlan(sheet: SheetRaster) {
  const axes = [67, 139, 209, 285, 364];
  for (const [index, x] of axes.entries()) {
    sheet.arc(x, 115, 8.5, 0, Math.PI * 2, 1.2, BLUEPRINT);
    sheet.text(String.fromCharCode(65 + index), x - 2.5, 112, 1, BLUEPRINT);
    sheet.line([x, 124], [x, 579], 1, GRID);
  }
  const rows = [161, 228, 320, 416, 502, 553];
  for (const [index, y] of rows.entries()) {
    sheet.arc(45, y, 8, 0, Math.PI * 2, 1.2, BLUEPRINT);
    sheet.text(String(index + 1), 42.5, y - 3.5, 1, BLUEPRINT);
    sheet.line([53, y], [379, y], 0.9, GRID);
  }
  horizontalDimensions(sheet, axes, 140, ['6000', '6000', '6400', '6600']);
  horizontalDimensions(sheet, axes, 576, ['6000', '6000', '6400', '6600']);

  // Courtyard is open through the middle. The gallery spans the long glazed
  // facade at the bottom of the plan, behind the continuous colonnade.
  sheet.fill(66, 161, 298, 392, SECTION_FILL);
  sheet.fill(139, 228, 146, 188, PAPER);
  sheet.outline([[67, 161], [364, 161], [364, 553], [285, 553], [285, 544], [67, 544]], 3.6);
  sheet.outline([[73, 167], [358, 167], [358, 547], [291, 547], [291, 538], [73, 538]], 1.35);
  sheet.path([[139, 254], [139, 228], [285, 228], [285, 416], [237, 416]], 3.3);
  sheet.path([[212, 416], [139, 416], [139, 280]], 3.3);
  planDoor(sheet, 212, 416, 25, 1);
  sheet.line([139, 280], [165, 280], 1.8);
  sheet.arc(139, 280, 26, -Math.PI / 2, 0, 1.1, BLUEPRINT);
  sheet.rect(146, 235, 132, 173, 1.15, BLUEPRINT);
  sheet.path([[151, 392], [157, 359], [180, 340], [188, 300], [170, 259]], 2, GRID);
  sheet.path([[158, 392], [164, 363], [188, 343], [195, 298], [179, 257]], 1.15, GRID);
  treePlan(sheet, 174, 278, 17);
  treePlan(sheet, 250, 266, 21);
  treePlan(sheet, 248, 355, 25);
  treePlan(sheet, 170, 377, 15);
  sheet.text('COURT', 194, 323, 1.15, BLUEPRINT);

  sheet.path([[67, 321], [109, 321], [109, 354], [139, 354]], 2.8);
  sheet.path([[285, 320], [305, 320]], 2.8);
  sheet.path([[327, 320], [364, 320]], 2.8);
  planDoor(sheet, 305, 320, 22, 1);
  sheet.path([[285, 416], [315, 416]], 2.8);
  sheet.path([[338, 416], [364, 416]], 2.8);
  planDoor(sheet, 338, 416, 23, -1);

  sheet.rect(291, 248, 55, 61, 1.9);
  sheet.line([318.5, 248], [318.5, 302], 1.4);
  for (let y = 254; y <= 302; y += 6) sheet.line([291, y], [346, y], 1.25, BLUEPRINT);
  sheet.path([[299, 262], [299, 296], [334, 296], [334, 255]], 1.5);
  sheet.path([[330, 260], [334, 254], [338, 260]], 1.45);
  sheet.text('UP', 322, 232, 1.05, BLUEPRINT);

  planTable(sheet, 91, 190, 38, 16, 2);
  planTable(sheet, 151, 188, 42, 16, 2);
  planTable(sheet, 221, 188, 42, 16, 2);
  planTable(sheet, 296, 190, 44, 16, 2);
  sheet.rect(82, 246, 33, 50, 1.6, BLUEPRINT);
  sheet.rect(83, 369, 38, 31, 1.6, BLUEPRINT);
  planTable(sheet, 302, 348, 38, 17, 2);
  for (const x of [111, 173, 234, 301]) {
    sheet.rect(x, 449, 37, 31, 1.6, BLUEPRINT);
    sheet.rect(x + 5, 454, 27, 21, 0.9, GRID);
  }
  sheet.text('MODEL GALLERY', 166, 428, 1.15, BLUEPRINT);

  sheet.fill(74, 501, 283, 6, GLASS);
  sheet.line([74, 501], [357, 501], 2.65);
  sheet.line([74, 507], [357, 507], 1.3);
  for (let x = 80; x <= 358; x += 15) sheet.line([x, 500], [x, 508], 1.45);
  for (const x of axes) {
    for (const y of [167, 228, 416, 502, 538]) {
      if (y === 228 && x === 209) continue;
      sheet.fill(x - 3.6, y - 3.6, 7.2, 7.2, INK);
    }
  }
  for (let y = 518; y < 536; y += 5) sheet.line([76, y], [354, y], 0.65, GRID);
  panelLabel(sheet, '01', 'GROUND FLOOR PLAN', '1:100', 37, 603, 344);
}

function treeElevation(sheet: SheetRaster, x: number, y: number, height: number) {
  sheet.path([[x - 2, y], [x + 1, y - height * 0.61], [x - 2, y - height]], 1.8, BLUEPRINT);
  for (let i = 0; i < 16; i++) {
    const angle = i * 2.4;
    const spread = Math.sin(angle) * height * (0.11 + (i % 4) * 0.027);
    const tipY = y - height * (0.55 + (i % 7) * 0.063);
    const tipX = x + spread;
    sheet.path([[x, tipY + height * 0.23], [x + spread * 0.68, tipY + 4], [tipX, tipY]], 1.1, BLUEPRINT);
    sheet.arc(tipX, tipY, 2 + i % 4, 0, Math.PI * 1.7, 0.9, GRID);
  }
}

function glazedElevation(sheet: SheetRaster, x: number, y: number, width: number, height: number, bays: number) {
  sheet.fill(x, y, width, height, GLASS);
  sheet.rect(x, y, width, height, 2.2);
  const bay = width / bays;
  sheet.line([x, y + height * 0.37], [x + width, y + height * 0.37], 1.05, BLUEPRINT);
  for (let i = 0; i < bays; i++) {
    const left = x + i * bay;
    sheet.line([left + 2.6, y], [left + 2.6, y + height], 1.3, BLUEPRINT);
    sheet.line([left + bay * 0.44, y + height * 0.71], [left + bay * 0.71, y + height * 0.58], 0.8, GRID);
    if (i % 3 === 0) sheet.line([left, y], [left, y + height], 2.6);
  }
}

function drawElevation(sheet: SheetRaster) {
  const ground = 304;
  const axis = [481, 536, 592, 648, 704, 757];
  for (const x of axis) sheet.line([x, 126], [x, ground + 11], 0.9, GRID);
  sheet.path([[412, 306], [463, 304], [728, 304], [798, 307]], 2.4);
  sheet.line([470, 310], [771, 310], 1.5, BLUEPRINT);
  treeElevation(sheet, 440, 304, 79);
  treeElevation(sheet, 418, 306, 51);

  glazedElevation(sheet, 481, 249, 276, 55, 15);
  sheet.fill(474, 242, 290, 8, TIMBER);
  sheet.rect(474, 242, 290, 8, 2.65);
  for (const x of axis) sheet.line([x - 4, 250], [x - 4, 304], 3.2);
  sheet.fill(528, 171, 217, 71, TIMBER);
  sheet.rect(528, 171, 217, 71, 2.6);
  for (let x = 534; x < 742; x += 7) sheet.line([x, 172], [x, 242], 1, BLUEPRINT);
  glazedElevation(sheet, 554, 191, 159, 38, 10);
  sheet.fill(521, 162, 233, 9, TIMBER);
  sheet.rect(521, 162, 233, 9, 2.9);
  sheet.line([529, 157], [746, 157], 1.25, BLUEPRINT);
  verticalDimensions(sheet, 768, [[162, '+7.80'], [249, '+3.90'], [304, '+0.00']]);
  panelLabel(sheet, '02', 'SOUTH ELEVATION', '1:100', 407, 331, 397);
}

function hatching(sheet: SheetRaster, x: number, y: number, width: number, height: number, spacing = 7) {
  for (let offset = -height; offset < width; offset += spacing) {
    const start = Math.max(0, -offset);
    const end = Math.min(height, width - offset);
    sheet.line([x + offset + start, y + height - start], [x + offset + end, y + height - end], 0.9, BLUEPRINT);
  }
}

function drawSection(sheet: SheetRaster) {
  const bottom = 563;
  for (const x of [455, 512, 570, 627, 686, 747]) sheet.line([x, 399], [x, 594], 0.95, GRID);
  sheet.fill(423, bottom + 1, 352, 16, SECTION_FILL);
  hatching(sheet, 423, bottom + 1, 352, 16, 5.5);
  sheet.line([414, bottom], [800, bottom], 2.3);
  treeElevation(sheet, 436, bottom, 89);

  // Heavy edges indicate members cut by the section plane.
  sheet.fill(455, 432, 257, 8, TIMBER);
  sheet.rect(455, 432, 257, 8, 3);
  sheet.line([462, 425], [705, 425], 1.5, BLUEPRINT);
  for (const [x, top] of [[467, 440], [525, 440], [686, 440], [711, 510]]) {
    sheet.fill(x, top, 7, bottom - top, TIMBER);
    sheet.rect(x, top, 7, bottom - top, 2.4);
    sheet.rect(x - 6, bottom, 19, 9, 1.5);
  }

  glazedElevation(sheet, 480, 452, 39, 54, 3);
  glazedElevation(sheet, 639, 452, 41, 54, 3);
  glazedElevation(sheet, 477, 521, 40, 42, 3);
  glazedElevation(sheet, 728, 520, 23, 43, 2);
  for (const [x, width] of [[455, 79], [621, 139]]) {
    sheet.fill(x, 506, width, 9, TIMBER);
    sheet.rect(x, 506, width, 9, 2.75);
    hatching(sheet, x, 506, width, 9);
  }

  const stair: Point[] = [[536, bottom]];
  for (let i = 0; i < 13; i++) {
    stair.push([536 + i * 7.1, bottom - (i + 1) * 4.35], [536 + (i + 1) * 7.1, bottom - (i + 1) * 4.35]);
  }
  sheet.path(stair, 2.25);
  sheet.path([[536, bottom], [628, 514], [628, 506]], 1.6, BLUEPRINT);
  sheet.path([[536, 543], [626, 485], [628, 506]], 1.3, BLUEPRINT);
  for (let i = 0; i < 7; i++) sheet.line([537 + i * 14.7, 543 - i * 9.35], [537 + i * 14.7, 558 - i * 9.35], 1, BLUEPRINT);
  sheet.text('DOUBLE HEIGHT', 541, 465, 1, BLUEPRINT);
  sheet.line([575, 477], [575, 503], 0.9, GRID);
  verticalDimensions(sheet, 768, [[432, '+7.80'], [506, '+3.90'], [563, '+0.00']]);
  horizontalDimensions(sheet, [455, 525, 624, 688, 753], 591, ['6000', '8600', '5600', '5600']);
  panelLabel(sheet, '03', 'SECTION A-A', '1:100', 407, 612, 397);
}

function drawSite(sheet: SheetRaster) {
  const left = 38;
  const top = 675;
  const width = 337;
  const height = 244;
  sheet.rect(left, top, width, height, 1.3, BLUEPRINT);

  // The contour field is composed across the complete site panel before
  // inserting the building footprint and tree survey symbols.
  for (let i = 0; i < 17; i++) {
    const contour: Point[] = [];
    for (let x = left + 3; x <= left + width - 3; x += 6) {
      const rise = (x - left) * 0.42 - Math.sin((x + i * 5) / 43) * 19 - Math.cos((x - i * 4) / 77) * 14;
      const y = top + 5 + i * 16 + rise - 82;
      if (y > top + 3 && y < top + height - 3) contour.push([x, y]);
    }
    sheet.path(contour, i % 4 === 0 ? 1.5 : 0.95, i % 4 === 0 ? BLUEPRINT : GRID);
  }

  for (const [x, y, radius] of [
    [64, 710, 17], [102, 745, 16], [83, 859, 22], [115, 886, 17], [142, 873, 13],
    [194, 893, 13], [243, 879, 17], [277, 853, 20], [295, 756, 25], [333, 733, 17],
    [342, 808, 19], [303, 698, 12], [99, 807, 12], [252, 707, 15],
  ]) treePlan(sheet, x, y, radius);

  const origin: Point = [104, 785];
  const site: (x: number, y: number) => Point = (x, y) => [origin[0] + x + 0.6 * y, origin[1] - 0.46 * x + y];
  const courtyard = [site(34, 35), site(104, 35), site(104, 77), site(34, 77)];
  const perimeter = [site(19, 18), site(120, 18), site(120, 102), site(19, 102)];
  sheet.outline([site(4, 5), site(133, 5), site(133, 116), site(4, 116)], 1.4, BLUEPRINT);
  for (let y = 18; y < 102; y += 2.1) sheet.line(site(19, y), site(120, y), 2.4, SECTION_FILL);
  sheet.outline(perimeter, 3.6);
  sheet.outline(courtyard, 2.1);
  treePlan(sheet, 203, 803, 12);
  sheet.path([site(19, 89), site(120, 89)], 1.8);
  for (let x = 28; x <= 113; x += 12) sheet.line(site(x, 89), site(x, 102), 1.5, BLUEPRINT);
  sheet.path([site(1, 123), site(137, 123), site(153, 94)], 2, BLUEPRINT);

  sheet.fill(322, 865, 34, 42, PAPER);
  sheet.arc(339, 886, 12.5, 0, Math.PI * 2, 1.3);
  sheet.path([[334, 889], [340, 875], [345, 891], [339, 887], [334, 889]], 1.45);
  sheet.text('N', 336, 864, 1.25);
  panelLabel(sheet, '04', 'SITE / CONTOURS', '1:500', 38, 929, 337);
}

function drawAxonometric(sheet: SheetRaster) {
  const project = (x: number, depth: number, height: number): Point => [
    412 + x + depth * 0.64,
    837 + x * 0.37 - depth * 0.63 - height,
  ];
  const face = (vertices: readonly (readonly [number, number, number])[], lineWidth: number, color = INK) =>
    sheet.outline(vertices.map(([x, depth, height]) => project(x, depth, height)), lineWidth, color);
  face([[-9, -12, 0], [128, -12, 0], [128, 110, 0], [-9, 110, 0]], 1.4, BLUEPRINT);
  face([[0, 0, 0], [115, 0, 0], [115, 91, 0], [0, 91, 0]], 2.1);
  face([[0, 0, 3], [115, 0, 3], [115, 91, 3], [0, 91, 3]], 1.45);
  face([[0, 0, 34], [115, 0, 34], [115, 91, 34], [0, 91, 34]], 2.45);
  face([[42, 25, 39], [109, 25, 39], [109, 86, 39], [42, 86, 39]], 1.6);
  face([[42, 25, 80], [109, 25, 80], [109, 86, 80], [42, 86, 80]], 2.75);
  face([[46, 30, 84], [105, 30, 84], [105, 81, 84], [46, 81, 84]], 1.25, BLUEPRINT);
  face([[17, 19, 35], [39, 19, 35], [39, 77, 35], [17, 77, 35]], 1.4, BLUEPRINT);
  for (let x = 0; x <= 115; x += 11.5) sheet.line(project(x, 0, 3), project(x, 0, 34), x % 23 === 0 ? 2.2 : 1.2);
  for (let depth = 0; depth <= 91; depth += 13) sheet.line(project(115, depth, 3), project(115, depth, 34), 1.25, BLUEPRINT);
  for (let x = 42; x <= 109; x += 6.7) sheet.line(project(x, 25, 39), project(x, 25, 80), 1.4);
  for (let depth = 25; depth <= 86; depth += 6.1) sheet.line(project(109, depth, 39), project(109, depth, 80), 1.4);
  for (let x = 48; x <= 104; x += 8) sheet.line(project(x, 31, 84), project(x, 80, 84), 0.85, GRID);
  sheet.line(project(0, 0, 37), project(115, 0, 37), 1.6, BLUEPRINT);
  sheet.line(project(115, 0, 37), project(115, 91, 37), 1.6, BLUEPRINT);
  panelLabel(sheet, '05', 'PAVILION STUDY', '', 398, 929, 198);
}

function drawAssembly(sheet: SheetRaster) {
  const left = 635;
  const top = 673;
  const bottom = 798;
  sheet.fill(left, top, 168, bottom - top, SECTION_FILL);
  sheet.rect(left, top, 168, bottom - top, 1.15, BLUEPRINT);
  sheet.text('06  EAVE / FRAME', 646, 683, 1.05, BLUEPRINT);

  sheet.rect(653, 706, 87, 6, 1.7);
  sheet.rect(658, 713, 78, 9, 1.4);
  hatching(sheet, 658, 713, 78, 9, 5);
  sheet.rect(674, 723, 42, 14, 2.25);
  hatching(sheet, 674, 723, 42, 14, 5);
  sheet.rect(688, 738, 12, 47, 2.3);
  hatching(sheet, 688, 738, 12, 47, 5);
  sheet.rect(683, 768, 8, 17, 1.1);
  sheet.fill(673, 740, 3, 42, GLASS);
  sheet.line([673, 739], [673, 783], 1.35);
  sheet.line([677, 739], [677, 783], 0.9, BLUEPRINT);
  sheet.path([[679, 736], [667, 736], [667, 781], [680, 781]], 1.4);

  const notes = [
    { from: [727, 709], to: [751, 703], label: 'FLASHING' },
    { from: [714, 730], to: [751, 728], label: 'GLULAM' },
    { from: [699, 753], to: [751, 751], label: 'POST' },
    { from: [677, 777], to: [751, 776], label: 'GLAZING' },
  ] as const;
  for (const { from, to, label } of notes) {
    sheet.path([from, [to[0] - 12, to[1]], to], 1, BLUEPRINT);
    sheet.text(label, to[0] + 3, to[1] - 3, 0.85);
  }
}

function drawTitleBlock(sheet: SheetRaster) {
  const left = 609;
  const width = 194;
  const top = 816;
  sheet.rect(left, top, width, 129, 1.4, BLUEPRINT);
  sheet.fill(left + 1, top + 1, width - 2, 13, SECTION_FILL);
  sheet.text('TIMBER FRAME STUDY', left + 8, top + 4, 1.2, BLUEPRINT);
  sheet.text('COURTYARD', left + 8, top + 23, 1.95);
  sheet.text('PAVILION', left + 8, top + 41, 1.95);
  for (const y of [880, 902, 922]) sheet.line([left, y], [left + width, y], 1.05, BLUEPRINT);
  sheet.line([753, 880], [753, 945], 1.1, BLUEPRINT);
  const details = [
    ['ARCHITECTURAL STUDIES', 'A-01'],
    ['DESIGN DEVELOPMENT', 'REV 02'],
    ['DRAWN IN MILLIMETRES', 'VARIES'],
  ];
  for (const [index, [label, code]] of details.entries()) {
    const y = 888 + index * 20;
    sheet.text(label, left + 7, y, 0.91, BLUEPRINT);
    sheet.text(code, 759, y - 1, 1.1, index === 0 ? INK : BLUEPRINT);
  }
}

function drawSheet(): SheetRaster {
  const sheet = new SheetRaster();
  sheet.rect(6, 7, 828, 959, 1.25, BLUEPRINT);
  sheet.rect(14, 15, 812, 943, 0.9, GRID);
  for (const x of [3, WIDTH / 2, WIDTH - 3]) {
    for (const y of [3, HEIGHT - 3]) {
      const inside = y < HEIGHT / 2 ? 1 : -1;
      sheet.line([x - 4, y], [x + 4, y], 1.4, BLUEPRINT);
      sheet.line([x, y - inside * 2], [x, y + inside * 12], 1.2, BLUEPRINT);
      sheet.line([x - 3, y + inside * 7], [x + 3, y + inside * 7], 0.9, GRID);
    }
  }
  // Index ticks remain visible beside the clips and raised calibration detail.
  for (let x = 28; x < 826; x += 36) {
    sheet.line([x, 7], [x, 14], 1.1, BLUEPRINT);
    sheet.line([x, 958], [x, 966], 1.1, BLUEPRINT);
  }
  for (let y = 32; y < 950; y += 38) {
    sheet.line([6, y], [14, y], 1.1, BLUEPRINT);
    sheet.line([826, y], [834, y], 1.1, BLUEPRINT);
  }
  sheet.line([37, 77], [804, 77], 1.15, BLUEPRINT);
  sheet.text('COURTYARD PAVILION', 38, 40, 2.35);
  sheet.text('STUDIO AND MODEL GALLERY', 38, 62, 1.12, BLUEPRINT);
  sheet.text('TIMBER CONSTRUCTION', 666, 45, 1.08, BLUEPRINT);
  sheet.text('DRAWING SET  A-01', 689, 61, 1, BLUEPRINT);
  drawPlan(sheet);
  drawElevation(sheet);
  drawSection(sheet);
  drawSite(sheet);
  drawAxonometric(sheet);
  drawAssembly(sheet);
  drawTitleBlock(sheet);
  return sheet;
}

let raster: SheetRaster | undefined;

export function createDraftingSheetTexture(): THREE.DataTexture {
  raster ??= drawSheet();
  // Only immutable CPU bytes are reused. Each scene instance owns and disposes
  // its own Three.js texture, including its GPU upload.
  const texture = new THREE.DataTexture(raster.bytes, raster.pixelWidth, raster.pixelHeight);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
