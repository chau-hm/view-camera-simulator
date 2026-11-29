import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  A2_GROUND_GLASS_A1_HISTORICAL_SOURCE_PINS,
  A2_GROUND_GLASS_CLIP_FIXTURE_SCHEMA,
  A2_GROUND_GLASS_CLIP_FIXTURE_SOURCE_PATHS,
  A2_GROUND_GLASS_CLIP_POLICIES,
  evaluateA2GroundGlassClipFixtureObservation,
  type A2GroundGlassClipFixtureObservation,
  type A2GroundGlassClipPolicyObservation,
} from "../../../../scripts/ground-glass-a2/clip-fixture-assessment.ts";

const FIXTURE_HTML_PATH = "/src/tests/e2e/fixtures/ground-glass-dof-edge.html";
const sha256 = (value: string | Uint8Array): string => createHash("sha256").update(value).digest("hex");

const hashSourcePath = (relativePath: string): string => sha256(readFileSync(resolve(relativePath)));

const requireSingleAnchor = (source: string, anchor: string, label: string): void => {
  const first = source.indexOf(anchor);
  if (first < 0 || first !== source.lastIndexOf(anchor)) {
    throw new Error(`A2 clip wrapper requires exactly one ${label} anchor`);
  }
};

const replaceSingleAnchor = (source: string, anchor: string, replacement: string, label: string): string => {
  requireSingleAnchor(source, anchor, label);
  return source.replace(anchor, replacement);
};

type BrowserDepthSample = Readonly<{ pixelX: number; pixelY: number; rgba: readonly number[] }>;
type BrowserRuntime = Readonly<{
  policyId: string;
  clip: Readonly<{ nearM: number; farM: number }>;
  camera: Readonly<{
    nearM: number;
    farM: number;
    projectionMatrixElements: readonly number[];
    inverseProjectionMatrixElements: readonly number[];
  }>;
  shaderClipUniforms: Readonly<{
    coc: Readonly<{ nearM: number; farM: number }>;
    gather: Readonly<{ nearM: number; farM: number }>;
  }>;
  depthAttachment: Readonly<{
    format: string;
    bits: number;
    witness: string;
    configuredType: string;
    objectType: string;
  }>;
  renderer: Readonly<{ backend: string; name: string }>;
  fixtureOptics: Readonly<{
    widthPx: number;
    heightPx: number;
    filmWidthMm: number;
    focalLengthMm: number;
    focusDistanceMm: number;
    fNumber: number;
    frontDistanceMm: number;
    backDistanceMm: number;
    samplePixelX: number;
    samplePixelY: number;
    backgroundPlaneWidthMm: number;
    backgroundPlaneHeightMm: number;
    openPixelX: number;
    openPixelY: number;
  }>;
  depthSamples: Readonly<{ open: BrowserDepthSample; background: BrowserDepthSample; foreground: BrowserDepthSample }>;
  openSample: Readonly<{
    sourceRgba: readonly number[];
    candidateRgba: readonly number[];
    candidateCocRgba: readonly number[];
  }>;
}>;

