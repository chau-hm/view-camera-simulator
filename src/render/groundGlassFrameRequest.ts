import type { EffectiveCameraMovementCalibration } from "../scenes/cameraMovementEffectiveCalibration";
import type { Bounds3, DerivedOpticsState, Vec3 } from "../types/optics";
import type { SceneDefinition } from "../types/scene";
import type { SceneVariationDescriptor } from "../types/sceneVariation";
import type { RenderQualityProfile } from "../types/ui";
import type { GroundGlassAcceptedRequestIdentity } from "./backend/groundGlassBackendContracts";
import type { GroundGlassRttChannel } from "./groundGlassRttDimensions";
import {
  FULL_GROUND_GLASS_INSPECTION_WINDOW,
  type GroundGlassInspectionWindow,
} from "./groundGlassInspectionWindow";
import type { CameraMovementPresentationRegion } from "../scenes/cameraMovementSceneCalibration";
import { COURTYARD_RENDER_EXTENT_V1 } from "../scenes/presentation/architectureForeground";
import type { RegisteredCourtyardSubjectWitness } from "./sceneSubjectRegistry";

export type GroundGlassDeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends object
    ? { readonly [K in keyof T]: GroundGlassDeepReadonly<T[K]> }
    : T;

/** Immutable render-only extent semantics resolved before a request is accepted. */
export type GroundGlassRenderExtentSnapshot = Readonly<{
  policy: "legacy" | "extended";
  version: number;
  bounds: GroundGlassDeepReadonly<Bounds3>;
  identity: string;
  reason: string;
  /** Present for extended requests; issued from the live registered subject owner. */
  assetId?: string;
  assetImplementationId?: string;
  subjectGeneration?: number;
  ownerSlotIdentity?: string;
  variationIdentity?: string;
  resolvedMaterialIdentity?: string;
  photographicMeshCount?: number;
  measuredBoundsMm?: GroundGlassDeepReadonly<Bounds3>;
}>;

/** Internal scene-specific opt-in intent. It never carries bounds or authorizes extension. */
export type GroundGlassRenderExtentIntent = Readonly<{
  enabled: boolean;
  version: number;
}>;

export const createGroundGlassRenderExtentSnapshotFromWitness = (
  witness: RegisteredCourtyardSubjectWitness,
): GroundGlassRenderExtentSnapshot => Object.freeze({
  policy: "extended",
  version: witness.declarationVersion,
  bounds: cloneAndFreeze(COURTYARD_RENDER_EXTENT_V1.bounds),
  identity: witness.identity,
  reason: "mounted-ownership-qualified",
  assetId: witness.assetId,
  assetImplementationId: witness.assetImplementationId,
  subjectGeneration: witness.subjectGeneration,
  ownerSlotIdentity: witness.ownerSlotIdentity,
  variationIdentity: witness.variationIdentity,
  resolvedMaterialIdentity: witness.resolvedMaterialIdentity,
  photographicMeshCount: witness.photographicMeshCount,
  measuredBoundsMm: cloneAndFreeze(witness.measuredBoundsMm),
});

const MAX_RENDER_EXTENT_ABSOLUTE_COORDINATE_MM = 25_000;
const MAX_RENDER_EXTENT_SPAN_MM = 30_000;

/**
 * Transport-level guard for the dormant render-extent request field. This does not certify a
 * scene declaration or mounted subject; the adapters continue using their profile resolver until
 * that evidence is tied to the accepted request. It does prevent malformed or unbounded numbers
 * from entering an accepted request snapshot.
 */
export const isGroundGlassRenderExtentSnapshotWellFormed = (
  value: unknown,
): value is GroundGlassRenderExtentSnapshot => {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<GroundGlassRenderExtentSnapshot>;
  if (
    (candidate.policy !== "legacy" && candidate.policy !== "extended") ||
    typeof candidate.version !== "number" || !Number.isSafeInteger(candidate.version) || candidate.version < 1 ||
    typeof candidate.identity !== "string" || candidate.identity.length === 0 || candidate.identity.length > 256 ||
    typeof candidate.reason !== "string" || candidate.reason.length === 0 || candidate.reason.length > 256
  ) return false;

  if (candidate.policy === "extended" && (
    typeof candidate.assetId !== "string" || candidate.assetId.length === 0 ||
    typeof candidate.assetImplementationId !== "string" || candidate.assetImplementationId.length === 0 ||
    typeof candidate.subjectGeneration !== "number" || !Number.isSafeInteger(candidate.subjectGeneration) || candidate.subjectGeneration < 1 ||
    typeof candidate.ownerSlotIdentity !== "string" || candidate.ownerSlotIdentity.length === 0 || candidate.ownerSlotIdentity.length > 128 ||
    typeof candidate.variationIdentity !== "string" || candidate.variationIdentity.length === 0 ||
    typeof candidate.resolvedMaterialIdentity !== "string" || candidate.resolvedMaterialIdentity.length === 0 ||
    typeof candidate.photographicMeshCount !== "number" || !Number.isSafeInteger(candidate.photographicMeshCount) || candidate.photographicMeshCount < 1 ||
    !candidate.measuredBoundsMm || typeof candidate.measuredBoundsMm !== "object"
  )) return false;

  const bounds = candidate.bounds as Bounds3 | undefined;
  const isBounded = (candidateBounds: Bounds3 | undefined): candidateBounds is Bounds3 => {
    if (!candidateBounds || typeof candidateBounds !== "object" || !candidateBounds.min || !candidateBounds.max) return false;
    return (["x", "y", "z"] as const).every((axis) => {
      const min = candidateBounds.min[axis];
      const max = candidateBounds.max[axis];
      return Number.isFinite(min) && Number.isFinite(max) && min < max &&
        Math.abs(min) <= MAX_RENDER_EXTENT_ABSOLUTE_COORDINATE_MM &&
        Math.abs(max) <= MAX_RENDER_EXTENT_ABSOLUTE_COORDINATE_MM &&
        max - min <= MAX_RENDER_EXTENT_SPAN_MM;
    });
  };
  if (!isBounded(bounds)) return false;
  if (candidate.policy === "extended" && !isBounded(candidate.measuredBoundsMm as Bounds3 | undefined)) return false;
  return true;
};

