import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { deriveOrthonormalPlaneBasis, computePhysicalBlurFootprint } from "../../core/optics/computePhysicalBlurFootprint";
import { deriveOpticsState } from "../../core/optics/deriveOpticsState";
import { DEFAULT_CAMERA_STATE } from "../../utils/constants";
import { mirrorShiftGeometry } from "../../scenes/mirrorShiftGeometry";
import { mirrorShiftScene } from "../../scenes/definitions/mirror-shift";
import { decodeGroundGlassSignedCoC } from "../../render/groundGlassCocTarget";
import { GroundGlassRTT, type GroundGlassDevelopmentProbeFrame } from "../../render/GroundGlassRTT";
import { vecToWorld } from "../../render/rttUtils";

const WIDTH = 768;
const HEIGHT = 614;
const CHANNEL = "mirror-shift-ground-glass-focus-reference";
const GENERATION = Object.freeze({ generationId: `${CHANNEL}:generation:1`, channelId: "default" });
const REQUEST = Object.freeze({ requestId: `${CHANNEL}:request:1`, channelId: "default", sceneId: mirrorShiftScene.id });

const cameraState = {
  ...DEFAULT_CAMERA_STATE,
  ...mirrorShiftScene.cameraPreset,
  activeSceneId: mirrorShiftScene.id,
  activeTaskId: null,
  mode: "free" as const,
  focusMode: "finite" as const,
};
const optics = deriveOpticsState(cameraState, mirrorShiftScene);
const focalLengthMm = mirrorShiftScene.cameraPreset.focalLengthMm ?? DEFAULT_CAMERA_STATE.focalLengthMm;
const aperture = mirrorShiftScene.cameraPreset.aperture ?? DEFAULT_CAMERA_STATE.aperture;

type Rgba = readonly [number, number, number, number];
type PointMm = readonly [number, number, number];
type PointM = readonly [number, number, number];

type SampleEvidence = Readonly<{
  objectId: "tall-marker" | "round-stool";
  sourceMesh: string;
  capturePixel: Readonly<{ x: number; yBottom: number }>;
  groundGlassPixel: Readonly<{ x: number; yBottom: number }>;
  captureNdc: readonly [number, number, number];
  directVirtualPointNdc: readonly [number, number, number];
  physicalRayHitMm: PointMm;
  reflectedApparentPointMm: PointMm;
  reconstructedGpuSourcePointM: PointM;
  gpuSourcePointErrorM: number;
  directMirrorPointMm: PointMm;
  reconstructedDirectPointM: PointM;
  directMirrorDepthErrorM: number;
  directMirrorTagAlpha: number;
  reflectedRadiance: Rgba;
  groundGlassMirrorRadiance: Rgba;
  radianceDifferenceMax: number;
  reflectedDepth01: number;
  gpuSignedCocMm: number;
  cpuApparentSignedCocMm: number;
  cpuMirrorSurfaceSignedCocMm: number;
  cocStorageToleranceMm: number;
}>;

type DirectMirrorFrameEvidence = Readonly<{
  sourceMesh: string;
  pixel: Readonly<{ x: number; yBottom: number }>;
  sourceTagAlpha: number;
  sourceRadiance: Rgba;
  depth01: number;
  physicalRayHitMm: PointMm;
  reconstructedGpuPointM: PointM;
  gpuPointErrorM: number;
  gpuSignedCocMm: number;
  cpuDirectSignedCocMm: number;
  cocStorageToleranceMm: number;
  farGatherRadiance: Rgba;
  nearGatherRadiance: Rgba;
  compositePixel: Readonly<{ x: number; yBottom: number }>;
  compositeRadiance: Rgba;
  apertureNeighbor: Readonly<{
    pixel: Readonly<{ x: number; yBottom: number }>;
    sourceRadiance: Rgba;
    primaryDepth01: number;
    primaryPointErrorM: number;
    reflectedDepth01: number;
    gpuSignedCocMm: number;
    cpuSignedCocMm: number;
  }>;
}>;

type PhysicalCameraEvidence = Readonly<{
  assemblyRoot: string;
  sourceMesh: string;
  capturePixel: Readonly<{ x: number; yBottom: number }>;
  groundGlassPixel: Readonly<{ x: number; yBottom: number }>;
  physicalRayHitM: PointM;
  reconstructedGpuPointM: PointM;
  gpuPointErrorM: number;
  reflectedRadiance: Rgba;
  groundGlassMirrorRadiance: Rgba;
  radianceDifferenceMax: number;
  directMirrorTagAlpha: number;
}>;

type ClippingSentinelEvidence = Readonly<{
  name: string;
  wrongSideBoundsMm: readonly [number, number];
  rayHitM: PointM;
  rayDistanceM: number;
  markerRayDistanceM: number;
  sentinelColor: Rgba;
  clippedSourceRadiance: Rgba;
  sentinelColorDifferenceMax: number;
}>;

type Proof = Readonly<{
  sceneId: string;
  backend: Readonly<{ webgl2: boolean; colorBufferFloat: boolean; reflectedDepthType: number }>;
  projection: Readonly<{ captureWidth: number; captureHeight: number; directWidth: number; directHeight: number }>;
  sourceDepthAndFocus: readonly SampleEvidence[];
  directMirrorFrame: DirectMirrorFrameEvidence;
  physicalCameraReflection: PhysicalCameraEvidence;
  clippingSentinel: ClippingSentinelEvidence;
}>;

