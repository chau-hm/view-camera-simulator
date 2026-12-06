import * as THREE from "three";
import type { CameraMovementPresentationRegion } from "../scenes/cameraMovementSceneCalibration";
import type { DerivedOpticsState, Bounds3 } from "../types/optics";
import type { SceneDefinition } from "../types/scene";
import type { SceneVariationDescriptor } from "../types/sceneVariation";
import { COURTYARD_RENDER_EXTENT_V1 } from "../scenes/presentation/architectureForeground";
import type { CameraMovementLatticePresentation } from "../scenes/presentation/understandingCameraMovements";
import {
  mountCameraMovementRttSubject,
  unmountCameraMovementRttSubject,
  updateCameraMovementRttSubjectTarget,
} from "./cameraMovementRttSubjectLifecycle";
import type { RttLatticeRuntimeInfo } from "./cameraMovementLatticeRuntime";
import {
  createRegisteredRttSubject,
  disposeRegisteredRttSubject,
  getSceneSubjectRegistration,
  isCurrentMountedCourtyardWitness,
  validateMountedCourtyardSubject,
  type RegisteredCourtyardSubjectWitness,
  type RegisteredRttSubjectOwnerSlot,
  type SceneSubjectRttOptions,
} from "./sceneSubjectRegistry";
import { configureTeachingShadowParticipation } from "./TeachingLighting";

export type GroundGlassSceneProfileContext = Readonly<{
  scene: SceneDefinition;
  cameraMovementPresentation: CameraMovementLatticePresentation;
  presentationRegion: CameraMovementPresentationRegion;
  variationDescriptor?: SceneVariationDescriptor;
  /** Internal opt-in intent; it carries no bounds and never authorizes extension by itself. */
  courtyardExtent?: CourtyardExtentRequest;
  /** Accepted owner-issued extent snapshot, if mounted validation completed. */
  renderExtent?: GroundGlassRenderExtentSnapshot;
}>;

export type CourtyardExtentRequest = Readonly<{ enabled: boolean; version: number }>;

export type GroundGlassRenderExtentSnapshot = Readonly<{
  policy: "legacy" | "extended";
  version: number;
  bounds: Bounds3;
  identity: string;
  reason: string;
  assetId?: string;
  assetImplementationId?: string;
  subjectGeneration?: number;
  ownerSlotIdentity?: string;
  variationIdentity?: string;
  resolvedMaterialIdentity?: string;
  photographicMeshCount?: number;
  measuredBoundsMm?: Bounds3;
}>;

export function resolveCourtyardRenderExtent(
  context: GroundGlassSceneProfileContext,
  witness?: RegisteredCourtyardSubjectWitness,
  expectedOwnerSlot?: RegisteredRttSubjectOwnerSlot,
): Readonly<{ bounds: Bounds3; policy: "legacy" | "extended"; reason: string }> {
  const request = context.courtyardExtent;
  const legacy = (reason: string) => ({ bounds: context.scene.bounds, policy: "legacy" as const, reason });
  if (!request) return legacy("not-requested");
  if (!request.enabled) return legacy("disabled");
  if (context.scene.id !== COURTYARD_RENDER_EXTENT_V1.sceneId) return legacy("ineligible-scene");
  if (request.version !== COURTYARD_RENDER_EXTENT_V1.version) return legacy("unsupported-version");
  const variationIdentity = context.variationDescriptor
    ? JSON.stringify(context.variationDescriptor.identity)
    : "canonical";
  if (!witness || !isCurrentMountedCourtyardWitness(witness, context.scene.id, variationIdentity, expectedOwnerSlot)) {
    return legacy("mounted-subject-unqualified");
  }
  const snapshot = context.renderExtent;
  if (!snapshot || snapshot.policy !== "extended" || snapshot.version !== request.version ||
      snapshot.identity !== witness.identity || snapshot.assetId !== witness.assetId ||
      snapshot.assetImplementationId !== witness.assetImplementationId ||
      snapshot.subjectGeneration !== witness.subjectGeneration ||
      snapshot.ownerSlotIdentity !== witness.ownerSlotIdentity ||
      snapshot.variationIdentity !== witness.variationIdentity ||
      snapshot.resolvedMaterialIdentity !== witness.resolvedMaterialIdentity ||
      snapshot.photographicMeshCount !== witness.photographicMeshCount ||
      JSON.stringify(snapshot.measuredBoundsMm) !== JSON.stringify(witness.measuredBoundsMm) ||
      JSON.stringify(snapshot.bounds) !== JSON.stringify(COURTYARD_RENDER_EXTENT_V1.bounds)) {
    return legacy("awaiting-owner-accepted-request");
  }
  return { bounds: COURTYARD_RENDER_EXTENT_V1.bounds, policy: "extended", reason: "mounted-ownership-qualified" };
}

export type GroundGlassSceneProfileUpdateContext =
  GroundGlassSceneProfileContext &
    Readonly<{
      opticsState: DerivedOpticsState;
    }>;

export type MountedGroundGlassSceneSubject = Readonly<{
  group: THREE.Group;
  runtimeInfo?: RttLatticeRuntimeInfo;
  update?: (context: GroundGlassSceneProfileUpdateContext) => void;
  renderExtentWitness?: RegisteredCourtyardSubjectWitness;
  renderExtentValidationReason?: string;
  dispose: () => void;
}>;

