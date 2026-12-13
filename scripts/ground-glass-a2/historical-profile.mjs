import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { prepareA2TestSources } from "../fetch-a2-test-sources.mjs";

const repositoryUrl = "https://github.com/chau-hm/view-camera-simulator.git";
const reviewed = Object.freeze({
  source: "7d781fc9592dc976c7c6185ca4228167abfda0f4",
  tree: "32cb5792d0a51bb7da439b0bf42f5d7c2caba165",
});
const reviewedFeature = "1240d3e04f970961c28243e067ac48b35fe195aa";
const canonicalIntegration = "4f3419bdc0a94854ec133a0446ee7128ad07ff8d";
const canonicalParent = "ce8946a6fafe34657c432ddaf636e5d0c8530b20";
const integrationTree = "1d0905dd0f19f85401478cd6874b76f8ea18060a";
const browserPredecessor = "28901fdd6978ee20437c2b15138d7ffdac0dc7bd";
const fixtureSource = "18afdcfd468b3bcc602f7b42c003bf5189e52ede";

export const A2_HISTORICAL_PROFILE = Object.freeze({
  id: "a2-retained-optical-replay/v1",
  repository: "chau-hm/view-camera-simulator",
  ...reviewed,
  scope: "Architecture + Foreground, seed 284719, schema V1, WebGL2 Reset and bounded tilted reference",
  resetProducer: "dc9f4983616e7b741e65f2c35fe01f9e8fd15908",
  tiltedProducer: "6b95c8d15efd03cea603de8ae27887f9c765edd0",
  tiltedFixtureProducer: fixtureSource,
  canonicalIntegration,
  browserPredecessor,
});

const evaluatorBlobs = Object.freeze({
  "scripts/ground-glass-a2/assess-pilot.mjs": "dab87bdec890278a5478cfeb707012f551b75ed2",
  "scripts/ground-glass-a2/assess-tilted-aggregate.mjs": "a0014bc4966ecc0717928d2a94b429dc0cbe3424",
  "scripts/ground-glass-a2/assess-tilted.mjs": "9152c3e7571a5844b1b16991317d5ea135889eea",
  "scripts/ground-glass-a2/witnesses.mjs": "5a93022f3dd4be4feee746a721dadf108f96f02a",
  "scripts/ground-glass-a2/tilted-response-assessment.ts": "14da9e57d4405a51db5eecadf1d38edd3388fd1d",
  "package-lock.json": "c2c2b080d313809454c394ca3f4c2271443cc988",
});

// This is the union of the original Reset and tilted capture pathspecs at 7d781fc9.
// The detached replay still runs both original checks under their individual scopes.
const captureInputs = [
  "src/render", "src/core", "src/scenes", "src/app", "src/components", "src/config", "src/hooks",
  "src/i18n", "src/state", "src/styles", "src/types", "src/ui", "src/utils", "src/index.css", "src/main.tsx",
  "public", "index.html", "package.json", "package-lock.json", "vite.config.ts", "playwright.config.ts",
  "vitest.config.ts", "tsconfig.json", "tsconfig.app.json", "tsconfig.node.json", "scripts/ground-glass-a1",
  "scripts/ground-glass-a2/capture.mjs", "scripts/ground-glass-a2/capture-tilted.mjs",
  "scripts/ground-glass-a2/instrumentation.mjs", "scripts/ground-glass-a2/precision-observer.mjs",
  "scripts/ground-glass-a2/witnesses.mjs", "src/tests/e2e/helpers/groundGlassA1Frame.ts",
];
const reviewedDiff = "338d0ff89415a986b602e4b10bc315b01e2c0af9195bfaee9d2e9fce2f742253";
const resetDirectory = "fa2-reset-recapture-dc9f4983";
const postMainDirectory = "fa2-post-main-evidence";
const reportsDirectory = "final-activation-7d781fc9";
const resetInput = resetDirectory + "/final-historical";
const tiltedInput = postMainDirectory + "/tilted-capture/final-historical";
const fixtures = postMainDirectory + "/fixtures/";
const tiltedFixtureInput = "tilted-response-18afdc/playwright-output/ground-glass-a2-tilted-res-9b8b6-and-faults-under-both-clips-chromium/a2-tilted-local-response-observation.json";
const archiveManifests = [
  {
    directory: resetDirectory,
    sha: "d2e2f0a6df67db0e21b8306eb5a7af8251899daa95e211db6413e9c296c27d73",
    matches: (name) => name.startsWith("final-historical/"),
  },
  {
    directory: postMainDirectory,
    sha: "9c2e72bbaa2563556df86335f72f7a62348a37fac37cef575ce49d1e5a75852d",
    matches: (name) => name.startsWith("tilted-capture/final-historical/") ||
      name === "fixtures/a2-clip-fixture-observation.json" || name === "fixtures/a2-clear-depth-edge-observation.json",
  },
  {
    directory: reportsDirectory,
    sha: "5bcd073d41fece9813a32ccb61b9b9b5b18ab84fc383b7dbad83730fcc4c41d7",
    matches: (name) => name === "optics/reset-aggregate.json" || name === "optics/tilted-aggregate.json",
  },
];
const hash = (bytes, algorithm = "sha256") => createHash(algorithm).update(bytes).digest("hex");

