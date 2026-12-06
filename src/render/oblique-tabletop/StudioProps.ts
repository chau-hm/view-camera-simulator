import * as THREE from "three";
import { toWorld } from "../rttUtils";
import { box, matte, roundPart, consolidateParts } from "./construction";

function createCuttingMatMaterial(tint: string) {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const major = x % 32 === 4 || z % 32 === 4;
      const minor = x % 8 === 4 || z % 8 === 4;
      const selvage = x === 4 || x === 251 || z === 4 || z === 251;
      const color = major || selvage ? [111, 148, 126] : minor ? [73, 115, 96] : [46, 85, 70];
      pixels.set([...color, 255], (z * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: texture, color: tint, roughness: 0.87 });
}

function makeSquare() {
  const result = new THREE.Group();
  result.name = "oblique-tabletop-cutout-set-square";
  const outline = new THREE.Shape();
  outline.moveTo(toWorld(-235), toWorld(-145));
  outline.lineTo(toWorld(235), toWorld(-145));
  outline.lineTo(toWorld(-235), toWorld(145));
  outline.closePath();
  const opening = new THREE.Path();
  opening.moveTo(toWorld(-190), toWorld(-98));
  opening.lineTo(toWorld(-190), toWorld(61));
  opening.lineTo(toWorld(62), toWorld(-98));
  opening.closePath();
  outline.holes.push(opening);

  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outline, { depth: toWorld(9), bevelEnabled: false }),
    matte("#a7b5af", 0.37),
  );
  mesh.rotation.x = -Math.PI / 2;
  result.add(mesh);

  const stamp = matte("#455c59");
  for (let tick = 0; tick < 18; tick++) {
    const length = tick % 5 === 0 ? 21 : 10;
    box(result, stamp, [3, 0.8, length], [-214 + tick * 24, 9.4, 141 - length / 2]);
  }
  consolidateParts(result);
  return result;
}

function makeArchitectScale() {
  const scale = new THREE.Group();
  scale.name = "oblique-tabletop-triangular-scale-rule";
  const triangle = new THREE.Shape();
  triangle.moveTo(toWorld(-38), 0);
  triangle.lineTo(toWorld(38), 0);
  triangle.lineTo(0, toWorld(48));
  triangle.closePath();
  const rule = new THREE.Mesh(
    new THREE.ExtrudeGeometry(triangle, { depth: toWorld(676), bevelEnabled: false }),
    matte("#e8ddc2", 0.56),
  );
  rule.rotation.y = Math.PI / 2;
  rule.position.x = toWorld(-338);
  scale.add(rule);
  const ink = matte("#484b44");
  const datum = matte("#a34a3d");
  const angle = -Math.atan2(48, 38);
  box(scale, datum, [653, 1.5, 6], [0, 19, -23]).rotation.x = angle;
  for (let tick = 0; tick < 26; tick++) {
    const length = tick % 5 === 0 ? 18 : 8;
    box(scale, ink, [3.3, 1.6, length], [-312 + tick * 24.8, 34, -11.7]).rotation.x = angle;
  }
  consolidateParts(scale);
  return scale;
}

function addPencil(
  parent: THREE.Group,
  x: number,
  z: number,
  direction: number,
  barrel: THREE.MeshStandardMaterial,
  mechanical: boolean,
) {
  const pencil = new THREE.Group();
  pencil.name = mechanical ? "oblique-tabletop-mechanical-pencil" : "oblique-tabletop-graphite-pencil";
  pencil.position.set(toWorld(x), toWorld(17), toWorld(z));
  pencil.rotation.y = direction;
  const metal = matte("#c6c8c3", 0.36, 0.56);
  const point = matte("#333638");
  const cedar = matte("#c69057");
  const eraser = matte("#ad7065");
  const segment = (
    material: THREE.Material,
    tipRadius: number,
    rearRadius: number,
    length: number,
    offset: number,
    sides?: number,
  ) => {
    roundPart(pencil, material, tipRadius, rearRadius, length, [offset, 0, 0], sides)
      .rotation.z = -Math.PI / 2;
  };

  segment(barrel, 12, 12, 160, -17, mechanical ? 12 : 6);
  if (mechanical) {
    segment(metal, 12, 12, 55, 90.5);
    for (let ring = 0; ring < 6; ring++) {
      segment(point, 12.5, 12.5, 1.6, 72 + 7.7 * ring);
    }
    segment(metal, 3.5, 12, 23, 129.5);
    segment(point, 1.2, 3.5, 10, 146);
    segment(metal, 9, 9, 21, -107.5);
    box(pencil, metal, [55, 3, 7], [-77, 13, 0]);
    box(pencil, metal, [9, 5, 7], [-103, 10, 0]);
  } else {
    segment(cedar, 3.5, 12, 35, 80.5, 6);
    segment(point, 0.6, 3.5, 13, 104.5, 6);
    segment(metal, 12, 12, 19, -106.5, 8);
    segment(eraser, 11, 12, 14, -123, 12);
  }
  consolidateParts(pencil);
  parent.add(pencil);
}

