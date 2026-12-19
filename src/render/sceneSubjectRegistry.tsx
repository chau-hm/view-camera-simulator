/* eslint-disable react-refresh/only-export-components */
import type { ComponentType } from "react";
import * as THREE from "three";
import type { Bounds3 } from "../types/optics";
import type { SceneDefinition } from "../types/scene";
import type { SceneVariationSubjectInput } from "../types/sceneVariation";
import architectureRiseGeometry from "../scenes/architectureRiseGeometry";
import tableTiltGeometry from "../scenes/tableTiltGeometry";
import shelfSwingGeometry from "../scenes/shelfSwingGeometry";
import {
  ArchitectureRiseSubject,
  ObliqueArchitectureSubject,
  ArchitectureForegroundSubject,
  FocusFundamentalsSubject,
  InteriorCornerSubject,
  StillLifeStudioSubject,
  ObliqueTabletopSubject,
  MirrorShiftSubject,
  MacroSpecimenSubject,
  MacroDepthOfFieldSubject,
  MacroObliquePlaneSubject,
  MacroCompoundMovementsSubject,
  ShelfSwingSubject,
  TableTiltSubject,
  ViewCameraAnatomySubject,
} from "./SceneAssetSubjects";
import {
  ARCHITECTURE_RISE_ASSET_KEY,
  ARCHITECTURE_FOREGROUND_ASSET_KEY,
  INTERIOR_CORNER_ASSET_KEY,
  STILL_LIFE_STUDIO_ASSET_KEY,
  OBLIQUE_TABLETOP_ASSET_KEY,
  FOCUS_FUNDAMENTALS_ASSET_KEY,
  VIEW_CAMERA_ANATOMY_ASSET_KEY,
  MIRROR_SHIFT_ASSET_KEY,
  MACRO_BELLOWS_EXTENSION_ASSET_KEY,
  MACRO_DEPTH_OF_FIELD_ASSET_KEY,
  MACRO_OBLIQUE_PLANE_ASSET_KEY,
  MACRO_COMPOUND_MOVEMENTS_ASSET_KEY,
  OBLIQUE_ARCHITECTURE_ASSET_KEY,
  SHELF_SWING_ASSET_KEY,
  TABLE_TILT_ASSET_KEY,
  createRegisteredSceneAsset,
  disposeRegisteredSceneAsset,
  type SceneAssetRequestMap,
} from "./assets/sceneAssetRegistry";
import {
  ARCHITECTURE_RISE_PRESENTATION,
} from "../scenes/presentation/architectureRise";
import { OBLIQUE_ARCHITECTURE_PRESENTATION } from "../scenes/presentation/obliqueArchitecture";
import { TABLE_TILT_PRESENTATION } from "../scenes/presentation/tableTilt";
import { SHELF_SWING_PRESENTATION } from "../scenes/presentation/shelfSwing";
import { ARCHITECTURE_FOREGROUND_PRESENTATION } from "../scenes/presentation/architectureForeground";
import { COURTYARD_RENDER_EXTENT_V1 } from "../scenes/presentation/architectureForeground";
import { INTERIOR_CORNER_PRESENTATION } from "../scenes/presentation/interiorCorner";
import {
  STILL_LIFE_STUDIO_PRESENTATION,
  STILL_LIFE_STUDIO_PRESENTATION_LIGHTING,
} from "../scenes/presentation/stillLifeStudio";
import { OBLIQUE_TABLETOP_PRESENTATION } from "../scenes/presentation/obliqueTabletop";
import { FOCUS_FUNDAMENTALS_PRESENTATION } from "../scenes/presentation/focusFundamentals";
import { VIEW_CAMERA_ANATOMY_PRESENTATION } from "../scenes/presentation/viewCameraAnatomy";
import { MIRROR_SHIFT_PRESENTATION } from "../scenes/presentation/mirrorShift";
import {
  MACRO_BELLOWS_EXTENSION_PRESENTATION,
  MACRO_BELLOWS_WATCH_LIGHTING_PROFILE,
} from "../scenes/presentation/macroBellowsExtension";
import { MACRO_DEPTH_OF_FIELD_PRESENTATION } from "../scenes/presentation/macroDepthOfField";
import { MACRO_OBLIQUE_PLANE_PRESENTATION } from "../scenes/presentation/macroObliquePlane";
import { MACRO_COMPOUND_MOVEMENTS_PRESENTATION } from "../scenes/presentation/macroCompoundMovements";
import { CameraMovementsSubject } from "./CameraMovementsSubjectFactory";
import {
  createCameraMovementLatticeAsset,
  disposeCameraMovementLatticeAsset,
} from "./cameraMovementLatticeAssetConsumer";
import {
  CAMERA_MOVEMENT_LATTICE_GEOMETRY_ID,
  cameraMovementsGroupOptionsFromPresentation,
} from "./assets/CameraMovementLatticeAsset";
import {
  CAMERA_MOVEMENT_BASELINE_PRESENTATION,
  type CameraMovementLatticePresentation,
} from "../scenes/presentation/understandingCameraMovements";
import type {
  PresentationLightingContext,
  ScenePresentationLightingIntent,
} from "./presentationLighting";
import { TEACHING_PRESENTATION_LIGHTING_PROFILE } from "./presentationLightingContract";
import { toWorld } from "./rttUtils";
import {
  CAMERA_MOVEMENT_SCENE_CALIBRATION,
  type CameraMovementPresentationRegion,
} from "../scenes/cameraMovementSceneCalibration";
import { CAMERA_MOVEMENT_LATTICE } from "../scenes/cameraMovementLatticeGeometry";
import obliqueArchitectureGeometry from "../scenes/obliqueArchitectureGeometry";
import architectureForegroundGeometry from "../scenes/architectureForegroundGeometry";
import obliqueTabletopGeometry from "../scenes/obliqueTabletopGeometry";
import { obliqueTabletopRenderBounds } from "../scenes/presentation/obliqueTabletopStudioExtent";
import interiorCornerGeometry from "../scenes/interiorCornerGeometry";
import { resolveMirrorShiftStudioRenderBounds } from "./MirrorShiftStudioRoom";
import { resolveMirrorShiftPresentationLighting } from "./mirrorShiftLighting";

