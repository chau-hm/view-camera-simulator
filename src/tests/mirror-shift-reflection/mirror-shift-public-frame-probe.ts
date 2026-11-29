import * as THREE from "three";
import { computePhysicalBlurFootprint } from "../../core/optics/computePhysicalBlurFootprint";
import { decodeGroundGlassSignedCoC } from "../../render/groundGlassCocTarget";
import type { MirrorShiftPublicFrameProbe } from "../../render/GroundGlassRTT";

export type MirrorShiftPublicProbeIntent = Readonly<{
  id: string;
  cameraSamples: boolean;
  aperture?: boolean;
  distantSources?: boolean;
  /** Retain this completed display frame's amber landmark mask for a later crop comparison. */
  retainAmberPixels?: boolean;
  /** Compare an inspected output against a previously retained display frame. */
  compareToIntentId?: string;
}>;

export type MirrorShiftPublicProbeEvidence = Readonly<{
  intentId: string;
  requestId: string;
  frameId: string;
  controls: Readonly<{
    cameraPositionMm: number;
    frontShiftMm: number;
    previewMode: "raw" | "upright";
  }>;
  output: Readonly<{
    width: number;
    height: number;
    amberPixelCount: number;
    amberCentroid: Readonly<{ u: number; v: number }> | null;
    amberBounds: Readonly<{ minU: number; maxU: number; minV: number; maxV: number }> | null;
  }>;
  directCamera: MirrorShiftPublicFrameProbe["frame"]["camera"];
  distantBackground: ReturnType<typeof readDistantBackground> | null;
  cropCorrespondence: Readonly<{
    sourceIntentId: string;
    sourceAmberPixelCount: number;
    expectedAmberCentroid: Readonly<{ u: number; v: number }> | null;
  }> | null;
  aperture: Readonly<{
    width: number;
    height: number;
    pixelCount: number;
    centroidU: number;
    minU: number;
    maxU: number;
    minV: number;
    maxV: number;
  }> | null;
  rigOriginM: readonly number[] | null;
  inspectionWindow: Readonly<{
    active: boolean;
    centerU: number;
    centerV: number;
    widthFraction: number;
    heightFraction: number;
  }>;
  reflectedCapture: Readonly<{
    targetId: string;
    width: number;
    height: number;
    cameraProjection: readonly number[];
    cameraNear: number;
    cameraFar: number;
    cameraWorld: readonly number[];
    candidatePixelCount: number;
    aperturePixelCount: number;
    clearance?: Readonly<{
      meshCount: number;
      translucentMeshCount: number;
      overlappingMeshCount: number;
      clearancePx: number;
      bodyBoundsMm: Readonly<{ min: number[]; max: number[] }>;
    }>;
    cameraSourceSamples: readonly Readonly<{
      meshName: string;
      capturePixel: Readonly<{ x: number; yBottom: number }>;
      groundGlassPixel: Readonly<{ x: number; yBottom: number }>;
      apertureTagAlpha: number;
      depth01: number;
      sourcePointErrorM: number;
      reflectedRadiance: readonly number[];
      groundGlassRadiance: readonly number[];
      radianceDifferenceMax: number;
    }>[];
  }> | null;
}>;

type ProbeWindow = Window & {
  __mirrorShiftPublicProbeIntent?: MirrorShiftPublicProbeIntent | null;
  __mirrorShiftPublicProbeEvidence?: Record<string, MirrorShiftPublicProbeEvidence>;
  __mirrorShiftPublicProbeError?: string | null;
  __mirrorShiftPublicProbeReady?: boolean;
  __mirrorShiftPublicProbeDispose?: () => void;
};

type AmberMask = Readonly<{
  width: number;
  height: number;
  pixelIndices: Uint32Array;
}>;

type RenderTargetPixels = Readonly<{
  data: Float32Array | Uint16Array | Uint8Array;
  value: (index: number) => number;
}>;

type CameraMeshCandidate = Readonly<{
  mesh: THREE.Mesh;
  pixel: Readonly<{ x: number; yBottom: number }>;
  hit: THREE.Intersection<THREE.Object3D>;
  projectedRadiusPx: number;
}>;

const PROBE_EVENT = "vcs:mirror-shift-public-frame-probe";
const MAX_CAMERA_SAMPLE_PIXELS = 48;

const readTarget = (
  renderer: THREE.WebGLRenderer,
  target: THREE.WebGLRenderTarget,
): RenderTargetPixels => {
  const count = target.width * target.height * 4;
  if (target.texture.type === THREE.HalfFloatType) {
    const data = new Uint16Array(count);
    renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, data);
    return { data, value: (index) => THREE.DataUtils.fromHalfFloat(data[index] ?? 0) };
  }
  if (target.texture.type === THREE.FloatType) {
    const data = new Float32Array(count);
    renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, data);
    return { data, value: (index) => data[index] ?? 0 };
  }
  const data = new Uint8Array(count);
  renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, data);
  return { data, value: (index) => (data[index] ?? 0) / 255 };
};

const readPixel = (
  pixels: RenderTargetPixels,
  width: number,
  x: number,
  yBottom: number,
): readonly [number, number, number, number] => {
  const index = (yBottom * width + x) * 4;
  return [pixels.value(index), pixels.value(index + 1), pixels.value(index + 2), pixels.value(index + 3)];
};

