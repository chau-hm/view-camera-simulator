import * as THREE from "three";
import {
  groundGlassApertureGatherFragmentShader,
  groundGlassPhysicalCocFragmentShader,
  groundGlassVertexShader,
} from "../../../render/groundGlassDofShaderSources";
import {
  bindGroundGlassDofStateToCocMaterial,
  bindGroundGlassDofStateToGatherMaterial,
  synchronizeGroundGlassDofClipRange,
} from "../../../render/groundGlassShaderBindings";
import type { GroundGlassDofRenderState } from "../../../render/groundGlassDofRenderState";

const WIDTH = 512;
const HEIGHT = 384;
const GL_FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE = 0x8211;
const GL_FRAMEBUFFER_ATTACHMENT_RED_SIZE = 0x8212;
const GL_FRAMEBUFFER_ATTACHMENT_GREEN_SIZE = 0x8213;
const GL_FRAMEBUFFER_ATTACHMENT_BLUE_SIZE = 0x8214;
const GL_FRAMEBUFFER_ATTACHMENT_ALPHA_SIZE = 0x8215;
const GL_FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE = 0x8216;
const GL_UNSIGNED_NORMALIZED = 0x8c17;
const NEAR_M = 0.01;
const POLICY_KEY = new URLSearchParams(window.location.search).get("policy");
if (POLICY_KEY !== "legacy" && POLICY_KEY !== "extended") {
  throw new Error("A2 clear-edge fixture requires a declared clip policy");
}
const POLICY_ID = POLICY_KEY === "legacy" ? "legacy-0.01-13.53m" : "extended-0.01-18m";
const FAR_M = POLICY_KEY === "legacy" ? 13.53 : 18;
const FILM_WIDTH_MM = 169.33333333333334;
const FILM_HEIGHT_MM = 127;
const FOCAL_LENGTH_MM = 150;
const FOCUS_DISTANCE_MM = 400;
const F_NUMBER = 2.8;
const IMAGE_DISTANCE_MM = FOCAL_LENGTH_MM * FOCUS_DISTANCE_MM /
  (FOCUS_DISTANCE_MM - FOCAL_LENGTH_MM);
const PLANE_CENTER_X_MM = 33.333;
const PLANE_WIDTH_MM = 200;
const PLANE_HEIGHT_MM = 120;
const PLANE_DISTANCE_MM = 410;
const SAMPLE_COUNT = 32;
const MAX_COC_RADIUS_PX = 16;
const COC_STORAGE_MAX_MM = 12;
const FOOTPRINT_STORAGE_MAX_MM = 6;

type Variant = "candidate" | "fault" | "restored";
type DepthProbe = Readonly<{ pixelX: number; pixelY: number; rgba: readonly number[] }>;

declare global {
  interface Window {
    __a2ClearDepthProof?: Readonly<{
      policy: Readonly<{
        id: string;
        nearM: number;
        farM: number;
        camera: Readonly<{
          nearM: number;
          farM: number;
          fovDeg: number;
          aspect: number;
          projectionMatrixElements: readonly number[];
          inverseProjectionMatrixElements: readonly number[];
          worldMatrixElements: readonly number[];
        }>;
        shaderClipUniforms: Readonly<{
          coc: Readonly<{ nearM: number; farM: number }>;
          gather: Readonly<Record<Variant, Readonly<{ nearM: number; farM: number }>>>;
        }>;
      }>;
      cocReconstructionUniforms: Readonly<{
        inverseProjectionMatrixElements: readonly number[];
        cameraMatrixWorldElements: readonly number[];
      }>;
      depthAttachment: Readonly<{
        format: string;
        bits: number;
        witness: string;
        configuredType: string;
        objectType: string;
      }>;
      cocAttachment: Readonly<{
        format: string;
        componentType: string;
        redBits: number;
        greenBits: number;
        blueBits: number;
        alphaBits: number;
        witness: string;
        objectType: string;
      }>;
      renderer: Readonly<{
        backend: string;
        name: string;
        version: string;
        shadingLanguageVersion: string;
        browserUserAgent: string;
      }>;
      gatherUniforms: Readonly<Record<Variant, Readonly<{
        sampleCount: number;
        maximumCoCRadiusPx: number;
        cocStorageMaxMm: number;
        footprintStorageMaxMm: number;
        renderWidth: number;
        renderHeight: number;
      }>>>;
      fixture: Readonly<{
        widthPx: number;
        heightPx: number;
        filmWidthMm: number;
        filmHeightMm: number;
        focalLengthMm: number;
        focusDistanceMm: number;
        fNumber: number;
        imageDistanceMm: number;
        planeCenterXMm: number;
        planeWidthMm: number;
        planeHeightMm: number;
        planeDistanceMm: number;
        projectedEdgesPx: Readonly<{ left: number; right: number; bottom: number; top: number }>;
        cocStorageMaxMm: number;
        footprintStorageMaxMm: number;
        maximumGatherRadiusPx: number;
        sampleCount: number;
        clearValue: number;
        depthProbeEncoding: string;
        faultSetting: string;
        sourceFilter: string;
      }>;
      depthSamples: Readonly<Record<"clearEdge" | "clearInterior" | "finiteInterior", DepthProbe>>;
      sourcePixels: Uint8Array;
      cocPixels: Uint8Array;
      finalPixelsByVariant: Readonly<Record<Variant, Uint8Array>>;
    }>;
  }
}

