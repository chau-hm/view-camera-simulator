import { cleanup, render } from "@testing-library/react";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveSceneVariantRoute } from "../../app/sceneVariationRoute";
import {
  createSceneVariantRegenerationLocation,
  parseSceneSeedFromSearch,
  parseSceneVariationSchemaFromSearch,
} from "../../app/sceneVariationUrl";
import { ObliqueTabletopSubject } from "../../render/SceneAssetSubjects";
import * as asset from "../../render/ObliqueTabletopSubjectFactory";
import { createRegisteredRttSubject, disposeRegisteredRttSubject } from "../../render/sceneSubjectRegistry";
import { obliqueTabletopScene } from "../../scenes/definitions/oblique-tabletop";
import { createObliqueTabletopStudioPlan } from "../../scenes/obliqueTabletopStudioVariation";
import { createSceneVariantIdentity, createSeededRandomStream, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";

const descriptor = (seed: number) => {
  const result = resolveSceneVariationDescriptor(
    obliqueTabletopScene,
    createSceneVariantIdentity("oblique-tabletop", seed, 1),
  );
  if (!result) throw new Error("Expected Oblique Tabletop variation descriptor");
  return result;
};

/** Compare mounted objects and material output, not only the forwarded descriptor. */
const mountedVariation = (root: THREE.Group) => {
  const output: unknown[] = [];
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    const assembly = object.userData.studioAssembly;
    if (!assembly) return;
    const meshes: unknown[] = [];
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.computeBoundingBox();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      meshes.push({
        geometry: child.geometry.type,
        position: child.getWorldPosition(new THREE.Vector3()).toArray(),
        bounds: child.geometry.boundingBox ? { min: child.geometry.boundingBox.min.toArray(), max: child.geometry.boundingBox.max.toArray() } : null,
        colors: materials.map((material) => material instanceof THREE.MeshStandardMaterial
          ? material.color.getHexString() : material.type),
      });
    });
    output.push({ assembly, meshes });
  });
  return output;
};

const resources = (root: THREE.Group) => {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    const entries = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of entries) {
      materials.add(material);
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    }
  });
  return { geometries, materials, textures };
};