const cloneAndFreeze = <T>(value: T): T => {
  if (Array.isArray(value)) {
    return Object.freeze(value.map((entry) => cloneAndFreeze(entry))) as T;
  }
  if (value !== null && typeof value === "object") {
    const clone = Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, cloneAndFreeze(entry)]),
    );
    return Object.freeze(clone) as T;
  }
  return value;
};

/** Semantic inputs consumed by the current WebGL RTT adapter. */
export type GroundGlassFrameRequestInput = Readonly<{
  opticsState: GroundGlassDeepReadonly<DerivedOpticsState>;
  focalLengthMm: number;
  scene: GroundGlassDeepReadonly<SceneDefinition>;
  variationDescriptor?: SceneVariationDescriptor;
  widthPx: number;
  heightPx: number;
  aperture: number;
  previewMode: "raw" | "upright";
  rawDebug: boolean;
  renderQuality: RenderQualityProfile;
  channel: GroundGlassRttChannel;
  /** Source-space crop after GroundGlassRenderer maps the displayed Stage window for Raw/Upright. */
  inspectionWindow: GroundGlassDeepReadonly<GroundGlassInspectionWindow>;
  presentationRegion: CameraMovementPresentationRegion;
  effectiveCameraMovementCalibration: GroundGlassDeepReadonly<EffectiveCameraMovementCalibration> | undefined;
  /** Optional immutable photographic render extent; absent preserves profile resolution. */
  renderExtent?: GroundGlassRenderExtentSnapshot;
  renderExtentIntent?: GroundGlassRenderExtentIntent;
}>;

/** A committed, immutable identity and the complete semantic state for one RTT output revision. */
export type GroundGlassFrameRequest = GroundGlassFrameRequestInput & Readonly<{
  identity: GroundGlassAcceptedRequestIdentity;
}>;

const vector = (value: Vec3 | null | undefined): readonly unknown[] | null =>
  value ? [value.x, value.y, value.z] : null;

const serializeSemanticValue = (value: unknown): string => JSON.stringify(
  value,
  (_key, child: unknown) => typeof child === "number" && !Number.isFinite(child)
    ? { nonFiniteNumber: String(child) }
    : child,
);

/**
 * Current Ground Glass scene consumers read the scene ID and bounds. Keep this semantic key
 * aligned with any future scene-definition fields used by a Ground Glass scene profile.
 */
export const createGroundGlassSceneFingerprint = (scene: GroundGlassFrameRequestInput["scene"]): string =>
  JSON.stringify([
    scene.id,
    vector(scene.bounds.min),
    vector(scene.bounds.max),
  ]);

/**
 * Exact semantic key for current render inputs: explicit display/scene values plus serialized
 * canonical optics and calibration snapshots. Scene identity is limited to the ID and bounds read
 * by the current Ground Glass profiles; extend that key if a profile starts consuming more fields.
 */
