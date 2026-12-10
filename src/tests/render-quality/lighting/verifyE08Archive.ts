// Run with vite-node from the repository root. Expected source is supplied independently.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { gunzipSync } from "node:zlib";
import { assessStage, verifyStageResolution, wrongKnownTexels } from "./e08Assess";
import { displayLuma, knownCodes, sourceQuadrant, wrongInputCodes } from "./e08Reference";
import { acceptedPair, type Arm } from "./e08Transaction";
import { parseRun, referenceCanvas, validateRunArtifacts } from "./manifest";
import { measureRegion } from "./measurement";
import { throughputCamera, throughputRegion } from "./fixtures";

const { PNG } = createRequire(import.meta.url)("playwright-core/lib/utilsBundle") as {
  PNG: { sync: { read(buffer: Buffer): { width: number; height: number; data: Buffer } } };
};
type Stage = NonNullable<Window["e08Observation"]>;
type Completion = Omit<NonNullable<Window["rq1b0ThroughputFrame"]>, "canvasPng">;
type Entry = { name: string; contentType: string; body: string };
type RecordData = {
  runId: string; sourceCommit: string; sourceDirty: boolean; sourceDigests: Record<string,string>; environment: { dpr: number };
  frame: Stage; arm: Arm; completion: Completion; image: ReturnType<typeof referenceCanvas>;
  assessment: ReturnType<typeof assessStage>; pngSamples: { size: number[]; values: number[][] };
  controls: Record<string, number | boolean>;
};
const producer = process.argv.at(-1)!;
assert.match(producer, /^[a-f0-9]{40}$/);
const digest = (buf: Buffer) => createHash("sha256").update(buf).digest("hex");
const dir = "docs/render-quality/rq1b1";
assert.equal(digest(readFileSync(dir + "/standard-webgl2-playwright.json.gz")),
  "3b21df0b9dfdbc1e2347a4671c8dc15c9b99b8935221e1d46a49a5bd58c70499");
