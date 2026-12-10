import { readFileSync } from "node:fs";
import { join } from "node:path";
import { archiveFile, acquisitionProvenance, decodeArchive, retainedSha256, verifyRecords } from "../src/tests/render-quality/lighting/archiveVerification";
import { verifyInventory } from "../src/tests/render-quality/lighting/archiveInventory";
import { verifyArchiveArtifacts } from "../src/tests/render-quality/lighting/archiveArtifacts";

async function main() {
  const args = process.argv.slice(2);
  let reportDirectory: string | undefined;
  let strictVisual = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--strict-visual") strictVisual = true;
    else if (args[i] === "--report" && args[i + 1] && !args[i + 1].startsWith("--") && !reportDirectory)
      reportDirectory = args[++i];
    else throw new Error(`Unknown or incomplete argument ${args[i]}`);
  }
  const dir = "docs/render-quality/rq1b";
  const { sha256, archive } = decodeArchive(readFileSync(join(dir, archiveFile)), readFileSync(join(dir, "SHA256SUMS"), "utf8"), retainedSha256);
  const { runs, roiCount, referenceCount, comparisons, selfReferences } = verifyRecords(archive);
  const experiments = verifyInventory(archive, runs);
  if (runs.size !== 148 || roiCount !== 660 || referenceCount !== 85 || comparisons !== 643)
    throw new Error("Retained inventory does not match the reviewed RQ1-B baseline");
  const acquisition = acquisitionProvenance(process.cwd());
  const visuals = await verifyArchiveArtifacts(runs.values(), { reportDirectory, strictVisual });
  console.log(JSON.stringify({ transport: "ARCHIVE_CHECKSUM_VERIFIED", sha256, numeric: "NUMERIC_ARCHIVE_VERIFIED",
    comparisonStatus: "COMPARISON_RECORDS_VERIFIED", acquisition, runs: runs.size, roiCount, comparisons,
    selfReferences, experiments, visuals }, null, 2));
  if (!visuals.ok || acquisition.status !== "ACQUISITION_SOURCE_VERIFIED") process.exitCode = 1;
}

main().catch(error => { console.error(JSON.stringify({ verification: "INCOMPLETE_OR_INVALID", reason: error instanceof Error ? error.message : String(error) })); process.exitCode = 1; });
