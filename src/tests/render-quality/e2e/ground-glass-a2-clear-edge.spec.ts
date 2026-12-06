import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  A2_GROUND_GLASS_CLEAR_EDGE_CONTRACT_PATH,
  A2_GROUND_GLASS_CLEAR_EDGE_POLICIES,
  A2_GROUND_GLASS_CLEAR_EDGE_SCHEMA,
  A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS,
  evaluateA2GroundGlassClearEdgeObservation,
  type A2GroundGlassClearEdgeObservation,
  type A2GroundGlassClearEdgePolicyObservation,
} from "../../../../scripts/ground-glass-a2/clear-edge-assessment.ts";

const FIXTURE_HTML_PATH = "/src/tests/e2e/fixtures/ground-glass-a2-clear-edge.html";
const sha256 = (value: string | Uint8Array): string => createHash("sha256").update(value).digest("hex");

const sourcePathHashes = (): Record<keyof typeof A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS, string> =>
  Object.fromEntries(
    Object.entries(A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS).map(([key, path]) => [key, sha256(readFileSync(resolve(path)))]),
  ) as Record<keyof typeof A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS, string>;

const predeclaredContractSha256 = (): string => {
  const source = readFileSync(resolve(A2_GROUND_GLASS_CLEAR_EDGE_CONTRACT_PATH), "utf8");
  const heading = "# A2 clear-depth edge contract (pre-confirmatory)";
  const finalParagraph = "No GPU experiment was run while preparing this specification. If the fixed source colors, actual edge coverage, depth attachment or deterministic fault sensitivity differ from these predeclared premises, retain the observation as failed/incomplete and correct the fixture contract before a new confirmatory run; do not tune acceptance to candidate output.";
  const start = source.indexOf(heading);
  const finalParagraphStart = source.indexOf(finalParagraph, start);
  if (start < 0 || finalParagraphStart < start) throw new Error("The committed independent clear-edge contract is missing");
  let end = finalParagraphStart + finalParagraph.length;
  if (source[end] === "\n") end += 1;
  return sha256(source.slice(start, end));
};

type BrowserProof = Readonly<{
  policy: Pick<A2GroundGlassClearEdgePolicyObservation,
    "id" | "nearM" | "farM" | "camera" | "shaderClipUniforms">;
  cocReconstructionUniforms: A2GroundGlassClearEdgePolicyObservation["cocReconstructionUniforms"];
  depthAttachment: A2GroundGlassClearEdgePolicyObservation["depthAttachment"];
  cocAttachment: A2GroundGlassClearEdgePolicyObservation["cocAttachment"];
  renderer: A2GroundGlassClearEdgePolicyObservation["renderer"];
  gatherUniforms: A2GroundGlassClearEdgePolicyObservation["gatherUniforms"];
  fixture: A2GroundGlassClearEdgePolicyObservation["fixture"];
  depthSamples: A2GroundGlassClearEdgePolicyObservation["depthSamples"];
  sourcePixels: Uint8Array;
  cocPixels: Uint8Array;
  finalPixelsByVariant: Readonly<Record<"candidate" | "fault" | "restored", Uint8Array>>;
}>;

declare global {
  interface Window {
    __a2ClearDepthProof?: BrowserProof;
  }
}