const bytes = readFileSync(dir + "/standard-webgl2-integrated-review-fix.json.gz");
const archive = JSON.parse(gunzipSync(bytes).toString()) as {
  attempts: { status: string; retry: number; attachments: Entry[] }[]; producer: string; controls: string[];
};
assert.equal(archive.producer, producer);
assert.equal(archive.attempts.length, 2);
const sources = [
  "src/render/GroundGlassRTT.tsx", "src/render/groundGlassDofShaderSources.ts", "src/render/groundGlassRttResources.ts",
  ...["harness.tsx","e08Probe.ts","e08Reference.ts","e08Server.mjs","e08Assess.ts","e08Transaction.ts",
    "f06Resolution.ts","f06Identity.ts","measurement.ts","manifest.ts","fixtures.ts"].map(p => "src/tests/render-quality/lighting/" + p),
  "src/tests/render-quality/e2e/rq1b1-lighting.spec.ts",
];
const digests = Object.fromEntries(sources.map(p => [p,digest(execFileSync("git", ["show", producer + ":" + p]))]));
const ids = new Set<string>(), draws: RecordData[] = [];
for (const attempt of archive.attempts) {
  assert.equal(attempt.status, "passed");
  assert.equal(attempt.retry, 0);
  const entries = attempt.attachments.map(a => ({ ...a, body: Buffer.from(a.body,"base64") }));
  const index = new Map(entries.map(a => [a.name,a]));
  assert.equal(index.size, entries.length);
  const records = entries.filter(a => a.name.endsWith("-stages"));
  assert.equal(records.length, 3);
  const variants: string[] = [];
  for (const entry of records) {
    const r = JSON.parse(entry.body.toString()) as RecordData;
    const { frame: f, completion: c, arm } = r;
    variants.push(f.variant + f.aperture);
    assert.equal(entry.name, `rq1b1-${r.runId}-stages`);
    for (const id of [r.runId, arm.token, f.frameId, f.requestId]) {
      assert.ok(id && !ids.has(id)); ids.add(id);
    }
    assert.equal(r.sourceCommit, producer);
    assert.equal(r.sourceDirty, false);
    assert.deepEqual(r.sourceDigests, digests);
    assert.ok(acceptedPair(f, c, arm));
    assert.equal(c.gain, f.relativeGain);
    assert.equal(c.resolutionProvenance.browserDpr, r.environment.dpr);
    assert.ok(Number.isFinite(c.runtimeSampledAtMs));
    assert.equal(f.inputFrameId, c.frameId);
    const png = index.get(r.image.attachment)!;
    assert.equal(png.contentType,"image/png");
    assert.deepEqual(referenceCanvas(r.runId,png.body),r.image);
    const { width,height,data } = PNG.sync.read(png.body);
    verifyStageResolution(f,c,[width,height]);
    const wrongSize = structuredClone(f);
    wrongSize.buffers.composite.size[0]++;
    assert.throws(() => verifyStageResolution(wrongSize,c,[width,height]), /stage dimensions/);
    assert.equal(r.controls.contradictoryStageSizeRejected,true);
    assert.deepEqual(r.pngSamples.size,[width,height]);
    const values = f.samples.map(({topPixel:[x,y],display}) => {
      const at = (y * width + x) * 4, rgba = [...data.subarray(at,at+4)];
      assert.deepEqual(rgba,display);
      return rgba;
    });
    assert.deepEqual(r.pngSamples.values,values);
    const assessed = assessStage(f);
    assert.deepEqual(assessed.issues,[]);
    assert.deepEqual(assessed, r.assessment);
    if (f.variant === "f06") {
      const m = parseRun(index.get(`rq1a-${r.runId}-manifest`)!.body.toString());
      assert.deepEqual(m.artifacts,[r.image]);
      validateRunArtifacts(m,entries);
      assert.equal(m.runId,r.runId); assert.equal(m.sourceCommit,producer); assert.equal(m.sourceDirty,false);
      assert.deepEqual(m.camera, throughputCamera(f.aperture as 11 | 22));
      assert.deepEqual(m.resolution, { requested:c.resolutionProvenance.canvasLogical,image:[width,height],target:f.raster,dpr:r.environment.dpr });
      assert.deepEqual(m.regions,[throughputRegion]);
      const roi = m.results[0];
      assert.ok(roi.status === "SUPPORTED");
      const stats = measureRegion({subjectId:m.subject.id,width,height,origin:"top-left",
        rgba:Float32Array.from(data, b => b/255), provenance:roi.provenance},throughputRegion,roi.threshold);
      assert.ok(stats.status === "SUPPORTED");
      assert.deepEqual(roi.bounds,stats.bounds);
      for (const k of ["count","excludedCount","thresholdFraction","median","min","max","p05","p95","meanLuminance"] as const) {
        assert.ok(Math.abs(stats[k]-roi[k]) < 1e-12);
      }
      stats.meanRgb.forEach((v,i) => assert.ok(Math.abs(v-roi.meanRgb[i]) < 1e-12));
      assert.ok(Math.abs(roi.meanLuminance-displayLuma(values[0])) < 1e-8);
    } else {
      assert.equal(assessed.srgbMismatches, 3 * values.length);
      const mismatches = wrongKnownTexels(f);
      if (f.variant === "known") {
        assert.equal(mismatches,0);
        for (const mode of ["upright","x-only","y-only"] as const) {
          assert.equal(wrongKnownTexels(f,mode),r.controls[mode]); assert.ok(r.controls[mode]);
        }
        const swapped = structuredClone(f);
        for (const t of swapped.texels) [t.source[0],t.source[2]] = [t.source[2],t.source[0]];
        assert.equal(wrongKnownTexels(swapped),r.controls.swappedChannels); assert.ok(r.controls.swappedChannels);
      } else {
        assert.equal(mismatches,r.controls.wrongInputRejectedTexels); assert.ok(mismatches);
        for (const t of f.texels) {
          const q = sourceQuadrant((t.sourceXy[0]+0.5)/f.raster[0],(t.sourceXy[1]+0.5)/f.raster[1]);
          assert.deepEqual(t.source.slice(0,3),q === 0 ? wrongInputCodes : knownCodes[q]);
        }
      }
    }
    draws.push(r);
  }
  if (variants[0] === "known11") assert.deepEqual(variants,["known11","known22","wrong-input22"]);
  else {
    assert.deepEqual(variants,["f0611","f0622","f0611"]);
    const [a,b,c] = draws.slice(-3);
    const unprobed = JSON.parse(index.get("e08-unprobed-control")!.body.toString());
    assert.equal(unprobed.rejectedRequest,a.arm.requestId);
    assert.equal(unprobed.expectedToken,c.arm.token);
    assert.ok(!ids.has(unprobed.currentRequest));
    assert.equal(unprobed.pngSha256,c.image.sha256);
    assert.equal(c.image.sha256,a.image.sha256);
    for (const r of [b,c]) {
      for (const k of ["generationId","runtimeOwnerId","resourceGeneration","subjectGeneration","subjectId",
        "allocationId","cameraWorld","projection","projectionInverse","film","natural","coverage","clip","buffers"] as const) {
        assert.deepEqual(r.frame[k],a.frame[k]);
      }
    }
    const ordinal = (r:RecordData) => Number(r.frame.frameId.split(":").at(-1));
    assert.ok(ordinal(a)<ordinal(b) && ordinal(b)<ordinal(c));
    assert.ok(a.completion.runtimeSampledAtMs < b.completion.runtimeSampledAtMs && b.completion.runtimeSampledAtMs < c.completion.runtimeSampledAtMs);
    assert.deepEqual(a.frame.texels,c.frame.texels);
    assert.deepEqual(a.frame.texels.map(t=>[t.source,t.depthWord]),b.frame.texels.map(t=>[t.source,t.depthWord]));
    assert.ok(!acceptedPair(a.frame,c.completion,c.arm));
    assert.equal(b.frame.relativeGain/a.frame.relativeGain,0.25);
    const rgb = (r:RecordData) => r.assessment.summary.displayMean;
    const weighted = (v:number[]) => v[0]*0.2126 + v[1]*0.7152 + v[2]*0.0722;
    console.log({ gainRatio:b.frame.relativeGain/a.frame.relativeGain, codeRatio:weighted(rgb(b))/weighted(rgb(a)),
      displayLinearRatio:displayLuma(rgb(b))/displayLuma(rgb(a)) });
  }
}
assert.equal(draws.filter(r => r.frame.variant === "f06").length,3);
console.log("Verified six clean E08 observations and linked PNGs. SHA-256",digest(bytes));
