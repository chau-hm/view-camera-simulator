import * as THREE from "three";
import { knownCodes, rawSourceTexel, textureFootprint, wrongInputCodes, type Pixel } from "./e08Reference";

import { E08Transaction, type Arm, type Draw, type Variant } from "./e08Transaction";
import type { GroundGlassFrameResult } from "../../../render/backend/groundGlassBackendContracts";

type Targets = {
  renderer: THREE.WebGLRenderer; source: THREE.WebGLRenderTarget; depth: THREE.DepthTexture | null;
  coc: THREE.WebGLRenderTarget; far: THREE.WebGLRenderTarget; near: THREE.WebGLRenderTarget;
  composite: THREE.WebGLRenderTarget; camera: THREE.Camera; subject?: THREE.Group; material: THREE.ShaderMaterial;
  requestId: string; generationId: string; frameId: string; aperture: number; resourceGeneration: number;
  subjectGeneration: number; focalLengthMm: number; viewport: unknown;
  cocStorageFormat: string; cocStorageMaxMm: number; footprintStorageMaxMm: number;
  previewMode: string; displayTransform: { flipDisplayX: boolean; flipDisplayY: boolean }; renderQuality: string;
};

declare global {
  interface Window {
    beginE08?: (token: string, variant: Variant, generationId: string, requestId: string) => Arm | false;
    e08Observation?: ReturnType<typeof readObservation>;
    e08Failure?: string;
  }
}