const transformFixtureSource = (
  source: string,
  policyKey: "legacy" | "extended",
): string => {
  const policy = A2_GROUND_GLASS_CLIP_POLICIES[policyKey];
  let transformed = source;
  transformed = replaceSingleAnchor(transformed, "const NEAR_M = 0.01;", `const NEAR_M = ${policy.nearM};`, "near clip");
  transformed = replaceSingleAnchor(transformed, "const FAR_M = 4;", `const FAR_M = ${policy.farM};`, "far clip");
  transformed = replaceSingleAnchor(
    transformed,
    "new THREE.PlaneGeometry(0.42, 0.32)",
    "new THREE.PlaneGeometry(0.16, 0.12)",
    "bounded background extent",
  );
  transformed = replaceSingleAnchor(
    transformed,
    "    const majorRadiusMm = decodeRadius(cocPixels, sampleX, sampleY);",
    `    const majorRadiusMm = decodeRadius(cocPixels, sampleX, sampleY);\n` +
      "    const sampleOffset = (sampleY * WIDTH + sampleX) * 4;\n" +
      "    const minorRadiusMm = Math.min(cocPixels[sampleOffset + 1], cocPixels[sampleOffset + 2]) / 255 * FOOTPRINT_STORAGE_MAX_MM;",
    "minor footprint measurement",
  );
  transformed = replaceSingleAnchor(
    transformed,
    "      majorRadiusMm,\n      majorRadiusPx: majorRadiusMm * WIDTH / FILM_WIDTH_MM,",
    "      majorRadiusMm,\n      minorRadiusMm,\n" +
      "      majorRadiusPx: majorRadiusMm * WIDTH / FILM_WIDTH_MM,\n" +
      "      minorRadiusPx: minorRadiusMm * WIDTH / FILM_WIDTH_MM,",
    "reported major/minor footprint",
  );
  transformed = replaceSingleAnchor(
    transformed,
    "    candidatePixels: candidate,\n    legacyPixels: legacy,\n    sourcePixels,\n    cocPixels: candidateCocPixels,",
    "    rawPixels: {\n" +
      "      source: sourcePixels,\n" +
      "      finalByVariant: { candidate: outputPixels.candidate, wrongCoc: outputPixels.wrongCoc, " +
      "excessiveBlur: outputPixels.excessiveBlur, zeroBlur: outputPixels.zeroBlur, " +
      "legacy: outputPixels.legacy, restored: outputPixels.restored },\n" +
      "      cocByVariant: { candidate: cocPixelsByVariant.candidate, wrongCoc: cocPixelsByVariant.wrongCoc, " +
      "excessiveBlur: cocPixelsByVariant.excessiveBlur, zeroBlur: cocPixelsByVariant.candidate, " +
      "legacy: cocPixelsByVariant.candidate, restored: cocPixelsByVariant.restored },\n" +
      "    },",
    "actual source/final/CoC pixel readbacks",
  );

  const proofAnchor = "window.__groundGlassDofEdgeProof = {";
  const runtimeInjection = `
const a2Runtime = (() => {
  const a2Gl = renderer.getContext();
  renderer.setRenderTarget(sourceTarget);
  const a2DepthBits = a2Gl.getFramebufferAttachmentParameter(
    a2Gl.FRAMEBUFFER, a2Gl.DEPTH_ATTACHMENT, a2Gl.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE,
  );
  const a2DepthObjectTypeCode = a2Gl.getFramebufferAttachmentParameter(
    a2Gl.FRAMEBUFFER, a2Gl.DEPTH_ATTACHMENT, a2Gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE,
  );
  renderer.setRenderTarget(null);
  const a2ProbeTarget = new THREE.WebGLRenderTarget(1, 1, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: false,
    stencilBuffer: false,
  });
  a2ProbeTarget.texture.colorSpace = THREE.NoColorSpace;
  const a2ProbeMaterial = new THREE.ShaderMaterial({
    vertexShader: groundGlassVertexShader,
    fragmentShader: "precision highp float;\\n" +
      "varying vec2 vUv;\\n" +
      "uniform sampler2D tDepth;\\n" +
      "uniform vec2 depthProbeUv;\\n" +
      "void main(){\\n" +
      "  float depth = texture2D(tDepth, depthProbeUv).r;\\n" +
      "  if(depth >= 0.9999999){ gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }\\n" +
      "  float packed = floor(depth * 16777216.0);\\n" +
      "  float highByte = floor(packed / 65536.0);\\n" +
      "  float remaining = packed - highByte * 65536.0;\\n" +
      "  float middleByte = floor(remaining / 256.0);\\n" +
      "  float lowByte = remaining - middleByte * 256.0;\\n" +
      "  gl_FragColor = vec4(vec3(highByte, middleByte, lowByte) / 255.0, 1.0);\\n" +
      "}",
    uniforms: {
      tDepth: { value: sourceTarget.depthTexture },
      depthProbeUv: { value: new THREE.Vector2() },
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const a2ProbeRead = (pixelX, pixelY) => {
    a2ProbeMaterial.uniforms.depthProbeUv.value.set((pixelX + 0.5) / WIDTH, (pixelY + 0.5) / HEIGHT);
    draw(a2ProbeTarget, a2ProbeMaterial);
    const rgba = new Uint8Array(4);
    renderer.readRenderTargetPixels(a2ProbeTarget, 0, 0, 1, 1, rgba);
    return Array.from(rgba);
  };
  const a2DepthSamples = {
    open: { pixelX: 0, pixelY: 0, rgba: a2ProbeRead(0, 0) },
    background: { pixelX: 232, pixelY: 192, rgba: a2ProbeRead(232, 192) },
    foreground: { pixelX: 288, pixelY: 192, rgba: a2ProbeRead(288, 192) },
  };
  a2ProbeMaterial.dispose();
  a2ProbeTarget.dispose();
  renderer.setRenderTarget(null);
  const raw = results["focus-foreground-400-f2_8"].rawPixels;
  const pixelRgbaAt = (pixels, x, y) => {
    const offset = (y * WIDTH + x) * 4;
    return Array.from(pixels.subarray(offset, offset + 4));
  };
  return {
    policyId: ${JSON.stringify(policy.id)},
    clip: { nearM: NEAR_M, farM: FAR_M },
    camera: {
      nearM: camera.near, farM: camera.far,
      projectionMatrixElements: Array.from(camera.projectionMatrix.elements),
      inverseProjectionMatrixElements: Array.from(camera.projectionMatrixInverse.elements),
    },
    shaderClipUniforms: {
      coc: { nearM: cocMaterial.uniforms.near.value, farM: cocMaterial.uniforms.far.value },
      gather: { nearM: gatherMaterials.candidate.uniforms.near.value, farM: gatherMaterials.candidate.uniforms.far.value },
    },
    depthAttachment: {
      format: a2DepthBits === 16 ? "DEPTH_COMPONENT16" : "unsupported-depth-format",
      bits: a2DepthBits,
      witness: "FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE",
      configuredType: sourceTarget.depthTexture.type === THREE.UnsignedShortType ? "THREE.UnsignedShortType" : "unsupported",
      objectType: a2DepthObjectTypeCode === a2Gl.TEXTURE ? "TEXTURE" : String(a2DepthObjectTypeCode),
    },
    renderer: { backend: renderer.capabilities.isWebGL2 ? "webgl2" : "webgl1", name: a2Gl.getParameter(a2Gl.RENDERER) },
    fixtureOptics: {
      widthPx: WIDTH, heightPx: HEIGHT, filmWidthMm: FILM_WIDTH_MM,
      focalLengthMm: FOCAL_LENGTH_MM, focusDistanceMm: 400, fNumber: 2.8,
      frontDistanceMm: FRONT_DISTANCE_MM, backDistanceMm: BACK_DISTANCE_MM,
      samplePixelX: 232, samplePixelY: 192,
      backgroundPlaneWidthMm: 160, backgroundPlaneHeightMm: 120,
      openPixelX: 0, openPixelY: 0,
    },
    depthSamples: a2DepthSamples,
    openSample: {
      sourceRgba: pixelRgbaAt(raw.source, 0, 0),
      candidateRgba: pixelRgbaAt(raw.finalByVariant.candidate, 0, 0),
      candidateCocRgba: pixelRgbaAt(raw.cocByVariant.candidate, 0, 0),
    },
  };
})();
`;
  transformed = replaceSingleAnchor(transformed, proofAnchor, `${runtimeInjection}\n${proofAnchor}`, "A2 runtime witness");
  transformed = replaceSingleAnchor(
    transformed,
    "  backend: renderer.capabilities.isWebGL2 ? \"webgl2\" : \"webgl1\",",
    "  a2Runtime,\n  rawPixelReadbacks: results[\"focus-foreground-400-f2_8\"].rawPixels,\n" +
      "  backend: renderer.capabilities.isWebGL2 ? \"webgl2\" : \"webgl1\",",
    "A2 current proof fields",
  );
  return transformed;
};