export type RegisteredSceneSubjectProps = SceneVariationSubjectInput & {
  scene: SceneDefinition;
};

type SceneSubjectRegistrationBase = {
  SceneSubject: ComponentType<RegisteredSceneSubjectProps>;
  createRttGroup: (options?: SceneSubjectRttOptions) => THREE.Group;
  /** Optional subject bounds used for RTT clipping, independent of inspection bounds. */
  rttBounds?: Bounds3;
  /** Shared presentation-light placement for this registered subject. */
  presentationLighting?: ScenePresentationLightingIntent;
  resolvePresentationLighting?: (
    context: PresentationLightingContext,
  ) => ScenePresentationLightingIntent | undefined;
  showReferenceCamera?: boolean;
  resolveShowReferenceCamera?: (options?: SceneSubjectRttOptions) => boolean;
  canonicalLattice?: {
    geometryId: string;
    edgeCount: number;
  };
  resolveCanonicalLattice?: (options?: SceneSubjectRttOptions) => {
    geometryId: string;
    geometryKey: string;
    presentationKey: string;
    edgeCount: number;
    bounds: CameraMovementLatticePresentation["subjectBoundsWorldMm"];
  };
};

/** Scene-level integration delegates asset cleanup to the asset registry. */
export type SceneSubjectRegistration = SceneSubjectRegistrationBase & {
  disposeRttGroup: (group: THREE.Group) => void;
};

export type SceneSubjectRttOptions = SceneVariationSubjectInput & {
  presentationRegion?: CameraMovementPresentationRegion;
  cameraMovementPresentation?: CameraMovementLatticePresentation;
};

/** Owner-issued proof for the one bounded courtyard pilot. The token is also
 * registered in a WeakMap, so copying these display fields cannot recreate it. */
export type RegisteredCourtyardSubjectWitness = Readonly<{
  sceneId: "architecture-foreground";
  assetId: string;
  assetImplementationId: string;
  declarationVersion: number;
  subjectGeneration: number;
  ownerSlotIdentity: string;
  variationIdentity: string;
  resolvedMaterialIdentity: string;
  photographicMeshCount: number;
  measuredBoundsMm: Readonly<{
    min: Readonly<{ x: number; y: number; z: number }>;
    max: Readonly<{ x: number; y: number; z: number }>;
  }>;
  identity: string;
}>;

type RegisteredRttSubjectOwnerRecord = Readonly<{
  sceneId: string;
  group: THREE.Group;
  ownerSlot: RegisteredRttSubjectOwnerSlot;
  ownerSlotIdentity: string;
  assetId: string;
  assetImplementationId: string;
  subjectGeneration: number;
  variationIdentity: string;
}>;

/** Stable per-renderer subject slot. Replacements in the same slot revoke the prior subject. */
export type RegisteredRttSubjectOwnerSlot = object;

