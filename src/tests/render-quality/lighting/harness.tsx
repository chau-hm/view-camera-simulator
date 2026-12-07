import { useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { deriveOpticsState } from "../../../core/optics/deriveOpticsState";
import { GroundGlassRTT } from "../../../render/GroundGlassRTT";
import type { GroundGlassSceneProfile } from "../../../render/groundGlassSceneProfiles";
import { toWorld } from "../../../render/rttUtils";
import { architectureRiseScene } from "../../../scenes/definitions/architecture-rise";
import type { ApertureValue } from "../../../types/camera";
import { resolveFixture, throughputCamera, throughputFixture, throughputRegion } from "./fixtures";
import { measureRegion, type Provenance } from "./measurement";
import { constructFixture, rasterSize } from "./scene";
import type { RendererIdentity } from "./manifest";

const host = document.querySelector<HTMLElement>("#fixture")!;
const screenSignal = {
  domain: "display-referred", encoding: "srgb", units: "relative-display", calibration: "none",
  surface: "fixture-webgl", orientation: "camera-upright", stage: "default-framebuffer",
  transforms: ["tone mapping disabled", "linear-sRGB to sRGB", "RGBA8"],
  acquisition: "synchronous readPixels after explicit render", limitations: ["Quantized display output"],
} as const satisfies Provenance;

function mountRasterHarness() {
  const renderer = new THREE.WebGLRenderer({ alpha: false, antialias: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(...rasterSize);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.append(renderer.domElement);
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) throw new Error("Fixture requires WebGL2");

  window.captureLightingFixture = (id, preset = "baseline") => {
    const config = resolveFixture(id, preset);
    const mounted = constructFixture(config);
    const before = { ...renderer.info.memory };
    const pixels = new Uint8Array(rasterSize[0] * rasterSize[1] * 4);
    let frame: ReturnType<typeof render>;
    let geometryDisposals = 0;
    let materialDisposals = 0;
    let shadowDisposals = 0;
    mounted.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.addEventListener("dispose", () => { geometryDisposals++; });
        object.material.addEventListener("dispose", () => { materialDisposals++; });
      }
    });
    function render() {
      renderer.render(mounted.scene, mounted.camera);
      const during = { ...renderer.info.memory };
      mounted.light.shadow.map?.addEventListener("dispose", () => { shadowDisposals++; });
      gl.readPixels(0, 0, ...rasterSize, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      if (gl.getError() !== gl.NO_ERROR) throw new Error("WebGL fixture readback failed");
      const image = {
        subjectId: id, width: rasterSize[0], height: rasterSize[1],
        origin: "bottom-left", rgba: Float32Array.from(pixels, (value) => value / 255),
        provenance: screenSignal,
      } as const;
      return {
        during, draw: { ...renderer.info.render },
        results: mounted.regions.map((roi) => ({ id: roi.id, stats: measureRegion(image, roi) })),
      };
    }
    try {
      frame = render();
    } finally {
      mounted.dispose();
    }
    return {
      ...frame, config, regions: mounted.regions, before, after: { ...renderer.info.memory },
      geometryDisposals, materialDisposals, shadowDisposals,
      backend: { implementation: "webgl-renderer", api: "webgl2", fallback: "none", revision: THREE.REVISION },
    };
  };
  window.addEventListener("pagehide", () => renderer.dispose(), { once: true });
}

const halfMm = throughputFixture.sizeMm / 2;
const depthMm = throughputFixture.targetDepthMm;
const profile: GroundGlassSceneProfile = {
  renderSanityIdentity: throughputFixture.id,
  resolveRenderBounds: () => ({
    min: { x: -halfMm, y: -halfMm, z: depthMm - 1 },
    max: { x: halfMm, y: halfMm, z: depthMm + 1 },
  }),
  configureRttShadowParticipation: () => {},
  mountSubject(scene) {
    const group = new THREE.Group();
    const geometry = new THREE.PlaneGeometry(toWorld(throughputFixture.sizeMm), toWorld(throughputFixture.sizeMm));
    const material = new THREE.MeshLambertMaterial({ color: throughputFixture.color });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotateY(Math.PI);
    mesh.position.z = toWorld(depthMm);
    group.name = throughputFixture.id;
    group.add(mesh);
    scene.add(group);
    function witness() {
      host.dataset.subjectDisposals = String(Number(host.dataset.subjectDisposals ?? 0) + 1);
    }
    geometry.addEventListener("dispose", witness);
    material.addEventListener("dispose", witness);
    return {
      group,
      dispose() {
        scene.remove(group);
        geometry.dispose();
        material.dispose();
      },
    };
  },
};

