/** Offline verification of the four supplementary F06 draws. Run from the repository root. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { gunzipSync } from "node:zlib";
import { validateF06Resolution } from "./f06Resolution";
import { throughputCamera, throughputFixture, throughputRegion } from "./fixtures";
import { parseRun, validateRunArtifacts } from "./manifest";
import { measureRegion } from "./measurement";

const { PNG } = createRequire(import.meta.url)("playwright-core/lib/utilsBundle") as {
  PNG: { sync: { read(buffer: Buffer): { width: number; height: number; data: Buffer } } };
};
const expectedProducer = process.argv.at(-1)!;
assert.match(expectedProducer, /^[0-9a-f]{40}$/, "Supply the independently identified clean capture commit");
const dir = "docs/render-quality/rq1b0";
const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
assert.equal(sha(readFileSync(`${dir}/chromium-webgl2-playwright.json.gz`)),
  "94e07a78983ad9ed82c770568de6f971538ba4591bbf581ee9d1995a9d99803b");
const zipped = readFileSync(`${dir}/f06-review-fix.json.gz`);
type Attachment = { name: string; contentType: string; body: string };
const archive = JSON.parse(gunzipSync(zipped).toString()) as {
  producer: string; controls: string[]; attachments: Attachment[];
};
assert.equal(archive.producer, expectedProducer);
assert.ok(archive.controls.length > 0 && archive.controls.every(name => typeof name === "string" && name.trim()));
const entries = archive.attachments.map(entry => ({ ...entry, body: Buffer.from(entry.body, "base64") }));
const byName = new Map(entries.map(entry => [entry.name, entry]));
assert.equal(entries.length, 13);
assert.equal(byName.size, entries.length, "Duplicate attachment names");
const records = entries.filter(e => e.name.endsWith("-manifest")).map(entry => {
  const m = parseRun(entry.body.toString());
  assert.equal(entry.contentType, "application/json");
  assert.equal(entry.name, `rq1a-${m.runId}-manifest`);
  assert.equal(m.sourceCommit, expectedProducer);
  assert.equal(m.sourceDirty, false);
  assert.equal(m.subject.id, throughputFixture.id);
  assert.equal(m.surface, "ground-glass");
  assert.equal(m.quality, "standard");
  assert.deepEqual(m.regions, [throughputRegion]);
  validateRunArtifacts(m, entries);
  assert.equal(m.artifacts.length, 1);
  const png = byName.get(m.artifacts[0].attachment)!.body;
  const { width, height, data } = PNG.sync.read(png);
  const observation = byName.get(`rq1b0-${m.runId}-observation`)!;
  assert.equal(observation.contentType, "application/json");
  const o = JSON.parse(observation.body.toString());
  assert.equal(o.runId, m.runId);
  assert.ok(typeof o.generationId === "string" && o.generationId.length > 0);
  assert.ok(typeof o.requestId === "string" && o.requestId.length > 0);
  assert.equal(o.runtimeGenerationId, o.generationId);
  assert.equal(o.runtimeRequestId, o.requestId);
  assert.ok(typeof o.runtimeOwnerId === "string" && o.runtimeOwnerId.length > 0);
  assert.ok(Number.isFinite(o.runtimeSampledAtMs));
  assert.equal(o.rendererPixelRatio, o.resolutionProvenance.observedRendererDpr);
  assert.equal(o.device, m.environment.hardware);
  assert.ok(o.aperture === 11 || o.aperture === 22);
  assert.equal(m.preset, `f${o.aperture}`);
  assert.deepEqual(m.camera, throughputCamera(o.aperture));
  assert.ok(o.gain > 0 && Number.isFinite(o.gain));
  assert.equal(o.gain, m.diagnostics?.relativeIlluminanceGain);
  assert.equal(o.frameId.startsWith(`${o.generationId}:frame:`), true);
  const ordinal = Number(o.frameId.slice(o.generationId.length + ":frame:".length));
  assert.ok(Number.isSafeInteger(ordinal) && ordinal > 0);
  assert.ok(Number.isSafeInteger(o.resourceGeneration) && o.resourceGeneration > 0);
  assert.deepEqual(o.target, m.resolution.target);
  validateF06Resolution(o.resolutionProvenance, m.resolution, [width, height]);
  const roi = m.results.find(r => r.metric === "roi-statistics");
  assert.ok(roi && roi.status === "SUPPORTED");
  const recalculated = measureRegion({
    subjectId: m.subject.id, width, height, origin: "top-left",
    rgba: Float32Array.from(data, byte => byte / 255), provenance: roi.provenance,
  }, throughputRegion, roi.threshold);
  assert.ok(recalculated.status === "SUPPORTED");
  const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-12);
  for (const key of ["bounds", "count", "excludedCount", "thresholdFraction"] as const) {
    assert.deepEqual(roi[key], recalculated[key]);
  }
  for (const key of ["meanLuminance", "median", "min", "max", "p05", "p95"] as const) {
    close(roi[key], recalculated[key]);
  }
  roi.meanRgb.forEach((x, i) => close(x, recalculated.meanRgb[i]));
  return { o, m, ordinal, png };
});
assert.equal(records.length, 4);
const steps = ["initial", "stopped", "restored", "remounted"];
assert.deepEqual(records.map(r => r.o.step).sort(), [...steps].sort());
const [initial, stopped, restored, remounted] = steps.map(step => records.find(r => r.o.step === step)!);
for (const field of ["frameId", "requestId", "runId"]) {
  assert.equal(new Set(records.map(r => r.o[field])).size, 4, `Non-unique ${field}`);
}
assert.deepEqual(steps.map(step => records.find(r => r.o.step === step)!.o.aperture), [11, 22, 11, 11]);
for (const r of records) {
  for (const field of ["lighting", "material", "renderer", "resolution", "environment"] as const) {
    assert.deepEqual(r.m[field], initial.m[field]);
  }
  assert.deepEqual(r.o.resolutionProvenance, initial.o.resolutionProvenance);
}
for (const r of [stopped, restored]) {
  assert.equal(r.o.generationId, initial.o.generationId);
  assert.equal(r.o.resourceGeneration, initial.o.resourceGeneration);
  assert.equal(r.o.runtimeOwnerId, initial.o.runtimeOwnerId);
}
assert.ok(initial.o.runtimeSampledAtMs < stopped.o.runtimeSampledAtMs && stopped.o.runtimeSampledAtMs < restored.o.runtimeSampledAtMs);
assert.ok(initial.ordinal < stopped.ordinal && stopped.ordinal < restored.ordinal);
assert.ok(Math.abs(stopped.o.gain / initial.o.gain - 0.25) < 1e-8);
assert.equal(restored.o.gain, initial.o.gain);
assert.ok(initial.png.equals(restored.png), "f/11 did not restore the initial PNG bytes");
assert.ok(initial.png.equals(remounted.png), "f/11 remount PNG bytes differ");
assert.equal(remounted.o.gain, initial.o.gain);
assert.notEqual(remounted.o.generationId, initial.o.generationId);
const lifecycle = byName.get("rq1b0-remount")!;
assert.equal(lifecycle.contentType, "application/json");
const l = JSON.parse(lifecycle.body.toString());
assert.ok(typeof l.documentId === "string" && l.documentId.length > 0);
assert.equal(l.afterRemountDocumentId, l.documentId);
assert.equal(l.disposedGenerationId, initial.o.generationId);
assert.equal(l.disposalOutcome, "confirmed");
assert.ok(l.abandonedRequestId && records.every(r => r.o.requestId !== l.abandonedRequestId));
assert.equal(l.subjectDisposalsAfter, l.subjectDisposalsBefore + 2);
assert.equal(l.oldCanvasDisconnected, true);
assert.equal(l.newCanvasMounted, true);
assert.equal(l.noCaptureBeforeRearm, true);
console.log(`Verified four clean ${expectedProducer} F06 PNGs, v2 manifests, full centre-ROI statistics, resolution, restoration and remount. Archive SHA-256 ${sha(zipped)}`);