/** Raycaster applies the selected material's side and geometry draw range. */
const nearestOpaqueReflectedHit = (
  ray: THREE.Raycaster,
  meshes: THREE.Mesh[],
  mirrorPlaneZ: number,
): THREE.Intersection | undefined => {
  return ray.intersectObjects(meshes, false).find(({ object, point, face }) => {
    if (!(object instanceof THREE.Mesh) || point.z > mirrorPlaneZ + 1e-7) return false;
    const material = Array.isArray(object.material) ? object.material[face?.materialIndex ?? 0] : object.material;
    return material?.visible && material.depthWrite && !material.transparent &&
      material.alphaTest === 0 && material.opacity === 1;
  });
};

export const nearestOpaqueReflectedSource = (
  ray: THREE.Raycaster, meshes: THREE.Mesh[], mirrorPlaneZ: number,
): THREE.Object3D | undefined => nearestOpaqueReflectedHit(ray, meshes, mirrorPlaneZ)?.object;

const reflectedOpaqueCandidates = (root: THREE.Object3D, includeHiddenRoot = false): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.name === "mirror-shift-mirror-surface") return;
    for (let node: THREE.Object3D | null = object; node; node = node.parent) {
      if (node.userData.teachingOverlay === true || (!node.visible && (node !== root || !includeHiddenRoot))) return;
      if (node === root) break;
    }
    meshes.push(object);
  });
  return meshes;
};

const collectReflectedStoolMask = (
  probe: MirrorShiftPublicFrameProbe,
  pixels: RenderTargetPixels,
  primary: RenderTargetPixels,
): AmberMask => {
  const { frame, previewMode, scene } = probe;
  const capture = frame.mirrorShiftReflection;
  if (!capture) throw new Error("The stool reference requires a completed reflected raster");
  const { width, height } = frame.targets.composite;
  const room = scene.getObjectByName("mirror-shift-subject");
  const receiver = room?.getObjectByName("mirror-shift-mirror-surface");
  if (!room || !receiver) throw new Error("The mounted room and mirror aperture are required");
  const sources = [...reflectedOpaqueCandidates(room), ...reflectedOpaqueCandidates(probe.body, true)];
  const stoolParts = sources.filter(({ name }) => name === "mirror-shift-real-round-stool" ||
    name === "mirror-shift-stool-leg" || name === "mirror-shift-stool-stretcher");
  const stoolSet = new Set<THREE.Object3D>(stoolParts);
  if (!stoolParts.length) throw new Error("The mounted physical stool is missing");
  const mirrorPlaneZ = receiver.getWorldPosition(new THREE.Vector3()).z;

  const bounds = new THREE.Box2();
  for (const part of stoolParts) bounds.union(projectRawMeshBounds(part, capture.camera, 1));
  const ray = new THREE.Raycaster();
  const uv = new THREE.Vector2();
  const ndc = new THREE.Vector2();
  const indices: number[] = [];
  const sourceWidth = frame.targets.scene.width;
  const sourceHeight = frame.targets.scene.height;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const v = (y + 0.5) / height;
      // Reflected raster X reverses the photographic source X. Raw then
      // reverses both axes when displaying that source.
      uv.set(previewMode === "raw" ? u : 1 - u, previewMode === "raw" ? 1 - v : v);
      if (!bounds.containsPoint(uv)) continue;
      const [red, green, blue] = readPixel(pixels, width, x, y);
      if (red < 0.025 || red <= green * 1.18 || green <= blue * 1.12) continue;
      const sourceX = Math.floor((1 - uv.x) * sourceWidth);
      const sourceY = Math.floor(uv.y * sourceHeight);
      if (readPixel(primary, sourceWidth, sourceX, sourceY)[3] >= 0.5) continue;
      ray.setFromCamera(ndc.copy(uv).multiplyScalar(2).addScalar(-1), capture.camera);
      const nearest = nearestOpaqueReflectedSource(ray, sources, mirrorPlaneZ);
      if (nearest && stoolSet.has(nearest)) indices.push(y * width + x);
    }
  }
  return { width, height, pixelIndices: Uint32Array.from(indices) };
};

