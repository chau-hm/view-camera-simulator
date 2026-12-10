import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { gunzipSync } from "node:zlib";
import { compareRoi } from "./comparison";
import { validateRun, type RunManifest } from "./manifest";

export const archiveFile = "chromium-webgl2-records.json.gz";
export const acquisitionCommit = "a54257f10e43fc373bc1b6c73fbef18d702d437b";
export const acquisitionTree = "5c77a2244208761fccb9292946ada15d93636f9e";

export const retainedSha256 = "3bf98f20f64d5f0205a30ac8ccee156b08c1a7a8049ef50042acb7a68bf1d7e9";

export function decodeArchive(bytes: Buffer, sums: string, expectedSha256: string) {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== expectedSha256 || sums.trimEnd() !== `${sha256}  ${archiveFile}`) throw new Error("ARCHIVE_CHECKSUM_FAILED");
  // Original payload is 1.49 MB decoded. Bound allocation before JSON parsing.
  const json = gunzipSync(bytes, { maxOutputLength: 4 * 1024 * 1024 });
  return { sha256, archive: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json)) as unknown };
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// JSON round-trips IEEE doubles. Allow a few ulps near the retained scale for recomputation.
function consistent(actual: unknown, expected: number | null) {
  return expected === null ? actual === null : typeof actual === "number" && Number.isFinite(actual) &&
    Math.abs(actual - expected) <= 8 * Number.EPSILON * Math.max(1, Math.abs(expected));
}

export function verifyRecords(archive: unknown) {
  if (!record(archive) || archive.schemaVersion !== 1 || !record(archive.datasets)) throw new Error("Unsupported archive schema");
  if (archive.sourceCommit !== acquisitionCommit || archive.sourceTree !== acquisitionTree ||
      archive.sourceDirty !== false) throw new Error("Invalid archive acquisition identity");
  const runs = new Map<string, RunManifest>();
  const rows: Record<string, unknown>[] = [];
  const pending: unknown[] = [archive.datasets];
  while (pending.length) {
    const item = pending.pop();
    if (Array.isArray(item)) {
      for (const child of item) pending.push(child);
    } else if (record(item)) {
      if ("runId" in item || "schemaVersion" in item) {
        const run = item as RunManifest;
        validateRun(run);
        if (run.sourceDirty !== false || run.sourceCommit !== acquisitionCommit || !run.regions.length)
          throw new Error(`Invalid acquisition source or empty ROI inventory for ${run.runId}`);
        const prior = runs.get(run.runId);
        if (prior && !isDeepStrictEqual(prior, run)) throw new Error(`Conflicting run identity ${run.runId}`);
        runs.set(run.runId, run);
      } else if ("baselineRunId" in item || "interventionRunId" in item || "rgbDelta" in item) {
        rows.push(item);
      } else {
        for (const child of Object.values(item)) pending.push(child);
      }
    }
  }
  const roiCount = [...runs.values()].reduce((sum, run) => sum + run.regions.length, 0);
  const referenceCount = [...runs.values()].reduce((sum, run) => sum + run.artifacts.length, 0);
  if (!runs.size || runs.size !== archive.uniqueRuns || roiCount !== archive.roiMeasurements ||
      referenceCount !== archive.verifiedPngReferences) throw new Error("Archive inventory differs from manifest inventory");
  const comparisons = new Set<string>();
  let selfReferences = 0;
  for (const row of rows) {
    const { baselineRunId, interventionRunId, roiId, allowedChanges, stage } = row;
    const baseline = typeof baselineRunId === "string" && runs.get(baselineRunId);
    const intervention = typeof interventionRunId === "string" && runs.get(interventionRunId);
    if (!baseline || !intervention || typeof roiId !== "string" || !Array.isArray(allowedChanges) ||
        !allowedChanges.every(path => typeof path === "string")) throw new Error("Invalid comparison reference or declaration");
    const expected = compareRoi(baseline, intervention, roiId, allowedChanges);
    const key = JSON.stringify([baselineRunId, interventionRunId, roiId, stage]);
    const rgb = row.rgbDelta;
    if (stage !== expected.stage || !consistent(row.delta, expected.delta) || !consistent(row.ratio, expected.ratio) ||
        !Array.isArray(rgb) || rgb.length !== 3 || !expected.rgbDelta.every((value, i) => consistent(rgb[i], value)))
      throw new Error(`Invalid stored comparison ${key}`);
    if (comparisons.has(key)) throw new Error(`Duplicate comparison ${key}`);
    comparisons.add(key);
    if (baseline === intervention) selfReferences++;
  }
  return { runs, roiCount, referenceCount, comparisons: comparisons.size, selfReferences };
}

export function acquisitionProvenance(cwd: string) {
  const git = (...args: string[]) => execFileSync("git", args, {
    cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  }).trim();
  try {
    if (git("rev-parse", acquisitionCommit + "^{tree}") !== acquisitionTree) throw new Error("Unexpected acquisition tree");
    git("merge-base", "--is-ancestor", acquisitionCommit, "HEAD");
    return { status: "ACQUISITION_SOURCE_VERIFIED", commit: acquisitionCommit, tree: acquisitionTree };
  } catch {
    return { status: "ACQUISITION_SOURCE_NOT_VERIFIED", commit: acquisitionCommit, tree: acquisitionTree,
      limitation: "Could not establish the pinned acquisition tree and ancestry of this checkout. Check Git history." };
  }
}