/** Temporary control material for the armed F06 plane only. No second scene or renderer. */
export function withE08Input(
  variant: Variant | undefined, subject: THREE.Group | undefined, target: THREE.WebGLRenderTarget, draw: () => void,
) {
  if (!variant || variant === "f06") return draw();
  if (subject?.name !== "photographic-throughput" || subject.children.length !== 1 ||
      !(subject.children[0] instanceof THREE.Mesh)) throw new Error("E08 control requires the F06 plane");
  const plane = subject.children[0];
  const stock = plane.material;
  const levels = variant === "wrong-input" ? [wrongInputCodes, ...knownCodes.slice(1)] : knownCodes;
  const rgb = (values: readonly number[]) => `vec3(${values.map(v => `${v}.0`).join(",")})/255.0`;
  const material = new THREE.ShaderMaterial({
    vertexShader: "void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
    fragmentShader: `
      void main() {
        bool right = gl_FragCoord.x >= ${target.width}.0 * 0.5;
        bool upper = gl_FragCoord.y >= ${target.height}.0 * 0.5;
        vec3 inputRGB = upper ? (right ? ${rgb(levels[3])} : ${rgb(levels[2])}) :
          (right ? ${rgb(levels[1])} : ${rgb(levels[0])});
        gl_FragColor = vec4(inputRGB, 1.0);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
  });
  try {
    plane.material = material;
    draw();
  } finally {
    plane.material = stock;
    material.dispose();
  }
}

function rgba(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, [x, y]: Pixel) {
  const data = target.texture.type === THREE.HalfFloatType ? new Uint16Array(4) : new Uint8Array(4);
  if (target.texture.type !== THREE.UnsignedByteType && !(data instanceof Uint16Array)) {
    throw new Error("Unexpected E08 numeric representation");
  }
  renderer.readRenderTargetPixels(target, x, y, 1, 1, data);
  return [...data];
}

function storage(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  renderer.setRenderTarget(target);
  const attachment = target ? gl.COLOR_ATTACHMENT0 : gl.BACK;
  const get = (key: number) => Number(gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, attachment, key));
  return {
    size: target ? [target.width, target.height] : [gl.drawingBufferWidth, gl.drawingBufferHeight],
    attachment, complete: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE,
    channelBits: [gl.FRAMEBUFFER_ATTACHMENT_RED_SIZE, gl.FRAMEBUFFER_ATTACHMENT_GREEN_SIZE,
      gl.FRAMEBUFFER_ATTACHMENT_BLUE_SIZE, gl.FRAMEBUFFER_ATTACHMENT_ALPHA_SIZE].map(get),
    encoding: get(gl.FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING),
    componentType: get(gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE),
    texture: target ? {
      format: target.texture.format, type: target.texture.type, colorSpace: target.texture.colorSpace,
      minFilter: target.texture.minFilter, magFilter: target.texture.magFilter,
      uuid: target.texture.uuid, samples: target.samples, generateMipmaps: target.texture.generateMipmaps,
    } : null,
  };
}

/** Test-owned sampling draw for D24, using the same float-bit packing as the A2 observer. */
function depthWords(input: Targets, coords: readonly Pixel[]): number[] {
  const { renderer, depth } = input;
  if (!depth) throw new Error("E08 requires a mounted scene depth attachment");
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const packed = new THREE.WebGLRenderTarget(coords.length, 1, { depthBuffer: false });
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, toneMapped: false, depthWrite: false, depthTest: false, blending: THREE.NoBlending,
    uniforms: { depth: { value: depth }, points: { value: coords.map(([x, y]) => new THREE.Vector2(x, y)) } },
    vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `
      precision highp int;
      uniform highp sampler2D depth;
      uniform vec2 points[${coords.length}];
      out highp vec4 packedDepth;
      void main() {
        uint v = floatBitsToUint(texelFetch(depth, ivec2(points[int(gl_FragCoord.x)]), 0).r);
        packedDepth = vec4(float(v & 255u), float((v >> 8u) & 255u), float((v >> 16u) & 255u), float(v >> 24u)) / 255.;
      }`,
  });
  const geo = new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene().add(mesh);
  const previous = renderer.getRenderTarget();
  const dither = gl.isEnabled(gl.DITHER);
  const counters = { ...renderer.info.render };
  try {
    gl.disable(gl.DITHER);
    renderer.setRenderTarget(packed);
    renderer.render(scene, new THREE.Camera());
    const data = new Uint8Array(coords.length * 4);
    renderer.readRenderTargetPixels(packed, 0, 0, coords.length, 1, data);
    const view = new DataView(data.buffer);
    return coords.map((_, i) => view.getUint32(i * 4, true));
  } finally {
    renderer.setRenderTarget(previous);
    if (dither) gl.enable(gl.DITHER);
    material.dispose();
    geo.dispose();
    packed.dispose();
    Object.assign(renderer.info.render, counters);
  }
}

function readObservation(arm: Arm, draw: Draw, input: Targets, discardedCandidates: number) {
  const { renderer, source, coc, far, near, composite, camera, subject, material, depth } = input;
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext) || gl.isContextLost() || renderer.getRenderTarget() !== null) {
    throw new Error("E08 expects the completed default WebGL2 draw");
  }
  if (!subject || subject.name !== "photographic-throughput") throw new Error("E08 fixture absent");
  const canvas: Pixel = [gl.drawingBufferWidth, gl.drawingBufferHeight];
  const raster: Pixel = [composite.width, composite.height];
  const sameRaster = [source, coc, far, near].every(target => target.width === raster[0] && target.height === raster[1]);
  if (!sameRaster || !input.displayTransform.flipDisplayX || !input.displayTransform.flipDisplayY ||
      input.previewMode !== "raw" || input.renderQuality !== "standard") {
    throw new Error("E08 requires the standard equal-target Raw path");
  }

  const axes = arm.variant === "f06" ? [0.485, 0.5, 0.515] : [0.39, 0.61];
  const samples = axes.flatMap(v => axes.map(u => {
    const topPixel: Pixel = [Math.floor(u * canvas[0]), Math.floor(v * canvas[1])];
    const display = new Uint8Array(4);
    gl.readPixels(topPixel[0], canvas[1] - 1 - topPixel[1], 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, display);
    return { topPixel, display: [...display], footprint: textureFootprint(topPixel, canvas, raster) };
  }));
  const locations = [...new Map(samples.flatMap(s => s.footprint)
    .map(p => [p.xy.join(","), p.xy] as const)).values()];
  const mapped = locations.map(xy => rawSourceTexel(xy, raster));
  const uniform = (key: string) => Number(material.uniforms[key]?.value);
  const film = { width: uniform("groundGlassFilmWindowWidthMm"), height: uniform("groundGlassFilmWindowHeightMm"),
    x: uniform("groundGlassFilmWindowCenterXMm"), y: uniform("groundGlassFilmWindowCenterYMm") };
  const natural = { enabled: uniform("groundGlassNaturalIlluminationEnabled") > 0.5,
    mode: uniform("groundGlassNaturalIlluminationModel"), distance: uniform("groundGlassNaturalIlluminationImageDistanceMm"),
    x: uniform("groundGlassNaturalIlluminationOffsetXMm"), y: uniform("groundGlassNaturalIlluminationOffsetYMm") };
  const coverage = { enabled: uniform("groundGlassCoverageEnabled") > 0.5,
    mode: uniform("groundGlassCoverageMode"), radius: uniform("groundGlassCoverageRadiusMm"),
    feather: uniform("groundGlassCoverageEdgeFeatherMm"), x: uniform("groundGlassCoverageOffsetXMm"),
    y: uniform("groundGlassCoverageOffsetYMm") };
  const ray = new THREE.Raycaster();
  const viewport = renderer.getViewport(new THREE.Vector4());
  const scissor = renderer.getScissor(new THREE.Vector4());
  const scissorTest = renderer.getScissorTest();
  const binding = [gl.DRAW_FRAMEBUFFER_BINDING, gl.READ_FRAMEBUFFER_BINDING].map(k => gl.getParameter(k));
  const glArea = () => [...gl.getParameter(gl.VIEWPORT), ...gl.getParameter(gl.SCISSOR_BOX), gl.isEnabled(gl.SCISSOR_TEST)];
  const area = glArea();
  const collect = () => {
    const buffers = {
      display: storage(renderer, null), source: storage(renderer, source), coc: storage(renderer, coc),
      far: storage(renderer, far), near: storage(renderer, near), composite: storage(renderer, composite),
    };
    renderer.setRenderTarget(source);
    const depthBits = Number(gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE));
    renderer.setRenderTarget(null);
    const words = depthWords(input, mapped);
    const texels = locations.map((xy, index) => {
      const s = mapped[index];
      ray.setFromCamera(new THREE.Vector2(2 * (s[0] + 0.5) / raster[0] - 1, 2 * (s[1] + 0.5) / raster[1] - 1), camera);
      const hit = ray.intersectObject(subject, true)[0];
      if (!hit || !(hit.object instanceof THREE.Mesh)) throw new Error("Witness ray missed F06 plane");
      const cocWords = rgba(renderer, coc, s);
      const hitNdc = hit.point.clone().project(camera);
      return {
        xy, sourceXy: s, source: rgba(renderer, source, s), far: rgba(renderer, far, s), near: rgba(renderer, near, s),
        composite: rgba(renderer, composite, xy), cocWords,
        cocHalfValues: coc.texture.type === THREE.HalfFloatType ? cocWords.map(THREE.DataUtils.fromHalfFloat) : null,
        depthWord: words[index], projectedDepth: (hitNdc.z + 1) / 2, hitWorld: hit.point.toArray(),
        hitMaterial: Array.isArray(hit.object.material) ? "array" : hit.object.material.type,
      };
    });
    if (gl.getError() !== gl.NO_ERROR) throw new Error("E08 WebGL readback failed");
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      ...arm, discardedCandidates, inputFrameId: draw.frameId, raster, canvas, samples, texels, buffers,
      depth: { type: depth?.type ?? null, format: depth?.format ?? null, bits: depthBits,
        origin: "bottom-left", representation: "float32-bit-word from nearest texelFetch" },
      generationId: input.generationId, frameId: input.frameId, requestId: input.requestId,
      aperture: input.aperture, resourceGeneration: input.resourceGeneration, subjectGeneration: input.subjectGeneration,
      focalLengthMm: input.focalLengthMm, viewport: input.viewport,
      displayTransform: input.displayTransform, previewMode: input.previewMode, renderQuality: input.renderQuality,
      cocStorageFormat: input.cocStorageFormat, cocStorageMaxMm: input.cocStorageMaxMm,
      footprintStorageMaxMm: input.footprintStorageMaxMm,
      film, natural, coverage, relativeGain: uniform("groundGlassIlluminanceGain"),
      nearEnabled: uniform("useNearGather") > 0.5,
      projection: camera.projectionMatrix.toArray().map(n => n === 0 ? 0 : n),
      projectionInverse: camera.projectionMatrixInverse.toArray().map(n => n === 0 ? 0 : n),
      cameraWorld: camera.matrixWorld.toArray(),
      clip: camera instanceof THREE.PerspectiveCamera ? [camera.near, camera.far] : [],
      webgl: { device: String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)),
        version: String(gl.getParameter(gl.VERSION)), drawingBufferColorSpace: gl.drawingBufferColorSpace,
        context: gl.getContextAttributes(), revision: THREE.REVISION,
        colorEncodingLinear: gl.LINEAR, normalizedComponent: gl.UNSIGNED_NORMALIZED, floatComponent: gl.FLOAT },
    };
  };
  let observation;
  try { observation = collect(); } finally {
    renderer.setRenderTarget(null);
    renderer.setViewport(viewport);
    renderer.setScissor(scissor);
    renderer.setScissorTest(scissorTest);
  }
  if ([gl.DRAW_FRAMEBUFFER_BINDING, gl.READ_FRAMEBUFFER_BINDING].some((k,i) => gl.getParameter(k) !== binding[i]) ||
        glArea().some((v,i) => v !== area[i])) throw new Error("E08 framebuffer state changed during readback");
  return observation;
}

const transaction = new E08Transaction<ReturnType<typeof readObservation>>();
let latest: Draw | undefined;
window.beginE08 = (token, variant, generationId, requestId) => {
  if (!latest || latest.requestId !== requestId || latest.generationId !== generationId) return false;
  const arm: Arm = { requestId, generationId, token, variant, aperture: latest.aperture, fixture: latest.fixture,
    allocationId: latest.allocationId, runtimeOwnerId: latest.runtimeOwnerId, resourceGeneration: latest.resourceGeneration,
    subjectId: latest.subjectId, subjectGeneration: latest.subjectGeneration };
  const ok = transaction.begin(arm, () => window.armF06Capture?.(generationId, requestId) === true);
  if (ok) {
    delete window.e08Observation;
    delete window.e08Failure;
  }
  return ok && arm;
};
export function cancelE08() {
  transaction.cancel();
  latest = undefined;
  delete window.e08Observation;
}
export function drawE08(owner: Draw, subject: THREE.Group | undefined, target: THREE.WebGLRenderTarget, draw: () => void) {
  latest = owner;
  transaction.source(owner, variant => withE08Input(variant, subject, target, draw));
}
export function observeE08(owner: Draw, input: Targets) {
  try { transaction.stage(owner, (arm, draw) => readObservation(arm, draw, input, transaction.discardedCandidates)); }
  catch (error) { window.e08Failure = String(error); }
}
export function finishE08(result: GroundGlassFrameResult) {
  try {
    const stage = transaction.complete(result, window.rq1b0ThroughputFrame);
    if (stage) window.e08Observation = stage;
  } catch (error) { window.e08Failure = String(error); }
}
