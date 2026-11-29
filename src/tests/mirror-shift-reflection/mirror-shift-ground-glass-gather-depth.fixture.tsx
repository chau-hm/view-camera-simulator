import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import type { CameraState } from "../../types/camera";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";
import { mirrorShiftScene } from "../../scenes/definitions/mirror-shift";
import { mirrorShiftGeometry } from "../../scenes/mirrorShiftGeometry";
import { decodeGroundGlassSignedCoC } from "../../render/groundGlassCocTarget";
import { GroundGlassRTT, type GroundGlassDevelopmentProbeFrame } from "../../render/GroundGlassRTT";
import { vecToWorld } from "../../render/rttUtils";

const WIDTH = 512;
const HEIGHT = 410;
const FOCAL_LENGTH_MM = 300 as const;
const APERTURE = 1.4 as const;
const FOCUS_DISTANCE_MM = 5500 as const;
const CHANNEL = "mirror-shift-ground-glass-gather-depth-reference";
const requestedTone = new URLSearchParams(window.location.search).get("neighborTone");
const TEST_TONE = requestedTone === "control" || requestedTone === "mixed-control" ? requestedTone : "base";
const GENERATION = Object.freeze({ generationId: `${CHANNEL}:generation:${TEST_TONE}`, channelId: "default" });
const REQUEST = Object.freeze({ requestId: `${CHANNEL}:request:${TEST_TONE}`, channelId: "default", sceneId: mirrorShiftScene.id });
const MIRROR_Z_M = vecToWorld(mirrorShiftGeometry.mirror.plane.point)[2];

// The f/1.4 setting deliberately widens this development-only fixture beyond
// the public ApertureValue options so the same-sign gather footprints overlap.
const cameraState = {
  ...DEFAULT_CAMERA_STATE,
  ...mirrorShiftScene.cameraPreset,
  focalLengthMm: FOCAL_LENGTH_MM,
  focusDistanceMm: FOCUS_DISTANCE_MM,
  aperture: APERTURE,
  activeSceneId: mirrorShiftScene.id,
  activeTaskId: null,
  mode: "free" as const,
  focusMode: "finite" as const,
} as unknown as CameraState;
const optics = deriveOpticsState(cameraState, mirrorShiftScene);

type Rgba = readonly [number, number, number, number];
type LayerId = "far-background" | "far-foreground" | "near-foreground" | "near-background" | "mixed-neighbor";
type LayerSample = Readonly<{
  id: LayerId;
  mesh: string;
  worldCenterM: readonly [number, number, number];
  captureNdc: readonly [number, number, number];
  capturePixel: Readonly<{ x: number; yBottom: number }>;
  groundGlassPixel: Readonly<{ x: number; yBottom: number }>;
  capturedRadiance: Rgba;
  sceneRadiance: Rgba;
  reflectedDepth01: number;
  primaryDepth01: number;
  primaryViewDepthM: number;
  apparentDepthM: number;
  reflectedDepthReconstructionErrorM: number;
  signedCocMm: number;
  farGatherRadiance: Rgba;
  nearGatherRadiance: Rgba;
  compositeRadiance: Rgba;
  compositePixel: Readonly<{ x: number; yBottom: number }>;
}>;
type DirectForegroundSample = Readonly<{
  mesh: string;
  worldCenterM: readonly [number, number, number];
  pixel: Readonly<{ x: number; yBottom: number }>;
  compositePixel: Readonly<{ x: number; yBottom: number }>;
  sceneRadiance: Rgba;
  primaryDepth01: number;
  primaryViewDepthM: number;
  reconstructedPointErrorM: number;
  signedCocMm: number;
  farGatherRadiance: Rgba;
  nearGatherRadiance: Rgba;
  compositeRadiance: Rgba;
}>;
type Proof = Readonly<{
  tone: "base" | "control" | "mixed-control";
  sceneId: string;
  optics: Readonly<{ focalLengthMm: number; apertureFNumber: number; focusDistanceMm: number }>;
  projection: Readonly<{ width: number; height: number; reflectedWidth: number; reflectedHeight: number }>;
  groundGlassIlluminanceGain: number;
  pairs: Readonly<{
    sameSignFarDepths: readonly [number, number];
    sameSignNearDepths: readonly [number, number];
  }>;
  samples: readonly LayerSample[];
  directForeground: DirectForegroundSample;
  mixedBoundary: { foreground: DirectForegroundSample; neighbor: LayerSample };
}>;

declare global {
  interface Window {
    __mirrorShiftGroundGlassGatherDepthProof?: Proof;
  }
}

