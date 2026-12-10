import { useLayoutEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { deriveOpticsState } from "../../../core/optics/deriveOpticsState";
import { GroundGlassRTT } from "../../../render/GroundGlassRTT";
import type { GroundGlassSceneProfile } from "../../../render/groundGlassSceneProfiles";
import { toWorld } from "../../../render/rttUtils";
import { architectureRiseScene } from "../../../scenes/definitions/architecture-rise";
import type { ApertureValue } from "../../../types/camera";
import { resolveFixture, throughputCamera, throughputFixture, throughputRegion, type RasterFixtureId } from "./fixtures";
import { measureRegion, resolveRegion, type Provenance, type Region } from "./measurement";
import { constructFixture, rasterSize } from "./scene";
import type { RendererIdentity } from "./manifest";

import { F06CaptureGate } from "./f06Identity";
import { observeF06Resolution } from "./f06Resolution";
import { pilotRegions } from "./pilotRegions";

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

function validateAreaSurfaces(mounted: ReturnType<typeof constructFixture>, regions: readonly Region[], width: number, height: number) {
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  return regions.filter(({ id }) => id.startsWith("pilot-")).map((region) => {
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
    if (!valid) throw new Error(`Pilot ROI crosses a fixture surface: ${region.id}`);
    return { roiId: region.id, meshIndex: mounted.scene.children.indexOf(mesh), points: hits.length };
  });
}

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

  let drawSequence = 0;
  let generation: string | undefined;
  window.captureLightingFixture = (id, preset = "baseline", pilot) => {
    const config = resolveFixture(id, preset);
    const mounted = constructFixture(config);
    const size = pilot === "double" ? [960, 720] as const : rasterSize;
    if (renderer.domElement.width !== size[0] || renderer.domElement.height !== size[1]) {
      renderer.setSize(size[0], size[1]);
    }
    const regions = pilot ? pilotRegions(id as RasterFixtureId, mounted.regions) : mounted.regions;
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
      renderer.render(mounted.scene, mounted.camera);
      const during = { ...renderer.info.memory };
      mounted.light.shadow.map?.addEventListener("dispose", () => { shadowDisposals++; });
      gl.readPixels(0, 0, size[0], size[1], gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      if (gl.getError() !== gl.NO_ERROR) throw new Error("WebGL fixture readback failed");
      const image = {
        subjectId: id, width: size[0], height: size[1],
        origin: "bottom-left", rgba: Float32Array.from(pixels, (value) => value / 255),
        provenance: screenSignal,
      } as const;
      return {
        during, draw: { ...renderer.info.render },
        results: regions.map((roi) => ({ id: roi.id, stats: measureRegion(image, roi) })),
        pilot: pilot ? {
          generation: generation ??= crypto.randomUUID(), drawSequence: ++drawSequence,
          size, canvasPng: renderer.domElement.toDataURL("image/png"),
          device: describeWebGlDevice(gl),
          surfaces: validateAreaSurfaces(mounted, regions, size[0], size[1]),
        } : undefined,
      };
    }
    try {
      frame = render();
    } finally {
      mounted.dispose();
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

function MountedThroughput({ pilot, aperture, ordinal }: { pilot: boolean; aperture: ApertureValue; ordinal: number }) {
  const [gate] = useState(() => new F06CaptureGate({ channelId: "default", generationId: crypto.randomUUID() }));
  const { generationId } = gate.generation;
  const request = useMemo(() => ({
    channelId: "default", requestId: `${generationId}:request:${ordinal}:f${aperture}`, sceneId: architectureRiseScene.id,
  }), [generationId, ordinal, aperture]);
  const camera = throughputCamera(aperture);
  useLayoutEffect(() => {
    if (!pilot) return;
    gate.accept(request);
    window.armF06Capture = (generation, id) => {
      if (!gate.arm(generation, id)) return false;
      delete window.rq1b0ThroughputFrame;
      return true;
    };
    return () => {
      gate.accept(undefined);
      delete window.armF06Capture;
      delete host.dataset.pilotReady;
      delete host.dataset.pilotGeneration;
      delete window.rq1b0ThroughputFrame;
    };
  }, [gate, pilot, request]);

  return <GroundGlassRTT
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
    rendererGeneration={pilot ? gate.generation : undefined}
    acceptedRequestIdentity={pilot ? request : undefined}
    onRendererMounted={pilot ? (generation, api) => gate.rendererMounted(generation, api) : undefined}
    onAdapterDisposed={pilot ? (generation, outcome) => {
      host.dataset.pilotDisposedGeneration = generation.generationId;
      host.dataset.pilotDisposalOutcome = outcome;
    } : undefined}
    onRuntimeObservation={pilot ? observation => gate.observe(observation) : undefined}
    onFrameResult={pilot ? result => {
      const accepted = gate.finish(result);
      if (!accepted || result.status !== "completed") return;
      host.dataset.pilotGeneration = generationId;
      host.dataset.pilotReady = request.requestId;
      if (!accepted.capture) return;
      const canvas = host.querySelector("canvas");
      const gl = canvas?.getContext("webgl2");
      if (!canvas || !gl || gl.isContextLost()) return;
      const { sample } = accepted;
      window.rq1b0ThroughputFrame = {
        ...sample, frameId: result.frameId, requestId: result.request.requestId,
        generationId: result.generation.generationId, aperture,
        resolutionProvenance: observeF06Resolution(canvas, sample.target, sample.rendererPixelRatio),
        canvasPng: canvas.toDataURL("image/png"), device: describeWebGlDevice(gl),
      };
    } : undefined}
    onRuntimeInfoChange={pilot ? undefined : (_channel, info) => {
      host.dataset.gain = String(info?.groundGlassIlluminanceGain ?? "");
      host.dataset.target = info ? [info.internalWidthPx, info.internalHeightPx].join("x") : "";
    }}
  />;
}

export function ThroughputHarness() {
  const pilot = new URLSearchParams(location.search).get("rq1b0") === "1";
  const [transaction, setTransaction] = useState<{ aperture: ApertureValue; ordinal: number }>({ aperture: 11, ordinal: 1 });
  const [mounted, setMounted] = useState(true);
  const accept = (aperture: ApertureValue) => setTransaction(previous => ({ aperture, ordinal: previous.ordinal + 1 }));
  return <>
    <button onClick={() => setMounted(!mounted)}>{mounted ? "Unmount target" : "Mount target"}</button>
    <label>Aperture
      <select value={transaction.aperture} onChange={(event) => {
        const option = throughputFixture.apertures.find((value) => value === Number(event.currentTarget.value));
        if (option !== undefined) accept(option);
      }}>
        {throughputFixture.apertures.map((value) => <option key={value} value={value}>f/{value}</option>)}
      </select>
    </label>
    {pilot && <button disabled={!mounted} onClick={() => accept(transaction.aperture)}>Repeat request</button>}
    <div style={{ width: 500, height: 400 }}>
      {mounted && <MountedThroughput pilot={pilot} {...transaction} />}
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

async function measureRasterPng(encoded: string, id: string, regions: readonly Region[]) {
  const image = await decodeCapture(encoded);
  return regions.map((roi) => ({
    id: roi.id,
    stats: measureRegion({ ...image, subjectId: id, origin: "top-left", provenance: screenSignal }, roi),
  }));
}

async function measureThroughputCapture(encoded: string, acquisition = "Chromium PNG screenshot decoded into an sRGB Canvas2D buffer") {
  const image = await decodeCapture(encoded);
  const { width, height } = image;
  const stats = measureRegion({
    ...image,
    subjectId: throughputFixture.id, origin: "top-left",
    provenance: {
      surface: "ground-glass", orientation: "raw", domain: "display-referred", encoding: "srgb",
      units: "relative-display", calibration: "none", stage: "processed-ground-glass-canvas",
      transforms: ["DOF composite", "relative illuminance and coverage", "standard final-target blit", "browser sRGB capture"],
      acquisition,
      limitations: ["Display output contains aperture and presentation effects"],
    },
  }, throughputRegion);
  return { stats, width, height };
}

declare global {
  interface Window {
    measureLightingThroughput: typeof measureThroughputCapture;
    measureLightingRasterPng: typeof measureRasterPng;
    armF06Capture?: (generationId: string, requestId: string) => boolean;
    rq1b0ThroughputFrame?: {
      runtimeOwnerId: string; runtimeRequestId: string; runtimeGenerationId: string; runtimeSampledAtMs: number;
      rendererPixelRatio: number; resolutionProvenance: ReturnType<typeof observeF06Resolution>;
      frameId: string; requestId: string; generationId: string; resourceGeneration: number; aperture: ApertureValue;
      canvasPng: string; target: [number, number]; gain: number; device: string;
    };
    captureLightingFixture: (id: string, preset?: string, pilot?: "baseline" | "double") => {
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
      pilot?: {
        generation: string; drawSequence: number; size: readonly [number, number]; canvasPng: string; device: string;
        surfaces: { roiId: string; meshIndex: number; points: number }[];
      };
    };
  }
}

if (new URLSearchParams(location.search).get("fixture") === throughputFixture.id) {
  window.measureLightingThroughput = measureThroughputCapture;
  createRoot(host).render(<ThroughputHarness />);
} else {
  window.measureLightingRasterPng = measureRasterPng;
  mountRasterHarness();
}
