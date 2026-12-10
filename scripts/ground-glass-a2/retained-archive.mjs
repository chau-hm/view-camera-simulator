import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { authenticateA2HistoricalEvidence, authenticateA2HistoricalProfile, replayA2HistoricalProfile } from "./historical-profile.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = "chau-hm/view-camera-simulator";
const repoId = 1283640696;
export const A2_ARCHIVE_SHA256 = "fb5a82c01abd6d7115165211732d2a9eeaf020d0325537bdeba49c179f2b1758";
const fileName = "a2-retained-evidence-v1.zip";
const size = 123539687;
const max = 160 * 1024 * 1024;
const manifests = ["fa2-reset-recapture-dc9f4983", "fa2-post-main-evidence", "final-activation-7d781fc9"];
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const validId = (value) => /^[1-9][0-9]{0,15}$/.test(value ?? "") && Number.isSafeInteger(Number(value));
const pin = { sha256: A2_ARCHIVE_SHA256, size };
const validPackage = (bytes, expected) => bytes.length === expected.size && sha(bytes) === expected.sha256;
const withTemp = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), "a2-archive-"));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};

function github(path, binary = false) {
  return execFileSync("gh", ["api", ...(binary ? ["-H", "Accept: application/octet-stream"] : []),
    `repos/${repo}/${path}`], { maxBuffer: binary ? max : 1024 * 1024, timeout: 180_000, stdio: ["ignore", "pipe", "pipe"] });
}

function unwrapCache(bytes) {
  return withTemp((dir) => {
    const zip = join(dir, "cache.zip");
    writeFileSync(zip, bytes);
    const members = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8", maxBuffer: 8192 });
    if (members !== fileName + "\n") throw Error("a2-archive-cache-members");
    return execFileSync("unzip", ["-p", zip, fileName], { maxBuffer: max });
  });
}

/** Both transports must resolve to the exact same independently reviewed byte stream. */
export function fetchRetainedArchive({ releaseId, cacheId, read = github, expected = pin }) {
  if (!validId(releaseId)) throw Error("a2-durable-archive-enrollment-required");
  if (cacheId) {
    if (!validId(cacheId)) throw Error("a2-archive-cache-id-invalid");
    const route = `actions/artifacts/${cacheId}`;
    // An expired or unavailable cache can always be recovered from the release asset.
    let metadataBytes;
    try { metadataBytes = read(route); } catch { /* use enrolled durable origin */ }
    if (metadataBytes) {
      const meta = JSON.parse(metadataBytes);
      if (String(meta.id) !== String(cacheId) || meta.name !== "a2-retained-evidence-v1" ||
          meta.workflow_run?.repository_id !== repoId || meta.workflow_run?.head_repository_id !== repoId ||
          typeof meta.expired !== "boolean" || !Number.isFinite(Date.parse(meta.expires_at))) throw Error("a2-archive-cache-identity");
      if (!meta.expired && Date.parse(meta.expires_at) > Date.now()) {
        if (!Number.isSafeInteger(meta.size_in_bytes) || meta.size_in_bytes < 1 || meta.size_in_bytes > max ||
            !/^sha256:[a-f0-9]{64}$/.test(meta.digest)) throw Error("a2-archive-cache-metadata");
        let outer;
        try { outer = read(route + "/zip", true); } catch { /* transport unavailable */ }
        if (outer) {
          if (outer.length !== meta.size_in_bytes || `sha256:${sha(outer)}` !== meta.digest) throw Error("a2-archive-cache-transport-digest");
          const bytes = unwrapCache(outer);
          if (!validPackage(bytes, expected)) throw Error("a2-historical-archive-digest-mismatch");
          return { bytes, transport: "actions-cache", transportId: String(cacheId), transportDigest: meta.digest };
        }
      }
    }
  }
  const route = `releases/assets/${releaseId}`;
  const meta = JSON.parse(read(route));
  if (String(meta.id) !== String(releaseId) || meta.name !== fileName || meta.state !== "uploaded" ||
      meta.size !== expected.size || meta.digest !== `sha256:${expected.sha256}`) throw Error("a2-durable-archive-metadata");
  const bytes = read(route, true);
  if (!validPackage(bytes, expected)) throw Error("a2-historical-archive-digest-mismatch");
  return { bytes, transport: "release-asset", transportId: String(releaseId), transportDigest: meta.digest };
}

export function replayRetainedA2Archive({ repositoryRoot = process.cwd(),
  releaseId = process.env.A2_HISTORICAL_RELEASE_ASSET_ID, artifactId = process.env.A2_HISTORICAL_EVIDENCE_ARTIFACT_ID } = {}) {
  const { bytes, ...transport } = fetchRetainedArchive({ releaseId, cacheId: artifactId });
  return withTemp((dir) => {
    const zip = join(dir, fileName);
    const evidenceRoot = join(dir, "retained");
    writeFileSync(zip, bytes);
    execFileSync("python3", [join(here, "../extract-pages-artifact.py"), zip, evidenceRoot]);
    const r = replayA2HistoricalProfile({ repositoryRoot, evidenceRoot, acquire: true });
    if (r.evidenceInventory.files !== 194 || r.evidenceInventory.manifests !== 3) throw Error("a2-historical-inventory-mismatch");
    return { decision: r.decision, source: r.profile.source, tree: r.profile.tree, archiveSha256: A2_ARCHIVE_SHA256,
      ...r.evidenceInventory, ...transport };
  });
}

function packArchive(evidenceRoot, destination) {
  authenticateA2HistoricalProfile({ acquire: true });
  withTemp((dir) => {
    const snapshotRoot = join(dir, "inputs");
    const inventory = authenticateA2HistoricalEvidence({ evidenceRoot, snapshotRoot });
    if (inventory.files !== 194 || inventory.manifests !== 3) throw Error("a2-historical-inventory-mismatch");
    for (const d of manifests) copyFileSync(join(evidenceRoot, d, "SHA256SUMS"), join(snapshotRoot, d, "SHA256SUMS"));
    const path = join(dir, fileName);
    execFileSync("python3", [join(here, "archive-zip.py"), snapshotRoot, path]);
    const bytes = readFileSync(path);
    if (!validPackage(bytes, pin)) throw Error("a2-historical-archive-digest-mismatch");
    writeFileSync(destination, bytes, { flag: "wx", mode: 0o600 });
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const [command, input, output] = process.argv.slice(2);
    if (command === "pack" && input && output) packArchive(input, output);
    else if (command === "verify" && input && !output) {
      if (!validPackage(readFileSync(input), pin)) throw Error("a2-historical-archive-digest-mismatch");
    } else if (command === "restore" && input && !output) {
      const { bytes } = fetchRetainedArchive({ releaseId: process.env.A2_HISTORICAL_RELEASE_ASSET_ID });
      writeFileSync(input, bytes, { flag: "wx", mode: 0o600 });
    } else throw Error("usage: retained-archive.mjs pack <retained root> <new zip> | verify <zip> | restore <new zip>");
    console.log(JSON.stringify(pin));
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