export type GroundGlassSceneProfile = Readonly<{
  /** Optional subject identity included in development render-sanity diagnostics. */
  renderSanityIdentity?: string;
  configureRttShadowParticipation: (group: THREE.Group) => void;
  mountSubject: (
    scene: THREE.Scene,
    context: GroundGlassSceneProfileContext,
    ownerSlot?: RegisteredRttSubjectOwnerSlot,
  ) => MountedGroundGlassSceneSubject | null;
  resolveRenderBounds: (
    context: GroundGlassSceneProfileContext,
    witness?: RegisteredCourtyardSubjectWitness,
    ownerSlot?: RegisteredRttSubjectOwnerSlot,
  ) => Bounds3;
}>;

type GroundGlassSceneProfileDefinition = Readonly<{
  resolveSubjectOptions?: (
    context: GroundGlassSceneProfileContext,
  ) => SceneSubjectRttOptions;
  mountSubject?: (
    scene: THREE.Scene,
    context: GroundGlassSceneProfileContext,
    options: SceneSubjectRttOptions | undefined,
    ownerSlot?: RegisteredRttSubjectOwnerSlot,
  ) => MountedGroundGlassSceneSubject | null;
  resolveRenderBounds?: (
    context: GroundGlassSceneProfileContext,
    witness?: RegisteredCourtyardSubjectWitness,
    ownerSlot?: RegisteredRttSubjectOwnerSlot,
  ) => Bounds3;
}>;

const mountRegisteredSubject = (
  scene: THREE.Scene,
  context: GroundGlassSceneProfileContext,
  options: SceneSubjectRttOptions | undefined,
  ownerSlot?: RegisteredRttSubjectOwnerSlot,
): MountedGroundGlassSceneSubject | null => {
  const subjectGroup = createRegisteredRttSubject(context.scene.id, options, ownerSlot);
  if (!subjectGroup) return null;

  scene.add(subjectGroup);
  return {
    group: subjectGroup,
    dispose: () => {
      scene.remove(subjectGroup);
      disposeRegisteredRttSubject(context.scene.id, subjectGroup);
    },
  };
};

const createProfile = (
  definition: GroundGlassSceneProfileDefinition = {},
): GroundGlassSceneProfile => ({
  configureRttShadowParticipation: configureTeachingShadowParticipation,
  mountSubject: (scene, context, ownerSlot) => {
    const resolvedOptions = definition.resolveSubjectOptions?.(context);
    const options = context.variationDescriptor
      ? { ...resolvedOptions, variationDescriptor: context.variationDescriptor }
      : resolvedOptions;
    if (definition.mountSubject) {
      return definition.mountSubject(scene, context, options, ownerSlot);
    }
    return mountRegisteredSubject(scene, context, options, ownerSlot);
  },
  resolveRenderBounds: (context, witness, ownerSlot) =>
    definition.resolveRenderBounds?.(context, witness, ownerSlot) ??
    getSceneSubjectRegistration(context.scene.id)?.rttBounds ??
    context.scene.bounds,
});

const ordinarySceneProfile = createProfile();

const architectureForegroundProfile = createProfile({
  mountSubject: (scene, context, options, ownerSlot) => {
    const mounted = mountRegisteredSubject(scene, context, options, ownerSlot);
    if (!mounted) return null;
    const variationIdentity = context.variationDescriptor
      ? JSON.stringify(context.variationDescriptor.identity)
      : "canonical";
    const validation = validateMountedCourtyardSubject(scene, mounted.group, variationIdentity);
    return {
      ...mounted,
      renderExtentWitness: validation.witness ?? undefined,
      renderExtentValidationReason: validation.reason,
    };
  },
  resolveRenderBounds: (context, witness, ownerSlot) => resolveCourtyardRenderExtent(context, witness, ownerSlot).bounds,
});

const cameraMovementSceneProfile = createProfile({
  resolveSubjectOptions: ({ cameraMovementPresentation, presentationRegion }) => ({
    cameraMovementPresentation,
    presentationRegion,
  }),
  mountSubject: (scene, context) => {
    const mounted = mountCameraMovementRttSubject(
      scene,
      context.cameraMovementPresentation,
      context.presentationRegion,
    );
    return {
      group: mounted.group,
      runtimeInfo: mounted.runtimeInfo,
      update: ({ cameraMovementPresentation, presentationRegion }) => {
        updateCameraMovementRttSubjectTarget(
          mounted,
          cameraMovementPresentation,
          presentationRegion,
        );
      },
      dispose: () => unmountCameraMovementRttSubject(mounted),
    };
  },
  resolveRenderBounds: ({ cameraMovementPresentation }) =>
    cameraMovementPresentation.subjectBoundsWorldMm,
});

const groundGlassSceneProfiles: Readonly<
  Partial<Record<string, GroundGlassSceneProfile>>
> = {
  "architecture-foreground": architectureForegroundProfile,
  "understanding-camera-movements": cameraMovementSceneProfile,
};

export const getGroundGlassSceneProfile = (
  scene: SceneDefinition,
): GroundGlassSceneProfile =>
  groundGlassSceneProfiles[scene.id] ?? ordinarySceneProfile;
