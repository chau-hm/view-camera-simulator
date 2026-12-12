import type { SceneVariationCapability } from "../types/scene";
import { SCENE_VARIATION_SCHEMA_V1, SCENE_VARIATION_SCHEMA_V2, SCENE_VARIATION_SCHEMA_V3 } from "./sceneVariation";

export const isInteriorCornerModernistPreviewEnabled = (): boolean =>
  typeof import.meta.env !== "undefined" &&
  import.meta.env.DEV && import.meta.env.VITE_INTERIOR_CORNER_BLOCKOUT === "true";

const historicalVariation = {
  enabled: true,
  schemaVersion: SCENE_VARIATION_SCHEMA_V2,
  supportedSchemaVersions: [SCENE_VARIATION_SCHEMA_V1, SCENE_VARIATION_SCHEMA_V2],
} as const satisfies SceneVariationCapability;

const previewVariation = {
  ...historicalVariation,
  supportedSchemaVersions: [...historicalVariation.supportedSchemaVersions, SCENE_VARIATION_SCHEMA_V3],
} as const satisfies SceneVariationCapability;

export const getInteriorCornerVariationCapability = (): SceneVariationCapability =>
  isInteriorCornerModernistPreviewEnabled() ? previewVariation : historicalVariation;