function makePavilionModel() {
  const model = new THREE.Group();
  model.name = "oblique-tabletop-study-model";
  const card = matte("#ece1c9", 0.96);
  const cutEdges = matte("#b2a389");
  const glass = matte("#879b9b", 0.34, 0.15);
  const planting = matte("#8c9273");

  box(model, cutEdges, [930, 47, 660], [0, 23.5, 0]);
  box(model, card, [931, 4, 661], [0, 14, 0]);
  box(model, card, [904, 10, 628], [0, 52, 0]);
  box(model, card, [708, 24, 422], [-19, 69, 6]);

  // The upper studio shares the back wall and overhangs the glazed gallery.
  const ground = new THREE.Group();
  ground.name = "pavilion-model-gallery";
  box(ground, card, [688, 172, 17], [-20, 167, 184]);
  box(ground, card, [17, 172, 364], [-356, 167, -6]);
  box(ground, card, [139, 172, 19], [250, 167, -172]);
  box(ground, glass, [548, 153, 11], [-98, 161, -165]);
  for (const x of [-344, -225, -110, 7, 125, 206, 315]) {
    box(ground, card, [13, 173, 15], [x, 167.5, -181]);
  }
  for (const z of [-122, -9, 105, 178]) {
    box(ground, card, [16, 171, 15], [326, 166.5, z]);
  }
  box(ground, glass, [10, 149, 315], [311, 163, 3]);
  box(ground, card, [719, 27, 434], [-16, 266.5, 3]);
  consolidateParts(ground);
  model.add(ground);

  const upper = new THREE.Group();
  upper.name = "pavilion-model-upper-studio";
  box(upper, card, [402, 122, 16], [76, 341, 166]);
  box(upper, card, [13, 122, 248], [-122, 341, 38]);
  box(upper, card, [15, 122, 249], [277, 341, 40]);
  box(upper, glass, [388, 113, 12], [77, 336.5, -80]);
  for (const x of [-78, 15, 105, 195]) {
    box(upper, card, [9, 122, 13], [x, 341, -88]);
  }
  box(upper, card, [433, 19, 282], [76, 411.5, 41]);
  box(upper, cutEdges, [402, 6, 250], [76, 424, 41]);
  consolidateParts(upper);
  model.add(upper);

  for (const [width, top, z] of [[345, 64, -232], [315, 72, -216], [285, 80, -201]]) {
    box(model, card, [width, top - 57, 36], [-88, (top + 57) / 2, z]);
  }
  box(model, cutEdges, [135, 23, 92], [346, 68.5, -228]);
  box(model, planting, [119, 14, 79], [346, 85, -228]);
  box(model, cutEdges, [160, 23, 60], [-247, 68.5, 246]);
  box(model, planting, [146, 12, 47], [-247, 84, 246]);
  consolidateParts(model);
  return model;
}

export function addStudioProps(table: THREE.Group, tabletopTop: number, matTint = "#ffffff") {
  const objects = new THREE.Group();
  objects.name = "oblique-tabletop-context-props";
  objects.position.y = toWorld(tabletopTop);

  box(objects, createCuttingMatMaterial(matTint), [1100, 5, 710], [1190, 2.5, -1240],
    "oblique-tabletop-cutting-mat");
  const square = makeSquare();
  square.position.set(toWorld(1350), toWorld(5), toWorld(-1250));
  square.rotation.y = -0.17;
  objects.add(square);
  const scale = makeArchitectScale();
  scale.position.set(toWorld(1145), toWorld(5), toWorld(-1508));
  scale.rotation.y = 0.09;
  objects.add(scale);
  addPencil(objects, 1020, -1114, 0.42, matte("#36413e"), true);
  addPencil(objects, 1056, -1030, 0.49, matte("#914f30"), false);
  box(objects, matte("#e2d6b8"), [94, 37, 54], [1520, 23.5, -1026],
    "oblique-tabletop-eraser").rotation.y = -0.24;

  const model = makePavilionModel();
  model.position.set(toWorld(1390), 0, toWorld(1440));
  model.rotation.y = -0.08;
  objects.add(model);
  table.add(objects);
}
