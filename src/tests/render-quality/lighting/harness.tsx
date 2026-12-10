import { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { deriveOpticsState } from "../../../core/optics/deriveOpticsState";
import { GroundGlassRTT, type GroundGlassDevelopmentProbeFrame } from "../../../render/GroundGlassRTT";
import type { GroundGlassSceneProfile } from "../../../render/groundGlassSceneProfiles";
import { toWorld } from "../../../render/rttUtils";
import { architectureRiseScene } from "../../../scenes/definitions/architecture-rise";
import type { ApertureValue } from "../../../types/camera";
import { resolveFixture, throughputCamera, throughputFixture, throughputRegion, type RasterFixtureId } from "./fixtures";
import { measureRegion, resolveRegion, type Provenance, type Region } from "./measurement";
import { constructFixture, rasterSize } from "./scene";
import type { RendererIdentity } from "./manifest";

import { baselineRegions } from "./baselineRegions";

const host = document.querySelector<HTMLElement>("#fixture")!;
const screenSignal = {
  domain: "display-referred", encoding: "srgb", units: "relative-display", calibration: "none",
  surface: "fixture-webgl", orientation: "camera-upright", stage: "default-framebuffer",
  transforms: ["tone mapping disabled", "linear-sRGB to sRGB", "RGBA8"],
  acquisition: "synchronous readPixels after explicit render", limitations: ["Quantized display output"],
} as const satisfies Provenance;

function describeWebGlDevice(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  return [renderer, gl.getParameter(gl.VERSION)].join(" | ");
}

function validateFixtureSurfaces(mounted: ReturnType<typeof constructFixture>, regions: readonly Region[], width: number, height: number) {
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  return regions.filter(({ id }) => id.startsWith("area-") || id === "coupon").map((region) => {
    const [left, top, right, bottom] = resolveRegion(region, width, height);
    const xs = [left, Math.floor((left + right - 1) / 2), right - 1];
    const ys = [top, Math.floor((top + bottom - 1) / 2), bottom - 1];
    const hits = ys.flatMap(y => xs.map(x => {
      ndc.set(2 * (x + 0.5) / width - 1, 1 - 2 * (y + 0.5) / height);
      ray.setFromCamera(ndc, mounted.camera);
      return ray.intersectObjects(mounted.scene.children)[0];
    }));
    const mesh = hits[0]?.object;
    const valid = mesh instanceof THREE.Mesh && hits.every(hit => hit?.object === mesh) &&
      (region.subjectId === "direct-illumination-calibration" || region.subjectId === "material-response" ||
        hits.every(hit => Math.abs((hit?.point.y ?? Infinity)) < 1e-5));
    if (!valid) throw new Error(`Baseline ROI crosses a fixture surface: ${region.id}`);
    return { roiId: region.id, meshIndex: mounted.scene.children.indexOf(mesh), points: hits.length };
  });
}

const linearSignal = {
  ...screenSignal, domain: "scene-linear-relative", encoding: "linear-srgb",
  units: "relative-scene", stage: "fixture-linear-rgba32f",
  transforms: ["Three.js material and lighting evaluation", "NoToneMapping", "linear float attachment"],
  acquisition: "WebGL2 RGBA/FLOAT from complete color framebuffer",
  limitations: ["Uncalibrated renderer values", "No optical or display transforms"],
} as const satisfies Provenance;

function constantEnvironment() {
  const texture = new THREE.DataTexture(
    new Float32Array(16 * 8 * 4).map((_, i) => i % 4 === 3 ? 1 : 0.25),
    16, 8, THREE.RGBAFormat, THREE.FloatType,
  );
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function captureLinear(
  renderer: THREE.WebGLRenderer, gl: WebGL2RenderingContext,
  mounted: ReturnType<typeof constructFixture>, width: number, height: number,
  id: string, regions: readonly Region[], control: boolean,
) {
  if (!gl.getExtension("EXT_color_buffer_float")) return null;
  const target = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.FloatType, colorSpace: THREE.LinearSRGBColorSpace,
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  });
  const rgba = new Float32Array(width * height * 4);
  try {
    renderer.setRenderTarget(target);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
    let knownRgb: number[] | undefined;
    if (control) {
      const scene = new THREE.Scene();
      const geometry = new THREE.PlaneGeometry(2, 2);
      const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 0.375, 0.0625) });
      scene.add(new THREE.Mesh(geometry, material));
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
      camera.position.z = 1;
      try {
        renderer.render(scene, camera);
        const witness = new Float32Array(4);
        renderer.readRenderTargetPixels(target, width >> 1, height >> 1, 1, 1, witness);
        knownRgb = Array.from(witness);
      } finally {
        geometry.dispose();
        material.dispose();
      }
    }
    renderer.render(mounted.scene, mounted.camera);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, rgba);
    if (gl.getError() !== gl.NO_ERROR) throw new Error("Float target readback failed");
    const image = { subjectId: id, width, height, origin: "bottom-left", rgba, provenance: linearSignal } as const;
    return { knownRgb, results: regions.map(roi => ({ id: roi.id, stats: measureRegion(image, roi) })) };
  } finally {
    renderer.setRenderTarget(null);
    target.dispose();
  }
}