const registeredRttSubjectOwnerByGroup = new WeakMap<THREE.Group, RegisteredRttSubjectOwnerRecord>();
const registeredRttSubjectOwnerBySlot = new WeakMap<RegisteredRttSubjectOwnerSlot, RegisteredRttSubjectOwnerRecord>();
const registeredRttSubjectOwnerSlotIdentity = new WeakMap<RegisteredRttSubjectOwnerSlot, string>();
const courtyardWitnessOwner = new WeakMap<object, Readonly<{
  scene: THREE.Scene;
  group: THREE.Group;
  owner: RegisteredRttSubjectOwnerRecord;
}>>();
let registeredRttSubjectGeneration = 0;
let registeredRttSubjectOwnerSlotSequence = 0;

const getOwnerSlotIdentity = (ownerSlot: RegisteredRttSubjectOwnerSlot): string => {
  const existing = registeredRttSubjectOwnerSlotIdentity.get(ownerSlot);
  if (existing) return existing;
  registeredRttSubjectOwnerSlotSequence += 1;
  const identity = `registered-rtt-owner-slot-${registeredRttSubjectOwnerSlotSequence}`;
  registeredRttSubjectOwnerSlotIdentity.set(ownerSlot, identity);
  return identity;
};

const variationIdentityOf = (options?: SceneSubjectRttOptions): string =>
  options?.variationDescriptor ? JSON.stringify(options.variationDescriptor.identity) : "canonical";

const materialIdentityOf = (group: THREE.Group): string => {
  const identities: string[] = [];
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      identities.push(`${object.name}:${material.name}:${material.uuid}`);
    }
  });
  const materialSignature = identities.sort().join("|");
  let hash = 0x811c9dc5;
  for (let index = 0; index < materialSignature.length; index += 1) {
    hash = Math.imul(hash ^ materialSignature.charCodeAt(index), 0x01000193);
  }
  return `materials-v1:${identities.length}:${(hash >>> 0).toString(16).padStart(8, "0")}`;
};

const visibleThroughParents = (object: THREE.Object3D, ancestor: THREE.Object3D): boolean => {
  let current: THREE.Object3D | null = object;
  while (current) {
    if (!current.visible) return false;
    if (current === ancestor) return true;
    current = current.parent;
  }
  return false;
};

const hasVisibleMaterial = (material: THREE.Material): boolean => {
  const opacity = "opacity" in material && typeof material.opacity === "number" ? material.opacity : 1;
  return material.visible && opacity > 0;
};

const toMillimetres = (value: THREE.Vector3) => ({
  x: value.x * 1000,
  y: value.y * 1000,
  z: value.z * 1000,
});

/** Validate only the exact registered group after its owner has mounted it in the RTT scene. */
export const validateMountedCourtyardSubject = (
  scene: THREE.Scene,
  group: THREE.Group,
  variationIdentity: string,
): Readonly<{ witness: RegisteredCourtyardSubjectWitness | null; reason: string }> => {
  const owner = registeredRttSubjectOwnerByGroup.get(group);
  if (!owner || owner.sceneId !== "architecture-foreground" || owner.assetId !== ARCHITECTURE_FOREGROUND_ASSET_KEY) {
    return { witness: null, reason: "registered-asset-identity-mismatch" };
  }
  if (owner.group !== group || registeredRttSubjectOwnerBySlot.get(owner.ownerSlot) !== owner || group.parent !== scene) {
    return { witness: null, reason: "mounted-subject-lifetime-unqualified" };
  }
  if (owner.variationIdentity !== variationIdentity) {
    return { witness: null, reason: "variation-identity-mismatch" };
  }
  if (owner.assetImplementationId !== group.userData.assetImplementationId) {
    return { witness: null, reason: "asset-implementation-mismatch" };
  }
  if (owner.assetImplementationId === "unidentified-implementation") {
    return { witness: null, reason: "asset-implementation-unidentified" };
  }

  scene.updateMatrixWorld(true);
  group.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3().setFromObject(group);
  if (bounds.isEmpty() || ![bounds.min.x, bounds.min.y, bounds.min.z, bounds.max.x, bounds.max.y, bounds.max.z].every(Number.isFinite)) {
    return { witness: null, reason: "mounted-bounds-unmeasurable" };
  }
  const measuredBoundsMm = Object.freeze({
    min: Object.freeze(toMillimetres(bounds.min)),
    max: Object.freeze(toMillimetres(bounds.max)),
  });
  const declaration = COURTYARD_RENDER_EXTENT_V1.bounds;
  const contained = (["x", "y", "z"] as const).every((axis) =>
    measuredBoundsMm.min[axis] >= declaration.min[axis] &&
    measuredBoundsMm.max[axis] <= declaration.max[axis]);
  if (!contained) return { witness: null, reason: "mounted-bounds-outside-declaration" };

  const courtyard = group.getObjectByName("architecture-foreground-courtyard-environment");
  if (!courtyard || !visibleThroughParents(courtyard, group)) {
    return { witness: null, reason: "courtyard-not-photographically-participating" };
  }
  const photographicMeshes: THREE.Mesh[] = [];
  courtyard.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.geometry.getAttribute("position") || !visibleThroughParents(object, group)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.length > 0 && materials.some(hasVisibleMaterial)) photographicMeshes.push(object);
  });
  if (photographicMeshes.length === 0) {
    return { witness: null, reason: "courtyard-has-no-photographic-meshes" };
  }

  const resolvedMaterialIdentity = materialIdentityOf(group);
  const witness: RegisteredCourtyardSubjectWitness = Object.freeze({
    sceneId: "architecture-foreground",
    assetId: owner.assetId,
    assetImplementationId: owner.assetImplementationId,
    declarationVersion: COURTYARD_RENDER_EXTENT_V1.version,
    subjectGeneration: owner.subjectGeneration,
    ownerSlotIdentity: owner.ownerSlotIdentity,
    variationIdentity: owner.variationIdentity,
    resolvedMaterialIdentity,
    photographicMeshCount: photographicMeshes.length,
    measuredBoundsMm,
    identity: [owner.assetId, owner.assetImplementationId, owner.subjectGeneration, owner.ownerSlotIdentity,
      owner.variationIdentity, resolvedMaterialIdentity].join(":"),
  });
  courtyardWitnessOwner.set(witness, { scene, group, owner });
  return { witness, reason: "mounted-ownership-qualified" };
};