type DepthReader = Readonly<{
  sample: (texture: THREE.DepthTexture, u: number, v: number) => number;
  dispose: () => void;
}>;

const createDepthReader = (renderer: THREE.WebGLRenderer): DepthReader => {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    format: THREE.RGBAFormat,
    type: THREE.FloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });
  target.texture.colorSpace = THREE.NoColorSpace;
  target.texture.generateMipmaps = false;
  const material = new THREE.ShaderMaterial({
    uniforms: { tDepth: { value: null as THREE.DepthTexture | null }, sampleUv: { value: new THREE.Vector2() } },
    vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }",
    fragmentShader: "precision highp float; uniform sampler2D tDepth; uniform vec2 sampleUv; void main(){ float d=texture2D(tDepth,sampleUv).r; gl_FragColor=vec4(d,0.0,0.0,1.0); }",
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    sample: (texture, u, v) => {
      const previousTarget = renderer.getRenderTarget();
      const previousViewport = renderer.getViewport(new THREE.Vector4());
      const previousScissor = renderer.getScissor(new THREE.Vector4());
      const previousScissorTest = renderer.getScissorTest();
      const previousAutoClear = renderer.autoClear;
      const previousToneMapping = renderer.toneMapping;
      const previousOutputColorSpace = renderer.outputColorSpace;
      try {
        material.uniforms.tDepth.value = texture;
        material.uniforms.sampleUv.value.set(u, v);
        renderer.setRenderTarget(target);
        renderer.setViewport(0, 0, 1, 1);
        renderer.setScissorTest(false);
        renderer.autoClear = false;
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
        renderer.render(scene, camera);
        const value = new Float32Array(4);
        renderer.readRenderTargetPixels(target, 0, 0, 1, 1, value);
        return value[0];
      } finally {
        renderer.setRenderTarget(previousTarget);
        renderer.setViewport(previousViewport);
        renderer.setScissor(previousScissor);
        renderer.setScissorTest(previousScissorTest);
        renderer.autoClear = previousAutoClear;
        renderer.toneMapping = previousToneMapping;
        renderer.outputColorSpace = previousOutputColorSpace;
      }
    },
    dispose: () => {
      scene.remove(quad);
      quad.geometry.dispose();
      material.dispose();
      target.dispose();
    },
  };
};

const panels: Array<{ id: LayerId; mesh: THREE.Mesh }> = [];
let mountedScene: THREE.Scene | null = null;
let depthReader: DepthReader | null = null;
let directForegroundMesh: THREE.Mesh | null = null;
let mixedForegroundMesh: THREE.Mesh | null = null;
let proofCompleted = false;

const disposeFixtureMeshes = () => {
  for (const mesh of [directForegroundMesh, mixedForegroundMesh, ...panels.map((panel) => panel.mesh)]) {
    if (!mesh) continue;
    mesh.removeFromParent();
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }
  panels.length = 0;
  directForegroundMesh = null;
  mixedForegroundMesh = null;
};

const recolorForControl = (id: LayerId, color: string): string =>
  TEST_TONE === (id === "mixed-neighbor" ? "mixed-control" : "control") ? "#2864ff" : color;

const createPanel = (id: LayerId, zM: number, targetNdcX: number, targetNdcY: number, widthMm: number, heightMm: number, color: string) => {
  // For this test-only 300 mm lens, 120 mm film window, the nominal centered
  // projection is NDC x=5*x/d and y=6.25*y/d. Readback reports actual NDC.
  const distanceM = 2 * MIRROR_Z_M - zM;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(widthMm / 1000, heightMm / 1000),
    new THREE.MeshBasicMaterial({ color: recolorForControl(id, color), side: THREE.DoubleSide, toneMapped: false }),
  );
  mesh.name = `mirror-shift-gather-reference-${id}`;
  mesh.position.set(
    targetNdcX * distanceM / 5,
    targetNdcY * distanceM / 6.25,
    zM,
  );
  mesh.userData.testFixtureOnly = true;
  mesh.frustumCulled = false;
  panels.push({ id, mesh });
  return mesh;
};