const canvas = document.getElementById("gpu-source") as HTMLCanvasElement | null;
const measurements = document.getElementById("measurements");
if (!canvas || !measurements) throw new Error("A2 clear-edge fixture canvas is missing");

const requireSingleAnchor = (source: string, anchor: string): void => {
  const first = source.indexOf(anchor);
  if (first < 0 || first !== source.lastIndexOf(anchor)) {
    throw new Error("A2 clear-edge fixture could not isolate the declared far-depth fault");
  }
};

const farDepthOrderingAnchor = "sampleSignedCocMm < -0.00001 || sampleUmm < centerUmm - toleranceMm";
requireSingleAnchor(groundGlassApertureGatherFragmentShader, farDepthOrderingAnchor);
const faultGatherShader = groundGlassApertureGatherFragmentShader.replace(
  farDepthOrderingAnchor,
  "sampleSignedCocMm < -0.00001",
);

const makeSourceTarget = (): THREE.WebGLRenderTarget => {
  const target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: true,
    stencilBuffer: false,
  });
  target.texture.colorSpace = THREE.NoColorSpace;
  target.texture.generateMipmaps = false;
  const depthTexture = new THREE.DepthTexture(WIDTH, HEIGHT, THREE.UnsignedShortType);
  depthTexture.format = THREE.DepthFormat;
  depthTexture.type = THREE.UnsignedShortType;
  depthTexture.minFilter = THREE.NearestFilter;
  depthTexture.magFilter = THREE.NearestFilter;
  target.depthTexture = depthTexture;
  return target;
};

const makeColorTarget = (): THREE.WebGLRenderTarget => {
  const target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });
  target.texture.colorSpace = THREE.NoColorSpace;
  target.texture.generateMipmaps = false;
  return target;
};

const sourceTarget = makeSourceTarget();
const cocTarget = makeColorTarget();
const finalTargets: Record<Variant, THREE.WebGLRenderTarget> = {
  candidate: makeColorTarget(),
  fault: makeColorTarget(),
  restored: makeColorTarget(),
};
const farTargets: Record<Variant, THREE.WebGLRenderTarget> = {
  candidate: makeColorTarget(),
  fault: makeColorTarget(),
  restored: makeColorTarget(),
};
const nearTargets: Record<Variant, THREE.WebGLRenderTarget> = {
  candidate: makeColorTarget(),
  fault: makeColorTarget(),
  restored: makeColorTarget(),
};

const colorMaterial = new THREE.ShaderMaterial({
  vertexShader: `
    varying vec2 vUv;
    void main(){
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    precision highp float;
    varying vec2 vUv;
    void main(){
      float stripe = step(0.5, fract(vUv.x * 24.0));
      vec3 darkBlue = vec3(0.015, 0.055, 0.82);
      vec3 lightCyan = vec3(0.015, 0.72, 0.66);
      gl_FragColor = vec4(mix(darkBlue, lightCyan, stripe), 1.0);
    }
  `,
  side: THREE.DoubleSide,
  depthTest: true,
  depthWrite: true,
  toneMapped: false,
});

