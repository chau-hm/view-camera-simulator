import { injectUnique } from "../ground-glass-a1/source-injection.mjs";
import { observeRaster } from "./raster-observer.mjs";

// Stringified into the live WebGL2 tap. The 8x8 tiles put edges on both
// sides of the half-subpixel boundary. Capture the colours, never a verdict.
export function probeCoverage(THREE, renderer, camera, pixels) {
  const positions = [], codes = [];
  function triangle(tile, xy, z, code) {
    const x = (tile % 8) * 8 + 3.5, y = Math.floor(tile / 8) * 8 + 3.5;
    for (const [dx, dy] of xy) {
      positions.push((x + dx) / 32 - 1, (y + dy) / 32 - 1, z);
      codes.push(code);
    }
  }
  let tile = 0;
  for (let rotation = 0; rotation < 4; rotation++) {
    for (const offset of [-5, -3, -1, 0, 1, 3, 5]) {
      const d = offset / 128;
      const points = [[d, 3], [d, -3], [3, 0]];
      for (let i = 0; i < rotation; i++) for (const p of points) [p[0], p[1]] = [-p[1], p[0]];
      triangle(tile++, points, 0, 1);
    }
  }
  const inside = [[-3, -3], [3, -3], [0, 3]];
  // Open, culled, preserved, recovered, still clipped. Reverse draw order
  // on a second occlusion control. Check both halves of a shared diagonal.
  tile++;
  triangle(tile++, [...inside].reverse(), 0, 1);
  for (const farZ of [2, 0.5]) {
    triangle(tile, inside, -0.5, 1);
    triangle(tile++, inside, farZ, 2);
    triangle(tile++, inside, farZ, 2);
    triangle(tile++, inside, 2, 3);
    triangle(tile, inside, farZ, 2);
    triangle(tile++, inside, -0.5, 1);
  }
  triangle(tile++, [[-3, -3], [3, -3], [3, 3]], 0, 1);
  triangle(tile++, [[3, 3], [-3, 3], [-3, -3]], 0, 1);
  const scene = new THREE.Scene();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("code", new THREE.Float32BufferAttribute(codes, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader: "attribute float code; varying float v; void main(){v=code;gl_Position=vec4(position,1.);}",
    fragmentShader: "varying float v; void main(){gl_FragColor=vec4(v/255.,0.,0.,1.);}",
    blending: THREE.NoBlending, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const target = new THREE.WebGLRenderTarget(64, 64);
  const previous = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color());
  const alpha = renderer.getClearAlpha(), ctx = renderer.getContext(), dither = ctx.isEnabled(ctx.DITHER);
  try {
    ctx.disable(ctx.DITHER);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(scene, camera);
    const data = pixels(target);
    return Array.from({length: tile}, (_, i) => data[4 * ((Math.floor(i / 8) * 8 + 3) * 64 + i % 8 * 8 + 3)]);
  } finally {
    renderer.setRenderTarget(previous);
    renderer.setClearColor(color, alpha);
    if (dither) ctx.enable(ctx.DITHER);
    geometry.dispose();
    material.dispose();
    target.dispose();
  }
}

// Extend only the new tilted producer. A1 and the neutral tap stay byte-identical.
export function addRasterTap(code) {
  code = injectUnique(code, "const kind = hit => {", "const kind = rasterKind = hit => {");
  code = injectUnique(code, "const grid = [];", "let rasterKind; const grid = [];");
  code = injectUnique(code, "const numericValues = [];", `
        let a2Raster = null;
        if (auditRequest.grid) {
          const observation = (${observeRaster})({
            THREE,gl,cam,sourceRenderTarget,depthTex,registered:mountedSceneSubjectRef.current.group,
            displayScene,orthoCam,encode,pixels,kind:rasterKind
          });
          const { meshes, ...readback } = observation;
          a2Raster = {
            profile:"a2-swiftshader-visibility/v1", ...readback, geometry:JSON.stringify(meshes),
            controls:(${probeCoverage})(THREE,gl,orthoCam,pixels),
            origin:"bottom-left", size:widths, tag:auditRequest.tag,
            request:frameRequest, generation:frameGeneration, subjectGeneration:sceneSubjectGenerationRef.current,
            frameId:frameGeneration.generationId+":frame:"+(frameSequenceRef.current+1),
            cameraWorld:cam.matrixWorld.toArray(), projection:cam.projectionMatrix.toArray(),
            nearM:cam.near, farM:cam.far, policy:extentResolution.policy,
            originalColor:sourceRenderTarget.texture.uuid, originalDepth:depthTex.uuid
          };
        }
        const numericValues = [];`);
  return injectUnique(code, "depth, a2GpuObserver, attachmentDepthBits,", "depth, a2GpuObserver, a2Raster, attachmentDepthBits,");
}