const analyzeAmberLandmark = ({ width, height, pixelIndices }: AmberMask): MirrorShiftPublicProbeEvidence["output"] => {
  let sumU = 0;
  let sumV = 0;
  let minU = 1;
  let maxU = 0;
  let minV = 1;
  let maxV = 0;
  for (const pixel of pixelIndices) {
    const u = (pixel % width + 0.5) / width;
    const v = 1 - (Math.floor(pixel / width) + 0.5) / height;
    sumU += u;
    sumV += v;
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  const count = pixelIndices.length;
  return {
    width,
    height,
    amberPixelCount: count,
    amberCentroid: count > 0 ? { u: sumU / count, v: sumV / count } : null,
    amberBounds: count > 0 ? { minU, maxU, minV, maxV } : null,
  };
};

const analyzeAmberInRawInspectionCrop = (
  mask: AmberMask,
  window: MirrorShiftPublicProbeEvidence["inspectionWindow"],
  sourceIntentId: string,
): MirrorShiftPublicProbeEvidence["cropCorrespondence"] => {
  if (!window.active) throw new Error("Inspection crop comparison requires an active crop");
  // GroundGlassRTT receives the inspection window after the renderer maps it
  // from displayed coordinates into RTT source coordinates. Raw's final
  // composite rotates that source crop by 180 degrees, so invert its center
  // to select the same region in the retained public Raw frame.
  const centerU = 1 - window.centerU;
  const centerV = 1 - window.centerV;
  const left = centerU - window.widthFraction / 2;
  const top = centerV - window.heightFraction / 2;
  let count = 0;
  let sumU = 0;
  let sumV = 0;
  for (const pixelIndex of mask.pixelIndices) {
    const x = pixelIndex % mask.width;
    const yBottom = Math.floor(pixelIndex / mask.width);
    const sourceU = (x + 0.5) / mask.width;
    const sourceV = (mask.height - yBottom - 0.5) / mask.height;
    const localU = (sourceU - left) / window.widthFraction;
    const localV = (sourceV - top) / window.heightFraction;
    if (localU < 0 || localU >= 1 || localV < 0 || localV >= 1) continue;
    count += 1;
    sumU += localU;
    sumV += localV;
  }
  return {
    sourceIntentId,
    sourceAmberPixelCount: count,
    expectedAmberCentroid: count > 0 ? { u: sumU / count, v: sumV / count } : null,
  };
};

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
      return result[0] ?? Number.NaN;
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
  point.multiplyScalar(1 / point.w).applyMatrix4(camera.matrixWorld);
  return new THREE.Vector3(point.x, point.y, point.z);
};

const rawApertureLandmark = (
  pixels: RenderTargetPixels,
  width: number,
  height: number,
): NonNullable<MirrorShiftPublicProbeEvidence["aperture"]> => {
  let pixelCount = 0;
  let sumU = 0;
  let minU = 1;
  let maxU = 0;
  let minV = 1;
  let maxV = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!(pixels.value((y * width + x) * 4 + 3) < 0.5)) continue;
      // Raw flips primary X. Use texel centers in the same displayed U as the Stool.
      const u = (width - x - 0.5) / width;
      const v = (y + 0.5) / height;
      pixelCount += 1;
      sumU += u;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
  }
  if (pixelCount === 0) throw new Error("The primary frame has no visible reflective aperture tag");
  return { width, height, pixelCount, centroidU: sumU / pixelCount, minU, maxU, minV, maxV };
};

export const projectRawMeshBounds = (
  mesh: THREE.Mesh,
  camera: THREE.PerspectiveCamera,
  horizontalSign: number,
): THREE.Box2 => {
  if (mesh instanceof THREE.InstancedMesh || mesh instanceof THREE.SkinnedMesh ||
    Object.keys(mesh.geometry.morphAttributes).length > 0) {
    throw new Error("The clearance reference requires static geometry bounds");
  }
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox;
  if (!box || box.isEmpty()) throw new Error("Empty geometry in the clearance reference");
  const mvp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    .multiply(mesh.matrixWorld);
  const bounds = new THREE.Box2();
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const clip = new THREE.Vector4(x, y, z, 1).applyMatrix4(mvp);
        // Projection extrema are bounded by corner projections only when the
        // complete box has positive W. Fail explicitly for a near-plane crossing.
        if (!(clip.w > 0 && clip.z >= -clip.w) || !clip.toArray().every(Number.isFinite)) {
          throw new Error("Camera clearance is inconclusive at the near clip boundary");
        }
        bounds.expandByPoint(new THREE.Vector2((1 + horizontalSign * clip.x / clip.w) / 2, (1 + clip.y / clip.w) / 2));
      }
    }
  }
  return bounds;
};

const readCameraClearance = (
  body: THREE.Group,
  mirror: THREE.Mesh,
  direct: THREE.PerspectiveCamera,
  reflected: THREE.PerspectiveCamera,
  aperture: NonNullable<MirrorShiftPublicProbeEvidence["aperture"]>,
) => {
  const apertureBounds = projectRawMeshBounds(mirror, direct, -1)
    .intersect(new THREE.Box2(new THREE.Vector2(0, 0), new THREE.Vector2(1, 1)));
  if (apertureBounds.isEmpty() ||
      aperture.minU < apertureBounds.min.x - 1 / aperture.width ||
      aperture.maxU > apertureBounds.max.x + 1 / aperture.width ||
      aperture.minV < apertureBounds.min.y - 1 / aperture.height ||
      aperture.maxV > apertureBounds.max.y + 1 / aperture.height) {
    throw new Error("The projected receiver does not enclose the rendered aperture landmark");
  }
  const bodyBounds = new THREE.Box3();
  let meshCount = 0;
  let translucentMeshCount = 0;
  let overlappingMeshCount = 0;
  let clearancePx = Infinity;
  body.traverse((object) => {
    // The actual capture excludes teaching ancestors and temporarily shows the
    // body root. Include even invisible or translucent physical meshes here.
    for (let ancestor: THREE.Object3D | null = object; ancestor; ancestor = ancestor.parent) {
      if (ancestor.userData.teachingOverlay === true) return;
    }
    if (object instanceof THREE.Line || object instanceof THREE.Points || object instanceof THREE.Sprite) {
      throw new Error("Unbounded physical renderable in the camera clearance reference");
    }
    if (!(object instanceof THREE.Mesh)) return;
    meshCount += 1;
    bodyBounds.expandByObject(object, true);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.some((material) => material.transparent || material.opacity < 1)) translucentMeshCount += 1;
    // Capture X already matches displayed Raw X (raster parity followed by Raw).
    const projected = projectRawMeshBounds(object, reflected, 1);
    if (projected.intersectsBox(apertureBounds)) overlappingMeshCount += 1;
    const horizontalGap = Math.max(apertureBounds.min.x - projected.max.x, projected.min.x - apertureBounds.max.x, 0);
    const verticalGap = Math.max(apertureBounds.min.y - projected.max.y, projected.min.y - apertureBounds.max.y, 0);
    clearancePx = Math.min(clearancePx, Math.hypot(horizontalGap * aperture.width, verticalGap * aperture.height));
  });
  if (meshCount === 0) throw new Error("The mounted reflection body contains no physical meshes");
  const bodyBoundsMm = {
    min: bodyBounds.min.multiplyScalar(1000).toArray(),
    max: bodyBounds.max.multiplyScalar(1000).toArray(),
  };
  return { meshCount, translucentMeshCount, overlappingMeshCount, clearancePx, bodyBoundsMm };
};