const sourceScene = new THREE.Scene();
const planeGeometry = new THREE.PlaneGeometry(PLANE_WIDTH_MM / 1000, PLANE_HEIGHT_MM / 1000);
const plane = new THREE.Mesh(planeGeometry, colorMaterial);
plane.position.set(PLANE_CENTER_X_MM / 1000, 0, PLANE_DISTANCE_MM / 1000);
sourceScene.add(plane);

const fovDeg = 2 * Math.atan(FILM_HEIGHT_MM / (2 * IMAGE_DISTANCE_MM)) * 180 / Math.PI;
const camera = new THREE.PerspectiveCamera(fovDeg, WIDTH / HEIGHT, NEAR_M, FAR_M);
camera.position.set(0, 0, 0);
camera.lookAt(0, 0, 1);
camera.updateProjectionMatrix();
camera.updateMatrixWorld(true);

const makeDofState = (): GroundGlassDofRenderState => ({
  model: "parallel-thin-lens",
  camera: {
    inverseProjectionMatrixElements: Array.from(camera.projectionMatrixInverse.elements),
    worldMatrixElements: Array.from(camera.matrixWorld.elements),
  },
  lens: {
    centerWorldM: { x: 0, y: 0, z: 0 },
    planeNormal: { x: 0, y: 0, z: 1 },
    planeBasisX: { x: 1, y: 0, z: 0 },
    planeBasisY: { x: 0, y: 1, z: 0 },
  },
  film: {
    planePointWorldM: { x: 0, y: 0, z: -IMAGE_DISTANCE_MM / 1000 },
    planeNormal: { x: 0, y: 0, z: 1 },
    planeBasisX: { x: 1, y: 0, z: 0 },
    planeBasisY: { x: 0, y: 1, z: 0 },
    widthMm: FILM_WIDTH_MM,
    heightMm: FILM_HEIGHT_MM,
    sampledWidthMm: FILM_WIDTH_MM,
    sampledHeightMm: FILM_HEIGHT_MM,
  },
  focus: { plane: null, nearPlane: null, farPlane: null },
  optics: {
    imageDistanceMm: IMAGE_DISTANCE_MM,
    focalLengthMm: FOCAL_LENGTH_MM,
    apertureFNumber: F_NUMBER,
    acceptableCoCDiameterMm: 0.1,
  },
  render: {
    widthPx: WIDTH,
    heightPx: HEIGHT,
    maximumBlurRadiusPx: MAX_COC_RADIUS_PX,
    displayWidthPx: WIDTH,
  },
  physicalCoC: {
    boundaryDiameterPx: 0.1 * WIDTH / FILM_WIDTH_MM,
    boundaryRadiusPx: 0.05 * WIDTH / FILM_WIDTH_MM,
    visibleBoundaryRadiusPx: 0.05 * WIDTH / FILM_WIDTH_MM,
  },
});

const createDofUniforms = (): Record<string, THREE.IUniform> => ({
  near: { value: NEAR_M },
  far: { value: FAR_M },
  imageDistanceMm: { value: IMAGE_DISTANCE_MM },
  focalLengthMm: { value: FOCAL_LENGTH_MM },
  fNumber: { value: F_NUMBER },
  renderWidth: { value: WIDTH },
  renderHeight: { value: HEIGHT },
  useRaw: { value: 0 },
  dofMode: { value: 0 },
  lensCenterWorld: { value: new THREE.Vector3() },
  lensPlaneNormal: { value: new THREE.Vector3(0, 0, 1) },
  lensPlaneBasisX: { value: new THREE.Vector3(1, 0, 0) },
  lensPlaneBasisY: { value: new THREE.Vector3(0, 1, 0) },
  filmPlanePoint: { value: new THREE.Vector3(0, 0, -IMAGE_DISTANCE_MM / 1000) },
  filmPlaneNormal: { value: new THREE.Vector3(0, 0, 1) },
  filmPlaneBasisX: { value: new THREE.Vector3(1, 0, 0) },
  filmPlaneBasisY: { value: new THREE.Vector3(0, 1, 0) },
  focusPlanePoint: { value: new THREE.Vector3() },
  focusPlaneNormal: { value: new THREE.Vector3(0, 0, 1) },
  nearPlanePoint: { value: new THREE.Vector3() },
  nearPlaneNormal: { value: new THREE.Vector3(0, 0, 1) },
  farPlanePoint: { value: new THREE.Vector3() },
  farPlaneNormal: { value: new THREE.Vector3(0, 0, 1) },
  hasFiniteFar: { value: 0 },
  inverseProjectionMatrix: { value: camera.projectionMatrixInverse.clone() },
  cameraMatrixWorld: { value: camera.matrixWorld.clone() },
  maximumCoCRadiusPx: { value: MAX_COC_RADIUS_PX },
  circleOfConfusionMm: { value: 0.1 },
  sampledFilmWidthMm: { value: FILM_WIDTH_MM },
  sampledFilmHeightMm: { value: FILM_HEIGHT_MM },
  cocStorageEncoded: { value: 1 },
  cocStorageMaxMm: { value: COC_STORAGE_MAX_MM },
  footprintStorageMaxMm: { value: FOOTPRINT_STORAGE_MAX_MM },
  sampleCount: { value: SAMPLE_COUNT },
  gatherLayer: { value: 0 },
});

