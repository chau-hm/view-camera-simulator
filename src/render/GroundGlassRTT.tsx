import React, { useEffect, useId, useLayoutEffect, useRef } from "react";
import { Canvas, createPortal, useFrame, useThree, type RootState } from "@react-three/fiber";
import * as THREE from "three";
import { CAMERA_CONSTANTS, isApertureValue } from "../utils/constants";
import { ACCEPTABLE_COC_DIAMETER_MM } from "../core/optics/physicalSharpness";
import { resolveGroundGlassRelativeIlluminance } from "../core/optics/groundGlassIlluminance";
import {
  readMacroSpecimenCageAngle,
  updateMacroSpecimenCageAngle,
} from "./MacroSpecimenSubjectFactory";
import {
  getMacroWatchCageAngle,
  shouldFreezeMacroWatchCageForCapture,
} from "./macroWatchCageClock";
import { useAppStore } from "../state/appStore";
import { ConceptualViewCamera } from "./ConceptualViewCamera";
import { getMirrorShiftAperture } from "./MirrorShiftSubjectFactory";
import { createMirrorShiftPlanarCapture } from "./mirrorShiftPlanarCapture";
import {
  bindMirrorShiftGroundGlassDepth,
  bindMirrorShiftGroundGlassFocus,
  createMirrorShiftGroundGlassDepthUniforms,
  createMirrorShiftGroundGlassFocusUniforms,
  mirrorShiftGroundGlassCocShader,
  mirrorShiftGroundGlassGatherShader,
} from "./mirrorShiftGroundGlassFocus";

const SKY_COLOR = new THREE.Color("#dfe5ec");
const GROUND_GLASS_GL_OPTIONS = { preserveDrawingBuffer: false } as const;
import { vecToWorld } from "./rttUtils";
import {
  createPresentationLightingRig,
  disposePresentationLightingRig,
  type PresentationLightingRig,
  updatePresentationLightingRig,
} from "./TeachingLighting";
import { resolveScenePresentationLighting } from "./presentationLighting";
import { PRESENTATION_SHADOW_MAP_TYPE } from "./presentationLightingContract";
import {
  CAMERA_MOVEMENT_BASELINE_PRESENTATION,
  resolveCameraMovementLatticePresentation,
} from "../scenes/presentation/understandingCameraMovements";
import {
  getGroundGlassSceneProfile,
  resolveCourtyardRenderExtent,
  type GroundGlassSceneProfile,
  type GroundGlassSceneProfileContext,
  type GroundGlassSceneProfileUpdateContext,
  type MountedGroundGlassSceneSubject,
} from "./groundGlassSceneProfiles";
import {
  configureGroundGlassCamera,
  readGroundGlassCameraPose,
} from "./configureGroundGlassCamera";
import { createGroundGlassDofRenderState } from "./groundGlassDofRenderState";
import {
  bindGroundGlassDofStateToCocMaterial,
  bindGroundGlassDofStateToGatherMaterial,
  bindGroundGlassPhysicalStateToComposite,
  synchronizeGroundGlassDofClipRange,
} from "./groundGlassShaderBindings";
import type { GroundGlassPhysicalRenderState } from "./groundGlassPhysicalRenderState";
import {
  groundGlassApertureGatherFragmentShader,
  groundGlassCompositeFragmentShader,
  groundGlassPhysicalCocFragmentShader,
  groundGlassVertexShader,
} from "./groundGlassDofShaderSources";
import type { DerivedOpticsState } from "../types/optics";
import type { SceneDefinition } from "../types/scene";
import type { SceneVariationDescriptor } from "../types/sceneVariation";
import type { EffectiveCameraMovementCalibration } from "../scenes/cameraMovementEffectiveCalibration";
import type { WebGLRenderer } from "three";
import { getRenderQualitySettings } from "./renderQuality";
import {
  getGroundGlassClipRangeWorld,
  resolveGroundGlassImageDistanceMm,
} from "./groundGlassRttScenes";
import {
  getGroundGlassDofVisualSettings,
  resolveGroundGlassDisplayOpticsState,
} from "./groundGlassVisualSettings";
import { analyzeGroundGlassRenderSanity } from "./groundGlassRenderSanity";
import { resolveGroundGlassRttDimensions } from "./groundGlassRttDimensions";
import { createGroundGlassRenderSanityStateKey } from "./groundGlassRenderSanityKey";
import {
  createGroundGlassRttResources,
  assertGroundGlassHdrColorTargets,
  resizeGroundGlassRttResources,
  type GroundGlassRttResources,
} from "./groundGlassRttResources";
import { withGroundGlassFrameState } from "./groundGlassFrameExecution";
import type {
  GroundGlassAcceptedRequestIdentity,
  GroundGlassFrameResult,
  GroundGlassRendererGenerationIdentity,
} from "./backend/groundGlassBackendContracts";
import type { GroundGlassRuntimeInfoObservationHandler } from "./groundGlassRuntimeObservation";
import type { GroundGlassCleanupOutcome } from "./groundGlassRenderHostState";
import {
  GroundGlassCleanupEvidenceCoordinator,
  observeGroundGlassCanvasRetirement,
  type GroundGlassCleanupOwner,
} from "./groundGlassCleanupEvidence";
import {
  resolveGroundGlassCocStorageMaxMm,
  type GroundGlassCocStorageFormat,
} from "./groundGlassCocTarget";
import { resolveGroundGlassVisualPipelineCapabilities } from "./backend/visualPipelineCapabilities";
import {
  FULL_GROUND_GLASS_INSPECTION_WINDOW,
  resolveSampledFilmDimensionsMm,
  type GroundGlassInspectionWindow,
} from "./groundGlassInspectionWindow";
import { resolveGroundGlassNaturalIlluminationRenderState } from "./groundGlassNaturalIllumination";
import {
  createWorldIlluminationRig,
  disposeWorldIlluminationRig,
  type WorldIlluminationRig,
} from "./worldIlluminationRig";
import {
  createWorldEnvironmentRig,
  disposeWorldEnvironmentRig,
  type WorldEnvironmentRig,
} from "./worldEnvironmentRig";
import { resolveSceneWorldIllumination } from "../scenes/illumination/sceneWorldIllumination";
import { resolveGroundGlassCoverageRenderState } from "./groundGlassCoverage";
import { resolveGroundGlassRttDisplayTransform } from "./groundGlassRttOrientation";
import {
  GroundGlassProfiler,
  isGroundGlassProfilingEnabled,
  type GroundGlassProfilingConfiguration,
} from "./groundGlassProfiling";
import type { GroundGlassPassId } from "./groundGlassPassGraph";
import {
  collectSceneGraphCapacity,
  isSceneCapacityProfilingEnabled,
  readSceneCapacityRendererResources,
} from "./sceneCapacityProfiling";
import type {
  GroundGlassRttChannel,
  GroundGlassRttRuntimeInfo,
  GroundGlassRttRuntimeInfoChangeHandler,
} from "./groundGlassRttDimensions";
import type { CameraMovementPresentationRegion } from "../scenes/cameraMovementSceneCalibration";
import {
  createGroundGlassRenderExtentPolicyIdentity,
  type GroundGlassRenderExtentIntent,
  type GroundGlassRenderExtentSnapshot,
} from "./groundGlassFrameRequest";
import type {
  RegisteredCourtyardSubjectWitness,
  RegisteredRttSubjectOwnerSlot,
} from "./sceneSubjectRegistry";

let latestGroundGlassSubjectGeneration = 0;

/** Synchronous, development-only observation of this frame's actual targets.
 * Target and texture references are borrowed: sample them only during the
 * callback and never retain or dispose them. Copy any values needed later. */
export type GroundGlassDevelopmentProbeFrame = Readonly<{
  renderer: WebGLRenderer;
  generation: GroundGlassRendererGenerationIdentity;
  request: GroundGlassAcceptedRequestIdentity;
  frameId: string;
  resourceGeneration: number;
  targets: Readonly<{
    scene: THREE.WebGLRenderTarget;
    far: THREE.WebGLRenderTarget;
    near: THREE.WebGLRenderTarget;
    composite: THREE.WebGLRenderTarget;
  }>;
  /** Borrowed signed classification target; kept outside `targets` so existing linear-color probes cannot misread it. */
  cocTarget: THREE.WebGLRenderTarget;
  /** Actual scene depth attachment; null means this frame used a fallback depth source. */
  depthTexture: THREE.DepthTexture | null;
  /** Borrowed resources from the actual, same-frame Mirror Shift reflection capture. */
  mirrorShiftReflection?: Readonly<{
    target: THREE.WebGLRenderTarget;
    camera: THREE.PerspectiveCamera;
  }>;
  depthSource: "scene-depth-texture" | "fallback-texture";
  cocStorageFormat: GroundGlassCocStorageFormat;
  cocStorageMaxMm: number;
  footprintStorageMaxMm: number;
  targetStorage: Readonly<Record<"scene" | "coc" | "far" | "near" | "composite", Readonly<{
    width: number;
    height: number;
    format: number;
    type: number;
    colorSpace: string;
    samples: number;
  }>>>;
  camera: Readonly<{
    near: number;
    far: number;
    projectionMatrix: readonly number[];
    projectionMatrixInverse: readonly number[];
    matrixWorld: readonly number[];
    matrixWorldInverse: readonly number[];
  }>;
  renderQuality: string;
  physical: GroundGlassPhysicalRenderState;
  displayExposure: number;
}>;

/** Opt-in browser qualification event. Consume borrowed frame/scene data synchronously. */
export type MirrorShiftPublicFrameProbe = Readonly<{
  frame: GroundGlassDevelopmentProbeFrame;
  scene: THREE.Scene;
  body: THREE.Group;
  previewMode: "raw" | "upright";
  inspectionWindow: GroundGlassInspectionWindow;
}>;

export type GroundGlassRTTProps = {
  opticsState: DerivedOpticsState;
  focalLengthMm: number;
  /** Explicit scene definition for bounds and focus-target projection. */
  scene: SceneDefinition;
  widthPx: number;
  heightPx: number;
  aperture?: number; // f-number for DOF calculations
  previewMode?: "raw" | "upright";
  rawDebug?: boolean;
  renderQuality?: import("../types/ui").RenderQualityProfile;
  /** Deprecated presentation input; loupe scaling is owned by GroundGlassStage. */
  zoomEnabled?: boolean;
  /** Top-origin RTT-source crop. Spatial effects resolve it into canonical rear-standard film millimetres. */
  inspectionWindow?: GroundGlassInspectionWindow;
  /** Independent RTT resource/diagnostic channel for comparison panes. */
  channel?: GroundGlassRttChannel;
  /** Explicit visual lattice presentation for comparison panes. */
  presentationRegion?: CameraMovementPresentationRegion;
  variationDescriptor?: SceneVariationDescriptor;
  /** Effective calibration selected by the application boundary. */
  effectiveCameraMovementCalibration?: EffectiveCameraMovementCalibration;
  /** Internal activation intent; only a mounted registry witness can resolve it. */
  courtyardExtentIntent?: GroundGlassRenderExtentIntent;
  /** Accepted immutable owner-issued render extent. */
  renderExtent?: GroundGlassRenderExtentSnapshot;
  onRenderExtentWitness?: (
    witness: RegisteredCourtyardSubjectWitness,
    sourceRequestIdentity: GroundGlassAcceptedRequestIdentity,
  ) => void;
  onRenderExtentWitnessRevoked?: (
    extentIdentity: string,
    sourceRequestIdentity: GroundGlassAcceptedRequestIdentity,
  ) => void;
  /** Application-owned diagnostics adapter. */
  onRuntimeInfoChange?: GroundGlassRttRuntimeInfoChangeHandler;
  /** Internal request/generation attribution used only by the M2 host. */
  onRuntimeObservation?: GroundGlassRuntimeInfoObservationHandler;
  /** Host generation/request identity; absent for direct legacy/test mounts. */
  rendererGeneration?: GroundGlassRendererGenerationIdentity;
  acceptedRequestIdentity?: GroundGlassAcceptedRequestIdentity;
  onAdapterStarted?: (generation: GroundGlassRendererGenerationIdentity) => void;
  onRendererMounted?: (
    generation: GroundGlassRendererGenerationIdentity,
    actualExecutionApi: "webgl" | "webgl2",
  ) => void;
  onFrameResult?: (result: GroundGlassFrameResult) => void;
  onAdapterDisposed?: (
    generation: GroundGlassRendererGenerationIdentity,
    outcome: GroundGlassCleanupOutcome,
    reason?: string,
  ) => void;
  /** Development fixture subject profile; ignored by production builds. */
  developmentSceneProfileOverride?: GroundGlassSceneProfile;
  /** Experimental HalfFloat color pipeline, ignored outside development builds. */
  developmentHdrColor?: boolean;
  /** Display-only linear exposure for the experimental HDR presentation. */
  developmentDisplayExposure?: number;
  /** Renderer-owned fixture resources; disposer runs before the mounted subject is removed. */
  developmentPrepareScene?: (scene: THREE.Scene, renderer: WebGLRenderer) => () => void;
  /** Borrowed render targets are observable only during this synchronous callback. */
  developmentProbeFrame?: (frame: GroundGlassDevelopmentProbeFrame) => void;
};

type GroundGlassCleanupOwnerCallbacks = Readonly<{
  onCleanupOwnerAcquired: (owner: GroundGlassCleanupOwner) => void;
  onCleanupOwnerCompleted: (
    owner: GroundGlassCleanupOwner,
    outcome: GroundGlassCleanupOutcome,
    reason?: string,
  ) => void;
}>;

const tupleMatches = (
  left: [number, number, number] | undefined,
  right: [number, number, number],
): boolean =>
  Boolean(left?.every((value, index) => Math.abs(value - right[index]) < 1e-9));

const matrixMatches = (
  left: readonly number[] | undefined,
  right: readonly number[],
): boolean =>
  Boolean(left?.length === right.length && left.every((value, index) => Math.abs(value - right[index]) < 1e-12));