type RasterResearch = { double?: boolean; environment?: boolean; presentation?: boolean; timing?: boolean; control?: boolean };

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
  const context = renderer.getContext();
  if (!(context instanceof WebGL2RenderingContext)) throw new Error("Fixture requires WebGL2");
  const gl: WebGL2RenderingContext = context;

  let drawSequence = 0;
  let generation: string | undefined;
  window.captureLightingFixture = (id, preset = "baseline", research) => {
    const config = resolveFixture(id, preset);
    const mounted = constructFixture(config);
    const size = research?.double ? [960, 720] as const : rasterSize;
    if (renderer.domElement.width !== size[0] || renderer.domElement.height !== size[1]) {
      renderer.setSize(size[0], size[1]);
    }
    const regions = research ? baselineRegions(id as RasterFixtureId, mounted.regions) : mounted.regions;
    const environment = research?.environment ? constantEnvironment() : null;
    mounted.scene.environment = environment;
    mounted.scene.environmentIntensity = 1;
    const before = { ...renderer.info.memory };
    const pixels = new Uint8Array(size[0] * size[1] * 4);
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
      const linear = research ? captureLinear(renderer, gl, mounted, size[0], size[1], id, regions, research.control === true) : undefined;
      renderer.toneMapping = research?.presentation ? THREE.ReinhardToneMapping : THREE.NoToneMapping;
      renderer.render(mounted.scene, mounted.camera);
      const cpuSubmitMs: number[] = [];
      if (research?.timing) {
        for (let i = 0; i < 30; i++) {
          const start = performance.now();
          renderer.render(mounted.scene, mounted.camera);
          cpuSubmitMs.push(performance.now() - start);
        }
      }
      const during = { ...renderer.info.memory };
      mounted.light.shadow.map?.addEventListener("dispose", () => { shadowDisposals++; });
      const readStart = performance.now();
      gl.readPixels(0, 0, size[0], size[1], gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const readbackMs = performance.now() - readStart;
      if (gl.getError() !== gl.NO_ERROR) throw new Error("WebGL fixture readback failed");
      const image = {
        subjectId: id, width: size[0], height: size[1],
        origin: "bottom-left", rgba: Float32Array.from(pixels, (value) => value / 255),
        provenance: research?.presentation ? {
          ...screenSignal, transforms: ["Reinhard display tone mapping", "sRGB encoding"],
        } : screenSignal,
      } as const;
      return {
        during, draw: { ...renderer.info.render },
        results: regions.map((roi) => ({ id: roi.id, stats: measureRegion(image, roi) })),
        research: research ? {
          generation: generation ??= crypto.randomUUID(), drawSequence: ++drawSequence,
          size, linear, cpuSubmitMs, readbackMs, canvasPng: renderer.domElement.toDataURL("image/png"),
          device: describeWebGlDevice(gl),
          capabilities: {
            nativeGpuEntryPoint: "gpu" in navigator,
            timerQueryExtension: Boolean(gl.getExtension("EXT_disjoint_timer_query_webgl2")),
            floatColorAttachment: Boolean(gl.getExtension("EXT_color_buffer_float")),
          },
          surfaces: validateFixtureSurfaces(mounted, regions, size[0], size[1]),
        } : undefined,
      };
    }
    try {
      frame = render();
    } finally {
      mounted.dispose();
      environment?.dispose();
      renderer.toneMapping = THREE.NoToneMapping;
    }
    return {
      ...frame, config, regions, before, after: { ...renderer.info.memory },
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

function sampleHdrCenter(frame: GroundGlassDevelopmentProbeFrame) {
  const gl = frame.renderer.getContext();
  const stages = (["scene", "far", "composite"] as const).map(stage => {
    const target = frame.targets[stage];
    const storage = frame.targetStorage[stage];
    if (storage.type !== THREE.HalfFloatType || storage.samples !== 0 || storage.colorSpace !== THREE.NoColorSpace) {
      throw new Error("Expected the development linear half-float target");
    }
    const x = Math.floor(storage.width / 2) - 1;
    const y = Math.floor(storage.height / 2) - 1;
    const previous = frame.renderer.getRenderTarget();
    const buffer = new Uint16Array(16);
    try {
      frame.renderer.setRenderTarget(target);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error("Incomplete development Ground Glass framebuffer");
      }
      frame.renderer.readRenderTargetPixels(target, x, y, 2, 2, buffer);
      if (gl.getError() !== gl.NO_ERROR) throw new Error("Development Ground Glass readback failed");
    } finally {
      frame.renderer.setRenderTarget(previous);
    }
    const rgba = Array.from(buffer, THREE.DataUtils.fromHalfFloat);
    if (rgba.some((value, index) => !Number.isFinite(value) || (index % 4 === 3 && value !== 1))) {
      throw new Error("Invalid HDR center patch");
    }
    return { stage, storage, origin: "bottom-left", bounds: [x, y, x + 2, y + 2], rgba };
  });
  return {
    frameId: frame.frameId, requestId: frame.request.requestId, resourceGeneration: frame.resourceGeneration,
    exposure: frame.displayExposure, gain: frame.physical.relativeIlluminanceGain, camera: frame.camera,
    stages,
  };
}

export function ThroughputHarness() {
  const [generationId] = useState(() => crypto.randomUUID());
  const rendererGeneration = useMemo(() => ({ channelId: "default", generationId }), [generationId]);
  const params = new URLSearchParams(location.search);
  const research = params.get("rq1b") === "1";
  const hdr = research && params.get("hdr") === "1";
  const [aperture, setAperture] = useState<ApertureValue>(11);
  const [exposure, setExposure] = useState(1);
  const hdrProbe = useRef<ReturnType<typeof sampleHdrCenter> | null>(null);
  const changedAt = useRef<number | null>(null);
  const completedLatency = useRef<number | null>(null);
  const [mounted, setMounted] = useState(true);
  const camera = throughputCamera(aperture);
  const requestId = hdr ? `${generationId}:f${aperture}:exposure${exposure}` : `${generationId}:f${aperture}`;
  return <>
    <button onClick={() => setMounted(!mounted)}>{mounted ? "Unmount target" : "Mount target"}</button>
    <label>Aperture
      <select value={aperture} onChange={(event) => {
        const option = throughputFixture.apertures.find((value) => value === Number(event.currentTarget.value));
        if (option === undefined || option === aperture) return;
        changedAt.current = performance.now();
        completedLatency.current = null;
        setAperture(option);
      }}>
        {throughputFixture.apertures.map((value) => <option key={value} value={value}>f/{value}</option>)}
      </select>
    </label>
    {hdr && <label>HDR display exposure
      <select value={exposure} onChange={(event) => setExposure(Number(event.currentTarget.value))}>
        <option value={1}>1</option>
        <option value={2}>2</option>
      </select>
    </label>}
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
        developmentHdrColor={hdr}
        developmentDisplayExposure={hdr ? exposure : undefined}
        developmentProbeFrame={hdr ? frame => {
          if (host.dataset.researchArm === requestId && frame.request.requestId === requestId &&
              frame.generation.generationId === generationId) hdrProbe.current = sampleHdrCenter(frame);
        } : undefined}
        rendererGeneration={research ? rendererGeneration : undefined}
        acceptedRequestIdentity={research ? { channelId: "default", requestId, sceneId: architectureRiseScene.id } : undefined}
        onFrameResult={research ? (result) => {
          if (result.status !== "completed" || result.request.requestId !== requestId ||
              result.generation.generationId !== generationId) return;
          if (completedLatency.current === null && changedAt.current !== null) {
            completedLatency.current = performance.now() - changedAt.current;
          }
          host.dataset.researchReady = requestId;
          if (host.dataset.researchArm !== requestId) return;
          const canvas = host.querySelector("canvas");
          const gl = canvas?.getContext("webgl2");
          if (!canvas || !gl || gl.isContextLost()) return;
          const probe = hdrProbe.current;
          if (hdr && (!probe || probe.frameId !== result.frameId)) return;
          delete host.dataset.researchArm;
          hdrProbe.current = null;
          window.rq1bThroughputFrame = {
            frameId: result.frameId, requestId, generationId,
            resourceGeneration: Number(host.dataset.resourceGeneration),
            aperture,
            canvasPng: canvas.toDataURL("image/png"),
            target: [Number(host.dataset.target?.split("x")[0]), Number(host.dataset.target?.split("x")[1])],
            gain: Number(host.dataset.gain),
            device: describeWebGlDevice(gl),
            completedLatencyMs: completedLatency.current, hdr: probe,
            rendererStats: host.dataset.rendererStats ? JSON.parse(host.dataset.rendererStats) as object : null,
          };
        } : undefined}
        onRuntimeInfoChange={(_channel, info) => {
          if (research) {
            host.dataset.resourceGeneration = String(info?.resourceGeneration ?? "");
            host.dataset.rendererStats = info?.rendererStats ? JSON.stringify(info.rendererStats) : "";
          }
          host.dataset.gain = String(info?.groundGlassIlluminanceGain ?? "");
          host.dataset.target = info ? [info.internalWidthPx, info.internalHeightPx].join("x") : "";
        }}
      />}
    </div>
  </>;
}

