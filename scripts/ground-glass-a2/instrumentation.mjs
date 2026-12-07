import { createHash } from 'node:crypto';
import { instrumentRenderer, injectUnique } from '../ground-glass-a1/source-injection.mjs';

/** Capture-time SHA must be recorded separately; A1's historical identity is never changed. */
export function instrumentA2Renderer(source, expectedSha256, historicalTap) {
  if (!/^[a-f0-9]{64}$/.test(expectedSha256) || createHash('sha256').update(source).digest('hex') !== expectedSha256) throw Error('A2 renderer source identity mismatch');
  let tap=historicalTap;
  tap=injectUnique(tap, '        let depth = null;', `        let attachmentDepthBits = null;
        if (auditRequest.grid && depthTex !== null) {
          const previousAttachmentTarget=gl.getRenderTarget();
          gl.setRenderTarget(sourceRenderTarget);
          try {
            const c = gl.getContext();
            if (!(c instanceof WebGL2RenderingContext)) throw new Error("A2 requires actual WebGL2");
            attachmentDepthBits = c.getFramebufferAttachmentParameter(c.FRAMEBUFFER, c.DEPTH_ATTACHMENT, c.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE);
          } finally { gl.setRenderTarget(previousAttachmentTarget); }
        }
        let depth = null;`);
  tap=injectUnique(tap,`fragmentShader: \`precision highp float; varying vec2 vUv; uniform sampler2D tDepth;
            void main(){float d=floor(texture2D(tDepth,vUv).r*65535.+.5);
            gl_FragColor=vec4(floor(d/256.)/255.,mod(d,256.)/255.,0.,1.);}\`,`,`glslVersion:THREE.GLSL3, blending:THREE.NoBlending, toneMapped:false,
            fragmentShader: \`precision highp float; precision highp int; uniform sampler2D tDepth;
            out vec4 a2DepthBytes;
            void main(){ivec2 p=ivec2(floor(gl_FragCoord.xy*vec2(textureSize(tDepth,0))/vec2(80.,64.)));
            uint bits=floatBitsToUint(texelFetch(tDepth,p,0).r);
            a2DepthBytes=vec4(float(bits & 255u),float((bits>>8u)&255u),float((bits>>16u)&255u),float((bits>>24u)&255u))/255.;}\`,`);
  tap=injectUnique(tap,'          try {\n            gl.setRenderTarget(target);',`          const previousTarget=gl.getRenderTarget();
          const previousViewport=gl.getViewport(new THREE.Vector4());
          const previousScissor=gl.getScissor(new THREE.Vector4());
          const previousScissorTest=gl.getScissorTest();
          const rawContext=gl.getContext(); const previousDither=rawContext.isEnabled(rawContext.DITHER);
          try {
            rawContext.disable(rawContext.DITHER);
            gl.setRenderTarget(target);`);
  tap=injectUnique(tap,'            gl.setRenderTarget(finalRT);\n            material.dispose();',`            gl.setViewport(previousViewport); gl.setScissor(previousScissor); gl.setScissorTest(previousScissorTest);
            gl.setRenderTarget(previousTarget);
            if(previousDither) rawContext.enable(rawContext.DITHER); else rawContext.disable(rawContext.DITHER);
            material.dispose();`);
  // Reuse the actual physical CoC fragment's declarations and functions and all
  // live material uniforms. Only its final main/output is replaced for this
  // separate test-owned observation; the production CoC pass remains untouched.
  tap=injectUnique(tap,'        const numericValues = [];',`        let a2GpuObserver = null;
        if (auditRequest.grid && depthTex !== null && !rawDebug) {
          const source = cocMaterial.fragmentShader;
          const marker = "void main(){\\n  float depth = texture2D(tDepth, vUv).x;";
          const start = source.indexOf(marker);
          const mainSource = source.slice(start);
          if (start < 0 || source.indexOf(marker, start + 1) !== -1 ||
              !mainSource.includes("footprint.signedCocMm") ||
              !mainSource.includes("footprint.majorRadiusMm") ||
              !mainSource.includes("footprint.minorRadiusMm"))
            throw new Error("A2 physical CoC observer source anchor mismatch");
          const prefix = source.slice(0, start);
          const fragment = \`precision highp int;
            uniform int a2ObserverChannel;
            out highp vec4 a2ObserverColor;
            \` + prefix + \`
            void main(){
              ivec2 pixel = ivec2(floor(gl_FragCoord.xy * vec2(textureSize(tDepth,0)) / vec2(80.,64.)));
              vec2 uv = (vec2(pixel) + 0.5) / vec2(textureSize(tDepth,0));
              float depth = texelFetch(tDepth,pixel,0).r;
              vec3 worldPos = reconstructWorldPosition(uv,depth,inverseProjectionMatrix,cameraMatrixWorld);
              GroundGlassPhysicalBlurFootprint footprint = calculatePhysicalBlurFootprintFromWorldPosition(worldPos);
              float value = a2ObserverChannel == 0 ? worldPos.x :
                a2ObserverChannel == 1 ? worldPos.y :
                a2ObserverChannel == 2 ? worldPos.z :
                a2ObserverChannel == 3 ? footprint.signedCocMm :
                a2ObserverChannel == 4 ? footprint.majorRadiusMm : footprint.minorRadiusMm;
              uint bits = floatBitsToUint(value);
              a2ObserverColor=vec4(float(bits&255u),float((bits>>8u)&255u),float((bits>>16u)&255u),float((bits>>24u)&255u))/255.;
            }\`;
          const target = new THREE.WebGLRenderTarget(80,64,{depthBuffer:false});
          const material = new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader:cocMaterial.vertexShader,fragmentShader:fragment,
            uniforms:{...cocMaterial.uniforms,a2ObserverChannel:{value:0}},depthTest:false,depthWrite:false,blending:THREE.NoBlending,toneMapped:false});
          const scene = new THREE.Scene(); const quad = new THREE.Mesh(displayScene.children[0].geometry,material);
          quad.frustumCulled=false; scene.add(quad);
          const previousTarget=gl.getRenderTarget(),previousViewport=gl.getViewport(new THREE.Vector4()),previousScissor=gl.getScissor(new THREE.Vector4()),previousScissorTest=gl.getScissorTest();
          const rawContext=gl.getContext(),previousDither=rawContext.isEnabled(rawContext.DITHER);
          try {
            rawContext.disable(rawContext.DITHER); gl.setRenderTarget(target);
            const channels={};
            for (const [index,name] of ["worldX","worldY","worldZ","signedCoCMm","majorRadiusMm","minorRadiusMm"].entries()) {
              material.uniforms.a2ObserverChannel.value=index; gl.render(scene,orthoCam); channels[name]=encode(pixels(target));
            }
            a2GpuObserver={encoding:"float32-bits-rgba8-le",origin:"bottom-left",sampling:"texelFetch-pixel-center",observerKind:"test-owned-replay-of-production-physical-footprint-function",observedChannels:Object.keys(channels),sourceWidth:widths[0],sourceHeight:widths[1],width:80,height:64,productionFragmentSource:source,...channels};
          } finally {
            gl.setViewport(previousViewport);gl.setScissor(previousScissor);gl.setScissorTest(previousScissorTest);gl.setRenderTarget(previousTarget);
            if(previousDither)rawContext.enable(rawContext.DITHER);else rawContext.disable(rawContext.DITHER);
            material.dispose();target.dispose();
          }
        }

        const numericValues = [];`);
  tap=injectUnique(tap,'          coc:coc && encode(coc), depth,','          coc:coc && encode(coc), depth, attachmentDepthBits, subpixelBits:gl.getContext().getParameter(gl.getContext().SUBPIXEL_BITS), depthEncoding:"float32-bits-rgba8-le", depthOrigin:"bottom-left", depthSampling:"texelFetch-pixel-center", depthMinFilter:depthTex?.minFilter, depthMagFilter:depthTex?.magFilter, depthTextureWidth:depthTex?.image?.width, depthTextureHeight:depthTex?.image?.height, fragmentHighFloat:(()=>{const q=gl.getContext().getShaderPrecisionFormat(gl.getContext().FRAGMENT_SHADER,gl.getContext().HIGH_FLOAT);return q && {rangeMin:q.rangeMin,rangeMax:q.rangeMax,precision:q.precision};})(),');
  tap=injectUnique(tap, '          coc:coc && encode(coc), depth, attachmentDepthBits,', '          coc:coc && encode(coc), depth, a2GpuObserver, attachmentDepthBits,');
  tap=injectUnique(tap,'        const grid = [];',`        const triangleWorld = hit => {
          if (!hit?.face || !(hit.object instanceof THREE.Mesh) || hit.object.isSkinnedMesh || typeof hit.object.getVertexPosition !== "function") return null;
          const instance = new THREE.Matrix4();
          if (hit.object instanceof THREE.InstancedMesh) {
            if (hit.instanceId === undefined) return null;
            hit.object.getMatrixAt(hit.instanceId,instance);
          }
          return [hit.face.a,hit.face.b,hit.face.c].map(index => {
            const vertex=hit.object.getVertexPosition(index,new THREE.Vector3());
            if (hit.object instanceof THREE.InstancedMesh) vertex.applyMatrix4(instance);
            return vertex.applyMatrix4(hit.object.matrixWorld).toArray();
          });
        };
        const grid = [];`);
  tap=injectUnique(tap, '              ray.setFromCamera(new THREE.Vector2(2 * (col + 0.5) / 80 - 1, 1 - 2 * (row + 0.5) / 64), cam);', `              const px = Math.floor((col + 0.5) * widths[0] / 80);
              const py = Math.floor((1 - (row + 0.5) / 64) * widths[1]);
              ray.setFromCamera(new THREE.Vector2(2 * (px + 0.5) / widths[0] - 1, 2 * (py + 0.5) / widths[1] - 1), cam);`);
  tap=injectUnique(tap, 'grid.push(accepted ? [kind(accepted), spaceDepth(accepted), accepted.object.name]', `grid.push(accepted ? [kind(accepted), spaceDepth(accepted), accepted.object.name, {pixelX:px,pixelY:py,rayOriginWorldM:ray.ray.origin.toArray(),rayDirectionWorld:ray.ray.direction.toArray(),hitWorldM:accepted.point.toArray(),faceIndex:accepted.faceIndex,triangleWorldM:triangleWorld(accepted),instanceId:accepted.instanceId??null,instanceMatrix:accepted.object instanceof THREE.InstancedMesh && accepted.instanceId !== undefined ? (()=>{const m=new THREE.Matrix4();accepted.object.getMatrixAt(accepted.instanceId,m);return m.toArray();})() : null,objectWorldMatrix:accepted.object.matrixWorld.toArray(),firstHit:first && {name:first.object.name,depthM:spaceDepth(first),hitWorldM:first.point.toArray(),faceIndex:first.faceIndex}}]`);
  tap=injectUnique(tap, ': first ? ["clipped", spaceDepth(first), first.object.name] : ["open"]);', ': first ? ["clipped", spaceDepth(first), first.object.name, {pixelX:px,pixelY:py,rayOriginWorldM:ray.ray.origin.toArray(),rayDirectionWorld:ray.ray.direction.toArray(),hitWorldM:first.point.toArray(),faceIndex:first.faceIndex,triangleWorldM:triangleWorld(first),instanceId:first.instanceId??null,instanceMatrix:first.object instanceof THREE.InstancedMesh && first.instanceId !== undefined ? (()=>{const m=new THREE.Matrix4();first.object.getMatrixAt(first.instanceId,m);return m.toArray();})() : null,objectWorldMatrix:first.object.matrixWorld.toArray()}] : ["open",null,null,{pixelX:px,pixelY:py,rayOriginWorldM:ray.ray.origin.toArray(),rayDirectionWorld:ray.ray.direction.toArray()}]);');
  // A2 completion can use the effective, host-verified request identity. Adapt
  // the historical transform's exact anchor without changing what is published.
  const currentCompletion = '          request: completedRequestIdentity ?? frameRequest,\n          frameId: `${frameGeneration.generationId}:frame:${frameSequenceRef.current}`,\n          requiredOperations: "all-completed",';
  const historicalCompletion = '          request: frameRequest,\n          frameId: `${frameGeneration.generationId}:frame:${frameSequenceRef.current}`,\n          requiredOperations: "all-completed",';
  const instrumented=instrumentRenderer(injectUnique(source,currentCompletion,historicalCompletion),tap);
  return injectUnique(instrumented,historicalCompletion,currentCompletion);
}

export const decodeRgb24 = (r,g,b) => ((r << 16) | (g << 8) | b) / 16777215;
/** RGBA bytes are the binary32 bit pattern, least-significant byte first. */
export const decodeFloat32Depth = (bytes, offset = 0) => {
  if (!(bytes instanceof Uint8Array) || !Number.isInteger(offset) || offset < 0 || offset + 4 > bytes.length) throw Error('Malformed binary32 depth readback');
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 4);
  return { bits: view.getUint32(0, true), depth: view.getFloat32(0, true) };
};
