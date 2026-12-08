import * as THREE from "three";
import { mountModernistPrint } from "./ModernistArtwork";
import { createProceduralSurfaceMaterial } from "../ProceduralSurfaceMaterials";
import { toWorld } from "../rttUtils";
import {
  modernistBox,
  modernistGroup,
  modernistLayoutMm,
  modernistMesh,
  modernistStrut,
  type ModernistPalette,
} from "./ModernistParts";

function roundedOpening(
  path: THREE.Path,
  width: number,
  height: number,
  radius: number,
  centerX: number,
  centerY: number,
) {
  const left = toWorld(centerX - width / 2);
  const right = toWorld(centerX + width / 2);
  const bottom = toWorld(centerY - height / 2);
  const top = toWorld(centerY + height / 2);
  const curve = toWorld(radius);
  path.moveTo(left + curve, bottom);
  path.lineTo(right - curve, bottom);
  path.quadraticCurveTo(right, bottom, right, bottom + curve);
  path.lineTo(right, top - curve);
  path.quadraticCurveTo(right, top, right - curve, top);
  path.lineTo(left + curve, top);
  path.quadraticCurveTo(left, top, left, top - curve);
  path.lineTo(left, bottom + curve);
  path.quadraticCurveTo(left, bottom, left + curve, bottom);
  path.closePath();
}

function setVeneerGrain(geometry: THREE.BufferGeometry, direction: "horizontal" | "vertical") {
  const { position, normal, uv } = geometry.attributes;
  for (let vertex = 0; vertex < position.count; vertex++) {
    if (Math.abs(normal.getZ(vertex)) < 0.7) continue;
    const x = position.getX(vertex);
    const y = position.getY(vertex);
    if (direction === "vertical") uv.setXY(vertex, y * 2, x * 5);
    else uv.setXY(vertex, x * 2, y * 5);
  }
  uv.needsUpdate = true;
}

type FrontMm = Readonly<{
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  pull: readonly [x: number, y: number, width: number, height: number];
  grain: "horizontal" | "vertical";
}>;

function addCabinetFront(
  cabinet: THREE.Group,
  { name, width, height, x, y, pull, grain }: FrontMm,
  veneer: THREE.Material,
  pullPocket: THREE.Material,
) {
  const frontZ = -251;
  const faceThickness = 16;
  const backingThickness = 10;
  const easing = 1.4;
  const face = new THREE.Shape();
  roundedOpening(face, width - 2 * easing, height - 2 * easing, 3, 0, 0);
  const [pullX, pullY, pullWidth, pullHeight] = pull;
  const cutout = new THREE.Path();
  roundedOpening(cutout, pullWidth, pullHeight, Math.min(pullWidth, pullHeight) / 2, pullX, pullY);
  face.holes.push(cutout);

  const faceGeometry = new THREE.ExtrudeGeometry(face, {
    depth: toWorld(faceThickness - 2 * easing),
    bevelEnabled: true,
    bevelSize: toWorld(easing),
    bevelThickness: toWorld(easing),
    bevelSegments: 1,
    curveSegments: 4,
  });
  setVeneerGrain(faceGeometry, grain);
  modernistMesh(cabinet, name, faceGeometry, veneer, [x, y, frontZ + easing]);

  // The backing closes the blind pocket 16 mm behind the face, giving
  // the inset grip a visible timber lip.
  modernistBox(cabinet, `${name}-core`, [width - 3, height - 3, backingThickness],
    [x, y, frontZ + faceThickness + backingThickness / 2], pullPocket, 1);
}

