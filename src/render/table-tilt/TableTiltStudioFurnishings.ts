import * as THREE from "three";
import type { TableTiltStudioComposition } from "./TableTiltStudioComposition";
import { toWorld } from "../rttUtils";
import { easedBox } from "./TableTiltFinishes";
import { addTableTiltArchiveDisplay } from "./TableTiltStudioArchive";
import { batchStudioParts } from "./TableTiltStudioBatch";
import { addTableTiltStudioFrames } from "./TableTiltStudioFrames";
import { studioBox, studioGroup, studioMesh } from "./TableTiltStudioParts";

const centerX = -2160;
const sideboardTopHeightMm = 836;

function mapCabinetTimber(parts: THREE.Group, timber: THREE.Material, vertical = false) {
  for (const part of parts.children) {
    if (!(part instanceof THREE.Mesh) || part.material !== timber) continue;
    const { position, normal, uv } = (part.geometry as THREE.BufferGeometry).attributes;
    const upright = vertical && (part.name.endsWith("door-front") || part.name.endsWith("face-stile"));
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      const x = position.getX(i);
      const side = Math.abs(normal.getX(i)) > 0.65;
      const horizontal = side ? position.getZ(i) : x;
      const isFlat = Math.abs(normal.getY(i)) > 0.65;
      const across = isFlat ? position.getZ(i) : y;
      // Phase the different cabinet boards within one continuous material.
      uv.setXY(i, (upright ? y : horizontal) / toWorld(1040) + part.position.x * 0.31,
        (upright ? x : across) / toWorld(192) + part.position.y * 1.19 + part.position.z * 0.56);
    }
  }
}

function addCabinetStructure(cabinet: THREE.Group, timber: THREE.Material, hardware: THREE.Material) {
  const plinth = studioGroup(cabinet, "sideboard-plinth", [0, 0, 0]);
  for (const z of [72, 453]) {
    studioMesh(plinth, "plinth-long-rail", easedBox(1900, 42, 45, 3), hardware, [0, 73, z]);
    for (const x of [-902, 902]) {
      studioMesh(plinth, "plinth-foot", easedBox(62, 52, 45, 3), hardware, [x, 26, z]);
    }
  }
  for (const x of [-902, 902]) {
    studioMesh(plinth, "plinth-return-rail", studioBox(45, 42, 336), hardware, [x, 73, 262.5]);
  }
  batchStudioParts(plinth);

  const body = studioGroup(cabinet, "sideboard-carcass", [0, 0, 0]);
  studioMesh(body, "carcass-base", studioBox(2110, 30, 514), timber, [0, 109, 260]);
  studioMesh(body, "carcass-top-crosspiece", studioBox(2058, 24, 514), timber, [0, 786, 260]);
  for (const x of [-1042, 1042]) {
    const side = studioBox(674, 26, 514).rotateZ(Math.PI / 2);
    studioMesh(body, "carcass-end-panel", side, timber, [x, 461, 260]);
  }
  for (const x of [-465, 276]) {
    studioMesh(body, "carcass-partition", studioBox(20, 650, 499), timber, [x, 449, 253.5]);
  }
  studioMesh(body, "carcass-back", studioBox(2058, 650, 14), timber, [0, 449, 510]);
  mapCabinetTimber(body, timber);
  batchStudioParts(body);

  const cap = studioGroup(cabinet, "sideboard-top", [0, 0, 0]);
  studioMesh(cap, "sideboard-cap-shadow-line", studioBox(2097, 3, 510), timber, [0, 799.5, 260]);
  studioMesh(cap, "sideboard-cap-slab", easedBox(2150, 35, 542, 5), timber, [0, 818.5, 258]);
  mapCabinetTimber(cap, timber);
  batchStudioParts(cap);
}

function addCabinetFronts(
  cabinet: THREE.Group,
  timber: THREE.Material,
  hardware: THREE.Material,
  brass: THREE.Material,
) {
  const fronts = studioGroup(cabinet, "sideboard-fronts", [0, 0, 0]);
  const pulls = studioGroup(cabinet, "sideboard-pulls", [0, 0, 0]);
  for (const y of [233, 449, 665]) {
    studioMesh(fronts, "sideboard-drawer-front", easedBox(557, 208, 24, 2.5), timber, [-748, y, -8]);
    for (const x of [-991, -505]) {
      studioMesh(fronts, "sideboard-drawer-side", studioBox(16, 157, 401), timber, [x, y - 10, 204.5]);
    }
    studioMesh(fronts, "sideboard-drawer-bottom", studioBox(470, 15, 401), timber, [-748, y - 81, 204.5]);
    studioMesh(fronts, "sideboard-drawer-back", studioBox(470, 142, 14), timber, [-748, y - 2.5, 398]);
    for (const x of [-791, -705]) {
      studioMesh(pulls, "drawer-pull-post", easedBox(13, 12, 24, 2), hardware, [x, y + 49, -32]);
    }
    studioMesh(pulls, "drawer-pull", easedBox(119, 13, 12, 3), brass, [-748, y + 49, -44]);
  }
  for (const [center, pullX] of [[-98, 213], [651, 339]]) {
    studioMesh(fronts, "sideboard-door-front", easedBox(739, 640, 24, 2.5), timber, [center, 449, -8]);
    const hingeX = center < 0 ? -457 : 1007;
    for (const y of [235, 680]) {
      studioMesh(pulls, "cabinet-hinge", studioBox(45, 33, 18), hardware, [hingeX, y, 13]);
    }
    for (const y of [640, 698]) {
      studioMesh(pulls, "door-pull-post", easedBox(12, 13, 23, 2), hardware, [pullX, y, -31.5]);
    }
    studioMesh(pulls, "door-pull", easedBox(12, 86, 12, 2.5), brass, [pullX, 669, -43]);
  }
  // Front rails fit into the 8 mm reveals rather than covering the fronts.
  for (const x of [-466, 276]) {
    studioMesh(fronts, "sideboard-face-stile", studioBox(7, 650, 18), timber, [x, 449, 12]);
  }
  mapCabinetTimber(fronts, timber, true);
  batchStudioParts(fronts);
  batchStudioParts(pulls);
}

export function addTableTiltStudioFurnishings(
  room: THREE.Group,
  floorY: number,
  rearFaceZ: number,
  timber: THREE.Material,
  hardware: THREE.Material,
  editorial: THREE.MeshStandardMaterial,
  composition?: TableTiltStudioComposition,
) {
  const cabinet = studioGroup(room, "sideboard", [centerX, floorY, rearFaceZ - 550]);
  const brass = new THREE.MeshStandardMaterial({ color: "#b29464", roughness: 0.55, metalness: 0.5 });
  addCabinetStructure(cabinet, timber, hardware);
  addCabinetFronts(cabinet, timber, hardware, brass);
  addTableTiltArchiveDisplay(cabinet, sideboardTopHeightMm, hardware, brass, editorial, composition);

  addTableTiltStudioFrames(room, floorY, rearFaceZ, centerX, {
    moulding: new THREE.MeshStandardMaterial({ color: "#43322a", roughness: 0.64 }),
    slip: new THREE.MeshStandardMaterial({ color: "#9e825d", roughness: 0.58 }),
    mount: new THREE.MeshStandardMaterial({ color: "#decfb5", roughness: 0.91 }),
    backing: new THREE.MeshStandardMaterial({ color: "#786b5b", roughness: 0.87 }),
    editorial,
  });
}
