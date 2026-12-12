import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createRegisteredSceneAsset,
  disposeRegisteredSceneAsset,
  INTERIOR_CORNER_ASSET_KEY,
} from "../../render/assets/sceneAssetRegistry";
import {
  createRegisteredRttSubject,
  disposeRegisteredRttSubject,
} from "../../render/sceneSubjectRegistry";
import { createSceneVariantIdentity, resolveSceneVariationDescriptor } from "../../scenes/sceneVariation";
import { interiorCornerScene } from "../../scenes/definitions/interior-corner";
import { INTERIOR_CORNER_PRESENTATION } from "../../scenes/presentation/interiorCorner";

const PREVIEW_LIGHT_NAME = "interior-corner-window-daylight";
const request = { presentation: INTERIOR_CORNER_PRESENTATION };

const createRegisteredPair = (variationDescriptor?: ReturnType<typeof resolveSceneVariationDescriptor>) => {
  const observer = createRegisteredSceneAsset(INTERIOR_CORNER_ASSET_KEY, {
    ...request,
    variationDescriptor: variationDescriptor ?? undefined,
  });
  const rtt = createRegisteredRttSubject("interior-corner", {
    variationDescriptor: variationDescriptor ?? undefined,
  });
  if (!rtt) {
    disposeRegisteredSceneAsset(INTERIOR_CORNER_ASSET_KEY, observer);
    throw new Error("Expected a registered Interior Corner RTT subject");
  }
  return { observer, rtt };
};

const disposeRegisteredPair = (observer: THREE.Group, rtt: THREE.Group) => {
  disposeRegisteredSceneAsset(INTERIOR_CORNER_ASSET_KEY, observer);
  disposeRegisteredRttSubject("interior-corner", rtt);
};

const findPreviewDirectionalLight = (group: THREE.Group): THREE.DirectionalLight | undefined => {
  const matches: THREE.DirectionalLight[] = [];
  group.traverse((object) => {
    if (object instanceof THREE.DirectionalLight && object.name === PREVIEW_LIGHT_NAME) {
      matches.push(object);
    }
  });
  expect(matches, `${group.name} must own one ${PREVIEW_LIGHT_NAME}`).toHaveLength(1);
  return matches[0];
};

const previewLightSignature = (light: THREE.DirectionalLight) => ({
  type: light.type,
  name: light.name,
  color: light.color.getHexString(),
  intensity: light.intensity,
  position: light.position.toArray(),
  castShadow: light.castShadow,
  target: {
    type: light.target.type,
    name: light.target.name,
    position: light.target.position.toArray(),
  },
});

const expectPreviewLightAbsent = (group: THREE.Group) => {
  expect(group.getObjectByName(PREVIEW_LIGHT_NAME)).toBeUndefined();
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Interior Corner preview lighting ownership", () => {
  it("creates equivalent, independent daylight lights and targets for registered Observer and RTT subjects", () => {
    vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", "true");
    const { observer, rtt } = createRegisteredPair();
    const observerScene = new THREE.Scene();
    const rttScene = new THREE.Scene();
    let observerLightDispose: ReturnType<typeof vi.spyOn> | undefined;
    let rttLightDispose: ReturnType<typeof vi.spyOn> | undefined;

    try {
      observerScene.add(observer);
      rttScene.add(rtt);

      const observerLight = findPreviewDirectionalLight(observer);
      const rttLight = findPreviewDirectionalLight(rtt);
      if (!observerLight || !rttLight) throw new Error("Expected both registered preview lights");

      expect(observer).not.toBe(rtt);
      expect(observerLight).not.toBe(rttLight);
      expect(observerLight.target).not.toBe(rttLight.target);
      expect(observerLight.parent).toBe(observer);
      expect(observerLight.target.parent).toBe(observer);
      expect(rttLight.parent).toBe(rtt);
      expect(rttLight.target.parent).toBe(rtt);
      expect(observerLight.castShadow).toBe(false);
      expect(rttLight.castShadow).toBe(false);
      expect(previewLightSignature(observerLight)).toEqual(previewLightSignature(rttLight));

      const rttInitialIntensity = rttLight.intensity;
      const rttInitialTargetX = rttLight.target.position.x;
      observerLight.intensity += 0.25;
      observerLight.target.position.x += 0.5;
      expect(rttLight.intensity).toBe(rttInitialIntensity);
      expect(rttLight.target.position.x).toBe(rttInitialTargetX);

      observerLightDispose = vi.spyOn(observerLight, "dispose");
      rttLightDispose = vi.spyOn(rttLight, "dispose");
    } finally {
      observerScene.remove(observer);
      rttScene.remove(rtt);
      disposeRegisteredPair(observer, rtt);
    }

    expect(observer.parent).toBeNull();
    expect(rtt.parent).toBeNull();
    expect(observerLightDispose).toHaveBeenCalledOnce();
    expect(rttLightDispose).toHaveBeenCalledOnce();
  });

  it("keeps the preview light out of flag-off and retained seeded subjects", () => {
    vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", "false");
    const flagOff = createRegisteredPair();
    try {
      expectPreviewLightAbsent(flagOff.observer);
      expectPreviewLightAbsent(flagOff.rtt);
    } finally {
      disposeRegisteredPair(flagOff.observer, flagOff.rtt);
    }

    vi.stubEnv("VITE_INTERIOR_CORNER_BLOCKOUT", "true");
    for (const schemaVersion of [1, 2]) {
      const descriptor = resolveSceneVariationDescriptor(
        interiorCornerScene,
        createSceneVariantIdentity("interior-corner", 284719, schemaVersion),
      );
      if (!descriptor) throw new Error(`Expected retained schema-v${schemaVersion} descriptor`);

      const historical = createRegisteredPair(descriptor);
      try {
        expectPreviewLightAbsent(historical.observer);
        expectPreviewLightAbsent(historical.rtt);
      } finally {
        disposeRegisteredPair(historical.observer, historical.rtt);
      }
    }
  });
});
