import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { injectUnique } from "../ground-glass-a1/source-injection.mjs";

const resetTags = ["legacy-reset", "extended-reset", "legacy-return-reset"];
const entrypoint = "capture-reset-r188.mjs";
const rasterProfile = "a2-swiftshader-reset-same-transaction/v1";
const legacyCaptureSha256 = "a03bf1d0aa188b1826eed4da91cb7952152e8dc626945bd52895cda1bc77ddf1";
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

// Inject into the same synchronous frame tap that reads the original targets.
// The existing observer replays the actual opaque draw list and restores all
// owned targets before the original frame emits its completion.
function addResetRaster(code, addRasterTap, tags, profile) {
  const slot = "let a2Raster = null;\n        if (auditRequest.grid) {";
  code = addRasterTap(code);
  if (code.split(slot).length !== 2) throw Error("A2 Reset raster tap gate changed");
  code = code.replace(slot, `let a2Raster = null;
        if (auditRequest.grid && ${JSON.stringify(tags)}.includes(auditRequest.tag)) {`);
  const profileSlot = 'profile:"a2-swiftshader-visibility/v1"';
  if (code.split(profileSlot).length !== 2) throw Error("A2 Reset raster tap profile changed");
  code = code.replace(profileSlot, `profile:${JSON.stringify(profile)}`);
  const observerSlot = "depth, a2GpuObserver, a2Raster, attachmentDepthBits,";
  if (code.split(observerSlot).length !== 2) throw Error("A2 Reset raster tap observation changed");
  return code.replace(observerSlot, `depth, a2GpuObserver, a2Raster, attachmentDepthBits,
          a2ResetWebGL: {
            threeRevision: THREE.REVISION,
            renderer: context.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER),
            version: context.getParameter(context.VERSION)
          },`);
}

const [root, output, rendererSha, mode] = process.argv.slice(2);
if (!root || !output || !/^[a-f0-9]{64}$/.test(rendererSha ?? "") || mode !== "transition") {
  throw Error("Usage: node scripts/ground-glass-a2/capture-reset-r188.mjs <candidate> <output> <renderer-sha256> transition");
}
const a2 = await realpath(resolve(root, "scripts/ground-glass-a2"));
if (fileURLToPath(import.meta.url) !== resolve(a2, entrypoint)) {
  throw Error("Run the r188 Reset producer from the supplied candidate checkout");
}

const original = await readFile(resolve(a2, "capture.mjs"));
if (hash(original) !== legacyCaptureSha256) throw Error("A2 legacy Reset producer changed; review before extending its tap");

const a1Injection = JSON.stringify(pathToFileURL(resolve(a2, "../ground-glass-a1/source-injection.mjs")).href);
const rasterImport = `import {addRasterTap} from ${JSON.stringify(pathToFileURL(resolve(a2, "raster-tap.mjs")).href)};`;
const backend = process.platform === "linux" ? "linux-swiftshader-webgl2" : "local-swiftshader-webgl2";

let capture = original.toString("utf8");
capture = injectUnique(capture, "from '../ground-glass-a1/source-injection.mjs';", `from ${a1Injection};`);
capture = injectUnique(capture, "const useLinuxSwiftShader=process.env.A2_CURRENT_SOFTWARE_WEBGL==='1';", "const useLinuxSwiftShader=true;");
capture = injectUnique(capture, "if(useLinuxSwiftShader&&process.platform!=='linux')throw Error('A2_CURRENT_SOFTWARE_WEBGL=1 is supported only on Linux');", "");
capture = injectUnique(capture, "'capture.mjs','instrumentation.mjs','precision-observer.mjs'",
  "'capture.mjs','instrumentation.mjs','precision-observer.mjs','capture-reset-r188.mjs','raster-tap.mjs','raster-observer.mjs'");
capture = injectUnique(capture, "if(useLinuxSwiftShader) {", `script=injectUnique(script,'const sourceBytes = await readFile', ${JSON.stringify(
  `${rasterImport}\nconst addResetRaster = ${addResetRaster};\nconst sourceBytes = await readFile`,
)});
script=injectUnique(script,'code = instrumentA2Renderer(code, a2RendererSha, tap);', ${JSON.stringify(
  `code = addResetRaster(instrumentA2Renderer(code, a2RendererSha, tap), addRasterTap, ${JSON.stringify(resetTags)}, ${JSON.stringify(rasterProfile)});`,
)});
if(useLinuxSwiftShader) {`);

