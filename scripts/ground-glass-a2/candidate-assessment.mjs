import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { evaluatePilotAggregate } from "./assess-pilot.mjs";
import { evaluateA2TiltedAggregate } from "./assess-tilted-aggregate.mjs";
import { evaluateResetTransition } from "./assess-transition.mjs";
import { R188_RASTER_PROFILE } from "./r188-raster-profile.mjs";

const TRUSTED_SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const TRUSTED_PROJECT_ROOT = resolve(TRUSTED_SCRIPT_DIR, "../..");
const RESET_TAGS = Object.freeze([
  "legacy-reset", "extended-reset", "legacy-return-reset", "accuracy-background-3500",
  "accuracy-foreground-12500", "stress-1", "control-bypass", "control-previous-request",
  "control-next-request", "control-physical-orientation",
]);
const TILTED_TAGS = Object.freeze([
  "tilted-stress-legacy", "tilted-stress-extended", "tilted-calibrated-legacy",
  "tilted-calibrated-extended", "control-bypass", "control-previous-request",
  "control-next-request", "control-physical-orientation",
]);
const A1_PRODUCERS = Object.freeze({
  "capture.mjs": "scripts/ground-glass-a1/capture.mjs",
  "assess.mjs": "scripts/ground-glass-a1/assess.mjs",
  "source-injection.mjs": "scripts/ground-glass-a1/source-injection.mjs",
  "rtt-tap.txt": "scripts/ground-glass-a1/rtt-tap.txt",
  "pixel-provenance.mjs": "scripts/ground-glass-a1/pixel-provenance.mjs",
});
const A2_PRODUCERS = Object.freeze({
  "capture.mjs": "scripts/ground-glass-a2/capture.mjs",
  "capture-reset-r188.mjs": "scripts/ground-glass-a2/capture-reset-r188.mjs",
  "raster-tap.mjs": "scripts/ground-glass-a2/raster-tap.mjs",
  "raster-observer.mjs": "scripts/ground-glass-a2/raster-observer.mjs",
  "capture-tilted.mjs": "scripts/ground-glass-a2/capture-tilted.mjs",
  "instrumentation.mjs": "scripts/ground-glass-a2/instrumentation.mjs",
  "precision-observer.mjs": "scripts/ground-glass-a2/precision-observer.mjs",
});
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const git = (root, args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }).trim();
const isSha = (value) => typeof value === "string" && /^[a-f0-9]{40}$/.test(value);
const addIssue = (issues, issue) => { if (!issues.includes(issue)) issues.push(issue); };

const unwrap = (record, keys) => {
  for (const key of keys) if (record && typeof record === "object" && record[key]) return record[key];
  return record;
};

const listEvidenceFiles = (root) => {
  const entries = [];
  const visit = (directory) => {
    for (const name of readdirSync(directory).sort()) {
      const absolute = join(directory, name);
      const stat = lstatSync(absolute);
      if (stat.isSymbolicLink()) throw new Error(`evidence-symlink-not-allowed:${relative(root, absolute)}`);
      if (stat.isDirectory()) visit(absolute);
      else if (stat.isFile()) {
        const bytes = readFileSync(absolute);
        entries.push(Object.freeze({ path: relative(root, absolute).split("\\").join("/"), size: stat.size, sha256: sha256(bytes) }));
      } else throw new Error(`evidence-entry-not-regular-file:${relative(root, absolute)}`);
    }
  };
  visit(root);
  return entries.sort((a, b) => a.path.localeCompare(b.path));
};

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

