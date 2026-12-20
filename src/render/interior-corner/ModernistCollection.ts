import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type {
  InteriorCornerModernistVariationPlan,
  ModernistPropPlacement,
} from "../../scenes/interiorCornerModernistVariation";
import { toWorld } from "../rttUtils";
import { ceramicGlaze, tintStonewareProfile } from "../table-tilt/TableTiltFinishes";
import {
  addBook,
  createBookPageMaterial,
  createCollectorSculptureForm,
  modernistVesselProfiles,
} from "./ModernistAccents";
import { modernistBox, modernistGroup, modernistLathe, modernistMesh } from "./ModernistParts";

type MaterialRoles = InteriorCornerModernistVariationPlan["materialRoles"];
type PointMm = readonly [number, number, number];

function addVessel(
  group: THREE.Group,
  prop: ModernistPropPlacement,
  glaze: THREE.MeshStandardMaterial,
) {
  const { width, height, depth } = prop.dimensionsMm;
  const kind = prop.family === "branch-vessel" ? "bottle" : prop.family;
  if (kind !== "urn" && kind !== "bottle" && kind !== "bowl") return;
  const profile = modernistVesselProfiles[kind];
  const branchVessel = prop.family === "branch-vessel";
  const vesselHeight = branchVessel ? height * 0.43 : height;
  const radius = width * (branchVessel ? 0.24 : 0.5);
  const profileRadius = Math.max(...profile.map(([r]) => r));
  const profileHeight = Math.max(...profile.map(([, y]) => y));
  const shape = modernistLathe(profile.map(([r, y]) => [
    r * radius / profileRadius, y * vesselHeight / profileHeight,
  ]), 32);
  if (!branchVessel) shape.scale(1, 1, depth / width);
  const outer = new THREE.Color(prop.finish);
  const shade = (target: string, blend: number) => "#" + outer.clone().lerp(new THREE.Color(target), blend).getHexString();
  tintStonewareProfile(shape, vesselHeight, prop.finish, shade("#77543b", 0.52),
    shade("#e7dbbc", 0.19), shade("#615248", 0.37), 0.61);
  modernistMesh(group, prop.id + "-foot-body-rim-and-well", shape, glaze, [0, 0, 0]);
}

const stems = [
  [-0.45, -0.22, 0.91], [-0.31, 0.19, 0.967], [-0.04, -0.35, 0.96],
  [0.23, 0.13, 0.80], [0.44, 0.30, 0.86],
] as const;

function mergeOwned(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  if (!geometry) throw new Error("Modernist branches require matching geometry attributes");
  return geometry;
}

function addSpray(group: THREE.Group, prop: ModernistPropPlacement, roles: MaterialRoles) {
  const { width, height, depth } = prop.dimensionsMm;
  const twigParts: THREE.BufferGeometry[] = [];
  const budParts: THREE.BufferGeometry[] = [];
  const point = ([x, y, z]: PointMm) => new THREE.Vector3(toWorld(x), toWorld(y), toWorld(z));
  for (const [index, [side, z, lift]] of stems.entries()) {
    const grow = (x: number, y: number, forwards: number) => point([x * width, y * height, forwards * depth]);
    const stalk = new THREE.CatmullRomCurve3([
      grow(side * 0.06, 0.36, z * 0.04),
      grow(side * 0.33, 0.62, z * 0.55),
      grow(side * 0.64, lift - 0.12, z * 0.92),
      grow(side, lift, z),
    ]);
    const forkStart = stalk.getPoint(0.57);
    const forkSide = side * 0.83 + (index % 2 ? 0.095 : -0.095);
    const fork = new THREE.CatmullRomCurve3([
      forkStart, grow(forkSide * 0.76, lift - 0.22, z * 0.53),
      grow(THREE.MathUtils.clamp(forkSide, -0.46, 0.46), lift - 0.12, z * 0.78),
    ]);
    twigParts.push(new THREE.TubeGeometry(stalk, 13, toWorld(3.6), 5));
    twigParts.push(new THREE.TubeGeometry(fork, 9, toWorld(2.3), 5));
    for (const [branch, size] of [[stalk, 11.4], [fork, 8.2]] as const) {
      for (const along of [0.74, 0.87, 0.98]) {
        const location = branch.getPoint(along);
        const geometry = new THREE.SphereGeometry(toWorld(size), 6, 4);
        geometry.scale(0.85, 1.25, 0.8);
        geometry.translate(location.x, location.y, location.z);
        budParts.push(geometry);
      }
    }
  }
  modernistMesh(group, prop.id + "-stems", mergeOwned(twigParts),
    new THREE.MeshStandardMaterial({ color: "#594835", roughness: 0.97 }), [0, 0, 0]);
  modernistMesh(group, prop.id + "-buds", mergeOwned(budParts),
    new THREE.MeshStandardMaterial({ color: roles.accent, roughness: 0.9 }), [0, 0, 0]);
}