const getCameraMeshCandidates = (
  scene: THREE.Scene,
  body: THREE.Group,
  capture: NonNullable<MirrorShiftPublicFrameProbe["frame"]["mirrorShiftReflection"]>,
): CameraMeshCandidate[] => {
  scene.updateMatrixWorld(true);
  capture.camera.updateWorldMatrix(true, false);
  const currentAssemblies: THREE.Object3D[] = [];
  scene.traverse((object) => {
    if (object.userData.cameraAssemblyRoot === true && object.userData.cameraVariant === "current") {
      currentAssemblies.push(object);
    }
  });
  const assembly = currentAssemblies.find((candidate) => {
    for (let current: THREE.Object3D | null = candidate; current; current = current.parent) {
      if (current === body) return true;
    }
    return false;
  });
  if (!assembly) throw new Error("The actual current View Camera assembly is not mounted beneath the reflected capture body");

  const meshes: THREE.Mesh[] = [];
  assembly.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.visible) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.length === 0 || materials.every((candidate) =>
      !candidate.visible || candidate.transparent || candidate.opacity < 0.9)) return;
    meshes.push(object);
  });

  const raycaster = new THREE.Raycaster();
  const candidates: CameraMeshCandidate[] = [];
  const width = capture.target.width;
  const height = capture.target.height;
  for (const mesh of meshes) {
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
    const worldPosition = mesh.getWorldPosition(new THREE.Vector3());
    const worldScale = mesh.getWorldScale(new THREE.Vector3());
    const localRadius = mesh.geometry.boundingSphere?.radius ?? 0;
    const distanceToCamera = Math.max(
      0.01,
      capture.camera.getWorldPosition(new THREE.Vector3()).distanceTo(worldPosition),
    );
    const projectedRadiusPx = localRadius * Math.max(worldScale.x, worldScale.y, worldScale.z) /
      distanceToCamera * height / (2 * Math.tan(THREE.MathUtils.degToRad(capture.camera.fov / 2)));

    for (const point of points) {
      const ndc = point.clone().project(capture.camera);
      if (ndc.z < -1 || ndc.z > 1 || Math.abs(ndc.x) >= 0.98 || Math.abs(ndc.y) >= 0.98) continue;
      const pixel = {
        x: Math.max(0, Math.min(width - 1, Math.floor((ndc.x * 0.5 + 0.5) * width))),
        yBottom: Math.max(0, Math.min(height - 1, Math.floor((ndc.y * 0.5 + 0.5) * height))),
      };
      const pixelNdc = new THREE.Vector2(
        ((pixel.x + 0.5) / width) * 2 - 1,
        ((pixel.yBottom + 0.5) / height) * 2 - 1,
      );
      raycaster.setFromCamera(pixelNdc, capture.camera);
      const hit = raycaster.intersectObject(mesh, false)[0];
      if (hit) candidates.push({ mesh, pixel, hit, projectedRadiusPx });
    }
  }
  return candidates;
};

const readDirectCamera = (camera: MirrorShiftPublicFrameProbe["frame"]["camera"]) => {
  const directCamera = new THREE.PerspectiveCamera();
  directCamera.near = camera.near;
  directCamera.far = camera.far;
  directCamera.projectionMatrix.fromArray([...camera.projectionMatrix]);
  directCamera.projectionMatrixInverse.fromArray([...camera.projectionMatrixInverse]);
  directCamera.matrixWorld.fromArray([...camera.matrixWorld]);
  directCamera.matrixWorldInverse.fromArray([...camera.matrixWorldInverse]);
  directCamera.matrixAutoUpdate = false;
  return directCamera;
};

const candidateBackgroundRefs = [
  { category: "rear-furnishing", names: ["mirror-shift-bookcase-back", "mirror-shift-bookcase-shelf", "mirror-shift-print-matte"] },
  { category: "rear-wall", names: ["mirror-shift-rear-wall"] },
] as const;

// Use the mounted mirror plane as the independent reference. Its normal is
// world Z in this scene, so reflection flips only the relative Z coordinate.
const reflectedAcrossMountedMirror = (point: THREE.Vector3, planeZ: number) =>
  new THREE.Vector3(point.x, point.y, 2 * planeZ - point.z);

