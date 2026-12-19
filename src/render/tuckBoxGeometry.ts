import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { MacroCompoundMovementsPresentation } from "../scenes/presentation/macroCompoundMovements";

const stock = 0.32;
const radius = 0.42;
const quarter = Math.PI / 2;

const polygon = (...points: [number, number][]) =>
  new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

const rectangle = (x: number, y: number) => polygon([-x, -y], [x, -y], [x, y], [-x, y]);

// Die cuts are in the print's own coordinates, with the ink on +Z. Keep
// material group 1 for the exposed paper edge. A fold may trim the printed
// surface, but the registration of the artwork stays on the full dieline.
const board = (outline: THREE.Shape | THREE.Shape[], width: number, height: number) => {
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: stock,
    bevelEnabled: false,
    curveSegments: 20,
  }).translate(0, 0, -stock);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; ++i) {
    uv.setXY(i, 0.5 + position.getX(i) / width, 0.5 + position.getY(i) / height);
  }
  return geometry;
};

const fold = (length: number, quadrant: number) =>
  new THREE.CylinderGeometry(radius, radius, length, 8, 1, true, quadrant * quarter, quarter);

/** One reusable set of parts, in mm from the centre of the outside front. */
export const createTuckGeometry = ({
  width,
  height,
  depth,
}: MacroCompoundMovementsPresentation["geometry"]["tuckDimensionsMm"]) => {
  const w = width / 2;
  const h = height / 2;
  const d = depth / 2;
  const x = w - radius;
  const y = h - radius;
  const z = d - radius;

  const face = polygon([-x, -y], [x, -y], [x, y], [6, y]);
  face.absarc(0, y, 6, 0, -Math.PI, true);
  face.lineTo(-x, y);

  // The hinges join the back, lid and tucked tongue. The tongue is inset
  // behind the front sheet and is visible through the semicircular cut.
  const recess = stock + 0.16;
  const lid = polygon([-x, -z + recess], [x, -z + recess], [x, z], [-x, z]);
  const tongue = polygon(
    [-x, y],
    [x, y],
    [x - 2, y - 11],
    [x - 5, y - 14],
    [5 - x, y - 14],
    [2 - x, y - 11],
  );
  const hinges = [
    fold(2 * x, 0)
      .rotateZ(quarter)
      .translate(0, y, depth - radius),
    fold(2 * x, 1)
      .rotateZ(quarter)
      .translate(0, y, recess + radius),
    fold(2 * y, 0).translate(x, 0, depth - radius),
    fold(2 * y, 1).translate(x, 0, radius),
    fold(2 * y, 2).translate(-x, 0, radius),
    fold(2 * y, 3).translate(-x, 0, depth - radius),
  ];

  // The diagonal cut lines terminate at the central butt seam. All four
  // flaps sample the same print coordinates across the narrow open kerfs.
  const cut = 0.075;
  const inner = x - z;
  const closure = [
    polygon([-x + cut, z], [x - cut, z], [inner - cut, cut], [cut - inner, cut]),
    polygon([-x + cut, -z], [x - cut, -z], [inner - cut, -cut], [cut - inner, -cut]),
    polygon([x, cut - z], [x, z - cut], [inner + cut, 0]),
    polygon([-x, cut - z], [-x, z - cut], [-inner - cut, 0]),
  ];
  hinges.push(
    fold(2 * x, 2)
      .rotateZ(quarter)
      .translate(0, -y, radius),
    fold(2 * x, 3)
      .rotateZ(quarter)
      .translate(0, -y, depth - radius),
    fold(2 * z, 0)
      .rotateX(quarter)
      .translate(x, -y, d),
    fold(2 * z, 3)
      .rotateX(quarter)
      .translate(-x, -y, d),
  );

  return {
    front: board(face, width, height).rotateY(Math.PI),
    back: board(rectangle(x, y), width, height).translate(0, 0, depth),
    left: board(rectangle(z, y), depth, height).rotateY(quarter).translate(w, 0, d),
    right: board(rectangle(z, y), depth, height).rotateY(-quarter).translate(-w, 0, d),
    top: board(lid, width, depth).rotateZ(Math.PI).rotateX(-quarter).translate(0, h, d),
    bottom: board(closure, width, depth).rotateZ(Math.PI).rotateX(quarter).translate(0, -h, d),
    flap: board(tongue, width, height).rotateY(Math.PI).translate(0, 0, recess),
    folds: mergeGeometries(hinges),
    upperLining: new THREE.BoxGeometry(2 * x, stock, 2 * z - recess).translate(
      0,
      h - 1.5 * stock,
      d + recess / 2,
    ),
    lowerLining: new THREE.BoxGeometry(2 * x, stock, 2 * z).translate(0, 1.5 * stock - h, d),
  };
};
