import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type {
  ShelfSwingDisplayObject,
} from "../scenes/shelfSwingGeometry";
import type { ShelfSwingPropVariation } from "../scenes/shelfSwingPropVariation";
import { toWorld } from "./rttUtils";

export const showroomFinish = (color: THREE.ColorRepresentation, roughness: number, flatShading = false) =>
  new THREE.MeshStandardMaterial({ color, roughness, flatShading });

export function easedBoard(
  width: number,
  height: number,
  depth: number,
  radius: number,
  verticalGrain = false,
): THREE.BufferGeometry {
  const geometry = new RoundedBoxGeometry(
    toWorld(width), toWorld(height), toWorld(depth), 1, toWorld(radius),
  );
  if (verticalGrain) {
    const uv = geometry.getAttribute("uv");
    for (const face of geometry.groups) {
      // The four long faces use vertical grain. The top and bottom show end grain.
      if (face.materialIndex === 2 || face.materialIndex === 3) continue;
      for (let index = face.start; index < face.start + face.count; index += 1) {
        uv.setXY(index, uv.getY(index), 1 - uv.getX(index));
      }
    }
  }
  return geometry;
}

type PropFamily = ShelfSwingPropVariation["family"];
type PropDimensions = ShelfSwingPropVariation["dimensionsMm"];
type Profile = readonly (readonly [radius: number, height: number])[];

// Each section starts on the underside at the axis, crosses a flat foot and
// traces the outside up to a rolled rim. It returns down the inside to the
// cavity floor. Fractions refer to the envelope radius and height.
const ceramicProfiles = {
  bowl: [
    [0, 0.045], [0.32, 0.045], [0.34, 0], [0.45, 0], [0.48, 0.035], [0.48, 0.10],
    [0.58, 0.16], [0.69, 0.26], [0.8, 0.40], [0.90, 0.59], [0.97, 0.80], [1, 0.94],
    [0.99, 0.98], [0.965, 1], [0.93, 0.98], [0.91, 0.91], [0.87, 0.74], [0.80, 0.54],
    [0.70, 0.36], [0.57, 0.24], [0.42, 0.18], [0.25, 0.16], [0, 0.16],
  ],
  cylinder: [
    [0, 0.035], [0.67, 0.035], [0.69, 0], [0.82, 0], [0.85, 0.022], [0.85, 0.07],
    [0.92, 0.10], [0.97, 0.16], [0.99, 0.24], [1, 0.66], [0.985, 0.86], [0.96, 0.93],
    [0.96, 0.975], [0.945, 1], [0.87, 1], [0.855, 0.975], [0.855, 0.92],
    [0.9, 0.69], [0.9, 0.29], [0.87, 0.17], [0.78, 0.12], [0.59, 0.105], [0, 0.105],
  ],
  vessel: [
    [0, 0.035], [0.40, 0.035], [0.42, 0], [0.55, 0], [0.58, 0.022], [0.58, 0.07],
    [0.70, 0.11], [0.84, 0.20], [0.95, 0.32], [1, 0.46], [0.99, 0.57], [0.93, 0.67],
    [0.83, 0.76], [0.70, 0.83], [0.62, 0.89], [0.61, 0.94], [0.64, 0.975],
    [0.62, 1], [0.53, 1], [0.515, 0.974], [0.52, 0.89], [0.60, 0.80], [0.74, 0.72],
    [0.87, 0.59], [0.9, 0.47], [0.86, 0.35], [0.73, 0.23], [0.57, 0.16], [0.35, 0.13], [0, 0.13],
  ],
  "necked-vessel": [
    [0, 0.033], [0.36, 0.033], [0.38, 0], [0.48, 0], [0.51, 0.022], [0.51, 0.06],
    [0.68, 0.10], [0.82, 0.16], [0.94, 0.25], [1, 0.36], [0.98, 0.47], [0.90, 0.57],
    [0.78, 0.65], [0.62, 0.71], [0.45, 0.77], [0.37, 0.82], [0.35, 0.89], [0.36, 0.94],
    [0.415, 0.973], [0.40, 1], [0.31, 1], [0.285, 0.975], [0.27, 0.91], [0.28, 0.82],
    [0.37, 0.75], [0.57, 0.67], [0.75, 0.58], [0.88, 0.45], [0.89, 0.33], [0.79, 0.22],
    [0.56, 0.13], [0.34, 0.10], [0, 0.10],
  ],
} satisfies Record<"bowl" | "cylinder" | "vessel" | "necked-vessel", Profile>;

