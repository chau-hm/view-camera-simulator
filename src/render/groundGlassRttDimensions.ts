import { getRenderQualitySettings } from "./renderQuality";
import type { RenderQualityProfile } from "../types/ui";
import type { GroundGlassCocStorageFormat } from "./groundGlassCocTarget";
import type {
  GroundGlassProfilingBackend,
  GroundGlassProfilingSnapshot,
} from "./groundGlassProfiling";
import type { SceneCapacityRuntimeDetails } from "./sceneCapacityProfiling";
import type { GroundGlassVisualPipelineCapabilities } from "./backend/visualPipelineCapabilities";
import type { GroundGlassPassId } from "./groundGlassPassGraph";

export type GroundGlassRttChannel =
  | "default"
  | "camera-movement-original"
  | "camera-movement-current";

export type GroundGlassRttDimensions = {
  logicalWidthPx: number;
  logicalHeightPx: number;
  internalWidthPx: number;
  internalHeightPx: number;
  resolutionScale: number;
  effectiveDevicePixelRatio: number;
  zoomRenderScale: number;
  wasClamped: boolean;
};

export type GroundGlassRttRuntimeInfo = GroundGlassRttDimensions & {
  /** Mounted renderer that currently owns this diagnostics record. */
  ownerId?: string;
  channel?: GroundGlassRttChannel;
  profile: RenderQualityProfile;

  configuredCanvasDpr: number; // the DPR configured by the selected quality profile
  rendererPixelRatio: number; // actual renderer pixel ratio from gl.getPixelRatio()

  canvasCssWidthPx: number;
  canvasCssHeightPx: number;

  drawingBufferWidthPx: number; // canvas.width
  drawingBufferHeightPx: number; // canvas.height

  internalWidthPx: number;
  internalHeightPx: number;

  colorTargetWidthPx: number;
  colorTargetHeightPx: number;

  depthTargetWidthPx: number;
  depthTargetHeightPx: number;

  /** Effective aperture-gather target dimensions; CoC is full resolution. */
  blurTargetWidthPx: number;
  blurTargetHeightPx: number;

  dofTechnique?:
    | "physical-coc-aperture-gather"
    | "physical-coc-near-far-gather"
    | "physical-coc-near-far-oriented-gather";
  footprintRepresentation?: "local-affine-ellipse";
  gatherScale?: number;
  sampleCount?: number;
  maximumCoCRadiusPx?: number;
  cocStorageFormat?: GroundGlassCocStorageFormat;
  cocAvailable?: boolean;
  cocTargetWidthPx?: number;
  cocTargetHeightPx?: number;
  gatherTargetWidthPx?: number;
  gatherTargetHeightPx?: number;
  nearGatherTargetWidthPx?: number;
  nearGatherTargetHeightPx?: number;
  farGatherTargetWidthPx?: number;
  farGatherTargetHeightPx?: number;

  finalTargetWidthPx: number;
  finalTargetHeightPx: number;

  horizontalShaderRenderWidthPx: number;
  horizontalShaderRenderHeightPx: number;
  verticalShaderRenderWidthPx: number;
  verticalShaderRenderHeightPx: number;

  cameraNearWorld?: number;
  cameraFarWorld?: number;
  cameraConfigurationOk?: boolean;
  cameraConfigurationError?: string | null;
  projectionDeterminant?: number | null;
  /** Column-major projection matrix from the actual configured Ground Glass camera. */
  projectionMatrix?: readonly number[];
  /** Extrinsics read from the configured Three.js camera, in render-world units. */
  cameraPositionWorld?: [number, number, number];
  cameraUpWorld?: [number, number, number];
  cameraForwardWorld?: [number, number, number];
  depthTextureAvailable?: boolean;
  dofMode?: "parallel-thin-lens" | "derived-planes";
  uniformsFinite?: boolean;
  uniformPreparationError?: string | null;
  rawColorVariance?: number;
  rawNonBackgroundPixelCount?: number;
  rawContentful?: boolean;
  finalColorVariance?: number;
  finalNonBackgroundPixelCount?: number;
  finalContentful?: boolean;
  renderSanitySampleCount?: number;
  /** Scene-profile/subject generation whose pixels produced this observation. */
  renderSanitySubjectGeneration?: number;
  renderSanityStateKey?: string;
  renderSanitySubjectIdentity?: string;
  renderSanityError?: string | null;
  renderExtentPolicy?: "legacy" | "extended";
  renderExtentReason?: string;
  renderExtentIdentity?: string;
  /** Last unexpected exception from the mounted Ground Glass frame callback. */
  frameExecutionError?: string | null;
  /** Semantic pass active when the last unexpected frame exception occurred. */
  failedPass?: GroundGlassPassId;
  rendererStats?: Readonly<{
    calls: number;
    triangles: number;
    points: number;
    lines: number;
    geometries: number;
    textures: number;
    sampledAtMs: number;
  }>;
  inspectionWindowActive?: boolean;
  inspectionCenterU?: number;
  inspectionCenterV?: number;
  sampledFilmWidthMm?: number;
  sampledFilmHeightMm?: number;
  profilingEnabled?: boolean;
  profilingBackend?: GroundGlassProfilingBackend;
  profilingSnapshot?: GroundGlassProfilingSnapshot;
  sceneCapacity?: SceneCapacityRuntimeDetails;
  /** Opt-in report from the mounted RTT renderer and existing target probe. */
  visualPipelineCapabilities?: GroundGlassVisualPipelineCapabilities | null;
  /** Values actually consumed by the current owned RTT subject/shader graph. */
  focalLengthMm?: number;
  latticeEdgeCount?: number;
  latticeGeometryId?: string;
  latticeGeometryKey?: string;
  latticePresentationKey?: string;
  latticeResourceKey?: string;
  latticePresentationRegion?: string;
  latticeSubjectGeneration?: number;

  /** Combined aperture and trusted bellows-extension gain applied by the composite. */
  groundGlassIlluminanceGain?: number;
  /** Whether the physical parallel-film cos^4 factor is enabled in the composite. */
  groundGlassNaturalIlluminationEnabled?: boolean;
  groundGlassNaturalIlluminationKind?: "parallel-cos4" | "nonparallel-geometric" | "neutral";
  groundGlassNaturalIlluminationImageDistanceMm?: number;
  groundGlassNaturalIlluminationOffsetXMm?: number;
  groundGlassNaturalIlluminationOffsetYMm?: number;
  groundGlassNaturalIlluminationReferenceFilmIncidenceCosine?: number;
  groundGlassNaturalIlluminationStateJson?: string;
  /** Whether the finite coverage mask is enabled in the final composite. */
  groundGlassCoverageEnabled?: boolean;
  groundGlassCoverageKind?: "parallel-circle" | "nonparallel-conic" | "unbounded" | "neutral";
  /** Physical acceptable-CoC blur radius at the current logical preview width. */
  groundGlassPhysicalBoundaryRadiusPx?: number;
  groundGlassCoverageRadiusMm?: number;
  groundGlassCoverageOffsetXMm?: number;
  groundGlassCoverageOffsetYMm?: number;
  groundGlassCoverageConicQuadratic?: string;
  groundGlassCoverageConicAxial?: string;

  resourceGeneration: number; // increments when RTT resources are recreated
};

