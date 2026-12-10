export function runGL({ input, W, H }) {
  const dims = [80, 64],
    tW = 80,
    tH = 64,
    prep = input.prep;
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 8;
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    premultipliedAlpha: false,
  });
  if (!gl) throw Error("no WebGL2");
  const err = (label) => {
    const e = gl.getError();
    if (e) throw Error(label + " GL " + e);
  };
  const debug = gl.getExtension("WEBGL_debug_renderer_info"),
    adapter = gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
  if (!adapter.includes("SwiftShader"))
    throw Error("unexpected adapter " + adapter);
  const hdr =
    "#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n#define varying in\n#define texture2D texture\n";
  const vs =
    "#version 300 es\nin vec2 position;out vec2 vUv;void main(){vUv=position*0.5+0.5;gl_Position=vec4(position,0.,1.);}";
  const shader = (k, s) => {
    const sh = gl.createShader(k);
    gl.shaderSource(sh, s);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(sh));
    return sh;
  };
  const compile = (src) => {
    const p = gl.createProgram(),
      v = shader(gl.VERTEX_SHADER, vs),
      f = shader(gl.FRAGMENT_SHADER, hdr + src);
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.bindAttribLocation(p, 0, "position");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(p));
    gl.deleteShader(v);
    gl.deleteShader(f);
    return p;
  };
  const vbuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, 1, -1, -1, 1, 1, -1, -1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const draw = () => gl.drawArrays(gl.TRIANGLES, 0, 6);
  const tex = (fmt, w, h) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_S])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  };
  const fbo = (color, dep) => {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      color,
      0,
    );
    if (dep)
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.DEPTH_ATTACHMENT,
        gl.TEXTURE_2D,
        dep,
        0,
      );
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error("incomplete fbo");
    return fb;
  };
  const srcD = tex(gl.DEPTH_COMPONENT24, W, H),
    srcC = tex(gl.RGBA8, W, H),
    sf = fbo(srcC, srcD);
  const bits = gl.getFramebufferAttachmentParameter(
    gl.FRAMEBUFFER,
    gl.DEPTH_ATTACHMENT,
    gl.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE,
  );
  const divisor = 2 ** Math.ceil(Math.log2(W * H + 1));
  const fill = compile(
    "out vec4 c;void main(){ivec2 p=ivec2(gl_FragCoord.xy);gl_FragDepth=float(1+p.x+p.y*" +
      W +
      ")/" +
      divisor +
      ".0;c=vec4(0.);}",
  );
  gl.viewport(0, 0, W, H);
  gl.disable(gl.DITHER);
  gl.disable(gl.BLEND);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.ALWAYS);
  gl.useProgram(fill);
  draw();
  gl.disable(gl.DEPTH_TEST);
  err("fill");
  const readTarget = tex(gl.RGBA8, tW, tH),
    rf = fbo(readTarget),
    baseTarget = tex(gl.RGBA8, W, H),
    bf = fbo(baseTarget);
  const exprs = {
    depth:
      "ivec2(floor(gl_FragCoord.xy*vec2(textureSize(tDepth,0))/vec2(80.,64.)))",
    physical:
      "ivec2(floor(gl_FragCoord.xy * vec2(textureSize(tDepth,0)) / vec2(80.,64.)))",
  };
  const cell = "ivec2(gl_FragCoord.xy)",
    size = "textureSize(tDepth,0)";
  const integer = "((2*" + cell + "+ivec2(1))*" + size + ")/ivec2(160,128)";
  const variants = {
    reviewed: null,
    integer,
    "fault-x-plus1": "min(" + integer + "+ivec2(1,0)," + size + "-1)",
    "fault-y-minus1": "max(" + integer + "-ivec2(0,1),ivec2(0))",
    "fault-half-cell": "(" + cell + "*" + size + ")/ivec2(80,64)",
    "fault-origin":
      "ivec2((" + integer + ").x," + size + ".y-1-(" + integer + ").y)",
    "fault-size":
      "((2*" + cell + "+ivec2(1))*(" + size + "-ivec2(2,2)))/ivec2(160,128)",
    "fault-grid-size":
      "((2*" + cell + "+ivec2(1))*" + size + ")/ivec2(162,130)",
  };
  const channels = [
    "worldX",
    "worldY",
    "worldZ",
    "signedCoCMm",
    "majorRadiusMm",
    "minorRadiusMm",
  ];
  const pass = (name, expr, full = false) => {
    const kind = name === "depth" ? "depth" : "physical";
    let txt = input[kind];
    if (!txt.includes(exprs[kind]))
      throw Error("source anchor missing " + kind);
    if (expr) txt = txt.replace(exprs[kind], expr);
    const p = compile(txt);
    gl.useProgram(p);
    const bind = (k, ...args) => {
      const loc = gl.getUniformLocation(p, k);
      if (!loc) return;
      const v = args[0];
      if (k === "inverseProjectionMatrix" || k === "cameraMatrixWorld")
        gl.uniformMatrix4fv(loc, false, v);
      else if (k === "tDepth" || k === "a2ObserverChannel")
        gl.uniform1i(loc, v);
      else if (typeof v === "object") gl.uniform3f(loc, v.x, v.y, v.z);
      else gl.uniform1f(loc, v);
    };
    const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      inv = [...I];
    inv[10] = 4;
    inv[14] = 6;
    const param = {
      tDepth: 0,
      inverseProjectionMatrix: inv,
      cameraMatrixWorld: I,
      lensCenterWorld: prep.lens.centerWorldM,
      lensPlaneNormal: prep.lens.planeNormal,
      lensPlaneBasisX: prep.lens.planeBasisX,
      lensPlaneBasisY: prep.lens.planeBasisY,
      filmPlanePoint: prep.film.planePointWorldM,
      filmPlaneNormal: prep.film.planeNormal,
      filmPlaneBasisX: prep.film.planeBasisX,
      filmPlaneBasisY: prep.film.planeBasisY,
      focalLengthMm: prep.optics.focalLengthMm,
      fNumber: prep.optics.apertureFNumber,
      imageDistanceMm: prep.optics.imageDistanceMm,
      renderWidth: W,
      renderHeight: H,
      sampledFilmWidthMm: prep.film.sampledWidthMm,
      sampledFilmHeightMm: prep.film.sampledHeightMm,
      maximumCoCRadiusPx: prep.render.maximumBlurRadiusPx,
      circleOfConfusionMm: prep.optics.acceptableCoCDiameterMm,
      dofMode: 1,
    };
    for (const [k, v] of Object.entries(param)) bind(k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, full ? bf : rf);
    const w = full ? W : tW,
      h = full ? H : tH;
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcD);
    const res = {};
    for (const [i, c] of (kind === "depth" ? ["depth"] : channels).entries()) {
      bind("a2ObserverChannel", i);
      draw();
      const b = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
      res[c] = b;
    }
    err("pass " + name);
    gl.deleteProgram(p);
    return res;
  };
  const toB64 = (b) => {
    let s = "";
    for (let j = 0; j < b.length; j += 16384)
      s += String.fromCharCode(...b.subarray(j, j + 16384));
    return btoa(s);
  };
  // Full-resolution direct fetch contains no survey transform. Gather at independently computed rational cell centres.
  const direct = {
    ...pass("depth", cell, true),
    ...pass("physical", cell, true),
  };
  const rational = (odd, n, den) =>
    Number((BigInt(odd) * BigInt(n)) / BigInt(den));
  const expected = new Int32Array(tW * tH),
    reference = {};
  for (const c of Object.keys(direct))
    reference[c] = new Uint8Array(tW * tH * 4);
  let directCoordinateErrors = 0,
    nonzeroFootprint = 0;
  const dv = Object.fromEntries(
    Object.entries(direct).map(([c, b]) => [c, new DataView(b.buffer)]),
  );
  for (let row = 0; row < tH; row++)
    for (let col = 0; col < tW; col++) {
      const x = rational(2 * col + 1, W, 2 * tW),
        y = rational(2 * (tH - row) - 1, H, 2 * tH);
      const ix = (tH - 1 - row) * tW + col,
        j = y * W + x;
      expected[ix] = j;
      for (const [name, b] of Object.entries(direct))
        reference[name].set(b.subarray(j * 4, j * 4 + 4), ix * 4);
    }
  for (let j = 0; j < W * H; j++) {
    const f = (c) => dv[c].getFloat32(j * 4, true);
    const decoded = Math.round(f("depth") * divisor) - 1;
    const xx = Math.round(((f("worldX") + 1) * W) / 2 - 0.5),
      yy = Math.round(((f("worldY") + 1) * H) / 2 - 0.5);
    const zz = Math.round(((f("worldZ") - 2) * divisor) / 8) - 1;
    if (decoded !== j || xx !== j % W || yy !== Math.floor(j / W) || zz !== j)
      directCoordinateErrors++;
    if (
      f("majorRadiusMm") > 0 &&
      f("minorRadiusMm") > 0 &&
      Math.abs(f("signedCoCMm")) > 0
    )
      nonzeroFootprint++;
  }
  if (directCoordinateErrors || nonzeroFootprint === 0 || bits !== 24)
    throw Error(
      JSON.stringify({ W, H, directCoordinateErrors, nonzeroFootprint, bits }),
    );
  const outputs = {};
  for (const [v, expr] of Object.entries(variants)) {
    const r = { ...pass("depth", expr), ...pass("physical", expr) };
    outputs[v] = Object.fromEntries(
      Object.entries(r).map(([c, b]) => [c, toB64(b)]),
    );
  }
  const prec = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  const result = {
    W,
    H,
    tW,
    tH,
    divisor,
    depthBits: bits,
    subpixelBits: gl.getParameter(gl.SUBPIXEL_BITS),
    precision: prec.precision,
    antialias: false,
    blend: gl.isEnabled(gl.BLEND),
    dither: gl.isEnabled(gl.DITHER),
    adapter,
    version: gl.getParameter(gl.VERSION),
    shadingLanguageVersion: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
    directCoordinateErrors,
    nonzeroFootprint,
    variantExpressions: variants,
    reference: Object.fromEntries(
      Object.entries(reference).map(([c, b]) => [c, toB64(b)]),
    ),
    outputs,
  };
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return result;
}