export const isCurrentMountedCourtyardWitness = (
  witness: RegisteredCourtyardSubjectWitness | undefined,
  sceneId: string,
  variationIdentity: string,
  expectedOwnerSlot?: RegisteredRttSubjectOwnerSlot,
): boolean => {
  if (!witness) return false;
  const owner = courtyardWitnessOwner.get(witness);
  return Boolean(
    owner && sceneId === witness.sceneId && owner.scene === owner.group.parent &&
    owner.owner === registeredRttSubjectOwnerBySlot.get(owner.owner.ownerSlot) &&
    (!expectedOwnerSlot || owner.owner.ownerSlot === expectedOwnerSlot) &&
    owner.owner.group === owner.group && owner.owner.subjectGeneration === witness.subjectGeneration &&
    owner.owner.ownerSlotIdentity === witness.ownerSlotIdentity &&
    owner.owner.variationIdentity === variationIdentity && witness.variationIdentity === variationIdentity &&
    witness.declarationVersion === COURTYARD_RENDER_EXTENT_V1.version,
  );
};

export const ArchitectureRiseRegisteredSubject = ({
  scene,
  variationDescriptor,
}: RegisteredSceneSubjectProps) => (
  <>
    <ArchitectureRiseSubject variationDescriptor={variationDescriptor} />
    {scene.focusTargets.map((target) => (
      <mesh
        key={target.id}
        name={`architecture-focus-target-${target.id}`}
        position={[
          toWorld(target.worldPosition.x),
          toWorld(target.worldPosition.y),
          toWorld(target.worldPosition.z),
        ]}
      >
        <sphereGeometry args={[toWorld(50), 16, 16]} />
        <meshStandardMaterial color="#ef4444" />
      </mesh>
    ))}
  </>
);

export const ObliqueArchitectureRegisteredSubject = () => (
  <ObliqueArchitectureSubject />
);

export const ArchitectureForegroundRegisteredSubject = ({
  scene,
  variationDescriptor,
}: RegisteredSceneSubjectProps) => (
  <>
    <ArchitectureForegroundSubject variationDescriptor={variationDescriptor} />
    {scene.focusTargets.map((target) => (
      <mesh
        key={target.id}
        name={`architecture-foreground-focus-target-${target.id}`}
        position={[
          toWorld(target.worldPosition.x),
          toWorld(target.worldPosition.y),
          toWorld(target.worldPosition.z),
        ]}
      >
        <sphereGeometry args={[toWorld(42), 12, 12]} />
        <meshStandardMaterial color="#ef4444" />
      </mesh>
    ))}
  </>
);

const architectureLightingTargetMm = {
  x: architectureRiseGeometry.building.center.x,
  y: architectureRiseGeometry.building.center.y,
  z: architectureRiseGeometry.facade.frontFacadeZ,
} as const;

const tableTiltLightingTargetMm = {
  x: tableTiltGeometry.tabletop.center.x,
  y: tableTiltGeometry.tabletopTopSurfacePlane.point.y,
  z: tableTiltGeometry.tabletop.center.z,
} as const;

const cameraMovementsLightingTargetMm = {
  ...CAMERA_MOVEMENT_BASELINE_PRESENTATION.lightingTargetWorldMm,
} as const;