function sourceEnvironment() {
  const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: "1", GIT_GRAFT_FILE: devNull, GIT_TERMINAL_PROMPT: "0" };
  for (const key of ["GIT_DIR", "GIT_COMMON_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_SHALLOW_FILE",
    "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES", "NODE_OPTIONS", "NODE_PATH"]) delete env[key];
  return env;
}

function checkedResult(result, reason) {
  if (result.status !== 0 || result.error || result.signal) {
    throw Error(`${reason}${result.error ? ": " + result.error.message : ""}`);
  }
  return result.stdout;
}

/** Authenticate the reviewed object graph without requiring ancestry from the current application HEAD. */
export function authenticateA2HistoricalProfile({ repositoryRoot = process.cwd(), acquire = false, run = spawnSync } = {}) {
  const env = sourceEnvironment();
  const invoke = (command, args, options = {}) => run(command, args, { cwd: repositoryRoot, env, maxBuffer: 8 * 1024 * 1024, ...options });
  const gitResult = (args, timeout = 10_000) => invoke("git", ["--no-replace-objects", ...args], { timeout });
  const git = (args, reason = "A2 historical Git objects unavailable") => checkedResult(gitResult(args), reason);
  const gitText = (args, reason) => git(args, reason).toString("utf8").trim();
  const origin = gitText(["remote", "get-url", "origin"], "A2 historical canonical origin required");
  if (![repositoryUrl, repositoryUrl.slice(0, -4), "git@github.com:chau-hm/view-camera-simulator.git"].includes(origin)) {
    throw Error("A2 historical canonical origin required");
  }

  const producers = [A2_HISTORICAL_PROFILE.resetProducer, A2_HISTORICAL_PROFILE.tiltedProducer, fixtureSource];
  const isAncestor = (parent, child) => gitResult(["merge-base", "--is-ancestor", parent, child]).status === 0;
  const fetch = (depth, source) => checkedResult(gitResult([
    "fetch", `--depth=${depth}`, "--no-tags", "--no-write-fetch-head", "--no-auto-maintenance", repositoryUrl, source,
  ], 150_000), `A2 historical exact source fetch failed: ${source}`);
  const graphAvailable = () => producers.every((producer) => isAncestor(producer, reviewed.source));
  if (acquire && !graphAvailable()) {
    // The longest required producer path is 19 parent edges from this exact commit.
    fetch(20, reviewed.source);
  }
  const inputs = prepareA2TestSources({
    run: (command, args, options) => args[1] === "fetch" && !acquire
      ? { status: 1, stdout: "" }
      : invoke(command, args, { timeout: options.timeout, encoding: options.encoding }),
  });
  if (!graphAvailable()) throw Error("A2 historical producer parent graph unavailable");

  const verifyCommit = (source, tree, depth = 1) => {
    const object = () => gitResult(["rev-parse", "--verify", `${source}^{commit}`]);
    if (acquire && object().status !== 0) fetch(depth, source);
    if (checkedResult(object(), `A2 historical commit unavailable: ${source}`).toString().trim() !== source ||
        gitText(["rev-parse", "--verify", `${source}^{tree}`]) !== tree) {
      throw Error(`A2 historical integration or fixture tree mismatch: ${source}`);
    }
  };
  verifyCommit(reviewed.source, reviewed.tree);
  verifyCommit(fixtureSource, "756331fc3d2babee56d5025fe4feeb23a4e54583");
  // Four more parent edges join the reviewed tip to the original replay source.
  verifyCommit(reviewedFeature, integrationTree, 24);
  verifyCommit(canonicalIntegration, integrationTree);
  verifyCommit(browserPredecessor, "f984036f3b7e6d3d6f51184cce69f7b747d31c2b");
  if (acquire && !isAncestor(reviewed.source, reviewedFeature)) fetch(24, reviewedFeature);
  if (!graphAvailable()) throw Error("A2 historical producer parent graph unavailable after exact source preparation");
  const squashParents = gitText(["cat-file", "-p", canonicalIntegration]).split("\n\n")[0]
    .split("\n").filter((line) => line.startsWith("parent "));
  if (!isAncestor(reviewed.source, reviewedFeature) ||
      squashParents.join("\n") !== `parent ${canonicalParent}` ||
      gitResult(["cat-file", "-e", `${browserPredecessor}:scripts/ground-glass-a2/assess-pilot.mjs`]).status === 0) {
    throw Error("A2 historical squash incorporation identity or topology mismatch");
  }

  for (const [file, expectedBlob] of Object.entries(evaluatorBlobs)) {
    const bytes = git(["show", `${reviewed.source}:${file}`], `A2 historical evaluator unavailable: ${file}`);
    const blobBytes = Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes]);
    if (hash(blobBytes, "sha1") !== expectedBlob) throw Error(`A2 historical evaluator blob mismatch: ${file}`);
  }
  for (const producer of [A2_HISTORICAL_PROFILE.resetProducer, A2_HISTORICAL_PROFILE.tiltedProducer]) {
    const raw = git(["diff", "--raw", "--no-abbrev", "--no-renames", "-z", producer, reviewed.source, "--", ...captureInputs]);
    if (hash(raw) !== reviewedDiff) throw Error(`A2 historical raw source diff mismatch: ${producer}`);
  }
  return {
    ...A2_HISTORICAL_PROFILE,
    producerAncestryVerified: producers,
    sourceChecks: inputs,
    rawDiffSha256: reviewedDiff,
    evaluatorBlobs,
    incorporation: { reviewedFeature, canonicalIntegration, canonicalParent, tree: integrationTree, browserPredecessor },
  };
}