const readDistantBackground = (
  probe: MirrorShiftPublicFrameProbe,
  depthReader: DepthReader,
  primaryPixels: RenderTargetPixels,
  compositePixels: RenderTargetPixels,
) => {
  const { frame, scene, body, previewMode } = probe;
  const capture = frame.mirrorShiftReflection;
  const room = scene.getObjectByName("mirror-shift-subject");
  const mirror = room?.getObjectByName("mirror-shift-mirror-surface");
  const dof = frame.physical.dof;
  if (!capture?.target.depthTexture || !room || !(mirror instanceof THREE.Mesh) || !dof) {
    throw new Error("Distant source evidence needs the mounted studio, capture depth and physical DOF");
  }
  if (capture.target.depthTexture.type !== THREE.UnsignedIntType || frame.depthTexture?.type !== THREE.UnsignedIntType) {
    throw new Error("The distant-source quantization reference requires 24-bit scene and reflected depth");
  }
  const reflectedDepthTexture = capture.target.depthTexture;
  const { width, height } = frame.targets.scene;
  if ([capture.target, frame.cocTarget, frame.targets.composite].some(
    (target) => target.width !== width || target.height !== height,
  )) throw new Error("Distant correspondence requires matching primary, reflected, CoC and display texel grids");
  const sources = [...reflectedOpaqueCandidates(room), ...reflectedOpaqueCandidates(body, true)];
  const planeZ = mirror.getWorldPosition(new THREE.Vector3()).z;
  const direct = readDirectCamera(frame.camera);
  const reflected = capture.camera;
  const directRay = new THREE.Raycaster();
  const reflectedRay = new THREE.Raycaster();
  const reflectionPixels = readTarget(frame.renderer, capture.target);
  const cocPixels = readTarget(frame.renderer, frame.cocTarget);
  const offsets = [[-2, 0], [2, 0], [0, -2], [0, 2]] as const;
  const ndcAt = (x: number, y: number) => new THREE.Vector2(
    (x + 0.5) / width * 2 - 1, (y + 0.5) / height * 2 - 1,
  );
  const hitAt = (x: number, y: number) => {
    reflectedRay.setFromCamera(ndcAt(x, y), reflected);
    // The reference ray deliberately ignores the camera far plane so the old
    // range still identifies the same physical source and reports clear depth.
    return nearestOpaqueReflectedHit(reflectedRay, sources, planeZ);
  };
  const primaryAt = (captureX: number, y: number) => readPixel(primaryPixels, width, width - 1 - captureX, y);
  const asMillimetres = ({ x, y, z }: { x: number; y: number; z: number }) =>
    ({ x: x * 1000, y: y * 1000, z: z * 1000 });
  const cocAt = (point: THREE.Vector3) => {
    const filmPoint = asMillimetres(dof.film.planePointWorldM);
    return computePhysicalBlurFootprint({
      objectPoint: asMillimetres(point),
      lensCenter: asMillimetres(dof.lens.centerWorldM),
      lensPlaneNormal: dof.lens.planeNormal,
      lensPlaneBasisX: dof.lens.planeBasisX,
      lensPlaneBasisY: dof.lens.planeBasisY,
      filmPlane: {
        point: filmPoint,
        normal: dof.film.planeNormal,
        distance: new THREE.Vector3().copy(dof.film.planeNormal).dot(new THREE.Vector3().copy(filmPoint)),
      },
      filmPlaneBasisX: dof.film.planeBasisX,
      filmPlaneBasisY: dof.film.planeBasisY,
      focalLengthMm: dof.optics.focalLengthMm,
      apertureFNumber: dof.optics.apertureFNumber,
    }).signedCoCDiameterMm;
  };

  const samples = candidateBackgroundRefs.map(({ category, names }) => {
    // Sample inside stable patches away from face boundaries. Stop as soon
    // as each independently identified surface has a representative texel.
    for (let y = Math.floor(height * 0.7); y > height * 0.23; y -= 5) {
      for (let x = Math.floor(width * 0.22); x < width * 0.80; x += 5) {
        const primary = primaryAt(x, y);
        if (primary[3] >= 0.5) continue;
        const hit = hitAt(x, y);
        if (!hit || !names.some((name) => name === hit.object.name)) continue;
        if (!offsets.every(([dx, dy]) => primaryAt(x + dx, y + dy)[3] < 0.5 &&
          hitAt(x + dx, y + dy)?.object === hit.object)) continue;
        const primaryX = width - 1 - x;
        directRay.setFromCamera(ndcAt(primaryX, y), direct);
        const mirrorHit = directRay.intersectObject(mirror, false)[0];
        if (!mirrorHit) continue;

        const apparent = reflectedAcrossMountedMirror(hit.point, planeZ);
        const reflectedNdc = hit.point.clone().project(reflected);
        const directNdc = apparent.clone().project(direct);
        const depth01 = depthReader.sample(reflectedDepthTexture, (x + 0.5) / width, (y + 0.5) / height);
        const reconstructed = depth01 < 1 ? reconstructWorldPoint(reflected, x, y, width, height, depth01) : null;
        const reconstructedApparent = reconstructed && reflectedAcrossMountedMirror(reconstructed, planeZ);
        const directReconstruction = depth01 < 1 ? reconstructWorldPoint(direct, primaryX, y, width, height, depth01) : null;
        const radiance = readPixel(reflectionPixels, width, x, y);
        const compositePixel = previewMode === "raw" ? [x, height - 1 - y] as const : [primaryX, y] as const;

        // Two 24-bit depth increments mapped through the actual inverse
        // projection, plus 1 mm for Float32 matrix and shader arithmetic.
        const adjacentDepth = Math.min(1, (directNdc.z + 1) / 2 + 2 / (2 ** 24 - 1));
        const expectedDepthNeighbor = reconstructWorldPoint(reflected, x, y, width, height, adjacentDepth);
        const depthToleranceM = expectedDepthNeighbor.distanceTo(hit.point) + 0.001;
        return {
          category,
          meshName: hit.object.name,
          physicalM: hit.point.toArray(),
          apparentM: apparent.toArray(),
          reflectedNdc: reflectedNdc.toArray(),
          directNdc: directNdc.toArray(),
          reflectedDepthM: -hit.point.clone().applyMatrix4(reflected.matrixWorldInverse).z,
          directDepthM: -apparent.clone().applyMatrix4(direct.matrixWorldInverse).z,
          projectedDepth01: (directNdc.z + 1) / 2,
          capturePixel: [x, y],
          primaryPixel: [primaryX, y],
          displayPixel: compositePixel,
          apertureTagAlpha: primary[3],
          mirrorHitM: mirrorHit.point.toArray(),
          depth01,
          reconstructedM: reconstructed?.toArray() ?? null,
          reconstructedApparentM: reconstructedApparent?.toArray() ?? null,
          sourceErrorM: reconstructed?.distanceTo(hit.point) ?? null,
          apparentErrorM: reconstructedApparent?.distanceTo(apparent) ?? null,
          directDepthErrorM: directReconstruction?.distanceTo(apparent) ?? null,
          depthToleranceM,
          reflectedRadiance: radiance,
          primaryRadiance: primary,
          radianceDifference: Math.max(...radiance.slice(0, 3).map((channel, i) => Math.abs(channel - primary[i]!))),
          display: readPixel(compositePixels, width, ...compositePixel),
          cpuCocMm: cocAt(apparent),
          mirrorSurfaceCocMm: cocAt(mirrorHit.point),
          gpuCocMm: decodeGroundGlassSignedCoC(
            readPixel(cocPixels, width, primaryX, y)[0], frame.cocStorageFormat, frame.cocStorageMaxMm,
          ),
        };
      }
    }
    throw new Error(`No visible physical ${category} reference rays cross the aperture`);
  });
  const rearWall = room.getObjectByName("mirror-shift-rear-wall");
  if (!rearWall) throw new Error("The physical rear wall is missing");
  const wallBox = new THREE.Box3().setFromObject(rearWall);
  const rearPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -wallBox.min.z);
  const readOpenCeiling = () => {
    for (let y = Math.floor(height * 0.9); y > height * 0.55; y -= 6) {
      for (let x = Math.floor(width * 0.22); x < width * 0.80; x += 6) {
        if (primaryAt(x, y)[3] >= 0.5 || hitAt(x, y)) continue;
        const crossing = reflectedRay.ray.intersectPlane(rearPlane, new THREE.Vector3());
        if (!crossing || crossing.y <= wallBox.max.y ||
          crossing.x < wallBox.min.x || crossing.x > wallBox.max.x) continue;
        return {
          capturePixel: [x, y],
          crossingM: crossing.toArray(),
          wallTopM: wallBox.max.y,
          depth01: depthReader.sample(reflectedDepthTexture, (x + 0.5) / width, (y + 0.5) / height),
        };
      }
    }
    return null;
  };
  return {
    quality: frame.renderQuality,
    width,
    height,
    direct: frame.camera,
    reflected: {
      near: reflected.near,
      far: reflected.far,
      projectionMatrix: reflected.projectionMatrix.toArray(),
      projectionMatrixInverse: reflected.projectionMatrixInverse.toArray(),
      matrixWorld: reflected.matrixWorld.toArray(),
      matrixWorldInverse: reflected.matrixWorldInverse.toArray(),
    },
    directDepthType: frame.depthTexture?.type ?? null,
    reflectedDepthType: capture.target.depthTexture.type,
    depthSource: frame.depthSource,
    webgl2: frame.renderer.getContext() instanceof WebGL2RenderingContext,
    cocStorageFormat: frame.cocStorageFormat,
    cocToleranceMm: frame.cocStorageFormat === "half-float-mm" ? 0.002 : frame.cocStorageMaxMm / 254,
    optics: dof.optics,
    samples,
    openCeiling: readOpenCeiling(),
  };
};

