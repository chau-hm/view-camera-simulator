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
import { createGroundGlassCocTarget } from "../../../render/groundGlassCocTarget";

const W = 512, H = 384, FILM_W = 127, FILM_H = 95.25;
const F = 150, N = 4, FOCUS = 400, U = 450, THETA = 6.6 * Math.PI / 180;
const NEAR = 0.01, SAMPLES = 32, MAX_RADIUS = 16, SX = 256, SY = 192;
const ROI = { x0: 224, x1: 288, y: SY };
const CLIPS = {
  legacy: { id: "legacy-0.01-13.53m", far: 13.53 },
  extended: { id: "extended-0.01-18m", far: 18 },
} as const;
type Policy = keyof typeof CLIPS;
type Variant = "candidate" | "excessiveBlur" | "zeroBlur" | "restored";

declare global {
  interface Window {
    __groundGlassA2TiltedResponseProof?: {
      ready: boolean;
      sourcePath: string;
      policyOrder: readonly Policy[];
      policies: Record<Policy, Record<string, unknown>>;
    };
  }
}

const canvas = (id: string): HTMLCanvasElement => {
  const el = document.getElementById(id);
  if (!(el instanceof HTMLCanvasElement)) throw new Error("Missing canvas " + id);
  return el;
};
const sourceCanvas = canvas("source-output");
const candidateCanvas = canvas("candidate-output");
const faultCanvas = canvas("fault-output");
const gpuCanvas = canvas("gpu-source");
const measurements = document.getElementById("measurements");
if (!measurements) throw new Error("Missing measurement output");

const replaceSingle = (source: string, needle: string, replacement: string, label: string): string => {
  const first = source.indexOf(needle);
  if (first < 0 || first !== source.lastIndexOf(needle)) throw new Error("Missing unique " + label + " anchor");
  return source.replace(needle, replacement);
};
const excessiveShader = replaceSingle(
  groundGlassPhysicalCocFragmentShader,
  "    footprint.majorRadiusMm,\n    footprint.minorRadiusMm",
  "    footprint.majorRadiusMm * 3.0,\n    footprint.minorRadiusMm * 3.0",
  "excessive-footprint fault",
);
const zeroBlurShader = replaceSingle(
  groundGlassApertureGatherFragmentShader,
  "  if(useRaw > 0.5){\n    gl_FragColor = sharpColor;\n    return;\n  }",
  "  if(useRaw > 0.5){\n    gl_FragColor = sharpColor;\n    return;\n  }\n  gl_FragColor = sharpColor;\n  return;",
  "zero-blur fault",
);

const renderer = new THREE.WebGLRenderer({ canvas: gpuCanvas, antialias: false, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const sourceTarget = new THREE.WebGLRenderTarget(W, H, {
  format: THREE.RGBAFormat, type: THREE.UnsignedByteType,
  minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  depthBuffer: true, stencilBuffer: false,
});
sourceTarget.texture.colorSpace = THREE.NoColorSpace;
sourceTarget.texture.generateMipmaps = false;
const depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
depthTexture.format = THREE.DepthFormat;
depthTexture.type = THREE.UnsignedIntType;
depthTexture.minFilter = THREE.NearestFilter;
depthTexture.magFilter = THREE.NearestFilter;
sourceTarget.depthTexture = depthTexture;

const coc = createGroundGlassCocTarget(renderer, W, H);
coc.target.depthBuffer = false;
coc.target.texture.colorSpace = THREE.NoColorSpace;
coc.target.texture.minFilter = THREE.NearestFilter;
coc.target.texture.magFilter = THREE.NearestFilter;
if (coc.storageFormat !== "half-float-mm" || coc.target.texture.type !== THREE.HalfFloatType) {
  throw new Error("Actual half-float-mm CoC storage is required");
}
const target = (): THREE.WebGLRenderTarget => {
  const result = new THREE.WebGLRenderTarget(W, H, {
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, stencilBuffer: false,
  });
  result.texture.colorSpace = THREE.NoColorSpace;
  result.texture.generateMipmaps = false;
  return result;
};
const farTargets = { legacy: target(), extended: target() };
const nearTargets = { legacy: target(), extended: target() };
const finalTargets: Record<Policy, Record<Variant, THREE.WebGLRenderTarget>> = {
  legacy: { candidate: target(), excessiveBlur: target(), zeroBlur: target(), restored: target() },
  extended: { candidate: target(), excessiveBlur: target(), zeroBlur: target(), restored: target() },
};
const probeTarget = new THREE.WebGLRenderTarget(1, 1, {
  format: THREE.RGBAFormat, type: THREE.UnsignedByteType,
  minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  depthBuffer: false, stencilBuffer: false,
});
probeTarget.texture.colorSpace = THREE.NoColorSpace;

const lens = new THREE.Vector3(0, 0, 0);
const lensN = new THREE.Vector3(0, Math.sin(THETA), Math.cos(THETA)).normalize();
const lensX = new THREE.Vector3(1, 0, 0);
const lensY = new THREE.Vector3(0, Math.cos(THETA), -Math.sin(THETA));
const filmP = new THREE.Vector3(0, 0, -0.240);
const filmN = new THREE.Vector3(0, 0, 1);
const filmX = new THREE.Vector3(1, 0, 0);
const filmY = new THREE.Vector3(0, 1, 0);
const surfaceP = lensN.clone().multiplyScalar(U * 0.001);

const sourceScene = new THREE.Scene();
const sourceMaterial = new THREE.ShaderMaterial({
  vertexShader: "varying vec2 vUv;\nvoid main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
  fragmentShader: [
    "precision highp float;",
    "varying vec2 vUv;",
    "void main(){",
    "float stripe=step(0.5,fract(vUv.x*24.0));",
    "vec3 darkBlue=vec3(0.015,0.055,0.82);",
    "vec3 lightCyan=vec3(0.015,0.72,0.66);",
    "gl_FragColor=vec4(mix(darkBlue,lightCyan,stripe),1.0);",
    "}",
  ].join("\n"),
  side: THREE.DoubleSide, depthTest: true, depthWrite: true, toneMapped: false,
});
const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.32), sourceMaterial);
plane.position.copy(surfaceP);
plane.rotation.x = -THETA;
sourceScene.add(plane);