function readExactFile(file, expected, label) {
  let bytes;
  try {
    if (!lstatSync(file).isFile()) throw Error("not a regular file");
    bytes = readFileSync(file);
  } catch {
    throw Error(`A2 historical ${label} unavailable: ${file}`);
  }
  if (hash(bytes) !== expected) throw Error(`A2 historical ${label} digest mismatch: ${file}`);
  return bytes;
}

/** Verify original archive manifest bytes and every replay input selected from them. */
export function authenticateA2HistoricalEvidence({ evidenceRoot, snapshotRoot } = {}) {
  if (!evidenceRoot) throw Error("A2 historical evidence root required");
  const root = resolve(evidenceRoot);
  let files = 0;
  function verify(relativePath, expected, label) {
    const bytes = readExactFile(join(root, relativePath), expected, label);
    if (snapshotRoot) {
      const target = join(snapshotRoot, relativePath);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes);
    }
    files += 1;
  }
  for (const manifest of archiveManifests) {
    const manifestBytes = readExactFile(join(root, manifest.directory, "SHA256SUMS"), manifest.sha, "archive manifest");
    for (const line of manifestBytes.toString("utf8").trimEnd().split("\n")) {
      const match = /^([a-f0-9]{64})  ([^\r\n]+)$/.exec(line);
      if (!match || match[2].startsWith("/") || match[2].split("/").includes("..")) {
        throw Error("A2 historical manifest path invalid");
      }
      const [, digest, name] = match;
      if (manifest.matches(name)) verify(join(manifest.directory, name), digest,
        manifest.directory === reportsDirectory ? "retained report" : "retained capture");
    }
  }
  verify(tiltedFixtureInput, "ce3d99d17dbfb9965a69242f36e4760029528c1c0159bb95c589ab50af33e2f8", "tilted response capture");
  return { files, manifests: archiveManifests.length };
}