const capturePolicy = async (
  page: Page,
  key: "legacy" | "extended",
): Promise<A2GroundGlassClearEdgePolicyObservation> => {
  const policy = A2_GROUND_GLASS_CLEAR_EDGE_POLICIES[key];
  await page.goto(`${FIXTURE_HTML_PATH}?policy=${key}`);
  await expect.poll(() => page.locator("body").getAttribute("data-proof-ready"), {
    timeout: 30_000,
  }).toBe("true");
  const captured = await page.evaluate(async () => {
    const proof = window.__a2ClearDepthProof;
    if (!proof) throw new Error("A2 clear-depth raw GPU observations are missing");
    const gzipBase64 = async (bytes: Uint8Array): Promise<string> => {
      const compressed = new Uint8Array(await new Response(
        new Blob([bytes.slice().buffer as ArrayBuffer]).stream().pipeThrough(new CompressionStream("gzip")),
      ).arrayBuffer());
      let binary = "";
      for (let offset = 0; offset < compressed.length; offset += 0x8000) {
        binary += String.fromCharCode(...compressed.subarray(offset, offset + 0x8000));
      }
      return btoa(binary);
    };
    return {
      policy: proof.policy,
      cocReconstructionUniforms: proof.cocReconstructionUniforms,
      depthAttachment: proof.depthAttachment,
      cocAttachment: proof.cocAttachment,
      renderer: proof.renderer,
      gatherUniforms: proof.gatherUniforms,
      fixture: proof.fixture,
      depthSamples: proof.depthSamples,
      pixelReadbacks: {
        encoding: "gzip-base64-rgba8" as const,
        widthPx: 512,
        heightPx: 384,
        rasterOrigin: "webgl-bottom-left" as const,
        source: await gzipBase64(proof.sourcePixels),
        coc: await gzipBase64(proof.cocPixels),
        finalByVariant: {
          candidate: await gzipBase64(proof.finalPixelsByVariant.candidate),
          fault: await gzipBase64(proof.finalPixelsByVariant.fault),
          restored: await gzipBase64(proof.finalPixelsByVariant.restored),
        },
      },
    };
  });
  expect(captured.renderer.backend).toBe("webgl2");
  expect(captured.policy.id).toBe(policy.id);
  return {
    id: captured.policy.id,
    nearM: captured.policy.nearM,
    farM: captured.policy.farM,
    camera: captured.policy.camera,
    shaderClipUniforms: captured.policy.shaderClipUniforms,
    cocReconstructionUniforms: captured.cocReconstructionUniforms,
    depthAttachment: captured.depthAttachment,
    cocAttachment: captured.cocAttachment,
    renderer: captured.renderer,
    gatherUniforms: captured.gatherUniforms,
    fixture: captured.fixture,
    depthSamples: captured.depthSamples,
    pixelReadbacks: captured.pixelReadbacks,
  };
};

test("A2 clear-depth edge sensitivity passes both clip policies with a detected GPU fault", async ({ page }, testInfo) => {
  const sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const sourceHashes = sourcePathHashes();
  const contractSectionSha256 = predeclaredContractSha256();
  const legacy = await capturePolicy(page, "legacy");
  const extended = await capturePolicy(page, "extended");
  const observation: A2GroundGlassClearEdgeObservation = {
    schema: A2_GROUND_GLASS_CLEAR_EDGE_SCHEMA,
    producer: {
      sourceCommit,
      fixtureHtmlPath: A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS.fixtureHtml,
      fixtureHarnessPath: A2_GROUND_GLASS_CLEAR_EDGE_SOURCE_PATHS.fixtureHarness,
      transformVersion: "a2-clear-edge-policy-route/v1",
      currentSourceSha256: sourceHashes,
      contract: {
        path: A2_GROUND_GLASS_CLEAR_EDGE_CONTRACT_PATH,
        sourceCommit,
        sectionSha256: contractSectionSha256,
      },
    },
    policies: { legacy, extended },
  };
  const decision = evaluateA2GroundGlassClearEdgeObservation(observation);
  console.info("A2 clear-edge raw GPU observation:", JSON.stringify({ observation, decision }));
  writeFileSync(
    testInfo.outputPath("a2-clear-depth-edge-observation.json"),
    JSON.stringify({ clearEdgeObservation: observation, decision }, null, 2),
  );
  expect(decision.accepted, JSON.stringify(decision.issues)).toBe(true);
  for (const key of ["legacy", "extended"] as const) {
    const policyDecision = decision.policyDecisions[key];
    expect(policyDecision.variants.candidate.accepted).toBe(true);
    expect(policyDecision.variants.fault.accepted).toBe(false);
    expect(policyDecision.variants.fault.issues).toContain("fault-clear-edge-contaminated");
    expect(policyDecision.faultEdgeMaxChannelDelta).toBeGreaterThanOrEqual(8);
    expect(policyDecision.variants.restored.accepted).toBe(true);
    expect(policyDecision.candidateRestoredBufferIdentical).toBe(true);
  }
});
