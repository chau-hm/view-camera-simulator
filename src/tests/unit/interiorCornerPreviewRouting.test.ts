import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveSceneVariantRoute } from "../../app/sceneVariationRoute";
import { parseSceneSeedFromSearch, parseSceneVariationSchemaFromSearch } from "../../app/sceneVariationUrl";
import { getInteriorCornerVariationCapability } from "../../scenes/interiorCornerModernistPreview";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";
import { getSceneById } from "../../scenes/definitions";

const interiorId = "interior-corner";

function resolve(search: string, mode: "free" | "guided" = "free", eligible = true) {
  return resolveSceneVariantRoute({
    mode, sceneId: interiorId, routeKey: "/simulator/free/interior-corner",
    eligible, capability: getInteriorCornerVariationCapability(),
    seed: parseSceneSeedFromSearch(search), schema: parseSceneVariationSchemaFromSearch(search),
    previousIdentity: null, previousRouteKey: null, createSeed: () => 77,
  });
}

afterEach(() => vi.unstubAllEnvs());

describe("Interior Corner Modernist preview identity", () => {
  it("accepts explicit V3 unsigned boundary identities and defaults Free Practice to V3", () => {
    vi.stubEnv("DEV", true);
    vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", "true");
    for (const seed of [0, 0xffff_ffff]) {
      const identity = createSceneVariantIdentity(interiorId, seed, 3);
      expect(resolve(`?seed=${seed}&sv=3`)).toMatchObject({ status: "resolved", identity });
      expect(resolveSceneVariationDescriptor({
        id: interiorId, sceneVariation: getInteriorCornerVariationCapability(),
      }, identity)?.identity).toEqual(identity);
    }
    expect(resolve("")).toMatchObject({ identity: { seed: 77, schemaVersion: 3 } });
    expect(resolve("?seed=0")).toMatchObject({ identity: { seed: 0, schemaVersion: 1 } });
    expect(resolve("?seed=1&sv=2")).toMatchObject({ identity: { seed: 1, schemaVersion: 2 } });
    expect(resolve("?seed=0&sv=3", "guided")).toEqual({ status: "disabled", identity: null });
    expect(resolve("?lesson=1", "free", false)).toEqual({ status: "disabled", identity: null });
  });

  it.each([[true, "false"], [false, "true"], [false, "false"]] as const)(
    "resolves V3 in DEV=%s with the former flag=%s",
    (dev, flag) => {
      vi.stubEnv("DEV", dev);
      vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", flag);
      expect(resolve("?seed=9&sv=3")).toMatchObject({ status: "resolved", identity: { seed: 9, schemaVersion: 3 } });
      expect(resolve("?seed=9&sv=0")).toEqual({ status: "invalid-schema", identity: null });
      expect(resolve("")).toMatchObject({ identity: { seed: 77, schemaVersion: 3 } });
      expect(getInteriorCornerVariationCapability().supportedSchemaVersions).toEqual([1, 2, 3]);
    },
  );

  it("does not grant V3 capability to another registered variation scene", () => {
    const shelf = getSceneById("shelf-swing");
    if (!shelf) throw new Error("Missing Shelf Swing scene");
    const identity = createSceneVariantIdentity(shelf.id, 1, 3);
    expect(shelf.sceneVariation?.supportedSchemaVersions).not.toContain(3);
    expect(() => resolveSceneVariationDescriptor(shelf, identity)).toThrow(/not supported/);
  });
});