const cocMaterial = new THREE.ShaderMaterial({
  vertexShader: groundGlassVertexShader,
  fragmentShader: groundGlassPhysicalCocFragmentShader,
  uniforms: { ...createDofUniforms(), tDepth: { value: sourceTarget.depthTexture } },
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const makeGatherMaterial = (fragmentShader: string): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  vertexShader: groundGlassVertexShader,
  fragmentShader,
  uniforms: {
    ...createDofUniforms(),
    tColor: { value: sourceTarget.texture },
    tDepth: { value: sourceTarget.depthTexture },
    tCoC: { value: cocTarget.texture },
  },
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const gatherMaterials: Record<Variant, THREE.ShaderMaterial> = {
  candidate: makeGatherMaterial(groundGlassApertureGatherFragmentShader),
  fault: makeGatherMaterial(faultGatherShader),
  restored: makeGatherMaterial(groundGlassApertureGatherFragmentShader),
};

const compositeMaterial = new THREE.ShaderMaterial({
  vertexShader: groundGlassVertexShader,
  fragmentShader: `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D tFar;
    uniform sampler2D tNear;
    void main(){
      vec4 farLayer = texture2D(tFar, vUv);
      vec4 nearLayer = texture2D(tNear, vUv);
      gl_FragColor = vec4(mix(farLayer.rgb, nearLayer.rgb, clamp(nearLayer.a, 0.0, 1.0)), 1.0);
    }
  `,
  uniforms: { tFar: { value: null }, tNear: { value: null } },
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const quadGeometry = new THREE.PlaneGeometry(2, 2);
const quad = new THREE.Mesh(quadGeometry, cocMaterial);
quad.frustumCulled = false;
const quadScene = new THREE.Scene();
quadScene.add(quad);
const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
quadCamera.position.z = 0.5;
quadCamera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  alpha: false,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(1);
renderer.setSize(WIDTH, HEIGHT, false);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 0);
if (!renderer.capabilities.isWebGL2) throw new Error("A2 clear-edge fixture requires actual WebGL2");

const draw = (target: THREE.WebGLRenderTarget, material: THREE.ShaderMaterial): void => {
  quad.material = material;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear(true, true, true);
  renderer.render(quadScene, quadCamera);
};

const readPixels = (target: THREE.WebGLRenderTarget): Uint8Array => {
  const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
  renderer.readRenderTargetPixels(target, 0, 0, WIDTH, HEIGHT, pixels);
  return pixels;
};

const makeDepthProbe = (): Readonly<{
  target: THREE.WebGLRenderTarget;
  material: THREE.ShaderMaterial;
}> => {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: false,
    stencilBuffer: false,
  });
  target.texture.colorSpace = THREE.NoColorSpace;
  const material = new THREE.ShaderMaterial({
    vertexShader: groundGlassVertexShader,
    fragmentShader: `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D tDepth;
      uniform vec2 depthProbeUv;
      void main(){
        float depth = texture2D(tDepth, depthProbeUv).r;
        if(depth >= 0.9999999){ gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
        float packed = floor(depth * 16777216.0);
        float highByte = floor(packed / 65536.0);
        float remaining = packed - highByte * 65536.0;
        float middleByte = floor(remaining / 256.0);
        float lowByte = remaining - middleByte * 256.0;
        gl_FragColor = vec4(vec3(highByte, middleByte, lowByte) / 255.0, 1.0);
      }
    `,
    uniforms: {
      tDepth: { value: sourceTarget.depthTexture },
      depthProbeUv: { value: new THREE.Vector2() },
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  return { target, material };
};

const state = makeDofState();
bindGroundGlassDofStateToCocMaterial(cocMaterial, state);
synchronizeGroundGlassDofClipRange([cocMaterial], NEAR_M, FAR_M);
cocMaterial.uniforms.tDepth.value = sourceTarget.depthTexture;

renderer.setRenderTarget(sourceTarget);
renderer.setClearColor(0x000000, 0);
renderer.clear(true, true, true);
renderer.render(sourceScene, camera);

const gl = renderer.getContext() as WebGL2RenderingContext;
renderer.setRenderTarget(sourceTarget);
const depthBits = gl.getFramebufferAttachmentParameter(
  gl.FRAMEBUFFER,
  gl.DEPTH_ATTACHMENT,
  GL_FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE,
);
const depthObjectType = gl.getFramebufferAttachmentParameter(
  gl.FRAMEBUFFER,
  gl.DEPTH_ATTACHMENT,
  gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE,
);
renderer.setRenderTarget(null);

const depthProbe = makeDepthProbe();
const readDepthProbe = (pixelX: number, pixelY: number): DepthProbe => {
  depthProbe.material.uniforms.depthProbeUv.value.set((pixelX + 0.5) / WIDTH, (pixelY + 0.5) / HEIGHT);
  draw(depthProbe.target, depthProbe.material);
  const rgba = new Uint8Array(4);
  renderer.readRenderTargetPixels(depthProbe.target, 0, 0, 1, 1, rgba);
  return { pixelX, pixelY, rgba: Array.from(rgba) };
};

const depthSamples = {
  clearEdge: readDepthProbe(19, 192),
  clearInterior: readDepthProbe(256, 50),
  finiteInterior: readDepthProbe(256, 192),
} as const;
depthProbe.material.dispose();
depthProbe.target.dispose();
renderer.setRenderTarget(null);

draw(cocTarget, cocMaterial);
renderer.setRenderTarget(cocTarget);
const cocComponentType = gl.getFramebufferAttachmentParameter(
  gl.FRAMEBUFFER,
  gl.COLOR_ATTACHMENT0,
  GL_FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE,
);
const cocChannelBits = {
  red: gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, GL_FRAMEBUFFER_ATTACHMENT_RED_SIZE),
  green: gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, GL_FRAMEBUFFER_ATTACHMENT_GREEN_SIZE),
  blue: gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, GL_FRAMEBUFFER_ATTACHMENT_BLUE_SIZE),
  alpha: gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, GL_FRAMEBUFFER_ATTACHMENT_ALPHA_SIZE),
};
const cocObjectType = gl.getFramebufferAttachmentParameter(
  gl.FRAMEBUFFER,
  gl.COLOR_ATTACHMENT0,
  gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE,
);
renderer.setRenderTarget(null);
const cocPixels = readPixels(cocTarget);
const finalPixelsByVariant = {} as Record<Variant, Uint8Array>;
for (const variant of ["candidate", "fault", "restored"] as const) {
  const gatherMaterial = gatherMaterials[variant];
  bindGroundGlassDofStateToGatherMaterial(gatherMaterial, state);
  synchronizeGroundGlassDofClipRange([gatherMaterial], NEAR_M, FAR_M);
  gatherMaterial.uniforms.tColor.value = sourceTarget.texture;
  gatherMaterial.uniforms.tDepth.value = sourceTarget.depthTexture;
  gatherMaterial.uniforms.tCoC.value = cocTarget.texture;
  gatherMaterial.uniforms.sampleCount.value = SAMPLE_COUNT;
  gatherMaterial.uniforms.maximumCoCRadiusPx.value = MAX_COC_RADIUS_PX;
  gatherMaterial.uniforms.renderWidth.value = WIDTH;
  gatherMaterial.uniforms.renderHeight.value = HEIGHT;
  gatherMaterial.uniforms.cocStorageEncoded.value = 1;
  gatherMaterial.uniforms.cocStorageMaxMm.value = COC_STORAGE_MAX_MM;
  gatherMaterial.uniforms.footprintStorageMaxMm.value = FOOTPRINT_STORAGE_MAX_MM;
  gatherMaterial.uniforms.gatherLayer.value = 0;
  draw(farTargets[variant], gatherMaterial);
  gatherMaterial.uniforms.gatherLayer.value = 1;
  draw(nearTargets[variant], gatherMaterial);
  compositeMaterial.uniforms.tFar.value = farTargets[variant].texture;
  compositeMaterial.uniforms.tNear.value = nearTargets[variant].texture;
  draw(finalTargets[variant], compositeMaterial);
  finalPixelsByVariant[variant] = readPixels(finalTargets[variant]);
}

