/* eslint-disable react-refresh/only-export-components */
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { add, scale } from "../core/math/vec";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ErrorInfo, RefObject } from "react";
import { Camera, DoubleSide, Vector3 } from "three";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { OrbitControls as OrbitControlsController } from "three-stdlib";
import type { ApertureValue, CameraState } from "../types/camera";
import type { DerivedOpticsState } from "../types/optics";
import type { SceneAsset, SceneDefinition } from "../types/scene";
import type { SceneVariationDescriptor } from "../types/sceneVariation";
import type { RenderQualityProfile } from "../types/ui";
import { CAMERA_CONSTANTS, DEFAULT_CAMERA_STATE } from "../utils/constants";
import "../i18n";
import { simulatorMessageKeys } from "../i18n/simulatorMessageKeys";
import { getRenderQualitySettings } from "./renderQuality";
import { getVisibleSceneLegendKeys } from "./sceneLegendHelpers";
import {
  createPhysicalLensCoverageSurfaceMesh,
  resolvePhysicalImageCircleCoverageRays,
  resolvePhysicalLensCoverageRays,
  resolvePhysicalLensCoverageRenderGeometry,
  type PhysicalImageCircleRenderGeometry,
  type PhysicalLensCoverageRenderGeometry,
} from "./imageCircleGeometry";
import {
  createScenePlaneOverlayGeometry,
  getScenePlaneOverlayBounds,
  type ScenePlaneOverlayGeometry,
} from "./scenePlaneOverlayGeometry";
import { createScheimpflugConstructionGeometry } from "./scheimpflugConstructionGeometry";
import { quaternionForPlaneNormal } from "./planeOrientation";
import { deriveOpticsState } from "../core/optics/deriveOpticsState";
import {
  getRegisteredSceneSubject,
  getSceneSubjectRegistration,
} from "./sceneSubjectRegistry";
import {
  translateObserverViewToTarget,
  type ObserverViewState,
  type SceneViewportFraming,
  type SceneViewFocus,
} from "./sceneViewFraming";
import { useAppStore } from "../state/appStore";
import { selectEffectiveCameraMovementCalibration } from "../state/selectors";
import { CameraBodyAssembly } from "./CameraBodyAssembly";
import { MirrorShiftObserverPlanarCapture } from "./MirrorShiftObserverPlanarCapture";
import {
  ConceptualViewCamera,
  type ConceptualCameraPresentation,
} from "./ConceptualViewCamera";
import {
  CAMERA_MOVEMENT_BASELINE_PRESENTATION,
  resolveCameraMovementLatticePresentation,
  type CameraMovementLatticePresentation,
} from "../scenes/presentation/understandingCameraMovements";
import { FocusFundamentalsTeachingCues } from "./FocusFundamentalsTeachingCues";
import {
  deriveFocusFundamentalsReferenceOptics,
  resolveFocusFundamentalsActiveStandard,
  resolveFocusFundamentalsTeachingCue,
} from "../scenes/focusFundamentalsPresentation";
import {
  PresentationLighting,
  TeachingShadowParticipation,
} from "./TeachingLighting";
import { resolveScenePresentationLighting } from "./presentationLighting";
import { PRESENTATION_SHADOW_MAP_TYPE } from "./presentationLightingContract";
import { WorldIllumination } from "./WorldIllumination";
import { resolveSceneWorldIllumination } from "../scenes/illumination/sceneWorldIllumination";
import {
  ObserverWorldEnvironmentStatusOwner,
  type ObserverWorldEnvironmentRealizationToken,
  type ObserverWorldEnvironmentStatus,
} from "./observerWorldEnvironmentStatus";
import type { SceneGraphCapacityMetrics } from "./sceneCapacityProfiling";
import {
  type SelectedObserverBackend,
} from "./backend/observerBackend";
import { resolveObserverCanvasInitialization } from "./backend/observerRendererInitialization";
import type { ObserverSceneCompatibility } from "./backend/observerSceneCompatibility";
import { AnatomyMaterialAuditProbe } from "./anatomyMaterialAuditProbe";
import { AnatomyGpuBlendIntermediateProbe } from "./AnatomyGpuBlendIntermediateProbe";
import { ObserverCanvasErrorBoundary } from "./backend/ObserverCanvasErrorBoundary";
import {
  resolveObserverVisualPipelineCapabilities,
  resolveObserverRendererRuntime,
  type ObserverVisualPipelineCapabilities,
} from "./backend/observerVisualPipelineCapabilities";
import {
  recordRendererLifecycleEvent,
  rendererLifecycleTraceEnabled,
} from "./testing/m7nRendererLifecycleTrace";
import type { ObserverWebGpuAdapterAvailability } from "./backend/observerWebGpuDiagnostic";
import type { ObserverOutputPolicySelection } from "./backend/observerOutputPolicy";

type MaterialAwareOutputModule = typeof import("./backend/materialAwareObserverOutput");

type SceneRendererProps = {
  backendSelection: SelectedObserverBackend;
  sceneCompatibility: ObserverSceneCompatibility;
  rendererMountGeneration: number;
  rendererTraceMountIdentity: string;
  observerCapabilities: ObserverVisualPipelineCapabilities | null;
  onObserverCapabilitiesChange: (
    generation: number,
    capabilities: ObserverVisualPipelineCapabilities | null,
  ) => void;
  webgpuApiPresent: boolean;
  webgpuAdapterAvailability: ObserverWebGpuAdapterAvailability;
  webgpuInitializationAttempts: number;
  rendererFailureStage: "initialization" | "output-policy" | null;
  rendererFailureReason: string | null;
  onWebGpuInitializationAttempt: () => void;
  onWebGpuInitializationFailure: () => void;
  onWebGpuOutputPolicyFailure: (reason: string) => void;
  outputPolicySelection: ObserverOutputPolicySelection;
  onObserverCanvasError: (error: Error, info: ErrorInfo) => void;
  scene: SceneDefinition;
  variationDescriptor?: SceneVariationDescriptor;
  opticsState: DerivedOpticsState;
  attempt: number;
  showFocusPlaneOverlay: boolean;
  showDofOverlay: boolean;
  showLegends?: boolean;
  showOpticalGeometry?: boolean;
  showFiniteCoverageOverlay?: boolean;
  showScheimpflugConstruction?: boolean;
  renderQuality: RenderQualityProfile;
  viewResetNonce: number;
  viewFocus: SceneViewFocus;
  observerViews: SceneViewportFraming;
  simulateAssetFailure: boolean;
  onAssetError: (message: string) => void;
  // optional container style allows embedding the renderer in different sized containers
  containerStyle?: React.CSSProperties;
  /** Presentation-only anatomy/rear-back/aperture overrides for Lesson 0. */
  cameraPresentation?: ConceptualCameraPresentation;
  architectureRiseVerificationHarness?: boolean;
  onSubjectCapacityChange?: (metrics: SceneGraphCapacityMetrics | null) => void;
};

type ObserverRendererCapabilityReporterProps = {
  mountGeneration: number;
  onCapabilitiesChange: (
    mountGeneration: number,
    capabilities: ObserverVisualPipelineCapabilities | null,
  ) => void;
};

const ObserverRendererCapabilityReporter = ({
  mountGeneration,
  onCapabilitiesChange,
}: ObserverRendererCapabilityReporterProps) => {
  const { gl } = useThree();
  const capabilities = useMemo(
    () => resolveObserverVisualPipelineCapabilities(gl),
    [gl],
  );

  useEffect(() => {
    onCapabilitiesChange(mountGeneration, capabilities);
    return () => {
      onCapabilitiesChange(mountGeneration, null);
    };
  }, [capabilities, gl, mountGeneration, onCapabilitiesChange]);

  return null;
};

export const shouldRenderReferenceCamera = (
  scene: SceneDefinition,
  cameraMovementPresentation?: CameraMovementLatticePresentation,
): boolean =>
  scene.showReferenceCamera !== false &&
  Boolean(scene.movementCapabilities) &&
  (
    getSceneSubjectRegistration(scene.id)?.resolveShowReferenceCamera?.({
      cameraMovementPresentation,
    }) ??
    getSceneSubjectRegistration(scene.id)?.showReferenceCamera ??
    true
  );

const WORLD_SCALE = 0.001;

export const serializeFiniteRenderVector = (
  value: { x: number; y: number; z: number },
): string | undefined => {
  const components = [value.x, value.y, value.z];
  return components.every(Number.isFinite)
    ? components.map((component) => component.toFixed(6)).join(",")
    : undefined;
};

const serializeFiniteRenderNumber = (value: number): string | undefined =>
  Number.isFinite(value) ? value.toFixed(6) : undefined;

type OrbitControlsProps = {
  enablePan?: boolean;
  enableZoom?: boolean;
  enableRotate?: boolean;
  sceneId: string;
  viewFocus: SceneViewFocus;
  sceneView: ObserverViewState;
  cameraView: ObserverViewState;
  viewResetNonce: number;
  onViewStateChange: (state: ObserverViewState) => void;
};

const captureObserverView = (
  camera: Camera,
  controls: OrbitControlsImpl,
): ObserverViewState => ({
  position: camera.position.toArray() as [number, number, number],
  target: controls.target.toArray() as [number, number, number],
});

const OBSERVER_ANATOMY_VERIFICATION_VIEW_EVENT =
  "vcs:observer-verification:anatomy-view";
const OBSERVER_ARCHITECTURE_RISE_VERIFICATION_VIEW_EVENT =
  "vcs:observer-verification:architecture-rise-view";

const targetsMatch = (
  a: [number, number, number],
  b: [number, number, number],
): boolean => a.every((value, index) => Math.abs(value - b[index]) < 1e-9);