const readCameraSourceEvidence = (
  probe: MirrorShiftPublicFrameProbe,
  depthReader: DepthReader,
  targetPixels: RenderTargetPixels,
  aperture: NonNullable<MirrorShiftPublicProbeEvidence["aperture"]>,
): NonNullable<MirrorShiftPublicProbeEvidence["reflectedCapture"]> => {
  const { frame, scene, body } = probe;
  const capture = frame.mirrorShiftReflection;
  if (!capture?.target.depthTexture) throw new Error("The public Mirror Shift frame lacks reflected color/depth resources");
  if (capture.target.texture.type !== frame.targets.composite.texture.type) {
    throw new Error("The reflected and final output targets use different color storage types");
  }
  const mirror = scene.getObjectByName("mirror-shift-mirror-surface");
  if (!(mirror instanceof THREE.Mesh)) throw new Error("The public Mirror Shift subject has no mounted mirror aperture");

  const directCamera = readDirectCamera(frame.camera);

  const candidates = getCameraMeshCandidates(scene, body, capture);
  const pixelsByCoordinate = new Map<string, CameraMeshCandidate[]>();
  for (const candidate of candidates) {
    const key = `${candidate.pixel.x}:${candidate.pixel.yBottom}`;
    const bucket = pixelsByCoordinate.get(key);
    if (bucket) bucket.push(candidate);
    else pixelsByCoordinate.set(key, [candidate]);
  }
  const rankedPixels = [...pixelsByCoordinate.values()]
    .map((bucket) => ({ bucket, radius: Math.max(...bucket.map((candidate) => candidate.projectedRadiusPx)) }))
    .sort((left, right) => right.radius - left.radius)
    .slice(0, MAX_CAMERA_SAMPLE_PIXELS);
  const reflectionPixels = readTarget(frame.renderer, capture.target);
  const directRaycaster = new THREE.Raycaster();
  let aperturePixelCount = 0;
  const cameraSourceSamples: NonNullable<MirrorShiftPublicProbeEvidence["reflectedCapture"]>["cameraSourceSamples"][number][] = [];

  for (const { bucket } of rankedPixels) {
    const pixel = bucket[0]!.pixel;
    const glassPixel = {
      x: frame.targets.scene.width - 1 - Math.floor((pixel.x + 0.5) / capture.target.width * frame.targets.scene.width),
      yBottom: Math.floor((pixel.yBottom + 0.5) / capture.target.height * frame.targets.scene.height),
    };
    const directNdc = new THREE.Vector2(
      ((glassPixel.x + 0.5) / frame.targets.scene.width) * 2 - 1,
      ((glassPixel.yBottom + 0.5) / frame.targets.scene.height) * 2 - 1,
    );
    directRaycaster.setFromCamera(directNdc, directCamera);
    const directMirrorHit = directRaycaster.intersectObject(mirror, false)[0];
    const directRadiance = readPixel(targetPixels, frame.targets.scene.width, glassPixel.x, glassPixel.yBottom);
    const tagAlpha = directRadiance[3];
    if (directMirrorHit && tagAlpha < 0.5) aperturePixelCount += 1;
    if (!directMirrorHit || tagAlpha >= 0.5) continue;

    const depth01 = depthReader.sample(
      capture.target.depthTexture,
      (pixel.x + 0.5) / capture.target.width,
      (pixel.yBottom + 0.5) / capture.target.height,
    );
    if (!(depth01 > 0 && depth01 < 1)) continue;
    const reconstructed = reconstructWorldPoint(
      capture.camera,
      pixel.x,
      pixel.yBottom,
      capture.target.width,
      capture.target.height,
      depth01,
    );
    const visibleCameraCandidate = bucket.find((candidate) => reconstructed.distanceTo(candidate.hit.point) < 0.01);
    if (!visibleCameraCandidate) continue;

    const reflectedRadiance = readPixel(reflectionPixels, capture.target.width, pixel.x, pixel.yBottom);
    const radianceDifferenceMax = Math.max(
      Math.abs(reflectedRadiance[0] - directRadiance[0]),
      Math.abs(reflectedRadiance[1] - directRadiance[1]),
      Math.abs(reflectedRadiance[2] - directRadiance[2]),
    );
    cameraSourceSamples.push({
      meshName: visibleCameraCandidate.mesh.name,
      capturePixel: pixel,
      groundGlassPixel: glassPixel,
      apertureTagAlpha: tagAlpha,
      depth01,
      sourcePointErrorM: reconstructed.distanceTo(visibleCameraCandidate.hit.point),
      reflectedRadiance,
      groundGlassRadiance: directRadiance,
      radianceDifferenceMax,
    });
  }

  return {
    targetId: capture.target.texture.uuid,
    width: capture.target.width,
    height: capture.target.height,
    cameraProjection: capture.camera.projectionMatrix.toArray(),
    cameraNear: capture.camera.near,
    cameraFar: capture.camera.far,
    cameraWorld: capture.camera.matrixWorld.toArray(),
    candidatePixelCount: rankedPixels.length,
    aperturePixelCount,
    clearance: readCameraClearance(body, mirror, directCamera, capture.camera, aperture),
    cameraSourceSamples,
  };
};

