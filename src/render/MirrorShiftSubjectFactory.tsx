import * as THREE from "three";
import type { MirrorShiftProp } from "../scenes/mirrorShiftGeometry";
import {
  MIRROR_SHIFT_PRESENTATION,
  type MirrorShiftPresentation,
} from "../scenes/presentation/mirrorShift";
import { addMirrorShiftStudioRoom, addStudioBox } from "./MirrorShiftStudioRoom";
import { createProceduralSurfaceMaterial } from "./ProceduralSurfaceMaterials";
import { toWorld } from "./rttUtils";
import { createFocusFriendlyMaterial, disposeTeachingSubjectResources } from "./TeachingMaterials";

type MirrorShiftGeometry = MirrorShiftPresentation["geometry"];

export type MirrorShiftAssetRequest = Readonly<{
  presentation: MirrorShiftPresentation;
}>;

const mirrorApertures = new WeakMap<THREE.Object3D, {
  receiver: THREE.Mesh;
  material: THREE.Material;
}>();

export const findMirrorShiftPhysicalSubject = (scene: THREE.Object3D): THREE.Object3D | null => {
  let subject: THREE.Object3D | null = null;
  scene.traverse((object) => {
    if (mirrorApertures.has(object)) subject = object;
  });
  return subject;
};

export const getMirrorShiftAperture = (subject: THREE.Object3D): THREE.Mesh | null =>
  mirrorApertures.get(subject)?.receiver ?? null;

function addMirrorAssembly(root: THREE.Group, { mirror }: MirrorShiftGeometry) {
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(toWorld(mirror.widthMm), toWorld(mirror.heightMm)),
    new THREE.MeshBasicMaterial({ color: "#35566f", side: THREE.DoubleSide }),
  );
  surface.name = "mirror-shift-mirror-surface";
  surface.position.set(toWorld(mirror.center.x), toWorld(mirror.center.y), toWorld(mirror.plane.point.z));
  mirrorApertures.set(root, { receiver: surface, material: surface.material });
  root.add(surface);

  const bronze = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.28, roughness: 0.34 });
  // Each cross-section interpolates both miter corners together. All offsets
  // grow outwards from the unchanged opening, including the inner return.
  const profile = [
    [0, 6, "#ae9370"],
    [0, -73, "#a78a55"],
    [0.10, -87, "#e0bf81"],
    [0.21, -82, "#755a3c"],
    [0.32, -112, "#af874a"],
    [0.52, -112, "#d4b07a"],
    [0.69, -92, "#826548"],
    [0.85, -98, "#af874a"],
    [1, -77, "#96784c"],
    [1, 6, "#755a3c"],
  ] as const;
  const cornerSigns = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  const bars = ["bottom", "right", "top", "left"] as const;
  const profileColors = profile.map(([, , color]) => new THREE.Color(color));

  bars.forEach((bar, index) => {
    const position: number[] = [];
    const color: number[] = [];
    const start = cornerSigns[index]!;
    const end = cornerSigns[(index + 1) % cornerSigns.length]!;
    const centerX = (start[0] + end[0]) * (mirror.widthMm + mirror.frameMm) / 4;
    const centerY = (start[1] + end[1]) * (mirror.heightMm + mirror.frameMm) / 4;
    const vertex = (corner: typeof start, section: number) => {
      const [offset, depth] = profile[section]!;
      const margin = offset * mirror.frameMm;
      position.push(
        toWorld(corner[0] * (mirror.widthMm / 2 + margin) - centerX),
        toWorld(corner[1] * (mirror.heightMm / 2 + margin) - centerY),
        toWorld(depth),
      );
      profileColors[section]!.toArray(color, color.length);
    };
    for (let section = 0; section < profile.length; section++) {
      const next = (section + 1) % profile.length;
      vertex(start, section);
      vertex(end, section);
      vertex(end, next);
      vertex(start, section);
      vertex(end, next);
      vertex(start, next);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, bronze);
    mesh.name = `mirror-shift-mirror-frame-${bar}`;
    mesh.position.set(toWorld(mirror.center.x + centerX), toWorld(mirror.center.y + centerY), toWorld(mirror.center.z));
    root.add(mesh);
  });
}

