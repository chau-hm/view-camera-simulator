import * as THREE from "three";
import type { CameraMovementPresentationRegion } from "../scenes/cameraMovementSceneCalibration";
import type { DerivedOpticsState, Bounds3 } from "../types/optics";
import type { SceneDefinition } from "../types/scene";
import type { SceneVariationDescriptor } from "../types/sceneVariation";
import { COURTYARD_RENDER_EXTENT_V1 } from "../scenes/presentation/architectureForeground";
import {
  updateMirrorShiftCameraReflection,
} from "./MirrorShiftSubjectFactory";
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
  type SceneSubjectRttOptions,
} from "./sceneSubjectRegistry";
import { configureTeachingShadowParticipation } from "./TeachingLighting";
import { configureMirrorShiftRttShadowParticipation } from "./mirrorShiftShadowParticipation";

export type GroundGlassSceneProfileContext = Readonly<{
  scene: SceneDefinition;
  cameraMovementPresentation: CameraMovementLatticePresentation;
  presentationRegion: CameraMovementPresentationRegion;
  variationDescriptor?: SceneVariationDescriptor;
  /** Internal request remains disabled until mounted identity and lifecycle are qualified. */
  courtyardExtent?: CourtyardExtentRequest;
}>;

/** The public renderer remains on legacy bounds until mounted-asset identity and
 * certificate lifecycle are coupled to subject ownership. */
export type CourtyardExtentRequest = Readonly<{ enabled: boolean; version: number }>;

export function resolveCourtyardRenderExtent(context: GroundGlassSceneProfileContext): Readonly<{ bounds: Bounds3; reason: string }> {
  const request = context.courtyardExtent;
  const reason = !request ? "not-declared" : !request.enabled ? "disabled" :
    context.scene.id !== COURTYARD_RENDER_EXTENT_V1.sceneId ? "ineligible-scene" :
    request.version !== COURTYARD_RENDER_EXTENT_V1.version ? "unsupported-version" :
    "mounted-identity-unqualified";
  return { bounds: context.scene.bounds, reason };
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
  dispose: () => void;
}>;

export type GroundGlassSceneProfile = Readonly<{
  /** Optional subject identity included in development render-sanity diagnostics. */
  renderSanityIdentity?: string;
  configureRttShadowParticipation: (group: THREE.Group) => void;
  mountSubject: (
    scene: THREE.Scene,
    context: GroundGlassSceneProfileContext,
  ) => MountedGroundGlassSceneSubject | null;
  resolveRenderBounds: (context: GroundGlassSceneProfileContext) => Bounds3;
}>;

type GroundGlassSceneProfileDefinition = Readonly<{
  resolveSubjectOptions?: (
    context: GroundGlassSceneProfileContext,
  ) => SceneSubjectRttOptions;
  mountSubject?: (
    scene: THREE.Scene,
    context: GroundGlassSceneProfileContext,
    options: SceneSubjectRttOptions | undefined,
  ) => MountedGroundGlassSceneSubject | null;
  configureRttShadowParticipation?: (group: THREE.Group) => void;
  resolveRenderBounds?: (context: GroundGlassSceneProfileContext) => Bounds3;
}>;

const mountRegisteredSubject = (
  scene: THREE.Scene,
  context: GroundGlassSceneProfileContext,
  options: SceneSubjectRttOptions | undefined,
): MountedGroundGlassSceneSubject | null => {
  const subjectGroup = createRegisteredRttSubject(context.scene.id, options);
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
  configureRttShadowParticipation: (group) => {
    configureTeachingShadowParticipation(group);
    definition.configureRttShadowParticipation?.(group);
  },
  mountSubject: (scene, context) => {
    const resolvedOptions = definition.resolveSubjectOptions?.(context);
    const options = context.variationDescriptor
      ? { ...resolvedOptions, variationDescriptor: context.variationDescriptor }
      : resolvedOptions;
    if (definition.mountSubject) {
      return definition.mountSubject(scene, context, options);
    }
    return mountRegisteredSubject(scene, context, options);
  },
  resolveRenderBounds: (context) =>
    definition.resolveRenderBounds?.(context) ??
    getSceneSubjectRegistration(context.scene.id)?.rttBounds ??
    context.scene.bounds,
});

const ordinarySceneProfile = createProfile();

const architectureForegroundProfile = createProfile({
  resolveRenderBounds: (context) => resolveCourtyardRenderExtent(context).bounds,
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

const mirrorShiftSceneProfile = createProfile({
  configureRttShadowParticipation: configureMirrorShiftRttShadowParticipation,
  mountSubject: (scene, context, options) => {
    const mounted = mountRegisteredSubject(scene, context, options);
    if (!mounted) return null;

    return {
      ...mounted,
      update: ({ opticsState }) => {
        updateMirrorShiftCameraReflection(
          mounted.group,
          opticsState.cameraRigTransform.rigOriginWorld,
          opticsState.cameraBodyLocalGeometry.lensCenterLocal.x,
        );
      },
    };
  },
});

const groundGlassSceneProfiles: Readonly<
  Partial<Record<string, GroundGlassSceneProfile>>
> = {
  "architecture-foreground": architectureForegroundProfile,
  "understanding-camera-movements": cameraMovementSceneProfile,
  "mirror-shift": mirrorShiftSceneProfile,
};

export const getGroundGlassSceneProfile = (
  scene: SceneDefinition,
): GroundGlassSceneProfile =>
  groundGlassSceneProfiles[scene.id] ?? ordinarySceneProfile;