/** Execute the original evaluators in the source context that owns the retained observations. */
export function replayA2HistoricalProfile({ repositoryRoot = process.cwd(), evidenceRoot, acquire = false } = {}) {
  const profile = authenticateA2HistoricalProfile({ repositoryRoot, acquire });
  const temp = mkdtempSync(join(tmpdir(), "vcs-a2-historical-"));
  const source = join(temp, "source");
  const evidence = join(temp, "evidence");
  const env = sourceEnvironment();
  const call = (command, args, cwd) => {
    const child = spawnSync(command, args, {
      cwd, env, encoding: "utf8", timeout: 240_000, maxBuffer: 8 * 1024 * 1024,
    });
    return checkedResult(child, `A2 historical ${command} failed (${child.status}): ${(child.stderr || child.stdout || "").slice(-3000)}`);
  };
  const git = (args, cwd = repositoryRoot) => call("git", ["--no-replace-objects", "-c", `core.hooksPath=${devNull}`, ...args], cwd).trim();
  let checkedOut = false;
  try {
    const evidenceInventory = authenticateA2HistoricalEvidence({ evidenceRoot, snapshotRoot: evidence });
    git(["worktree", "add", "--detach", source, reviewed.source]);
    checkedOut = true;
    const verifyCheckout = () => {
      if (git(["rev-parse", "HEAD^{commit}"], source) !== reviewed.source ||
          git(["rev-parse", "HEAD^{tree}"], source) !== reviewed.tree ||
          git(["status", "--porcelain"], source)) {
        throw Error("A2 historical replay checkout identity or cleanliness changed");
      }
    };
    verifyCheckout();
    call("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], source);
    const assess = (script, ...args) => JSON.parse(call(process.execPath, [
      "--experimental-strip-types", `scripts/ground-glass-a2/${script}`, ...args,
    ], source));
    const reset = assess("assess-pilot.mjs", join(evidence, resetInput),
      join(evidence, fixtures, "a2-clip-fixture-observation.json"),
      join(evidence, fixtures, "a2-clear-depth-edge-observation.json"), "current-dc9f4983");
    const tilted = assess("assess-tilted-aggregate.mjs", join(evidence, tiltedInput), join(evidence, tiltedFixtureInput));
    verifyCheckout();
    if (reset.decision !== "QUALIFIED" || reset.accepted !== true || reset.issues.length !== 0 ||
        tilted.schema !== "a2-tilted-optical-aggregate/v1" || tilted.accepted !== true || tilted.issues.length !== 0) {
      throw Error("A2 historical optical aggregate replay rejected");
    }
    return { decision: "A2_IMMUTABLE_HISTORICAL_REPLAY_PASS", profile, evidenceInventory, reset, tilted };
  } finally {
    try {
      if (checkedOut) git(["worktree", "remove", "--force", source]);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    const acquire = args[0] === "--acquire";
    if (acquire) args.shift();
    if (args.length !== 0 && (args.length !== 2 || args[0] !== "--evidence-root" || !args[1])) {
      throw Error("Usage: node scripts/ground-glass-a2/historical-profile.mjs [--acquire] [--evidence-root <directory>]");
    }
    const result = args[1]
      ? replayA2HistoricalProfile({ acquire, evidenceRoot: args[1] })
      : authenticateA2HistoricalProfile({ acquire });
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
