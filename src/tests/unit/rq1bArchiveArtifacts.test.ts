// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import type { Readable } from "node:stream";
import { verifyArchiveArtifacts } from "../render-quality/lighting/archiveArtifacts";
import { referenceCanvas, type RunManifest } from "../render-quality/lighting/manifest";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=", "base64");
const file = `data/${"a".repeat(40)}.png`;
const run = (id: string): RunManifest => ({
  schemaVersion: 2, runId: id, sourceCommit: "a".repeat(40), sourceDirty: false,
  subject: { kind: "fixture", id: "fixture", version: "1" }, experiment: "test", preset: "test",
  renderer: { implementation: "webgl-renderer", api: "webgl2", revision: "test", fallback: "none" },
  surface: "fixture-webgl", material: {}, lighting: {}, camera: {}, contributions: [], quality: "test",
  environment: { browser: "test", platform: "test", hardware: null },
  resolution: { image: [1, 1], requested: [1, 1], target: null, dpr: 1 },
  warmup: "test", sampling: "test", regions: [], results: [], limitations: [],
  visualEvidence: "captured", artifacts: [referenceCanvas(id, png)],
});
const attempts = (r: RunManifest) => ({ status: "passed", attachments: [
  { name: `rq1a-${r.runId}-manifest`, contentType: "application/json", body: JSON.stringify(r) },
  { name: `rq1a-${r.runId}-canvas`, contentType: "image/png", path: file },
] });
type Attempt = ReturnType<typeof attempts>;
const dirs: string[] = [];
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }); });
async function report(results: Attempt[], image: Buffer | null = png) {
  // Use the same ZIP container and attachment structure as the retained Playwright HTML report.
  const { yazl } = createRequire(import.meta.url)("playwright-core/lib/utilsBundle") as {
    yazl: { ZipFile: new () => { addBuffer(bytes: Buffer, name: string): void; end(): void; outputStream: Readable } };
  };
  const zip = new yazl.ZipFile();
  zip.addBuffer(Buffer.from(JSON.stringify({ tests: [{ results }] })), "ab12.json");
  zip.end();
  const chunks: Buffer[] = [];
  for await (const chunk of zip.outputStream) chunks.push(Buffer.from(chunk));
  const root = mkdtempSync(join(tmpdir(), "rq1b-images-"));
  dirs.push(root);
  writeFileSync(join(root, "index.html"), `<template id="playwrightReportBase64">data:application/zip;base64,${Buffer.concat(chunks).toString("base64")}</template>`);
  mkdirSync(join(root, "data"));
  if (image) writeFileSync(join(root, file), image);
  return root;
}

describe("RQ1-B visual archive integrity", () => {
  const a = run("a"), b = run("b");
  it("separates references from absent bytes, and honors numeric-only declarations", async () => {
    const runs = [a, { ...b, visualEvidence: "not-captured" as const, artifacts: [] }];
    expect(await verifyArchiveArtifacts(runs)).toMatchObject({ ok: true, referenceStatus: "VISUAL_REFERENCES_VERIFIED",
      byteStatus: "VISUAL_BYTES_NOT_AVAILABLE", references: 1, available: 0, verified: 0, missing: 1 });
    expect((await verifyArchiveArtifacts(runs, { strictVisual: true })).ok).toBe(false);
  });
  it("counts distinct run references to one original PNG", async () => {
    const root = await report([attempts(a), attempts(b)]);
    expect(await verifyArchiveArtifacts([a, b], { reportDirectory: root, strictVisual: true })).toMatchObject({
      ok: true, byteStatus: "VISUAL_BYTES_VERIFIED", verified: 2, available: 2, availableFiles: 1, missing: 0, mismatched: 0 });
  });
  it("records partial byte availability and fails strict mode", async () => {
    const root = await report([attempts(a)]);
    const options = { reportDirectory: root };
    expect(await verifyArchiveArtifacts([a, b], options)).toMatchObject({ ok: true, byteStatus: "VISUAL_BYTES_PARTIALLY_VERIFIED", verified: 1, missing: 1 });
    expect((await verifyArchiveArtifacts([a, b], { ...options, strictVisual: true })).ok).toBe(false);
    rmSync(join(root, file));
    expect(await verifyArchiveArtifacts([a], options)).toMatchObject({ ok: true, verified: 0, missing: 1 });
  });
  it("rejects a conflicting run reference or attachment identity", async () => {
    const root = await report([attempts(a), attempts(a)]);
    expect(await verifyArchiveArtifacts([a], { reportDirectory: root })).toMatchObject({ ok: false, byteStatus: "VISUAL_BYTES_INVALID", mismatched: 1 });
    for (const invalid of [[a, a], [{ ...a, artifacts: b.artifacts }], [{ ...a, artifacts: [] }],
      [{ ...a, visualEvidence: "not-captured" as const }]]) {
      expect((await verifyArchiveArtifacts(invalid)).referenceStatus).toBe("VISUAL_REFERENCES_INVALID");
    }
  });
  it("requires the exact archived run manifest in the same passing attempt", async () => {
    const attempt = attempts(a);
    for (const results of [
      [{ ...attempt, status: "failed" }],
      [{ ...attempt, attachments: [attempt.attachments[1]] }, { ...attempt, attachments: [attempt.attachments[0]] }],
      [attempts({ ...a, preset: "other" })],
    ]) {
      const root = await report(results);
      expect(await verifyArchiveArtifacts([a], { reportDirectory: root })).toMatchObject({ ok: false, mismatched: 1 });
    }
  });
  it("rejects unreadable image formats, digest mismatches and unexpected dimensions", async () => {
    const bad = Buffer.from(png);
    bad[bad.length - 8] ^= 1;
    for (const [sample, bytes] of [
      [a, bad], [{ ...a, artifacts: [referenceCanvas("a", bad)] }, bad],
      [{ ...a, resolution: { ...a.resolution, image: [2, 1] as const } }, png],
    ] as const) {
      const root = await report([attempts(sample)], bytes);
      expect(await verifyArchiveArtifacts([sample], { reportDirectory: root })).toMatchObject({ ok: false, available: 1, verified: 0, mismatched: 1 });
    }
  });
  it("rejects traversal and symbolic links", async () => {
    const attempt = attempts(a);
    attempt.attachments[1].path = "../elsewhere.png";
    const root = await report([attempt]);
    expect((await verifyArchiveArtifacts([a], { reportDirectory: root })).ok).toBe(false);
    const linked = await report([attempts(a)], null);
    symlinkSync(join(root, file), join(linked, file));
    expect((await verifyArchiveArtifacts([a], { reportDirectory: linked })).ok).toBe(false);
  });
});