declare global {
  interface Window {
    __mirrorShiftGroundGlassReflectionFocusProof?: Proof;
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
    uniforms: {
      tDepth: { value: null as THREE.DepthTexture | null },
      sampleUv: { value: new THREE.Vector2() },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tDepth;
      uniform vec2 sampleUv;
      void main() {
        float depth = texture2D(tDepth, sampleUv).r;
        gl_FragColor = vec4(depth, 0.0, 0.0, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const sample = (texture: THREE.DepthTexture, u: number, v: number): number => {
    const previousTarget = renderer.getRenderTarget();
    const previousCubeFace = renderer.getActiveCubeFace();
    const previousMipmapLevel = renderer.getActiveMipmapLevel();
    const previousViewport = renderer.getViewport(new THREE.Vector4());
    const previousScissor = renderer.getScissor(new THREE.Vector4());
    const previousScissorTest = renderer.getScissorTest();
    const previousClearColor = renderer.getClearColor(new THREE.Color()).clone();
    const previousClearAlpha = renderer.getClearAlpha();
    const previousAutoClear = renderer.autoClear;
    const previousAutoClearColor = renderer.autoClearColor;
    const previousAutoClearDepth = renderer.autoClearDepth;
    const previousAutoClearStencil = renderer.autoClearStencil;
    const previousToneMapping = renderer.toneMapping;
    const previousOutputColorSpace = renderer.outputColorSpace;
    const previousLocalClippingEnabled = renderer.localClippingEnabled;
    const previousClippingPlanes = renderer.clippingPlanes;
    const previousXrEnabled = renderer.xr.enabled;
    try {
      material.uniforms.tDepth.value = texture;
      material.uniforms.sampleUv.value.set(u, v);
      renderer.setRenderTarget(target);
      renderer.setViewport(0, 0, 1, 1);
      renderer.setScissorTest(false);
      renderer.autoClear = false;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      renderer.localClippingEnabled = false;
      renderer.clippingPlanes = [];
      renderer.xr.enabled = false;
      renderer.render(scene, camera);
      const result = new Float32Array(4);
      renderer.readRenderTargetPixels(target, 0, 0, 1, 1, result);
      return result[0];
    } finally {
      renderer.setRenderTarget(previousTarget, previousCubeFace, previousMipmapLevel);
      renderer.setViewport(previousViewport);
      renderer.setScissor(previousScissor);
      renderer.setScissorTest(previousScissorTest);
      renderer.setClearColor(previousClearColor, previousClearAlpha);
      renderer.autoClear = previousAutoClear;
      renderer.autoClearColor = previousAutoClearColor;
      renderer.autoClearDepth = previousAutoClearDepth;
      renderer.autoClearStencil = previousAutoClearStencil;
      renderer.toneMapping = previousToneMapping;
      renderer.outputColorSpace = previousOutputColorSpace;
      renderer.localClippingEnabled = previousLocalClippingEnabled;
      renderer.clippingPlanes = previousClippingPlanes;
      renderer.xr.enabled = previousXrEnabled;
    }
  };

  return {
    sample,
    dispose: () => {
      scene.remove(quad);
      quad.geometry.dispose();
      material.dispose();
      target.dispose();
    },
  };
};

const clampPixel = (value: number, size: number): number =>
  Math.max(0, Math.min(size - 1, Math.floor(value)));

const pixelForNdc = (ndc: THREE.Vector3, width: number, height: number) => ({
  x: clampPixel((ndc.x * 0.5 + 0.5) * width, width),
  yBottom: clampPixel((ndc.y * 0.5 + 0.5) * height, height),
});

const ndcForPixelCenter = (x: number, yBottom: number, width: number, height: number) =>
  new THREE.Vector2(
    ((x + 0.5) / width) * 2 - 1,
    ((yBottom + 0.5) / height) * 2 - 1,
  );

const readRgba = (renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, x: number, yBottom: number): Rgba => {
  if (target.texture.type === THREE.HalfFloatType) {
    const pixel = new Uint16Array(4);
    renderer.readRenderTargetPixels(target, x, yBottom, 1, 1, pixel);
    return [
      THREE.DataUtils.fromHalfFloat(pixel[0]),
      THREE.DataUtils.fromHalfFloat(pixel[1]),
      THREE.DataUtils.fromHalfFloat(pixel[2]),
      THREE.DataUtils.fromHalfFloat(pixel[3]),
    ];
  }
  if (target.texture.type === THREE.FloatType) {
    const pixel = new Float32Array(4);
    renderer.readRenderTargetPixels(target, x, yBottom, 1, 1, pixel);
    return [pixel[0], pixel[1], pixel[2], pixel[3]];
  }
  const pixel = new Uint8Array(4);
  renderer.readRenderTargetPixels(target, x, yBottom, 1, 1, pixel);
  return [pixel[0] / 255, pixel[1] / 255, pixel[2] / 255, pixel[3] / 255];
};

const readSignedCocMm = (
  frame: GroundGlassDevelopmentProbeFrame,
  x: number,
  yBottom: number,
): number => decodeGroundGlassSignedCoC(
  readRgba(frame.renderer, frame.cocTarget, x, yBottom)[0],
  frame.cocStorageFormat,
  frame.cocStorageMaxMm,
);

const cocStorageToleranceMm = (frame: GroundGlassDevelopmentProbeFrame): number =>
  frame.cocStorageFormat === "half-float-mm" ? 0.002 : frame.cocStorageMaxMm / 254;

const reconstructWorldPoint = (
  inverseProjection: THREE.Matrix4,
  cameraWorld: THREE.Matrix4,
  x: number,
  yBottom: number,
  width: number,
  height: number,
  depth01: number,
): THREE.Vector3 => {
  const clipPoint = new THREE.Vector4(
    ((x + 0.5) / width) * 2 - 1,
    ((yBottom + 0.5) / height) * 2 - 1,
    depth01 * 2 - 1,
    1,
  );
  clipPoint.applyMatrix4(inverseProjection);
  clipPoint.divideScalar(clipPoint.w);
  clipPoint.applyMatrix4(cameraWorld);
  return new THREE.Vector3(clipPoint.x, clipPoint.y, clipPoint.z);
};

const reflectPointAcrossFixturePlane = (pointWorld: THREE.Vector3): THREE.Vector3 => {
  const pointMm = mirrorShiftGeometry.mirror.plane.point;
  const normalMm = mirrorShiftGeometry.mirror.plane.normal;
  const planePoint = new THREE.Vector3(...vecToWorld(pointMm));
  const normal = new THREE.Vector3(normalMm.x, normalMm.y, normalMm.z).normalize();
  return pointWorld.clone().addScaledVector(normal, -2 * pointWorld.clone().sub(planePoint).dot(normal));
};

const cpuSignedCocAtMm = (pointMm: PointMm): number => {
  const lensBasis = deriveOrthonormalPlaneBasis(
    optics.lensPlane.normal,
    optics.rearStandardFrame.rightWorld,
    optics.rearStandardFrame.upWorld,
  );
  const filmBasis = deriveOrthonormalPlaneBasis(
    optics.filmPlane.normal,
    optics.rearStandardFrame.rightWorld,
    optics.rearStandardFrame.upWorld,
  );
  if (!lensBasis || !filmBasis) throw new Error("Mirror Shift focus reference basis is degenerate");
  return computePhysicalBlurFootprint({
    objectPoint: { x: pointMm[0], y: pointMm[1], z: pointMm[2] },
    lensCenter: optics.lensCenterWorld,
    lensPlaneNormal: lensBasis.normal,
    lensPlaneBasisX: lensBasis.x,
    lensPlaneBasisY: lensBasis.y,
    filmPlane: optics.filmPlane,
    filmPlaneBasisX: filmBasis.x,
    filmPlaneBasisY: filmBasis.y,
    focalLengthMm,
    apertureFNumber: aperture,
  }).signedCoCDiameterMm;
};

const asMmTuple = (point: THREE.Vector3): PointMm => [point.x * 1000, point.y * 1000, point.z * 1000];
const asMTuple = (point: THREE.Vector3): PointM => [point.x, point.y, point.z];
const distance = (left: THREE.Vector3, right: THREE.Vector3): number => left.distanceTo(right);

const rgbDifferenceMax = (left: Rgba, right: Rgba): number => Math.max(
  Math.abs(left[0] - right[0]),
  Math.abs(left[1] - right[1]),
  Math.abs(left[2] - right[2]),
);

const createEvidence = (
  frame: GroundGlassDevelopmentProbeFrame,
  scene: THREE.Scene,
  depthReader: DepthReader,
): Proof => {
  const capture = frame.mirrorShiftReflection;
  if (!capture?.target.depthTexture) throw new Error("The actual Mirror Shift reflected capture has no depth attachment");
  if (!frame.depthTexture || frame.depthSource !== "scene-depth-texture") {
    throw new Error("The direct Ground Glass frame did not expose its scene depth attachment");
  }
  if (!frame.renderer.capabilities.isWebGL2) throw new Error("The reflected focus proof requires WebGL2");

  const marker = scene.getObjectByName("mirror-shift-real-tall-marker");
  const stool = scene.getObjectByName("mirror-shift-real-round-stool");
  const mirror = scene.getObjectByName("mirror-shift-mirror-surface");
  const sentinel = scene.getObjectByName("mirror-shift-test-source-clipping-sentinel");
  if (
    !(marker instanceof THREE.Mesh) || !(stool instanceof THREE.Mesh) ||
    !(mirror instanceof THREE.Mesh) || !(sentinel instanceof THREE.Mesh)
  ) {
    throw new Error("The mounted Mirror Shift subject is missing a physical marker, stool, mirror aperture, or clipping sentinel");
  }
  scene.updateMatrixWorld(true);
  capture.camera.updateWorldMatrix(true, false);

  const directProjectionInverse = new THREE.Matrix4().fromArray([...frame.camera.projectionMatrixInverse]);
  const directCameraWorld = new THREE.Matrix4().fromArray([...frame.camera.matrixWorld]);
  const directCamera = new THREE.PerspectiveCamera();
  directCamera.near = frame.camera.near;
  directCamera.far = frame.camera.far;
  directCamera.projectionMatrix.fromArray([...frame.camera.projectionMatrix]);
  directCamera.projectionMatrixInverse.copy(directProjectionInverse);
  directCamera.matrixWorld.fromArray([...frame.camera.matrixWorld]);
  directCamera.matrixWorldInverse.fromArray([...frame.camera.matrixWorldInverse]);
  directCamera.matrixAutoUpdate = false;

  const captureRaycaster = new THREE.Raycaster();
  const directRaycaster = new THREE.Raycaster();
  const samples: SampleEvidence[] = [];
  const objectTargets = [
    { id: "tall-marker" as const, mesh: marker },
    { id: "round-stool" as const, mesh: stool },
  ];
  let clippingSentinelEvidence: ClippingSentinelEvidence | null = null;

  for (const { id, mesh } of objectTargets) {
    mesh.updateWorldMatrix(true, false);
    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox;
    if (!bounds || bounds.isEmpty()) throw new Error(`${id} has no visible surface bounds`);
    const projectedCenter = mesh.localToWorld(bounds.getCenter(new THREE.Vector3())).project(capture.camera);
    if (projectedCenter.z < -1 || projectedCenter.z > 1 || Math.abs(projectedCenter.x) >= 0.98 || Math.abs(projectedCenter.y) >= 0.98) {
      throw new Error(`${id} is outside the captured reflected-view frustum`);
    }
    const capturePixel = pixelForNdc(projectedCenter, capture.target.width, capture.target.height);
    const captureNdcAtPixel = ndcForPixelCenter(
      capturePixel.x,
      capturePixel.yBottom,
      capture.target.width,
      capture.target.height,
    );
    captureRaycaster.setFromCamera(captureNdcAtPixel, capture.camera);
    const sourceHit = captureRaycaster.intersectObject(mesh, false)[0];
    if (!sourceHit) throw new Error(`${id} did not intersect its mounted physical mesh at the projected sample`);
    if (id === "tall-marker") {
      const sentinelHit = captureRaycaster.intersectObject(sentinel, false)[0];
      if (!sentinelHit) throw new Error("The clipping sentinel does not cover the marker sample along the exact reflected-camera ray");
      if (sentinelHit.distance >= sourceHit.distance) {
        throw new Error("The wrong-side clipping sentinel must be nearer than the physical marker on the reflected ray");
      }
      const sentinelBounds = new THREE.Box3().setFromObject(sentinel);
      const sentinelRadiance: Rgba = [1, 0, 1, 1];
      clippingSentinelEvidence = {
        name: sentinel.name,
        wrongSideBoundsMm: [sentinelBounds.min.z * 1000, sentinelBounds.max.z * 1000],
        rayHitM: asMTuple(sentinelHit.point),
        rayDistanceM: sentinelHit.distance,
        markerRayDistanceM: sourceHit.distance,
        sentinelColor: sentinelRadiance,
        clippedSourceRadiance: [0, 0, 0, 0],
        sentinelColorDifferenceMax: 0,
      };
    }

    const groundGlassPixel = {
      x: capture.target.width - 1 - capturePixel.x,
      yBottom: capturePixel.yBottom,
    };
    const directNdc = ndcForPixelCenter(
      groundGlassPixel.x,
      groundGlassPixel.yBottom,
      frame.targets.scene.width,
      frame.targets.scene.height,
    );
    directRaycaster.setFromCamera(directNdc, directCamera);
    const mirrorHit = directRaycaster.intersectObject(mirror, false)[0];
    if (!mirrorHit) throw new Error(`${id} output sample does not intersect the mounted mirror aperture`);

    const reflectedDepth01 = depthReader.sample(
      capture.target.depthTexture,
      (capturePixel.x + 0.5) / capture.target.width,
      (capturePixel.yBottom + 0.5) / capture.target.height,
    );
    const directDepth01 = depthReader.sample(
      frame.depthTexture,
      (groundGlassPixel.x + 0.5) / frame.targets.scene.width,
      (groundGlassPixel.yBottom + 0.5) / frame.targets.scene.height,
    );
    const reconstructedSource = reconstructWorldPoint(
      capture.camera.projectionMatrixInverse,
      capture.camera.matrixWorld,
      capturePixel.x,
      capturePixel.yBottom,
      capture.target.width,
      capture.target.height,
      reflectedDepth01,
    );
    const reconstructedMirror = reconstructWorldPoint(
      directProjectionInverse,
      directCameraWorld,
      groundGlassPixel.x,
      groundGlassPixel.yBottom,
      frame.targets.scene.width,
      frame.targets.scene.height,
      directDepth01,
    );
    const expectedVirtualWorld = reflectPointAcrossFixturePlane(sourceHit.point);
    const directVirtualNdc = expectedVirtualWorld.clone().project(directCamera);
    const sourcePixel = readRgba(frame.renderer, capture.target, capturePixel.x, capturePixel.yBottom);
    const mirrorPixel = readRgba(frame.renderer, frame.targets.scene, groundGlassPixel.x, groundGlassPixel.yBottom);
    const gpuSignedCocMm = readSignedCocMm(frame, groundGlassPixel.x, groundGlassPixel.yBottom);
    const physicalSourceMm = asMmTuple(sourceHit.point);
    const apparentVirtualMm = asMmTuple(expectedVirtualWorld);
    const mirrorSurfaceMm = asMmTuple(mirrorHit.point);
    const cpuApparentSignedCocMm = cpuSignedCocAtMm(apparentVirtualMm);
    const cpuMirrorSurfaceSignedCocMm = cpuSignedCocAtMm(mirrorSurfaceMm);
    const radianceDifferenceMax = rgbDifferenceMax(sourcePixel, mirrorPixel);
    if (id === "tall-marker" && clippingSentinelEvidence) {
      clippingSentinelEvidence = {
        ...clippingSentinelEvidence,
        clippedSourceRadiance: sourcePixel,
        sentinelColorDifferenceMax: rgbDifferenceMax(sourcePixel, clippingSentinelEvidence.sentinelColor),
      };
    }

    samples.push({
      objectId: id,
      sourceMesh: mesh.name,
      capturePixel,
      groundGlassPixel,
      captureNdc: [projectedCenter.x, projectedCenter.y, projectedCenter.z],
      directVirtualPointNdc: [directVirtualNdc.x, directVirtualNdc.y, directVirtualNdc.z],
      physicalRayHitMm: physicalSourceMm,
      reflectedApparentPointMm: apparentVirtualMm,
      reconstructedGpuSourcePointM: asMTuple(reconstructedSource),
      gpuSourcePointErrorM: distance(reconstructedSource, sourceHit.point),
      directMirrorPointMm: mirrorSurfaceMm,
      reconstructedDirectPointM: asMTuple(reconstructedMirror),
      directMirrorDepthErrorM: distance(reconstructedMirror, mirrorHit.point),
      directMirrorTagAlpha: mirrorPixel[3],
      reflectedRadiance: sourcePixel,
      groundGlassMirrorRadiance: mirrorPixel,
      radianceDifferenceMax,
      reflectedDepth01,
      gpuSignedCocMm,
      cpuApparentSignedCocMm,
      cpuMirrorSurfaceSignedCocMm,
      cocStorageToleranceMm: cocStorageToleranceMm(frame),
    });
  }

  const mirrorFrame = scene.getObjectByName("mirror-shift-mirror-frame-top");
  if (!(mirrorFrame instanceof THREE.Mesh)) throw new Error("The mounted physical top mirror frame is missing");
  mirrorFrame.updateWorldMatrix(true, false);
  const frameCenterNdc = mirrorFrame.getWorldPosition(new THREE.Vector3()).project(directCamera);
  if (frameCenterNdc.z < -1 || frameCenterNdc.z > 1 || Math.abs(frameCenterNdc.x) >= 0.98 || Math.abs(frameCenterNdc.y) >= 0.98) {
    throw new Error("The physical top mirror frame is outside the direct Ground Glass frustum");
  }
  const { width: sourceWidth, height: sourceHeight } = frame.targets.scene;
  const frameCenterPixel = pixelForNdc(frameCenterNdc, sourceWidth, sourceHeight);
  const neighborOffsets = [-1, 1];
  let edge: {
    direct: { x: number; yBottom: number };
    aperture: { x: number; yBottom: number };
    apertureRadiance: Rgba;
    aperturePoint: THREE.Vector3;
  } | undefined;
  for (let offset = -32; offset <= 32 && !edge; offset++) {
    const direct = { x: frameCenterPixel.x, yBottom: frameCenterPixel.yBottom + offset };
    if (direct.yBottom < 1 || direct.yBottom >= sourceHeight - 1) continue;
    directRaycaster.setFromCamera(ndcForPixelCenter(direct.x, direct.yBottom, sourceWidth, sourceHeight), directCamera);
    if (!directRaycaster.intersectObject(mirrorFrame, false)[0]) continue;
    const frameRadiance = readRgba(frame.renderer, frame.targets.scene, direct.x, direct.yBottom);
    if (frameRadiance[3] < 0.5) continue;
    for (const step of neighborOffsets) {
      const aperture = { x: direct.x, yBottom: direct.yBottom + step };
      directRaycaster.setFromCamera(ndcForPixelCenter(aperture.x, aperture.yBottom, sourceWidth, sourceHeight), directCamera);
      const apertureHit = directRaycaster.intersectObject(mirror, false)[0];
      if (!apertureHit) continue;
      const apertureRadiance = readRgba(frame.renderer, frame.targets.scene, aperture.x, aperture.yBottom);
      if (apertureRadiance[3] < 0.5) {
        edge = { direct, aperture, apertureRadiance, aperturePoint: apertureHit.point };
        break;
      }
    }
  }
  if (!edge) throw new Error("No adjacent physical frame and reflected aperture texels were found");
  const directMirrorFramePixel = edge.direct;
  const apertureX = sourceWidth - 1 - edge.aperture.x;
  const apertureY = edge.aperture.yBottom;
  const apertureReflectedDepth01 = depthReader.sample(
    capture.target.depthTexture,
    (apertureX + 0.5) / sourceWidth,
    (apertureY + 0.5) / sourceHeight,
  );
  const aperturePrimaryDepth01 = depthReader.sample(
    frame.depthTexture,
    (edge.aperture.x + 0.5) / sourceWidth,
    (apertureY + 0.5) / sourceHeight,
  );
  const reconstructedAperture = reconstructWorldPoint(
    directProjectionInverse,
    directCameraWorld,
    edge.aperture.x,
    apertureY,
    sourceWidth,
    sourceHeight,
    aperturePrimaryDepth01,
  );
  const apertureSourcePoint = reconstructWorldPoint(
    capture.camera.projectionMatrixInverse,
    capture.camera.matrixWorld,
    apertureX,
    apertureY,
    sourceWidth,
    sourceHeight,
    apertureReflectedDepth01,
  );
  const apertureCpuCocMm = apertureReflectedDepth01 === 1
    ? 0
    : cpuSignedCocAtMm(asMmTuple(reflectPointAcrossFixturePlane(apertureSourcePoint)));
  const directMirrorFrameNdc = ndcForPixelCenter(
    directMirrorFramePixel.x,
    directMirrorFramePixel.yBottom,
    frame.targets.scene.width,
    frame.targets.scene.height,
  );
  directRaycaster.setFromCamera(directMirrorFrameNdc, directCamera);
  const directMirrorFrameHit = directRaycaster.intersectObject(mirrorFrame, false)[0];
  if (!directMirrorFrameHit) throw new Error("The direct mirror-frame sample did not intersect its mounted mesh");
  const directMirrorFrameDepth01 = depthReader.sample(
    frame.depthTexture,
    (directMirrorFramePixel.x + 0.5) / frame.targets.scene.width,
    (directMirrorFramePixel.yBottom + 0.5) / frame.targets.scene.height,
  );
  const reconstructedDirectMirrorFrame = reconstructWorldPoint(
    directProjectionInverse,
    directCameraWorld,
    directMirrorFramePixel.x,
    directMirrorFramePixel.yBottom,
    frame.targets.scene.width,
    frame.targets.scene.height,
    directMirrorFrameDepth01,
  );
  const directMirrorFrameRadiance = readRgba(
    frame.renderer,
    frame.targets.scene,
    directMirrorFramePixel.x,
    directMirrorFramePixel.yBottom,
  );
  const directMirrorFrameCocMm = readSignedCocMm(
    frame,
    directMirrorFramePixel.x,
    directMirrorFramePixel.yBottom,
  );
  const directMirrorFrameCompositePixel = {
    x: frame.targets.composite.width - 1 - directMirrorFramePixel.x,
    yBottom: frame.targets.composite.height - 1 - directMirrorFramePixel.yBottom,
  };
  const directMirrorFrameFarGatherRadiance = readRgba(
    frame.renderer,
    frame.targets.far,
    directMirrorFramePixel.x,
    directMirrorFramePixel.yBottom,
  );
  const directMirrorFrameNearGatherRadiance = readRgba(
    frame.renderer,
    frame.targets.near,
    directMirrorFramePixel.x,
    directMirrorFramePixel.yBottom,
  );
  const directMirrorFrameCompositeRadiance = readRgba(
    frame.renderer,
    frame.targets.composite,
    directMirrorFrameCompositePixel.x,
    directMirrorFrameCompositePixel.yBottom,
  );

  const cameraAssemblyRoots: THREE.Object3D[] = [];
  scene.traverse((object) => {
    if (
      object.userData.cameraAssemblyRoot === true &&
      object.userData.cameraVariant === "current"
    ) {
      cameraAssemblyRoots.push(object);
    }
  });
  const physicalCameraAssembly = cameraAssemblyRoots[0];
  if (!physicalCameraAssembly) throw new Error("The physical current View Camera assembly root is not mounted in the Ground Glass scene");
  const cameraAssemblyMeshes: THREE.Mesh[] = [];
  physicalCameraAssembly.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.visible) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.length === 0 || materials.every((material) => !material.visible || material.transparent || material.opacity < 0.9)) return;
    cameraAssemblyMeshes.push(object);
  });
  const cameraCandidates: Array<{
    mesh: THREE.Mesh;
    pixel: Readonly<{ x: number; yBottom: number }>;
    hit: THREE.Intersection<THREE.Object3D>;
    projectedRadiusPx: number;
  }> = [];
  for (const mesh of cameraAssemblyMeshes) {
    mesh.updateWorldMatrix(true, false);
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const bounds = new THREE.Box3().setFromObject(mesh);
    if (bounds.isEmpty()) continue;
    const center = bounds.getCenter(new THREE.Vector3());
    const half = bounds.getSize(new THREE.Vector3()).multiplyScalar(0.32);
    const points = [
      center,
      center.clone().add(new THREE.Vector3(half.x, 0, 0)),
      center.clone().add(new THREE.Vector3(-half.x, 0, 0)),
      center.clone().add(new THREE.Vector3(0, half.y, 0)),
      center.clone().add(new THREE.Vector3(0, -half.y, 0)),
      center.clone().add(new THREE.Vector3(0, 0, half.z)),
      center.clone().add(new THREE.Vector3(0, 0, -half.z)),
    ];
    for (const point of points) {
      const projected = point.clone().project(capture.camera);
      if (projected.z < -1 || projected.z > 1 || Math.abs(projected.x) >= 0.98 || Math.abs(projected.y) >= 0.98) continue;
      const pixel = pixelForNdc(projected, capture.target.width, capture.target.height);
      const pixelNdc = ndcForPixelCenter(pixel.x, pixel.yBottom, capture.target.width, capture.target.height);
      captureRaycaster.setFromCamera(pixelNdc, capture.camera);
      const hit = captureRaycaster.intersectObject(mesh, false)[0];
      if (!hit) continue;
      const objectPosition = mesh.getWorldPosition(new THREE.Vector3());
      const objectWorldScale = mesh.getWorldScale(new THREE.Vector3());
      const localRadius = mesh.geometry.boundingSphere?.radius ?? 0;
      const projectedRadiusPx = localRadius * Math.max(objectWorldScale.x, objectWorldScale.y, objectWorldScale.z) /
        Math.max(0.01, capture.camera.getWorldPosition(new THREE.Vector3()).distanceTo(objectPosition)) *
        capture.target.height / (2 * Math.tan(THREE.MathUtils.degToRad(capture.camera.fov / 2)));
      cameraCandidates.push({ mesh, pixel, hit, projectedRadiusPx });
    }
  }
  cameraCandidates.sort((left, right) => right.projectedRadiusPx - left.projectedRadiusPx);
  const cameraCandidatesByPixel = new Map<string, typeof cameraCandidates>();
  for (const candidate of cameraCandidates) {
    const key = `${candidate.pixel.x}:${candidate.pixel.yBottom}`;
    const existing = cameraCandidatesByPixel.get(key);
    if (existing) existing.push(candidate);
    else cameraCandidatesByPixel.set(key, [candidate]);
  }

  let physicalCameraReflection: PhysicalCameraEvidence | null = null;
  let triedCameraPixels = 0;
  for (const candidates of cameraCandidatesByPixel.values()) {
    if (triedCameraPixels >= 20) break;
    triedCameraPixels += 1;
    const { pixel } = candidates[0];
    const groundGlassPixel = {
      x: capture.target.width - 1 - pixel.x,
      yBottom: pixel.yBottom,
    };
    const directNdc = ndcForPixelCenter(
      groundGlassPixel.x,
      groundGlassPixel.yBottom,
      frame.targets.scene.width,
      frame.targets.scene.height,
    );
    directRaycaster.setFromCamera(directNdc, directCamera);
    if (!directRaycaster.intersectObject(mirror, false)[0]) continue;
    const mirrorPixel = readRgba(frame.renderer, frame.targets.scene, groundGlassPixel.x, groundGlassPixel.yBottom);
    if (mirrorPixel[3] >= 0.5) continue;
    const depth01 = depthReader.sample(
      capture.target.depthTexture,
      (pixel.x + 0.5) / capture.target.width,
      (pixel.yBottom + 0.5) / capture.target.height,
    );
    if (depth01 <= 0 || depth01 >= 1) continue;
    const reconstructed = reconstructWorldPoint(
      capture.camera.projectionMatrixInverse,
      capture.camera.matrixWorld,
      pixel.x,
      pixel.yBottom,
      capture.target.width,
      capture.target.height,
      depth01,
    );
    const visibleCandidate = candidates.find((candidate) => distance(reconstructed, candidate.hit.point) < 0.01);
    if (!visibleCandidate) continue;
    const reflectedRadiance = readRgba(frame.renderer, capture.target, pixel.x, pixel.yBottom);
    if (!reflectedRadiance.slice(0, 3).some((channel) => channel > 0.02)) continue;
    physicalCameraReflection = {
      assemblyRoot: physicalCameraAssembly.name,
      sourceMesh: visibleCandidate.mesh.name,
      capturePixel: pixel,
      groundGlassPixel,
      physicalRayHitM: asMTuple(visibleCandidate.hit.point),
      reconstructedGpuPointM: asMTuple(reconstructed),
      gpuPointErrorM: distance(reconstructed, visibleCandidate.hit.point),
      reflectedRadiance,
      groundGlassMirrorRadiance: mirrorPixel,
      radianceDifferenceMax: rgbDifferenceMax(reflectedRadiance, mirrorPixel),
      directMirrorTagAlpha: mirrorPixel[3],
    };
    break;
  }
  if (!physicalCameraReflection) {
    throw new Error("No mounted physical View Camera surface was found in the reflected capture through the actual mirror aperture");
  }
  if (!clippingSentinelEvidence) throw new Error("The fixture did not publish its reflected source-clipping sentinel evidence");

  const context = frame.renderer.getContext();
  return {
    sceneId: mirrorShiftScene.id,
    backend: {
      webgl2: frame.renderer.capabilities.isWebGL2,
      colorBufferFloat: Boolean(context.getExtension("EXT_color_buffer_float")),
      reflectedDepthType: capture.target.depthTexture.type,
    },
    projection: {
      captureWidth: capture.target.width,
      captureHeight: capture.target.height,
      directWidth: frame.targets.scene.width,
      directHeight: frame.targets.scene.height,
    },
    sourceDepthAndFocus: samples,
    directMirrorFrame: {
      sourceMesh: mirrorFrame.name,
      pixel: directMirrorFramePixel,
      sourceTagAlpha: directMirrorFrameRadiance[3],
      sourceRadiance: directMirrorFrameRadiance,
      depth01: directMirrorFrameDepth01,
      physicalRayHitMm: asMmTuple(directMirrorFrameHit.point),
      reconstructedGpuPointM: asMTuple(reconstructedDirectMirrorFrame),
      gpuPointErrorM: distance(reconstructedDirectMirrorFrame, directMirrorFrameHit.point),
      gpuSignedCocMm: directMirrorFrameCocMm,
      cpuDirectSignedCocMm: cpuSignedCocAtMm(asMmTuple(directMirrorFrameHit.point)),
      cocStorageToleranceMm: cocStorageToleranceMm(frame),
      farGatherRadiance: directMirrorFrameFarGatherRadiance,
      nearGatherRadiance: directMirrorFrameNearGatherRadiance,
      compositePixel: directMirrorFrameCompositePixel,
      compositeRadiance: directMirrorFrameCompositeRadiance,
      apertureNeighbor: {
        pixel: edge.aperture,
        sourceRadiance: edge.apertureRadiance,
        primaryDepth01: aperturePrimaryDepth01,
        primaryPointErrorM: distance(reconstructedAperture, edge.aperturePoint),
        reflectedDepth01: apertureReflectedDepth01,
        gpuSignedCocMm: readSignedCocMm(frame, edge.aperture.x, apertureY),
        cpuSignedCocMm: apertureCpuCocMm,
      },
    },
    physicalCameraReflection,
    clippingSentinel: clippingSentinelEvidence,
  };
};

