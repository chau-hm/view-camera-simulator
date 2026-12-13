import type { SceneVariationCapability } from "../types/scene";
import { SCENE_VARIATION_SCHEMA_V1, SCENE_VARIATION_SCHEMA_V2, SCENE_VARIATION_SCHEMA_V3 } from "./sceneVariation";

// The existing diagnostic retains its name for capture compatibility.
export const isInteriorCornerModernistPreviewEnabled = (): boolean => true;

const variation = {
  enabled: true,
  schemaVersion: SCENE_VARIATION_SCHEMA_V3,
  supportedSchemaVersions: [SCENE_VARIATION_SCHEMA_V1, SCENE_VARIATION_SCHEMA_V2, SCENE_VARIATION_SCHEMA_V3],
} as const satisfies SceneVariationCapability;

export const getInteriorCornerVariationCapability = (): SceneVariationCapability => variation;