async function decodeCapture(encoded: string) {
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
  return { width, height, rgba: Float32Array.from(data, (value) => value / 255) };
}

async function measureRasterPng(encoded: string, id: string, regions: readonly Region[], provenance: Provenance = screenSignal) {
  const image = await decodeCapture(encoded);
  return {
    image: [image.width, image.height] as const,
    results: regions.map(roi => ({
      id: roi.id,
      stats: measureRegion({ ...image, subjectId: id, origin: "top-left", provenance }, roi),
    })),
  };
}

async function measureThroughputCapture(encoded: string, acquisition = "Chromium PNG screenshot decoded into an sRGB Canvas2D buffer", hdr = false) {
  const image = await decodeCapture(encoded);
  const { width, height } = image;
  const stats = measureRegion({
    ...image,
    subjectId: throughputFixture.id, origin: "top-left",
    provenance: {
      surface: "ground-glass", orientation: "raw", domain: "display-referred", encoding: "srgb",
      units: "relative-display", calibration: "none", stage: "processed-ground-glass-canvas",
      transforms: ["DOF composite", "relative illuminance and coverage",
        hdr ? "development HDR exposure, Reinhard tone mapping and sRGB encoding" : "standard final-target blit",
        "browser sRGB capture"],
      acquisition,
      limitations: ["Display output contains aperture and presentation effects"],
    },
  }, throughputRegion);
  const [left, top, right, bottom] = stats.bounds;
  let encodedSum = 0;
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    const index = (y * width + x) * 4;
    encodedSum += (image.rgba[index] + image.rgba[index + 1] + image.rgba[index + 2]) / 3;
  }
  const encodedMean = encodedSum / ((right - left) * (bottom - top));
  return { stats, width, height, encodedMean };
}