const projectPixel = (point: THREE.Vector3): readonly [number, number] => {
  const ndc = point.clone().project(camera);
  return [(ndc.x * 0.5 + 0.5) * WIDTH, (ndc.y * 0.5 + 0.5) * HEIGHT];
};
const [projectedLeft, projectedBottom] = projectPixel(new THREE.Vector3(
  (PLANE_CENTER_X_MM + PLANE_WIDTH_MM / 2) / 1000,
  -PLANE_HEIGHT_MM / 2 / 1000,
  PLANE_DISTANCE_MM / 1000,
));
const [projectedRight, projectedTop] = projectPixel(new THREE.Vector3(
  (PLANE_CENTER_X_MM - PLANE_WIDTH_MM / 2) / 1000,
  PLANE_HEIGHT_MM / 2 / 1000,
  PLANE_DISTANCE_MM / 1000,
));

const clipUniform = (material: THREE.ShaderMaterial) => ({
  nearM: Number(material.uniforms.near.value),
  farM: Number(material.uniforms.far.value),
});
const matrixUniformElements = (material: THREE.ShaderMaterial, name: string): number[] => {
  const value: unknown = material.uniforms[name]?.value;
  if (!(value instanceof THREE.Matrix4)) throw new Error(`A2 clear-edge ${name} uniform is not a Matrix4`);
  return Array.from(value.elements);
};
const proof = {
  policy: {
    id: POLICY_ID,
    nearM: NEAR_M,
    farM: FAR_M,
    camera: {
      nearM: camera.near,
      farM: camera.far,
      fovDeg: camera.fov,
      aspect: camera.aspect,
      projectionMatrixElements: Array.from(camera.projectionMatrix.elements),
      inverseProjectionMatrixElements: Array.from(camera.projectionMatrixInverse.elements),
      worldMatrixElements: Array.from(camera.matrixWorld.elements),
    },
    shaderClipUniforms: {
      coc: clipUniform(cocMaterial),
      gather: {
        candidate: clipUniform(gatherMaterials.candidate),
        fault: clipUniform(gatherMaterials.fault),
        restored: clipUniform(gatherMaterials.restored),
      },
    },
  },
  cocReconstructionUniforms: {
    inverseProjectionMatrixElements: matrixUniformElements(cocMaterial, "inverseProjectionMatrix"),
    cameraMatrixWorldElements: matrixUniformElements(cocMaterial, "cameraMatrixWorld"),
  },
  depthAttachment: {
    format: depthBits === 16 ? "DEPTH_COMPONENT16" : "unsupported-depth-format",
    bits: depthBits,
    witness: "FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE",
    configuredType: sourceTarget.depthTexture?.type === THREE.UnsignedShortType
      ? "THREE.UnsignedShortType"
      : "unsupported",
    objectType: depthObjectType === gl.TEXTURE ? "TEXTURE" : String(depthObjectType),
  },
  cocAttachment: {
    format: cocChannelBits.red === 8 && cocChannelBits.green === 8 && cocChannelBits.blue === 8 && cocChannelBits.alpha === 8
      ? "RGBA8"
      : "unsupported-coc-format",
    componentType: cocComponentType === GL_UNSIGNED_NORMALIZED ? "UNSIGNED_NORMALIZED" : String(cocComponentType),
    redBits: cocChannelBits.red,
    greenBits: cocChannelBits.green,
    blueBits: cocChannelBits.blue,
    alphaBits: cocChannelBits.alpha,
    witness: "FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE_AND_CHANNEL_SIZES",
    objectType: cocObjectType === gl.TEXTURE ? "TEXTURE" : String(cocObjectType),
  },
  renderer: {
    backend: renderer.capabilities.isWebGL2 ? "webgl2" : "webgl1",
    name: gl.getParameter(gl.RENDERER),
    version: gl.getParameter(gl.VERSION),
    shadingLanguageVersion: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
    browserUserAgent: window.navigator.userAgent,
  },
  gatherUniforms: Object.fromEntries(
    Object.entries(gatherMaterials).map(([variant, material]) => [variant, {
      sampleCount: Number(material.uniforms.sampleCount.value),
      maximumCoCRadiusPx: Number(material.uniforms.maximumCoCRadiusPx.value),
      cocStorageMaxMm: Number(material.uniforms.cocStorageMaxMm.value),
      footprintStorageMaxMm: Number(material.uniforms.footprintStorageMaxMm.value),
      renderWidth: Number(material.uniforms.renderWidth.value),
      renderHeight: Number(material.uniforms.renderHeight.value),
    }]),
  ) as Record<Variant, {
    sampleCount: number;
    maximumCoCRadiusPx: number;
    cocStorageMaxMm: number;
    footprintStorageMaxMm: number;
    renderWidth: number;
    renderHeight: number;
  }>,
  fixture: {
    widthPx: WIDTH,
    heightPx: HEIGHT,
    filmWidthMm: FILM_WIDTH_MM,
    filmHeightMm: FILM_HEIGHT_MM,
    focalLengthMm: FOCAL_LENGTH_MM,
    focusDistanceMm: FOCUS_DISTANCE_MM,
    fNumber: F_NUMBER,
    imageDistanceMm: IMAGE_DISTANCE_MM,
    planeCenterXMm: PLANE_CENTER_X_MM,
    planeWidthMm: PLANE_WIDTH_MM,
    planeHeightMm: PLANE_HEIGHT_MM,
    planeDistanceMm: PLANE_DISTANCE_MM,
    projectedEdgesPx: {
      left: projectedLeft,
      right: projectedRight,
      bottom: projectedBottom,
      top: projectedTop,
    },
    cocStorageMaxMm: COC_STORAGE_MAX_MM,
    footprintStorageMaxMm: FOOTPRINT_STORAGE_MAX_MM,
    maximumGatherRadiusPx: MAX_COC_RADIUS_PX,
    sampleCount: SAMPLE_COUNT,
    clearValue: 1,
    depthProbeEncoding: "clear-red-marker;otherwise-rgb24-big-endian-floor",
    faultSetting: "remove-far-sample-nearer-than-center-depth-rejection",
    sourceFilter: sourceTarget.texture.minFilter === THREE.NearestFilter &&
      sourceTarget.texture.magFilter === THREE.NearestFilter
      ? "THREE.NearestFilter"
      : "unsupported-source-filter",
  },
  depthSamples,
  sourcePixels: readPixels(sourceTarget),
  cocPixels,
  finalPixelsByVariant,
} as const;

window.__a2ClearDepthProof = proof;
measurements.textContent = JSON.stringify({
  policy: proof.policy,
  depthAttachment: proof.depthAttachment,
  renderer: proof.renderer,
  fixture: proof.fixture,
  depthSamples: proof.depthSamples,
}, null, 2);
document.body.dataset.proofReady = "true";

const dispose = (): void => {
  planeGeometry.dispose();
  colorMaterial.dispose();
  cocMaterial.dispose();
  compositeMaterial.dispose();
  Object.values(gatherMaterials).forEach((material) => material.dispose());
  sourceTarget.dispose();
  cocTarget.dispose();
  Object.values(finalTargets).forEach((target) => target.dispose());
  Object.values(farTargets).forEach((target) => target.dispose());
  Object.values(nearTargets).forEach((target) => target.dispose());
  renderer.dispose();
};
window.addEventListener("pagehide", dispose, { once: true });