const imageDistance = F * FOCUS / (FOCUS - F);
const verticalFov = 2 * Math.atan(FILM_H / (2 * imageDistance));
const camera = new THREE.PerspectiveCamera(verticalFov * 180 / Math.PI, W / H, NEAR, CLIPS.legacy.far);
camera.position.set(0, 0, 0);
camera.up.set(0, 1, 0);
camera.lookAt(0, 0, 1);
camera.updateProjectionMatrix();
camera.updateMatrixWorld(true);

const state = (): GroundGlassDofRenderState => ({
  model: "parallel-thin-lens",
  camera: {
    inverseProjectionMatrixElements: Array.from(camera.projectionMatrixInverse.elements),
    worldMatrixElements: Array.from(camera.matrixWorld.elements),
  },
  lens: {
    centerWorldM: { x: lens.x, y: lens.y, z: lens.z },
    planeNormal: { x: lensN.x, y: lensN.y, z: lensN.z },
    planeBasisX: { x: lensX.x, y: lensX.y, z: lensX.z },
    planeBasisY: { x: lensY.x, y: lensY.y, z: lensY.z },
  },
  film: {
    planePointWorldM: { x: filmP.x, y: filmP.y, z: filmP.z },
    planeNormal: { x: filmN.x, y: filmN.y, z: filmN.z },
    planeBasisX: { x: filmX.x, y: filmX.y, z: filmX.z },
    planeBasisY: { x: filmY.x, y: filmY.y, z: filmY.z },
    widthMm: FILM_W, heightMm: FILM_H, sampledWidthMm: FILM_W, sampledHeightMm: FILM_H,
  },
  focus: { plane: null, nearPlane: null, farPlane: null },
  optics: { imageDistanceMm: imageDistance, focalLengthMm: F, apertureFNumber: N, acceptableCoCDiameterMm: 0.1 },
  render: { widthPx: W, heightPx: H, maximumBlurRadiusPx: MAX_RADIUS, displayWidthPx: W },
  physicalCoC: {
    boundaryDiameterPx: 0.1 * W / FILM_W,
    boundaryRadiusPx: 0.05 * W / FILM_W,
    visibleBoundaryRadiusPx: 0.05 * W / FILM_W,
  },
});

