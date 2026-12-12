// Stringified into the tilted WebGL2 tap. Replay only the actual opaque draw
// list in its original order, with per-face IDs and the same D24 depth test.
// The second layer removes the winning face at each pixel to expose close
// contenders, including equal-depth fragments under LessEqualDepth.
export function observeRaster({ THREE, gl, cam, sourceRenderTarget: source, depthTex, registered,
  displayScene, orthoCam, encode, pixels, kind }) {
  const check = (ok, reason) => { if (!ok) throw Error("A2 raster observer: " + reason); };
  const ctx = gl.getContext(), { width, height } = source;
  check(source.depthTexture === depthTex && source.samples === 0 && !source.stencilBuffer &&
    depthTex.format === THREE.DepthFormat && depthTex.type === THREE.UnsignedIntType &&
    source.viewport.equals(new THREE.Vector4(0, 0, width, height)) && !source.scissorTest, "source target");
  let scene = registered;
  while (scene && !scene.isScene) scene = scene.parent;
  check(scene && !scene.overrideMaterial && !gl.clippingPlanes.length, "source scene");
  const list = gl.renderLists.get(scene, 0);
  check(list.opaque.length && !list.transparent.length && !list.transmissive.length, "opaque list");
  const previous = gl.getRenderTarget(), color = gl.getClearColor(new THREE.Color());
  const alpha = gl.getClearAlpha(), dither = ctx.isEnabled(ctx.DITHER);
  const owned = [];
  const own = value => { owned.push(value); return value; };
  try {
    ctx.disable(ctx.DITHER);
    const makeTarget = () => own(new THREE.WebGLRenderTarget(width, height, {
      depthTexture:new THREE.DepthTexture(width, height, THREE.UnsignedIntType),
      minFilter:THREE.NearestFilter, magFilter:THREE.NearestFilter,
    }));
    const first = makeTarget(), second = makeTarget();
    const idScene = new THREE.Scene(), materials = new Map();
    const objects = new Map(), meshes = [];
    let offset = 0;
    registered.traverseVisible(object => {
      if (!object.isMesh) return;
      const { material:m, geometry:g, name } = object;
      const p = g.attributes.position;
      // Single-material Mesh draws ignore geometry groups. All triangles
      // must be active and use the standard, opaque, unmodified position path.
      check(!object.isInstancedMesh && !object.isSkinnedMesh && !object.isBatchedMesh &&
        !g.isInstancedBufferGeometry && !g.morphAttributes.position && !p.isInterleavedBufferAttribute &&
        p.itemSize === 3 && !p.normalized && p.array instanceof Float32Array &&
        object.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
        object.matrixWorld.determinant() > 0 && object.layers.test(cam.layers), "geometry " + name);
      check(m.isMeshStandardMaterial && m.visible && !m.transparent && !m.alphaTest && !m.alphaHash &&
        !m.alphaToCoverage && !m.displacementMap && !m.wireframe && !m.stencilWrite &&
        !m.clippingPlanes?.length && !m.polygonOffset && m.depthWrite && m.depthTest &&
        m.depthFunc === THREE.LessEqualDepth && [THREE.FrontSide,THREE.DoubleSide].includes(m.side) &&
        m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile, "material " + name);
      const indices = g.index ? Array.from(g.index.array) : Array.from({length:p.count}, (_,i)=>i);
      check(indices.length % 3 === 0 && g.drawRange.start === 0 && g.drawRange.count >= indices.length, "draw range");
      objects.set(object, { index:meshes.length, offset });
      meshes.push({ name, kind:kind({object}), side:m.side, world:object.matrixWorld.toArray(),
        positions:Array.from(p.array), indices });
      offset += indices.length / 3;
    });
    check(offset < 0x1000000, "RGB24 capacity");
    const drawOrder = list.opaque.map(({object, material}, order) => {
      const entry = objects.get(object);
      check(entry && material === object.material, "unregistered draw");
      const { index, offset } = entry, { indices, positions, side } = meshes[index];
      if (!materials.has(side)) materials.set(side, own(new THREE.ShaderMaterial({
        glslVersion:THREE.GLSL3, side, blending:THREE.NoBlending, toneMapped:false,
        uniforms:{previous:{value:null}, peel:{value:false}},
        vertexShader:`in float faceId; flat out uint id;
          void main(){id=uint(faceId);vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;}`,
        fragmentShader:`precision highp int; flat in uint id; uniform bool peel;
          uniform highp sampler2D previous; out vec4 result;
          void main(){
            if(peel){
              uvec3 rgb=uvec3(round(texelFetch(previous,ivec2(gl_FragCoord.xy),0).rgb*255.));
              if(id==(rgb.r|(rgb.g<<8u)|(rgb.b<<16u))) discard;
            }
            result=vec4(float(id&255u),float((id>>8u)&255u),float((id>>16u)&255u),0.)/255.;
          }`,
      })));
      const expanded = new Float32Array(indices.length*3), ids = new Float32Array(indices.length);
      indices.forEach((v,i) => {
        for (let j=0;j<3;j++) expanded[i*3+j] = positions[v*3+j];
        ids[i] = offset + Math.floor(i/3) + 1;
      });
      const geometry = own(new THREE.BufferGeometry());
      geometry.setAttribute("position",new THREE.BufferAttribute(expanded,3));
      geometry.setAttribute("faceId",new THREE.BufferAttribute(ids,1));
      const mesh = new THREE.Mesh(geometry, materials.get(side));
      mesh.matrixAutoUpdate = mesh.frustumCulled = false;
      mesh.matrix.copy(object.matrixWorld);
      mesh.renderOrder = order;
      idScene.add(mesh);
      return index;
    });
    check(new Set(drawOrder).size === drawOrder.length, "repeated draw");

    // Direct full-resolution texelFetch and CPU subsampling are independent
    // of the original sparse depth shader's gl_FragCoord scaling.
    const pack = own(new THREE.WebGLRenderTarget(width,height,{depthBuffer:false}));
    const shader = own(new THREE.ShaderMaterial({
      glslVersion:THREE.GLSL3, uniforms:{inputDepth:{value:null}},
      vertexShader:"void main(){gl_Position=vec4(position,1.);}",
      fragmentShader:`precision highp int;uniform highp sampler2D inputDepth;out vec4 result;
        void main(){uint d=floatBitsToUint(texelFetch(inputDepth,ivec2(gl_FragCoord.xy),0).r);
        result=vec4(float(d&255u),float((d>>8u)&255u),float((d>>16u)&255u),float(d>>24u))/255.;}`,
      depthTest:false, depthWrite:false, blending:THREE.NoBlending, toneMapped:false,
    }));
    const copy = new THREE.Scene(), quad = new THREE.Mesh(displayScene.children[0].geometry,shader);
    quad.frustumCulled = false;
    copy.add(quad);
    const sample = target => {
      const bytes = pixels(target), samples = new Uint8Array(80*64*4);
      for(let y=0;y<64;y++) for(let x=0;x<80;x++) {
        const i=4*(Math.floor((2*y+1)*height/128)*width+Math.floor((2*x+1)*width/160));
        samples.set(bytes.subarray(i,i+4),4*(y*80+x));
      }
      return encode(samples);
    };
    const depth = texture => {
      shader.uniforms.inputDepth.value = texture;
      gl.setRenderTarget(pack);
      gl.render(copy,orthoCam);
      return sample(pack);
    };
    const sourceDepth = depth(depthTex);
    gl.setClearColor(0,0);
    for (const target of [first,second]) {
      if (target === second) for (const material of materials.values()) {
        material.uniforms.previous.value = first.texture;
        material.uniforms.peel.value = true;
      }
      gl.setRenderTarget(target);
      check(ctx.getFramebufferAttachmentParameter(ctx.FRAMEBUFFER,ctx.DEPTH_ATTACHMENT,
        ctx.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE) === 24, "D24 required");
      gl.clear();
      gl.render(idScene,cam);
    }
    return {
      sourceTargetId:source.texture.uuid, sourceDepthId:depthTex.uuid,
      replayTargetId:first.texture.uuid, replayDepthId:first.depthTexture.uuid,
      secondTargetId:second.texture.uuid, secondDepthId:second.depthTexture.uuid,
      subpixelBits:ctx.getParameter(ctx.SUBPIXEL_BITS), meshes, drawOrder,
      ids:sample(first), sourceDepth, replayDepth:depth(first.depthTexture),
      secondIds:sample(second), secondDepth:depth(second.depthTexture),
    };
  } finally {
    gl.setRenderTarget(previous);
    gl.setClearColor(color,alpha);
    if (dither) ctx.enable(ctx.DITHER);
    for (const resource of owned) resource.dispose();
  }
}