function addTallMarker(parent: THREE.Group, prop: MirrorShiftProp) {
  const { x, y, z } = prop.position;
  const { x: width, y: height, z: depth } = prop.dimensions;
  const blue = new THREE.MeshStandardMaterial({ color: "#2f5983", roughness: 0.51 });
  const paintedFace = createFocusFriendlyMaterial({
    pattern: "bands",
    primaryColor: prop.color,
    secondaryColor: "#4b72a2",
    repeat: [2, 3],
    roughness: 0.64,
    metalness: 0.04,
  });
  const edge = new THREE.MeshStandardMaterial({ color: "#163f71", roughness: 0.52 });
  const steel = new THREE.MeshStandardMaterial({ color: "#a4a7a6", roughness: 0.39, metalness: 0.45 });
  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(toWorld(width), toWorld(height), toWorld(depth)),
    [blue, blue, edge, edge, paintedFace, paintedFace],
  );
  cabinet.name = `mirror-shift-real-${prop.id}`;
  cabinet.position.set(toWorld(x), toWorld(y), toWorld(z));
  parent.add(cabinet);
  for (const direction of [-1, 1]) {
    const faceZ = z + direction * (depth / 2 + 4);
    for (const offset of [-height / 2 + 50, 85, height / 2 - 60]) {
      addStudioBox(parent, "mirror-shift-marker-door-rail", [width - 32, 30, 11], [x, y + offset, faceZ], edge);
    }
    for (const side of [-1, 1]) {
      addStudioBox(parent, "mirror-shift-marker-door-stile", [17, height - 110, 11],
        [x + side * (width / 2 - 30), y, faceZ], edge);
    }
    for (const offsetY of [-235, 345]) {
      addStudioBox(parent, "mirror-shift-marker-pull", [60, 12, 16], [x, y + offsetY, faceZ + direction * 9], steel);
    }
  }
}

function addRoundStool(parent: THREE.Group, prop: MirrorShiftProp) {
  const { x, y, z } = prop.position;
  // The original cylinder factory interpreted the X dimension as a radius.
  const radius = prop.dimensions.x;
  const floorY = y - prop.dimensions.y / 2;
  const seatY = floorY + prop.dimensions.y - 27;
  const timber = createProceduralSurfaceMaterial({
    pattern: "wood", color: "#f0a227", repeat: [0.7, 0.66], roughness: 0.65, normalStrength: 0.14,
  });
  const profile = [
    [0, -27], [radius - 19, -27], [radius - 5, -20], [radius, -9],
    [radius, 13], [radius - 8, 23], [radius - 21, 27], [0, 27],
  ] as const;
  const seatGeometry = new THREE.LatheGeometry(
    profile.map(([r, h]) => new THREE.Vector2(toWorld(r), toWorld(h))), 32,
  );
  // Keep the semantic stool origin at its calibrated center while the upper
  // seat is the first visible surface on a reflected ray.
  seatGeometry.translate(0, toWorld(seatY - y), 0);
  const seat = new THREE.Mesh(seatGeometry, timber);
  seat.name = `mirror-shift-real-${prop.id}`;
  seat.position.set(toWorld(x), toWorld(y), toWorld(z));
  parent.add(seat);

  const points: THREE.Vector3[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const join = (name: string, bottom: THREE.Vector3, top: THREE.Vector3, radiusA: number, radiusB: number) => {
    const axis = top.clone().sub(bottom);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(toWorld(radiusA), toWorld(radiusB), axis.length(), 10), timber);
    mesh.name = name;
    mesh.position.copy(bottom).addScaledVector(axis, 0.5);
    mesh.quaternion.setFromUnitVectors(up, axis.normalize());
    parent.add(mesh);
  };
  for (let leg = 0; leg < 3; leg++) {
    const angle = Math.PI * (leg * 2 / 3 + 1 / 2);
    const centerAt = (r: number, height: number) => new THREE.Vector3(
      toWorld(x + Math.cos(angle) * r), toWorld(height), toWorld(z + Math.sin(angle) * r),
    );
    const foot = centerAt(272, floorY + 5);
    const top = centerAt(192, seatY - 20);
    join("mirror-shift-stool-leg", foot, top, 27, 19);
    points.push(foot.clone().lerp(top, 0.33));
  }
  points.forEach((point, index) => join("mirror-shift-stool-stretcher", point, points[(index + 1) % points.length]!, 13, 13));
}