const expectDisjoint = <T,>(first: Set<T>, second: Set<T>) => {
  expect(first.size).toBeGreaterThan(0);
  expect(second.size).toBeGreaterThan(0);
  for (const resource of first) expect(second.has(resource)).toBe(false);
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Oblique Tabletop variation integration", () => {
  it("uses authored Guided content without a seeded identity", () => {
    expect(obliqueTabletopScene.sceneVariation).toEqual({ enabled: true, schemaVersion: 1 });
    const factory = vi.spyOn(asset, "createObliqueTabletopGroup");
    const view = render(<ObliqueTabletopSubject />);
    const observer = factory.mock.results[0]?.value as THREE.Group;
    const rtt = createRegisteredRttSubject("oblique-tabletop")!;
    try {
      expect(observer.getObjectByName("oblique-tabletop-curated-studio-furnishings")).toBeInstanceOf(THREE.Group);
      expect(rtt.getObjectByName("oblique-tabletop-curated-studio-furnishings")).toBeInstanceOf(THREE.Group);
      expect(observer.getObjectByName("oblique-tabletop-variant-studio-furnishings")).toBeUndefined();
      expect(factory.mock.calls[0]?.[0].variationDescriptor).toBeUndefined();
      expect(factory.mock.calls[1]?.[0].variationDescriptor).toBeUndefined();
    } finally {
      view.unmount();
      disposeRegisteredRttSubject("oblique-tabletop", rtt);
    }
  });

  it("mounts equivalent seeded Observer and RTT content with independently owned resources, then replaces and disposes it", () => {
    const a = descriptor(0);
    const b = descriptor(1);
    expect(createObliqueTabletopStudioPlan(a).profileId).not.toBe(createObliqueTabletopStudioPlan(b).profileId);
    const factory = vi.spyOn(asset, "createObliqueTabletopGroup");
    const disposer = vi.spyOn(asset, "disposeObliqueTabletopGroup");
    const view = render(<ObliqueTabletopSubject variationDescriptor={a} />);
    const observerA = factory.mock.results[0]?.value as THREE.Group;
    const rttA = createRegisteredRttSubject("oblique-tabletop", { variationDescriptor: a })!;
    const observerResources = resources(observerA);
    const rttResources = resources(rttA);
    const observerGeometryDispose = vi.spyOn([...observerResources.geometries][0]!, "dispose");
    const observerMaterialDispose = vi.spyOn([...observerResources.materials][0]!, "dispose");
    const observerTextureDispose = vi.spyOn([...observerResources.textures][0]!, "dispose");
    const rttGeometryDispose = vi.spyOn([...rttResources.geometries][0]!, "dispose");
    try {
      expect(factory.mock.calls[0]?.[0].variationDescriptor?.identity).toEqual(a.identity);
      expect(factory.mock.calls[1]?.[0].variationDescriptor?.identity).toEqual(a.identity);
      expect(mountedVariation(observerA).length).toBeGreaterThan(0);
      expect(mountedVariation(observerA)).toEqual(mountedVariation(rttA));
      expectDisjoint(observerResources.geometries, rttResources.geometries);
      expectDisjoint(observerResources.materials, rttResources.materials);
      expectDisjoint(observerResources.textures, rttResources.textures);

      view.rerender(<ObliqueTabletopSubject variationDescriptor={a} />);
      expect(factory).toHaveBeenCalledTimes(2);
      expect(observerGeometryDispose).not.toHaveBeenCalled();
      view.rerender(<ObliqueTabletopSubject variationDescriptor={b} />);
      const observerB = factory.mock.results[2]?.value as THREE.Group;
      expect(disposer).toHaveBeenCalledWith(observerA);
      expect(observerGeometryDispose).toHaveBeenCalledTimes(1);
      expect(observerMaterialDispose).toHaveBeenCalledTimes(1);
      expect(observerTextureDispose).toHaveBeenCalledTimes(1);
      expect(rttGeometryDispose).not.toHaveBeenCalled();
      expect(mountedVariation(observerB)).not.toEqual(mountedVariation(observerA));
      const rttB = createRegisteredRttSubject("oblique-tabletop", { variationDescriptor: b })!;
      try {
        expect(mountedVariation(observerB)).toEqual(mountedVariation(rttB));
      } finally {
        disposeRegisteredRttSubject("oblique-tabletop", rttB);
      }
      view.unmount();
      expect(disposer).toHaveBeenCalledWith(observerB);
    } finally {
      view.unmount();
      disposeRegisteredRttSubject("oblique-tabletop", rttA);
    }
    expect(rttGeometryDispose).toHaveBeenCalledTimes(1);
  });

  it("applies the material stream without changing the mounted assembly layout", () => {
    const original = descriptor(0);
    const variant = (seed: number) => ({
      ...original,
      createRandomStream: (domain: Parameters<typeof original.createRandomStream>[0], id: string) =>
        domain === "materials" ? createSeededRandomStream(seed) : original.createRandomStream(domain, id),
    });
    const a = createRegisteredRttSubject("oblique-tabletop", { variationDescriptor: variant(0) })!;
    const b = createRegisteredRttSubject("oblique-tabletop", { variationDescriptor: variant(1) })!;
    try {
      const planA = createObliqueTabletopStudioPlan(variant(0));
      const planB = createObliqueTabletopStudioPlan(variant(1));
      expect(planA.profileId).toBe(planB.profileId);
      expect(planA.paletteId).not.toBe(planB.paletteId);
      expect(planA.objects.map(({ positionMm, dimensionsMm, family }) => ({ positionMm, dimensionsMm, family })))
        .toEqual(planB.objects.map(({ positionMm, dimensionsMm, family }) => ({ positionMm, dimensionsMm, family })));
      const actualColors = (root: THREE.Group) => {
        const values: string[] = [];
        root.getObjectByName("oblique-tabletop-variant-studio-furnishings")?.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => {
            if (material instanceof THREE.MeshStandardMaterial) values.push(material.color.getHexString());
          });
        });
        return values.sort();
      };
      expect(actualColors(a).length).toBeGreaterThan(0);
      expect(actualColors(a)).not.toEqual(actualColors(b));
    } finally {
      disposeRegisteredRttSubject("oblique-tabletop", a);
      disposeRegisteredRttSubject("oblique-tabletop", b);
    }
  });

  it("applies profile and material-stream finishes to mounted visible surfaces without recoloring the drawing", () => {
    const original = descriptor(0);
    const variant = (seed: number) => ({
      ...original,
      createRandomStream: (domain: Parameters<typeof original.createRandomStream>[0], id: string) =>
        domain === "materials" ? createSeededRandomStream(seed) : original.createRandomStream(domain, id),
    });
    const roots = [0, 1, 2, 9].map((seed) => createRegisteredRttSubject("oblique-tabletop", { variationDescriptor: descriptor(seed) })!);
    const streamRoots = [0, 1].map((seed) => createRegisteredRttSubject("oblique-tabletop", { variationDescriptor: variant(seed) })!);
    const color = (root: THREE.Group, name: string, index = 0) => {
      const mesh = root.getObjectByName(name) as THREE.Mesh;
      expect(mesh, name).toBeInstanceOf(THREE.Mesh);
      const material = Array.isArray(mesh.material) ? mesh.material[index] : mesh.material;
      expect(material).toBeInstanceOf(THREE.MeshStandardMaterial);
      const standard = material as THREE.MeshStandardMaterial;
      const data = (standard.map as THREE.DataTexture | null)?.image?.data as Uint8Array | undefined;
      let hash = 2166136261;
      if (data) for (const value of data) hash = Math.imul(hash ^ value, 16777619) >>> 0;
      return `${standard.color.getHexString()}:${hash}`;
    };
    try {
      for (const [name, index] of [["oblique-tabletop-tabletop", 2], ["oblique-tabletop-floor", 0], ["oblique-tabletop-cutting-mat", 0]] as const) {
        expect(new Set(roots.map((root) => color(root, name, index))).size, name).toBe(4);
        expect(color(streamRoots[0]!, name, index), name).not.toBe(color(streamRoots[1]!, name, index));
      }
      const drawing = roots.map((root) => root.getObjectByName("oblique-tabletop-subject-board-plan-surface") as THREE.Mesh);
      const appearance = drawing.map((mesh) => {
        const material = mesh.material as THREE.MeshStandardMaterial;
        let pixels = 2166136261;
        for (const value of (material.map as THREE.DataTexture).image.data as Uint8Array) pixels = Math.imul(pixels ^ value, 16777619) >>> 0;
        return { color: material.color.getHexString(), emissive: material.emissive.getHexString(), intensity: material.emissiveIntensity, pixels };
      });
      for (const value of appearance.slice(1)) expect(value).toEqual(appearance[0]);
    } finally {
      for (const root of [...roots, ...streamRoots]) disposeRegisteredRttSubject("oblique-tabletop", root);
    }
  });

  it("resolves free links and regeneration through the existing route contract while Guided remains canonical", () => {
    const resolve = (mode: "free" | "guided", search: string) => resolveSceneVariantRoute({
      mode,
      sceneId: obliqueTabletopScene.id,
      capability: obliqueTabletopScene.sceneVariation,
      routeKey: "location",
      seed: parseSceneSeedFromSearch(search),
      schema: parseSceneVariationSchemaFromSearch(search),
      previousIdentity: null,
      previousRouteKey: null,
      createSeed: () => 19,
    });
    const identity = { sceneId: "oblique-tabletop", seed: 284719, schemaVersion: 1 };
    expect(resolve("free", "?seed=284719&sv=1").identity).toEqual(identity);
    expect(resolve("free", "?seed=284719").identity).toEqual(identity);
    expect(resolve("free", "").identity).toEqual({ ...identity, seed: 19 });
    expect(resolve("free", "?seed=abc")).toMatchObject({ status: "resolved", seedSource: "generated-invalid" });
    expect(resolve("free", "?seed=1&seed=2")).toMatchObject({ status: "resolved", seedSource: "generated-invalid" });
    expect(resolve("free", "?seed=1&sv=2").status).toBe("unsupported-schema");
    expect(resolve("free", "?seed=1&sv=1&sv=1").status).toBe("invalid-schema");
    expect(resolve("guided", "?seed=284719&sv=1")).toEqual({ status: "disabled", identity: null });
    const location = createSceneVariantRegenerationLocation({
      mode: "free", scene: obliqueTabletopScene,
      location: { pathname: "/simulator/free/oblique-tabletop", search: "?keep=yes&seed=284719&sv=1", hash: "#observer" },
      createSeed: () => 284719,
    });
    expect(location).toEqual({ pathname: "/simulator/free/oblique-tabletop", search: "?keep=yes&seed=284720&sv=1", hash: "#observer" });
    expect(createSceneVariantRegenerationLocation({ mode: "guided", scene: obliqueTabletopScene, location: location!, createSeed: () => 1 })).toBeNull();
  });
});
