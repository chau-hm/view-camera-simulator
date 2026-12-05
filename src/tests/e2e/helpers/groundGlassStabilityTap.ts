import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "vite";
import { injectUnique, instrumentRenderer } from "../../../../scripts/ground-glass-a1/source-injection.mjs";

/** Current-main test tap target. The historical A1 producer pin stays immutable. */
export const GROUND_GLASS_STABILITY_RENDERER_SHA256 =
  "f30c880e59c44830d03ac07ea94538334c0909b796c3b6000cfc14b3adcdbbe2";

const copyThroughFlag = "__ggStabilityCopyThrough";

export async function startGroundGlassStabilityTapServer(): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const root = process.cwd();
  const rendererPath = resolve(root, "src/render/GroundGlassRTT.tsx");
  let tap = await readFile(resolve(root, "scripts/ground-glass-a1/rtt-tap.txt"), "utf8");
  tap = injectUnique(tap, "        const coc = rawDebug ? null : pixels(cocRT);", "        const coc = null;");
  tap = injectUnique(
    tap,
    "        const final = pixels(finalRT);",
    `        const stabilityCopyThroughFault = globalThis.${copyThroughFlag} === true;
        if (stabilityCopyThroughFault) renderer.copyTextureToTexture(sourceRenderTarget.texture, finalRT.texture);
        const final = pixels(finalRT);`,
  );
  tap = injectUnique(
    tap,
    "expectedSubjectGeneration:auditExpectedSubjectGeneration, subjectGeneration:sceneSubjectGenerationRef.current,",
    "expectedSubjectGeneration:auditExpectedSubjectGeneration, resourceGeneration:resourceGenerationRef.current, subjectGeneration:sceneSubjectGenerationRef.current,",
  );
  tap = injectUnique(
    tap,
    "          width:widths[0], height:widths[1], finalWidth:finalRT.width, finalHeight:finalRT.height, raw:encode(raw), final:encode(final),",
    `          width:widths[0], height:widths[1], finalWidth:finalRT.width, finalHeight:finalRT.height,
          sourceStorage:{width:sourceRenderTarget.width,height:sourceRenderTarget.height,format:sourceRenderTarget.texture.format,type:sourceRenderTarget.texture.type,colorSpace:sourceRenderTarget.texture.colorSpace},
          finalStorage:{width:finalRT.width,height:finalRT.height,format:finalRT.texture.format,type:finalRT.texture.type,colorSpace:finalRT.texture.colorSpace},
          readbackTypes:{source:raw.constructor.name,final:final.constructor.name}, rasterOrigin:"bottom-left",
          stabilityCopyThroughFault, raw:encode(raw), final:encode(final),`,
  );

  const server = await createServer({
    root,
    base: "/",
    logLevel: "error",
    server: {
      host: "127.0.0.1",
      port: 0,
      strictPort: true,
      watch: null,
      hmr: { host: "127.0.0.1" },
    },
    plugins: [{
      name: "ground-glass-seeded-stability-current-source-tap",
      enforce: "pre",
      transform(code, id) {
        if (id !== rendererPath) return null;
        const rendererSha256 = createHash("sha256").update(code).digest("hex");
        if (rendererSha256 !== GROUND_GLASS_STABILITY_RENDERER_SHA256) {
          throw new Error(
            `Ground Glass stability tap requires reviewed current renderer ${GROUND_GLASS_STABILITY_RENDERER_SHA256}; found ${rendererSha256}`,
          );
        }
        // Adapt only this current test-owned tap to A2's effective completion.
        // The historical producer and its pinned anchor remain untouched.
        const adapted = injectUnique(
          code,
          "          request: completedRequestIdentity ?? frameRequest,",
          "          request: frameRequest,",
        );
        const instrumented = instrumentRenderer(adapted, tap);
        return { code: injectUnique(
          instrumented,
          "        const auditCompletion = {\n          status: \"completed\",\n          generation: frameGeneration,\n          request: frameRequest,",
          "        const auditCompletion = {\n          status: \"completed\",\n          generation: frameGeneration,\n          request: completedRequestIdentity ?? frameRequest,",
        ), map: null };
      },
    }],
  });
  try {
    await server.listen();
    const address = server.httpServer?.address();
    if (!address || typeof address === "string") {
      throw new Error("Could not resolve the test-owned Ground Glass stability server address");
    }
    return {
      baseUrl: `http://127.0.0.1:${address.port}`,
      close: () => server.close(),
    };
  } catch (error) {
    await server.close();
    throw error;
  }
}
