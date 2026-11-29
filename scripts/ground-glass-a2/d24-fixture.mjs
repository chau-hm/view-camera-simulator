import { chromium } from '@playwright/test';

// Standalone test-only precision witness. No renderer mutation or production pass is involved.
const browser = await chromium.launch({args:['--use-angle=metal','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage();
  const result = await page.evaluate(() => {
    const canvas=document.createElement('canvas'); canvas.width=17; canvas.height=1;
    const gl=canvas.getContext('webgl2',{antialias:false}); if(!gl) throw Error('WebGL2 unavailable');
    const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
    const program=(fs)=>{const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}'));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;};
    const depth=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,depth);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,17,1);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    const color=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,color);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,17,1);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    const fbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('incomplete fixture framebuffer');
    const depthBits=gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE);
    const draw=program('#version 300 es\nprecision highp float; out vec4 outColor; void main(){if(gl_FragCoord.x>16.)discard;gl_FragDepth=(floor(gl_FragCoord.x)+0.5)/16.;outColor=vec4(0.);}');
    gl.viewport(0,0,17,1);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.ALWAYS);gl.useProgram(draw);gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.DEPTH_TEST);
    const output=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,output);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,17,1);const outFbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,outFbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,output,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('incomplete output framebuffer');
    const pack=program('#version 300 es\nprecision highp float; precision highp int; uniform sampler2D t; out vec4 outColor; void main(){float d=min(floor(texelFetch(t,ivec2(gl_FragCoord.xy),0).r*16777215.+.5),16777215.);float r=floor(d/65536.);float g=floor(mod(d,65536.)/256.);float b=mod(d,256.);outColor=vec4(r,g,b,255.)/255.;}');
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,depth);gl.useProgram(pack);gl.uniform1i(gl.getUniformLocation(pack,'t'),0);gl.drawArrays(gl.TRIANGLES,0,3);const pixels=new Uint8Array(68);gl.readPixels(0,0,17,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    const samples=Array.from({length:17},(_,i)=>({x:i,expectedDepth:i===16?1:(i+0.5)/16,code:(pixels[4*i]<<16)|(pixels[4*i+1]<<8)|pixels[4*i+2]}));
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fbo);gl.deleteFramebuffer(outFbo);gl.deleteTexture(depth);gl.deleteTexture(color);gl.deleteTexture(output);gl.deleteProgram(draw);gl.deleteProgram(pack);
    const error=gl.getError();return {api:'webgl2',depthBits,width:17,height:1,origin:'bottom-left',encoding:'rgb24-normalized',samples,error};
  });
  const maxError=Math.max(...result.samples.map(s=>Math.abs(s.code/16777215-s.expectedDepth)));
  if(result.depthBits!==24 || result.error!==0 || maxError>2/16777215)throw Error(`depth precision fixture failed: ${JSON.stringify({result,maxError})}`);
  console.log(JSON.stringify({...result,maxError},null,2));
} finally {await browser.close();}