const capturePolicy = async (
  page: Page,
  policyKey: "legacy" | "extended",
  transformedHashByPolicy: Record<string, string>,
): Promise<A2GroundGlassClipPolicyObservation> => {
  const policy = A2_GROUND_GLASS_CLIP_POLICIES[policyKey];
  await page.goto(`${FIXTURE_HTML_PATH}?a2Policy=${policyKey}`);
  await expect.poll(() => page.locator("body").getAttribute("data-proof-ready"), {
    timeout: 30_000,
  }).toBe("true");
  const captured = await page.evaluate(async () => {
    const result = window.__groundGlassDofEdgeProof as unknown as {
      a2Runtime: BrowserRuntime;
      backend: string;
      renderer: string;
      scene: { frontDistanceMm: number; backDistanceMm: number; edgePixelX: number };
      opticalSourceLuminanceRow: number[];
      rawPixelReadbacks: {
        source: Uint8Array;
        finalByVariant: Record<string, Uint8Array>;
        cocByVariant: Record<string, Uint8Array>;
      };
    };
    if (!result?.a2Runtime || !result.rawPixelReadbacks) throw new Error("A2 raw GPU observations are missing");
    const gzipBase64InBrowser = async (bytes: Uint8Array): Promise<string> => {
      const compressed = new Uint8Array(await new Response(
        new Blob([bytes.slice().buffer as ArrayBuffer]).stream().pipeThrough(new CompressionStream("gzip")),
      ).arrayBuffer());
      let binary = "";
      for (let offset = 0; offset < compressed.length; offset += 0x8000) {
        binary += String.fromCharCode(...compressed.subarray(offset, offset + 0x8000));
      }
      return btoa(binary);
    };
    const variants = ["candidate", "wrongCoc", "excessiveBlur", "zeroBlur", "legacy", "restored"] as const;
    const finalByVariant = Object.fromEntries(await Promise.all(variants.map(async (name) => [
      name,
      await gzipBase64InBrowser(result.rawPixelReadbacks.finalByVariant[name]!),
    ])));
    const cocByVariant = Object.fromEntries(await Promise.all(variants.map(async (name) => [
      name,
      await gzipBase64InBrowser(result.rawPixelReadbacks.cocByVariant[name]!),
    ])));
    return {
      runtime: result.a2Runtime,
      backend: result.backend,
      renderer: result.renderer,
      scene: result.scene,
      sourceLuminanceRow: result.opticalSourceLuminanceRow,
      pixelReadbacks: {
        encoding: "gzip-base64-rgba8" as const,
        widthPx: 512,
        heightPx: 384,
        rasterOrigin: "webgl-bottom-left" as const,
        source: await gzipBase64InBrowser(result.rawPixelReadbacks.source),
        finalByVariant,
        cocByVariant,
        depthSamples: result.a2Runtime.depthSamples,
        openSample: result.a2Runtime.openSample,
      },
    };
  });

  expect(captured.backend).toBe("webgl2");
  expect(captured.runtime.policyId).toBe(policy.id);
  expect(transformedHashByPolicy[policyKey]).toMatch(/^[a-f0-9]{64}$/);
  return {
    id: captured.runtime.policyId,
    clip: captured.runtime.clip,
    camera: captured.runtime.camera,
    shaderClipUniforms: captured.runtime.shaderClipUniforms,
    depthAttachment: captured.runtime.depthAttachment,
    renderer: captured.runtime.renderer,
    fixtureOptics: captured.runtime.fixtureOptics,
    opticalSourceLuminanceRow: captured.sourceLuminanceRow,
    pixelReadbacks: captured.pixelReadbacks,
    faultSettings: {
      wrongCoc: "production-CoC-signed-diameter-negated",
      excessiveBlur: "production-CoC-major-and-minor-radii-multiplied-by-3",
      zeroBlur: "production-gather-returns-sharp-source",
      legacyDepthTolerance: "max(20mm,centerDistanceMm*0.015)",
    },
    transformedFixtureSha256: transformedHashByPolicy[policyKey]!,
  };
};