const OrbitControls = forwardRef<OrbitControlsImpl, OrbitControlsProps>(function OrbitControls(
  {
    enablePan = false,
    enableZoom = true,
    enableRotate = true,
    sceneId,
    viewFocus,
    sceneView,
    cameraView,
    viewResetNonce,
    onViewStateChange,
  },
  ref,
) {
  const { camera, gl } = useThree();
  const controls = useMemo(() => new OrbitControlsController(camera, gl.domElement), [camera, gl.domElement]);
  const savedViewsRef = useRef<Record<SceneViewFocus, ObserverViewState | null>>({
    scene: null,
    camera: null,
  });
  const activeFocusRef = useRef(viewFocus);
  const activeSceneIdRef = useRef(sceneId);
  const previousCameraTargetRef = useRef<[number, number, number]>([...cameraView.target]);
  const lastResetNonceRef = useRef(viewResetNonce);
  const initializedRef = useRef(false);

  useFrame(() => {
    controls.update();
  });

  useImperativeHandle(ref, () => controls, [controls]);

  useEffect(() => () => controls.dispose(), [controls]);

  useEffect(() => {
    controls.enablePan = enablePan;
    controls.enableZoom = enableZoom;
    controls.enableRotate = enableRotate;
  }, [controls, enablePan, enableRotate, enableZoom]);

  useEffect(() => {
    const publish = () => onViewStateChange(captureObserverView(camera, controls));
    controls.addEventListener("end", publish);
    return () => controls.removeEventListener("end", publish);
  }, [camera, controls, onViewStateChange]);

  useEffect(() => {
    if (!import.meta.env.DEV || sceneId !== "view-camera-anatomy") return;
    const container = gl.domElement.closest<HTMLElement>(
      '[data-testid="scene-canvas"]',
    );
    if (!container) return;

    const applyVerificationView = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail !== "object" || detail === null) return;
      const candidate = detail as {
        position?: unknown;
        target?: unknown;
      };
      const isVector = (value: unknown): value is [number, number, number] =>
        Array.isArray(value) && value.length === 3 &&
        value.every((component) => typeof component === "number" && Number.isFinite(component));
      if (!isVector(candidate.position) || !isVector(candidate.target)) return;

      applyObserverCameraReset(camera, controls, candidate.position, candidate.target);
      onViewStateChange(captureObserverView(camera, controls));
    };

    container.addEventListener(OBSERVER_ANATOMY_VERIFICATION_VIEW_EVENT, applyVerificationView);
    return () =>
      container.removeEventListener(OBSERVER_ANATOMY_VERIFICATION_VIEW_EVENT, applyVerificationView);
  }, [camera, controls, gl.domElement, onViewStateChange, sceneId]);

  useEffect(() => {
    if (
      !import.meta.env.DEV ||
      sceneId !== "architecture-rise" ||
      typeof window === "undefined" ||
      !(
        window.location.pathname === "/simulator/free/architecture-rise" ||
        window.location.pathname === "/src/tests/e2e/fixtures/architecture-rise-webgpu-validation.html"
      )
    ) return;
    const container = gl.domElement.closest<HTMLElement>('[data-testid="scene-canvas"]');
    if (!container) return;
    const applyVerificationView = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail !== "object" || detail === null) return;
      const candidate = detail as { position?: unknown; target?: unknown };
      const isVector = (value: unknown): value is [number, number, number] =>
        Array.isArray(value) && value.length === 3 &&
        value.every((component) => typeof component === "number" && Number.isFinite(component));
      if (!isVector(candidate.position) || !isVector(candidate.target)) return;
      applyObserverCameraReset(camera, controls, candidate.position, candidate.target);
      onViewStateChange(captureObserverView(camera, controls));
    };
    container.addEventListener(OBSERVER_ARCHITECTURE_RISE_VERIFICATION_VIEW_EVENT, applyVerificationView);
    return () => container.removeEventListener(
      OBSERVER_ARCHITECTURE_RISE_VERIFICATION_VIEW_EVENT,
      applyVerificationView,
    );
  }, [camera, controls, gl.domElement, onViewStateChange, sceneId]);

  useLayoutEffect(() => {
    const applyView = (view: ObserverViewState) => {
      applyObserverCameraReset(camera, controls, view.position, view.target);
      onViewStateChange(captureObserverView(camera, controls));
    };
    const presetFor = (focus: SceneViewFocus) =>
      focus === "scene" ? sceneView : cameraView;

    if (!initializedRef.current || activeSceneIdRef.current !== sceneId) {
      savedViewsRef.current = { scene: null, camera: null };
      activeFocusRef.current = viewFocus;
      activeSceneIdRef.current = sceneId;
      previousCameraTargetRef.current = [...cameraView.target];
      lastResetNonceRef.current = viewResetNonce;
      initializedRef.current = true;
      applyView(presetFor(viewFocus));
      return;
    }

    if (!targetsMatch(previousCameraTargetRef.current, cameraView.target)) {
      const savedCameraView = savedViewsRef.current.camera;
      if (savedCameraView) {
        savedViewsRef.current.camera = translateObserverViewToTarget(
          savedCameraView,
          cameraView.target,
        );
      }
      if (activeFocusRef.current === "camera") {
        applyView(
          translateObserverViewToTarget(
            captureObserverView(camera, controls),
            cameraView.target,
          ),
        );
      }
      previousCameraTargetRef.current = [...cameraView.target];
    }

    if (activeFocusRef.current !== viewFocus) {
      savedViewsRef.current[activeFocusRef.current] = captureObserverView(camera, controls);
      applyView(savedViewsRef.current[viewFocus] ?? presetFor(viewFocus));
      activeFocusRef.current = viewFocus;
    }

    if (lastResetNonceRef.current !== viewResetNonce) {
      applyView(presetFor(activeFocusRef.current));
      savedViewsRef.current[activeFocusRef.current] = captureObserverView(camera, controls);
      lastResetNonceRef.current = viewResetNonce;
    }
  }, [camera, cameraView, controls, onViewStateChange, sceneId, sceneView, viewFocus, viewResetNonce]);

  return null;
});

export const applyObserverCameraReset = (
  camera: Camera,
  controls: OrbitControlsImpl | null,
  position: [number, number, number],
  target: [number, number, number],
) => {
  camera.position.set(...position);
  camera.up.set(0, 1, 0);
  camera.lookAt(...target);
  (camera as unknown as { updateProjectionMatrix?: () => void }).updateProjectionMatrix?.();
  if (controls) {
    controls.target.set(...target);
    controls.update();
  }
};


const toWorld = (millimeter: number): number => millimeter * WORLD_SCALE;
const vecToWorld = (value: { x: number; y: number; z: number }): [number, number, number] => [
  toWorld(value.x),
  toWorld(value.y),
  toWorld(value.z),
];

export const OCCLUDED_PLANE_MATERIAL_SETTINGS = {
  depthTest: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
} as const;

const FilmPlane = ({ opticsState }: { opticsState: DerivedOpticsState }) => {
  const filmPosition = vecToWorld(opticsState.filmPlane.point);
  return (
    <mesh position={filmPosition} quaternion={quaternionForPlaneNormal(opticsState.filmPlane.normal)}>
      <planeGeometry args={[toWorld(CAMERA_CONSTANTS.filmWidthMm), toWorld(CAMERA_CONSTANTS.filmHeightMm)]} />
      <meshStandardMaterial color="#38bdf8" transparent opacity={0.35} side={DoubleSide} />
    </mesh>
  );
};

const OpticalAxisOverlay = ({ opticsState }: { opticsState: DerivedOpticsState }) => {
  // Build a single continuous line passing through film datum center, lens center, focus point and extending forward
  const filmCenter = vecToWorld(opticsState.filmCenterWorld);
  const lensCenter = vecToWorld(opticsState.lensCenterWorld);
  // Use physical focus plane if present; otherwise fall back to a visual cap along optical axis
  const focusPlanePointFallback = opticsState.sceneVisualCapDepthMm
    ? add(opticsState.lensCenterWorld, scale(opticsState.opticalAxis.direction, opticsState.sceneVisualCapDepthMm))
    : add(opticsState.lensCenterWorld, scale(opticsState.opticalAxis.direction, 10000));
  const focusCenter = vecToWorld((opticsState.focusPlane && opticsState.focusPlane.point) || focusPlanePointFallback);
  const dir = {
    x: focusCenter[0] - lensCenter[0],
    y: focusCenter[1] - lensCenter[1],
    z: focusCenter[2] - lensCenter[2],
  };
  const dirLen = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const forward = { x: dir.x / dirLen, y: dir.y / dirLen, z: dir.z / dirLen };
  const DEBUG_DEPTH = toWorld(10000);
  const forwardPoint: [number, number, number] = [lensCenter[0] + forward.x * DEBUG_DEPTH, lensCenter[1] + forward.y * DEBUG_DEPTH, lensCenter[2] + forward.z * DEBUG_DEPTH];

  const positions = new Float32Array([
    filmCenter[0], filmCenter[1], filmCenter[2],
    lensCenter[0], lensCenter[1], lensCenter[2],
    focusCenter[0], focusCenter[1], focusCenter[2],
    forwardPoint[0], forwardPoint[1], forwardPoint[2],
  ]);

  return (
    <line>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      {/* optical axis color updated to be visually distinct from FOV rays */}
      {/* Note: WebGL lineBasicMaterial linewidth is ignored by many browser/GPU combinations. */}
      <lineBasicMaterial attach="material" color="#06b6d4" linewidth={2} transparent opacity={0.95} />
    </line>
  );
};

