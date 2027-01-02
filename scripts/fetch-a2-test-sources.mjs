import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { verifyBrowserSource } from "./mirror-shift-run-evidence.mjs";

const canonical = "https://github.com/chau-hm/view-camera-simulator";
const browserWorkflow = "28cdb0cd1ba372f3ddb357851374fa2dfe610ac2";
const captureBlobs = {
  "src/render/GroundGlassRTT.tsx": "9fa26c68e6e6fdbd9026fb9a6410fa07c25eb892",
  "scripts/ground-glass-a2/capture.mjs": "44b7cdb072f402ca635a49d75d004d5cc2398f0b",
  "scripts/ground-glass-a2/instrumentation.mjs": "27e0bf6d0d559f4b25f157f5806b6e517d1a0c43",
  "scripts/ground-glass-a2/precision-observer.mjs": "37726f7b51949949a73109ad428043885fc5ad46",
  "scripts/ground-glass-a2/witnesses.mjs": "5a93022f3dd4be4feee746a721dadf108f96f02a",
};

const sources = [
  { source: "dc9f4983616e7b741e65f2c35fe01f9e8fd15908", tree: "d2249c0e4e76c6bbfec498eb0f2bb4c0717b5050", blobs: captureBlobs },
  { source: "6b95c8d15efd03cea603de8ae27887f9c765edd0", tree: "6ceff4c3af696cd8047496569523ee9fd441c76e", blobs: {
    ...captureBlobs,
    "scripts/ground-glass-a2/capture-tilted.mjs": "634c67f83790b4714c4f6d4b29d60e0db6afe713",
    "scripts/ground-glass-a1/capture.mjs": "493a584b36d01d82fcc7dd37897f86d2a04ffff4",
    "scripts/ground-glass-a1/assess.mjs": "c57bc391b4a72b190b2f57d4afe11d59ba7ba282",
    "scripts/ground-glass-a1/pixel-provenance.mjs": "c960084d9995364fa7646fab11b6a54b3ea7c612",
    "scripts/ground-glass-a1/rtt-tap.txt": "9cea1d3ed54ff2168383ba8e6ceef4a485ff2a66",
    "scripts/ground-glass-a1/source-injection.mjs": "4d56eb5b550dd875550f89feb8e4b2f45bbe181e",
  } },
  { source: "7d781fc9592dc976c7c6185ca4228167abfda0f4", tree: "32cb5792d0a51bb7da439b0bf42f5d7c2caba165", browser: true },
  { source: "bd116ad2eb40959d298e6fa78c24a8907b1bdf37", tree: "d15f149fe55ae52b5fa0bff540e01ee3f8bdbc80", browser: true },
  { source: "307676ca7acb7147ba1f859f387f50ec39547801", tree: "73d6abf7f43fa97d8f09d47daeca594d4ba287a8", browser: true },
];

export function prepareA2TestSources({ run = spawnSync } = {}) {
  const git = (args, timeout = 10_000) => run("git", ["--no-replace-objects", ...args], {
    encoding: "utf8", timeout, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });
  const value = (result) => result.status === 0 && !result.error ? result.stdout.trim() : null;
  const origin = value(git(["remote", "get-url", "origin"]));
  if (origin !== canonical && origin !== `${canonical}.git` && origin !== "git@github.com:chau-hm/view-camera-simulator.git") {
    throw Error("A2 source preflight: canonical origin required");
  }

  return sources.map(({ source, tree, blobs, browser }) => {
    const commit = () => value(git(["rev-parse", "--verify", `${source}^{commit}`]));
    let method = "already-present";
    if (!commit()) {
      // Fetch the reviewed object and tree only. Do not move refs or write FETCH_HEAD.
      const result = git(["fetch", "--depth=1", "--no-tags", "--no-write-fetch-head", "--no-auto-maintenance", `${canonical}.git`, source], 90_000);
      if (result.status !== 0 || result.error) throw Error(`A2 historical source unavailable: ${source} (expected tree ${tree}, exact fetch failed)`);
      method = "exact-fetch";
    }
    if (commit() !== source) throw Error(`A2 historical commit mismatch: ${source}`);
    const actualTree = value(git(["rev-parse", "--verify", `${source}^{tree}`]));
    if (actualTree !== tree) throw Error(`A2 historical tree mismatch: ${source}, expected ${tree}, received ${actualTree}`);
    const verifyBlob = (ref) => {
      const blob = value(git(["rev-parse", "--verify", ref]));
      if (!blob || value(git(["cat-file", "-t", blob])) !== "blob") throw Error(`A2 historical blob unavailable: ${ref}`);
      return blob;
    };
    for (const [path, expected] of Object.entries(blobs ?? {})) {
      if (verifyBlob(`${source}:${path}`) !== expected) throw Error(`A2 historical blob mismatch: ${source}:${path}`);
    }
    if (browser) verifyBrowserSource({ source, tree }, browserWorkflow, {
      runCommand: (_command, args) => args.at(-1) === `${source}^{tree}` ? actualTree : verifyBlob(args.at(-1)),
    });
    return { source, tree, method, verified: browser ? "seeded-browser-profile" : "capture-source-blobs" };
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    for (const source of prepareA2TestSources()) console.log(JSON.stringify(source));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