const uniforms = (): Record<string, THREE.IUniform> => ({
  near: { value: NEAR }, far: { value: CLIPS.legacy.far },
  imageDistanceMm: { value: imageDistance }, focalLengthMm: { value: F }, fNumber: { value: N },
  renderWidth: { value: W }, renderHeight: { value: H }, useRaw: { value: 0 }, dofMode: { value: 0 },
  lensCenterWorld: { value: lens }, lensPlaneNormal: { value: lensN }, lensPlaneBasisX: { value: lensX }, lensPlaneBasisY: { value: lensY },
  filmPlanePoint: { value: filmP }, filmPlaneNormal: { value: filmN }, filmPlaneBasisX: { value: filmX }, filmPlaneBasisY: { value: filmY },
  focusPlanePoint: { value: new THREE.Vector3() }, focusPlaneNormal: { value: filmN },
  nearPlanePoint: { value: new THREE.Vector3() }, nearPlaneNormal: { value: filmN },
  farPlanePoint: { value: new THREE.Vector3() }, farPlaneNormal: { value: filmN }, hasFiniteFar: { value: 0 },
  inverseProjectionMatrix: { value: new THREE.Matrix4() }, cameraMatrixWorld: { value: new THREE.Matrix4() },
  maximumCoCRadiusPx: { value: MAX_RADIUS }, circleOfConfusionMm: { value: 0.1 },
  sampledFilmWidthMm: { value: FILM_W }, sampledFilmHeightMm: { value: FILM_H },
  sampleCount: { value: SAMPLES }, cocStorageEncoded: { value: 0 },
  cocStorageMaxMm: { value: 12 }, footprintStorageMaxMm: { value: 6 }, gatherLayer: { value: 0 },
});
const cocMaterial = new THREE.ShaderMaterial({
  vertexShader: groundGlassVertexShader, fragmentShader: groundGlassPhysicalCocFragmentShader,
  uniforms: { ...uniforms(), tDepth: { value: sourceTarget.depthTexture } },
  depthTest: false, depthWrite: false, toneMapped: false,
});
const faultCocMaterial = new THREE.ShaderMaterial({
  vertexShader: groundGlassVertexShader, fragmentShader: excessiveShader,
  uniforms: { ...uniforms(), tDepth: { value: sourceTarget.depthTexture } },
  depthTest: false, depthWrite: false, toneMapped: false,
});
const gather = (fragmentShader: string): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  vertexShader: groundGlassVertexShader,
  fragmentShader,
  uniforms: { ...uniforms(), tColor: { value: sourceTarget.texture }, tDepth: { value: sourceTarget.depthTexture }, tCoC: { value: coc.target.texture } },
  depthTest: false, depthWrite: false, toneMapped: false,
});
const gathers = {
  candidate: gather(groundGlassApertureGatherFragmentShader),
  excessiveBlur: gather(groundGlassApertureGatherFragmentShader),
  zeroBlur: gather(zeroBlurShader),
  restored: gather(groundGlassApertureGatherFragmentShader),
} satisfies Record<Variant, THREE.ShaderMaterial>;
const composite = new THREE.ShaderMaterial({
  vertexShader: groundGlassVertexShader,
  fragmentShader: [
    "precision highp float;",
    "varying vec2 vUv;",
    "uniform sampler2D tFar;",
    "uniform sampler2D tNear;",
    "void main(){vec4 f=texture2D(tFar,vUv);vec4 n=texture2D(tNear,vUv);gl_FragColor=vec4(mix(f.rgb,n.rgb,clamp(n.a,0.0,1.0)),1.0);}",
  ].join("\n"),
  uniforms: { tFar: { value: null }, tNear: { value: null } },
  depthTest: false, depthWrite: false, toneMapped: false,
});
const depthProbe = new THREE.ShaderMaterial({
  vertexShader: groundGlassVertexShader,
  fragmentShader: [
    "precision highp float;",
    "varying vec2 vUv;",
    "uniform sampler2D tDepth;",
    "uniform vec2 sampleUv;",
    "void main(){",
    "float d=clamp(texture2D(tDepth,sampleUv).r,0.0,1.0);",
    "float c=floor(d*16777215.0+0.5);",
    "float r=floor(c/65536.0);",
    "float q=c-r*65536.0;",
    "float g=floor(q/256.0);",
    "float b=q-g*256.0;",
    "gl_FragColor=vec4(r,g,b,255.0)/255.0;",
    "}",
  ].join("\n"),
  uniforms: { tDepth: { value: sourceTarget.depthTexture }, sampleUv: { value: new THREE.Vector2((SX + 0.5) / W, (SY + 0.5) / H) } },
  depthTest: false, depthWrite: false, toneMapped: false,
});

