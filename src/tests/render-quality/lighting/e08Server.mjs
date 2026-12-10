import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { createServer } from "vite";
import { injectUnique } from "../../../../scripts/ground-glass-a1/source-injection.mjs";

const expected = "f30c880e59c44830d03ac07ea94538334c0909b796c3b6000cfc14b3adcdbbe2";
const rendererFile = resolve("src/render/GroundGlassRTT.tsx");
const harnessFile = resolve("src/tests/render-quality/lighting/harness.tsx");
const probe = "/src/tests/render-quality/lighting/e08Probe.ts";
// Evaluate from the renderer's locals at both draw sites. No target or renderer
// object escapes the synchronous draw. Runtime owner is assigned by GroundGlassRTT.
const owner = `{
  requestId: frameRequest.requestId, generationId: frameGeneration.generationId,
  frameId: frameGeneration.generationId + ":frame:" + (frameSequenceRef.current + 1),
  allocationId: sourceRenderTarget.texture.uuid, runtimeOwnerId, resourceGeneration: resourceGenerationRef.current,
  subjectGeneration: sceneSubjectGenerationRef.current,
  subjectId: mountedSceneSubjectRef.current.group.uuid, fixture: mountedSceneSubjectRef.current.group.name, aperture
}`;
const eligible = `frameRequest?.channelId === "default" && frameGeneration?.channelId === "default" &&
  frameRequest.sceneId === sceneDefinition.id && !hdrColor && !rawDebug &&
  mountedSceneSubjectRef.current?.group.name === "photographic-throughput"`;
const server = await createServer({
  base: "/",
  server: { host: "127.0.0.1", port: Number(process.env.E08_PORT ?? 4293), strictPort: true },
  plugins: [{
    name: "rq1b1-test-only-webgl-observation",
    enforce: "pre",
    transform(code, id) {
      if (id === harnessFile) {
        if (createHash("sha256").update(code).digest("hex") !==
            "5087b3011025a8ed6bea51e25d0da2f17ebd8d5fcf27555a67f0ec11958ca98d") {
          throw new Error("E08 parent F06 completion contract changed");
        }
        code = injectUnique(code, "      gate.accept(undefined);", "      cancelE08();\n      gate.accept(undefined);");
        code = injectUnique(code, "onFrameResult={pilot ? result => {", "onFrameResult={pilot ? result => { try {");
        code = injectUnique(code, "    } : undefined}\n    onRuntimeInfoChange", `    } finally { finishE08(result); }
    } : undefined}
    onRuntimeInfoChange`);
        return { code: `import { cancelE08, finishE08 } from "${probe}";\n` + code, map: null };
      }
      if (id !== rendererFile) return null;
      if (createHash("sha256").update(code).digest("hex") !== expected) {
        throw new Error("E08 observation renderer changed; revalidate the two observation sites");
      }
      code = injectUnique(code, "        gl.render(scene, cam);\n      } finally {\n        if (receiver", `        if (${eligible}) drawE08(${owner}, subject, sourceRenderTarget, () => gl.render(scene, cam));
        else { cancelE08(); gl.render(scene, cam); }
      } finally {
        if (receiver`);
      code = injectUnique(code, "      displayOutputCompleted = true;", `      displayOutputCompleted = true;
      if (${eligible}) {
        observeE08(${owner}, {
          renderer, source: sourceRenderTarget, depth: actualDepthTexture, coc: cocRT,
          far: gatherRT, near: nearGatherRT, composite: finalRT, camera: cam,
          subject: mountedSceneSubjectRef.current?.group, material: compositeMaterial,
          requestId: (completedRequestIdentity ?? frameRequest).requestId,
          generationId: frameGeneration.generationId,
          frameId: frameGeneration.generationId + ":frame:" + (frameSequenceRef.current + 1),
          aperture, resourceGeneration: resourceGenerationRef.current,
          subjectGeneration: sceneSubjectGenerationRef.current, viewport: dimsRef.current,
          cocStorageFormat: post.cocStorageFormat, cocStorageMaxMm, footprintStorageMaxMm,
          previewMode, displayTransform, focalLengthMm, renderQuality
        });
      }`);
      return {
        code: `import { cancelE08, drawE08, observeE08 } from "${probe}";\n` + code,
        map: null,
      };
    },
  }],
});
await server.listen();