const PhysicalImageCircleOverlay = ({
  geometry,
  lensCenterWorld,
}: {
  geometry: PhysicalImageCircleRenderGeometry;
  lensCenterWorld: { x: number; y: number; z: number };
}) => {
  const outlinePoints = [...geometry.perimeterWorld, geometry.perimeterWorld[0]];
  const outlinePositions = new Float32Array(
    outlinePoints.flatMap((point) => vecToWorld(point)),
  );
  const coverageRays = resolvePhysicalImageCircleCoverageRays({
    geometry,
    lensCenterWorld,
  });
  const planeQuaternion = quaternionForPlaneNormal(geometry.normalWorld);

  return (
    <group name="physical-image-circle" renderOrder={12}>
      <mesh
        name="physical-image-circle-surface"
        position={vecToWorld(geometry.centerWorld)}
        quaternion={planeQuaternion}
        renderOrder={12}
      >
        <circleGeometry args={[toWorld(geometry.radiusMm), geometry.perimeterWorld.length]} />
        <meshBasicMaterial
          color="#e11d48"
          transparent
          opacity={0.08}
          side={DoubleSide}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <line name="physical-image-circle-outline">
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[outlinePositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial
          attach="material"
          color="#e11d48"
          transparent
          opacity={0.9}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </line>
      <group name="physical-image-circle-coverage-rays" renderOrder={11}>
        {coverageRays.map((ray, index) => {
          const positions = new Float32Array([
            ...vecToWorld(ray.startWorld),
            ...vecToWorld(ray.endWorld),
          ]);
          return (
            <line
              key={`physical-image-circle-coverage-ray-${index}`}
              name={`physical-image-circle-coverage-ray-${index}`}
            >
              <bufferGeometry>
                <bufferAttribute attach="attributes-position" args={[positions, 3]} />
              </bufferGeometry>
              <lineBasicMaterial
                attach="material"
                color="#e11d48"
                transparent
                opacity={0.55}
                depthTest={false}
                depthWrite={false}
                toneMapped={false}
              />
            </line>
          );
        })}
      </group>
    </group>
  );
};

const PhysicalCoverageConicOverlay = ({
  geometry,
  lensCenterWorld,
}: {
  geometry: Extract<PhysicalLensCoverageRenderGeometry, { kind: "nonparallel-conic" }>;
  lensCenterWorld: { x: number; y: number; z: number };
}) => {
  const surface = createPhysicalLensCoverageSurfaceMesh(geometry);
  if (!surface) return null;

  const outlinePositions = new Float32Array(
    [...geometry.perimeterWorld, geometry.perimeterWorld[0]].flatMap(vecToWorld),
  );
  const surfacePositions = new Float32Array(surface.verticesWorld.flatMap(vecToWorld));
  const surfaceIndices = new Uint16Array(surface.triangleIndices);
  const coverageRays = resolvePhysicalLensCoverageRays({
    geometry,
    lensCenterWorld,
  });

  return (
    <group name="physical-coverage-conic" renderOrder={12}>
      <mesh name="physical-coverage-conic-surface" renderOrder={12}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[surfacePositions, 3]} />
          <bufferAttribute attach="index" args={[surfaceIndices, 1]} />
        </bufferGeometry>
        <meshBasicMaterial
          color="#e11d48"
          transparent
          opacity={0.08}
          side={DoubleSide}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <line name="physical-coverage-conic-outline">
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[outlinePositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial
          attach="material"
          color="#e11d48"
          transparent
          opacity={0.9}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </line>
      <group name="physical-coverage-conic-rays" renderOrder={11}>
        {coverageRays.map((ray, index) => {
          const positions = new Float32Array([
            ...vecToWorld(ray.startWorld),
            ...vecToWorld(ray.endWorld),
          ]);
          return (
            <line
              key={`physical-coverage-conic-ray-${index}`}
              name={`physical-coverage-conic-ray-${index}`}
            >
              <bufferGeometry>
                <bufferAttribute attach="attributes-position" args={[positions, 3]} />
              </bufferGeometry>
              <lineBasicMaterial
                attach="material"
                color="#e11d48"
                transparent
                opacity={0.55}
                depthTest={false}
                depthWrite={false}
                toneMapped={false}
              />
            </line>
          );
        })}
      </group>
    </group>
  );
};

// Helper to render legend text and swatch for a given key
const renderLegendText = (key: string, t: TFunction) => {
  const swatch = (color: string) => (
    <span style={{ display: "inline-block", width: 10, height: 10, background: color, marginRight: 6, verticalAlign: "middle", borderRadius: 2 }} />
  );
  switch (key) {
    case "film":
      return (
        <>
          {swatch("#38bdf8")}
          <span>{t(simulatorMessageKeys.sceneLegend.filmPlane)}</span>
        </>
      );
    case "lens":
      return (
        <>
          {swatch("#1f2937")}
          <span>{t(simulatorMessageKeys.sceneLegend.lensPlane)}</span>
        </>
      );
    case "focus":
      return (
        <>
          {swatch("#16a34a")}
          <span>{t(simulatorMessageKeys.sceneLegend.focusPlane)}</span>
        </>
      );
    case "nearDof":
      return (
        <>
          {swatch("#0284c7")}
          <span>{t(simulatorMessageKeys.sceneLegend.dofLimit)}</span>
        </>
      );
    case "farDof":
      return (
        <>
          {swatch("#a78bfa")}
          <span>{t(simulatorMessageKeys.sceneLegend.farDof)}</span>
        </>
      );
    case "fov":
      return (
        <>
          {swatch("#f59e0b")}
          <span>{t(simulatorMessageKeys.sceneLegend.fovRays)}</span>
        </>
      );
    case "axis":
      return (
        <>
          {swatch("#06b6d4")}
          <span>{t(simulatorMessageKeys.sceneLegend.opticalAxis)}</span>
        </>
      );
    case "imageCircle":
      return (
        <>
          {swatch("#e11d48")}
          <span>{t(simulatorMessageKeys.sceneLegend.imageCircle)}</span>
        </>
      );
    case "coverageFootprint":
      return (
        <>
          {swatch("#e11d48")}
          <span>{t(simulatorMessageKeys.sceneLegend.coverageFootprint)}</span>
        </>
      );
    default:
      return <span>{key}</span>;
  }
};

// LegendUpdater: projects world anchors to screen positions each frame and updates parent state
const LegendUpdater = ({
  containerRef,
  opticsState,
  lensCoverageGeometry,
  setLegendPositions,
  visibleKeys,
  showLegends,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  opticsState: DerivedOpticsState;
  lensCoverageGeometry: PhysicalLensCoverageRenderGeometry | null;
  setLegendPositions: React.Dispatch<React.SetStateAction<Record<string, { left: number; top: number; visible: boolean; corner?: boolean }>>>;
  visibleKeys?: string[];
  showLegends?: boolean;
}) => {
  const { camera, gl } = useThree();
  const tmpV = useMemo(() => new Vector3(), []);

  useFrame(() => {
    if (!containerRef.current) return;
    if (!showLegends) return; // nothing to do when legends are disabled
    if (!visibleKeys || visibleKeys.length === 0) return;

    // prefer the actual canvas element bounds for projection math
    const canvasEl = gl.domElement as HTMLCanvasElement;
    const canvasRect = canvasEl.getBoundingClientRect();
    const containerRect = containerRef.current.getBoundingClientRect();

    const allAnchors: Record<string, [number, number, number] | undefined> = {
      film: vecToWorld(opticsState.filmCenterWorld),
      lens: vecToWorld(opticsState.lensCenterWorld),
      focus: vecToWorld((opticsState.focusPlane && opticsState.focusPlane.point) || (opticsState.sceneVisualCapDepthMm ? add(opticsState.lensCenterWorld, scale(opticsState.opticalAxis.direction, opticsState.sceneVisualCapDepthMm)) : add(opticsState.lensCenterWorld, scale(opticsState.opticalAxis.direction, 10000)))),
      nearDof: vecToWorld((opticsState.depthOfFieldNearPlane && opticsState.depthOfFieldNearPlane.point) || (opticsState.sceneVisualCapDepthMm ? add(opticsState.lensCenterWorld, scale(opticsState.opticalAxis.direction, opticsState.sceneVisualCapDepthMm)) : add(opticsState.lensCenterWorld, scale(opticsState.opticalAxis.direction, 10000)))),
      farDof: vecToWorld((opticsState.depthOfFieldFarPlane && opticsState.depthOfFieldFarPlane.point) || (opticsState.sceneVisualCapDepthMm ? add(opticsState.lensCenterWorld, scale(opticsState.opticalAxis.direction, opticsState.sceneVisualCapDepthMm)) : add(opticsState.lensCenterWorld, scale(opticsState.opticalAxis.direction, 10000)))),
      fov: vecToWorld({ x: opticsState.lensCenterWorld.x + 0.001, y: opticsState.lensCenterWorld.y + 0.001, z: opticsState.lensCenterWorld.z + 0.001 }),
      axis: vecToWorld({ x: opticsState.lensCenterWorld.x, y: opticsState.lensCenterWorld.y, z: opticsState.lensCenterWorld.z }),
      imageCircle: lensCoverageGeometry?.kind === "parallel-circle"
        ? vecToWorld(lensCoverageGeometry.centerWorld)
        : undefined,
      coverageFootprint: lensCoverageGeometry?.kind === "nonparallel-conic"
        ? vecToWorld(lensCoverageGeometry.centerWorld)
        : undefined,
    };

    const margin = 8;
    const nextEntries: { key: string; left: number; top: number; visible: boolean }[] = [];

    visibleKeys.forEach((k) => {
      const v = allAnchors[k];
      if (!v) return;
      tmpV.set(v[0], v[1], v[2]);
      tmpV.project(camera);
      // projection within canvas coordinate space
      const xCanvas = (tmpV.x + 1) / 2 * canvasRect.width;
      const yCanvas = (1 - tmpV.y) / 2 * canvasRect.height;

      // compute position relative to container (overlay parent) so CSS left/top align
      let left = canvasRect.left - containerRect.left + xCanvas;
      let top = canvasRect.top - containerRect.top + yCanvas;

      // clamp to canvas bounds with margin so labels never render outside
      left = Math.min(Math.max(left, canvasRect.left - containerRect.left + margin), canvasRect.right - containerRect.left - margin);
      top = Math.min(Math.max(top, canvasRect.top - containerRect.top + margin), canvasRect.bottom - containerRect.top - margin);

      const inFrustum = tmpV.z > -1 && tmpV.z < 1;
      nextEntries.push({ key: k, left, top, visible: inFrustum });
    });

    // Simple collision avoidance: sort by top and push overlapping labels downward
    const minSpacing = 24; // px
    nextEntries.sort((a, b) => a.top - b.top);
    for (let i = 1; i < nextEntries.length; i++) {
      const prev = nextEntries[i - 1];
      const cur = nextEntries[i];
      const dy = cur.top - prev.top;
      const dx = Math.abs(cur.left - prev.left);
      if (dy < minSpacing && dx < 80) {
        // push current down to avoid overlap
        cur.top = prev.top + minSpacing;
        // ensure we don't push beyond canvas bottom
        const maxTop = canvasRect.bottom - containerRect.top - margin;
        if (cur.top > maxTop) cur.top = maxTop;
      }
    }

    const next: Record<string, { left: number; top: number; visible: boolean; corner?: boolean }> = {};
    nextEntries.forEach((e) => {
      next[e.key] = { left: e.left, top: e.top, visible: e.visible, corner: false };
    });

    setLegendPositions(next);
  });

  return null;
};

export const SceneAssetMesh = ({ assetId }: { assetId: string }) => {
  switch (assetId) {
    case "architecture-ground":
      // Architecture Rise uses a shared Three.js subject; skip legacy per-asset meshes to avoid duplication.
      return null;
    case "architecture-building-facade":
      // ArchitectureRiseSubject renders the building geometry; skip legacy placeholder to avoid duplicate geometry.
      return null;
    case "table-floor":
    case "table-top":
    case "table-props":
      // Preserve placeholder metadata for existing preload/failure contracts, but
      // the canonical TableTiltSubject now owns all visible Table Tilt geometry.
      return null;
    case "shelf-floor":
    case "shelf-diagonal-structure":
    case "shelf-decor":
      // Shelf Swing keeps these metadata entries for preload/error contracts;
      // its canonical registered subject owns every visible mesh.
      return null;
    default:
      return null;
  }
};

const SceneAssets = ({ assets }: { assets: SceneAsset[] }) => (
  <>
    {assets.map((asset) => (
      <SceneAssetMesh key={asset.id} assetId={asset.id} />
    ))}
  </>
);

const OpticalGeometryOverlays = ({
  scene,
  opticsState,
  lensCoverageGeometry,
  showFocusPlaneOverlay,
  showDofOverlay,
  showOpticalGeometry,
  showFiniteCoverageOverlay,
  showScheimpflugConstruction,
}: {
  scene: SceneDefinition;
  opticsState: DerivedOpticsState;
  lensCoverageGeometry: PhysicalLensCoverageRenderGeometry | null;
  showFocusPlaneOverlay: boolean;
  showDofOverlay: boolean;
  showOpticalGeometry: boolean;
  showFiniteCoverageOverlay: boolean;
  showScheimpflugConstruction: boolean;
}) => {
  const lens = vecToWorld(opticsState.lensCenterWorld);
  const filmCorners = [
    opticsState.filmPlaneCornersWorld.topLeft,
    opticsState.filmPlaneCornersWorld.topRight,
    opticsState.filmPlaneCornersWorld.bottomRight,
    opticsState.filmPlaneCornersWorld.bottomLeft,
  ].map(vecToWorld);
  const rayDirections = filmCorners.map((corner) => {
    const direction = { x: lens[0] - corner[0], y: lens[1] - corner[1], z: lens[2] - corner[2] };
    const length = Math.hypot(direction.x, direction.y, direction.z) || 1;
    return { x: direction.x / length, y: direction.y / length, z: direction.z / length };
  });
  const overlayBounds = getScenePlaneOverlayBounds(scene);
  const renderOverlayGeometry = (
    geometry: ScenePlaneOverlayGeometry,
    color: string,
    opacity: number,
    name: string,
    renderOrder: number,
  ) => {
    const vertices = geometry.verticesMm.map(vecToWorld);
    const positions = new Float32Array(vertices.flat());
    const outlinePositions = new Float32Array([...vertices, vertices[0]].flat());
    return (
      <group name={name} renderOrder={renderOrder}>
        <mesh name={`${name}-fill`} renderOrder={renderOrder}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[positions, 3]} />
            <bufferAttribute
              attach="index"
              args={[new Uint16Array(geometry.triangleIndices), 1]}
            />
          </bufferGeometry>
          <meshBasicMaterial
            color={color}
            transparent
            opacity={opacity}
            side={DoubleSide}
            depthTest={OCCLUDED_PLANE_MATERIAL_SETTINGS.depthTest}
            depthWrite={OCCLUDED_PLANE_MATERIAL_SETTINGS.depthWrite}
            polygonOffset={OCCLUDED_PLANE_MATERIAL_SETTINGS.polygonOffset}
            polygonOffsetFactor={OCCLUDED_PLANE_MATERIAL_SETTINGS.polygonOffsetFactor}
            polygonOffsetUnits={OCCLUDED_PLANE_MATERIAL_SETTINGS.polygonOffsetUnits}
            toneMapped={false}
          />
        </mesh>
        <line name={`${name}-outline`}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[outlinePositions, 3]} />
          </bufferGeometry>
          <lineBasicMaterial
            attach="material"
            color={color}
            transparent
            opacity={Math.min(1, opacity + 0.45)}
            depthTest={false}
            depthWrite={OCCLUDED_PLANE_MATERIAL_SETTINGS.depthWrite}
            toneMapped={false}
          />
        </line>
      </group>
    );
  };
  const renderPlane = (
    plane: typeof opticsState.focusPlane,
    enabled: boolean,
    color: string,
    opacity: number,
    name: string,
    renderOrder: number,
  ) => {
    if (!enabled || !plane) return null;
    const geometry = createScenePlaneOverlayGeometry(plane, overlayBounds, {
      extendToPlanePoint: scene.id !== "table-tilt",
    });
    if (!geometry) return null;
    return renderOverlayGeometry(geometry, color, opacity, name, renderOrder);
  };
  const rayLength = toWorld(opticsState.sceneVisualCapDepthMm ?? 12000);
  const constructionGeometry = showScheimpflugConstruction
    ? createScheimpflugConstructionGeometry(opticsState, scene)
    : null;

  return (
    <>
      {showOpticalGeometry && (
        <>
          {filmCorners.map((_, index) => {
            const direction = rayDirections[index];
            const positions = new Float32Array([
              lens[0], lens[1], lens[2],
              lens[0] + direction.x * rayLength,
              lens[1] + direction.y * rayLength,
              lens[2] + direction.z * rayLength,
            ]);
            return (
              <line key={`fov-${index}`}>
                <bufferGeometry>
                  <bufferAttribute attach="attributes-position" args={[positions, 3]} />
                </bufferGeometry>
                <lineBasicMaterial attach="material" color="#f59e0b" linewidth={2} />
              </line>
            );
          })}
          <FilmPlane opticsState={opticsState} />
          <mesh
            name="lens-plane-helper"
            position={vecToWorld(opticsState.lensPlane.point)}
            quaternion={quaternionForPlaneNormal(opticsState.lensPlane.normal)}
          >
            <planeGeometry args={[toWorld(220), toWorld(180)]} />
            <meshBasicMaterial color="#1f2937" transparent opacity={0.35} side={DoubleSide} />
          </mesh>
          <mesh
            name="lens-plane-helper-grid"
            position={vecToWorld(opticsState.lensPlane.point)}
            quaternion={quaternionForPlaneNormal(opticsState.lensPlane.normal)}
          >
            <planeGeometry args={[toWorld(220), toWorld(180), 5, 4]} />
            <meshBasicMaterial color="#0f172a" wireframe transparent opacity={0.7} side={DoubleSide} />
          </mesh>
          <OpticalAxisOverlay opticsState={opticsState} />
        </>
      )}
      {showFiniteCoverageOverlay && lensCoverageGeometry?.kind === "parallel-circle" ? (
        <PhysicalImageCircleOverlay
          geometry={lensCoverageGeometry}
          lensCenterWorld={opticsState.lensCenterWorld}
        />
      ) : showFiniteCoverageOverlay && lensCoverageGeometry?.kind === "nonparallel-conic" ? (
        <PhysicalCoverageConicOverlay
          geometry={lensCoverageGeometry}
          lensCenterWorld={opticsState.lensCenterWorld}
        />
      ) : null}
      {constructionGeometry ? (
        <group name="scheimpflug-construction">
          {renderOverlayGeometry(constructionGeometry.filmPlane, "#38bdf8", 0.12, "scheimpflug-film-plane", 10)}
          {renderOverlayGeometry(constructionGeometry.lensPlane, "#475569", 0.16, "scheimpflug-lens-plane", 11)}
          {renderOverlayGeometry(constructionGeometry.focusPlane, "#16a34a", 0.16, "scheimpflug-focus-plane", 12)}
          <line name="scheimpflug-common-line">
            <bufferGeometry>
              <bufferAttribute
                attach="attributes-position"
                args={[
                  new Float32Array([
                    ...vecToWorld(constructionGeometry.commonLine.start),
                    ...vecToWorld(constructionGeometry.commonLine.end),
                  ]),
                  3,
                ]}
              />
            </bufferGeometry>
            <lineBasicMaterial
              attach="material"
              color="#7c3aed"
              transparent
              opacity={0.95}
              depthTest={false}
              depthWrite={OCCLUDED_PLANE_MATERIAL_SETTINGS.depthWrite}
              toneMapped={false}
            />
          </line>
          {[constructionGeometry.commonLine.start, constructionGeometry.commonLine.end].map(
            (point, index) => (
              <mesh
                key={`scheimpflug-line-end-${index}`}
                name={`scheimpflug-common-line-end-${index + 1}`}
                position={vecToWorld(point)}
              >
                <sphereGeometry args={[toWorld(32), 12, 12]} />
                <meshBasicMaterial color="#7c3aed" depthTest={false} depthWrite={false} />
              </mesh>
            ),
          )}
        </group>
      ) : null}
      {renderPlane(opticsState.focusPlane ?? null, showFocusPlaneOverlay && !showScheimpflugConstruction && !opticsState.diagnostics.isInfinityFocus, "#16a34a", 0.42, "focus-plane-overlay", 30)}
      {renderPlane(opticsState.depthOfFieldNearPlane ?? null, showDofOverlay, "#60a5fa", 0.24, "near-dof-overlay", 20)}
      {renderPlane(opticsState.depthOfFieldFarPlane ?? null, showDofOverlay && !opticsState.diagnostics.isInfinityFocus, "#a78bfa", 0.22, "far-dof-overlay", 21)}
    </>
  );
};