function OffscreenRenderer({
  opticsState,
  focalLengthMm,
  scene: sceneDefinition,
  widthPx,
  heightPx,
  aperture = 11.0,
  previewMode = "raw",
  rawDebug = false,
  renderQuality = "standard",
  channel = "default",
  inspectionWindow: explicitInspectionWindow,
  presentationRegion: explicitPresentationRegion,
  variationDescriptor,
  courtyardExtentIntent,
  renderExtent,
  onRenderExtentWitness,
  onRenderExtentWitnessRevoked,
  effectiveCameraMovementCalibration,
  onRuntimeInfoChange,
  onRuntimeObservation,
  rendererGeneration,
  acceptedRequestIdentity,
  onRendererMounted,
  onFrameResult,
  onCleanupOwnerAcquired,
  onCleanupOwnerCompleted,
  developmentSceneProfileOverride,
  developmentHdrColor,
  developmentDisplayExposure,
  developmentPrepareScene,
  developmentProbeFrame,
}: GroundGlassRTTProps & GroundGlassCleanupOwnerCallbacks) {
  const hdrColor = import.meta.env.DEV && developmentHdrColor === true;
  // React gives each mounted renderer a stable identity without a module-level
  // mutable registry. It survives ordinary prop changes and is replaced only
  // when this OffscreenRenderer instance is actually remounted.
  const runtimeOwnerId = `ground-glass-rtt-owner-${useId()}`;
  const subjectOwnerSlotRef = useRef<RegisteredRttSubjectOwnerSlot>({});
  // single-frame flag to avoid repeating uniform-preparation warnings every frame
  const reportedUniformPreparationErrorRef = React.useRef<string | null>(null);
  const reportedCameraConfigurationErrorRef = React.useRef<string | null>(null);
  const lastRenderSanityStateKeyRef = React.useRef<string | null>(null);
  const sceneSubjectGenerationRef = React.useRef(0);
  const mountedSceneVariationIdentityRef = React.useRef<string | null>(null);
  const renderTarget = useRef<THREE.WebGLRenderTarget | null>(null);
  const mirrorCaptureRef = useRef<ReturnType<typeof createMirrorShiftPlanarCapture> | null>(null);
  const mirrorCaptureCount = useRef(0);
  const mirrorCaptureState = useRef<{
    subject: THREE.Object3D;
    body: THREE.Object3D;
    optics: DerivedOpticsState;
    aperture: number;
    focalLengthMm: number;
    projection: readonly number[];
    world: readonly number[];
  } | null>(null);
  const mirrorCameraBody = React.useMemo(() => {
    if (sceneDefinition.id !== "mirror-shift") return null;
    const group = new THREE.Group();
    group.visible = false;
    return group;
  }, [sceneDefinition.id]);
  const offscreenScene = useRef<THREE.Scene | null>(null);
  const groundGlassCamera = useRef<THREE.PerspectiveCamera | null>(null);
  const presentationRegionRef = useRef<CameraMovementPresentationRegion>("middle");
  const runtimeInfoRef = useRef<GroundGlassRttRuntimeInfo | null>(null);
  const runtimeInfoChangeRef = useRef(onRuntimeInfoChange);
  const runtimeObservationRef = useRef(onRuntimeObservation);
  const onRendererMountedRef = useRef(onRendererMounted);
  const onFrameResultRef = useRef(onFrameResult);
  const onRenderExtentWitnessRef = useRef(onRenderExtentWitness);
  const onRenderExtentWitnessRevokedRef = useRef(onRenderExtentWitnessRevoked);
  const lastRevokedExtentKeyRef = useRef<string | null>(null);
  const onCleanupOwnerAcquiredRef = useRef(onCleanupOwnerAcquired);
  const onCleanupOwnerCompletedRef = useRef(onCleanupOwnerCompleted);
  const rendererGenerationRef = useRef(rendererGeneration);
  const acceptedRequestIdentityRef = useRef(acceptedRequestIdentity);
  const frameSequenceRef = useRef(0);
  const webglContextLostRef = useRef(false);
  const contextLossReportedRequestIdRef = useRef<string | null>(null);
  runtimeInfoChangeRef.current = onRuntimeInfoChange;
  runtimeObservationRef.current = onRuntimeObservation;
  onRendererMountedRef.current = onRendererMounted;
  onFrameResultRef.current = onFrameResult;
  onRenderExtentWitnessRef.current = onRenderExtentWitness;
  onRenderExtentWitnessRevokedRef.current = onRenderExtentWitnessRevoked;
  onCleanupOwnerAcquiredRef.current = onCleanupOwnerAcquired;
  onCleanupOwnerCompletedRef.current = onCleanupOwnerCompleted;
  rendererGenerationRef.current = rendererGeneration;
  acceptedRequestIdentityRef.current = acceptedRequestIdentity;

  const { gl } = useThree();
  const variationIdentityKey = variationDescriptor
    ? JSON.stringify(variationDescriptor.identity)
    : null;
  const reportCleanupOwnerAcquired = React.useCallback((owner: GroundGlassCleanupOwner) => {
    onCleanupOwnerAcquiredRef.current?.(owner);
  }, []);
  const reportCleanupOwnerCompleted = React.useCallback((
    owner: GroundGlassCleanupOwner,
    outcome: GroundGlassCleanupOutcome,
    reason?: string,
  ) => {
    onCleanupOwnerCompletedRef.current?.(owner, outcome, reason);
  }, []);
  const reportWebGlContextLost = React.useCallback(() => {
    webglContextLostRef.current = true;
    const currentGeneration = rendererGenerationRef.current;
    const currentRequest = acceptedRequestIdentityRef.current;
    if (
      !currentGeneration ||
      !currentRequest ||
      contextLossReportedRequestIdRef.current === currentRequest.requestId
    ) return;
    contextLossReportedRequestIdRef.current = currentRequest.requestId;
    onFrameResultRef.current?.({
      status: "failed",
      generation: currentGeneration,
      request: currentRequest,
      failedStage: null,
      failureReason: "WebGL context lost",
    });
  }, []);

  useLayoutEffect(() => {
    frameSequenceRef.current = 0;
    if (!rendererGeneration) return;
    const context = gl.getContext();
    const actualExecutionApi =
      typeof WebGL2RenderingContext !== "undefined" &&
      context instanceof WebGL2RenderingContext
        ? "webgl2"
        : "webgl";
    onRendererMountedRef.current?.(rendererGeneration, actualExecutionApi);

    const canvas = gl.domElement;
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      reportWebGlContextLost();
    };
    const handleContextRestored = () => {
      webglContextLostRef.current = false;
      contextLossReportedRequestIdRef.current = null;
    };
    canvas.addEventListener("webglcontextlost", handleContextLost, false);
    canvas.addEventListener("webglcontextrestored", handleContextRestored, false);
    return () => {
      canvas.removeEventListener("webglcontextlost", handleContextLost, false);
      canvas.removeEventListener("webglcontextrestored", handleContextRestored, false);
    };
  }, [gl, rendererGeneration, reportWebGlContextLost]);
  const presentationRegion = explicitPresentationRegion ?? "middle";
  presentationRegionRef.current = presentationRegion;
  const cameraMovementPresentation = effectiveCameraMovementCalibration
    ? resolveCameraMovementLatticePresentation(effectiveCameraMovementCalibration)
    : CAMERA_MOVEMENT_BASELINE_PRESENTATION;
  const resolvedSceneId = sceneDefinition.id;
  const sceneProfile =
    import.meta.env.DEV && developmentSceneProfileOverride
      ? developmentSceneProfileOverride
      : getGroundGlassSceneProfile(sceneDefinition);
  const { maximumBlurRadiusPx } = getGroundGlassDofVisualSettings(resolvedSceneId);
  const profilingEnabled = isGroundGlassProfilingEnabled();
  const sceneCapacityProfilingEnabled = isSceneCapacityProfilingEnabled();
  const rttRendererMetricsEnabled =
    import.meta.env.DEV &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("rttDiagnostics") === "1";
  const lastRendererStatsSampleAtRef = useRef(-Infinity);

  useEffect(() => {
    if (!rttRendererMetricsEnabled) return;
    const renderer = gl as WebGLRenderer;
    const previousAutoReset = renderer.info.autoReset;
    renderer.info.autoReset = false;
    return () => {
      renderer.info.autoReset = previousAutoReset;
      renderer.info.reset();
    };
  }, [gl, rttRendererMetricsEnabled]);

  useEffect(() => () => {
    if (!import.meta.env.DEV) return;
    const canvas = gl.domElement;
    if (typeof canvas.removeAttribute !== "function") return;
    canvas.removeAttribute("data-macro-watch-cage-angle");
    canvas.removeAttribute("data-macro-watch-crystal-visible");
  }, [gl]);

  // RTT dimensions reference so both effect and frame loop can access current internal sizes
  const dimsRef = React.useRef(resolveGroundGlassRttDimensions({ logicalWidth: widthPx, logicalHeight: heightPx, renderQuality: renderQuality || "standard", devicePixelRatio: 1 }));

  // refs for instance-owned resources (avoid storing on function object)
  type PostResources = {
    postSceneCoc: THREE.Scene;
    postSceneGather: THREE.Scene;
    postSceneComposite: THREE.Scene;
    orthoCam: THREE.OrthographicCamera;
    targets: GroundGlassRttResources;
    cocStorageFormat: GroundGlassCocStorageFormat;
    displayScene: THREE.Scene;
    copyMaterial: THREE.ShaderMaterial;
  };
  const postResourcesRef = React.useRef<PostResources | null>(null);
  const groundGlassProfilerRef = React.useRef<GroundGlassProfiler | null>(null);
  const fallbackDepthRef = React.useRef<THREE.DataTexture | null>(null);
  const resourceGenerationRef = React.useRef<number>(0);
  const focalLengthMmRef = React.useRef(focalLengthMm);
  focalLengthMmRef.current = focalLengthMm;
  const lightingRigRef = React.useRef<PresentationLightingRig | null>(null);
  const worldIlluminationRigRef = React.useRef<WorldIlluminationRig | null>(null);
  const worldEnvironmentRigRef = React.useRef<WorldEnvironmentRig | null>(null);
  const mountedSceneSubjectRef = useRef<MountedGroundGlassSceneSubject | null>(null);
  const sizeInputsRef = React.useRef({ widthPx, heightPx, renderQuality });
  const inspectionWindowRef = React.useRef<GroundGlassInspectionWindow>(
    explicitInspectionWindow ?? FULL_GROUND_GLASS_INSPECTION_WINDOW,
  );
  inspectionWindowRef.current =
    explicitInspectionWindow ?? FULL_GROUND_GLASS_INSPECTION_WINDOW;
  sizeInputsRef.current = { widthPx, heightPx, renderQuality };

  const readRuntimeInfo = React.useCallback(() => runtimeInfoRef.current, []);
  const setRuntimeInfo = React.useCallback(
    (
      info: GroundGlassRttRuntimeInfo | null,
      sourceRequestIdentity?: GroundGlassAcceptedRequestIdentity,
    ) => {
      const enriched = info
        ? { ...info, channel, ownerId: runtimeOwnerId }
        : null;
      runtimeInfoRef.current = enriched;
      const generation = rendererGenerationRef.current;
      const observationHandler = runtimeObservationRef.current;
      if (!generation || !observationHandler) {
        // Direct legacy mounts keep the historical callback. Host-managed mounts route through
        // the request/generation guard before exposing observations to the application callback.
        runtimeInfoChangeRef.current?.(channel, enriched, runtimeOwnerId);
        return;
      }
      const observation = sourceRequestIdentity
        ? {
            scope: "request" as const,
            channelId: channel,
            generation,
            requestIdentity: sourceRequestIdentity,
            ownerId: runtimeOwnerId,
            info: enriched,
          }
        : {
            scope: "generation" as const,
            channelId: channel,
            generation,
            requestIdentity: null,
            ownerId: runtimeOwnerId,
            info: enriched,
          };
      observationHandler(observation);
    },
    [channel, runtimeOwnerId],
  );
  const clearSubjectScopedDiagnostics = React.useCallback(
    (
      clearLatticeRuntimeInfo = false,
      sourceRequestIdentity?: GroundGlassAcceptedRequestIdentity,
    ) => {
      const currentInfo = readRuntimeInfo();
      if (!currentInfo) return;

      setRuntimeInfo({
        ...currentInfo,
        rawColorVariance: undefined,
        rawNonBackgroundPixelCount: undefined,
        rawContentful: undefined,
        finalColorVariance: undefined,
        finalNonBackgroundPixelCount: undefined,
        finalContentful: undefined,
        renderSanitySampleCount: undefined,
        renderSanitySubjectGeneration: undefined,
        renderSanityStateKey: undefined,
        renderSanitySubjectIdentity: undefined,
        renderSanityError: undefined,
        frameExecutionError: undefined,
        failedPass: undefined,
        rendererStats: undefined,
        sceneCapacity: undefined,
        ...(clearLatticeRuntimeInfo
          ? {
              latticeEdgeCount: undefined,
              latticeGeometryId: undefined,
              latticeGeometryKey: undefined,
              latticePresentationKey: undefined,
              latticeResourceKey: undefined,
              latticePresentationRegion: undefined,
              latticeSubjectGeneration: undefined,
            }
          : {}),
      }, sourceRequestIdentity);
    },
    [readRuntimeInfo, setRuntimeInfo],
  );

  // clear RTT runtime diagnostics when this renderer unmounts or is recreated
  React.useEffect(() => {
    return () => {
      try {
        setRuntimeInfo(null);
      } catch (err) { void err; }
    };
  }, [setRuntimeInfo]);

  // expose preview/ring hints on the function object so runtime code inside useFrame can access them

  useEffect(() => {
    const cleanupEntries: Array<{
      owner: GroundGlassCleanupOwner | null;
      dispose: () => void;
    }> = [];
    const registerCleanup = (
      owner: GroundGlassCleanupOwner | null,
      dispose: () => void,
    ) => {
      if (owner) reportCleanupOwnerAcquired(owner);
      cleanupEntries.push({ owner, dispose });
    };
    const reportUncertainOwnerInitializationFailure = (
      owner: GroundGlassCleanupOwner,
      error: unknown,
    ) => {
      reportCleanupOwnerAcquired(owner);
      reportCleanupOwnerCompleted(
        owner,
        "uncertain",
        `Initialization failed before ${owner} cleanup was available: ${error instanceof Error ? error.message : String(error)}`,
      );
    };
    const disposeOwnedResources = (): unknown[] => {
      const ownerFailures = new Map<GroundGlassCleanupOwner, unknown[]>();
      for (const entry of cleanupEntries) {
        try {
          entry.dispose();
        } catch (error) {
          if (!entry.owner) continue;
          const failures = ownerFailures.get(entry.owner) ?? [];
          failures.push(error);
          ownerFailures.set(entry.owner, failures);
        }
      }
      const acquiredOwners = [...new Set(cleanupEntries.flatMap(({ owner }) => owner ? [owner] : []))];
      for (const owner of acquiredOwners) {
        const failures = ownerFailures.get(owner) ?? [];
        reportCleanupOwnerCompleted(
          owner,
          failures.length > 0 ? "failed" : "confirmed",
          failures.length > 0
            ? failures.map((error) => error instanceof Error ? error.message : String(error)).join("; ")
            : undefined,
        );
      }
      return [...ownerFailures.values()].flat();
    };

    try {
    const sizeInputs = sizeInputsRef.current;
    const initialQualitySettings = getRenderQualitySettings(
      sizeInputs.renderQuality || "standard",
    );
    const initialMaximumCoCRadiusPx = Math.min(
      maximumBlurRadiusPx,
      initialQualitySettings.maximumCoCRadiusPx,
    );
    // resolve desired internal RTT dimensions from quality profile and DPR
    const rendererPixelRatio = (gl && typeof gl.getPixelRatio === 'function') ? gl.getPixelRatio() : (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;

    // collect canvas DOM and size info. Canvas DPR is authoritative from parent Canvas dpr prop
    const canvas = (gl && (gl as unknown as WebGLRenderer).domElement) as HTMLCanvasElement | undefined;
    const canvasRect = canvas ? canvas.getBoundingClientRect() : { width: sizeInputs.widthPx, height: sizeInputs.heightPx };
    const canvasCssWidth = Math.round(canvasRect.width);
    const canvasCssHeight = Math.round(canvasRect.height);
    const drawingBufferWidth = canvas ? canvas.width : Math.round(sizeInputs.widthPx * rendererPixelRatio);
    const drawingBufferHeight = canvas ? canvas.height : Math.round(sizeInputs.heightPx * rendererPixelRatio);

    const dims = resolveGroundGlassRttDimensions({
      logicalWidth: sizeInputs.widthPx,
      logicalHeight: sizeInputs.heightPx,
      renderQuality: sizeInputs.renderQuality || "standard",
      devicePixelRatio: rendererPixelRatio,
    });
    dimsRef.current = dims;

    // Create the concrete targets for the current semantic Ground Glass resource roles.
    let rttResources: GroundGlassRttResources;
    try {
      rttResources = createGroundGlassRttResources({
        renderer: gl as unknown as WebGLRenderer,
        widthPx: dimsRef.current.internalWidthPx,
        heightPx: dimsRef.current.internalHeightPx,
        gatherScale: initialQualitySettings.gatherScale,
        colorFormat: hdrColor ? "half-float" : "byte",
      });
    } catch (error) {
      if (error instanceof AggregateError) {
        reportCleanupOwnerAcquired("rtt-targets");
        reportCleanupOwnerCompleted("rtt-targets", "failed", error.message);
      }
      throw error;
    }
    const hdrCanvas = hdrColor ? (gl as unknown as WebGLRenderer).domElement : null;
    if (hdrCanvas && typeof hdrCanvas.setAttribute === "function") {
      const colorTypes = [
        rttResources.scene.colorDepthTarget, rttResources.gather.farTarget,
        rttResources.gather.nearTarget, rttResources.composite.outputTarget,
      ].map((target) => target.texture.type === THREE.HalfFloatType ? "half-float" : "other");
      hdrCanvas.setAttribute("data-rtt-color-types", colorTypes.join(","));
      hdrCanvas.setAttribute("data-rtt-hdr-framebuffers", "complete");
    }
    registerCleanup("rtt-targets", () => {
      try {
        rttResources.dispose();
      } finally {
        hdrCanvas?.removeAttribute?.("data-rtt-color-types");
        hdrCanvas?.removeAttribute?.("data-rtt-hdr-framebuffers");
        if (renderTarget.current === rttResources.scene.colorDepthTarget) {
          renderTarget.current = null;
        }
        if (fallbackDepthRef.current === rttResources.scene.depthFallback) {
          fallbackDepthRef.current = null;
        }
      }
    });
    const visualPipelineCapabilities = sceneCapacityProfilingEnabled
      ? resolveGroundGlassVisualPipelineCapabilities(
          gl,
          rttResources.coc.rendererCapabilities,
        )
      : undefined;
    const rt = rttResources.scene.colorDepthTarget;
    const fallbackDepth = rttResources.scene.depthFallback;
    renderTarget.current = rt;
    fallbackDepthRef.current = fallbackDepth;

    // increment resource generation — used for diagnostics to detect recreations
    resourceGenerationRef.current += 1;


    const scene = new THREE.Scene();
    offscreenScene.current = scene;
    if (mirrorCameraBody) {
      scene.add(mirrorCameraBody);
      const capture = createMirrorShiftPlanarCapture({
        markApertureInAlpha: true,
        colorType: rt.texture.type,
      });
      mirrorCaptureRef.current = capture;
      mirrorCaptureCount.current = 0;
      mirrorCaptureState.current = null;
      let retiring = false;
      if (import.meta.env.DEV) {
        capture.target.addEventListener("dispose", () => {
          if (!retiring) return;
          document.dispatchEvent(new CustomEvent("mirror-shift-reflection-disposed", {
            detail: { surface: "ground-glass", targetId: capture.target.texture.uuid },
          }));
        });
      }
      registerCleanup("mirror-reflection", () => {
        scene.remove(mirrorCameraBody);
        if (mirrorCaptureRef.current === capture) mirrorCaptureRef.current = null;
        retiring = true;
        capture.dispose();
      });
    }
    const camera = new THREE.PerspectiveCamera(
      45,
      dims.logicalWidthPx / dims.logicalHeightPx,
      0.01,
      100,
    );
    groundGlassCamera.current = camera;
    registerCleanup(null, () => {
      if (offscreenScene.current === scene) offscreenScene.current = null;
      if (groundGlassCamera.current === camera) groundGlassCamera.current = null;
      lastRenderSanityStateKeyRef.current = null;
    });

    // set a light, sky and floor that match the studio look for Focus Fundamentals
    // We'll add a Hemisphere + key + fill lighting setup below so materials look natural;
    // For consistency we do not add ambient light here to avoid double-lighting when the subject factory also supplies lights.

    // No immediate lights added here; the standardized lighting is applied per-scene in the rendering pipeline below.
    // scene.add(...) will be done after subject group setup where appropriate.

    const postScenes = new Set<THREE.Scene>();
    const postMaterials = new Set<THREE.Material>();
    const postGeometries = new Set<THREE.BufferGeometry>();
    let postResources: PostResources | null = null;
    registerCleanup("post-processing", () => {
      const failures: unknown[] = [];
      for (const material of postMaterials) {
        try { material.dispose(); } catch (error) { failures.push(error); }
      }
      for (const geometryResource of postGeometries) {
        try { geometryResource.dispose(); } catch (error) { failures.push(error); }
      }
      postScenes.forEach((postScene) => postScene.clear());
      if (postResourcesRef.current === postResources) postResourcesRef.current = null;
      if (failures.length > 0) {
        throw new AggregateError(failures, "Ground Glass post-processing cleanup failed");
      }
    });

    // The resource bundle names the implemented stages: full-resolution CoC,
    // independent far/near gathers, and the owned composite output.
    const postSceneCoc = new THREE.Scene();
    const postSceneGather = new THREE.Scene();
    const postSceneComposite = new THREE.Scene();
    postScenes.add(postSceneCoc);
    postScenes.add(postSceneGather);
    postScenes.add(postSceneComposite);
    const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const cocRT = rttResources.coc.classificationTarget;
    const gatherRT = rttResources.gather.farTarget;
    const nearGatherRT = rttResources.gather.nearTarget;
    const finalRT = rttResources.composite.outputTarget;
    const cocStorageFormat = rttResources.coc.storageFormat;
    const initialSampledFilmDimensions = resolveSampledFilmDimensionsMm({
      filmWidthMm: CAMERA_CONSTANTS.filmWidthMm,
      filmHeightMm: CAMERA_CONSTANTS.filmHeightMm,
      inspectionWindow: FULL_GROUND_GLASS_INSPECTION_WINDOW,
    });
    const initialCocStorageMaxMm = resolveGroundGlassCocStorageMaxMm({
      maximumCoCRadiusPx: initialMaximumCoCRadiusPx,
      filmWidthMm: initialSampledFilmDimensions.widthMm,
      renderWidthPx: dimsRef.current.internalWidthPx,
    });
    const initialFootprintStorageMaxMm = Math.max(1e-6, initialCocStorageMaxMm * 0.5);
    const displayScene = new THREE.Scene();
    postScenes.add(displayScene);


    // set scene background to a neutral studio sky for better visibility
    scene.background = SKY_COLOR;
    // create full-screen quad geometry and placeholder materials
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    postGeometries.add(quadGeo);

    const vertexShader = groundGlassVertexShader;

    const cocMaterial = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: mirrorCameraBody ? mirrorShiftGroundGlassCocShader : groundGlassPhysicalCocFragmentShader,
      uniforms: {
        tDepth: { value: null },
        ...(mirrorCameraBody ? createMirrorShiftGroundGlassFocusUniforms() : {}),
        near: { value: 0.01 },
        far: { value: 12.0 },
        imageDistanceMm: { value: 100.0 },
        focalLengthMm: { value: focalLengthMmRef.current },
        fNumber: { value: 11.0 },
        renderWidth: { value: dimsRef.current.internalWidthPx },
        renderHeight: { value: dimsRef.current.internalHeightPx },
        useRaw: { value: 0.0 },
        dofMode: { value: 0.0 },
        lensCenterWorld: { value: new THREE.Vector3() },
        lensPlaneNormal: { value: new THREE.Vector3(0, 0, 1) },
        lensPlaneBasisX: { value: new THREE.Vector3(1, 0, 0) },
        lensPlaneBasisY: { value: new THREE.Vector3(0, 1, 0) },
        filmPlanePoint: { value: new THREE.Vector3(0, 0, -0.15) },
        filmPlaneNormal: { value: new THREE.Vector3(0, 0, 1) },
        filmPlaneBasisX: { value: new THREE.Vector3(1, 0, 0) },
        filmPlaneBasisY: { value: new THREE.Vector3(0, 1, 0) },
        focusPlanePoint: { value: new THREE.Vector3() },
        focusPlaneNormal: { value: new THREE.Vector3() },
        nearPlanePoint: { value: new THREE.Vector3() },
        nearPlaneNormal: { value: new THREE.Vector3() },
        farPlanePoint: { value: new THREE.Vector3() },
        farPlaneNormal: { value: new THREE.Vector3() },
        hasFiniteFar: { value: 0.0 },
        inverseProjectionMatrix: { value: new THREE.Matrix4() },
        cameraMatrixWorld: { value: new THREE.Matrix4() },
        maximumCoCRadiusPx: { value: initialMaximumCoCRadiusPx },
        circleOfConfusionMm: { value: ACCEPTABLE_COC_DIAMETER_MM },
        sampledFilmWidthMm: { value: initialSampledFilmDimensions.widthMm },
        sampledFilmHeightMm: { value: initialSampledFilmDimensions.heightMm },
        sampleCount: { value: initialQualitySettings.sampleCount },
        cocStorageEncoded: { value: cocStorageFormat === "encoded-byte" ? 1.0 : 0.0 },
        cocStorageMaxMm: { value: initialCocStorageMaxMm },
        footprintStorageMaxMm: { value: initialFootprintStorageMaxMm },
      },
    });
    postMaterials.add(cocMaterial);

    const gatherMaterial = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: mirrorCameraBody ? mirrorShiftGroundGlassGatherShader : groundGlassApertureGatherFragmentShader,
      uniforms: {
        ...(mirrorCameraBody ? createMirrorShiftGroundGlassDepthUniforms() : {}),
        tColor: { value: null },
        tDepth: { value: null },
        tCoC: { value: cocRT.texture },
        renderWidth: { value: dimsRef.current.internalWidthPx },
        renderHeight: { value: dimsRef.current.internalHeightPx },
        focalLengthMm: { value: focalLengthMmRef.current },
        fNumber: { value: 11.0 },
        imageDistanceMm: { value: 100.0 },
        near: { value: 0.01 },
        far: { value: 12.0 },
        useRaw: { value: 0.0 },
        dofMode: { value: 0.0 },
        lensCenterWorld: { value: new THREE.Vector3() },
        lensPlaneNormal: { value: new THREE.Vector3(0, 0, 1) },
        lensPlaneBasisX: { value: new THREE.Vector3(1, 0, 0) },
        lensPlaneBasisY: { value: new THREE.Vector3(0, 1, 0) },
        filmPlanePoint: { value: new THREE.Vector3(0, 0, -0.15) },
        filmPlaneNormal: { value: new THREE.Vector3(0, 0, 1) },
        filmPlaneBasisX: { value: new THREE.Vector3(1, 0, 0) },
        filmPlaneBasisY: { value: new THREE.Vector3(0, 1, 0) },
        focusPlanePoint: { value: new THREE.Vector3() },
        focusPlaneNormal: { value: new THREE.Vector3() },
        nearPlanePoint: { value: new THREE.Vector3() },
        nearPlaneNormal: { value: new THREE.Vector3() },
        farPlanePoint: { value: new THREE.Vector3() },
        farPlaneNormal: { value: new THREE.Vector3() },
        hasFiniteFar: { value: 0.0 },
        inverseProjectionMatrix: { value: new THREE.Matrix4() },
        cameraMatrixWorld: { value: new THREE.Matrix4() },
        maximumCoCRadiusPx: { value: initialMaximumCoCRadiusPx },
        circleOfConfusionMm: { value: ACCEPTABLE_COC_DIAMETER_MM },
        sampledFilmWidthMm: { value: initialSampledFilmDimensions.widthMm },
        sampledFilmHeightMm: { value: initialSampledFilmDimensions.heightMm },
        sampleCount: { value: initialQualitySettings.sampleCount },
        cocStorageEncoded: { value: cocStorageFormat === "encoded-byte" ? 1.0 : 0.0 },
        cocStorageMaxMm: { value: initialCocStorageMaxMm },
        footprintStorageMaxMm: { value: initialFootprintStorageMaxMm },
        gatherLayer: { value: 0.0 },
      },
    });
    postMaterials.add(gatherMaterial);

    const compositeMaterial = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: groundGlassCompositeFragmentShader,
      uniforms: {
        tGather: { value: gatherRT.texture },
        tNearGather: { value: nearGatherRT.texture },
        useNearGather: { value: 1.0 },
        renderWidth: { value: dimsRef.current.internalWidthPx },
        renderHeight: { value: dimsRef.current.internalHeightPx },
        flipDisplayX: { value: 1.0 },
        flipDisplayY: { value: 1.0 },
        groundGlassIlluminanceGain: { value: 1.0 },
        groundGlassNaturalIlluminationEnabled: { value: 0.0 },
        groundGlassNaturalIlluminationModel: { value: 0.0 },
        groundGlassNaturalIlluminationImageDistanceMm: { value: 0.0 },
        groundGlassNaturalIlluminationOffsetXMm: { value: 0.0 },
        groundGlassNaturalIlluminationOffsetYMm: { value: 0.0 },
        groundGlassNaturalIlluminationLensToFilmCenterLocalMm: { value: new THREE.Vector3() },
        groundGlassNaturalIlluminationImageSideAxisLocal: { value: new THREE.Vector3() },
        groundGlassNaturalIlluminationReferenceFilmIncidenceCosine: { value: 0.0 },
        groundGlassNaturalIlluminationFilmNormalTowardLensSign: { value: 0.0 },
        groundGlassCoverageEnabled: { value: 0.0 },
        groundGlassCoverageMode: { value: 0.0 },
        groundGlassCoverageRadiusMm: { value: 0.0 },
        groundGlassCoverageOffsetXMm: { value: 0.0 },
        groundGlassCoverageOffsetYMm: { value: 0.0 },
        groundGlassCoverageConicQuadratic: { value: new THREE.Vector3() },
        groundGlassCoverageConicLinear: { value: new THREE.Vector3() },
        groundGlassCoverageConicAxial: { value: new THREE.Vector3() },
        groundGlassCoverageEdgeFeatherMm: { value: 0.0 },
        groundGlassFilmWindowCenterXMm: { value: 0.0 },
        groundGlassFilmWindowCenterYMm: { value: 0.0 },
        groundGlassFilmWindowWidthMm: { value: initialSampledFilmDimensions.widthMm },
        groundGlassFilmWindowHeightMm: { value: initialSampledFilmDimensions.heightMm },
      },
    });
    postMaterials.add(compositeMaterial);

    const cocQuad = new THREE.Mesh(quadGeo, cocMaterial);
    const gatherQuad = new THREE.Mesh(quadGeo, gatherMaterial);
    const compositeQuad = new THREE.Mesh(quadGeo, compositeMaterial);
    const displayAlpha = mirrorCameraBody ? "1.0" : "c.a";
    const copyMaterial = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: hdrColor
        ? `precision highp float; varying vec2 vUv; uniform sampler2D tColor; uniform float displayExposure;
          void main(){ vec4 c = texture2D(tColor, vUv); vec3 x = max(c.rgb * displayExposure, vec3(0.0));
          x = x / (vec3(1.0) + x); vec3 lo = 12.92 * x; vec3 hi = 1.055 * pow(x, vec3(1.0 / 2.4)) - 0.055;
          gl_FragColor = vec4(mix(hi, lo, step(x, vec3(0.0031308))), ${displayAlpha}); }`
        : mirrorCameraBody
          ? `precision highp float; varying vec2 vUv; uniform sampler2D tColor;
            void main(){ gl_FragColor = vec4(texture2D(tColor, vUv).rgb, 1.0); }`
          : `precision highp float; varying vec2 vUv; uniform sampler2D tColor; void main(){ gl_FragColor = texture2D(tColor, vUv); }`,
      uniforms: { tColor: { value: finalRT.texture }, displayExposure: { value: 1 } },
      depthTest: false,
      depthWrite: false,
    });
    postMaterials.add(copyMaterial);
    const displayQuad = new THREE.Mesh(quadGeo, copyMaterial);
    postSceneCoc.add(cocQuad);
    postSceneGather.add(gatherQuad);
    postSceneComposite.add(compositeQuad);
    displayScene.add(displayQuad);

    // store post resources (per-instance ref)
    postResources = {
      postSceneCoc,
      postSceneGather,
      postSceneComposite,
      orthoCam,
      targets: rttResources,
      cocStorageFormat,
      displayScene,
      copyMaterial,
    };
    postResourcesRef.current = postResources;

    let profiler: GroundGlassProfiler;
    try {
      profiler = new GroundGlassProfiler(
        profilingEnabled,
        gl,
        (snapshot) => {
          const currentInfo = readRuntimeInfo();
          if (!currentInfo) return;
          setRuntimeInfo({
            ...currentInfo,
            profilingEnabled: true,
            profilingBackend: snapshot.profilingBackend,
            profilingSnapshot: snapshot,
            sceneCapacity: sceneCapacityProfilingEnabled
              ? {
                  rttSubject: currentInfo.sceneCapacity?.rttSubject ?? null,
                  rendererResources: readSceneCapacityRendererResources(gl),
                }
              : currentInfo.sceneCapacity,
          });
        },
      );
    } catch (error) {
      reportUncertainOwnerInitializationFailure("profiler", error);
      throw error;
    }
    groundGlassProfilerRef.current = profiler;
    registerCleanup("profiler", () => {
      try {
        profiler.dispose();
      } finally {
        if (groundGlassProfilerRef.current === profiler) {
          groundGlassProfilerRef.current = null;
        }
      }
    });

    // After resources are created, update runtime info with actual resource sizes
    try {
      if (setRuntimeInfo) {
        const resolvedProfile =
          (sizeInputs.renderQuality as import("../types/ui").RenderQualityProfile) ||
          ("standard" as import("../types/ui").RenderQualityProfile);
        const configuredCanvasDpr = getRenderQualitySettings(resolvedProfile).dpr;
        const actualColorW = (renderTarget.current as THREE.WebGLRenderTarget).width;
        const actualColorH = (renderTarget.current as THREE.WebGLRenderTarget).height;
        const actualDepthW = (renderTarget.current as unknown as { depthTexture?: { image?: { width?: number; height?: number } } }).depthTexture?.image?.width ?? actualColorW;
        const actualDepthH = (renderTarget.current as unknown as { depthTexture?: { image?: { width?: number; height?: number } } }).depthTexture?.image?.height ?? actualColorH;
        const cocW = cocRT.width;
        const cocH = cocRT.height;
        const gatherW = gatherRT.width;
        const gatherH = gatherRT.height;
        const nearGatherW = nearGatherRT.width;
        const nearGatherH = nearGatherRT.height;

        setRuntimeInfo({
          profile: resolvedProfile,
          logicalWidthPx: dims.logicalWidthPx,
          logicalHeightPx: dims.logicalHeightPx,
          internalWidthPx: dims.internalWidthPx,
          internalHeightPx: dims.internalHeightPx,
          resolutionScale: dims.resolutionScale,
          effectiveDevicePixelRatio: dims.effectiveDevicePixelRatio,
          zoomRenderScale: dims.zoomRenderScale,
          wasClamped: dims.wasClamped,
          configuredCanvasDpr,
          rendererPixelRatio: rendererPixelRatio,
          canvasCssWidthPx: canvasCssWidth,
          canvasCssHeightPx: canvasCssHeight,
          drawingBufferWidthPx: drawingBufferWidth,
          drawingBufferHeightPx: drawingBufferHeight,
          colorTargetWidthPx: actualColorW,
          colorTargetHeightPx: actualColorH,
          depthTargetWidthPx: actualDepthW,
          depthTargetHeightPx: actualDepthH,
          blurTargetWidthPx: gatherW,
          blurTargetHeightPx: gatherH,
          dofTechnique: "physical-coc-near-far-oriented-gather",
          footprintRepresentation: "local-affine-ellipse",
          gatherScale: initialQualitySettings.gatherScale,
          sampleCount: initialQualitySettings.sampleCount,
          maximumCoCRadiusPx: initialMaximumCoCRadiusPx,
          groundGlassPhysicalBoundaryRadiusPx:
            (ACCEPTABLE_COC_DIAMETER_MM * dims.logicalWidthPx) /
            initialSampledFilmDimensions.widthMm / 2,
          cocStorageFormat,
          cocAvailable: true,
          cocTargetWidthPx: cocW,
          cocTargetHeightPx: cocH,
          gatherTargetWidthPx: gatherW,
          gatherTargetHeightPx: gatherH,
          farGatherTargetWidthPx: gatherW,
          farGatherTargetHeightPx: gatherH,
          nearGatherTargetWidthPx: nearGatherW,
          nearGatherTargetHeightPx: nearGatherH,
          finalTargetWidthPx: finalRT.width,
          finalTargetHeightPx: finalRT.height,
          horizontalShaderRenderWidthPx: cocMaterial.uniforms.renderWidth.value as number,
          horizontalShaderRenderHeightPx: cocMaterial.uniforms.renderHeight.value as number,
          verticalShaderRenderWidthPx: gatherMaterial.uniforms.renderWidth.value as number,
          verticalShaderRenderHeightPx: gatherMaterial.uniforms.renderHeight.value as number,
          depthTextureAvailable: Boolean(
            (renderTarget.current as unknown as { depthTexture?: THREE.Texture }).depthTexture,
          ),
          resourceGeneration: resourceGenerationRef.current,
          inspectionWindowActive: FULL_GROUND_GLASS_INSPECTION_WINDOW.active,
          inspectionCenterU: FULL_GROUND_GLASS_INSPECTION_WINDOW.centerU,
          inspectionCenterV: FULL_GROUND_GLASS_INSPECTION_WINDOW.centerV,
          sampledFilmWidthMm: initialSampledFilmDimensions.widthMm,
          sampledFilmHeightMm: initialSampledFilmDimensions.heightMm,
          profilingEnabled,
          profilingBackend: profiler.backend,
          visualPipelineCapabilities,
        });
      }
    } catch (err) { void err; }

    // Shared teaching lighting keeps the viewport and RTT on the same
    // restrained hemisphere/key-light baseline. Scene registrations may
    // resolve distinct real/virtual placements around their scene target.
    const worldIllumination = resolveSceneWorldIllumination(resolvedSceneId);
    let lightingRig: PresentationLightingRig | null;
    try {
      lightingRig = createPresentationLightingRig(scene);
    } catch (error) {
      reportUncertainOwnerInitializationFailure("presentation-lighting", error);
      throw error;
    }
    lightingRigRef.current = lightingRig;
    if (lightingRig) {
      registerCleanup("presentation-lighting", () => {
        try {
          disposePresentationLightingRig(scene, lightingRig);
        } finally {
          if (lightingRigRef.current === lightingRig) lightingRigRef.current = null;
        }
      });
    }
    let worldIlluminationRig: WorldIlluminationRig | null;
    try {
      worldIlluminationRig = createWorldIlluminationRig(scene, worldIllumination);
    } catch (error) {
      reportUncertainOwnerInitializationFailure("world-illumination", error);
      throw error;
    }
    worldIlluminationRigRef.current = worldIlluminationRig;
    if (worldIlluminationRig) {
      registerCleanup("world-illumination", () => {
        try {
          disposeWorldIlluminationRig(scene, worldIlluminationRig);
        } finally {
          if (worldIlluminationRigRef.current === worldIlluminationRig) {
            worldIlluminationRigRef.current = null;
          }
        }
      });
    }
    let worldEnvironmentRig: WorldEnvironmentRig | null;
    try {
      worldEnvironmentRig = worldIllumination.environment
        ? createWorldEnvironmentRig(
            scene,
            gl as unknown as WebGLRenderer,
            worldIllumination.environment,
          )
        : null;
    } catch (error) {
      reportUncertainOwnerInitializationFailure("world-environment", error);
      throw error;
    }
    worldEnvironmentRigRef.current = worldEnvironmentRig;
    if (worldEnvironmentRig) {
      registerCleanup("world-environment", () => {
        try {
          disposeWorldEnvironmentRig(scene, worldEnvironmentRig);
        } finally {
          if (worldEnvironmentRigRef.current === worldEnvironmentRig) {
            worldEnvironmentRigRef.current = null;
          }
        }
      });
    }

    return () => {
      try {
        disposeOwnedResources();
      } finally {
        // update diagnostics to indicate resources cleared
        try {
          setRuntimeInfo(null);
        } catch (err) { void err; }
      }
    };
    } catch (error) {
      const cleanupFailures = disposeOwnedResources();
      try {
        setRuntimeInfo(null);
      } catch { /* Cleanup status is reported separately from optional diagnostics. */ }
      if (cleanupFailures.length > 0) {
        throw new AggregateError(
          [error, ...cleanupFailures],
          "Ground Glass initialization failed and partial resource cleanup was incomplete",
        );
      }
      throw error;
    }
  }, [
    gl,
    maximumBlurRadiusPx,
    profilingEnabled,
    readRuntimeInfo,
    reportCleanupOwnerAcquired,
    reportCleanupOwnerCompleted,
    resolvedSceneId,
    sceneCapacityProfilingEnabled,
    setRuntimeInfo,
    hdrColor,
    mirrorCameraBody,
  ]);

  useEffect(() => {
    const scene = offscreenScene.current;
    if (!scene) return;

    const subjectRequestIdentity = acceptedRequestIdentityRef.current;
    sceneSubjectGenerationRef.current = ++latestGroundGlassSubjectGeneration;
    lastRenderSanityStateKeyRef.current = null;
    clearSubjectScopedDiagnostics(false, subjectRequestIdentity);

    const profileContext: GroundGlassSceneProfileContext = {
      scene: sceneDefinition,
      cameraMovementPresentation,
      presentationRegion: presentationRegionRef.current,
      variationDescriptor,
    };
    const lightingRig = lightingRigRef.current;
    if (lightingRig) {
      updatePresentationLightingRig(
        lightingRig,
        resolveScenePresentationLighting(sceneDefinition.id, {
          surface: "ground-glass",
          cameraMovementPresentation,
          presentationRegion: profileContext.presentationRegion,
        }),
      );
    }

    let mounted: MountedGroundGlassSceneSubject | null;
    try {
      mounted = sceneProfile.mountSubject(scene, profileContext, subjectOwnerSlotRef.current);
    } catch (error) {
      reportCleanupOwnerAcquired("scene-subject");
      reportCleanupOwnerCompleted(
        "scene-subject",
        "uncertain",
        error instanceof Error ? error.message : String(error),
      );
      throw error;
    }
    if (!mounted) {
      return () => {
        lastRenderSanityStateKeyRef.current = null;
        clearSubjectScopedDiagnostics(false, subjectRequestIdentity);
      };
    }
    mountedSceneVariationIdentityRef.current = variationIdentityKey;
    reportCleanupOwnerAcquired("scene-subject");
    let disposeDevelopmentScene: (() => void) | undefined;
    try {
    sceneProfile.configureRttShadowParticipation(mounted.group);
    if (import.meta.env.DEV && developmentPrepareScene) {
      disposeDevelopmentScene = developmentPrepareScene(scene, gl as unknown as WebGLRenderer);
    }
    mountedSceneSubjectRef.current = mounted;
    if (mounted.renderExtentWitness && acceptedRequestIdentityRef.current) {
      onRenderExtentWitnessRef.current?.(mounted.renderExtentWitness, acceptedRequestIdentityRef.current);
    }
    const anatomyResourceChannel = import.meta.env.DEV &&
      sceneDefinition.id === "view-camera-anatomy"
      ? gl.domElement.closest<HTMLElement>("[data-rtt-resource-channel]")
      : null;
    const anatomyResourceSnapshot = anatomyResourceChannel
      ? (() => {
          const materials = new Map<string, { uuid: string; type: string; family: string }>();
          const geometries = new Set<string>();
          let meshAssignments = 0;
          mounted.group.traverse((object) => {
            if (!(object as THREE.Mesh).isMesh) return;
            const mesh = object as THREE.Mesh;
            geometries.add(mesh.geometry.uuid);
            const attached = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            attached.forEach((material) => {
              meshAssignments += 1;
              materials.set(material.uuid, {
                uuid: material.uuid,
                type: material.type,
                family: material.constructor.name,
              });
            });
          });
          return JSON.stringify({
            subjectId: mounted.group.userData.subjectId ?? "view-camera-anatomy",
            rootName: mounted.group.name,
            meshAssignments,
            materialAssignments: materials.size,
            sourceMaterials: [...materials.values()].sort((left, right) => left.uuid.localeCompare(right.uuid)),
            geometryIds: [...geometries].sort(),
            rendererFamily: "webgl-renderer",
            executionBackend: "webgl2",
          });
        })()
      : null;
    if (anatomyResourceSnapshot) {
      anatomyResourceChannel?.setAttribute("data-rtt-anatomy-resource-snapshot", anatomyResourceSnapshot);
    }

      const runtimeInfo = mounted.runtimeInfo;
    const currentInfo = readRuntimeInfo();
    if (currentInfo) {
      setRuntimeInfo({
        ...currentInfo,
        renderSanitySubjectIdentity: sceneProfile.renderSanityIdentity,
      }, subjectRequestIdentity);
    }
    if (runtimeInfo && currentInfo) {
      setRuntimeInfo({
        ...currentInfo,
        latticeEdgeCount: runtimeInfo.edgeCount,
        latticeGeometryId: runtimeInfo.geometryId,
        latticeGeometryKey: runtimeInfo.geometryKey,
        latticePresentationKey: runtimeInfo.presentationKey,
        latticeResourceKey: runtimeInfo.resourceKey,
        latticePresentationRegion: runtimeInfo.presentationRegion,
        latticeSubjectGeneration: runtimeInfo.generation,
        sceneCapacity: sceneCapacityProfilingEnabled
          ? {
              rttSubject: collectSceneGraphCapacity(mounted.group),
              rendererResources: readSceneCapacityRendererResources(gl),
            }
          : undefined,
      }, subjectRequestIdentity);
    } else if (currentInfo && sceneCapacityProfilingEnabled) {
      setRuntimeInfo({
        ...currentInfo,
        sceneCapacity: {
          rttSubject: collectSceneGraphCapacity(mounted.group),
          rendererResources: readSceneCapacityRendererResources(gl),
        },
      }, subjectRequestIdentity);
    }

    return () => {
      if (anatomyResourceSnapshot &&
          anatomyResourceChannel?.getAttribute("data-rtt-anatomy-resource-snapshot") === anatomyResourceSnapshot) {
        anatomyResourceChannel.removeAttribute("data-rtt-anatomy-resource-snapshot");
      }
      if (mountedSceneSubjectRef.current === mounted) {
        mountedSceneSubjectRef.current = null;
      }
      if (mountedSceneVariationIdentityRef.current === variationIdentityKey) {
        mountedSceneVariationIdentityRef.current = null;
      }
      let cleanupOutcome: GroundGlassCleanupOutcome = "confirmed";
      let cleanupReason: string | undefined;
      try {
        try { disposeDevelopmentScene?.(); } finally { mounted.dispose(); }
      } catch (error) {
        cleanupOutcome = "failed";
        cleanupReason = error instanceof Error ? error.message : String(error);
      }
      try {
        const latestInfo = readRuntimeInfo();
        const clearLatticeRuntimeInfo = Boolean(
          runtimeInfo &&
          latestInfo?.latticeSubjectGeneration === runtimeInfo.generation,
        );
        lastRenderSanityStateKeyRef.current = null;
        clearSubjectScopedDiagnostics(clearLatticeRuntimeInfo, subjectRequestIdentity);
      } finally {
        reportCleanupOwnerCompleted("scene-subject", cleanupOutcome, cleanupReason);
      }
    };
    } catch (error) {
      let cleanupOutcome: GroundGlassCleanupOutcome = "confirmed";
      let cleanupReason: string | undefined;
      try {
        try { disposeDevelopmentScene?.(); } finally { mounted.dispose(); }
      } catch (cleanupError) {
        cleanupOutcome = "failed";
        cleanupReason = cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
      } finally {
        if (mountedSceneSubjectRef.current === mounted) mountedSceneSubjectRef.current = null;
        if (mountedSceneVariationIdentityRef.current === variationIdentityKey) {
          mountedSceneVariationIdentityRef.current = null;
        }
        reportCleanupOwnerCompleted("scene-subject", cleanupOutcome, cleanupReason);
      }
      throw error;
    }
  }, [
    cameraMovementPresentation,
    variationDescriptor,
    sceneDefinition,
    sceneProfile,
    readRuntimeInfo,
    sceneCapacityProfilingEnabled,
    setRuntimeInfo,
    clearSubjectScopedDiagnostics,
    gl,
    reportCleanupOwnerAcquired,
    reportCleanupOwnerCompleted,
    variationIdentityKey,
    hdrColor,
    developmentPrepareScene,
  ]);

  useEffect(() => {
    if (!courtyardExtentIntent?.enabled) return;
    const witness = mountedSceneSubjectRef.current?.renderExtentWitness;
    const sourceRequestIdentity = acceptedRequestIdentityRef.current;
    if (witness && sourceRequestIdentity) onRenderExtentWitnessRef.current?.(witness, sourceRequestIdentity);
  }, [courtyardExtentIntent?.enabled, courtyardExtentIntent?.version, acceptedRequestIdentity?.requestId, variationIdentityKey]);

  // Scene profiles own any scene-specific mutation of their mounted subject.
  useEffect(() => {
    const mounted = mountedSceneSubjectRef.current;
    if (!mounted) return;

    const profileUpdateContext: GroundGlassSceneProfileUpdateContext = {
      scene: sceneDefinition,
      cameraMovementPresentation,
      presentationRegion,
      opticsState,
    };
    mounted.update?.(profileUpdateContext);

    const runtimeInfo = mounted.runtimeInfo;
    const currentInfo = readRuntimeInfo();
    if (
      !runtimeInfo ||
      currentInfo?.latticeSubjectGeneration !== runtimeInfo.generation
    ) {
      return;
    }
    setRuntimeInfo({
      ...currentInfo,
      latticePresentationRegion: presentationRegion,
    }, acceptedRequestIdentityRef.current);
  }, [
    cameraMovementPresentation,
    opticsState,
    presentationRegion,
    readRuntimeInfo,
    sceneDefinition,
    setRuntimeInfo,
  ]);

  // Logical size, quality, DPR, and zoom affect only internal RTT resolution.
  // Keep the scene subject, camera, materials, post-processing scenes, and
  // Canvas mounted while owned targets resize as one synchronous transaction.
  useLayoutEffect(() => {
    const rt = renderTarget.current;
    const post = postResourcesRef.current;
    if (!rt || !post) return;

    const rendererPixelRatio =
      gl && typeof gl.getPixelRatio === "function"
        ? gl.getPixelRatio()
        : typeof window !== "undefined" && window.devicePixelRatio
          ? window.devicePixelRatio
          : 1;
    const dims = resolveGroundGlassRttDimensions({
      logicalWidth: widthPx,
      logicalHeight: heightPx,
      renderQuality: renderQuality || "standard",
      devicePixelRatio: rendererPixelRatio,
    });
    const cocMaterial = (post.postSceneCoc.children[0] as THREE.Mesh)
      .material as THREE.ShaderMaterial;
    const gatherMaterial = (post.postSceneGather.children[0] as THREE.Mesh)
      .material as THREE.ShaderMaterial;
    const compositeMaterial = (post.postSceneComposite.children[0] as THREE.Mesh)
      .material as THREE.ShaderMaterial;
    const qualitySettings = getRenderQualitySettings(
      renderQuality || "standard",
    );
    const resizedMaximumCoCRadiusPx = Math.min(
      maximumBlurRadiusPx,
      qualitySettings.maximumCoCRadiusPx,
    );
    const sampledFilmDimensions = resolveSampledFilmDimensionsMm({
      filmWidthMm: CAMERA_CONSTANTS.filmWidthMm,
      filmHeightMm: CAMERA_CONSTANTS.filmHeightMm,
      inspectionWindow: inspectionWindowRef.current,
    });
    const cocStorageMaxMm = resolveGroundGlassCocStorageMaxMm({
      maximumCoCRadiusPx: resizedMaximumCoCRadiusPx,
      filmWidthMm: sampledFilmDimensions.widthMm,
      renderWidthPx: dims.internalWidthPx,
    });
    cocMaterial.uniforms.cocStorageMaxMm.value = cocStorageMaxMm;
    gatherMaterial.uniforms.cocStorageMaxMm.value = cocStorageMaxMm;
    cocMaterial.uniforms.footprintStorageMaxMm.value = Math.max(1e-6, cocStorageMaxMm * 0.5);
    gatherMaterial.uniforms.footprintStorageMaxMm.value = Math.max(1e-6, cocStorageMaxMm * 0.5);

    const resized = resizeGroundGlassRttResources(
      post.targets,
      {
        coc: cocMaterial,
        gather: gatherMaterial,
        composite: compositeMaterial,
      },
      dims.internalWidthPx,
      dims.internalHeightPx,
      qualitySettings.gatherScale,
    );
    if (hdrColor && resized) {
      const hdrCanvas = (gl as unknown as WebGLRenderer).domElement;
      try {
        assertGroundGlassHdrColorTargets(gl as unknown as WebGLRenderer, [
          ["scene", post.targets.scene.colorDepthTarget],
          ["far gather", post.targets.gather.farTarget],
          ["near gather", post.targets.gather.nearTarget],
          ["composite", post.targets.composite.outputTarget],
        ]);
        hdrCanvas?.setAttribute?.("data-rtt-hdr-framebuffers", "complete");
      } catch (error) {
        hdrCanvas?.setAttribute?.("data-rtt-hdr-framebuffers", "incomplete");
        throw error;
      }
    }
    dimsRef.current = dims;
    groundGlassProfilerRef.current?.resetSession("resource-resize");

    // Preserve content and sanity diagnostics until the next frame publishes a
    // sample for the resized targets. A normal view zoom/reset is not teardown.
    const currentInfo = readRuntimeInfo();
    if (!currentInfo) return;
    const canvas = (gl as unknown as WebGLRenderer).domElement;
    const canvasRect = canvas?.getBoundingClientRect();
    const resolvedProfile =
      (renderQuality as import("../types/ui").RenderQualityProfile) ||
      ("standard" as import("../types/ui").RenderQualityProfile);
    const depthImage = rt.depthTexture?.image as
      | { width?: number; height?: number }
      | undefined;
    setRuntimeInfo({
      ...currentInfo,
      ...dims,
      profile: resolvedProfile,
      configuredCanvasDpr: getRenderQualitySettings(resolvedProfile).dpr,
      rendererPixelRatio,
      canvasCssWidthPx: Math.round(canvasRect?.width ?? widthPx),
      canvasCssHeightPx: Math.round(canvasRect?.height ?? heightPx),
      drawingBufferWidthPx: canvas?.width ?? Math.round(widthPx * rendererPixelRatio),
      drawingBufferHeightPx: canvas?.height ?? Math.round(heightPx * rendererPixelRatio),
      colorTargetWidthPx: rt.width,
      colorTargetHeightPx: rt.height,
      depthTargetWidthPx: depthImage?.width ?? rt.width,
      depthTargetHeightPx: depthImage?.height ?? rt.height,
      blurTargetWidthPx: post.targets.gather.farTarget.width,
      blurTargetHeightPx: post.targets.gather.farTarget.height,
      dofTechnique: "physical-coc-near-far-oriented-gather",
      footprintRepresentation: "local-affine-ellipse",
      gatherScale: qualitySettings.gatherScale,
      sampleCount: qualitySettings.sampleCount,
      maximumCoCRadiusPx: Math.min(
        maximumBlurRadiusPx,
        qualitySettings.maximumCoCRadiusPx,
      ),
      groundGlassPhysicalBoundaryRadiusPx:
        (ACCEPTABLE_COC_DIAMETER_MM * dims.logicalWidthPx) /
        sampledFilmDimensions.widthMm / 2,
      cocStorageFormat: post.cocStorageFormat,
      cocAvailable: true,
      cocTargetWidthPx: post.targets.coc.classificationTarget.width,
      cocTargetHeightPx: post.targets.coc.classificationTarget.height,
      gatherTargetWidthPx: post.targets.gather.farTarget.width,
      gatherTargetHeightPx: post.targets.gather.farTarget.height,
      farGatherTargetWidthPx: post.targets.gather.farTarget.width,
      farGatherTargetHeightPx: post.targets.gather.farTarget.height,
      nearGatherTargetWidthPx: post.targets.gather.nearTarget.width,
      nearGatherTargetHeightPx: post.targets.gather.nearTarget.height,
      finalTargetWidthPx: post.targets.composite.outputTarget.width,
      finalTargetHeightPx: post.targets.composite.outputTarget.height,
      horizontalShaderRenderWidthPx: cocMaterial.uniforms.renderWidth.value as number,
      horizontalShaderRenderHeightPx: cocMaterial.uniforms.renderHeight.value as number,
      verticalShaderRenderWidthPx: gatherMaterial.uniforms.renderWidth.value as number,
      verticalShaderRenderHeightPx: gatherMaterial.uniforms.renderHeight.value as number,
      resourceGeneration: resourceGenerationRef.current,
      inspectionWindowActive: inspectionWindowRef.current.active,
      inspectionCenterU: inspectionWindowRef.current.centerU,
      inspectionCenterV: inspectionWindowRef.current.centerV,
      sampledFilmWidthMm: sampledFilmDimensions.widthMm,
      sampledFilmHeightMm: sampledFilmDimensions.heightMm,
      profilingSnapshot: undefined,
    }, acceptedRequestIdentityRef.current);
  }, [
    gl,
    heightPx,
    maximumBlurRadiusPx,
    readRuntimeInfo,
    renderQuality,
    setRuntimeInfo,
    widthPx,
    hdrColor,
  ]);

  useFrame((_state, frameDelta) => {
    const sourceRenderTarget = renderTarget.current;
    if (!sourceRenderTarget || !offscreenScene.current) return;
    if (sceneDefinition.id === "macro-bellows-extension") {
      const watchRoot = mountedSceneSubjectRef.current?.group;
      if (watchRoot) {
        updateMacroSpecimenCageAngle(
          watchRoot,
          getMacroWatchCageAngle(
            useAppStore.getState().sceneResetGeneration,
            undefined,
            shouldFreezeMacroWatchCageForCapture(
              typeof window === "undefined" ? "" : window.location.search,
              import.meta.env.DEV,
            ),
          ),
        );
        if (import.meta.env.DEV) {
          const diagnosticCanvas = gl.domElement;
          const actualAngle = readMacroSpecimenCageAngle(watchRoot);
          const crystalVisible = watchRoot.getObjectByName("front-sapphire")?.visible;
          if (actualAngle !== null && typeof diagnosticCanvas.setAttribute === "function") {
            diagnosticCanvas.setAttribute("data-macro-watch-cage-angle", String(actualAngle));
          }
          if (crystalVisible !== undefined && typeof diagnosticCanvas.setAttribute === "function") {
            diagnosticCanvas.setAttribute("data-macro-watch-crystal-visible", String(crystalVisible));
          }
        }
      }
    } else if (import.meta.env.DEV) {
      const diagnosticCanvas = gl.domElement;
      if (typeof diagnosticCanvas.removeAttribute === "function") {
        diagnosticCanvas.removeAttribute("data-macro-watch-cage-angle");
        diagnosticCanvas.removeAttribute("data-macro-watch-crystal-visible");
      }
    }
    // A new accepted seed becomes visible to this frame loop before passive
    // effect cleanup replaces the owned scene subject. Do not publish or draw
    // an old-seed subject as a completed frame for the new request.
    if (mountedSceneVariationIdentityRef.current !== variationIdentityKey) return;
    const frameGeneration = rendererGeneration;
    const frameRequest = acceptedRequestIdentity;
    let completedRequestIdentity: GroundGlassAcceptedRequestIdentity | null = frameRequest ?? null;
    const renderer = gl as WebGLRenderer;
    if (webglContextLostRef.current || renderer.getContext().isContextLost()) {
      reportWebGlContextLost();
      return;
    }
    const profiler = groundGlassProfilerRef.current;
    let failedPass: GroundGlassPassId | undefined;
    let displayOutputCompleted = false;
    withGroundGlassFrameState(
      renderer,
      SKY_COLOR.getHex(),
      () => {
    if (rttRendererMetricsEnabled) renderer.info.reset();
    const imgDist = resolveGroundGlassImageDistanceMm(opticsState);
    const cam = groundGlassCamera.current;
    if (!cam) return;
    const inspectionWindow = inspectionWindowRef.current;
    const sampledFilmDimensions = resolveSampledFilmDimensionsMm({
      filmWidthMm: CAMERA_CONSTANTS.filmWidthMm,
      filmHeightMm: CAMERA_CONSTANTS.filmHeightMm,
      inspectionWindow,
    });
    const naturalIlluminationRenderState = resolveGroundGlassNaturalIlluminationRenderState({
      state: opticsState.groundGlassNaturalIllumination,
      rawDebug,
      filmWidthMm: CAMERA_CONSTANTS.filmWidthMm,
      filmHeightMm: CAMERA_CONSTANTS.filmHeightMm,
      inspectionWindow,
      allowNonparallelGeometric: true,
    });
    const coverageRenderState = resolveGroundGlassCoverageRenderState({
      state: opticsState.groundGlassCoverage,
      rawDebug,
      filmWidthMm: CAMERA_CONSTANTS.filmWidthMm,
      filmHeightMm: CAMERA_CONSTANTS.filmHeightMm,
      inspectionWindow,
      renderWidthPx: dimsRef.current.internalWidthPx,
      renderHeightPx: dimsRef.current.internalHeightPx,
    });

    // Configure once with a conservative preliminary range so the actual
    // Three.js camera forward vector can drive the final pitch-safe range.
    const profileContext: GroundGlassSceneProfileContext = {
      scene: sceneDefinition,
      cameraMovementPresentation,
      presentationRegion,
      variationDescriptor,
      courtyardExtent: courtyardExtentIntent,
      renderExtent,
    };
    const mountedExtentWitness = mountedSceneSubjectRef.current?.renderExtentWitness;
    const effectiveBounds = sceneProfile.resolveRenderBounds(
      profileContext,
      mountedExtentWitness,
      subjectOwnerSlotRef.current,
    );
    const extentResolution = resolveCourtyardRenderExtent(
      profileContext,
      mountedExtentWitness,
      subjectOwnerSlotRef.current,
    );
    const extentIdentity = extentResolution.policy === "extended" ? renderExtent?.identity : undefined;
    if (frameRequest?.effectiveRenderExtentPolicyIdentity !== undefined) {
      const effectivePolicyIdentity = createGroundGlassRenderExtentPolicyIdentity(
        sceneDefinition.id,
        extentResolution.policy,
        extentIdentity,
      );
      completedRequestIdentity = {
        ...frameRequest,
        effectiveRenderExtentPolicyIdentity: effectivePolicyIdentity,
      };
    }
    const invalidatedExtendedRequest = renderExtent?.policy === "extended" && extentResolution.policy !== "extended";
    if (invalidatedExtendedRequest && frameRequest) {
      const revocationKey = `${frameRequest.requestId}:${renderExtent.identity}`;
      if (lastRevokedExtentKeyRef.current !== revocationKey) {
        lastRevokedExtentKeyRef.current = revocationKey;
        onRenderExtentWitnessRevokedRef.current?.(renderExtent.identity, frameRequest);
      }
    } else {
      lastRevokedExtentKeyRef.current = null;
    }
    const extentInfo = readRuntimeInfo();
    if (extentInfo && (
      extentInfo.renderExtentPolicy !== extentResolution.policy ||
      extentInfo.renderExtentReason !== extentResolution.reason ||
      extentInfo.renderExtentIdentity !== extentIdentity
    )) {
      setRuntimeInfo({
        ...extentInfo,
        renderExtentPolicy: extentResolution.policy,
        renderExtentReason: extentResolution.reason,
        renderExtentIdentity: extentIdentity,
      }, acceptedRequestIdentityRef.current ?? undefined);
    }
    const sceneDef =
      effectiveBounds === sceneDefinition.bounds
        ? sceneDefinition
        : { ...sceneDefinition, bounds: effectiveBounds };
    const preliminaryClipRange = getGroundGlassClipRangeWorld(
      sceneDef,
      opticsState.lensCenterWorld,
    );
    let nearWorld = preliminaryClipRange.near;
    let farWorld = preliminaryClipRange.far;

    cam.near = nearWorld;
    cam.far = farWorld;

    // configure an off-axis projection matrix that matches opticsState.filmPlaneCornersWorld and lens center
    let cfg = configureGroundGlassCamera(
      cam,
      opticsState,
      nearWorld,
      farWorld,
      inspectionWindow,
    );
    if (cfg.ok) {
      const [forwardX, forwardY, forwardZ] = cfg.pose.forwardWorld;
      const finalClipRange = getGroundGlassClipRangeWorld(
        sceneDef,
        opticsState.lensCenterWorld,
        { x: forwardX, y: forwardY, z: forwardZ },
      );
      nearWorld = finalClipRange.near;
      farWorld = finalClipRange.far;
      cam.near = nearWorld;
      cam.far = farWorld;
      cfg = configureGroundGlassCamera(
        cam,
        opticsState,
        nearWorld,
        farWorld,
        inspectionWindow,
      );
    }
    if (!cfg.ok) {
      // Do not silently swallow errors — record diagnostic and fall back to symmetric perspective
      const reason = cfg.reason;
      if (reportedCameraConfigurationErrorRef.current !== reason) {
        console.warn("GroundGlass camera configuration failed:", reason);
        reportedCameraConfigurationErrorRef.current = reason;
      }
      // fallback symmetric camera
      const vertFovRad = 2 * Math.atan(CAMERA_CONSTANTS.filmHeightMm / (2 * imgDist));
      const vertFovDeg2 = (vertFovRad * 180) / Math.PI;
      cam.fov = vertFovDeg2;
      cam.aspect = widthPx / heightPx;
      cam.updateProjectionMatrix();
      const lensPos = new THREE.Vector3(opticsState.lensCenterWorld.x * 0.001, opticsState.lensCenterWorld.y * 0.001, opticsState.lensCenterWorld.z * 0.001);
      cam.position.copy(lensPos);
      const dir = new THREE.Vector3(opticsState.opticalAxis.direction.x, opticsState.opticalAxis.direction.y, opticsState.opticalAxis.direction.z);
      const lookAt = new THREE.Vector3().copy(lensPos).add(dir.multiplyScalar(1000));
      cam.lookAt(lookAt);
      cam.updateMatrixWorld(true);
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    } else {
      reportedCameraConfigurationErrorRef.current = null;
    }

    const configuredPose = cfg.ok ? cfg.pose : readGroundGlassCameraPose(cam);
    const projectionDeterminant = cfg.ok
      ? cfg.determinant
      : cam.projectionMatrix.determinant();
    const currentCameraInfo = readRuntimeInfo();
    if (
      currentCameraInfo &&
      (
        currentCameraInfo.cameraNearWorld !== cam.near ||
        currentCameraInfo.cameraFarWorld !== cam.far ||
        currentCameraInfo.cameraConfigurationOk !== cfg.ok ||
        currentCameraInfo.cameraConfigurationError !== (cfg.ok ? null : cfg.reason) ||
        currentCameraInfo.projectionDeterminant !== projectionDeterminant ||
        !matrixMatches(currentCameraInfo.projectionMatrix, cam.projectionMatrix.elements) ||
        currentCameraInfo.inspectionWindowActive !== inspectionWindow.active ||
        currentCameraInfo.inspectionCenterU !== inspectionWindow.centerU ||
        currentCameraInfo.inspectionCenterV !== inspectionWindow.centerV ||
        currentCameraInfo.sampledFilmWidthMm !== sampledFilmDimensions.widthMm ||
        currentCameraInfo.sampledFilmHeightMm !== sampledFilmDimensions.heightMm ||
        !tupleMatches(currentCameraInfo.cameraPositionWorld, configuredPose.positionWorld) ||
        !tupleMatches(currentCameraInfo.cameraUpWorld, configuredPose.upWorld) ||
        !tupleMatches(currentCameraInfo.cameraForwardWorld, configuredPose.forwardWorld)
      )
    ) {
      setRuntimeInfo({
        ...currentCameraInfo,
        cameraNearWorld: cam.near,
        cameraFarWorld: cam.far,
        cameraConfigurationOk: cfg.ok,
        cameraConfigurationError: cfg.ok ? null : cfg.reason,
        projectionDeterminant,
        projectionMatrix: [...cam.projectionMatrix.elements],
        cameraPositionWorld: configuredPose.positionWorld,
        cameraUpWorld: configuredPose.upWorld,
        cameraForwardWorld: configuredPose.forwardWorld,
        inspectionWindowActive: inspectionWindow.active,
        inspectionCenterU: inspectionWindow.centerU,
        inspectionCenterV: inspectionWindow.centerV,
        sampledFilmWidthMm: sampledFilmDimensions.widthMm,
        sampledFilmHeightMm: sampledFilmDimensions.heightMm,
      }, frameRequest ?? undefined);
    }


    // expose last cam far for debug / unit assertions
    // expose last cam far for debug via diagnostics (not logged per-frame)

    // update dynamic mesh positions created earlier
    try {
      // update rear if present
      const scene = offscreenScene.current as THREE.Scene;
      const rearMesh = scene.children.find((c) => (c as THREE.Mesh).geometry && (c as THREE.Mesh).material && (c as THREE.Mesh).geometry.type === 'BoxGeometry') as THREE.Mesh | undefined;
      if (rearMesh) {
        const f = vecToWorld(opticsState.filmCenterWorld);
        rearMesh.position.set(f[0], f[1], f[2]);
      }

      // update target meshes if any
      // assume target sphere geometries use 'SphereGeometry'
      scene.children.forEach((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry && m.geometry.type === 'SphereGeometry') {
          // update from scene definition positions in case they changed (rare)
          // no-op here
        }
      });
    } catch (err) { void err; }

    const post = postResourcesRef.current;
    if (post && hdrColor) {
      const exposure = developmentDisplayExposure;
      post.copyMaterial.uniforms.displayExposure.value =
        typeof exposure === "number" && Number.isFinite(exposure) && exposure > 0 ? exposure : 1;
    }
    const currentQualitySettings = getRenderQualitySettings(
      sizeInputsRef.current.renderQuality || "standard",
    );
    const currentMaximumCoCRadiusPx = Math.min(
      maximumBlurRadiusPx,
      currentQualitySettings.maximumCoCRadiusPx,
    );
    const profilingActive = profiler !== null && profiler.backend !== "disabled";
    if (profilingActive) {
      const profilingConfiguration: GroundGlassProfilingConfiguration = {
        sceneId: resolvedSceneId,
        renderQuality: sizeInputsRef.current.renderQuality || "standard",
        internalResolution: [
          dimsRef.current.internalWidthPx,
          dimsRef.current.internalHeightPx,
        ],
        gatherResolution: [
          post?.targets.gather.farTarget.width ?? Math.max(
            1,
            Math.floor(dimsRef.current.internalWidthPx * currentQualitySettings.gatherScale),
          ),
          post?.targets.gather.farTarget.height ?? Math.max(
            1,
            Math.floor(dimsRef.current.internalHeightPx * currentQualitySettings.gatherScale),
          ),
        ],
        gatherScale: currentQualitySettings.gatherScale,
        sampleCount: currentQualitySettings.sampleCount,
        maximumCoCRadiusPx: currentMaximumCoCRadiusPx,
        cocStorageFormat: post?.cocStorageFormat ?? null,
        footprintRepresentation: "local-affine-ellipse",
        dofTechnique: "physical-coc-near-far-oriented-gather",
        previewMode: previewMode === "raw" ? "raw" : "upright",
        rawDebug: Boolean(rawDebug),
        devicePixelRatio:
          typeof gl.getPixelRatio === "function"
            ? gl.getPixelRatio()
            : typeof window !== "undefined"
              ? window.devicePixelRatio
              : 1,
      };
      profiler.beginFrame(
        profilingConfiguration,
        Number.isFinite(frameDelta) ? (frameDelta as number) * 1000 : undefined,
      );
    }
    const measurePass = (
      pass: GroundGlassPassId,
      renderPass: () => void,
    ): void => {
      let scope: ReturnType<GroundGlassProfiler["beginPass"]> | null = null;
      let passFailed = false;
      let passFailure: unknown;
      try {
        if (profilingActive) scope = profiler.beginPass(pass);
        renderPass();
      } catch (error) {
        passFailed = true;
        passFailure = error;
      }
      try {
        scope?.end();
      } catch (error) {
        if (!passFailed) {
          passFailed = true;
          passFailure = error;
        }
      }
      if (passFailed) {
        failedPass = pass;
        throw passFailure;
      }
    };

    // Semantic pass order: source scene, CoC classification, far gather,
    // near gather, composite. Raw RTT Debug intentionally skips the middle
    // three stages; optional diagnostic readback follows the composite.
    const reflectionFrame = { capture: null as typeof mirrorCaptureRef.current };
    measurePass("sceneRender", () => {
      const scene = offscreenScene.current!;
      const subject = mountedSceneSubjectRef.current?.group;
      const receiver = mirrorCameraBody && subject ? getMirrorShiftAperture(subject) : null;
      const reflection = mirrorCaptureRef.current;
      const body = mirrorCameraBody?.children[0];
      if (mirrorCameraBody && reflection && subject && receiver && body) {
        const { internalWidthPx, internalHeightPx } = dimsRef.current;
        const previous = mirrorCaptureState.current;
        if (
          previous?.subject === subject && previous.body === body && previous.optics === opticsState &&
          previous.aperture === aperture && previous.focalLengthMm === focalLengthMm &&
          reflection.target.width === internalWidthPx && reflection.target.height === internalHeightPx &&
          matrixMatches(previous.projection, cam.projectionMatrix.elements) &&
          matrixMatches(previous.world, cam.matrixWorld.elements)
        ) {
          reflectionFrame.capture = reflection;
        } else {
          mirrorCaptureState.current = null;
          const start = import.meta.env.DEV ? performance.now() : 0;
          if (reflection.capture(
            renderer, scene, cam, subject, receiver, mirrorCameraBody, internalWidthPx, internalHeightPx,
          )) {
            reflectionFrame.capture = reflection;
            mirrorCaptureState.current = {
              subject, body, optics: opticsState, aperture, focalLengthMm,
              projection: cam.projectionMatrix.toArray(), world: cam.matrixWorld.toArray(),
            };
            mirrorCaptureCount.current++;
            if (import.meta.env.DEV) {
              const channel = renderer.domElement.closest("[data-rtt-resource-channel]");
              channel?.setAttribute("data-mirror-shift-rtt-capture-target", reflection.target.texture.uuid);
              channel?.setAttribute("data-mirror-shift-rtt-capture-size", `${reflection.target.width}x${reflection.target.height}`);
              channel?.setAttribute("data-mirror-shift-rtt-capture-count", String(mirrorCaptureCount.current));
              channel?.setAttribute("data-mirror-shift-rtt-capture-submit-ms", (performance.now() - start).toFixed(2));
            }
          }
        }
      }
      gl.setRenderTarget(renderTarget.current);
      gl.setClearColor(SKY_COLOR.getHex(), 1);
      gl.clear(true, true, true);
      const original = receiver?.material;
      if (receiver && reflectionFrame.capture) receiver.material = reflectionFrame.capture.material;
      try {
        gl.render(scene, cam);
      } finally {
        if (receiver && original) receiver.material = original;
      }
    });

    // 2) Full-resolution signed CoC, near/far aperture gathers, then composite.
    if (post) {
      const {
        postSceneCoc,
        postSceneGather,
        postSceneComposite,
        orthoCam,
        displayScene,
        copyMaterial,
      } = post;
      const {
        coc: { classificationTarget: cocRT },
        gather: { farTarget: gatherRT, nearTarget: nearGatherRT },
        composite: { outputTarget: finalRT },
        diagnostics: {
          rawSceneTarget: rawDiagnosticRT,
          compositeOutputTarget: finalDiagnosticRT,
        },
      } = post.targets;
      // The optional probe receives the actual attachment separately from the
      // fallback so a depth read cannot be mistaken for scene geometry depth.
      const actualDepthTexture = (renderTarget.current as unknown as {
        depthTexture?: THREE.DepthTexture;
      }).depthTexture ?? null;
      // Prefer the renderTarget.depthTexture when available, otherwise use a 1.0 depth fallback.
      const depthTex = actualDepthTexture ?? fallbackDepthRef.current ?? null;
      // A missing depth texture is surfaced through diagnostics. Keep the DOF
      // path active with the explicit far-depth texture instead of silently
      // changing the user's preview to Raw RTT.
      const isFallbackDepth = depthTex === fallbackDepthRef.current;
      const cocStorageMaxMm = resolveGroundGlassCocStorageMaxMm({
        maximumCoCRadiusPx: currentMaximumCoCRadiusPx,
        filmWidthMm: sampledFilmDimensions.widthMm,
        renderWidthPx: dimsRef.current.internalWidthPx,
      });
      const footprintStorageMaxMm = Math.max(1e-6, cocStorageMaxMm * 0.5);

      const cocMesh = postSceneCoc.children[0] as THREE.Mesh;
      const cocMaterial = cocMesh.material as THREE.ShaderMaterial;
      const gatherMesh = postSceneGather.children[0] as THREE.Mesh;
      const gatherMaterial = gatherMesh.material as THREE.ShaderMaterial;
      synchronizeGroundGlassDofClipRange(
        [cocMaterial, gatherMaterial],
        cam.near,
        cam.far,
      );
      cocMaterial.uniforms.tDepth.value = depthTex;
      if (mirrorCameraBody) {
        bindMirrorShiftGroundGlassFocus(cocMaterial, sourceRenderTarget.texture, reflectionFrame.capture);
      }
      cocMaterial.uniforms.useRaw.value = 0.0;
      cocMaterial.uniforms.renderWidth.value = dimsRef.current.internalWidthPx;
      cocMaterial.uniforms.renderHeight.value = dimsRef.current.internalHeightPx;
      cocMaterial.uniforms.cocStorageMaxMm.value = cocStorageMaxMm;
      cocMaterial.uniforms.footprintStorageMaxMm.value = footprintStorageMaxMm;
      gatherMaterial.uniforms.cocStorageMaxMm.value = cocStorageMaxMm;
      gatherMaterial.uniforms.footprintStorageMaxMm.value = footprintStorageMaxMm;

      // Prepare typed optical state once and apply it to both CoC and gather.
      let uniformPreparationError: string | null = null;
      let preparedDofState: ReturnType<typeof createGroundGlassDofRenderState> | null = null;
      // Keep the composite at a neutral gain until a valid physical DOF state
      // has been prepared. This is the safe fallback for malformed optics;
      // Raw RTT Debug deliberately remains an unmodified render diagnostic.
      let groundGlassIlluminanceGain = 1.0;
      try {
        const displayOpticsState = resolveGroundGlassDisplayOpticsState(resolvedSceneId, opticsState);
        preparedDofState = createGroundGlassDofRenderState(
          displayOpticsState,
          cam,
          focalLengthMm,
          CAMERA_CONSTANTS.filmWidthMm,
          CAMERA_CONSTANTS.filmHeightMm,
          ACCEPTABLE_COC_DIAMETER_MM,
          aperture,
          dimsRef.current.internalWidthPx,
          dimsRef.current.internalHeightPx,
          currentMaximumCoCRadiusPx,
          sampledFilmDimensions.widthMm,
          sampledFilmDimensions.heightMm,
          dimsRef.current.logicalWidthPx,
        );
        if (!rawDebug) {
          groundGlassIlluminanceGain = resolveGroundGlassRelativeIlluminance({
            apertureFNumber: aperture,
            focalLengthMm,
            // A fallback optics state may contain a geometrically plausible
            // film plane, but it is not trustworthy physical focus data.
            imageDistanceMm: opticsState.diagnostics.fallbackApplied
              ? null
              : preparedDofState.optics.imageDistanceMm,
          });
        }
      } catch (err) {
        uniformPreparationError = err instanceof Error ? err.message : String(err);
      }

      const physicalRenderState: GroundGlassPhysicalRenderState = {
        dof: preparedDofState,
        coverage: coverageRenderState,
        naturalIllumination: naturalIlluminationRenderState,
        relativeIlluminanceGain: groundGlassIlluminanceGain,
      };

      if (preparedDofState) {
        bindGroundGlassDofStateToCocMaterial(cocMaterial, preparedDofState);
        reportedUniformPreparationErrorRef.current = null;
      } else {
        // Keep the last valid shader state. Do not conceal configuration errors
        // by silently switching the user to Raw RTT.
        if (uniformPreparationError && reportedUniformPreparationErrorRef.current !== uniformPreparationError) {
          console.warn("GroundGlass DOF uniform preparation failed:", uniformPreparationError);
          reportedUniformPreparationErrorRef.current = uniformPreparationError ?? "unknown";
        }
      }

      // Raw debug is a true bypass: the full-resolution scene color remains
      // the source of truth and never passes through the scaled gather target.
      if (!rawDebug) {
        measurePass("cocFootprint", () => {
          gl.setRenderTarget(cocRT);
          gl.setClearColor(SKY_COLOR.getHex(), 1);
          gl.clear(true, true, true);
          gl.render(postSceneCoc, orthoCam);
        });

        gatherMaterial.uniforms.tColor.value = (renderTarget.current as THREE.WebGLRenderTarget).texture;
        gatherMaterial.uniforms.tDepth.value = depthTex;
        if (mirrorCameraBody) {
          bindMirrorShiftGroundGlassDepth(gatherMaterial, reflectionFrame.capture?.target ?? null);
        }
        gatherMaterial.uniforms.tCoC.value = cocRT.texture;
        gatherMaterial.uniforms.useRaw.value = 0.0;
        gatherMaterial.uniforms.sampleCount.value = currentQualitySettings.sampleCount;
        gatherMaterial.uniforms.maximumCoCRadiusPx.value = currentMaximumCoCRadiusPx;
        gatherMaterial.uniforms.renderWidth.value = dimsRef.current.internalWidthPx;
        gatherMaterial.uniforms.renderHeight.value = dimsRef.current.internalHeightPx;
        if (preparedDofState) {
          bindGroundGlassDofStateToGatherMaterial(gatherMaterial, preparedDofState);
        } else {
          if (uniformPreparationError && reportedUniformPreparationErrorRef.current !== uniformPreparationError) {
            console.warn("GroundGlass DOF uniform preparation failed:", uniformPreparationError);
            reportedUniformPreparationErrorRef.current = uniformPreparationError ?? "unknown";
          }
        }

        measurePass("farGather", () => {
          gl.setRenderTarget(gatherRT);
          gl.setClearColor(SKY_COLOR.getHex(), 1);
          gl.clear(true, true, true);
          gatherMaterial.uniforms.gatherLayer.value = 0.0;
          gl.render(postSceneGather, orthoCam);
        });

        measurePass("nearGather", () => {
          gl.setRenderTarget(nearGatherRT);
          gl.setClearColor(SKY_COLOR.getHex(), 0);
          gl.clear(true, true, true);
          gatherMaterial.uniforms.gatherLayer.value = 1.0;
          gl.render(postSceneGather, orthoCam);
        });
      }

      const compositeMesh = postSceneComposite.children[0] as THREE.Mesh;
      const compositeMaterial = compositeMesh.material as THREE.ShaderMaterial;
      compositeMaterial.uniforms.tGather.value = rawDebug
        ? (renderTarget.current as THREE.WebGLRenderTarget).texture
        : gatherRT.texture;
      compositeMaterial.uniforms.tNearGather.value = nearGatherRT.texture;
      compositeMaterial.uniforms.useNearGather.value = rawDebug ? 0.0 : 1.0;
      const displayTransform = resolveGroundGlassRttDisplayTransform(previewMode);
      compositeMaterial.uniforms.flipDisplayX.value = displayTransform.flipDisplayX ? 1.0 : 0.0;
      compositeMaterial.uniforms.flipDisplayY.value = displayTransform.flipDisplayY ? 1.0 : 0.0;
      compositeMaterial.uniforms.renderWidth.value = dimsRef.current.internalWidthPx;
      compositeMaterial.uniforms.renderHeight.value = dimsRef.current.internalHeightPx;
      bindGroundGlassPhysicalStateToComposite(compositeMaterial, physicalRenderState);
      const currentIlluminanceInfo = readRuntimeInfo();
      const coverageConicQuadratic = opticsState.groundGlassCoverage.kind === "nonparallel-conic"
        ? [
            opticsState.groundGlassCoverage.quadratic.a,
            opticsState.groundGlassCoverage.quadratic.b,
            opticsState.groundGlassCoverage.quadratic.c,
            opticsState.groundGlassCoverage.quadratic.d,
            opticsState.groundGlassCoverage.quadratic.e,
            opticsState.groundGlassCoverage.quadratic.f,
          ].map((value) => value.toPrecision(12)).join(",")
        : undefined;
      const coverageConicAxial = opticsState.groundGlassCoverage.kind === "nonparallel-conic"
        ? [
            opticsState.groundGlassCoverage.axial.x,
            opticsState.groundGlassCoverage.axial.y,
            opticsState.groundGlassCoverage.axial.constant,
          ].map((value) => value.toPrecision(12)).join(",")
        : undefined;
      const naturalIlluminationState = opticsState.groundGlassNaturalIllumination;
      const naturalIlluminationStateJson = JSON.stringify(naturalIlluminationState);
      const naturalIlluminationReferenceDistanceMm = naturalIlluminationState.kind === "parallel-cos4"
        ? naturalIlluminationState.imageDistanceMm
        : naturalIlluminationState.kind === "nonparallel-geometric"
          ? naturalIlluminationState.referenceImageDistanceMm
          : undefined;
      if (
        currentIlluminanceInfo &&
        (
          currentIlluminanceInfo.groundGlassIlluminanceGain !== groundGlassIlluminanceGain ||
          currentIlluminanceInfo.groundGlassNaturalIlluminationEnabled !==
            naturalIlluminationRenderState.enabled ||
          currentIlluminanceInfo.groundGlassNaturalIlluminationKind !==
            naturalIlluminationState.kind ||
          currentIlluminanceInfo.groundGlassNaturalIlluminationStateJson !== naturalIlluminationStateJson ||
          currentIlluminanceInfo.groundGlassNaturalIlluminationImageDistanceMm !==
            naturalIlluminationReferenceDistanceMm ||
          currentIlluminanceInfo.groundGlassNaturalIlluminationOffsetXMm !==
            (opticsState.groundGlassNaturalIllumination.kind === "parallel-cos4"
              ? opticsState.groundGlassNaturalIllumination.opticalAxisOffsetXMm
              : undefined) ||
          currentIlluminanceInfo.groundGlassNaturalIlluminationOffsetYMm !==
            (opticsState.groundGlassNaturalIllumination.kind === "parallel-cos4"
              ? opticsState.groundGlassNaturalIllumination.opticalAxisOffsetYMm
              : undefined)
          || currentIlluminanceInfo.groundGlassCoverageEnabled !==
            coverageRenderState.active
          || currentIlluminanceInfo.groundGlassCoverageKind !==
            opticsState.groundGlassCoverage.kind
          || currentIlluminanceInfo.groundGlassPhysicalBoundaryRadiusPx !==
            (preparedDofState?.physicalCoC.visibleBoundaryRadiusPx ??
              (ACCEPTABLE_COC_DIAMETER_MM * dimsRef.current.logicalWidthPx) /
                sampledFilmDimensions.widthMm / 2)
          || currentIlluminanceInfo.groundGlassCoverageRadiusMm !==
            (opticsState.groundGlassCoverage.kind === "parallel-circle"
              ? opticsState.groundGlassCoverage.imageCircleRadiusMm
              : undefined)
          || currentIlluminanceInfo.groundGlassCoverageOffsetXMm !==
            (opticsState.groundGlassCoverage.kind === "parallel-circle"
              ? opticsState.groundGlassCoverage.opticalAxisOffsetXMm
              : undefined)
          || currentIlluminanceInfo.groundGlassCoverageOffsetYMm !==
            (opticsState.groundGlassCoverage.kind === "parallel-circle"
              ? opticsState.groundGlassCoverage.opticalAxisOffsetYMm
              : undefined)
          || currentIlluminanceInfo.groundGlassCoverageConicQuadratic !==
            coverageConicQuadratic
          || currentIlluminanceInfo.groundGlassCoverageConicAxial !==
            coverageConicAxial
        )
      ) {
        setRuntimeInfo({
          ...currentIlluminanceInfo,
          groundGlassIlluminanceGain,
          groundGlassNaturalIlluminationEnabled: naturalIlluminationRenderState.enabled,
          groundGlassNaturalIlluminationKind: naturalIlluminationState.kind,
          groundGlassNaturalIlluminationStateJson: naturalIlluminationStateJson,
          groundGlassNaturalIlluminationImageDistanceMm: naturalIlluminationReferenceDistanceMm,
          groundGlassNaturalIlluminationOffsetXMm:
            naturalIlluminationState.kind === "parallel-cos4"
              ? naturalIlluminationState.opticalAxisOffsetXMm
              : undefined,
          groundGlassNaturalIlluminationOffsetYMm:
            naturalIlluminationState.kind === "parallel-cos4"
              ? naturalIlluminationState.opticalAxisOffsetYMm
              : undefined,
          groundGlassNaturalIlluminationReferenceFilmIncidenceCosine:
            naturalIlluminationState.kind === "nonparallel-geometric"
              ? naturalIlluminationState.referenceFilmIncidenceCosine
              : undefined,
          groundGlassCoverageEnabled: coverageRenderState.active,
          groundGlassCoverageKind: opticsState.groundGlassCoverage.kind,
          groundGlassPhysicalBoundaryRadiusPx:
            preparedDofState?.physicalCoC.visibleBoundaryRadiusPx ??
            (ACCEPTABLE_COC_DIAMETER_MM * dimsRef.current.logicalWidthPx) /
              sampledFilmDimensions.widthMm / 2,
          groundGlassCoverageRadiusMm:
            opticsState.groundGlassCoverage.kind === "parallel-circle"
              ? opticsState.groundGlassCoverage.imageCircleRadiusMm
              : undefined,
          groundGlassCoverageOffsetXMm:
            opticsState.groundGlassCoverage.kind === "parallel-circle"
              ? opticsState.groundGlassCoverage.opticalAxisOffsetXMm
              : undefined,
          groundGlassCoverageOffsetYMm:
            opticsState.groundGlassCoverage.kind === "parallel-circle"
              ? opticsState.groundGlassCoverage.opticalAxisOffsetYMm
              : undefined,
          groundGlassCoverageConicQuadratic: coverageConicQuadratic,
          groundGlassCoverageConicAxial: coverageConicAxial,
        }, frameRequest ?? undefined);
      }

      // Keep the final DOF result in an owned target. Besides enabling a
      // deterministic render sanity readback, this prevents a transient empty
      // default framebuffer from becoming the Ground Glass source of truth.
      measurePass("composite", () => {
        gl.setRenderTarget(finalRT);
        gl.setClearColor(SKY_COLOR.getHex(), 1);
        gl.clear(true, true, true);
        gl.render(postSceneComposite, orthoCam);
      });

      const mirrorPublicProbe = import.meta.env.DEV && mirrorCameraBody &&
        new URLSearchParams(window.location.search).get("mirrorShiftReflectionProbe") === "1";
      if (
        import.meta.env.DEV && !rawDebug && frameGeneration && frameRequest &&
        ((hdrColor && developmentProbeFrame) || mirrorPublicProbe)
      ) {
        try {
          const describeTargetStorage = (target: THREE.WebGLRenderTarget) => ({
            width: target.width,
            height: target.height,
            format: target.texture.format,
            type: target.texture.type,
            colorSpace: target.texture.colorSpace,
            samples: target.samples,
          });
          const probeFrame: GroundGlassDevelopmentProbeFrame = {
            renderer,
            generation: frameGeneration,
            request: frameRequest,
            frameId: `${frameGeneration.generationId}:frame:${frameSequenceRef.current + 1}`,
            resourceGeneration: resourceGenerationRef.current,
            targets: {
              scene: sourceRenderTarget,
              far: gatherRT,
              near: nearGatherRT,
              composite: finalRT,
            },
            cocTarget: cocRT,
            depthTexture: actualDepthTexture,
            mirrorShiftReflection: reflectionFrame.capture ?? undefined,
            depthSource: isFallbackDepth ? "fallback-texture" : "scene-depth-texture",
            cocStorageFormat: post.cocStorageFormat,
            cocStorageMaxMm,
            footprintStorageMaxMm,
            targetStorage: {
              scene: describeTargetStorage(sourceRenderTarget),
              coc: describeTargetStorage(cocRT),
              far: describeTargetStorage(gatherRT),
              near: describeTargetStorage(nearGatherRT),
              composite: describeTargetStorage(finalRT),
            },
            camera: {
              near: cam.near,
              far: cam.far,
              projectionMatrix: Array.from(cam.projectionMatrix.elements),
              projectionMatrixInverse: Array.from(cam.projectionMatrixInverse.elements),
              matrixWorld: Array.from(cam.matrixWorld.elements),
              matrixWorldInverse: Array.from(cam.matrixWorldInverse.elements),
            },
            renderQuality: String(renderQuality ?? "standard"),
            physical: physicalRenderState,
            displayExposure: Number(copyMaterial.uniforms.displayExposure.value),
          };
          if (hdrColor) developmentProbeFrame?.(probeFrame);
          if (mirrorPublicProbe && offscreenScene.current) {
            document.dispatchEvent(new CustomEvent<MirrorShiftPublicFrameProbe>("vcs:mirror-shift-public-frame-probe", {
              detail: {
                frame: probeFrame,
                scene: offscreenScene.current,
                body: mirrorCameraBody,
                previewMode,
                inspectionWindow,
              },
            }));
          }
        } catch (error) {
          console.error("Ground Glass development probe failed:", error);
        }
      }

      const renderSanityStateKey = createGroundGlassRenderSanityStateKey({
        resourceGeneration: resourceGenerationRef.current,
        sceneId: resolvedSceneId,
        previewMode,
        subjectIdentity: sceneProfile.renderSanityIdentity,
        rawDebug: rawDebug,
        aperture: aperture,
        internalWidthPx: dimsRef.current.internalWidthPx,
        internalHeightPx: dimsRef.current.internalHeightPx,
        opticsState,
        configuredCameraPose: configuredPose,
        inspectionWindow,
        effectiveClipNearWorld: nearWorld,
        effectiveClipFarWorld: farWorld,
      });
      const sanityStateKey = `${renderSanityStateKey}|subject-generation:${sceneSubjectGenerationRef.current}${hdrColor ? `|hdr-exposure:${copyMaterial.uniforms.displayExposure.value}` : ""}`;

      const renderSanityEnabled =
        import.meta.env.DEV &&
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("rttDiagnostics") === "1";
      if (
        renderSanityEnabled &&
        mountedSceneSubjectRef.current !== null &&
        lastRenderSanityStateKeyRef.current !== sanityStateKey
      ) {
        const rawPixels = new Uint8Array(32 * 32 * 4);
        const finalPixels = new Uint8Array(32 * 32 * 4);
        lastRenderSanityStateKeyRef.current = sanityStateKey;
        try {
          copyMaterial.uniforms.tColor.value = sourceRenderTarget.texture;
          gl.setRenderTarget(rawDiagnosticRT);
          gl.setClearColor(SKY_COLOR.getHex(), 1);
          gl.clear(true, true, true);
          gl.render(displayScene, orthoCam);
          gl.readRenderTargetPixels(rawDiagnosticRT, 0, 0, 32, 32, rawPixels);

          copyMaterial.uniforms.tColor.value = finalRT.texture;
          gl.setRenderTarget(finalDiagnosticRT);
          gl.setClearColor(SKY_COLOR.getHex(), 1);
          gl.clear(true, true, true);
          gl.render(displayScene, orthoCam);
          gl.readRenderTargetPixels(finalDiagnosticRT, 0, 0, 32, 32, finalPixels);

          const rawSanity = analyzeGroundGlassRenderSanity(rawPixels);
          const finalSanity = analyzeGroundGlassRenderSanity(finalPixels);
          const currentInfo = readRuntimeInfo();
          if (currentInfo) {
            setRuntimeInfo({
              ...currentInfo,
              cameraNearWorld: cam.near,
              cameraFarWorld: cam.far,
              cameraConfigurationOk: cfg.ok,
              cameraConfigurationError: cfg.ok ? null : cfg.reason,
              projectionDeterminant,
              projectionMatrix: [...cam.projectionMatrix.elements],
              cameraPositionWorld: configuredPose.positionWorld,
              cameraUpWorld: configuredPose.upWorld,
              cameraForwardWorld: configuredPose.forwardWorld,
              depthTextureAvailable: !isFallbackDepth,
              dofMode:
                preparedDofState?.model === "derived-planes"
                  ? "derived-planes"
                  : opticsState.diagnostics.groundGlassDofModel ?? "parallel-thin-lens",
              uniformsFinite: Boolean(preparedDofState),
              uniformPreparationError,
              focalLengthMm: preparedDofState?.optics.focalLengthMm,
              rawColorVariance: rawSanity.luminanceVariance,
              rawNonBackgroundPixelCount: rawSanity.nonBackgroundPixelCount,
              rawContentful: rawSanity.contentful,
              finalColorVariance: finalSanity.luminanceVariance,
              finalNonBackgroundPixelCount: finalSanity.nonBackgroundPixelCount,
              finalContentful: finalSanity.contentful,
              renderSanitySampleCount: rawSanity.sampleCount,
              renderSanitySubjectGeneration: sceneSubjectGenerationRef.current,
              renderSanityStateKey: sanityStateKey,
              renderSanitySubjectIdentity: sceneProfile.renderSanityIdentity,
              renderSanityError: null,
              renderExtentPolicy: extentResolution.policy,
              renderExtentReason: extentResolution.reason,
              renderExtentIdentity: extentIdentity,
            }, frameRequest ?? undefined);
          }
        } catch (error) {
          const currentInfo = readRuntimeInfo();
          if (currentInfo) {
            setRuntimeInfo({
              ...currentInfo,
              renderSanitySubjectGeneration: sceneSubjectGenerationRef.current,
              renderSanityStateKey: sanityStateKey,
              renderSanitySubjectIdentity: sceneProfile.renderSanityIdentity,
              renderSanityError: error instanceof Error ? error.message : String(error),
            }, frameRequest ?? undefined);
          }
        }
        copyMaterial.uniforms.tColor.value = finalRT.texture;
      }

      // Final blit always samples the owned composited target.
      copyMaterial.uniforms.tColor.value = finalRT.texture;
      gl.setRenderTarget(null);
      gl.setClearColor(SKY_COLOR.getHex(), 1);
      gl.clear(true, true, true);
      gl.render(displayScene, orthoCam);
      displayOutputCompleted = true;
    } else {
      gl.setRenderTarget(null);
    }

    if (
      rttRendererMetricsEnabled &&
      _state.clock.elapsedTime - lastRendererStatsSampleAtRef.current >= 0.35
    ) {
      lastRendererStatsSampleAtRef.current = _state.clock.elapsedTime;
      const currentInfo = readRuntimeInfo();
      if (currentInfo) {
        setRuntimeInfo({
          ...currentInfo,
          rendererStats: {
            calls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            points: renderer.info.render.points,
            lines: renderer.info.render.lines,
            geometries: renderer.info.memory.geometries,
            textures: renderer.info.memory.textures,
          sampledAtMs: performance.now(),
          },
        }, frameRequest ?? undefined);
      }
    }

      },
      (error) => {
        try {
          profiler?.invalidateCurrentFrame();
        } catch {
          // Preserve the original renderer exception if diagnostic publication fails.
        }
        lastRenderSanityStateKeyRef.current = null;
        const currentInfo = readRuntimeInfo();
        if (currentInfo) {
          setRuntimeInfo({
            ...currentInfo,
            rawColorVariance: undefined,
            rawNonBackgroundPixelCount: undefined,
            rawContentful: undefined,
            finalColorVariance: undefined,
            finalNonBackgroundPixelCount: undefined,
            finalContentful: undefined,
            renderSanitySampleCount: undefined,
            renderSanitySubjectGeneration: undefined,
            renderSanityStateKey: undefined,
            renderSanitySubjectIdentity: undefined,
            renderSanityError: undefined,
            frameExecutionError:
              error instanceof Error ? error.message : String(error),
            failedPass,
            rendererStats: undefined,
          }, frameRequest ?? undefined);
        }
        if (frameGeneration && frameRequest) {
          try {
            onFrameResultRef.current?.({
              status: "failed",
              generation: frameGeneration,
              request: frameRequest,
              failedStage: failedPass ?? null,
              failureReason: error instanceof Error ? error.message : String(error),
            });
          } catch {
            // Diagnostic/publication callbacks must not replace the original render failure.
          }
        }
      },
    );
    if (webglContextLostRef.current || renderer.getContext().isContextLost()) {
      reportWebGlContextLost();
    }
    if (
      displayOutputCompleted &&
      frameGeneration &&
      frameRequest &&
      !webglContextLostRef.current &&
      !renderer.getContext().isContextLost()
    ) {
      frameSequenceRef.current += 1;
      try {
        onFrameResultRef.current?.({
          status: "completed",
          generation: frameGeneration,
          request: completedRequestIdentity ?? frameRequest,
          frameId: `${frameGeneration.generationId}:frame:${frameSequenceRef.current}`,
          requiredOperations: "all-completed",
        });
      } catch {
        // Publication callbacks are observational and cannot invalidate rendered output.
      }
    }
    profiler?.endFrame();
    const currentInfo = readRuntimeInfo();
    if (
      currentInfo &&
      (currentInfo.frameExecutionError !== undefined ||
        currentInfo.failedPass !== undefined)
    ) {
      setRuntimeInfo({
        ...currentInfo,
        frameExecutionError: undefined,
        failedPass: undefined,
      }, frameRequest ?? undefined);
    }
  }, 1);

  return mirrorCameraBody
    ? createPortal(
        <ConceptualViewCamera
          opticsState={opticsState}
          aperture={isApertureValue(aperture) ? aperture : sceneDefinition.cameraPreset.aperture}
          focalLengthMm={focalLengthMm}
        />,
        mirrorCameraBody,
      )
    : null;
}