const shelfSwingLightingTargetMm = {
  ...shelfSwingGeometry.middleSubject.focusDetailProbeWorld,
};

// Place the existing shared key on the aisle side near the glazed end.
// X and Z here start in the same local basis as the bookstore assembly.
const shelfSwingWindowKeyOffsetWorld = new THREE.Vector3(3.45, 3.25, -3.25).applyAxisAngle(
  new THREE.Vector3(0, 1, 0),
  THREE.MathUtils.degToRad(shelfSwingGeometry.middleSubject.yawDeg),
);

const shelfSwingBookstoreLighting = {
  ...TEACHING_PRESENTATION_LIGHTING_PROFILE,
  id: "shelf-swing-bookstore",
  fill: { skyColor: "#f9fbff", groundColor: "#a39c90", intensity: 1.11 },
  key: { ...TEACHING_PRESENTATION_LIGHTING_PROFILE.key, color: "#fff3e2", intensity: 1.07 },
} as const;

const obliqueArchitectureLightingTargetMm = {
  ...(obliqueArchitectureGeometry.focusTargets[1]?.worldPosition ??
    obliqueArchitectureGeometry.focusTargets[0].worldPosition),
} as const;

const architectureForegroundLightingTargetMm = {
  x: architectureForegroundGeometry.building.center.x,
  y: architectureForegroundGeometry.building.center.y,
  z: architectureForegroundGeometry.facade.frontFacadeZ,
} as const;

const obliqueTabletopLightingTargetMm = {
  ...obliqueTabletopGeometry.middleBoardMarker.worldPosition,
} as const;

const interiorCornerLightingTargetMm = {
  ...interiorCornerGeometry.focusTargets[1].worldPosition,
} as const;

const mirrorShiftPresentationLighting = resolveMirrorShiftPresentationLighting();

const macroBellowsExtensionRttAssetRequest: SceneAssetRequestMap[
  typeof MACRO_BELLOWS_EXTENSION_ASSET_KEY
] = Object.freeze({ presentation: MACRO_BELLOWS_EXTENSION_PRESENTATION });
const macroDepthOfFieldRttAssetRequest: SceneAssetRequestMap[
  typeof MACRO_DEPTH_OF_FIELD_ASSET_KEY
] = Object.freeze({ presentation: MACRO_DEPTH_OF_FIELD_PRESENTATION });
const macroObliquePlaneRttAssetRequest: SceneAssetRequestMap[
  typeof MACRO_OBLIQUE_PLANE_ASSET_KEY
] = Object.freeze({ presentation: MACRO_OBLIQUE_PLANE_PRESENTATION });
const macroCompoundMovementsRttAssetRequest: SceneAssetRequestMap[
  typeof MACRO_COMPOUND_MOVEMENTS_ASSET_KEY
] = Object.freeze({ presentation: MACRO_COMPOUND_MOVEMENTS_PRESENTATION });

const mirrorShiftRttAssetRequest: SceneAssetRequestMap[
  typeof MIRROR_SHIFT_ASSET_KEY
] = Object.freeze({
  presentation: MIRROR_SHIFT_PRESENTATION,
});

