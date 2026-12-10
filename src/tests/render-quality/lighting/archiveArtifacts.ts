import { readFileSync, realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { EventEmitter } from "node:events";
import type { Readable } from "node:stream";
import { validateRunArtifacts, type RunManifest } from "./manifest";

type Entry = { fileName: string; uncompressedSize: number };
type Zip = EventEmitter & {
  entryCount: number;
  readEntry(): void;
  close(): void;
  openReadStream(entry: Entry, done: (error: Error | null, stream: Readable) => void): void;
};
const { yauzl, PNG } = createRequire(import.meta.url)("playwright-core/lib/utilsBundle") as {
  yauzl: { fromBuffer(bytes: Buffer, options: { lazyEntries: boolean }, done: (error: Error | null, zip: Zip) => void): void };
  PNG: { sync: { read(bytes: Buffer): { width: number; height: number } } };
};
const limit = 16 * 1024 * 1024;
const message = (error: unknown) => error instanceof Error ? error.message : String(error);
function readInside(root: string, relative: string) {
  const path = join(root, relative);
  if (realpathSync(path) !== path) throw new Error(`Unexpected symbolic link in ${relative}`);
  const stat = statSync(path);
  if (!stat.isFile() || stat.size > limit) throw new Error(`Invalid size/type for ${relative}`);
  return readFileSync(path);
}

type Attachment = { name: string; contentType: string; path?: string; body?: string };
type Attempt = { attachments: Attachment[]; status: string };
async function readAttempts(root: string): Promise<Attempt[]> {
  const html = readInside(root, "index.html").toString("utf8");
  const encoded = [...html.matchAll(/<template id="playwrightReportBase64">data:application\/zip;base64,([A-Za-z0-9+/=]+)<\/template>/g)];
  if (encoded.length !== 1) throw new Error("Missing or ambiguous Playwright report archive");
  const zip = await new Promise<Zip>((resolve, reject) => yauzl.fromBuffer(Buffer.from(encoded[0][1], "base64"),
    { lazyEntries: true }, (error, value) => error ? reject(error) : resolve(value)));
  const attempts: Attempt[] = [];
  try {
    if (zip.entryCount > 128) throw new Error("Oversized Playwright report index");
    const names = new Set<string>();
    let total = 0;
    await new Promise<void>((resolve, reject) => {
      zip.once("end", resolve);
      zip.on("error", reject);
      zip.on("entry", (entry: Entry) => {
        // Playwright uses one root JSON member per spec. Do not extract arbitrary paths.
        if (entry.fileName === "report.json") { zip.readEntry(); return; }
        if (!/^[a-z0-9]+\.json$/i.test(entry.fileName) || names.has(entry.fileName) ||
            (total += entry.uncompressedSize) > limit) {
          reject(Error("Invalid or oversized Playwright file report")); return;
        }
        names.add(entry.fileName);
        zip.openReadStream(entry, async (error, stream) => {
          if (error) { reject(error); return; }
          try {
            const chunks: Buffer[] = [];
            // yauzl validates actual decoded length against the bounded declared entry size.
            for await (const chunk of stream) chunks.push(Buffer.from(chunk));
            const spec = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            for (const test of spec.tests) {
              for (const attempt of test.results) {
                if (!Array.isArray(attempt.attachments)) throw new Error("Invalid Playwright test attempt");
                attempts.push(attempt);
              }
            }
            zip.readEntry();
          } catch (failure) { reject(failure); }
        });
      });
      zip.readEntry();
    });
  } finally { zip.close(); }
  return attempts;
}

/** Accept canonical, manifest-validated runs. Shared PNG content is allowed, shared attachment identities are not. */
export async function verifyArchiveArtifacts(
  runs: Iterable<RunManifest>, options: { reportDirectory?: string; strictVisual?: boolean } = {},
) {
  const issues: string[] = [];
  const canonical = [...runs];
  const seen = new Set<string>();
  let references = 0;
  for (const run of canonical) {
    const name = `rq1a-${run.runId}-canvas`;
    if (seen.has(name) || !["captured", "not-captured"].includes(run.visualEvidence) ||
        run.artifacts.length !== (run.visualEvidence === "captured" ? 1 : 0) ||
        run.artifacts.some(a => a.attachment !== name || a.contentType !== "image/png" || !/^[0-9a-f]{64}$/.test(a.sha256))) {
      issues.push(`Invalid or repeated visual reference for ${run.runId}`);
    }
    seen.add(name);
    references += run.artifacts.length;
  }
  const referenceStatus = issues.length ? "VISUAL_REFERENCES_INVALID" : "VISUAL_REFERENCES_VERIFIED";
  let missing = 0, verified = 0, available = 0, mismatched = 0;
  const availableFiles = new Set<string>();
  if (!options.reportDirectory) missing = references;
  else if (!issues.length) {
    try {
      const root = realpathSync(options.reportDirectory);
      const byName = new Map<string, { attempt: Attempt; attachment: Attachment }[]>();
      for (const attempt of await readAttempts(root)) {
        for (const attachment of attempt.attachments) {
          const instances = byName.get(attachment.name) ?? [];
          instances.push({ attempt, attachment });
          byName.set(attachment.name, instances);
        }
      }
      for (const run of canonical) {
        const key = `rq1a-${run.runId}`;
        const canvas = byName.get(`${key}-canvas`) ?? [];
        if (!canvas.length) { if (run.artifacts.length) missing++; continue; }
        try {
          const manifest = byName.get(`${key}-manifest`) ?? [];
          if (!run.artifacts.length || canvas.length !== 1 || manifest.length !== 1 ||
              canvas[0].attempt !== manifest[0].attempt || canvas[0].attempt.status !== "passed" ||
              manifest[0].attachment.contentType !== "application/json" ||
              !isDeepStrictEqual(JSON.parse(manifest[0].attachment.body ?? "null"), run)) {
            throw new Error("Missing, conflicting, or cross-attempt attachment identity");
          }
          const { path, name, contentType } = canvas[0].attachment;
          if (!path || !/^data\/[a-f0-9]{40}\.png$/.test(path)) throw new Error("Invalid Playwright PNG path");
          let body: Buffer;
          try { body = readInside(root, path); }
          catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") { missing++; continue; }
            throw error;
          }
          available++;
          availableFiles.add(path);
          validateRunArtifacts(run, [{ name, contentType, body }]);
          const [w, h] = run.resolution.image;
          if (body.length < 33 || body.readUInt32BE(8) !== 13 || body.toString("ascii", 12, 16) !== "IHDR" ||
              body.readUInt32BE(16) !== w || body.readUInt32BE(20) !== h || w * h > 4_194_304) {
            throw new Error("Invalid PNG header or dimensions");
          }
          PNG.sync.read(body); // Validate the PNG chunks and decode pixels, including CRC checks.
          verified++;
        } catch (error) { mismatched++; issues.push(`${key}: ${message(error)}`); }
      }
    } catch (error) { issues.push(`Playwright report: ${message(error)}`); }
  }
  const byteStatus = issues.length ? "VISUAL_BYTES_INVALID" : !verified ? "VISUAL_BYTES_NOT_AVAILABLE" :
    missing ? "VISUAL_BYTES_PARTIALLY_VERIFIED" : "VISUAL_BYTES_VERIFIED";
  const ok = issues.length === 0 && (!options.strictVisual || byteStatus === "VISUAL_BYTES_VERIFIED");
  return { referenceStatus, byteStatus, references, available, availableFiles: availableFiles.size,
    verified, missing, mismatched, issues, ok };
}