const mineralProfile: Profile = [
  [0, 0], [0.48, 0], [0.73, 0.12], [0.96, 0.51], [0.85, 0.68], [0.54, 0.94], [0.34, 1], [0, 1],
];

function makeProfileGeometry(
  profile: Profile,
  { width, height, depth }: PropDimensions,
  segments: number,
): THREE.BufferGeometry {
  const points = profile.map(([radius, elevation]) => new THREE.Vector2(
    toWorld(radius * width / 2),
    toWorld((elevation - 0.5) * height),
  ));
  const geometry = new THREE.LatheGeometry(points, segments);
  if (width !== depth) geometry.scale(1, 1, depth / width);
  return geometry;
}

const propRoughness: Record<PropFamily, number> = {
  box: 0.84,
  faceted: 0.76,
  bowl: 0.61,
  cylinder: 0.54,
  vessel: 0.42,
  "necked-vessel": 0.38,
};

export function makeShowroomProp(
  family: PropFamily,
  dimensions: PropDimensions,
  color: THREE.ColorRepresentation,
): THREE.Mesh {
  let geometry: THREE.BufferGeometry;
  if (family === "box") {
    geometry = easedBoard(dimensions.width, dimensions.height, dimensions.depth, 5);
  } else if (family === "faceted") {
    geometry = makeProfileGeometry(mineralProfile, dimensions, 6);
    // The offset peak gives the cut stone a distinct front and side. The wide
    // base stays centred, and the widest ring remains inside the declared box.
    const positions = geometry.getAttribute("position");
    for (let index = 0; index < positions.count; index += 1) {
      const fraction = positions.getY(index) / toWorld(dimensions.height) + 0.5;
      positions.setX(index, positions.getX(index) + toWorld(dimensions.width * 0.15) * fraction ** 3);
    }
    geometry.computeVertexNormals();
  } else {
    geometry = makeProfileGeometry(ceramicProfiles[family], dimensions, 24);
  }
  return new THREE.Mesh(geometry, showroomFinish(color, propRoughness[family], family === "faceted"));
}

export function makeSeededShowroomProp(prop: ShelfSwingPropVariation): THREE.Mesh {
  // Keep the seed's body color as the pigment. A light ceramic or mineral
  // base tempers its saturation while leaving authored seed hues distinct.
  const body = new THREE.Color(prop.palette.body);
  const mineralBody = new THREE.Color("#e5d5b9");
  const isStone = prop.family === "box" || prop.family === "faceted";
  body.lerp(mineralBody, isStone ? 0.12 : 0.30);
  return makeShowroomProp(prop.family, prop.dimensionsMm, body);
}

const defaultFinishes: Record<string, { family: PropFamily; color: string; heightRatio?: number }> = {
  "blue-block": { family: "faceted", color: "#879796", heightRatio: 0.78 },
  "white-cylinder": { family: "necked-vessel", color: "#f3e8d4" },
  "amber-cylinder": { family: "bowl", color: "#b46d50", heightRatio: 0.43 },
  "dark-block": { family: "faceted", color: "#dfd3b9", heightRatio: 0.82 },
  "violet-block": { family: "vessel", color: "#a9816e", heightRatio: 0.73 },
  "pale-cylinder": { family: "cylinder", color: "#dbd9c0", heightRatio: 0.84 },
};

export function makeDefaultShowroomProp(
  definition: ShelfSwingDisplayObject,
  shelfTop: number,
): THREE.Mesh {
  const finish = defaultFinishes[definition.id];
  const height = definition.dimensions.y * (finish?.heightRatio ?? 1);
  const mesh = makeShowroomProp(
    finish?.family ?? definition.shape,
    { width: definition.dimensions.x, height, depth: definition.dimensions.z },
    finish?.color ?? definition.color,
  );
  // Keep the authored semantic origin and X/Z footprint. Seat the decorative
  // mesh itself on the canonical shelf, independent of its silhouette.
  mesh.geometry.translate(0, toWorld(shelfTop + height / 2 - definition.localPosition.y), 0);
  return mesh;
}
