import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import {
  A2_GROUND_GLASS_TILTED_RESPONSE_SCHEMA,
  A2_GROUND_GLASS_TILTED_RESPONSE_SOURCE_PATHS,
  evaluateA2GroundGlassTiltedResponseObservation,
  type A2GroundGlassTiltedResponseObservation,
} from "../../../../scripts/ground-glass-a2/tilted-response-assessment.ts";

const sha256 = (value: string | Uint8Array): string => createHash("sha256").update(value).digest("hex");
const hashSourcePath = (relativePath: string): string => sha256(readFileSync(resolve(relativePath)));

test("A2 controlled tilted local response qualifies production fields and faults under both clips", async ({ page }, testInfo) => {
  const sourceDigests = Object.fromEntries(
    Object.entries(A2_GROUND_GLASS_TILTED_RESPONSE_SOURCE_PATHS)
      .map(([key, path]) => [key, hashSourcePath(path)]),
  ) as Record<keyof typeof A2_GROUND_GLASS_TILTED_RESPONSE_SOURCE_PATHS, string>;
  await page.goto("/src/tests/e2e/fixtures/ground-glass-a2-tilted-response.html");
  await expect.poll(() => page.locator("body").getAttribute("data-proof-ready"), { timeout: 30_000 }).toBe("true");
  const captured = await page.evaluate(async () => {
    const proof = window.__groundGlassA2TiltedResponseProof as unknown as {
      ready: boolean;
      policies: Record<string, {
        sourcePixels: Uint8Array;
        finalPixels: Record<string, Uint8Array>;
        cocHalfBits: Record<string, Uint16Array>;
        [key: string]: unknown;
      }>;
    };
    if (!proof?.ready) throw new Error("Actual tilted response GPU buffers are missing");
    const gzip = async (bytes: Uint8Array): Promise<string> => {
      const compressed = new Uint8Array(await new Response(
        new Blob([bytes.slice().buffer as ArrayBuffer]).stream().pipeThrough(new CompressionStream("gzip")),
      ).arrayBuffer());
      let binary = "";
      for (let offset = 0; offset < compressed.length; offset += 0x8000) {
        binary += String.fromCharCode(...compressed.subarray(offset, offset + 0x8000));
      }
      return btoa(binary);
    };
    const variants = ["candidate", "excessiveBlur", "zeroBlur", "restored"] as const;
    const policies = {} as Record<string, Record<string, unknown>>;
    for (const key of ["legacy", "extended"] as const) {
      const raw = proof.policies[key]!;
      const cocHalfBits = Object.fromEntries(await Promise.all(variants.map(async (variant) => {
        const bytes = new Uint8Array(raw.cocHalfBits[variant]!.buffer.slice(0));
        return [variant, await gzip(bytes)];
      })));
      const finalPixels = Object.fromEntries(await Promise.all(variants.map(async (variant) =>
        [variant, await gzip(raw.finalPixels[variant]!)])));
      policies[key] = {
        ...raw,
        sourcePixels: await gzip(raw.sourcePixels),
        finalPixels,
        cocHalfBits,
      };
    }
    return { policies };
  });
  const observation: A2GroundGlassTiltedResponseObservation = {
    schema: A2_GROUND_GLASS_TILTED_RESPONSE_SCHEMA,
    producer: {
      sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
      transformVersion: "a2-tilted-local-response-fixed-profile-v1",
      sourceDigests,
    },
    policyOrder: ["legacy", "extended"],
    policies: captured.policies as unknown as A2GroundGlassTiltedResponseObservation["policies"],
  };
  const decision = evaluateA2GroundGlassTiltedResponseObservation(observation);
  console.info("A2 tilted local-response observation:", JSON.stringify({ observation, decision }));
  writeFileSync(testInfo.outputPath("a2-tilted-local-response-observation.json"), JSON.stringify({ observation, decision }, null, 2));
  expect(decision.accepted).toBe(true);
  if (!("policies" in decision)) throw new Error("Tilted response evaluator did not return policy decisions");
  expect(decision.policies.legacy.variants.candidate.accepted).toBe(true);
  expect(decision.policies.extended.variants.candidate.accepted).toBe(true);
  expect(decision.policies.legacy.variants.excessiveBlur.accepted).toBe(false);
  expect(decision.policies.extended.variants.excessiveBlur.accepted).toBe(false);
  expect(decision.policies.legacy.variants.zeroBlur.accepted).toBe(false);
  expect(decision.policies.extended.variants.zeroBlur.accepted).toBe(false);
});