function addCabinet(root: THREE.Group, floorY: number, materials: ModernistPalette) {
  const { x, z, width, depth, height } = modernistLayoutMm.credenza;
  const cabinet = modernistGroup(root, "credenza", [x, floorY, z]);
  const veneer = createProceduralSurfaceMaterial({
    color: "#865535",
    pattern: "wood",
    repeat: [1, 1],
    roughness: 0.76,
    normalStrength: 0.09,
  });
  const panelWidth = width - 40;
  const bottomY = 150;
  const bottomThickness = 28;
  const topThickness = 40;
  const sideThickness = 34;
  const sideHeight = height - topThickness - bottomY - bottomThickness;
  const sidePanelY = bottomY + bottomThickness + sideHeight / 2;
  const sideInnerX = panelWidth / 2 - sideThickness;

  modernistBox(cabinet, "console-top", [width, topThickness, depth],
    [0, height - topThickness / 2, 0], veneer, 5);
  modernistBox(cabinet, "console-bottom", [panelWidth, bottomThickness, 482],
    [0, bottomY + bottomThickness / 2, 4], veneer, 3);
  modernistBox(cabinet, "console-backing", [2 * sideInnerX, sideHeight, 19],
    [0, sidePanelY, 225.5], materials.darkWalnut);

  for (const [side, sign] of [["left", -1], ["right", 1]] as const) {
    const sideX = sign * (sideInnerX + sideThickness / 2);
    modernistBox(cabinet, `console-side-${side}`, [sideThickness, sideHeight, 486],
      [sideX, sidePanelY, -8], veneer, 3);
    modernistBox(cabinet, `console-divider-${side}`, [24, sideHeight, 439],
      [sign * 407, sidePanelY, -3.5], materials.darkWalnut);
    modernistBox(cabinet, `credenza-apron-${side}`, [32, 34, 352],
      [sign * 1080, bottomY - 17, 0], materials.darkWalnut, 2);
    for (const [end, legZ] of [["front", -176], ["rear", 176]] as const) {
      modernistStrut(cabinet, `credenza-support-${side}-${end}`,
        [sign * 1080, 0, legZ], [sign * 1080, bottomY, legZ], 20, 31, materials.darkWalnut);
    }
    addCabinetFront(cabinet, {
      name: `credenza-door-${side}`,
      width: 775,
      height: 452,
      x: sign * 812.5,
      y: 414,
      pull: [-sign * 310, 111, 24, 102],
      grain: "vertical",
    }, veneer, materials.darkWalnut);
  }
  for (const [end, apronZ] of [["front", -176], ["rear", 176]] as const) {
    modernistBox(cabinet, `credenza-apron-${end}`, [2140, 34, 32],
      [0, bottomY - 17, apronZ], materials.darkWalnut, 2);
  }
  for (const [name, y] of [["lower", 260], ["middle", 414], ["upper", 568]] as const) {
    addCabinetFront(cabinet, {
      name: `credenza-drawer-${name}`,
      width: 778,
      height: 144,
      x: 0,
      y,
      pull: [0, 37, 116, 20],
      grain: "horizontal",
    }, veneer, materials.darkWalnut);
  }
}

function miteredRail(length: number, width: number, depth: number) {
  const outer = toWorld(length / 2);
  const edge = toWorld(width);
  const rail = new THREE.Shape();
  rail.moveTo(-outer, 0);
  rail.lineTo(outer, 0);
  rail.lineTo(outer - edge, -edge);
  rail.lineTo(-outer + edge, -edge);
  rail.closePath();
  return new THREE.ExtrudeGeometry(rail, { depth: toWorld(depth), bevelEnabled: false });
}

function addRearArtwork(root: THREE.Group, materials: ModernistPalette, print: THREE.MeshStandardMaterial) {
  const { x, y, z, width, height, depth } = modernistLayoutMm.rearArtwork;
  const frame = modernistGroup(root, "rear-artwork-assembly", [x, y, z]);
  const railWidth = 34;
  const openingWidth = width - 2 * railWidth;
  const openingHeight = height - 2 * railWidth;
  const horizontal = miteredRail(width, railWidth, depth);
  const vertical = miteredRail(height, railWidth, depth);
  const frontZ = -depth / 2;

  modernistMesh(frame, "rear-art-frame-top", horizontal, materials.darkWalnut, [0, height / 2, frontZ]);
  const lower = modernistMesh(frame, "rear-art-frame-bottom", horizontal, materials.darkWalnut,
    [0, -height / 2, frontZ]);
  lower.rotation.z = Math.PI;
  const left = modernistMesh(frame, "rear-art-frame-left", vertical, materials.darkWalnut,
    [-width / 2, 0, frontZ]);
  left.rotation.z = Math.PI / 2;
  const right = modernistMesh(frame, "rear-art-frame-right", vertical, materials.darkWalnut,
    [width / 2, 0, frontZ]);
  right.rotation.z = -Math.PI / 2;

  modernistBox(frame, "rear-art-backing", [openingWidth, openingHeight, 22], [0, 0, 15], materials.umber);
  const paper = modernistBox(frame, "rear-art-paper", [openingWidth, openingHeight, 12], [0, 0, -2], materials.paper);
  mountModernistPrint(paper, print, "negative-z");

  const slipWidth = 12;
  const horizontalSlip = miteredRail(openingWidth, slipWidth, 6);
  const verticalSlip = miteredRail(openingHeight, slipWidth, 6);
  modernistMesh(frame, "rear-art-slip-top", horizontalSlip, materials.walnut, [0, openingHeight / 2, -18]);
  modernistMesh(frame, "rear-art-slip-bottom", horizontalSlip, materials.walnut,
    [0, -openingHeight / 2, -18]).rotation.z = Math.PI;
  modernistMesh(frame, "rear-art-slip-left", verticalSlip, materials.walnut,
    [-openingWidth / 2, 0, -18]).rotation.z = Math.PI / 2;
  modernistMesh(frame, "rear-art-slip-right", verticalSlip, materials.walnut,
    [openingWidth / 2, 0, -18]).rotation.z = -Math.PI / 2;
}

export function addModernistCredenza(
  root: THREE.Group, floorY: number, materials: ModernistPalette, rearPrint: THREE.MeshStandardMaterial,
): void {
  addCabinet(root, floorY, materials);
  addRearArtwork(root, materials, rearPrint);
}
