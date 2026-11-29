import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { TableTiltPresentation } from "../../scenes/presentation/tableTilt";
import { toWorld } from "../rttUtils";
import { easedBox } from "./TableTiltFinishes";
import { batchStudioParts } from "./TableTiltStudioBatch";
import { mapStudioJoineryTimber } from "./TableTiltStudioTimber";

export function addTableTiltWorkbench(
  context: THREE.Group,
  { geometry }: TableTiltPresentation,
  frame: THREE.MeshStandardMaterial,
  timber: THREE.MeshStandardMaterial,
): void {
  const assembly = new THREE.Group();
  assembly.name = "table-tilt-table-structure";
  const { x, y, z } = geometry.tabletop.center;
  assembly.position.set(toWorld(x), toWorld(y), toWorld(z));
  assembly.rotation.x = geometry.tabletop.tiltAngleRad;
  context.add(assembly);

  const [near, , far] = geometry.tableSupports;
  const halfSpanX = Math.abs(far.localX);
  const spanX = 2 * halfSpanX;
  const spanZ = far.localDepth - near.localDepth;
  const slabBottom = -geometry.tabletop.thickness / 2;
  const apronHeight = 119;
  const railHeight = 89;
  const stretcherHeight = geometry.floor.center.y + 215 - y;
  const add = (
    parent: THREE.Group,
    name: string,
    part: THREE.BufferGeometry,
    material: THREE.Material,
    [px, py, pz]: [number, number, number],
  ) => {
    const mesh = new THREE.Mesh(part, material);
    mesh.name = `table-tilt-${name}`;
    mesh.position.set(toWorld(px), toWorld(py), toWorld(pz));
    parent.add(mesh);
    return mesh;
  };

  const apron = easedBox(spanX + 38, apronHeight, 76, 5);
  const sideRail = easedBox(66, railHeight, spanZ + 34, 5);
  const sideStretcher = easedBox(62, 79, spanZ - near.depth + 20, 5);
  const endStretcher = easedBox(spanX - near.width + 20, 63, 59, 4);
  for (const sign of [-1, 1]) {
    const end = sign < 0 ? "near" : "far";
    const side = sign < 0 ? "left" : "right";
    add(assembly, `apron-${end}`, apron, frame, [0, slabBottom - apronHeight / 2, sign * far.localDepth]);
    add(assembly, `side-rail-${side}`, sideRail, frame, [sign * halfSpanX, slabBottom - railHeight / 2, 0]);
    add(assembly, `stretcher-near-${side}`, sideStretcher, frame,
      [sign * halfSpanX, stretcherHeight, 0]);
    add(assembly, `end-stretcher-${end}`, endStretcher, frame,
      [0, stretcherHeight + 12, sign * far.localDepth]);
  }
  add(assembly, "underframe-crossbar", easedBox(spanX + 25, 61, 74, 5), frame,
    [0, slabBottom - 37, 0]);

  const details = new THREE.Group();
  details.name = "table-tilt-workbench-joinery";
  assembly.add(details);
  const wedge = timber.clone();
  wedge.color.set("#f4d8b9");
  wedge.roughness = 0.89;
  for (const support of geometry.tableSupports) {
    const zSign = Math.sign(support.localDepth);
    const xSign = Math.sign(support.localX);
    // End grain on the visible through-tenons is recessed from the table's
    // overall silhouette and set into the outside faces of the legs.
    add(details, `through-tenon-${support.id}`, mapStudioJoineryTimber(easedBox(43, 47, 5, 1)), wedge,
      [support.localX, stretcherHeight, support.localDepth + zSign * support.depth / 2]);
    add(details, `cross-tenon-${support.id}`, mapStudioJoineryTimber(easedBox(5, 36, 40, 1)), wedge,
      [support.localX + xSign * support.width / 2, stretcherHeight + 12, support.localDepth]);
    for (const dx of [-24, 24]) {
      const pin = new THREE.CylinderGeometry(toWorld(7), toWorld(7), toWorld(4), 12).rotateX(Math.PI / 2);
      add(details, `apron-pin-${support.id}-${dx}`, mapStudioJoineryTimber(pin), wedge,
        [support.localX + dx, slabBottom - 48, support.localDepth + zSign * support.depth / 2]);
    }
  }

  const endSeam = new THREE.MeshStandardMaterial({
    color: "#69513f", roughness: 0.93, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const { count } = geometry.detailGeometry.tabletopGuides;
  const { width, depth } = geometry.tabletop;
  for (const sign of [-1, 1]) {
    for (let index = 1; index <= count; index++) {
      const line = new THREE.PlaneGeometry(toWorld(2.3), toWorld(57));
      if (sign < 0) line.rotateY(Math.PI);
      add(details, `end-seam-${sign}-${index}`, line, endSeam,
        [width * (index / (count + 1) - 0.5), 0, sign * depth / 2]);
    }
  }
  batchStudioParts(details);
}


export function addTabletopSeams(
  assembly: THREE.Group,
  { geometry }: TableTiltPresentation,
): void {
  const { width, depth, thickness } = geometry.tabletop;
  const { count, edgeMargin } = geometry.detailGeometry.tabletopGuides;
  // Polygon offset lets the narrow stain marks share the support plane without
  // raising boards, prints or other objects above the canonical slab.
  const stain = new THREE.MeshStandardMaterial({
    color: "#68513d", roughness: 0.91, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const strokes = Array.from({ length: count }, (_, index) =>
    new THREE.PlaneGeometry(toWorld(2.3), toWorld(depth - 2 * edgeMargin))
      .rotateX(-Math.PI / 2)
      .translate(toWorld(width * ((index + 1) / (count + 1) - 0.5)), toWorld(thickness / 2), 0),
  );
  const seams = new THREE.Mesh(mergeGeometries(strokes), stain);
  seams.name = "table-tilt-tabletop-seams";
  assembly.add(seams);
  strokes.forEach(stroke => stroke.dispose());
}