/** Test-only observation and fault-injection seam bound to the real Observer scene. */
// Keep a valid neutral map attached: Three r186 can retain a WebGPU texture node
// for a null map and fail during the next render instead of producing a control image.
const createNeutralVerificationTexture = (
  source: THREE.Texture,
  rgba: readonly [number, number, number, number],
): THREE.DataTexture => {
  const texture = new THREE.DataTexture(
    new Uint8Array(rgba),
    1,
    1,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  texture.mapping = source.mapping;
  texture.channel = source.channel;
  texture.colorSpace = source.colorSpace;
  texture.wrapS = source.wrapS;
  texture.wrapT = source.wrapT;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.flipY = source.flipY;
  texture.offset.copy(source.offset);
  texture.repeat.copy(source.repeat);
  texture.center.copy(source.center);
  texture.rotation = source.rotation;
  texture.matrixAutoUpdate = source.matrixAutoUpdate;
  texture.needsUpdate = true;
  return texture;
};

const ArchitectureRiseVerificationProbe = () => {
  const { gl, scene, invalidate } = useThree();
  const inventoryReported = useRef(false);
  const verificationContainerRef = useRef<HTMLElement | null>(null);
  const facadeMaterialEvidenceRef = useRef<Readonly<{
    mesh: THREE.Mesh;
    material: THREE.MeshStandardMaterial;
    colorMap: THREE.Texture;
    normalMap: THREE.Texture;
    neutralColorMap: THREE.DataTexture;
    neutralNormalMap: THREE.DataTexture;
  }> | null>(null);

  useLayoutEffect(() => {
    if (!import.meta.env.DEV) return;
    const container = gl.domElement.closest<HTMLElement>(
      '[data-observer-verification-scene="architecture-rise"]',
    );
    if (!container) return;

    // Shadow comparison uses a second verification mount so Three.js sees
    // the alternate light configuration before it builds WebGPU shadow nodes.
    const disablePresentationShadows =
      window.location.pathname === "/src/tests/e2e/fixtures/architecture-rise-webgpu-validation.html" &&
      new URLSearchParams(window.location.search).get("shadowMode") === "disabled";
    const presentationKey = scene.getObjectByName("teaching-lighting-key") as THREE.Light | null;
    const originalPresentationKeyCastsShadow = presentationKey?.castShadow ?? null;
    if (disablePresentationShadows && presentationKey) {
      presentationKey.castShadow = false;
      container.setAttribute("data-observer-test-key-shadow-enabled", "false");
    } else if (presentationKey) {
      container.setAttribute("data-observer-test-key-shadow-enabled", String(presentationKey.castShadow));
    }

    verificationContainerRef.current = container;
    const lightStates = new Map<string, { intensity: number }>();

    const setFacadeMaterialMap = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail !== "object" || detail === null) return;
      const candidate = detail as { kind?: unknown; enabled?: unknown };
      if (
        (candidate.kind !== "colorMap" && candidate.kind !== "normalMap") ||
        typeof candidate.enabled !== "boolean"
      ) return;
      const evidence = facadeMaterialEvidenceRef.current;
      if (
        !evidence ||
        scene.getObjectByName("architecture-rise-primary-facade") !== evidence.mesh ||
        evidence.mesh.material !== evidence.material
      ) return;
      if (candidate.kind === "colorMap") {
        evidence.material.map = candidate.enabled
          ? evidence.colorMap
          : evidence.neutralColorMap;
      } else {
        evidence.material.normalMap = candidate.enabled
          ? evidence.normalMap
          : evidence.neutralNormalMap;
      }
      evidence.material.needsUpdate = true;
      container.setAttribute(
        candidate.kind === "colorMap"
          ? "data-observer-test-facade-color-map-enabled"
          : "data-observer-test-facade-normal-map-enabled",
        String(candidate.enabled),
      );
      invalidate();
    };
    const setLightState = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail !== "object" || detail === null) return;
      const candidate = detail as { name?: unknown; enabled?: unknown };
      if (
        (candidate.name !== "teaching-lighting-key" &&
          candidate.name !== "architecture-rise-daylight") ||
        typeof candidate.enabled !== "boolean"
      ) return;
      const light = scene.getObjectByName(candidate.name) as THREE.Light | null;
      if (!light) return;
      if (!lightStates.has(candidate.name)) {
        lightStates.set(candidate.name, { intensity: light.intensity });
      }
      const original = lightStates.get(candidate.name);
      if (!original) return;
      light.intensity = candidate.enabled ? original.intensity : 0;
      container.setAttribute(
        candidate.name === "teaching-lighting-key"
          ? "data-observer-test-presentation-key-enabled"
          : "data-observer-test-daylight-enabled",
        String(candidate.enabled),
      );
      invalidate();
    };

    container.addEventListener("vcs:observer-verification:architecture-rise-material-map", setFacadeMaterialMap);
    container.addEventListener("vcs:observer-verification:architecture-rise-light", setLightState);
    container.setAttribute("data-observer-test-architecture-rise-probe", "ready");

    return () => {
      const evidence = facadeMaterialEvidenceRef.current;
      if (
        evidence &&
        scene.getObjectByName("architecture-rise-primary-facade") === evidence.mesh &&
        evidence.mesh.material === evidence.material
      ) {
        evidence.material.map = evidence.colorMap;
        evidence.material.normalMap = evidence.normalMap;
        evidence.material.needsUpdate = true;
      }
      facadeMaterialEvidenceRef.current?.neutralColorMap.dispose();
      facadeMaterialEvidenceRef.current?.neutralNormalMap.dispose();
      facadeMaterialEvidenceRef.current = null;
      verificationContainerRef.current = null;
      for (const [name, state] of lightStates) {
        const light = scene.getObjectByName(name) as THREE.Light | null;
        if (light) {
          light.intensity = state.intensity;
        }
      }
      if (presentationKey && originalPresentationKeyCastsShadow !== null) {
        presentationKey.castShadow = originalPresentationKeyCastsShadow;
      }
      container.removeEventListener("vcs:observer-verification:architecture-rise-material-map", setFacadeMaterialMap);
      container.removeEventListener("vcs:observer-verification:architecture-rise-light", setLightState);
      container.removeAttribute("data-observer-test-architecture-rise-probe");
      container.removeAttribute("data-observer-test-facade-material-control");
      container.removeAttribute("data-observer-test-facade-color-map-enabled");
      container.removeAttribute("data-observer-test-facade-normal-map-enabled");
      container.removeAttribute("data-observer-test-presentation-key-enabled");
      container.removeAttribute("data-observer-test-daylight-enabled");
      container.removeAttribute("data-observer-test-key-shadow-enabled");
    };
  }, [gl.domElement, invalidate, scene]);

  useFrame(() => {
    if (!facadeMaterialEvidenceRef.current) {
      const facade = scene.getObjectByName("architecture-rise-primary-facade");
      if (facade instanceof THREE.Mesh && facade.material instanceof THREE.MeshStandardMaterial) {
        const { map, normalMap } = facade.material;
        if (map && normalMap) {
          facadeMaterialEvidenceRef.current = {
            mesh: facade,
            material: facade.material,
            colorMap: map,
            normalMap,
            neutralColorMap: createNeutralVerificationTexture(map, [255, 255, 255, 255]),
            neutralNormalMap: createNeutralVerificationTexture(normalMap, [128, 128, 255, 255]),
          };
          verificationContainerRef.current?.setAttribute(
            "data-observer-test-facade-material-control",
            "ready",
          );
          verificationContainerRef.current?.setAttribute(
            "data-observer-test-facade-color-map-enabled",
            "true",
          );
          verificationContainerRef.current?.setAttribute(
            "data-observer-test-facade-normal-map-enabled",
            "true",
          );
        }
      }
    }
    if (inventoryReported.current) return;
    const subject = scene.getObjectByName("architecture-rise-subject");
    if (
      !subject ||
      !scene.environment ||
      !scene.getObjectByName("architecture-rise-daylight") ||
      !scene.getObjectByName("teaching-lighting-key")
    ) return;
    const meshNames = new Set<string>();
    const materialTypes = new Set<string>();
    let meshCount = 0;
    let mappedMaterialCount = 0;
    let normalMappedMaterialCount = 0;
    subject.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      meshCount += 1;
      if (object.name) meshNames.add(object.name);
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        materialTypes.add(material.type);
        const mapped = material as THREE.Material & {
          map?: THREE.Texture | null;
          normalMap?: THREE.Texture | null;
          roughnessMap?: THREE.Texture | null;
        };
        if (mapped.map || mapped.normalMap || mapped.roughnessMap) mappedMaterialCount += 1;
        if (mapped.normalMap) normalMappedMaterialCount += 1;
      }
    });
    const expectedMeshes = [
      "architecture-rise-primary-facade",
      "architecture-rise-roof-parapet",
      "architecture-rise-side-return",
      "architecture-rise-ground",
      "architecture-rise-window-ground-right-glazing",
      "architecture-rise-window-service-east-lower-glazing",
    ];
    const featureObjects = {
      facade: "architecture-rise-primary-facade",
      roofParapet: "architecture-rise-roof-parapet",
      frontGlazing: "architecture-rise-window-ground-right-glazing",
      sideGlazing: "architecture-rise-window-service-east-lower-glazing",
      sideReturn: "architecture-rise-side-return",
      ground: "architecture-rise-ground",
      sidewalk: "architecture-rise-sidewalk-slab",
      focusChart: "architecture-rise-focus-chart",
      streetSign: "architecture-rise-street-sign",
    } as const;
    const featureEvidence = Object.fromEntries(Object.entries(featureObjects).map(([key, name]) => {
      const object = scene.getObjectByName(name);
      if (!object) return [key, null];
      const bounds = new THREE.Box3().setFromObject(object);
      const materialMeshes: THREE.Mesh[] = [];
      object.traverse((candidate) => {
        if (candidate instanceof THREE.Mesh) materialMeshes.push(candidate);
      });
      const materials = materialMeshes.flatMap((mesh) =>
        Array.isArray(mesh.material) ? mesh.material : [mesh.material],
      );
      const textureInfo = (texture: THREE.Texture | null | undefined) => {
        if (!texture) return null;
        const image = texture.image as { width?: number; height?: number } | undefined;
        return {
          colorSpace: texture.colorSpace,
          width: image?.width ?? null,
          height: image?.height ?? null,
          repeat: texture.repeat.toArray(),
        };
      };
      return [key, {
        objectName: object.name,
        meshCount: materialMeshes.length,
        bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
        materials: materials.map((material) => {
          const candidate = material as THREE.Material & {
            color?: THREE.Color;
            roughness?: number;
            metalness?: number;
            map?: THREE.Texture | null;
            normalMap?: THREE.Texture | null;
            roughnessMap?: THREE.Texture | null;
          };
          return {
            type: material.type,
            uuid: material.uuid,
            mapUuid: candidate.map?.uuid ?? null,
            normalMapUuid: candidate.normalMap?.uuid ?? null,
            roughnessMapUuid: candidate.roughnessMap?.uuid ?? null,
            color: candidate.color ? `#${candidate.color.getHexString()}` : null,
            roughness: candidate.roughness ?? null,
            metalness: candidate.metalness ?? null,
            map: textureInfo(candidate.map),
            normalMap: textureInfo(candidate.normalMap),
            roughnessMap: textureInfo(candidate.roughnessMap),
          };
        }),
      }];
    }));
    const container = gl.domElement.closest<HTMLElement>(
      '[data-observer-verification-scene="architecture-rise"]',
    );
    container?.setAttribute("data-observer-test-architecture-rise-inventory", JSON.stringify({
      rootName: subject.name,
      meshCount,
      subjectBounds: (() => {
        const bounds = new THREE.Box3().setFromObject(subject);
        return { min: bounds.min.toArray(), max: bounds.max.toArray() };
      })(),
      materialTypes: [...materialTypes].sort(),
      mappedMaterialCount,
      normalMappedMaterialCount,
      expectedMeshes: Object.fromEntries(expectedMeshes.map((name) => [name, meshNames.has(name)])),
      features: featureEvidence,
      environmentTextureAssigned: scene.environment !== null,
      daylightLightPresent: scene.getObjectByName("architecture-rise-daylight") !== undefined,
      daylightCastsShadow: scene.getObjectByName("architecture-rise-daylight")?.castShadow ?? null,
      presentationKeyPresent: scene.getObjectByName("teaching-lighting-key") !== undefined,
      presentationKeyCastsShadow: scene.getObjectByName("teaching-lighting-key")?.castShadow ?? null,
    }));
    container?.setAttribute("data-observer-test-architecture-rise-subject-mounted", "true");
    inventoryReported.current = true;
  });

  return null;
};