const prepareScene = (scene: THREE.Scene, renderer: THREE.WebGLRenderer): (() => void) => {
  const subject = scene.getObjectByName("mirror-shift-subject");
  if (!(subject instanceof THREE.Group)) throw new Error("The registered Mirror Shift subject is missing");
  disposeFixtureMeshes();
  subject.add(
    createPanel("far-background", 0.9, -0.30, -0.20, 12, 500, "#2864ff"),
    createPanel("far-foreground", 1.3, -0.274, -0.20, 12, 500, "#ff4b35"),
    // At the 1024 × 820 High raster the first near proposal lands (+3, +7)
    // texels from the center. The farther tile sits at that proposal and its
    // independently focused footprint covers the center.
    createPanel("near-foreground", 3.72, 0.26894, 0.21707, 4, 4, "#ffe52f"),
    createPanel("near-background", 3.94, 0.2748, 0.20, 4, 4, "#2864ff"),
    // The capture reverses primary X. Place this tap at (+3,+7) source texels
    // relative to the direct tile, the first High-quality near proposal.
    createPanel("mixed-neighbor", 4.02, -0.505859375, 0.44707317, 5, 5, "#ffe52f"),
  );
  directForegroundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.02, 0.02),
    new THREE.MeshBasicMaterial({ color: "#ff38d3", side: THREE.DoubleSide, toneMapped: false }),
  );
  directForegroundMesh.name = "mirror-shift-gather-reference-direct-foreground";
  directForegroundMesh.position.set(-0.5, -0.4, 3.9);
  directForegroundMesh.userData.testFixtureOnly = true;
  directForegroundMesh.frustumCulled = false;
  // 30 mm in front of the mirror: strictly closer, but within the ordinary
  // near-depth tolerance (~63 mm here). Only the mixed guard rejects the tap.
  mixedForegroundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.004, 0.004),
    new THREE.MeshBasicMaterial({ color: "#ff38d3", side: THREE.DoubleSide, toneMapped: false }),
  );
  mixedForegroundMesh.name = "mirror-shift-gather-reference-mixed-foreground";
  mixedForegroundMesh.position.set(-0.50 * 4.17 / 5, 0.43 * 4.17 / 6.25, 4.17);
  subject.add(directForegroundMesh, mixedForegroundMesh);
  scene.updateMatrixWorld(true);
  depthReader?.dispose();
  depthReader = createDepthReader(renderer);
  mountedScene = scene;
  return () => {
    depthReader?.dispose();
    depthReader = null;
    disposeFixtureMeshes();
    mountedScene = null;
  };
};

const pixelForNdc = (ndc: THREE.Vector3, width: number, height: number) => ({
  x: Math.max(0, Math.min(width - 1, Math.floor((ndc.x * 0.5 + 0.5) * width))),
  yBottom: Math.max(0, Math.min(height - 1, Math.floor((ndc.y * 0.5 + 0.5) * height))),
});

const readRgba = (renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, x: number, y: number): Rgba => {
  if (target.texture.type === THREE.HalfFloatType) {
    const pixel = new Uint16Array(4);
    renderer.readRenderTargetPixels(target, x, y, 1, 1, pixel);
    return [
      THREE.DataUtils.fromHalfFloat(pixel[0]),
      THREE.DataUtils.fromHalfFloat(pixel[1]),
      THREE.DataUtils.fromHalfFloat(pixel[2]),
      THREE.DataUtils.fromHalfFloat(pixel[3]),
    ];
  }
  if (target.texture.type === THREE.FloatType) {
    const pixel = new Float32Array(4);
    renderer.readRenderTargetPixels(target, x, y, 1, 1, pixel);
    return [pixel[0], pixel[1], pixel[2], pixel[3]];
  }
  const pixel = new Uint8Array(4);
  renderer.readRenderTargetPixels(target, x, y, 1, 1, pixel);
  return [pixel[0] / 255, pixel[1] / 255, pixel[2] / 255, pixel[3] / 255];
};

const reconstructWorldPoint = (
  camera: THREE.PerspectiveCamera,
  x: number,
  yBottom: number,
  width: number,
  height: number,
  depth01: number,
): THREE.Vector3 => {
  const point = new THREE.Vector4(
    ((x + 0.5) / width) * 2 - 1,
    ((yBottom + 0.5) / height) * 2 - 1,
    depth01 * 2 - 1,
    1,
  ).applyMatrix4(camera.projectionMatrixInverse);
  point.divideScalar(point.w).applyMatrix4(camera.matrixWorld);
  return new THREE.Vector3(point.x, point.y, point.z);
};

const fail = (error: unknown): void => {
  if (proofCompleted) return;
  proofCompleted = true;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  document.body.setAttribute("data-proof-error", message);
  document.querySelector("#measurements")!.textContent = message;
};

