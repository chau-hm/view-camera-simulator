import { chromium } from '@playwright/test';

// Independent test-only measurement chain: exact float input → RGBA bytes, and
// rasterized DEPTH_COMPONENT24 → sampled float → identical RGBA encoder.
const browser = await chromium.launch({args:['--use-angle=metal','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage();
  const result = await page.evaluate(() => {
    const inputs = [...Array.from({length:16},(_,i)=>(i+0.5)/16), 0.9990,0.9995,0.9998,Math.fround(0.9999)-2**-24,0.9999,Math.fround(0.9999)+2**-24,0.99999,0.999999,Math.fround(1-2**-24),1];
    const values=new Float32Array(inputs), width=values.length;
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=1;
    const gl=canvas.getContext('webgl2',{antialias:false,premultipliedAlpha:false});if(!gl)throw Error('WebGL2 unavailable');
    const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
    const program=fs=>{const p=gl.createProgram(),v=shader(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}'),f=shader(gl.FRAGMENT_SHADER,fs);gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.deleteShader(v);gl.deleteShader(f);return p;};
    const texture=(format)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,format,width,1);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);return t;};
    const input=texture(gl.R32F);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,1,gl.RED,gl.FLOAT,values);
    const depth=texture(gl.DEPTH_COMPONENT24), color=texture(gl.RGBA8);
    const fbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('incomplete depth framebuffer');
    const depthBits=gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE);
    const draw=program('#version 300 es\nprecision highp float; uniform sampler2D t; out vec4 color; void main(){if(int(gl_FragCoord.x)==textureSize(t,0).x-1)discard;gl_FragDepth=texelFetch(t,ivec2(gl_FragCoord.xy),0).r;color=vec4(0.);}');
    gl.viewport(0,0,width,1);gl.disable(gl.DITHER);gl.disable(gl.BLEND);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.ALWAYS);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,input);gl.useProgram(draw);gl.uniform1i(gl.getUniformLocation(draw,'t'),0);gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.DEPTH_TEST);
    const out=texture(gl.RGBA8), outFbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,outFbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,out,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('incomplete output framebuffer');
    const pack=program('#version 300 es\nprecision highp float;precision highp int;uniform sampler2D t;out vec4 color;void main(){uint b=floatBitsToUint(texelFetch(t,ivec2(gl_FragCoord.xy),0).r);color=vec4(float(b&255u),float((b>>8u)&255u),float((b>>16u)&255u),float((b>>24u)&255u))/255.;}');
    const read=(t)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,outFbo);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.useProgram(pack);gl.uniform1i(gl.getUniformLocation(pack,'t'),0);gl.drawArrays(gl.TRIANGLES,0,3);const bytes=new Uint8Array(width*4);gl.readPixels(0,0,width,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return bytes;};
    const exact=read(input), actual=read(depth), directView=new DataView(exact.buffer), depthView=new DataView(actual.buffer), inputView=new DataView(values.buffer);
    const samples=Array.from(values, (value,i)=>({index:i,input:value,inputBits:inputView.getUint32(i*4,true),directBits:directView.getUint32(i*4,true),sampledBits:depthView.getUint32(i*4,true),sampledDepth:depthView.getFloat32(i*4,true),clear:i===width-1}));
    const error=gl.getError();gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fbo);gl.deleteFramebuffer(outFbo);for(const t of [input,depth,color,out])gl.deleteTexture(t);gl.deleteProgram(draw);gl.deleteProgram(pack);
    return {api:'webgl2',depthBits,width,height:1,origin:'bottom-left',encoding:'float32-bits-rgba8-le',sampling:'texelFetch',dither:false,blend:false,samples,error};
  });
  const bitMismatches=result.samples.filter(s=>s.inputBits!==s.directBits);
  const maxD24Error=Math.max(...result.samples.map(s=>Math.abs(s.sampledDepth-s.input)));
  if(result.depthBits!==24 || result.error!==0 || bitMismatches.length || maxD24Error>2/16777215 || result.samples.at(-1).sampledBits!==0x3f800000)throw Error(`depth fixture failed: ${JSON.stringify({result,bitMismatches,maxD24Error})}`);
  console.log(JSON.stringify({...result,bitMismatches:bitMismatches.length,maxD24Error,interpretation:'float input bit roundtrip is exact; raster depth difference includes attachment quantization and sampled-float conversion; attachment integer code is not identified'},null,2));
} finally {await browser.close();}