let depthReader: DepthReader | null = null;
let clippingSentinel: THREE.Mesh | null = null;
let proofCompleted = false;

const fail = (error: unknown): void => {
  if (proofCompleted) return;
  proofCompleted = true;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  document.body.setAttribute("data-proof-error", message);
  document.querySelector("#measurements")!.textContent = message;
};

let mountedScene: THREE.Scene | null = null;
const createClippingSentinel = (scene: THREE.Scene): THREE.Mesh => {
  const subject = scene.getObjectByName("mirror-shift-subject");
  const marker = scene.getObjectByName("mirror-shift-real-tall-marker");
  if (!(subject instanceof THREE.Group) || !(marker instanceof THREE.Mesh)) {
    throw new Error("The clipping sentinel requires the registered Mirror Shift subject and physical marker");
  }
  const physicalCameraOrigin = new THREE.Vector3(...vecToWorld(optics.lensCenterWorld));
  const reflectedCameraOrigin = reflectPointAcrossFixturePlane(physicalCameraOrigin);
  const markerCenter = marker.getWorldPosition(new THREE.Vector3());
  const sentinelPlaneZ = 4.9;
  const segmentT = (sentinelPlaneZ - reflectedCameraOrigin.z) /
    (markerCenter.z - reflectedCameraOrigin.z);
  if (!(segmentT > 0 && segmentT < 1)) {
    throw new Error("The wrong-side clipping sentinel placement must lie between the reflected viewpoint and marker");
  }
  const center = reflectedCameraOrigin.clone().lerp(markerCenter, segmentT);
  const direction = markerCenter.clone().sub(reflectedCameraOrigin).normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(direction, worldUp).normalize();
  const up = new THREE.Vector3().crossVectors(right, direction).normalize();
  if (right.lengthSq() < 0.99 || up.lengthSq() < 0.99) {
    throw new Error("The clipping sentinel orientation basis is degenerate");
  }
  const orientation = new THREE.Matrix4().makeBasis(right, up, direction);
  const sentinel = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 1.2, 0.04),
    new THREE.MeshBasicMaterial({
      color: "#ff00ff",
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: true,
      toneMapped: false,
    }),
  );
  sentinel.name = "mirror-shift-test-source-clipping-sentinel";
  sentinel.position.copy(center);
  sentinel.quaternion.setFromRotationMatrix(orientation);
  sentinel.userData.testFixtureOnly = true;
  sentinel.frustumCulled = false;
  subject.add(sentinel);
  scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(sentinel);
  const mirrorZ = vecToWorld(mirrorShiftGeometry.mirror.plane.point)[2];
  if (bounds.min.z <= mirrorZ + 0.1) {
    subject.remove(sentinel);
    sentinel.geometry.dispose();
    sentinel.material.dispose();
    throw new Error("The clipping sentinel must be wholly behind the mirror plane on the wrong source side");
  }
  return sentinel;
};