const readFrameSamples = (
  frame: GroundGlassDevelopmentProbeFrame,
  camera: THREE.PerspectiveCamera,
): LayerSample[] => {
  const capture = frame.mirrorShiftReflection;
  if (!mountedScene || !depthReader || !capture?.target.depthTexture || !frame.depthTexture) {
    throw new Error("The actual Mirror Shift scene, reflected depth, and primary depth must be mounted");
  }
  const samples: LayerSample[] = [];
  for (const { id, mesh } of panels) {
    mesh.updateWorldMatrix(true, false);
    const center = mesh.getWorldPosition(new THREE.Vector3());
    const captureNdc = center.clone().project(capture.camera);
    if (captureNdc.z < -1 || captureNdc.z > 1 || Math.abs(captureNdc.x) >= 0.98 || Math.abs(captureNdc.y) >= 0.98) {
      throw new Error(`${id} panel center falls outside the actual reflected capture`);
    }
    const capturePixel = pixelForNdc(captureNdc, capture.target.width, capture.target.height);
    const groundGlassPixel = {
      x: capture.target.width - 1 - capturePixel.x,
      yBottom: capturePixel.yBottom,
    };
    const compositePixel = {
      x: frame.targets.composite.width - 1 - groundGlassPixel.x,
      yBottom: frame.targets.composite.height - 1 - groundGlassPixel.yBottom,
    };
    const reflectedDepth01 = depthReader.sample(
      capture.target.depthTexture,
      (capturePixel.x + 0.5) / capture.target.width,
      (capturePixel.yBottom + 0.5) / capture.target.height,
    );
    const primaryDepth01 = depthReader.sample(
      frame.depthTexture,
      (groundGlassPixel.x + 0.5) / frame.targets.scene.width,
      (groundGlassPixel.yBottom + 0.5) / frame.targets.scene.height,
    );
    const reflectedPoint = reconstructWorldPoint(
      capture.camera,
      capturePixel.x,
      capturePixel.yBottom,
      capture.target.width,
      capture.target.height,
      reflectedDepth01,
    );
    const sourceRadiance = readRgba(frame.renderer, capture.target, capturePixel.x, capturePixel.yBottom);
    const sceneRadiance = readRgba(frame.renderer, frame.targets.scene, groundGlassPixel.x, groundGlassPixel.yBottom);
    const cocValue = readRgba(frame.renderer, frame.cocTarget, groundGlassPixel.x, groundGlassPixel.yBottom)[0];
    samples.push({
      id,
      mesh: mesh.name,
      worldCenterM: [center.x, center.y, center.z],
      captureNdc: [captureNdc.x, captureNdc.y, captureNdc.z],
      capturePixel,
      groundGlassPixel,
      capturedRadiance: sourceRadiance,
      sceneRadiance,
      reflectedDepth01,
      primaryDepth01,
      primaryViewDepthM: -reconstructWorldPoint(
        camera, groundGlassPixel.x, groundGlassPixel.yBottom, frame.targets.scene.width, frame.targets.scene.height, primaryDepth01,
      ).applyMatrix4(camera.matrixWorldInverse).z,
      apparentDepthM: reflectedPoint.distanceTo(capture.camera.getWorldPosition(new THREE.Vector3())),
      reflectedDepthReconstructionErrorM: reflectedPoint.distanceTo(center),
      signedCocMm: decodeGroundGlassSignedCoC(cocValue, frame.cocStorageFormat, frame.cocStorageMaxMm),
      farGatherRadiance: readRgba(frame.renderer, frame.targets.far, groundGlassPixel.x, groundGlassPixel.yBottom),
      nearGatherRadiance: readRgba(frame.renderer, frame.targets.near, groundGlassPixel.x, groundGlassPixel.yBottom),
      compositeRadiance: readRgba(frame.renderer, frame.targets.composite, compositePixel.x, compositePixel.yBottom),
      compositePixel,
    });
  }
  return samples;
};