const quadGeo = new THREE.PlaneGeometry(2, 2);
const quad = new THREE.Mesh(quadGeo, cocMaterial);
quad.frustumCulled = false;
const quadScene = new THREE.Scene();
quadScene.add(quad);
const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
quadCamera.position.z = 0.5;
quadCamera.lookAt(0, 0, 0);
const draw = (target: THREE.WebGLRenderTarget, material: THREE.ShaderMaterial): void => {
  quad.material = material;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0, 0);
  renderer.clear(true, true, true);
  renderer.render(quadScene, quadCamera);
};
const readRgba8 = (target: THREE.WebGLRenderTarget): Uint8Array => {
  const bytes = new Uint8Array(W * H * 4);
  renderer.readRenderTargetPixels(target, 0, 0, W, H, bytes);
  return bytes;
};
const readHalfBits = (): Uint16Array => {
  const bits = new Uint16Array(W * H * 4);
  renderer.readRenderTargetPixels(coc.target, 0, 0, W, H, bits);
  return bits;
};
const show = (target: HTMLCanvasElement, pixels: Uint8Array): void => {
  const context = target.getContext("2d");
  if (!context) throw new Error("Could not create fixture display context");
  const image = context.createImageData(W, H);
  for (let y = 0; y < H; y += 1) image.data.set(pixels.subarray((H - y - 1) * W * 4, (H - y) * W * 4), y * W * 4);
  context.putImageData(image, 0, 0);
};