function addSculpture(group: THREE.Group, prop: ModernistPropPlacement, timber: THREE.Material) {
  const { width, height, depth } = prop.dimensionsMm;
  const plinth = Math.round(height * 0.083);
  modernistBox(group, prop.id + "-timber-plinth", [width, plinth, depth], [0, plinth / 2, 0], timber, 3);
  const form = createCollectorSculptureForm();
  form.computeBoundingBox();
  const bounds = form.boundingBox;
  if (!bounds) throw new Error("Modernist sculpture is missing its geometry bounds");
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  form.translate(-center.x, -bounds.min.y, -center.z);
  form.scale(toWorld(width * 0.81) / size.x, toWorld(height - plinth) / size.y, toWorld(depth * 0.58) / size.z);
  const bronze = new THREE.MeshStandardMaterial({ color: prop.finish, roughness: 0.69, metalness: 0.29 });
  modernistMesh(group, prop.id + "-pierced-bronze-form", form, bronze, [0, plinth, 0]);
}

function addCushion(
  group: THREE.Group,
  prop: ModernistPropPlacement,
  fabric: THREE.MeshStandardMaterial,
  binding: THREE.Material,
) {
  const { width, height, depth } = prop.dimensionsMm;
  modernistBox(group, prop.id + "-wool-body", [width, height, depth], [0, height / 2, 0], fabric, 30);
  const seamRadius = toWorld(2);
  const seam = Array.from({ length: 28 }, (_, index) => {
    const angle = 2 * Math.PI * index / 28;
    const blend = (value: number) => Math.sign(value) * Math.abs(value) ** 0.4;
    return new THREE.Vector3(
      toWorld(blend(Math.cos(angle)) * (width / 2 - 3)),
      toWorld(height * 0.48),
      toWorld(blend(Math.sin(angle)) * (depth / 2 - 3)),
    );
  });
  const cord = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seam, true), 36, seamRadius, 5, true);
  modernistMesh(group, prop.id + "-piped-seam", cord, binding, [0, 0, 0]);
}

export function addModernistCollection(
  root: THREE.Group,
  plan: InteriorCornerModernistVariationPlan,
  timber: THREE.Material,
  weave: THREE.MeshStandardMaterial,
) {
  const collection = modernistGroup(root, "collection", [0, 0, 0]);
  const { materialRoles } = plan;
  const covers = new Map<number, THREE.MeshStandardMaterial>();
  const cushions = new Map<string, THREE.MeshStandardMaterial>();
  const getCover = (index: number, primary: string) => {
    const tint = index % 3;
    let cover = covers.get(tint);
    if (!cover) {
      const color = new THREE.Color(primary);
      if (tint === 1) color.lerp(new THREE.Color("#c8b393"), 0.69);
      if (tint === 2) color.lerp(new THREE.Color(materialRoles.accent), 0.62);
      cover = new THREE.MeshStandardMaterial({ color, roughness: 0.91 });
      cover.name = "interior-corner-modernist-book-cloth-" + tint;
      covers.set(tint, cover);
    }
    return cover;
  };
  let glaze: THREE.MeshStandardMaterial | undefined;
  let pages: THREE.MeshStandardMaterial | undefined;
  let binding: THREE.MeshStandardMaterial | undefined;
  for (const prop of plan.props) {
    const { x, y, z } = prop.positionMm;
    const group = modernistGroup(collection, "v3-" + prop.id, [x, y, z]);
    group.rotation.y = THREE.MathUtils.degToRad(prop.yawDeg);
    switch (prop.family) {
      case "urn":
      case "bottle":
      case "bowl":
      case "branch-vessel":
        if (!glaze) {
          glaze = ceramicGlaze();
          glaze.roughness = 0.82;
          glaze.name = "interior-corner-modernist-stoneware";
        }
        addVessel(group, prop, glaze);
        if (prop.family === "branch-vessel") addSpray(group, prop, materialRoles);
        break;
      case "sculpture":
        addSculpture(group, prop, timber);
        break;
      case "books": {
        pages ??= createBookPageMaterial();
        let bottom = 0;
        for (const [index, volume] of (prop.volumes ?? []).entries()) {
          addBook(group, prop.id + "-volume-" + index, { ...volume, thickness: volume.height },
            [0, bottom, 0], 0, getCover(index, prop.finish), pages);
          bottom += volume.height;
        }
        break;
      }
      case "cushion": {
        let fabric = cushions.get(prop.finish);
        if (!fabric) {
          fabric = weave.clone();
          fabric.name = "interior-corner-modernist-wool-" + prop.finish.slice(1);
          fabric.color.set(prop.finish);
          cushions.set(prop.finish, fabric);
        }
        binding ??= new THREE.MeshStandardMaterial({ color: materialRoles.binding, roughness: 0.98 });
        addCushion(group, prop, fabric, binding);
        break;
      }
    }
  }
}
