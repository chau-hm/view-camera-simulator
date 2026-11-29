import * as THREE from "three";
import type { MirrorShiftProp } from "../scenes/mirrorShiftGeometry";
import {
  MIRROR_SHIFT_PRESENTATION,
  type MirrorShiftPresentation,
} from "../scenes/presentation/mirrorShift";
import { toWorld } from "./rttUtils";
import {
  createFocusFriendlyMaterial,
  disposeTeachingSubjectResources,
} from "./TeachingMaterials";

const material = (color: string, options: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: 0.78,
    metalness: 0.05,
    ...options,
  });

const addBox = (
  parent: THREE.Object3D,
  name: string,
  position: { x: number; y: number; z: number },
  dimensions: { x: number; y: number; z: number },
  meshMaterial: THREE.Material,
): THREE.Mesh => {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(
      toWorld(dimensions.x),
      toWorld(dimensions.y),
      toWorld(dimensions.z),
    ),
    meshMaterial,
  );
  mesh.name = name;
  mesh.position.set(toWorld(position.x), toWorld(position.y), toWorld(position.z));
  parent.add(mesh);
  return mesh;
};

const addCylinder = (
  parent: THREE.Object3D,
  name: string,
  position: { x: number; y: number; z: number },
  dimensions: { x: number; y: number },
  meshMaterial: THREE.Material,
): THREE.Mesh => {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(
      toWorld(dimensions.x),
      toWorld(dimensions.x),
      toWorld(dimensions.y),
      32,
    ),
    meshMaterial,
  );
  mesh.name = name;
  mesh.position.set(toWorld(position.x), toWorld(position.y), toWorld(position.z));
  parent.add(mesh);
  return mesh;
};

type MirrorShiftGeometry = MirrorShiftPresentation["geometry"];

export type MirrorShiftAssetRequest = Readonly<{
  presentation: MirrorShiftPresentation;
}>;

const addWallAndFloor = (root: THREE.Group, geometry: MirrorShiftGeometry): void => {
  const wallMaterial = material("#cbd5e1", { roughness: 0.92 });
  const wallDepthMm = 260;
  const wallZ = geometry.mirror.plane.point.z + 140;
  const sideOffsetX =
    geometry.mirror.widthMm / 2 +
    geometry.mirror.frameMm +
    geometry.wall.sidePanelWidthMm / 2;

  addBox(
    root,
    "mirror-shift-wall-left",
    { x: -sideOffsetX, y: geometry.wall.centerY, z: wallZ },
    {
      x: geometry.wall.sidePanelWidthMm,
      y: geometry.wall.heightMm,
      z: wallDepthMm,
    },
    wallMaterial,
  );
  addBox(
    root,
    "mirror-shift-wall-right",
    { x: sideOffsetX, y: geometry.wall.centerY, z: wallZ },
    {
      x: geometry.wall.sidePanelWidthMm,
      y: geometry.wall.heightMm,
      z: wallDepthMm,
    },
    wallMaterial,
  );
  addBox(
    root,
    "mirror-shift-wall-top",
    {
      x: 0,
      y: geometry.wall.topPanelCenterY,
      z: wallZ,
    },
    {
      x: geometry.wall.widthMm,
      y: geometry.wall.topPanelHeightMm,
      z: wallDepthMm,
    },
    wallMaterial,
  );
  addBox(
    root,
    "mirror-shift-wall-bottom",
    {
      x: 0,
      y: (geometry.floor.y + geometry.mirror.innerBounds.min.y) / 2,
      z: wallZ,
    },
    {
      x: geometry.wall.widthMm,
      y: geometry.mirror.innerBounds.min.y - geometry.floor.y,
      z: wallDepthMm,
    },
    wallMaterial,
  );

  const floorMaterial = material("#e2e8f0", { roughness: 0.95, metalness: 0 });
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(
      toWorld(geometry.floor.widthMm),
      toWorld(geometry.floor.depthMm),
    ),
    floorMaterial,
  );
  floor.name = "mirror-shift-floor";
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(
    0,
    toWorld(geometry.floor.y),
    toWorld(geometry.floor.centerZ),
  );
  root.add(floor);
};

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