declare global {
  interface Window {
    measureLightingThroughput: typeof measureThroughputCapture;
    measureLightingRasterPng: typeof measureRasterPng;
    rq1bThroughputFrame?: {
      frameId: string; requestId: string; generationId: string; resourceGeneration: number; aperture: ApertureValue;
      canvasPng: string; target: [number, number]; gain: number; device: string;
      completedLatencyMs: number | null;
      hdr: ReturnType<typeof sampleHdrCenter> | null;
      rendererStats: object | null;
    };
    captureLightingFixture: (id: string, preset?: string, research?: RasterResearch) => {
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
      research?: {
        generation: string; drawSequence: number; size: readonly [number, number]; canvasPng: string; device: string;
        surfaces: { roiId: string; meshIndex: number; points: number }[];
        linear?: ReturnType<typeof captureLinear>;
        cpuSubmitMs: number[]; readbackMs: number;
        capabilities: { nativeGpuEntryPoint: boolean; timerQueryExtension: boolean; floatColorAttachment: boolean };
      };
    };
  }
}

window.measureLightingRasterPng = measureRasterPng;

if (new URLSearchParams(location.search).get("fixture") === throughputFixture.id) {
  window.measureLightingThroughput = measureThroughputCapture;
  createRoot(host).render(<ThroughputHarness />);
} else {
  mountRasterHarness();
}