export function ThroughputHarness() {
  const [aperture, setAperture] = useState<ApertureValue>(11);
  const [mounted, setMounted] = useState(true);
  const camera = throughputCamera(aperture);
  return <>
    <button onClick={() => setMounted(!mounted)}>{mounted ? "Unmount target" : "Mount target"}</button>
    <label>Aperture
      <select value={aperture} onChange={(event) => {
        const option = throughputFixture.apertures.find((value) => value === Number(event.currentTarget.value));
        if (option !== undefined) setAperture(option);
      }}>
        {throughputFixture.apertures.map((value) => <option key={value} value={value}>f/{value}</option>)}
      </select>
    </label>
    <div style={{ width: 500, height: 400 }}>
      {mounted && <GroundGlassRTT
        scene={architectureRiseScene}
        opticsState={deriveOpticsState(camera, architectureRiseScene)}
        focalLengthMm={camera.focalLengthMm}
        widthPx={500}
        heightPx={400}
        aperture={aperture}
        previewMode="raw"
        renderQuality="standard"
        channel="default"
        developmentSceneProfileOverride={profile}
        onRuntimeInfoChange={(_channel, info) => {
          host.dataset.gain = String(info?.groundGlassIlluminanceGain ?? "");
          host.dataset.target = info ? [info.internalWidthPx, info.internalHeightPx].join("x") : "";
        }}
      />}
    </div>
  </>;
}

async function measureThroughputCapture(encoded: string) {
  const image = new Image();
  image.src = `data:image/png;base64,${encoded}`;
  await image.decode();
  const decoder = document.createElement("canvas");
  decoder.width = image.naturalWidth;
  decoder.height = image.naturalHeight;
  const context = decoder.getContext("2d", { colorSpace: "srgb" })!;
  context.drawImage(image, 0, 0);
  const { width, height } = decoder;
  const { data } = context.getImageData(0, 0, width, height);
  const stats = measureRegion({
    width, height, rgba: Float32Array.from(data, (value) => value / 255),
    subjectId: throughputFixture.id, origin: "top-left",
    provenance: {
      surface: "ground-glass", orientation: "raw", domain: "display-referred", encoding: "srgb",
      units: "relative-display", calibration: "none", stage: "processed-ground-glass-canvas",
      transforms: ["DOF composite", "relative illuminance and coverage", "standard final-target blit", "browser sRGB capture"],
      acquisition: "Chromium PNG screenshot decoded into an sRGB Canvas2D buffer",
      limitations: ["Display output contains aperture and presentation effects"],
    },
  }, throughputRegion);
  return { stats, width, height };
}

declare global {
  interface Window {
    measureLightingThroughput: typeof measureThroughputCapture;
    captureLightingFixture: (id: string, preset?: string) => {
      results: { id: string; stats: ReturnType<typeof measureRegion> }[];
      before: THREE.WebGLInfo["memory"];
      during: THREE.WebGLInfo["memory"];
      after: THREE.WebGLInfo["memory"];
      draw: THREE.WebGLInfo["render"];
      config: ReturnType<typeof resolveFixture>;
      regions: ReturnType<typeof constructFixture>["regions"];
      geometryDisposals: number;
      materialDisposals: number;
      shadowDisposals: number;
      backend: RendererIdentity;
    };
  }
}

if (new URLSearchParams(location.search).get("fixture") === throughputFixture.id) {
  window.measureLightingThroughput = measureThroughputCapture;
  createRoot(host).render(<ThroughputHarness />);
} else {
  mountRasterHarness();
}
