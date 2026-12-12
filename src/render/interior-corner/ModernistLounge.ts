import * as THREE from "three";
import { toWorld } from "../rttUtils";
import {
  modernistBox,
  modernistGroup,
  modernistLathe,
  modernistLayoutMm,
  modernistMesh,
  modernistStrut,
  type ModernistPalette,
} from "./ModernistParts";
import { mapModernistTimberGrain } from "./ModernistSurfaces";

// Anchor the grain in assembly space so adjacent cushion panels share a
// continuous leather scale across the reveals.
function mapCushionLeather(mesh: THREE.Mesh) {
  const { position, uv } = mesh.geometry.attributes;
  const tileU = toWorld(255);
  const tileV = toWorld(285);
  for (const [face, { start, count }] of mesh.geometry.groups.entries()) {
    const longSide = face < 2;
    const horizontal = face === 2 || face === 3;
    for (let index = start; index < start + count; index += 1) {
      const x = position.getX(index) + mesh.position.x;
      const y = position.getY(index) + mesh.position.y;
      const z = position.getZ(index) + mesh.position.z;
      uv.setXY(index, (longSide ? z : x) / tileU, (horizontal ? z : y) / tileV);
    }
  }
  uv.needsUpdate = true;
}

function addDaybed(root: THREE.Group, floorY: number, materials: ModernistPalette) {
  const { x, z, width, depth, seatHeight, cushionWidthInset, cushionDepthInset,
    quiltRows, quiltGap, quiltOuterInset, quiltCorner, bolsterRadius, bolsterEndOffset } = modernistLayoutMm.daybed;
  const bed = modernistGroup(root, "daybed", [x, floorY, z]);
  const frameEndZ = depth / 2 - 153;
  const railTop = 325;
  const railBottom = 277;
  const railCenter = (railTop + railBottom) / 2;
  const legX = width / 2 - 81;

  for (const [end, endZ] of [["front", -frameEndZ], ["back", frameEndZ]] as const) {
    const support = modernistGroup(bed, `daybed-support-${end}`, [0, 0, endZ]);
    for (const [side, footX] of [["left", -legX], ["right", legX]] as const) {
      modernistStrut(support, `daybed-foot-${end}-${side}`, [footX, 0, 0],
        [footX, 34, 0], 13, 14, materials.umber);
      modernistStrut(support, `daybed-leg-${end}-${side}`, [footX, 34, 0],
        [footX, railBottom + 5, 0], 14, 25, materials.walnut);
    }
    const crossRail = modernistBox(support, `daybed-cross-rail-${end}`, [width - 82, railTop - railBottom, 48],
      [0, railCenter, 0], materials.walnut, 5);
    mapModernistTimberGrain(crossRail.geometry, "x");
  }

  for (const [side, railX] of [["left", -legX], ["right", legX]] as const) {
    const longRail = modernistBox(bed, `daybed-long-rail-${side}`, [48, railTop - railBottom, frameEndZ * 2 - 44],
      [railX, railCenter, 0], materials.walnut, 5);
    mapModernistTimberGrain(longRail.geometry, "z");
  }

  const platformTop = 355;
  const platform = modernistBox(bed, "daybed-platform", [width, platformTop - railTop, depth],
    [0, (railTop + platformTop) / 2, 0], materials.walnut, 8);
  mapModernistTimberGrain(platform.geometry, "z");

  const cushionWidth = width - cushionWidthInset;
  const cushionDepth = depth - cushionDepthInset;
  const quiltHeight = 32;
  const cushionTop = seatHeight - quiltHeight + 12;
  const mattress = modernistBox(bed, "daybed-seat", [cushionWidth, cushionTop - platformTop, cushionDepth],
    [0, (platformTop + cushionTop) / 2, 0], materials.leather, 23);
  mapCushionLeather(mattress);

  // Crowned panels share a continuous mattress beneath their stitched reveals.
  const rowPitch = (cushionDepth - quiltOuterInset) / quiltRows;
  const columnPitch = (cushionWidth - quiltOuterInset) / 2;
  for (let row = 0; row < quiltRows; row += 1) {
    const panelZ = (row - (quiltRows - 1) / 2) * rowPitch;
    for (const [side, panelX] of [["left", -columnPitch / 2], ["right", columnPitch / 2]] as const) {
      const quilt = modernistBox(bed, `daybed-quilt-${side}-${row}`, [columnPitch - quiltGap, quiltHeight, rowPitch - quiltGap],
        [panelX, seatHeight - quiltHeight / 2, panelZ], materials.leather, quiltCorner);
      mapCushionLeather(quilt);
    }
  }

  const seam = new THREE.MeshStandardMaterial({ color: "#593b2f", roughness: 0.9 });
  const bolsterZ = depth / 2 - bolsterEndOffset;
  const bolsterY = seatHeight + bolsterRadius;
  const halfLength = 331;
  const bolster = modernistMesh(bed, "daybed-bolster", modernistLathe([
    [0, -halfLength], [81, -halfLength], [97, -halfLength + 4],
    [104, -halfLength + 12], [bolsterRadius, -halfLength + 28],
    [bolsterRadius, halfLength - 28], [104, halfLength - 12],
    [97, halfLength - 4], [81, halfLength], [0, halfLength],
  ], 48), materials.leather, [0, bolsterY, bolsterZ]);
  const bolsterUv = bolster.geometry.getAttribute("uv");
  for (let index = 0; index < bolsterUv.count; index += 1) {
    bolsterUv.setXY(index, bolsterUv.getX(index) * 3, bolsterUv.getY(index) * 2.32);
  }
  bolster.rotation.z = Math.PI / 2;

  const piping = new THREE.TorusGeometry(toWorld(99), toWorld(2), 6, 48);
  for (const [side, seamX] of [["left", -halfLength + 6], ["right", halfLength - 6]] as const) {
    const stitch = modernistMesh(bed, `daybed-bolster-welt-${side}`, piping, seam, [seamX, bolsterY, bolsterZ]);
    stitch.rotation.y = Math.PI / 2;
  }
}