const prepareScene = (scene: THREE.Scene, renderer: THREE.WebGLRenderer): (() => void) => {
  depthReader?.dispose();
  mountedScene = scene;
  depthReader = createDepthReader(renderer);
  clippingSentinel?.parent?.remove(clippingSentinel);
  clippingSentinel?.geometry.dispose();
  if (clippingSentinel) {
    const materials = Array.isArray(clippingSentinel.material)
      ? clippingSentinel.material
      : [clippingSentinel.material];
    materials.forEach((material) => material.dispose());
  }
  clippingSentinel = createClippingSentinel(scene);
  return () => {
    depthReader?.dispose();
    depthReader = null;
    if (clippingSentinel) {
      clippingSentinel.parent?.remove(clippingSentinel);
      clippingSentinel.geometry.dispose();
      const materials = Array.isArray(clippingSentinel.material)
        ? clippingSentinel.material
        : [clippingSentinel.material];
      materials.forEach((material) => material.dispose());
      clippingSentinel = null;
    }
    mountedScene = null;
  };
};

const handleProbeFrame = (frame: GroundGlassDevelopmentProbeFrame): void => {
  if (!mountedScene) {
    fail(new Error("The production Mirror Shift subject is not mounted"));
    return;
  }
  if (proofCompleted) return;
  try {
    if (!depthReader) throw new Error("The fixture depth readback resources are not mounted");
    const proof = createEvidence(frame, mountedScene, depthReader);
    window.__mirrorShiftGroundGlassReflectionFocusProof = proof;
    document.body.setAttribute("data-proof-ready", "true");
    document.querySelector("#measurements")!.textContent = JSON.stringify(proof, null, 2);
    proofCompleted = true;
  } catch (error) {
    fail(error);
  }
};

const rootElement = document.getElementById("ground-glass");
if (!rootElement) throw new Error("Mirror Shift focus fixture root element is missing");
createRoot(rootElement).render(
  <GroundGlassRTT
    opticsState={optics}
    focalLengthMm={focalLengthMm}
    scene={mirrorShiftScene}
    widthPx={WIDTH}
    heightPx={HEIGHT}
    aperture={aperture}
    previewMode="raw"
    renderQuality="standard"
    channel="default"
    rendererGeneration={GENERATION}
    acceptedRequestIdentity={REQUEST}
    developmentHdrColor
    developmentPrepareScene={prepareScene}
    developmentProbeFrame={handleProbeFrame}
  />,
);