const addMirrorAperture = (root: THREE.Group, geometry: MirrorShiftGeometry): void => {
  const { mirror } = geometry;
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(toWorld(mirror.widthMm), toWorld(mirror.heightMm)),
    new THREE.MeshBasicMaterial({
      color: "#35566f",
      side: THREE.DoubleSide,
    }),
  );
  surface.name = "mirror-shift-mirror-surface";
  surface.position.set(
    toWorld(mirror.center.x),
    toWorld(mirror.center.y),
    toWorld(mirror.plane.point.z),
  );
  mirrorApertures.set(root, { receiver: surface, material: surface.material });
  root.add(surface);

  const frameMaterial = new THREE.MeshBasicMaterial({ color: "#e2e8f0" });
  const frameDepthMm = 120;
  const frameZ = mirror.plane.point.z - 55;
  const framedWidth = mirror.widthMm + mirror.frameMm * 2;
  const horizontalBarSize = { x: framedWidth, y: mirror.frameMm, z: frameDepthMm };
  const verticalBarSize = { x: mirror.frameMm, y: mirror.heightMm, z: frameDepthMm };

  addBox(
    root,
    "mirror-shift-mirror-frame-top",
    { x: mirror.center.x, y: mirror.center.y + mirror.heightMm / 2 + mirror.frameMm / 2, z: frameZ },
    horizontalBarSize,
    frameMaterial,
  );
  addBox(
    root,
    "mirror-shift-mirror-frame-bottom",
    { x: mirror.center.x, y: mirror.center.y - mirror.heightMm / 2 - mirror.frameMm / 2, z: frameZ },
    horizontalBarSize,
    frameMaterial,
  );
  addBox(
    root,
    "mirror-shift-mirror-frame-left",
    { x: mirror.center.x - mirror.widthMm / 2 - mirror.frameMm / 2, y: mirror.center.y, z: frameZ },
    verticalBarSize,
    frameMaterial,
  );
  addBox(
    root,
    "mirror-shift-mirror-frame-right",
    { x: mirror.center.x + mirror.widthMm / 2 + mirror.frameMm / 2, y: mirror.center.y, z: frameZ },
    verticalBarSize,
    frameMaterial,
  );
};

const addProp = (
  parent: THREE.Object3D,
  prop: MirrorShiftProp,
): void => {
  const propMaterial =
    prop.shape === "box"
      ? createFocusFriendlyMaterial({
          pattern: "bands",
          primaryColor: prop.color,
          secondaryColor: "#f3f7fb",
          repeat: [3, 5],
          roughness: 0.78,
          metalness: 0.05,
        })
      : material(prop.color, {
          roughness: 0.78,
        });
  const name = `mirror-shift-real-${prop.id}`;
  if (prop.shape === "cylinder") {
    addCylinder(parent, name, prop.position, prop.dimensions, propMaterial);
    return;
  }

  addBox(parent, name, prop.position, prop.dimensions, propMaterial);
  const detailMaterial = material("#eff6ff", {
    roughness: 0.6,
  });
  const detailDepth = prop.dimensions.z / 2 + 4;
  for (const [index, offsetY] of [-320, 40].entries()) {
    const realDetailPosition = {
      x: prop.position.x,
      y: prop.position.y + offsetY,
      z: prop.position.z - detailDepth,
    };
    addBox(
      parent,
      `${name}-detail-${index + 1}`,
      realDetailPosition,
      { x: prop.dimensions.x * 0.7, y: 42, z: 12 },
      detailMaterial,
    );
  }
};

const mirrorShiftContextPropDimensions = { x: 1500, y: 520, z: 480 } as const;

const addMirrorShiftContextProp = (
  parent: THREE.Object3D,
  geometry: MirrorShiftGeometry,
): void => {
  const contextMaterial = createFocusFriendlyMaterial({
    pattern: "bands",
    primaryColor: "#64748b",
    secondaryColor: "#cbd5e1",
    repeat: [3, 2],
    roughness: 0.84,
  });
  const topMaterial = material("#e2e8f0", { roughness: 0.72 });
  const sourcePosition = {
    x: 0,
    y: geometry.floor.y + 260,
    z: 1700,
  };
  addBox(
    parent,
    "mirror-shift-real-context-plinth",
    sourcePosition,
    mirrorShiftContextPropDimensions,
    contextMaterial,
  );

  const sourceTopPosition = {
    x: sourcePosition.x,
    y: sourcePosition.y + mirrorShiftContextPropDimensions.y / 2 + 24,
    z: sourcePosition.z,
  };
  addBox(
    parent,
    "mirror-shift-real-context-plinth-top",
    sourceTopPosition,
    { x: mirrorShiftContextPropDimensions.x + 60, y: 48, z: mirrorShiftContextPropDimensions.z + 40 },
    topMaterial,
  );
};

/** Rebuild the same physical subject for each independent renderer. */
export const createMirrorShiftAssetGroup = ({
  presentation,
}: MirrorShiftAssetRequest): THREE.Group => {
  const geometry = presentation.geometry;
  const root = new THREE.Group();
  root.name = "mirror-shift-subject";

  addWallAndFloor(root, geometry);
  addMirrorAperture(root, geometry);

  const props = new THREE.Group();
  props.name = "mirror-shift-real-props";
  geometry.props.forEach((prop) => addProp(props, prop));
  addMirrorShiftContextProp(props, geometry);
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