function rugOutline(widthMm: number, depthMm: number, cornerMm: number) {
  const x = toWorld(widthMm / 2);
  const y = toWorld(depthMm / 2);
  const r = toWorld(cornerMm);
  const outline = new THREE.Shape();
  outline.moveTo(-x + r, -y);
  outline.lineTo(x - r, -y);
  outline.quadraticCurveTo(x, -y, x, -y + r);
  outline.lineTo(x, y - r);
  outline.quadraticCurveTo(x, y, x - r, y);
  outline.lineTo(-x + r, y);
  outline.quadraticCurveTo(-x, y, -x, y - r);
  outline.lineTo(-x, -y + r);
  outline.quadraticCurveTo(-x, -y, -x + r, -y);
  outline.closePath();
  return outline;
}

function addRug(root: THREE.Group, floorY: number, materials: ModernistPalette) {
  const { x, z, width, depth, thickness } = modernistLayoutMm.rug;
  const rug = modernistGroup(root, "rug", [x, floorY, z]);
  const corner = 48;
  const bindingWidth = 19;
  const bindingHeight = 4;
  const lowerHeight = thickness - bindingHeight;
  const widthInside = width - bindingWidth * 2;
  const depthInside = depth - bindingWidth * 2;
  const edgeMaterial = materials.rugEdge;
  const base = new THREE.ExtrudeGeometry(rugOutline(width, depth, corner), {
    depth: toWorld(lowerHeight), bevelEnabled: false, curveSegments: 6,
  });
  base.rotateX(-Math.PI / 2);
  modernistMesh(rug, "rug-underlay", base, edgeMaterial, [0, 0, 0]);

  const pileOutline = rugOutline(widthInside, depthInside, corner - bindingWidth);
  const bindingOutline = rugOutline(width, depth, corner);
  bindingOutline.holes.push(pileOutline);
  const edgeOptions = { depth: toWorld(bindingHeight), bevelEnabled: false, curveSegments: 6 };
  const binding = new THREE.ExtrudeGeometry(bindingOutline, edgeOptions);
  binding.rotateX(-Math.PI / 2);
  modernistMesh(rug, "rug-binding", binding, edgeMaterial, [0, lowerHeight, 0]);

  const pile = new THREE.ExtrudeGeometry(pileOutline, edgeOptions);
  const position = pile.getAttribute("position");
  const uv = pile.getAttribute("uv");
  for (let index = 0; index < position.count; index += 1) {
    uv.setXY(index, position.getX(index) / toWorld(290),
      position.getY(index) / toWorld(420));
  }
  pile.rotateX(-Math.PI / 2);
  modernistMesh(rug, "rug-pile", pile, materials.rug, [0, lowerHeight, 0]);
}