const readDirectForeground = (
  frame: GroundGlassDevelopmentProbeFrame,
  camera: THREE.PerspectiveCamera,
  mesh: THREE.Mesh | null,
): DirectForegroundSample => {
  if (!mesh || !frame.depthTexture) throw new Error("The direct foreground sample is not mounted");
  mesh.updateWorldMatrix(true, false);
  const center = mesh.getWorldPosition(new THREE.Vector3());
  const ndc = center.clone().project(camera);
  if (ndc.z < -1 || ndc.z > 1 || Math.abs(ndc.x) >= 0.98 || Math.abs(ndc.y) >= 0.98) {
    throw new Error("The direct foreground fixture is outside the primary Ground Glass frustum");
  }
  const pixel = pixelForNdc(ndc, frame.targets.scene.width, frame.targets.scene.height);
  const compositePixel = {
    x: frame.targets.composite.width - 1 - pixel.x,
    yBottom: frame.targets.composite.height - 1 - pixel.yBottom,
  };
  const primaryDepth01 = depthReader!.sample(
    frame.depthTexture,
    (pixel.x + 0.5) / frame.targets.scene.width,
    (pixel.yBottom + 0.5) / frame.targets.scene.height,
  );
  const reconstructed = reconstructWorldPoint(
    camera,
    pixel.x,
    pixel.yBottom,
    frame.targets.scene.width,
    frame.targets.scene.height,
    primaryDepth01,
  );
  const cocValue = readRgba(frame.renderer, frame.cocTarget, pixel.x, pixel.yBottom)[0];
  return {
    mesh: mesh.name,
    worldCenterM: [center.x, center.y, center.z],
    pixel,
    compositePixel,
    sceneRadiance: readRgba(frame.renderer, frame.targets.scene, pixel.x, pixel.yBottom),
    primaryDepth01,
    reconstructedPointErrorM: reconstructed.distanceTo(center),
    primaryViewDepthM: -reconstructed.applyMatrix4(camera.matrixWorldInverse).z,
    signedCocMm: decodeGroundGlassSignedCoC(cocValue, frame.cocStorageFormat, frame.cocStorageMaxMm),
    farGatherRadiance: readRgba(frame.renderer, frame.targets.far, pixel.x, pixel.yBottom),
    nearGatherRadiance: readRgba(frame.renderer, frame.targets.near, pixel.x, pixel.yBottom),
    compositeRadiance: readRgba(frame.renderer, frame.targets.composite, compositePixel.x, compositePixel.yBottom),
  };
};

const handleProbeFrame = (frame: GroundGlassDevelopmentProbeFrame): void => {
  if (proofCompleted) return;
  try {
    const camera = new THREE.PerspectiveCamera();
    camera.near = frame.camera.near;
    camera.far = frame.camera.far;
    camera.projectionMatrix.fromArray([...frame.camera.projectionMatrix]);
    camera.projectionMatrixInverse.fromArray([...frame.camera.projectionMatrixInverse]);
    camera.matrixWorld.fromArray([...frame.camera.matrixWorld]);
    camera.matrixWorldInverse.fromArray([...frame.camera.matrixWorldInverse]);
    camera.matrixAutoUpdate = false;
    const samples = readFrameSamples(frame, camera);
    const mixedNeighbor = samples.find((sample) => sample.id === "mixed-neighbor");
    if (!mixedNeighbor) throw new Error("The reflected mixed-boundary tap is missing");
    const capture = frame.mirrorShiftReflection;
    if (!capture) throw new Error("The actual Mirror Shift reflection capture is missing");
    const proof: Proof = {
      tone: TEST_TONE,
      sceneId: mirrorShiftScene.id,
      optics: { focalLengthMm: FOCAL_LENGTH_MM, apertureFNumber: APERTURE, focusDistanceMm: FOCUS_DISTANCE_MM },
      projection: {
        width: frame.targets.scene.width,
        height: frame.targets.scene.height,
        reflectedWidth: capture.target.width,
        reflectedHeight: capture.target.height,
      },
      groundGlassIlluminanceGain: frame.physical.relativeIlluminanceGain,
      pairs: {
        sameSignFarDepths: samples.filter((sample) => sample.id.startsWith("far-")).map((sample) => sample.apparentDepthM) as [number, number],
        sameSignNearDepths: samples.filter((sample) => sample.id.startsWith("near-")).map((sample) => sample.apparentDepthM) as [number, number],
      },
      samples: samples.filter((sample) => sample.id !== "mixed-neighbor"),
      directForeground: readDirectForeground(frame, camera, directForegroundMesh),
      mixedBoundary: {
        foreground: readDirectForeground(frame, camera, mixedForegroundMesh),
        neighbor: mixedNeighbor,
      },
    };
    window.__mirrorShiftGroundGlassGatherDepthProof = proof;
    document.body.setAttribute("data-proof-ready", "true");
    document.querySelector("#measurements")!.textContent = JSON.stringify(proof, null, 2);
    proofCompleted = true;
  } catch (error) {
    fail(error);
  }
};

const rootElement = document.getElementById("ground-glass");
if (!rootElement) throw new Error("Mirror Shift gather depth fixture root is missing");
createRoot(rootElement).render(
  <GroundGlassRTT
    opticsState={optics}
    focalLengthMm={FOCAL_LENGTH_MM}
    scene={mirrorShiftScene}
    widthPx={WIDTH}
    heightPx={HEIGHT}
    aperture={APERTURE}
    previewMode="raw"
    renderQuality="high"
    channel="default"
    rendererGeneration={GENERATION}
    acceptedRequestIdentity={REQUEST}
    developmentHdrColor
    developmentPrepareScene={prepareScene}
    developmentProbeFrame={handleProbeFrame}
  />,
);