test("A2 controlled depth-edge optics remain valid under matched legacy and extended clips", async ({ page }, testInfo) => {
  const sourcePathHashes = Object.fromEntries(
    Object.entries(A2_GROUND_GLASS_CLIP_FIXTURE_SOURCE_PATHS).map(([key, path]) => [key, hashSourcePath(path)]),
  ) as Record<keyof typeof A2_GROUND_GLASS_CLIP_FIXTURE_SOURCE_PATHS, string>;
  expect(sourcePathHashes.fixture).toBe(A2_GROUND_GLASS_A1_HISTORICAL_SOURCE_PINS.fixtureSha256);
  expect(sourcePathHashes.evaluator).toBe(A2_GROUND_GLASS_A1_HISTORICAL_SOURCE_PINS.evaluatorSha256);
  expect(sourcePathHashes.shaderBinding).toBe(A2_GROUND_GLASS_A1_HISTORICAL_SOURCE_PINS.shaderBindingSha256);

  const transformedHashByPolicy: Record<string, string> = {};
  await page.route("**/src/tests/e2e/fixtures/ground-glass-dof-edge.html*", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const policyKey = new URL(route.request().url()).searchParams.get("a2Policy");
    if (policyKey !== "legacy" && policyKey !== "extended") throw new Error("A2 clip policy query is required");
    const scriptSource = "/src/tests/e2e/fixtures/ground-glass-dof-edge-harness.ts";
    const changedBody = replaceSingleAnchor(
      body,
      `src="${scriptSource}"`,
      `src="${scriptSource}?a2Policy=${policyKey}"`,
      "parameterized fixture harness URL",
    );
    await route.fulfill({ response, body: changedBody });
  });
  await page.route("**/src/tests/e2e/fixtures/ground-glass-dof-edge-harness.ts*", async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    const policyKey = new URL(route.request().url()).searchParams.get("a2Policy");
    if (policyKey !== "legacy" && policyKey !== "extended") throw new Error("A2 clip policy query is required");
    const transformed = transformFixtureSource(source, policyKey);
    transformedHashByPolicy[policyKey] = sha256(transformed);
    await route.fulfill({ response, body: transformed });
  });

  const legacy = await capturePolicy(page, "legacy", transformedHashByPolicy);
  const extended = await capturePolicy(page, "extended", transformedHashByPolicy);
  const observation: A2GroundGlassClipFixtureObservation = {
    schema: A2_GROUND_GLASS_CLIP_FIXTURE_SCHEMA,
    producer: {
      sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
      fixturePath: A2_GROUND_GLASS_CLIP_FIXTURE_SOURCE_PATHS.fixture,
      transformVersion: "a2-clip-policy-transform/v2",
      currentSourceSha256: sourcePathHashes,
      historicalA1SourcePins: A2_GROUND_GLASS_A1_HISTORICAL_SOURCE_PINS,
    },
    scene: { frontDistanceMm: 400, backDistanceMm: 410, edgePixelX: 256 },
    policies: { legacy, extended },
  };
  const decision = evaluateA2GroundGlassClipFixtureObservation(observation);
  console.info("A2 clip fixture raw GPU observation:", JSON.stringify({ observation, decision }));
  writeFileSync(testInfo.outputPath("a2-clip-fixture-observation.json"), JSON.stringify({ observation, decision }, null, 2));
  expect(decision.accepted, JSON.stringify(decision.issues)).toBe(true);
  expect(decision.policyDecisions.legacy.accepted).toBe(true);
  expect(decision.policyDecisions.extended.accepted).toBe(true);
});
