import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, type Page, type TestInfo } from "@playwright/test";
import { parseRun, referenceCanvas, validateRun, validateRunArtifacts, type RunManifest } from "../lighting/manifest";

export async function attachRun(
  page: Page,
  testInfo: TestInfo,
  input: Omit<RunManifest, "schemaVersion" | "sourceCommit" | "sourceDirty" | "runId" | "environment" | "artifacts" | "visualEvidence">,
  png: Buffer | null,
  hardware: string | null = null,
) {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const runId = randomUUID();
  const canvas = png ? referenceCanvas(runId, png) : null;
  const manifest: RunManifest = {
    ...input, schemaVersion: 2, runId,
    visualEvidence: canvas ? "captured" : "not-captured", artifacts: canvas ? [canvas] : [],
    sourceCommit: git("rev-parse", "HEAD"), sourceDirty: Boolean(git("status", "--porcelain")),
    environment: {
      ...await page.evaluate(() => ({ browser: navigator.userAgent, platform: navigator.platform })),
      hardware,
    },
  };
  validateRun(manifest);
  const json = JSON.stringify(manifest, null, 2);
  const name = `rq1a-${runId}-manifest`;
  if (canvas && png) await testInfo.attach(canvas.attachment, { body: png, contentType: canvas.contentType });
  await testInfo.attach(name, { body: json, contentType: "application/json" });
  const retained = testInfo.attachments.find((entry) => entry.name === name)?.body;
  if (!retained) throw new Error("Manifest attachment is missing");
  const reloaded = parseRun(retained.toString("utf8"));
  expect(reloaded).toEqual(manifest);
  validateRunArtifacts(reloaded, testInfo.attachments);
  return manifest;
}