const capture = (key: Policy): Record<string, unknown> => {
  const clip = CLIPS[key];
  camera.near = NEAR;
  camera.far = clip.far;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  renderer.setRenderTarget(sourceTarget);
  renderer.setClearColor(0x020508, 0);
  renderer.clear(true, true, true);
  renderer.render(sourceScene, camera);
  renderer.setRenderTarget(null);
  const source = readRgba8(sourceTarget);

  const gl = renderer.getContext() as WebGL2RenderingContext;
  renderer.setRenderTarget(sourceTarget);
  const depthBits = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE) as number;
  const depthObjectCode = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE) as number;
  renderer.setRenderTarget(coc.target);
  const cocStatus = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  const redBits = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_RED_SIZE) as number;
  const greenBits = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_GREEN_SIZE) as number;
  const blueBits = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_BLUE_SIZE) as number;
  const alphaBits = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_ALPHA_SIZE) as number;
  const componentCode = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE) as number;
  renderer.setRenderTarget(null);

  const output: Record<Variant, Uint8Array> = {} as Record<Variant, Uint8Array>;
  const cocBytes: Record<Variant, Uint16Array> = {} as Record<Variant, Uint16Array>;
  const snapshot = state();
  for (const variant of ["candidate", "excessiveBlur", "zeroBlur", "restored"] as const) {
    const cocPass = variant === "excessiveBlur" ? faultCocMaterial : cocMaterial;
    bindGroundGlassDofStateToCocMaterial(cocPass, snapshot);
    synchronizeGroundGlassDofClipRange([cocPass], NEAR, clip.far);
    cocPass.uniforms.tDepth.value = sourceTarget.depthTexture;
    draw(coc.target, cocPass);
    cocBytes[variant] = readHalfBits();

    const g = gathers[variant];
    bindGroundGlassDofStateToGatherMaterial(g, snapshot);
    synchronizeGroundGlassDofClipRange([g], NEAR, clip.far);
    g.uniforms.tColor.value = sourceTarget.texture;
    g.uniforms.tDepth.value = sourceTarget.depthTexture;
    g.uniforms.tCoC.value = coc.target.texture;
    g.uniforms.sampleCount.value = SAMPLES;
    g.uniforms.maximumCoCRadiusPx.value = MAX_RADIUS;
    g.uniforms.renderWidth.value = W;
    g.uniforms.renderHeight.value = H;
    g.uniforms.sampledFilmWidthMm.value = FILM_W;
    g.uniforms.sampledFilmHeightMm.value = FILM_H;
    g.uniforms.cocStorageEncoded.value = 0;
    g.uniforms.gatherLayer.value = 0;
    draw(farTargets[key], g);
    g.uniforms.gatherLayer.value = 1;
    draw(nearTargets[key], g);
    composite.uniforms.tFar.value = farTargets[key].texture;
    composite.uniforms.tNear.value = nearTargets[key].texture;
    draw(finalTargets[key][variant], composite);
    output[variant] = readRgba8(finalTargets[key][variant]);
  }
  depthProbe.uniforms.tDepth.value = sourceTarget.depthTexture;
  draw(probeTarget, depthProbe);
  const depthBytes = new Uint8Array(4);
  renderer.readRenderTargetPixels(probeTarget, 0, 0, 1, 1, depthBytes);
  const sampledProbeCode24 = depthBytes[0]! * 65536 + depthBytes[1]! * 256 + depthBytes[2]!;
  if (key === "legacy") {
    show(sourceCanvas, source);
    show(candidateCanvas, output.candidate!);
    show(faultCanvas, output.zeroBlur!);
    measurements.textContent = JSON.stringify({ depthBits, cocStorage: coc.storageFormat }, null, 2);
  }

  return {
    policyId: clip.id,
    clip: { nearM: NEAR, farM: clip.far },
    camera: {
      nearM: camera.near, farM: camera.far,
      projectionMatrixElements: Array.from(camera.projectionMatrix.elements),
      inverseProjectionMatrixElements: Array.from(camera.projectionMatrixInverse.elements),
      worldMatrixElements: Array.from(camera.matrixWorld.elements),
    },
    shaderClipUniforms: {
      coc: { nearM: cocMaterial.uniforms.near.value as number, farM: cocMaterial.uniforms.far.value as number },
      gather: { nearM: gathers.candidate.uniforms.near.value as number, farM: gathers.candidate.uniforms.far.value as number },
    },
    renderer: { backend: renderer.capabilities.isWebGL2 ? "webgl2" : "webgl1", name: gl.getParameter(gl.RENDERER) as string },
    depthAttachment: {
      format: "DEPTH_COMPONENT" + depthBits,
      bits: depthBits,
      witness: "FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE",
      configuredType: "THREE.UnsignedIntType",
      objectType: depthObjectCode === gl.TEXTURE ? "TEXTURE" : "OTHER",
      sampledDepthProbe: {
        format: "rgb24-encoded-normalized-depth",
        encoding: "rounded-depth24-to-rgb8-unorm",
        code24: sampledProbeCode24,
        bytes: Array.from(depthBytes),
        numericalAllowanceCodes: 3,
      },
    },
    cocStorage: {
      format: coc.storageFormat,
      textureType: coc.target.texture.type === THREE.HalfFloatType ? "THREE.HalfFloatType" : "OTHER",
      componentType: componentCode === gl.FLOAT ? "FLOAT" : "OTHER",
      channelBits: [redBits, greenBits, blueBits, alphaBits],
      framebufferComplete: cocStatus === gl.FRAMEBUFFER_COMPLETE,
      readbackEncoding: "native RGBA16F U16 half bits",
      orientationEncoding: "normalized-radians-modulo-pi-alpha",
    },
    fixture: {
      widthPx: W, heightPx: H, filmWidthMm: FILM_W, filmHeightMm: FILM_H,
      focalLengthMm: F, fNumber: N, focusDistanceMm: FOCUS, objectDistanceMm: U, tiltDegrees: 6.6,
      lensCenterWorldMm: { x: 0, y: 0, z: 0 },
      lensNormalWorldUnit: { x: lensN.x, y: lensN.y, z: lensN.z },
      apertureBasisXWorldUnit: { x: lensX.x, y: lensX.y, z: lensX.z },
      apertureBasisYWorldUnit: { x: lensY.x, y: lensY.y, z: lensY.z },
      filmPointWorldMm: { x: 0, y: 0, z: -240 },
      filmNormalWorldUnit: { x: 0, y: 0, z: 1 },
      filmBasisXWorldUnit: { x: 1, y: 0, z: 0 }, filmBasisYWorldUnit: { x: 0, y: 1, z: 0 },
      surfacePlanePointWorldMm: { x: surfaceP.x * 1000, y: surfaceP.y * 1000, z: surfaceP.z * 1000 },
      surfacePlaneNormalWorldUnit: { x: lensN.x, y: lensN.y, z: lensN.z },
      pixelX: SX, pixelY: SY, rasterOrigin: "webgl-bottom-left",
      sourcePitchXmm: FILM_W / W, sourcePitchYmm: FILM_H / H,
      patternCyclesAcrossPlane: 24, responseRoi: ROI,
    },
    sourcePixels: source,
    finalPixels: output,
    cocHalfBits: cocBytes,
  };
};

const proof = {
  legacy: capture("legacy"),
  extended: capture("extended"),
};
window.__groundGlassA2TiltedResponseProof = {
  ready: true,
  sourcePath: "src/tests/e2e/fixtures/ground-glass-a2-tilted-response-harness.ts",
  policyOrder: ["legacy", "extended"],
  policies: proof,
};
document.body.dataset.proofReady = "true";

const dispose = (): void => {
  sourceScene.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      object.material.dispose();
    }
  });
  quadGeo.dispose();
  sourceTarget.dispose();
  coc.target.dispose();
  Object.values(farTargets).forEach((t) => t.dispose());
  Object.values(nearTargets).forEach((t) => t.dispose());
  Object.values(finalTargets).forEach((group) => Object.values(group).forEach((t) => t.dispose()));
  probeTarget.dispose();
  cocMaterial.dispose();
  faultCocMaterial.dispose();
  Object.values(gathers).forEach((material) => material.dispose());
  composite.dispose();
  depthProbe.dispose();
  renderer.dispose();
};
window.addEventListener("pagehide", dispose, { once: true });