function coffeeTrestle(undersideMm: number) {
  const curve = new THREE.Shape();
  const at = toWorld;
  const ceiling = undersideMm - 4;
  curve.moveTo(at(-425), at(4));
  curve.bezierCurveTo(at(-419), at(97), at(-390), at(249), at(-320), at(ceiling));
  curve.lineTo(at(320), at(ceiling));
  curve.bezierCurveTo(at(390), at(249), at(419), at(97), at(425), at(4));
  curve.lineTo(at(364), at(4));
  curve.bezierCurveTo(at(332), at(158), at(202), at(229), 0, at(247));
  curve.bezierCurveTo(at(-202), at(229), at(-332), at(158), at(-364), at(4));
  curve.closePath();

  const depthMm = 54;
  const geometry = new THREE.ExtrudeGeometry(curve, {
    depth: toWorld(depthMm),
    bevelEnabled: true,
    bevelSize: toWorld(4),
    bevelThickness: toWorld(4),
    bevelSegments: 2,
    curveSegments: 14,
  });
  geometry.translate(0, 0, toWorld(-depthMm / 2));
  return geometry;
}

function addCoffeeTable(root: THREE.Group, floorY: number, materials: ModernistPalette) {
  const { x, z, width, depth, height, flatTopInset } = modernistLayoutMm.table;
  const table = modernistGroup(root, "coffee-table", [x, floorY + modernistLayoutMm.rug.thickness, z]);
  const underside = height - 32;
  const radius = width / 2;

  const top = modernistLathe([
    [0, underside], [radius - 18, underside], [radius - 6, underside + 4],
    [radius, underside + 10], [radius, height - 8], [radius - 6, height - 3],
    [radius - flatTopInset, height], [0, height],
  ], 72);
  top.scale(1, 1, depth / width);

  // Planar UVs keep the timber grain continuous across the entire oval.
  const position = top.getAttribute("position");
  const uv = top.getAttribute("uv");
  for (let index = 0; index < position.count; index += 1) {
    uv.setXY(index, position.getX(index) / toWorld(640) + 0.5,
      position.getZ(index) / toWorld(1480) + 0.5);
  }
  modernistMesh(table, "coffee-top", top, materials.tabletop, [0, 0, 0]);

  const stand = coffeeTrestle(underside);
  mapModernistTimberGrain(stand, "x", 520, 1200);
  const trestleZ = 340;
  modernistMesh(table, "coffee-support-front", stand, materials.walnut, [0, 0, -trestleZ]);
  modernistMesh(table, "coffee-support-back", stand, materials.walnut, [0, 0, trestleZ]);
  modernistBox(table, "coffee-stretcher", [84, 42, trestleZ * 2], [0, 294, 0], materials.darkWalnut, 6);
}

export function addModernistLounge(root: THREE.Group, floorY: number, materials: ModernistPalette): void {
  addDaybed(root, floorY, materials);
  addRug(root, floorY, materials);
  addCoffeeTable(root, floorY, materials);
}