const verifyBundle = (directory, tags, candidateSha, issues) => {
  const summaries = [];
  const frameIds = new Set();
  const requestIds = new Set();
  for (const tag of tags) {
    try {
      const observation = readJson(join(directory, `${tag}.json`));
      const issuePrefix = `${relative(directory, join(directory, `${tag}.json`))}`;
      if (observation.tag !== tag || observation.source !== candidateSha || observation.trackedSourceClean !== true) {
        addIssue(issues, `${issuePrefix}:candidate-source-identity`);
      }
      const requestId = observation.request?.requestId;
      const completion = observation.completion;
      const frameId = observation.frameId;
      const ui = observation.acceptedUi;
      const transactionOk = typeof requestId === "string" && requestId.length > 0 &&
        typeof frameId === "string" && frameId.length > 0 &&
        completion?.status === "completed" && completion?.request?.requestId === requestId &&
        completion?.frameId === frameId && ui?.["data-frame-request-id"] === requestId &&
        ui?.["data-last-completed-request-id"] === requestId &&
        ui?.["data-renderer-generation"] === completion?.generation?.generationId &&
        observation.expectedSubjectGeneration === observation.subjectGeneration;
      if (!transactionOk) addIssue(issues, `${issuePrefix}:fresh-current-frame-transaction`);
      if (frameIds.has(frameId)) addIssue(issues, `${issuePrefix}:duplicate-frame-identity`);
      if (requestIds.has(requestId)) addIssue(issues, `${issuePrefix}:duplicate-request-identity`);
      frameIds.add(frameId);
      requestIds.add(requestId);
      const url = new URL(observation.url ?? "http://invalid");
      if (url.pathname !== "/simulator/free/architecture-foreground" || url.searchParams.get("seed") !== "284719" ||
          url.searchParams.get("sv") !== "1" || observation.seed !== "284719" ||
          observation.cameraState?.activeSceneId !== "architecture-foreground") {
        addIssue(issues, `${issuePrefix}:scene-seed-or-schema`);
      }
      if (ui?.["data-actual-execution-api"] !== "webgl2" || ui?.["data-mounted-renderer-family"] !== "webgl-renderer" ||
          !Array.isArray(observation.launchArgs) || typeof observation.adapter !== "string" ||
          !/^[a-f0-9]{64}$/.test(observation.a2CaptureRendererSha ?? "")) {
        addIssue(issues, `${issuePrefix}:renderer-runtime-identity`);
      }
      summaries.push({
        tag,
        source: observation.source,
        frameId,
        requestId,
        policy: ui?.["data-rtt-render-extent-policy"] ?? null,
        nearM: observation.nearM ?? null,
        farM: observation.farM ?? null,
        rendererSha256: observation.a2CaptureRendererSha ?? null,
        browser: observation.browser ?? null,
        adapter: observation.adapter ?? null,
        launchArgs: observation.launchArgs,
        executionBackend: observation.a2ExecutionBackend ??
          (observation.launchArgs.includes("--use-angle=swiftshader") ? "linux-swiftshader-webgl2" : "host-default-webgl2"),
      });
    } catch (error) {
      addIssue(issues, `${tag}:observation-unavailable-or-invalid:${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return summaries;
};

const verifyProducerDigests = (directory, tags, candidateSha, repositoryRoot, issues, captureKind, sourceEra) => {
  for (const tag of tags) {
    try {
      const observation = readJson(join(directory, `${tag}.json`));
      const a1Map = observation.producerDigests;
      const expectedA1Keys = Object.keys(A1_PRODUCERS).sort();
      if (!a1Map || Object.keys(a1Map).sort().join("\0") !== expectedA1Keys.join("\0")) {
        addIssue(issues, `${tag}:a1-producer-inventory`);
      } else {
        for (const [name, path] of Object.entries(A1_PRODUCERS)) {
          if (sha256(execFileSync("git", ["-C", repositoryRoot, "show", `${candidateSha}:${path}`])) !== a1Map[name]) {
            addIssue(issues, `${tag}:a1-producer-digest:${name}`);
          }
        }
      }
      const a2Names = captureKind === "tilted" ? ["capture-tilted.mjs", "raster-tap.mjs", "raster-observer.mjs", "instrumentation.mjs", "precision-observer.mjs"] : ["capture.mjs", "instrumentation.mjs", "precision-observer.mjs"];
      if (captureKind === "reset" && sourceEra === R188_RASTER_PROFILE) {
        a2Names.push("capture-reset-r188.mjs", "raster-tap.mjs", "raster-observer.mjs");
      }
      const a2Map = observation.a2ProducerDigests;
      if (!a2Map || Object.keys(a2Map).sort().join("\0") !== [...a2Names].sort().join("\0")) {
        addIssue(issues, `${tag}:a2-producer-inventory`);
      } else {
        for (const name of a2Names) {
          const path = A2_PRODUCERS[name];
          if (sha256(execFileSync("git", ["-C", repositoryRoot, "show", `${candidateSha}:${path}`])) !== a2Map[name]) {
            addIssue(issues, `${tag}:a2-producer-digest:${name}`);
          }
        }
      }
      const renderer = execFileSync("git", ["-C", repositoryRoot, "show", `${candidateSha}:src/render/GroundGlassRTT.tsx`]);
      if (sha256(renderer) !== observation.a2CaptureRendererSha) addIssue(issues, `${tag}:renderer-blob-digest`);
    } catch (error) {
      addIssue(issues, `${tag}:producer-source-unavailable:${error instanceof Error ? error.message : String(error)}`);
    }
  }
};

const checkResetControls = (directory, issues) => {
  try {
    const root = join(directory, "final-historical");
    const bypass = readJson(join(root, "control-bypass.json"));
    if (bypass.acceptedUi?.["data-rtt-raw-debug"] !== "true" || bypass.acceptedUi?.["data-rtt-dof-processing-enabled"] !== "false" ||
        bypass.passes?.includes("cocFootprint") || bypass.passes?.includes("farGather") || bypass.passes?.includes("nearGather") ||
        !readFileSync(join(root, "control-bypass-raw.rgba")).equals(readFileSync(join(root, "control-bypass-final.rgba")))) {
      addIssue(issues, "reset:raw-bypass-control-not-observed");
    }
    const previous = readJson(join(root, "control-previous-request.json"));
    const next = readJson(join(root, "control-next-request.json"));
    if (previous.cameraState?.focusDistanceMm !== 7740 || next.cameraState?.focusDistanceMm !== 7750 ||
        previous.request?.requestId === next.request?.requestId || previous.frameId === next.frameId ||
        previous.completion?.request?.requestId !== previous.request?.requestId || next.completion?.request?.requestId !== next.request?.requestId) {
      addIssue(issues, "reset:adjacent-focus-request-freshness-control-not-observed");
    }
    const raw = readJson(join(root, "control-physical-orientation.json"));
    if (raw.acceptedUi?.["data-rtt-preview-mode"] !== "raw") addIssue(issues, "reset:physical-orientation-control-not-observed");
  } catch (error) {
    addIssue(issues, `reset:negative-control-unavailable:${error instanceof Error ? error.message : String(error)}`);
  }
};

const assessorIdentity = (sourceEra) => {
  const paths = [
    "scripts/ground-glass-a2/candidate-assessment.mjs",
    "scripts/ground-glass-a2/assess-pilot.mjs",
    "scripts/ground-glass-a2/assess-reset.mjs",
    "scripts/ground-glass-a2/assess-tilted.mjs",
    "scripts/ground-glass-a2/raster-coverage.mjs",
    "scripts/ground-glass-a2/raster-visibility.mjs",
    "scripts/ground-glass-a2/assess-tilted-aggregate.mjs",
    "scripts/ground-glass-a2/tilted-reference.mjs",
    "scripts/ground-glass-a2/clip-fixture-assessment.ts",
    "scripts/ground-glass-a2/clear-edge-assessment.ts",
    "scripts/ground-glass-a2/tilted-response-assessment.ts",
  ];
  if (sourceEra === R188_RASTER_PROFILE) {
    paths.push(
      "scripts/ground-glass-a2/assess-transition.mjs",
      "scripts/ground-glass-a2/r188-raster-profile.mjs",
      "scripts/ground-glass-a2/reset-source-era-r188.mjs",
      "scripts/ground-glass-a2/source-era-r188.mjs",
    );
  }
  return Object.freeze({
    ...(sourceEra === R188_RASTER_PROFILE ? { sourceEra: sourceEra.id } : {}),
    repositoryRoot: TRUSTED_PROJECT_ROOT,
    revision: git(TRUSTED_PROJECT_ROOT, ["rev-parse", "HEAD"]),
    sourceFiles: Object.freeze(Object.fromEntries(paths.map((path) => [path,
      sha256(readFileSync(resolve(TRUSTED_PROJECT_ROOT, path)))
    ]))),
    executionTrust: "local-diagnostic",
  });
};

/** Recompute candidate-bound A2 results from raw captures using this module's trusted sibling assessors. */
export const assessA2CandidateEvidence = async ({ repositoryRoot, candidateSha, candidateTree, evidenceRoot, sourceEra } = {}) => {
  const issues = [];
  if (typeof repositoryRoot !== "string" || repositoryRoot.length === 0) {
    return Object.freeze({ schema: "a2-current-candidate-evidence/v1", accepted: false, issues: Object.freeze(["candidate-repository-root-required"]), candidate: null, evidence: null });
  }
  if (sourceEra !== undefined && sourceEra !== R188_RASTER_PROFILE) {
    return Object.freeze({ schema: "a2-current-candidate-evidence/v1", accepted: false, issues: Object.freeze(["unreviewed-raster-source-era"]), candidate: null, evidence: null });
  }
  const repoRoot = resolve(repositoryRoot);
  const evidence = resolve(evidenceRoot ?? "");
  if (!isSha(candidateSha)) addIssue(issues, "candidate-sha-invalid");
  if (!isSha(candidateTree)) addIssue(issues, "candidate-tree-invalid");
  let repository = null;
  try {
    const head = git(repoRoot, ["rev-parse", "--verify", "HEAD^{commit}"]);
    const tree = git(repoRoot, ["rev-parse", "--verify", "HEAD^{tree}"]);
    const status = git(repoRoot, ["status", "--porcelain=v1", "--untracked-files=all"]);
    const repositoryIdentity = git(repoRoot, ["remote", "get-url", "origin"]);
    repository = { root: repoRoot, identity: repositoryIdentity, head, tree, clean: status === "" };
    if (head !== candidateSha) addIssue(issues, "candidate-head-mismatch");
    if (tree !== candidateTree) addIssue(issues, "candidate-tree-mismatch");
    if (status !== "") addIssue(issues, "candidate-worktree-dirty");
  } catch (error) {
    addIssue(issues, `candidate-repository-identity-unavailable:${error instanceof Error ? error.message : String(error)}`);
  }
  const captureContext = { repositoryRoot: repoRoot, candidateSha, candidateTree, sourceEra };
  let reset = null;
  let tilted = null;
  let resetFrames = [];
  let tiltedFrames = [];
  let rawFileDigests = [];
  let transitionControls = null;
  if (repository?.head === candidateSha && repository?.tree === candidateTree && repository?.clean && isSha(candidateSha) && isSha(candidateTree)) {
    try {
      rawFileDigests = listEvidenceFiles(evidence);
      const resetRoot = resolve(evidence, "reset/final-historical");
      const tiltedRoot = resolve(evidence, "tilted/final-historical");
      const fixtureRoot = resolve(evidence, "fixtures");
      const clipInput = readJson(resolve(fixtureRoot, "a2-clip-fixture-observation.json"));
      const clearInput = readJson(resolve(fixtureRoot, "a2-clear-depth-edge-observation.json"));
      const tiltedResponsePath = resolve(fixtureRoot, "a2-tilted-local-response-observation.json");
      const fixtureInput = {
        clipFixtureObservation: unwrap(clipInput, ["clipFixtureObservation", "observation"]),
        clearEdgeObservation: unwrap(clearInput, ["clearEdgeObservation", "observation"]),
      };
      resetFrames = verifyBundle(resetRoot, RESET_TAGS, candidateSha, issues);
      tiltedFrames = verifyBundle(tiltedRoot, TILTED_TAGS, candidateSha, issues);
      verifyProducerDigests(resetRoot, RESET_TAGS, candidateSha, repoRoot, issues, "reset", sourceEra);
      verifyProducerDigests(tiltedRoot, TILTED_TAGS, candidateSha, repoRoot, issues, "tilted");
      checkResetControls(resolve(evidence, "reset"), issues);

      reset = await evaluatePilotAggregate(resetRoot, fixtureInput, "candidate", captureContext);
      tilted = evaluateA2TiltedAggregate(tiltedRoot, tiltedResponsePath, captureContext);
      const { result: transition, accepted: transitionAccepted } = evaluateResetTransition(resetRoot, captureContext);
      if (!transitionAccepted) addIssue(issues, "reset:transition-unqualified");
      transitionControls = Object.freeze({
        rejectedPreviousFrame: Array.isArray(transition.stale) && transition.stale.length === 2 && transition.stale.every((entry) => entry.issues?.includes("capture-transaction-mismatch")),
        distinctResetRequestIds: Array.isArray(transition.checks) && new Set(transition.checks.map((item) => item.requestId)).size === 3,
        canonicalStateRestored: transition.canonicalStateEqual === true,
      });
      if (!transitionControls.rejectedPreviousFrame) addIssue(issues, "reset:stale-frame-control-not-rejected");
      if (!transitionControls.distinctResetRequestIds) addIssue(issues, "reset:transition-request-identities-not-distinct");
      if (!transitionControls.canonicalStateRestored) addIssue(issues, "reset:canonical-state-not-restored");
    } catch (error) {
      addIssue(issues, `candidate-evidence-evaluation-failed:${error instanceof Error ? error.message : String(error)}`);
    }
  } else {
    addIssue(issues, "candidate-identity-not-eligible-for-evidence-assessment");
  }
  if (reset?.accepted !== true) addIssue(issues, "reset-application-or-fixture-evidence-unqualified");
  if (tilted?.accepted !== true) addIssue(issues, "tilted-application-or-response-evidence-unqualified");
  const runtimeRecords = [...resetFrames, ...tiltedFrames];
  const rendererDigests = [...new Set(runtimeRecords.map((item) => item.rendererSha256).filter(Boolean))];
  const browsers = [...new Set(runtimeRecords.map((item) => item.browser).filter(Boolean))];
  const adapters = [...new Set(runtimeRecords.map((item) => item.adapter).filter(Boolean))];
  const backends = [...new Set(runtimeRecords.map((item) => item.executionBackend).filter(Boolean))];
  const assessment = assessorIdentity(sourceEra);
  const manifestDigest = rawFileDigests.length ? sha256(Buffer.from(JSON.stringify(rawFileDigests))) : null;
  return Object.freeze({
    schema: "a2-current-candidate-evidence/v1",
    accepted: issues.length === 0,
    issues: Object.freeze(issues),
    executionTrust: "local-diagnostic",
    candidate: repository ? Object.freeze({
      repositoryIdentity: repository.identity,
      commitSha: repository.head,
      treeSha: repository.tree,
      cleanTrackedAndUntrackedSource: repository.clean,
    }) : null,
    assessment,
    runtime: Object.freeze({
      browserVersions: Object.freeze(browsers),
      adapters: Object.freeze(adapters),
      executionBackends: Object.freeze(backends),
      rendererSourceSha256: Object.freeze(rendererDigests),
      requestedScene: "architecture-foreground",
      mountedScene: "architecture-foreground",
      seed: "284719",
      schemaVersion: "V1",
      resetFrameCount: resetFrames.length,
      tiltedFrameCount: tiltedFrames.length,
      resetFrames: Object.freeze(resetFrames),
      tiltedFrames: Object.freeze(tiltedFrames),
      transitionControls,
    }),
    reset,
    tilted,
    evidence: Object.freeze({
      root: evidence,
      fileCount: rawFileDigests.length,
      files: Object.freeze(rawFileDigests),
      manifestSha256: manifestDigest,
      decisionsEmbeddedInInputIgnored: true,
    }),
  });
};

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [repositoryRoot, candidateSha, candidateTree, evidenceRoot] = process.argv.slice(2);
  if (!repositoryRoot || !candidateSha || !candidateTree || !evidenceRoot) {
    throw new Error("Usage: node --experimental-strip-types scripts/ground-glass-a2/candidate-assessment.mjs <repository-root> <candidate-sha> <candidate-tree> <evidence-root>");
  }
  const result = await assessA2CandidateEvidence({ repositoryRoot, candidateSha, candidateTree, evidenceRoot });
  console.log(JSON.stringify(result, null, 2));
  if (!result.accepted) process.exitCode = 1;
}