function addEquipmentBench(parent: THREE.Group, floorY: number) {
  const timber = createProceduralSurfaceMaterial({
    pattern: "wood", color: "#987256", repeat: [1.0, 0.65], roughness: 0.59, normalStrength: 0.18,
  });
  const darkWood = new THREE.MeshStandardMaterial({ color: "#66503f", roughness: 0.68 });
  const metal = new THREE.MeshStandardMaterial({ color: "#a28a63", roughness: 0.43, metalness: 0.36 });
  const casework = new THREE.MeshStandardMaterial({ color: "#434951", roughness: 0.76 });
  const z = 1700;
  const plinth = addStudioBox(parent, "mirror-shift-real-context-plinth", [1500, 357, 480], [0, floorY + 260, z], timber);
  // The drawer body is raised on legs around the retained plinth pivot.
  plinth.geometry.translate(0, toWorld(81.5), 0);
  addStudioBox(parent, "mirror-shift-real-context-plinth-top", [1560, 48, 520], [0, floorY + 544, z], timber);
  for (const x of [-666, 666]) {
    for (const depth of [-174, 174]) {
      addStudioBox(parent, "mirror-shift-bench-leg", [67, 168, 67], [x, floorY + 84, z + depth], darkWood);
    }
  }
  for (const x of [-352, 352]) {
    addStudioBox(parent, "mirror-shift-bench-drawer", [678, 195, 23], [x, floorY + 377, z - 241], darkWood);
    addStudioBox(parent, "mirror-shift-bench-pull", [113, 17, 26], [x, floorY + 386, z - 258], metal);
  }
  addStudioBox(parent, "mirror-shift-bench-film-case", [260, 71, 155], [-360, floorY + 603.5, z + 32], casework);
  addStudioBox(parent, "mirror-shift-bench-case-clasp", [33, 23, 6], [-360, floorY + 600, z - 48], metal);
}

/** Rebuild the same physical subject for each independent renderer. */
export const createMirrorShiftAssetGroup = ({ presentation }: MirrorShiftAssetRequest): THREE.Group => {
  const geometry = presentation.geometry;
  const root = new THREE.Group();
  root.name = "mirror-shift-subject";

  addMirrorShiftStudioRoom(root, geometry);
  addMirrorAssembly(root, geometry);

  const props = new THREE.Group();
  props.name = "mirror-shift-real-props";
  for (const prop of geometry.props) {
    if (prop.id === "round-stool") addRoundStool(props, prop);
    else addTallMarker(props, prop);
  }
  addEquipmentBench(props, geometry.floor.y);
  root.add(props);
  return root;
};

export const createMirrorShiftGroup = (): THREE.Group =>
  createMirrorShiftAssetGroup({ presentation: MIRROR_SHIFT_PRESENTATION });

export const disposeMirrorShiftGroup = (group: THREE.Group): void => {
  // A capture owner may still have its borrowed material installed when the
  // subject unmounts. Dispose only the aperture material built by this factory.
  const ownedAperture = mirrorApertures.get(group);
  if (ownedAperture) ownedAperture.receiver.material = ownedAperture.material;
  disposeTeachingSubjectResources(group);
};