export const GroundGlassRTT: React.FC<GroundGlassRTTProps> = ({
  opticsState,
  focalLengthMm,
  scene,
  widthPx,
  heightPx,
  aperture,
  previewMode,
  rawDebug,
  renderQuality,
  channel = "default",
  inspectionWindow,
  presentationRegion,
  variationDescriptor,
  courtyardExtentIntent,
  renderExtent,
  onRenderExtentWitness,
  onRenderExtentWitnessRevoked,
  effectiveCameraMovementCalibration,
  onRuntimeInfoChange,
  onRuntimeObservation,
  rendererGeneration,
  acceptedRequestIdentity,
  onAdapterStarted,
  onRendererMounted,
  onFrameResult,
  onAdapterDisposed,
  developmentSceneProfileOverride,
  developmentHdrColor,
  developmentDisplayExposure,
  developmentPrepareScene,
  developmentProbeFrame,
}) => {
  const onAdapterStartedRef = useRef(onAdapterStarted);
  const onAdapterDisposedRef = useRef(onAdapterDisposed);
  onAdapterStartedRef.current = onAdapterStarted;
  onAdapterDisposedRef.current = onAdapterDisposed;
  const cleanupCoordinatorRef = useRef<Readonly<{
    generationId: string;
    coordinator: GroundGlassCleanupEvidenceCoordinator;
  }> | null>(null);
  if (!rendererGeneration) {
    cleanupCoordinatorRef.current = null;
  } else if (cleanupCoordinatorRef.current?.generationId !== rendererGeneration.generationId) {
    const generation = rendererGeneration;
    cleanupCoordinatorRef.current = {
      generationId: generation.generationId,
      coordinator: new GroundGlassCleanupEvidenceCoordinator((outcome, reason) => {
        onAdapterDisposedRef.current?.(generation, outcome, reason);
      }),
    };
  }
  const reportCleanupOwnerAcquired = React.useCallback((owner: GroundGlassCleanupOwner) => {
    cleanupCoordinatorRef.current?.coordinator.acquired(owner);
  }, []);
  const reportCleanupOwnerCompleted = React.useCallback((
    owner: GroundGlassCleanupOwner,
    outcome: GroundGlassCleanupOutcome,
    reason?: string,
  ) => {
    cleanupCoordinatorRef.current?.coordinator.ownerCleanupCompleted(owner, outcome, reason);
  }, []);
  const handleCanvasCreated = React.useCallback((state: RootState) => {
    if (!rendererGeneration) return;
    onAdapterStartedRef.current?.(rendererGeneration);
    const coordinator = cleanupCoordinatorRef.current?.coordinator;
    if (!coordinator) return;
    observeGroundGlassCanvasRetirement(
      state.gl as unknown as WebGLRenderer,
      coordinator,
    );
  }, [rendererGeneration]);

  // Canvas is used to host the three.js scene that displays the render target as a fullscreen quad.
  const resolvedProfile = renderQuality ?? ("standard" as import("../types/ui").RenderQualityProfile);
  const qualitySettings = getRenderQualitySettings(resolvedProfile);

  return (
    <div data-rtt-resource-channel={channel} style={{ width: "100%", height: "100%" }}>
      <Canvas
        dpr={qualitySettings.dpr}
        resize={{ offsetSize: true }}
        style={{ width: "100%", height: "100%" }}
        gl={GROUND_GLASS_GL_OPTIONS}
        orthographic={false}
        shadows={{ type: PRESENTATION_SHADOW_MAP_TYPE }}
        onCreated={handleCanvasCreated}
      >
        <OffscreenRenderer
          opticsState={opticsState}
          focalLengthMm={focalLengthMm}
          scene={scene}
          widthPx={widthPx}
          heightPx={heightPx}
          aperture={aperture}
          previewMode={previewMode}
          rawDebug={rawDebug}
          renderQuality={renderQuality}
          channel={channel}
          inspectionWindow={inspectionWindow}
          presentationRegion={presentationRegion}
          variationDescriptor={variationDescriptor}
          courtyardExtentIntent={courtyardExtentIntent}
          renderExtent={renderExtent}
          onRenderExtentWitness={onRenderExtentWitness}
          onRenderExtentWitnessRevoked={onRenderExtentWitnessRevoked}
          effectiveCameraMovementCalibration={effectiveCameraMovementCalibration}
          rendererGeneration={rendererGeneration}
          acceptedRequestIdentity={acceptedRequestIdentity}
          onRendererMounted={onRendererMounted}
          onFrameResult={onFrameResult}
          onRuntimeInfoChange={onRuntimeInfoChange}
          onRuntimeObservation={onRuntimeObservation}
          onCleanupOwnerAcquired={reportCleanupOwnerAcquired}
          onCleanupOwnerCompleted={reportCleanupOwnerCompleted}
          developmentSceneProfileOverride={developmentSceneProfileOverride}
          developmentHdrColor={developmentHdrColor}
          developmentDisplayExposure={developmentDisplayExposure}
          developmentPrepareScene={developmentPrepareScene}
          developmentProbeFrame={developmentProbeFrame}
        />
      </Canvas>
    </div>
  );
};

export default GroundGlassRTT;