export type GroundGlassRttRuntimeInfoChangeHandler = (
  channel: GroundGlassRttChannel,
  info: GroundGlassRttRuntimeInfo | null,
  ownerId: string,
) => void;

export type GroundGlassRttRuntimeInfoByChannel = Record<
  GroundGlassRttChannel,
  GroundGlassRttRuntimeInfo | null
>;

const MAX_INTERNAL_WIDTH = 1600;
const MAX_INTERNAL_HEIGHT = 1280;

export function resolveGroundGlassRttDimensions(opts: {
  logicalWidth: number;
  logicalHeight: number;
  renderQuality: RenderQualityProfile;
  devicePixelRatio: number;
  /** Deprecated presentation input; source RTT dimensions remain stable while the film window changes. */
  zoomEnabled?: boolean;
}): GroundGlassRttDimensions {
  const { logicalWidth, logicalHeight, renderQuality, devicePixelRatio } = opts;
  const logicalWidthPx = Math.max(
    1,
    Math.round(Number.isFinite(logicalWidth) ? logicalWidth : 1),
  );
  const logicalHeightPx = Math.max(
    1,
    Math.round(Number.isFinite(logicalHeight) ? logicalHeight : 1),
  );
  const quality = getRenderQualitySettings(renderQuality);
  // Focus Loupe changes the physical film sub-frustum and sampled-film scale,
  // not the owned RTT dimensions. Keep this resource-size scale stable.
  const zoomRenderScale = 1.0;
  const resolutionScale = quality.groundGlassScale * zoomRenderScale;
  // effective DPR limited by profile dpr
  const effectiveDevicePixelRatio = Math.min(devicePixelRatio || 1, quality.dpr);

  let internalWidth = Math.max(
    1,
    Math.round(logicalWidthPx * resolutionScale * effectiveDevicePixelRatio),
  );
  let internalHeight = Math.max(
    1,
    Math.round(logicalHeightPx * resolutionScale * effectiveDevicePixelRatio),
  );

  let wasClamped = false;
  if (internalWidth > MAX_INTERNAL_WIDTH) {
    const scale = MAX_INTERNAL_WIDTH / internalWidth;
    internalWidth = MAX_INTERNAL_WIDTH;
    internalHeight = Math.max(1, Math.round(internalHeight * scale));
    wasClamped = true;
  }
  if (internalHeight > MAX_INTERNAL_HEIGHT) {
    const scale = MAX_INTERNAL_HEIGHT / internalHeight;
    internalHeight = MAX_INTERNAL_HEIGHT;
    internalWidth = Math.max(1, Math.round(internalWidth * scale));
    wasClamped = true;
  }

  return {
    logicalWidthPx,
    logicalHeightPx,
    internalWidthPx: internalWidth,
    internalHeightPx: internalHeight,
    resolutionScale,
    effectiveDevicePixelRatio,
    zoomRenderScale,
    wasClamped,
  };
}
