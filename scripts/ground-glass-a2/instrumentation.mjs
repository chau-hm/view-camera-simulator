import { createHash } from 'node:crypto';
import { instrumentRenderer, injectUnique } from '../ground-glass-a1/source-injection.mjs';

/** Capture-time SHA must be recorded separately; A1's historical identity is never changed. */
export function instrumentA2Renderer(source, expectedSha256, historicalTap) {
  if (!/^[a-f0-9]{64}$/.test(expectedSha256) || createHash('sha256').update(source).digest('hex') !== expectedSha256) throw Error('A2 renderer source identity mismatch');
  let tap=historicalTap;
  tap=injectUnique(tap, '        let depth = null;', `        let attachmentDepthBits = null;
        if (auditRequest.grid && depthTex !== null) {
          gl.setRenderTarget(sourceRenderTarget);
          try {
            const c = gl.getContext();
            if (!(c instanceof WebGL2RenderingContext)) throw new Error("A2 requires actual WebGL2");
            attachmentDepthBits = c.getFramebufferAttachmentParameter(c.FRAMEBUFFER, c.DEPTH_ATTACHMENT, c.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE);
          } finally { gl.setRenderTarget(finalRT); }
        }
        let depth = null;`);
  tap=injectUnique(tap,`void main(){float d=floor(texture2D(tDepth,vUv).r*65535.+.5);
            gl_FragColor=vec4(floor(d/256.)/255.,mod(d,256.)/255.,0.,1.);}`,`void main(){float d=min(floor(texture2D(tDepth,vUv).r*16777215.+.5),16777215.);
            float r=floor(d/65536.); float g=floor(mod(d,65536.)/256.); float b=mod(d,256.);
            gl_FragColor=vec4(r,g,b,255.)/255.;}`);
  tap=injectUnique(tap,'          coc:coc && encode(coc), depth,','          coc:coc && encode(coc), depth, attachmentDepthBits, depthEncoding:"rgb24-normalized", depthOrigin:"bottom-left", depthMinFilter:depthTex?.minFilter, depthMagFilter:depthTex?.magFilter, depthTextureWidth:depthTex?.image?.width, depthTextureHeight:depthTex?.image?.height, fragmentHighFloat:(()=>{const q=gl.getContext().getShaderPrecisionFormat(gl.getContext().FRAGMENT_SHADER,gl.getContext().HIGH_FLOAT);return q && {rangeMin:q.rangeMin,rangeMax:q.rangeMax,precision:q.precision};})(),');
  tap=injectUnique(tap, '              ray.setFromCamera(new THREE.Vector2(2 * (col + 0.5) / 80 - 1, 1 - 2 * (row + 0.5) / 64), cam);', `              const px = Math.floor((col + 0.5) * widths[0] / 80);
              const py = Math.floor((1 - (row + 0.5) / 64) * widths[1]);
              ray.setFromCamera(new THREE.Vector2(2 * (px + 0.5) / widths[0] - 1, 2 * (py + 0.5) / widths[1] - 1), cam);`);
  tap=injectUnique(tap, 'grid.push(accepted ? [kind(accepted), spaceDepth(accepted), accepted.object.name]', `grid.push(accepted ? [kind(accepted), spaceDepth(accepted), accepted.object.name, {pixelX:px,pixelY:py,rayOriginWorldM:ray.ray.origin.toArray(),rayDirectionWorld:ray.ray.direction.toArray(),hitWorldM:accepted.point.toArray(),faceIndex:accepted.faceIndex,instanceId:accepted.instanceId??null,instanceMatrix:accepted.object instanceof THREE.InstancedMesh && accepted.instanceId !== undefined ? (()=>{const m=new THREE.Matrix4();accepted.object.getMatrixAt(accepted.instanceId,m);return m.toArray();})() : null,objectWorldMatrix:accepted.object.matrixWorld.toArray(),firstHit:first && {name:first.object.name,depthM:spaceDepth(first),hitWorldM:first.point.toArray(),faceIndex:first.faceIndex}}]`);
  tap=injectUnique(tap, ': first ? ["clipped", spaceDepth(first), first.object.name] : ["open"]);', ': first ? ["clipped", spaceDepth(first), first.object.name, {pixelX:px,pixelY:py,rayOriginWorldM:ray.ray.origin.toArray(),rayDirectionWorld:ray.ray.direction.toArray(),hitWorldM:first.point.toArray(),faceIndex:first.faceIndex,instanceId:first.instanceId??null,instanceMatrix:first.object instanceof THREE.InstancedMesh && first.instanceId !== undefined ? (()=>{const m=new THREE.Matrix4();first.object.getMatrixAt(first.instanceId,m);return m.toArray();})() : null,objectWorldMatrix:first.object.matrixWorld.toArray()}] : ["open",null,null,{pixelX:px,pixelY:py,rayOriginWorldM:ray.ray.origin.toArray(),rayDirectionWorld:ray.ray.direction.toArray()}]);');
  return instrumentRenderer(source,tap);
}

export const decodeRgb24 = (r,g,b) => ((r << 16) | (g << 8) | b) / 16777215;