export const sceneSubjectRegistry = {
  "macro-bellows-extension": {
    SceneSubject: MacroSpecimenSubject,
    createRttGroup: () =>
      createRegisteredSceneAsset(
        MACRO_BELLOWS_EXTENSION_ASSET_KEY,
        macroBellowsExtensionRttAssetRequest,
      ),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(MACRO_BELLOWS_EXTENSION_ASSET_KEY, group),
    rttBounds: MACRO_BELLOWS_EXTENSION_PRESENTATION.geometry.macroBellowsExtensionWatchBoundsMm,
    presentationLighting: {
      targetMm: MACRO_BELLOWS_EXTENSION_PRESENTATION.geometry.MACRO_BELLOWS_WATCH.dialDatumMm,
      // The source viewer's key is 22/21/36 mm from its origin. The watch's
      // root faces the opposite world-Z direction in this scene.
      keyOffsetWorld: { x: 0.22, y: 0.21, z: -0.36 },
      profile: MACRO_BELLOWS_WATCH_LIGHTING_PROFILE,
    },
  },
  "macro-depth-of-field": {
    SceneSubject: MacroDepthOfFieldSubject,
    createRttGroup: () =>
      createRegisteredSceneAsset(
        MACRO_DEPTH_OF_FIELD_ASSET_KEY,
        macroDepthOfFieldRttAssetRequest,
      ),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(MACRO_DEPTH_OF_FIELD_ASSET_KEY, group),
    rttBounds: MACRO_DEPTH_OF_FIELD_PRESENTATION.geometry.macroDepthOfFieldSubjectBoundsMm,
    presentationLighting: {
      targetMm: MACRO_DEPTH_OF_FIELD_PRESENTATION.geometry.MACRO_DEPTH_SPECIMEN_CENTER_MM,
      // Opposing open recesses and the underside see little or no direct key.
      // Use one fixed fill for this specimen in both views, at every aperture.
      profile: {
        ...TEACHING_PRESENTATION_LIGHTING_PROFILE,
        id: "macro-depth-of-field",
        fill: { skyColor: "#ffffff", groundColor: "#d1d6de", intensity: 1.35 },
        key: { ...TEACHING_PRESENTATION_LIGHTING_PROFILE.key, intensity: 1.65 },
      },
      keyOffsetWorld: { x: -2.5, y: 3.5, z: -2.5 },
    },
  },
  "macro-oblique-plane": {
    SceneSubject: MacroObliquePlaneSubject,
    createRttGroup: () =>
      createRegisteredSceneAsset(
        MACRO_OBLIQUE_PLANE_ASSET_KEY,
        macroObliquePlaneRttAssetRequest,
      ),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(MACRO_OBLIQUE_PLANE_ASSET_KEY, group),
    rttBounds: MACRO_OBLIQUE_PLANE_PRESENTATION.geometry.macroObliquePlaneSubjectBoundsMm,
    presentationLighting: {
      targetMm: MACRO_OBLIQUE_PLANE_PRESENTATION.geometry.MACRO_OBLIQUE_PLATE_CENTER_MM,
      keyOffsetWorld: { x: -2.5, y: 3.5, z: -4.5 },
    },
  },
  "macro-compound-movements": {
    SceneSubject: MacroCompoundMovementsSubject,
    createRttGroup: () =>
      createRegisteredSceneAsset(
        MACRO_COMPOUND_MOVEMENTS_ASSET_KEY,
        macroCompoundMovementsRttAssetRequest,
      ),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(MACRO_COMPOUND_MOVEMENTS_ASSET_KEY, group),
    rttBounds: MACRO_COMPOUND_MOVEMENTS_PRESENTATION.geometry.macroCompoundMovementsSubjectBoundsMm,
    presentationLighting: {
      targetMm: MACRO_COMPOUND_MOVEMENTS_PRESENTATION.geometry.macroCompoundMovementsLightingTargetMm,
      keyOffsetWorld: { x: -2.5, y: 3.5, z: -4.5 },
    },
  },
  "view-camera-anatomy": {
    SceneSubject: ViewCameraAnatomySubject,
    createRttGroup: () =>
      createRegisteredSceneAsset(VIEW_CAMERA_ANATOMY_ASSET_KEY, {
        presentation: VIEW_CAMERA_ANATOMY_PRESENTATION,
      }),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(VIEW_CAMERA_ANATOMY_ASSET_KEY, group),
    rttBounds: VIEW_CAMERA_ANATOMY_PRESENTATION.geometry.bounds,
    presentationLighting: {
      targetMm: VIEW_CAMERA_ANATOMY_PRESENTATION.centerMm,
      keyOffsetWorld: { x: -1.8, y: 2.5, z: -2.2 },
    },
  },
  "understanding-camera-movements": {
    SceneSubject: CameraMovementsSubject,
    createRttGroup: (options) => {
      const presentation =
        options?.cameraMovementPresentation ??
        CAMERA_MOVEMENT_BASELINE_PRESENTATION;
      return createCameraMovementLatticeAsset(
        cameraMovementsGroupOptionsFromPresentation(
          presentation,
          options?.presentationRegion,
        ),
      );
    },
    disposeRttGroup: disposeCameraMovementLatticeAsset,
    showReferenceCamera:
      CAMERA_MOVEMENT_SCENE_CALIBRATION.presentation.showReferenceCamera,
    resolveShowReferenceCamera: (options) =>
      (
        options?.cameraMovementPresentation ??
        CAMERA_MOVEMENT_BASELINE_PRESENTATION
      ).showReferenceCamera,
    canonicalLattice: {
      geometryId: CAMERA_MOVEMENT_LATTICE_GEOMETRY_ID,
      edgeCount: CAMERA_MOVEMENT_LATTICE.edges.length,
    },
    resolveCanonicalLattice: (options) => {
      const presentation =
        options?.cameraMovementPresentation ??
        CAMERA_MOVEMENT_BASELINE_PRESENTATION;
      return {
        geometryId: presentation.geometryId,
        geometryKey: presentation.geometryKey,
        presentationKey: presentation.presentationKey,
        edgeCount: presentation.lattice.edges.length,
        bounds: presentation.subjectBoundsWorldMm,
      };
    },
    presentationLighting: {
      targetMm: cameraMovementsLightingTargetMm,
      keyOffsetWorld: { x: -2, y: 2.5, z: -2 },
    },
    resolvePresentationLighting: ({ cameraMovementPresentation }) => ({
      targetMm: { ...cameraMovementPresentation.lightingTargetWorldMm },
      keyOffsetWorld: { x: -2, y: 2.5, z: -2 },
    }),
  },
  "focus-fundamentals-two-targets": {
    SceneSubject: FocusFundamentalsSubject,
    createRttGroup: () =>
      createRegisteredSceneAsset(FOCUS_FUNDAMENTALS_ASSET_KEY, {
        presentation: FOCUS_FUNDAMENTALS_PRESENTATION,
      }),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(FOCUS_FUNDAMENTALS_ASSET_KEY, group),
    presentationLighting: {
      targetMm: FOCUS_FUNDAMENTALS_PRESENTATION.geometry.objectCenterMm,
      keyOffsetWorld: { x: -2.5, y: 3.5, z: -2 },
    },
  },
  "architecture-rise": {
    SceneSubject: ArchitectureRiseRegisteredSubject,
    createRttGroup: (options) =>
      createRegisteredSceneAsset(ARCHITECTURE_RISE_ASSET_KEY, {
        presentation: ARCHITECTURE_RISE_PRESENTATION,
        variationDescriptor: options?.variationDescriptor,
      }),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(ARCHITECTURE_RISE_ASSET_KEY, group),
    presentationLighting: {
      targetMm: architectureLightingTargetMm,
      keyOffsetWorld: { x: -3, y: 4, z: -4.5 },
    },
  },
  "architecture-foreground": {
    SceneSubject: ArchitectureForegroundRegisteredSubject,
    createRttGroup: (options) =>
      createRegisteredSceneAsset(ARCHITECTURE_FOREGROUND_ASSET_KEY, {
        presentation: ARCHITECTURE_FOREGROUND_PRESENTATION,
        variationDescriptor: options?.variationDescriptor,
      }),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(ARCHITECTURE_FOREGROUND_ASSET_KEY, group),
    presentationLighting: {
      targetMm: architectureForegroundLightingTargetMm,
      keyOffsetWorld: { x: -2.5, y: 3.5, z: -2.5 },
    },
  },
  "oblique-architecture": {
    SceneSubject: ObliqueArchitectureRegisteredSubject,
    createRttGroup: () =>
      createRegisteredSceneAsset(OBLIQUE_ARCHITECTURE_ASSET_KEY, {
        presentation: OBLIQUE_ARCHITECTURE_PRESENTATION,
      }),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(OBLIQUE_ARCHITECTURE_ASSET_KEY, group),
    presentationLighting: {
      targetMm: obliqueArchitectureLightingTargetMm,
      keyOffsetWorld: { x: -2.5, y: 3.5, z: -2.5 },
    },
  },
  "table-tilt": {
    SceneSubject: TableTiltSubject,
    createRttGroup: (options) =>
      createRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, {
        presentation: TABLE_TILT_PRESENTATION,
        variationDescriptor: options?.variationDescriptor,
      }),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(TABLE_TILT_ASSET_KEY, group),
    presentationLighting: {
      targetMm: tableTiltLightingTargetMm,
      keyOffsetWorld: { x: -4.2, y: 1.82, z: 2.04 },
      profile: {
        ...TEACHING_PRESENTATION_LIGHTING_PROFILE,
        id: "table-tilt-studio-daylight",
        fill: { skyColor: "#fffbf3", groundColor: "#b3a090", intensity: 1.14 },
        key: { ...TEACHING_PRESENTATION_LIGHTING_PROFILE.key, color: "#ffe7c8", intensity: 1.07 },
      },
    },
  },
  "shelf-swing": {
    SceneSubject: ShelfSwingSubject,
    createRttGroup: (options) =>
      createRegisteredSceneAsset(SHELF_SWING_ASSET_KEY, {
        presentation: SHELF_SWING_PRESENTATION,
        variationDescriptor: options?.variationDescriptor,
      }),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(SHELF_SWING_ASSET_KEY, group),
    presentationLighting: {
      targetMm: shelfSwingLightingTargetMm,
      keyOffsetWorld: shelfSwingWindowKeyOffsetWorld,
      profile: shelfSwingBookstoreLighting,
    },
  },
  "oblique-tabletop": {
    SceneSubject: ObliqueTabletopSubject,
    rttBounds: obliqueTabletopRenderBounds,
    createRttGroup: (options) =>
      createRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, {
        presentation: OBLIQUE_TABLETOP_PRESENTATION,
        variationDescriptor: options?.variationDescriptor,
      }),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(OBLIQUE_TABLETOP_ASSET_KEY, group),
    presentationLighting: {
      targetMm: obliqueTabletopLightingTargetMm,
      // The key direction meets the west glazing. This is a shared
      // presentation approximation rather than simulated light transmission.
      keyOffsetWorld: { x: -8.8, y: 2.7, z: 0 },
      profile: {
        ...TEACHING_PRESENTATION_LIGHTING_PROFILE,
        id: "oblique-tabletop-studio-daylight",
        fill: { skyColor: "#f9f8ef", groundColor: "#a99f90", intensity: 1.05 },
        key: {
          ...TEACHING_PRESENTATION_LIGHTING_PROFILE.key,
          color: "#fff1dd",
          intensity: 1.75,
        },
      },
    },
  },
  "mirror-shift": {
    SceneSubject: MirrorShiftSubject,
    createRttGroup: () =>
      createRegisteredSceneAsset(
        MIRROR_SHIFT_ASSET_KEY,
        mirrorShiftRttAssetRequest,
      ),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(MIRROR_SHIFT_ASSET_KEY, group),
    rttBounds: resolveMirrorShiftStudioRenderBounds(MIRROR_SHIFT_PRESENTATION.geometry),
    presentationLighting: mirrorShiftPresentationLighting,
  },
  "interior-corner": {
    SceneSubject: InteriorCornerSubject,
    createRttGroup: (options) =>
      createRegisteredSceneAsset(INTERIOR_CORNER_ASSET_KEY, {
        presentation: INTERIOR_CORNER_PRESENTATION,
        variationDescriptor: options?.variationDescriptor,
      }),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(INTERIOR_CORNER_ASSET_KEY, group),
    presentationLighting: {
      targetMm: interiorCornerLightingTargetMm,
      keyOffsetWorld: { x: -2.5, y: 3.5, z: -2.5 },
    },
  },
  "still-life-studio": {
    SceneSubject: StillLifeStudioSubject,
    createRttGroup: (options) =>
      createRegisteredSceneAsset(STILL_LIFE_STUDIO_ASSET_KEY, {
        presentation: STILL_LIFE_STUDIO_PRESENTATION,
        variationDescriptor: options?.variationDescriptor,
      }),
    disposeRttGroup: (group) =>
      disposeRegisteredSceneAsset(STILL_LIFE_STUDIO_ASSET_KEY, group),
    rttBounds: STILL_LIFE_STUDIO_PRESENTATION.geometry.stillLifeStudioSceneBounds,
    presentationLighting: STILL_LIFE_STUDIO_PRESENTATION_LIGHTING,
  },
} as const satisfies Record<string, SceneSubjectRegistration>;

