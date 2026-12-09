import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { createServer } from "vite";
import { injectUnique } from "../../../../scripts/ground-glass-a1/source-injection.mjs";

const expected = "f30c880e59c44830d03ac07ea94538334c0909b796c3b6000cfc14b3adcdbbe2";
const rendererFile = resolve("src/render/GroundGlassRTT.tsx");
const server = await createServer({
  base: "/",
  server: { host: "127.0.0.1", port: Number(process.env.E08_PORT ?? 4293), strictPort: true },
  plugins: [{
    name: "rq1b1-test-only-webgl-observation",
    enforce: "pre",
    transform(code, id) {
      if (id !== rendererFile) return null;
      if (createHash("sha256").update(code).digest("hex") !== expected) {
        throw new Error("E08 observation renderer changed; revalidate the two observation sites");
      }
      code = injectUnique(code, "        gl.render(scene, cam);\n      } finally {\n        if (receiver", `        withE08Input(window.e08Arm, subject, sourceRenderTarget, () => gl.render(scene, cam));
      } finally {
        if (receiver`);
      code = injectUnique(code, "      displayOutputCompleted = true;", `      displayOutputCompleted = true;
      if (window.e08Arm && frameRequest && frameGeneration && !hdrColor && !rawDebug &&
          window.e08Arm.requestId === frameRequest.requestId) {
        observeE08(window.e08Arm, {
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
        code: 'import { withE08Input, observeE08 } from "/src/tests/render-quality/lighting/e08Probe.ts";\n' + code,
        map: null,
      };
    },
  }],
});
await server.listen();