export const createGroundGlassFrameRequestFingerprint = (
  input: GroundGlassFrameRequestInput,
): string => {
  return JSON.stringify([
    input.channel,
    createGroundGlassSceneFingerprint(input.scene),
    input.variationDescriptor
      ? [
          input.variationDescriptor.identity.sceneId,
          input.variationDescriptor.identity.seed,
          input.variationDescriptor.identity.schemaVersion,
        ]
      : null,
    input.focalLengthMm,
    input.aperture,
    input.previewMode,
    input.rawDebug,
    input.renderQuality,
    input.widthPx,
    input.heightPx,
    [
      input.inspectionWindow.active,
      input.inspectionWindow.centerU,
      input.inspectionWindow.centerV,
      input.inspectionWindow.widthFraction,
      input.inspectionWindow.heightFraction,
    ],
    input.presentationRegion,
    serializeSemanticValue(input.effectiveCameraMovementCalibration ?? null),
    isGroundGlassRenderExtentSnapshotWellFormed(input.renderExtent)
      ? serializeSemanticValue({
          policy: input.renderExtent.policy,
          version: input.renderExtent.version,
          identity: input.renderExtent.identity,
          reason: input.renderExtent.reason,
          bounds: input.renderExtent.bounds,
          assetId: input.renderExtent.assetId,
          assetImplementationId: input.renderExtent.assetImplementationId,
          subjectGeneration: input.renderExtent.subjectGeneration,
          ownerSlotIdentity: input.renderExtent.ownerSlotIdentity,
          variationIdentity: input.renderExtent.variationIdentity,
          resolvedMaterialIdentity: input.renderExtent.resolvedMaterialIdentity,
          photographicMeshCount: input.renderExtent.photographicMeshCount,
          measuredBoundsMm: input.renderExtent.measuredBoundsMm,
        })
      : null,
    input.renderExtentIntent?.enabled === true && Number.isSafeInteger(input.renderExtentIntent.version)
      ? [true, input.renderExtentIntent.version]
      : null,
    // Keep this tied to the canonical domain object so newly added derived optical inputs cannot
    // silently bypass request freshness. No optical calculation is duplicated here.
    serializeSemanticValue(input.opticsState),
  ]);
};

/** Identity of the effective clipping policy expected for a request/completion pair. */
export const createGroundGlassRenderExtentPolicyIdentity = (
  sceneId: string,
  policy: "legacy" | "extended",
  extentIdentity?: string,
): string => JSON.stringify([
  "ground-glass-render-extent-policy-v1",
  sceneId,
  policy,
  policy === "extended" ? extentIdentity ?? null : null,
]);

/** Requests without an A2 opt-in do not need the extra completion policy field. */
export const getGroundGlassRequestRenderExtentPolicyIdentity = (
  input: GroundGlassFrameRequestInput,
): string | undefined => {
  if (input.renderExtentIntent?.enabled !== true && input.renderExtent === undefined) return undefined;
  const extendedSnapshot = isGroundGlassRenderExtentSnapshotWellFormed(input.renderExtent) &&
    input.renderExtent.policy === "extended"
    ? input.renderExtent
    : undefined;
  return createGroundGlassRenderExtentPolicyIdentity(
    input.scene.id,
    extendedSnapshot ? "extended" : "legacy",
    extendedSnapshot?.identity,
  );
};

export const normalizeGroundGlassFrameRequestInput = (
  input: Omit<GroundGlassFrameRequestInput, "inspectionWindow" | "presentationRegion" | "effectiveCameraMovementCalibration" | "rawDebug"> & {
    inspectionWindow?: GroundGlassInspectionWindow;
    presentationRegion?: CameraMovementPresentationRegion;
    effectiveCameraMovementCalibration?: EffectiveCameraMovementCalibration;
    rawDebug?: boolean;
  },
): GroundGlassFrameRequestInput => Object.freeze({
  ...input,
  renderExtent: isGroundGlassRenderExtentSnapshotWellFormed(input.renderExtent)
    ? input.renderExtent
    : undefined,
  renderExtentIntent: input.renderExtentIntent && typeof input.renderExtentIntent.enabled === "boolean" &&
    Number.isSafeInteger(input.renderExtentIntent.version) && input.renderExtentIntent.version > 0
    ? cloneAndFreeze(input.renderExtentIntent)
    : undefined,
  rawDebug: input.rawDebug ?? false,
  inspectionWindow: input.inspectionWindow ?? FULL_GROUND_GLASS_INSPECTION_WINDOW,
  presentationRegion: input.presentationRegion ?? "middle",
  effectiveCameraMovementCalibration: input.effectiveCameraMovementCalibration,
});

export const createGroundGlassFrameRequest = (
  input: GroundGlassFrameRequestInput,
  identity: GroundGlassAcceptedRequestIdentity,
  stableSceneSnapshot?: GroundGlassFrameRequestInput["scene"],
): GroundGlassFrameRequest => Object.freeze({
  ...input,
  opticsState: cloneAndFreeze(input.opticsState),
  scene: stableSceneSnapshot ?? cloneAndFreeze(input.scene),
  inspectionWindow: cloneAndFreeze(input.inspectionWindow),
  effectiveCameraMovementCalibration: input.effectiveCameraMovementCalibration
    ? cloneAndFreeze(input.effectiveCameraMovementCalibration)
    : undefined,
  renderExtent: isGroundGlassRenderExtentSnapshotWellFormed(input.renderExtent)
    ? cloneAndFreeze(input.renderExtent)
    : undefined,
  renderExtentIntent: input.renderExtentIntent
    ? cloneAndFreeze(input.renderExtentIntent)
    : undefined,
  identity: Object.freeze({ ...identity }),
});