export const getSceneSubjectRegistration = (
  sceneId: string,
): SceneSubjectRegistration | undefined =>
  sceneSubjectRegistry[sceneId as keyof typeof sceneSubjectRegistry];

export const getRegisteredSceneSubject = (sceneId: string) =>
  getSceneSubjectRegistration(sceneId)?.SceneSubject;

export const createRegisteredRttSubject = (
  sceneId: string,
  options?: SceneSubjectRttOptions,
  ownerSlot: RegisteredRttSubjectOwnerSlot = {},
): THREE.Group | null => {
  const registration = getSceneSubjectRegistration(sceneId);
  const group = registration?.createRttGroup(options) ?? null;
  if (!registration || !group) return null;
  const assetId = sceneId === "architecture-foreground" ? ARCHITECTURE_FOREGROUND_ASSET_KEY : `scene:${sceneId}`;
  const owner: RegisteredRttSubjectOwnerRecord = Object.freeze({
    sceneId,
    group,
    ownerSlot,
    ownerSlotIdentity: getOwnerSlotIdentity(ownerSlot),
    assetId,
    assetImplementationId: typeof group.userData.assetImplementationId === "string"
      ? group.userData.assetImplementationId
      : "unidentified-implementation",
    subjectGeneration: ++registeredRttSubjectGeneration,
    variationIdentity: variationIdentityOf(options),
  });
  registeredRttSubjectOwnerByGroup.set(group, owner);
  registeredRttSubjectOwnerBySlot.set(ownerSlot, owner);
  return group;
};

export const disposeRegisteredRttSubject = (
  sceneId: string,
  group: THREE.Group,
): void => {
  const owner = registeredRttSubjectOwnerByGroup.get(group);
  if (owner && registeredRttSubjectOwnerBySlot.get(owner.ownerSlot) === owner) {
    registeredRttSubjectOwnerBySlot.delete(owner.ownerSlot);
  }
  registeredRttSubjectOwnerByGroup.delete(group);
  getSceneSubjectRegistration(sceneId)?.disposeRttGroup(group);
};