const SceneContent = ({
  scene,
  variationDescriptor,
  cameraMovementPresentation,
  opticsState,
  lensCoverageGeometry,
  showFocusPlaneOverlay,
  showDofOverlay,
  showOpticalGeometry,
  showFiniteCoverageOverlay,
  showScheimpflugConstruction,
  focusFocalLengthMm,
  activeAperture,
  cameraPresentation,
  onSubjectCapacityChange,
  rendererMountGeneration,
  anatomyMaterialAuditEnabled,
  anatomyMaterialAuditIncludeGhost,
  createEnvironmentRealizationToken,
  onEnvironmentStatusChange,
  architectureRiseVerificationHarness,
}: {
  scene: SceneDefinition;
  variationDescriptor?: SceneVariationDescriptor;
  cameraMovementPresentation?: CameraMovementLatticePresentation;
  opticsState: DerivedOpticsState;
  lensCoverageGeometry: PhysicalLensCoverageRenderGeometry | null;
  showFocusPlaneOverlay: boolean;
  showDofOverlay: boolean;
  showOpticalGeometry: boolean;
  showFiniteCoverageOverlay: boolean;
  showScheimpflugConstruction: boolean;
  focusFocalLengthMm: number;
  activeAperture: ApertureValue;
  cameraPresentation?: ConceptualCameraPresentation;
  onSubjectCapacityChange?: (metrics: SceneGraphCapacityMetrics | null) => void;
  rendererMountGeneration: number;
  anatomyMaterialAuditEnabled: boolean;
  anatomyMaterialAuditIncludeGhost: boolean;
  createEnvironmentRealizationToken: (
    generation: number,
  ) => ObserverWorldEnvironmentRealizationToken;
  onEnvironmentStatusChange: (
    generation: number,
    realization: ObserverWorldEnvironmentRealizationToken | null,
    status: ObserverWorldEnvironmentStatus,
  ) => void;
  architectureRiseVerificationHarness: boolean;
}) => {
  const registration = getSceneSubjectRegistration(scene.id);
  const RegisteredSubject = registration?.SceneSubject;
  const isFocusFundamentals = scene.id === "focus-fundamentals-two-targets";
  const focusFundamentalsReferenceOptics = isFocusFundamentals
    ? deriveFocusFundamentalsReferenceOptics(opticsState, scene, focusFocalLengthMm)
    : null;
  const activeFocusStandard = isFocusFundamentals
    ? resolveFocusFundamentalsActiveStandard(opticsState)
    : null;
  const referenceCameraVisible = shouldRenderReferenceCamera(
    scene,
    cameraMovementPresentation,
  );
  const presentationLighting = useMemo(
    () =>
      resolveScenePresentationLighting(scene.id, {
        surface: "observer",
        cameraMovementPresentation:
          cameraMovementPresentation ?? CAMERA_MOVEMENT_BASELINE_PRESENTATION,
        presentationRegion: "middle",
      }),
    [cameraMovementPresentation, scene.id],
  );

  return (
    <>
    <color attach="background" args={["#f8fafc"]} />
    <PresentationLighting lighting={presentationLighting} />
    <WorldIllumination
      sceneId={scene.id}
      mountGeneration={rendererMountGeneration}
      createRealizationToken={createEnvironmentRealizationToken}
      onEnvironmentStatusChange={onEnvironmentStatusChange}
      architectureRiseVerificationHarness={architectureRiseVerificationHarness}
    />
    {anatomyMaterialAuditEnabled && scene.id === "view-camera-anatomy"
      ? <>
          <AnatomyMaterialAuditProbe
            generation={rendererMountGeneration}
            anatomyPresentation={cameraPresentation?.anatomy ?? null}
          />
          <AnatomyGpuBlendIntermediateProbe
            generation={rendererMountGeneration}
            anatomyPresentation={cameraPresentation?.anatomy ?? null}
          />
        </>
      : null}
    {import.meta.env.DEV && architectureRiseVerificationHarness && scene.id === "architecture-rise"
      ? <ArchitectureRiseVerificationProbe />
      : null}
    <SceneAssets assets={scene.assets} />
    {scene.cameraBodyPitchCapability?.enabled ? (
      <CameraBodyAssembly
        opticsState={opticsState}
        activeStandard={activeFocusStandard}
        aperture={activeAperture}
        focalLengthMm={focusFocalLengthMm}
        presentation={cameraPresentation}
      />
    ) : (
      <ConceptualViewCamera
        opticsState={opticsState}
        variant="current"
        activeStandard={activeFocusStandard}
        aperture={activeAperture}
        focalLengthMm={focusFocalLengthMm}
        presentation={cameraPresentation}
      />
    )}
    {focusFundamentalsReferenceOptics ? (
      <FocusFundamentalsTeachingCues
        opticsState={opticsState}
        referenceOpticsState={focusFundamentalsReferenceOptics}
      />
    ) : null}
    <OpticalGeometryOverlays
      scene={scene}
      opticsState={opticsState}
      showFocusPlaneOverlay={showFocusPlaneOverlay}
      showDofOverlay={showDofOverlay}
      showOpticalGeometry={showOpticalGeometry}
      showFiniteCoverageOverlay={showFiniteCoverageOverlay}
      lensCoverageGeometry={lensCoverageGeometry}
      showScheimpflugConstruction={showScheimpflugConstruction}
    />
    <TeachingShadowParticipation
      subjectKey={scene.id}
      onCapacityChange={onSubjectCapacityChange}
    >
      {RegisteredSubject ? (
        <RegisteredSubject scene={scene} variationDescriptor={variationDescriptor} />
      ) : (
        scene.focusTargets.map((target) => (
          <mesh key={target.id} position={vecToWorld(target.worldPosition)}>
            <sphereGeometry args={[toWorld(50), 16, 16]} />
            <meshStandardMaterial color="#ef4444" />
          </mesh>
        ))
      )}
    </TeachingShadowParticipation>
    {referenceCameraVisible || anatomyMaterialAuditIncludeGhost
      ? <OriginalGhostCamera scene={scene} />
      : null}
    </>
  );
};

const OriginalGhostCamera = ({
  scene,
}: {
  scene: SceneDefinition;
}) => {
  const hasCapabilities = Boolean(scene.movementCapabilities);
  const originalAperture = scene.cameraPreset.aperture;
  const originalFocalLengthMm =
    scene.cameraPreset.focalLengthMm ?? DEFAULT_CAMERA_STATE.focalLengthMm;

  // Always derive original (zero-movement) optics from the scene preset
  const originalOptics = useMemo(() => {
    if (!hasCapabilities) return null;
    const cameraState: CameraState = {
      ...DEFAULT_CAMERA_STATE,
      ...scene.cameraPreset,
      frontRiseMm: 0,
      frontShiftMm: 0,
      frontTiltDeg: 0,
      frontSwingDeg: 0,
      rearRiseMm: 0,
      rearShiftMm: 0,
      rearTiltDeg: 0,
      rearSwingDeg: 0,
      cameraBodyPitchDeg: 0,
      activeSceneId: scene.id,
    };
    return deriveOpticsState(cameraState, scene);
  }, [hasCapabilities, scene]);

  if (!hasCapabilities || !originalOptics) return null;

  return scene.cameraBodyPitchCapability?.enabled ? (
    <CameraBodyAssembly
      opticsState={originalOptics}
      ghost
      aperture={originalAperture}
      focalLengthMm={originalFocalLengthMm}
    />
  ) : (
    <ConceptualViewCamera
      opticsState={originalOptics}
      variant="ghost"
      aperture={originalAperture}
      focalLengthMm={originalFocalLengthMm}
    />
  );
};