const readPublicControls = () => {
  const position = document.querySelector<HTMLInputElement>('input[aria-label="Camera Position"]');
  const frontShift = document.querySelector<HTMLInputElement>('input[aria-label="Front Shift"]');
  const checkedRadio = [...document.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
    .find((radio) => {
      const label = radio.closest("label")?.textContent?.trim() ?? "";
      return radio.checked && (label.includes("Raw Ground Glass") || label.includes("Upright Assist"));
    });
  const checkedLabel = checkedRadio?.closest("label")?.textContent?.trim() ?? "";
  return {
    cameraPositionMm: Number(position?.value),
    frontShiftMm: Number(frontShift?.value),
    previewMode: checkedLabel.includes("Upright Assist") ? "upright" as const : "raw" as const,
  };
};

export const installMirrorShiftPublicFrameProbeCollector = (): void => {
  const probeWindow = window as ProbeWindow;
  if (probeWindow.__mirrorShiftPublicProbeReady) return;
  probeWindow.__mirrorShiftPublicProbeEvidence ??= {};
  let depthReader: DepthReader | null = null;
  let depthReaderRenderer: THREE.WebGLRenderer | null = null;
  const retainedAmberMasks = new Map<string, AmberMask>();

  const dispose = () => {
    depthReader?.dispose();
    depthReader = null;
    depthReaderRenderer = null;
    retainedAmberMasks.clear();
  };
  probeWindow.__mirrorShiftPublicProbeDispose = dispose;

  const handleFrame = (event: Event) => {
    const intent = probeWindow.__mirrorShiftPublicProbeIntent;
    if (!intent || probeWindow.__mirrorShiftPublicProbeEvidence?.[intent.id]) return;
    try {
      const probe = (event as CustomEvent<MirrorShiftPublicFrameProbe>).detail;
      if (probe.frame.request.sceneId !== "mirror-shift" || probe.frame.request.channelId !== "default") return;

      const controls = readPublicControls();
      if (!Number.isFinite(controls.cameraPositionMm) || !Number.isFinite(controls.frontShiftMm)) return;
      if (controls.previewMode !== probe.previewMode) return;
      const source = probe.frame.targets.scene;
      const sourcePixels = readTarget(probe.frame.renderer, source);
      const frameOutput = readTarget(probe.frame.renderer, probe.frame.targets.composite);
      const stoolMask = collectReflectedStoolMask(probe, frameOutput, sourcePixels);
      const output = analyzeAmberLandmark(stoolMask);
      if (intent.retainAmberPixels) retainedAmberMasks.set(intent.id, stoolMask);
      let cropCorrespondence: MirrorShiftPublicProbeEvidence["cropCorrespondence"] = null;
      if (intent.compareToIntentId) {
        const retainedMask = retainedAmberMasks.get(intent.compareToIntentId);
        if (!retainedMask) throw new Error(`Retained Raw amber pixels ${intent.compareToIntentId} are missing`);
        cropCorrespondence = analyzeAmberInRawInspectionCrop(
          retainedMask,
          probe.inspectionWindow,
          intent.compareToIntentId,
        );
      }
      let reflectedCapture: MirrorShiftPublicProbeEvidence["reflectedCapture"] = null;
      const needsAperture = intent.cameraSamples || intent.aperture;
      if (needsAperture && probe.previewMode !== "raw") throw new Error("The aperture reference uses Raw framing");
      const aperture = needsAperture ? rawApertureLandmark(sourcePixels, source.width, source.height) : null;
      const rig = aperture ? probe.body.getObjectByName("camera-rig-placement") : null;
      if (aperture && !rig) throw new Error("The mounted physical rig origin is missing");
      if (intent.cameraSamples || intent.distantSources) {
        if (depthReaderRenderer !== probe.frame.renderer) {
          dispose();
          depthReader = createDepthReader(probe.frame.renderer);
          depthReaderRenderer = probe.frame.renderer;
        }
      }
      if (intent.cameraSamples) {
        if (!depthReader || !aperture) throw new Error("Camera source evidence is unavailable");
        reflectedCapture = readCameraSourceEvidence(probe, depthReader, sourcePixels, aperture);
      } else if (probe.frame.mirrorShiftReflection) {
        reflectedCapture = {
          targetId: probe.frame.mirrorShiftReflection.target.texture.uuid,
          width: probe.frame.mirrorShiftReflection.target.width,
          height: probe.frame.mirrorShiftReflection.target.height,
          cameraProjection: probe.frame.mirrorShiftReflection.camera.projectionMatrix.toArray(),
          cameraNear: probe.frame.mirrorShiftReflection.camera.near,
          cameraFar: probe.frame.mirrorShiftReflection.camera.far,
          cameraWorld: probe.frame.mirrorShiftReflection.camera.matrixWorld.toArray(),
          candidatePixelCount: 0,
          aperturePixelCount: 0,
          cameraSourceSamples: [],
        };
      }

      const evidence: MirrorShiftPublicProbeEvidence = {
        intentId: intent.id,
        requestId: probe.frame.request.requestId,
        frameId: probe.frame.frameId,
        controls,
        output,
        directCamera: probe.frame.camera,
        distantBackground: intent.distantSources && depthReader
          ? readDistantBackground(probe, depthReader, sourcePixels, frameOutput)
          : null,
        cropCorrespondence,
        aperture,
        rigOriginM: rig?.getWorldPosition(new THREE.Vector3()).toArray() ?? null,
        inspectionWindow: { ...probe.inspectionWindow },
        reflectedCapture,
      };
      probeWindow.__mirrorShiftPublicProbeEvidence![intent.id] = evidence;
    } catch (error) {
      probeWindow.__mirrorShiftPublicProbeError = error instanceof Error ? error.message : String(error);
    }
  };

  document.addEventListener(PROBE_EVENT, handleFrame);
  window.addEventListener("pagehide", dispose, { once: true });
  probeWindow.__mirrorShiftPublicProbeReady = true;
};