const evidenceBinding = `    const observedWebGL = data.a2ResetWebGL;
    if (observedWebGL?.threeRevision !== "188" || observedWebGL.renderer !== data.adapter ||
        !/^WebGL 2\\.0/.test(observedWebGL.version ?? "") || !/SwiftShader/i.test(observedWebGL.renderer ?? "") ||
        data.attachmentDepthBits !== (grid ? 24 : null)) {
      throw Error("A2 r188 Reset WebGL2 SwiftShader identity or source depth target mismatch");
    }
    const requiresRaster = ${JSON.stringify(resetTags)}.includes(tag);
    if (requiresRaster !== Boolean(data.a2Raster)) throw Error("A2 r188 Reset raster presence mismatch: " + tag);
    if (requiresRaster) {
      const {geometry, ...raster} = data.a2Raster;
      if (raster.tag !== tag || raster.frameId !== data.frameId || raster.sourceTargetId !== raster.originalColor ||
          raster.sourceDepthId !== raster.originalDepth || !raster.sourceTargetId || !raster.sourceDepthId ||
          JSON.stringify(raster.request) !== JSON.stringify(data.completion.request) ||
          JSON.stringify(raster.generation) !== JSON.stringify(data.completion.generation) ||
          JSON.stringify(raster.subjectGeneration) !== JSON.stringify(data.subjectGeneration) ||
          JSON.stringify(raster.cameraWorld) !== JSON.stringify(data.cameraWorld) ||
          JSON.stringify(raster.projection) !== JSON.stringify(data.projection) ||
          raster.nearM !== data.nearM || raster.farM !== data.farM || raster.policy !== a2ExpectedPolicy ||
          raster.size[0] !== data.width || raster.size[1] !== data.height ||
          raster.sourceDepth !== depth || !coc) {
        throw Error("A2 r188 Reset same-transaction evidence mismatch: " + tag);
      }
      const geometryPath = resolve(output, "raster-geometry.json");
      if (tag === "legacy-reset") await writeFile(geometryPath, geometry, {flag:"wx"});
      const digest = bytes => createHash("sha256").update(bytes).digest("hex");
      const geometrySha256 = digest(geometry);
      if (digest(await readFile(geometryPath)) !== geometrySha256) throw Error("A2 Reset mounted raster inventory changed");
      const frameFileSha256 = {
        raw:digest(sourcePixels), raw32:digest(rawSample.sample),
        final:digest(finalPixels), final32:digest(finalSample.sample),
        depth:digest(Buffer.from(depth, "base64")), coc:digest(capturedCoCFile),
      };
      data.a2Raster = {...raster, geometrySha256, observerSha256:digest(JSON.stringify(data.a2GpuObserver)), frameFileSha256};
    }
    const profileText=`;

capture = injectUnique(capture,
  "const dir=resolve(root,'.dream-loop/research/a2-generated');",
  `script=injectUnique(script,${JSON.stringify('    if(coc)await writeFile(path("coc.bin.gz"),gzipSync(Buffer.from(coc,"base64")));')},${JSON.stringify(
    '    const capturedCoCFile=coc?gzipSync(Buffer.from(coc,"base64")):null;\n    if(capturedCoCFile)await writeFile(path("coc.bin.gz"),capturedCoCFile);',
  )});
script=injectUnique(script,"    const profileText=", ${JSON.stringify(evidenceBinding)});
script=injectUnique(script,"a2ProducerDigests:", 'a2CaptureEntrypoint:${JSON.stringify(entrypoint)},a2CaptureVariant:"r188-reset-same-transaction-v1",a2ProducerDigests:');
const dir=resolve(root,'.dream-loop/research/a2-generated');`);
capture = injectUnique(capture, "JSON.stringify(useLinuxSwiftShader?'linux-swiftshader-webgl2':'host-default-webgl2')",
  `JSON.stringify(${JSON.stringify(backend)})`);

await import(`data:text/javascript;base64,${Buffer.from(capture).toString("base64")}`);