export const SceneRenderer = ({
  backendSelection,
  sceneCompatibility,
  rendererMountGeneration,
  rendererTraceMountIdentity,
  observerCapabilities,
  onObserverCapabilitiesChange,
  webgpuApiPresent,
  webgpuAdapterAvailability,
  webgpuInitializationAttempts,
  rendererFailureStage,
  rendererFailureReason,
  onWebGpuInitializationAttempt,
  onWebGpuInitializationFailure,
  onWebGpuOutputPolicyFailure,
  outputPolicySelection,
  onObserverCanvasError,
  scene,
  variationDescriptor,
  opticsState,
  attempt,
  showFocusPlaneOverlay,
  showDofOverlay,
  showLegends,
  showOpticalGeometry,
  showFiniteCoverageOverlay,
  showScheimpflugConstruction,
  renderQuality,
  viewResetNonce,
  viewFocus,
  observerViews,
  simulateAssetFailure,
  onAssetError,
  containerStyle,
  cameraPresentation,
  architectureRiseVerificationHarness = false,
  onSubjectCapacityChange,
}: SceneRendererProps) => {
  const materialAwareOutputRequested =
    import.meta.env.DEV &&
    (scene.id === "architecture-rise" || scene.id === "view-camera-anatomy") &&
    outputPolicySelection.selected === "material-aware" &&
    backendSelection.rendererAttempt === "webgpu";
  const anatomyMaterialAuditEnabled = import.meta.env.DEV &&
    scene.id === "view-camera-anatomy" &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("observerMaterialAudit") === "1";
  const anatomyMaterialAuditIncludeGhost = anatomyMaterialAuditEnabled &&
    new URLSearchParams(window.location.search).get("observerMaterialAuditGhost") === "1";
  const [materialAwareOutputModule, setMaterialAwareOutputModule] =
    useState<MaterialAwareOutputModule | null>(null);
  const [materialAwareOutputModuleFailure, setMaterialAwareOutputModuleFailure] =
    useState<string | null>(null);
  useEffect(() => {
    if (!materialAwareOutputRequested) return;
    let active = true;
    setMaterialAwareOutputModule(null);
    setMaterialAwareOutputModuleFailure(null);
    void import("./backend/materialAwareObserverOutput").then(
      (module) => {
        if (active) setMaterialAwareOutputModule(module);
      },
      (error: unknown) => {
        if (!active) return;
        const reason = error instanceof Error ? error.message : String(error);
        setMaterialAwareOutputModuleFailure(reason);
        onWebGpuOutputPolicyFailure(`material-aware output module could not load: ${reason}`);
      },
    );
    return () => {
      active = false;
    };
  }, [materialAwareOutputRequested, onWebGpuOutputPolicyFailure, rendererMountGeneration]);

  const canRenderMaterialAwareScene =
    !materialAwareOutputRequested || Boolean(materialAwareOutputModule && !materialAwareOutputModuleFailure);
  const includeWebGpuRuntimeDiagnostics =
    backendSelection.requestedRenderer === "webgpu-pilot" ||
    (import.meta.env.DEV && backendSelection.requestedRenderer === "webgpu-verification");
  const { t } = useTranslation();
  const activeFocalLengthMm = useAppStore((state) => state.camera.focalLengthMm);
  const activeAperture = useAppStore((state) => state.camera.aperture);
  const configuredTargetRegion = useAppStore((state) => state.scene.targetRegion);
  const effectiveCameraMovementCalibration = useAppStore(
    selectEffectiveCameraMovementCalibration,
  );
  const interactiveLatticeRuntimeInfo = useAppStore(
    (state) => state.interactiveLatticeRuntimeInfo,
  );
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [loadLazyAssets, setLoadLazyAssets] = useState(false);
  const [worldEnvironmentStatusOwner] = useState(
    () => new ObserverWorldEnvironmentStatusOwner(),
  );
  const currentRendererGenerationRef = useRef(rendererMountGeneration);
  currentRendererGenerationRef.current = rendererMountGeneration;
  const createEnvironmentRealizationToken = useCallback(
    (generation: number) => worldEnvironmentStatusOwner.createRealizationToken(generation),
    [worldEnvironmentStatusOwner],
  );
  const [worldEnvironmentReport, setWorldEnvironmentReport] = useState<Readonly<{
    generation: number;
    realization: ObserverWorldEnvironmentRealizationToken | null;
    status: ObserverWorldEnvironmentStatus;
  }> | null>(null);
  const onEnvironmentStatusChange = useCallback((
    generation: number,
    realization: ObserverWorldEnvironmentRealizationToken | null,
    status: ObserverWorldEnvironmentStatus,
  ) => {
    if (!worldEnvironmentStatusOwner.accepts(
      currentRendererGenerationRef.current,
      generation,
      realization,
      status,
    )) return;
    setWorldEnvironmentReport({ generation, realization, status });
  }, [worldEnvironmentStatusOwner]);
  const hasConfiguredEnvironment = Boolean(
    resolveSceneWorldIllumination(scene.id).environment,
  );
  const worldEnvironmentStatus = !hasConfiguredEnvironment
    ? "not-configured"
    : worldEnvironmentReport?.generation === rendererMountGeneration &&
        worldEnvironmentReport.realization?.rendererGeneration === rendererMountGeneration
      ? worldEnvironmentReport.status
      : "pending";
  const rendererMountIdentity = String(rendererMountGeneration);
  const mountedObserverCapabilities = observerCapabilities;
  const qualityConfig = useMemo(() => getRenderQualitySettings(renderQuality), [renderQuality]);
  const observerCanvasInitialization = useMemo(
    () =>
      resolveObserverCanvasInitialization(
        backendSelection,
        qualityConfig.antialias,
        onWebGpuInitializationFailure,
        onWebGpuInitializationAttempt,
        outputPolicySelection.selected,
      ),
    [
      backendSelection,
      onWebGpuInitializationAttempt,
      onWebGpuInitializationFailure,
      outputPolicySelection.selected,
      qualityConfig.antialias,
    ],
  );
  const cameraMovementPresentation = resolveCameraMovementLatticePresentation(
    effectiveCameraMovementCalibration,
  );
  const renderScene = useMemo(
    () =>
      scene.id === "understanding-camera-movements"
        ? {
            ...scene,
            bounds: cameraMovementPresentation.subjectBoundsWorldMm,
          }
        : scene,
    [cameraMovementPresentation, scene],
  );
  const observerCameraPosition = observerViews[viewFocus].position;
  const [reportedObserverView, setReportedObserverView] = useState<Readonly<{
    sceneId: string;
    focus: SceneViewFocus;
    view: ObserverViewState;
  }>>(() => ({
    sceneId: scene.id,
    focus: viewFocus,
    view: observerViews[viewFocus],
  }));
  const observerViewState =
    reportedObserverView.sceneId === scene.id && reportedObserverView.focus === viewFocus
      ? reportedObserverView.view
      : observerViews[viewFocus];
  const reportObserverView = useCallback(
    (view: ObserverViewState) => setReportedObserverView({
      sceneId: scene.id,
      focus: viewFocus,
      view,
    }),
    [scene.id, viewFocus],
  );
  const activeAssets = useMemo(
    () =>
      scene.assets.filter((asset) =>
        loadLazyAssets ? true : asset.loadStrategy !== "lazy",
      ),
    [loadLazyAssets, scene.assets],
  );

  useEffect(() => {
    if (!rendererLifecycleTraceEnabled) return;
    const routeId = typeof window === "undefined" ? null : window.location.pathname;
    recordRendererLifecycleEvent({
      surface: "scene",
      event: "scene-renderer-component-committed",
      routeId,
      sceneId: scene.id,
      mountGeneration: rendererTraceMountIdentity,
      rendererGeneration: rendererMountGeneration,
      status: "committed",
    });
    return () => {
      recordRendererLifecycleEvent({
        surface: "scene",
        event: "scene-renderer-component-effect-cleanup",
        routeId,
        sceneId: scene.id,
        mountGeneration: rendererTraceMountIdentity,
        rendererGeneration: rendererMountGeneration,
      });
    };
  }, [rendererTraceMountIdentity, rendererMountGeneration, scene.id]);

  useEffect(() => {
    if (!rendererLifecycleTraceEnabled) return;
    const routeId = typeof window === "undefined" ? null : window.location.pathname;
    recordRendererLifecycleEvent({
      surface: "scene",
      event: "scene-asset-configuration-committed",
      routeId,
      sceneId: scene.id,
      mountGeneration: rendererTraceMountIdentity,
      rendererGeneration: rendererMountGeneration,
      status: "configured",
      detail: {
        declaredAssetCount: scene.assets.length,
        selectedAssetCount: activeAssets.length,
        lazyAssetsDeferred: !loadLazyAssets,
      },
    });
  }, [activeAssets.length, loadLazyAssets, rendererTraceMountIdentity, rendererMountGeneration, scene.assets.length, scene.id]);

  useEffect(() => {
    setLoadLazyAssets(false);
    const timer = setTimeout(() => setLoadLazyAssets(true), 0);
    return () => clearTimeout(timer);
  }, [scene.id]);

  useEffect(() => {
    if (simulateAssetFailure && attempt === 0) {
      onAssetError(`${t(simulatorMessageKeys.viewport.sceneAssetLoadFailedPrefix)} ${scene.id}.`);
    }
  }, [attempt, onAssetError, scene.id, simulateAssetFailure, t]);

  const defaultContainerStyle: React.CSSProperties = { height: 320, border: "1px solid #d1d5db", borderRadius: 8, overflow: "hidden" };

  const containerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!rendererLifecycleTraceEnabled) return;
    const routeId = typeof window === "undefined" ? null : window.location.pathname;
    const container = containerRef.current;
    if (!container) {
      recordRendererLifecycleEvent({
        surface: "observer",
        event: "observer-scene-container-absent-after-commit",
        routeId,
        sceneId: scene.id,
        mountGeneration: rendererTraceMountIdentity,
        rendererGeneration: rendererMountGeneration,
        status: "absent",
        detail: { assetFailureRequested: simulateAssetFailure },
      });
      return;
    }

    let lastCanvasCount: number | null = null;
    const reportCanvasPresence = () => {
      const canvases = container.querySelectorAll("canvas");
      if (canvases.length === lastCanvasCount) return;
      lastCanvasCount = canvases.length;
      recordRendererLifecycleEvent({
        surface: "observer",
        event: canvases.length > 0
          ? "observer-canvas-dom-attached"
          : "observer-canvas-dom-absent-at-observation",
        routeId,
        sceneId: scene.id,
        mountGeneration: rendererTraceMountIdentity,
        rendererGeneration: rendererMountGeneration,
        status: canvases.length > 0 ? "attached" : "absent",
        detail: { canvasCount: canvases.length },
      });
    };

    recordRendererLifecycleEvent({
      surface: "observer",
      event: "observer-scene-container-dom-attached",
      routeId,
      sceneId: scene.id,
      mountGeneration: rendererTraceMountIdentity,
      rendererGeneration: rendererMountGeneration,
      status: "attached",
    });
    reportCanvasPresence();
    const observer = typeof MutationObserver === "undefined"
      ? null
      : new MutationObserver(reportCanvasPresence);
    observer?.observe(container, { childList: true, subtree: true });
    return () => {
      observer?.disconnect();
      recordRendererLifecycleEvent({
        surface: "observer",
        event: "observer-scene-container-observation-stopped",
        routeId,
        sceneId: scene.id,
        mountGeneration: rendererTraceMountIdentity,
        rendererGeneration: rendererMountGeneration,
        status: "observation-stopped",
      });
    };
  }, [rendererMountGeneration, rendererTraceMountIdentity, scene.id, simulateAssetFailure]);
  const [legendPositions, setLegendPositions] = useState<Record<string, { left: number; top: number; visible: boolean; corner?: boolean }>>({});
  // legends and optical geometry controlled by parent (SceneViewport)
  // showLegends and showOpticalGeometry are received as props

  // ensure the wrapper is positioned so absolute children (legends, button) are positioned relative to it
  const wrapperStyle: React.CSSProperties = containerStyle
    ? { ...containerStyle, position: (containerStyle as React.CSSProperties).position ?? "relative" }
    : { ...defaultContainerStyle, position: "relative" };

  // Global coverage overlays always consume the canonical derived optics.
  // Scene visibility toggles may hide the layer, while lens capability decides
  // whether a finite circle/conic exists; scene kind is never a geometry input.
  const physicalLensCoverageGeometry = resolvePhysicalLensCoverageRenderGeometry({
    coverage: opticsState.groundGlassCoverage,
    rearStandardFrame: opticsState.rearStandardFrame,
  });

  // If assets failed to load, don't render the canvas content. This return must come after hooks to satisfy hook rules.
  if (simulateAssetFailure && attempt === 0) {
    return null;
  }

  // compute legend visibility keys based on parent-controlled overlay states
  const renderedLensCoverageGeometry = (showFiniteCoverageOverlay ?? showOpticalGeometry)
    ? physicalLensCoverageGeometry
    : null;
  const parallelImageCircleGeometry =
    renderedLensCoverageGeometry?.kind === "parallel-circle"
      ? renderedLensCoverageGeometry
      : null;
  const nonparallelCoverageGeometry =
    renderedLensCoverageGeometry?.kind === "nonparallel-conic"
      ? renderedLensCoverageGeometry
      : null;
  const lensCoverageVisible = Boolean(renderedLensCoverageGeometry);
  const imageCircleVisible = Boolean(parallelImageCircleGeometry);
  const visibleLegendKeys = getVisibleSceneLegendKeys({
    showFocusPlane: Boolean(showFocusPlaneOverlay),
    showDofRegion: Boolean(showDofOverlay),
    showOpticalGeometry: Boolean(showOpticalGeometry),
    finiteCoverageKind: renderedLensCoverageGeometry?.kind ?? null,
    isInfinityFocus: Boolean(opticsState.diagnostics.isInfinityFocus),
    hasFiniteFarPlane: Boolean(opticsState.depthOfFieldFarPlane),
  });
  const overlayBounds = getScenePlaneOverlayBounds(renderScene);
  const focusOverlayVertexCount = opticsState.focusPlane
    ? createScenePlaneOverlayGeometry(opticsState.focusPlane, overlayBounds, { extendToPlanePoint: scene.id !== "table-tilt" })?.verticesMm.length ?? 0
    : 0;
  const nearDofOverlayVertexCount = opticsState.depthOfFieldNearPlane
    ? createScenePlaneOverlayGeometry(opticsState.depthOfFieldNearPlane, overlayBounds, { extendToPlanePoint: scene.id !== "table-tilt" })?.verticesMm.length ?? 0
    : 0;
  const farDofOverlayVertexCount = opticsState.depthOfFieldFarPlane
    ? createScenePlaneOverlayGeometry(opticsState.depthOfFieldFarPlane, overlayBounds, { extendToPlanePoint: scene.id !== "table-tilt" })?.verticesMm.length ?? 0
    : 0;
  const scheimpflugConstructionGeometry = showScheimpflugConstruction
    ? createScheimpflugConstructionGeometry(opticsState, renderScene)
    : null;
  const subjectRegistration = getSceneSubjectRegistration(scene.id);
  const focusFundamentalsReferenceOptics = scene.id === "focus-fundamentals-two-targets"
    ? deriveFocusFundamentalsReferenceOptics(opticsState, scene, activeFocalLengthMm)
    : null;
  const focusFundamentalsTeachingCue = focusFundamentalsReferenceOptics
    ? resolveFocusFundamentalsTeachingCue(opticsState, focusFundamentalsReferenceOptics)
    : null;
  const referenceCameraVisible = shouldRenderReferenceCamera(
    renderScene,
    cameraMovementPresentation,
  );

  return (
    <div
      ref={containerRef}
      data-testid="scene-canvas"
      data-observer-renderer-surface="observer"
      data-observer-three-revision={import.meta.env.DEV ? THREE.REVISION : undefined}
      data-observer-verification-scene={
        import.meta.env.DEV && architectureRiseVerificationHarness && scene.id === "architecture-rise"
          ? "architecture-rise"
          : anatomyMaterialAuditEnabled ? "view-camera-anatomy" : undefined
      }
      data-observer-renderer-generation={
        import.meta.env.DEV ? String(rendererMountGeneration) : undefined
      }
      data-observer-renderer-status={mountedObserverCapabilities?.status ?? "pending"}
      data-observer-renderer-request={backendSelection.requestedRenderer}
      data-observer-renderer-attempt={backendSelection.rendererAttempt}
      data-observer-selection-reason={backendSelection.selectionReason}
      data-observer-renderer-family={mountedObserverCapabilities?.rendererFamily}
      data-observer-execution-backend={mountedObserverCapabilities?.executionBackend}
      data-observer-application-fallback={backendSelection.applicationFallback}
      data-observer-webgpu-scene-compatibility={sceneCompatibility.webgpu.status}
      data-observer-webgpu-pilot-eligibility={sceneCompatibility.developmentWebGpuPilot}
      data-observer-scene-requirements-status={
        sceneCompatibility.requirements === null ? "not-evaluated" : "declared"
      }
      data-observer-scene-rendering-requirements={
        sceneCompatibility.requirements?.join(",")
      }
      data-observer-scene-known-backend-constraints={
        sceneCompatibility.knownBackendConstraints.join(",") || "none"
      }
      data-observer-webgpu-api-present={String(webgpuApiPresent)}
      data-observer-adapter-availability={webgpuAdapterAvailability}
      data-observer-webgpu-initialization-attempts={
        includeWebGpuRuntimeDiagnostics
          ? String(webgpuInitializationAttempts)
          : undefined
      }
      data-observer-hardware-acceleration={
        includeWebGpuRuntimeDiagnostics
          ? "unconfirmed"
          : undefined
      }
      data-observer-renderer-failure-stage={rendererFailureStage ?? undefined}
      data-observer-renderer-failure-reason={
        import.meta.env.DEV ? rendererFailureReason ?? undefined : undefined
      }
      data-observer-output-policy-requested={
        import.meta.env.DEV ? outputPolicySelection.requested : undefined
      }
      data-observer-output-policy-requested-param={
        import.meta.env.DEV
          ? outputPolicySelection.requestedParameter ?? "unspecified"
          : undefined
      }
      data-observer-output-policy-selected={
        import.meta.env.DEV ? outputPolicySelection.selected : undefined
      }
      data-observer-output-policy-selection-reason={
        import.meta.env.DEV ? outputPolicySelection.reason : undefined
      }
      data-observer-output-policy-installed={
        import.meta.env.DEV && !materialAwareOutputRequested &&
        mountedObserverCapabilities?.status === "active"
          ? "standard"
          : undefined
      }
      data-observer-output-policy-failure={
        import.meta.env.DEV && rendererFailureStage === "output-policy"
          ? rendererFailureReason ?? "output-policy-installation-failed"
          : undefined
      }
      data-observer-environment-status={
        import.meta.env.DEV ? worldEnvironmentStatus : undefined
      }
      data-observer-shadow-map-status={
        mountedObserverCapabilities?.status === "active"
          ? mountedObserverCapabilities.shadowMaps.status
          : undefined
      }
      data-observer-shadow-map-type={
        mountedObserverCapabilities?.status === "active"
          ? mountedObserverCapabilities.shadowMaps.type
          : undefined
      }
      data-observer-tone-mapping-active={
        mountedObserverCapabilities?.status === "active"
          ? String(mountedObserverCapabilities.toneMapping.active)
          : undefined
      }
      data-observer-tone-mapping={
        mountedObserverCapabilities?.status === "active"
          ? mountedObserverCapabilities.toneMapping.mode
          : undefined
      }
      data-observer-tone-mapping-exposure={
        mountedObserverCapabilities?.status === "active" &&
        mountedObserverCapabilities.toneMapping.exposure !== null
          ? serializeFiniteRenderNumber(mountedObserverCapabilities.toneMapping.exposure)
          : undefined
      }
      data-observer-output-color-space={
        mountedObserverCapabilities?.status === "active"
          ? mountedObserverCapabilities.toneMapping.outputColorSpace ?? undefined
          : undefined
      }
      data-scene-subject-id={getRegisteredSceneSubject(scene.id) ? scene.id : "fallback"}
      data-lattice-edge-count={
        scene.id === "understanding-camera-movements"
          ? interactiveLatticeRuntimeInfo?.edgeCount
          : subjectRegistration?.canonicalLattice?.edgeCount
      }
      data-lattice-target-region={
        subjectRegistration?.canonicalLattice ? configuredTargetRegion : undefined
      }
      data-mounted-lattice={
        scene.id === "understanding-camera-movements"
          ? String(interactiveLatticeRuntimeInfo?.mounted === true)
          : undefined
      }
      data-mounted-lattice-geometry-id={
        scene.id === "understanding-camera-movements"
          ? interactiveLatticeRuntimeInfo?.geometryId
          : undefined
      }
      data-mounted-lattice-geometry-key={
        scene.id === "understanding-camera-movements"
          ? interactiveLatticeRuntimeInfo?.geometryKey
          : undefined
      }
      data-mounted-lattice-presentation-key={
        scene.id === "understanding-camera-movements"
          ? interactiveLatticeRuntimeInfo?.presentationKey
          : undefined
      }
      data-mounted-lattice-resource-key={
        scene.id === "understanding-camera-movements"
          ? interactiveLatticeRuntimeInfo?.resourceKey
          : undefined
      }
      data-mounted-lattice-edge-count={
        scene.id === "understanding-camera-movements"
          ? interactiveLatticeRuntimeInfo?.edgeCount
          : undefined
      }
      data-mounted-lattice-presentation-region={
        scene.id === "understanding-camera-movements"
          ? interactiveLatticeRuntimeInfo?.presentationRegion
          : undefined
      }
      data-mounted-lattice-generation={
        scene.id === "understanding-camera-movements"
          ? interactiveLatticeRuntimeInfo?.generation
          : undefined
      }
      data-reference-camera-visible={String(referenceCameraVisible)}
      data-focus-overlay-vertices={focusOverlayVertexCount}
      data-near-dof-overlay-vertices={nearDofOverlayVertexCount}
      data-far-dof-overlay-vertices={farDofOverlayVertexCount}
      data-dof-overlay-visible={showDofOverlay ? "true" : "false"}
      data-focus-overlay-visible={showFocusPlaneOverlay && !showScheimpflugConstruction ? "true" : "false"}
      data-optical-geometry-visible={showOpticalGeometry ? "true" : "false"}
      data-conceptual-image-circle-visible={
        cameraPresentation?.imageCircle?.visible === true ? "true" : "false"
      }
      data-image-circle-visible={imageCircleVisible ? "true" : "false"}
      data-image-circle-radius-mm={imageCircleVisible && parallelImageCircleGeometry
        ? serializeFiniteRenderNumber(parallelImageCircleGeometry.radiusMm)
        : undefined}
      data-image-circle-offset-x-mm={imageCircleVisible && parallelImageCircleGeometry
        ? serializeFiniteRenderNumber(parallelImageCircleGeometry.opticalAxisOffsetXMm)
        : undefined}
      data-image-circle-offset-y-mm={imageCircleVisible && parallelImageCircleGeometry
        ? serializeFiniteRenderNumber(parallelImageCircleGeometry.opticalAxisOffsetYMm)
        : undefined}
      data-image-circle-ray-count={imageCircleVisible && parallelImageCircleGeometry
        ? String(parallelImageCircleGeometry.coverageRayEndpointsWorld.length)
        : undefined}
      data-lens-coverage-visible={lensCoverageVisible ? "true" : "false"}
      data-lens-coverage-kind={renderedLensCoverageGeometry?.kind}
      data-lens-coverage-capability={opticsState.lensCoverage?.kind}
      data-lens-coverage-perimeter-count={renderedLensCoverageGeometry
        ? String(renderedLensCoverageGeometry.perimeterWorld.length)
        : undefined}
      data-lens-coverage-ray-count={renderedLensCoverageGeometry
        ? String(renderedLensCoverageGeometry.coverageRayEndpointsWorld.length)
        : undefined}
      data-lens-coverage-center-world={renderedLensCoverageGeometry
        ? serializeFiniteRenderVector(renderedLensCoverageGeometry.centerWorld)
        : undefined}
      data-lens-coverage-center-x-mm={nonparallelCoverageGeometry
        ? serializeFiniteRenderNumber(nonparallelCoverageGeometry.centerFilmXMm)
        : undefined}
      data-lens-coverage-center-y-mm={nonparallelCoverageGeometry
        ? serializeFiniteRenderNumber(nonparallelCoverageGeometry.centerFilmYMm)
        : undefined}
      data-lens-coverage-semi-axis-1-mm={nonparallelCoverageGeometry
        ? serializeFiniteRenderNumber(nonparallelCoverageGeometry.semiAxis1Mm)
        : undefined}
      data-lens-coverage-semi-axis-2-mm={nonparallelCoverageGeometry
        ? serializeFiniteRenderNumber(nonparallelCoverageGeometry.semiAxis2Mm)
        : undefined}
      data-lens-coverage-orientation-rad={nonparallelCoverageGeometry
        ? serializeFiniteRenderNumber(nonparallelCoverageGeometry.orientationRad)
        : undefined}
      data-scheimpflug-construction={
        scheimpflugConstructionGeometry ? "true" : "false"
      }
      data-scheimpflug-film-vertices={scheimpflugConstructionGeometry?.filmPlane.verticesMm.length ?? 0}
      data-scheimpflug-lens-vertices={scheimpflugConstructionGeometry?.lensPlane.verticesMm.length ?? 0}
      data-scheimpflug-focus-vertices={scheimpflugConstructionGeometry?.focusPlane.verticesMm.length ?? 0}
      data-scheimpflug-line-points={scheimpflugConstructionGeometry ? 2 : 0}
      data-lens-plane-normal={`${opticsState.lensPlane.normal.x.toFixed(6)},${opticsState.lensPlane.normal.y.toFixed(6)},${opticsState.lensPlane.normal.z.toFixed(6)}`}
      data-camera-rig-origin={serializeFiniteRenderVector(
        opticsState.cameraRigTransform.rigOriginWorld,
      )}
      data-camera-rig-placement-kind={opticsState.cameraRigPlacement.kind}
      data-camera-rig-anchor={
        opticsState.cameraRigPlacement.kind === "arc-anchor"
          ? opticsState.cameraRigPlacement.anchor
          : undefined
      }
      data-camera-rig-base-pitch-deg={serializeFiniteRenderNumber(
        opticsState.cameraRigTransform.basePitchDeg,
      )}
      data-camera-body-pitch-deg={serializeFiniteRenderNumber(
        opticsState.cameraRigTransform.bodyPitchDeg,
      )}
      data-camera-body-pivot-world={serializeFiniteRenderVector(
        opticsState.cameraBodyPivotWorld,
      )}
      data-camera-lens-center-world={serializeFiniteRenderVector(
        opticsState.lensCenterWorld,
      )}
      data-camera-film-center-world={serializeFiniteRenderVector(
        opticsState.filmCenterWorld,
      )}
      data-optical-axis-origin-world-mm={serializeFiniteRenderVector(
        opticsState.opticalAxis.origin,
      )}
      data-optical-axis-forward-world={serializeFiniteRenderVector(
        opticsState.opticalAxis.direction,
      )}
      data-film-plane-normal-world={serializeFiniteRenderVector(
        opticsState.filmPlane.normal,
      )}
      data-film-plane-width-mm={CAMERA_CONSTANTS.filmWidthMm}
      data-film-plane-height-mm={CAMERA_CONSTANTS.filmHeightMm}
      data-film-plane-corners-world-mm={JSON.stringify({
        topLeft: opticsState.filmPlaneCornersWorld.topLeft,
        topRight: opticsState.filmPlaneCornersWorld.topRight,
        bottomRight: opticsState.filmPlaneCornersWorld.bottomRight,
        bottomLeft: opticsState.filmPlaneCornersWorld.bottomLeft,
      })}
      data-focus-standard-selected={
        opticsState.diagnostics.requestedFocusStandard ?? opticsState.diagnostics.focusStandard
      }
      data-focus-standard-resolved={opticsState.diagnostics.focusStandard}
      data-focus-teaching-active-standard={focusFundamentalsTeachingCue?.activeStandard}
      data-focus-teaching-current-position={
        focusFundamentalsTeachingCue
          ? serializeFiniteRenderVector(focusFundamentalsTeachingCue.currentPosition)
          : undefined
      }
      data-focus-teaching-reference-position={
        focusFundamentalsTeachingCue
          ? serializeFiniteRenderVector(focusFundamentalsTeachingCue.referencePosition)
          : undefined
      }
      data-focus-teaching-signed-movement-mm={
        focusFundamentalsTeachingCue
          ? serializeFiniteRenderNumber(focusFundamentalsTeachingCue.signedMovementMm)
          : undefined
      }
      data-focus-teaching-displacement-mm={
        focusFundamentalsTeachingCue
          ? serializeFiniteRenderNumber(focusFundamentalsTeachingCue.distanceMm)
          : undefined
      }
      data-focus-teaching-movement-visible={
        focusFundamentalsTeachingCue
          ? String(focusFundamentalsTeachingCue.distanceMm > 0.5)
          : undefined
      }
      data-optics-fallback-applied={String(opticsState.diagnostics.fallbackApplied)}
      data-optics-fallback-reason={opticsState.diagnostics.fallbackReason ?? undefined}
      data-view-focus={viewFocus}
      data-orbit-target={observerViewState.target.map((value) => value.toFixed(6)).join(",")}
      data-observer-camera-position={observerViewState.position.map((value) => value.toFixed(6)).join(",")}
      style={wrapperStyle}
    >
      <ObserverCanvasErrorBoundary
        key={rendererMountIdentity}
        onError={onObserverCanvasError}
      >
      <Canvas
        style={{ width: "100%", height: "100%" }}
        dpr={qualityConfig.dpr}
        camera={{ position: observerCameraPosition, fov: 45, near: 0.01, far: 200 }}
        onCreated={rendererLifecycleTraceEnabled ? ({ gl }) => {
          const runtime = resolveObserverRendererRuntime(gl);
          recordRendererLifecycleEvent({
            surface: "observer",
            event: "observer-r3f-renderer-created",
            routeId: typeof window === "undefined" ? null : window.location.pathname,
            sceneId: scene.id,
            mountGeneration: rendererTraceMountIdentity,
            rendererGeneration: rendererMountGeneration,
            status: "created",
            detail: {
              rendererFamily: runtime.rendererFamily,
              executionBackend: runtime.executionBackend,
              canvasDomAttached: gl.domElement.isConnected,
            },
          });
        } : undefined}
        {...observerCanvasInitialization.canvasProps}
        shadows={{ type: PRESENTATION_SHADOW_MAP_TYPE }}
      >
        <ObserverRendererCapabilityReporter
          mountGeneration={rendererMountGeneration}
          onCapabilitiesChange={onObserverCapabilitiesChange}
        />
        {materialAwareOutputRequested && materialAwareOutputModule
          ? scene.id === "view-camera-anatomy"
            ? <materialAwareOutputModule.AnatomyMaterialAwareOutputPolicyController
                rendererGeneration={rendererMountGeneration}
                onFailure={onWebGpuOutputPolicyFailure}
                onCapabilitiesChange={onObserverCapabilitiesChange}
                anatomyPresentation={cameraPresentation?.anatomy ?? null}
                allowAnatomyOutputIntervention={anatomyMaterialAuditEnabled}
                allowFailureInjection={import.meta.env.DEV &&
                  typeof window !== "undefined" &&
                  new URLSearchParams(window.location.search).get("observerMaterialAudit") === "1"}
              />
            : <materialAwareOutputModule.MaterialAwareOutputPolicyController
                rendererGeneration={rendererMountGeneration}
                onFailure={onWebGpuOutputPolicyFailure}
                onCapabilitiesChange={onObserverCapabilitiesChange}
              />
          : null}
        {/* LegendUpdater runs inside the r3f context so it can access camera and gl */}
        {/**/}
        <LegendUpdater containerRef={containerRef} opticsState={opticsState} lensCoverageGeometry={renderedLensCoverageGeometry} setLegendPositions={setLegendPositions} visibleKeys={visibleLegendKeys} showLegends={showLegends} />
        {canRenderMaterialAwareScene ? <SceneContent
          scene={{ ...renderScene, assets: activeAssets }}
          variationDescriptor={variationDescriptor}
          cameraMovementPresentation={cameraMovementPresentation}
          opticsState={opticsState}
          showFocusPlaneOverlay={showFocusPlaneOverlay}
          showDofOverlay={showDofOverlay}
          showOpticalGeometry={Boolean(showOpticalGeometry)}
          showFiniteCoverageOverlay={Boolean(
            showFiniteCoverageOverlay ?? showOpticalGeometry,
          )}
          lensCoverageGeometry={renderedLensCoverageGeometry}
          showScheimpflugConstruction={Boolean(showScheimpflugConstruction)}
          focusFocalLengthMm={activeFocalLengthMm}
          activeAperture={activeAperture}
          cameraPresentation={cameraPresentation}
          onSubjectCapacityChange={onSubjectCapacityChange}
          rendererMountGeneration={rendererMountGeneration}
          anatomyMaterialAuditEnabled={anatomyMaterialAuditEnabled}
          anatomyMaterialAuditIncludeGhost={anatomyMaterialAuditIncludeGhost}
          createEnvironmentRealizationToken={createEnvironmentRealizationToken}
          onEnvironmentStatusChange={onEnvironmentStatusChange}
          architectureRiseVerificationHarness={
            import.meta.env.DEV && architectureRiseVerificationHarness && scene.id === "architecture-rise"
          }
        /> : null}
        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          enableZoom
          enableRotate
          sceneId={scene.id}
          viewFocus={viewFocus}
          sceneView={observerViews.scene}
          cameraView={observerViews.camera}
          viewResetNonce={viewResetNonce}
          onViewStateChange={reportObserverView}
        />
        {scene.id === "mirror-shift"
          ? <MirrorShiftObserverPlanarCapture opticsState={opticsState} />
          : null}
      </Canvas>
      </ObserverCanvasErrorBoundary>

      {/* Legends overlay stuck to elements */}
      {showLegends && Object.entries(legendPositions).filter(([k]) => visibleLegendKeys.includes(k)).map(([key, pos]) =>
        pos.visible ? (
          <div
            key={key}
            style={{
              position: "absolute",
              left: pos.left,
              top: pos.top,
              // If this position was explicitly placed in a corner, don't apply centering transform
              transform: pos.corner ? "none" : "translate(-50%, -60%)",
              pointerEvents: "none",
              color: "#0f172a",
              background: "rgba(255,255,255,0.9)",
              padding: "2px 6px",
              borderRadius: 4,
              fontSize: 12,
              border: "1px solid rgba(2,6,23,0.06)",
              maxWidth: 220,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {renderLegendText(key, t)}
          </div>
        ) : null,
      )}

    </div>
  );
};
