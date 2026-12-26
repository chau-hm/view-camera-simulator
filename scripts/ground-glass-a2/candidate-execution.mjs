import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { A2_REPOSITORY, A2_R188_RAW_MARKER, A2_SCOPE, a2CandidateIdentity, a2Git, a2R188Marker, acceptedA2Assessment,
  rawInventory, verifyA2R188Inventory } from "./hosted-candidate.mjs";
import { classifyA2Candidate } from "./current-dependency-profile.mjs";
import { A2_HISTORICAL_PROFILE } from "./historical-profile.mjs";

const authorityRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const sha = /^[a-f0-9]{40}$/;
const packageFields = new Map([["package.json", "manifest"], ["package-lock.json", "lock"]]);
const r188EvaluatorPath = "scripts/ground-glass-a2/source-era-r188.mjs";
const authorityPolicyPath = "scripts/ground-glass-a2/authority-policy.json";
const fixtures = new Map([
  ["clip-fixture", "a2-clip-fixture-observation.json"],
  ["clear-edge", "a2-clear-depth-edge-observation.json"],
  ["tilted-response", "a2-tilted-local-response-observation.json"],
]);
const captureInputs = [
  "scripts/ground-glass-a1/capture.mjs",
  "scripts/ground-glass-a1/rtt-tap.txt",
  "scripts/ground-glass-a1/pixel-provenance.mjs",
  "scripts/ground-glass-a1/source-injection.mjs",
  "scripts/ground-glass-a2/capture.mjs",
  "scripts/ground-glass-a2/capture-tilted.mjs",
  "scripts/ground-glass-a2/raster-tap.mjs",
  "scripts/ground-glass-a2/raster-observer.mjs",
  "scripts/ground-glass-a2/instrumentation.mjs",
  "scripts/ground-glass-a2/precision-observer.mjs",
  "scripts/ground-glass-a2/witnesses.mjs",
  "scripts/ground-glass-a2/clip-fixture-assessment.ts",
  "scripts/ground-glass-a2/clear-edge-assessment.ts",
  "scripts/ground-glass-a2/tilted-response-assessment.ts",
  ...[...fixtures.keys()].map((name) => `src/tests/render-quality/e2e/ground-glass-a2-${name}.spec.ts`),
  "src/tests/e2e/fixtures/ground-glass-dof-edge.html",
  "src/tests/e2e/fixtures/ground-glass-dof-edge-harness.ts",
  "src/tests/e2e/fixtures/ground-glass-a2-clear-edge.html",
  "src/tests/e2e/fixtures/ground-glass-a2-clear-edge-harness.ts",
  "src/tests/e2e/fixtures/ground-glass-a2-tilted-response.html",
  "src/tests/e2e/fixtures/ground-glass-a2-tilted-response-harness.ts",
  "scripts/e2e-spec-policy.mjs",
  "playwright.config.ts",
  "playwright.rq3a.config.ts",
  "vite.config.ts",
  ...packageFields.keys(),
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const digest = (bytes) => `sha256:${sha256(bytes)}`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function listFiles(root, relative = "") {
  return readdirSync(join(root, relative), { withFileTypes: true }).flatMap((entry) => {
    if (!/^[a-zA-Z0-9_.-]+$/.test(entry.name) || [".", ".."].includes(entry.name)) {
      throw new Error("a2-candidate-package-path-invalid");
    }
    const name = join(relative, entry.name);
    if (entry.isDirectory()) return listFiles(root, name);
    if (!entry.isFile()) throw new Error("a2-candidate-package-special-file");
    return [name];
  }).sort();
}

function checkSource(candidateRoot, source) {
  if (!sha.test(source ?? "") || a2Git(candidateRoot, "rev-parse", "HEAD") !== source ||
      a2Git(candidateRoot, "status", "--porcelain")) throw new Error("a2-candidate-checkout-not-clean-and-exact");
  const scope = classifyA2Candidate({ repositoryRoot: candidateRoot, candidateSha: source });
  if (scope.decision === "A2_DEPENDENCY_CLOSURE_UNRESOLVED") throw new Error("a2-candidate-dependencies-unresolved");
  return a2CandidateIdentity(scope);
}

function verifyReviewedFile(root, revision, path, identity) {
  const file = join(root, path);
  if (!sha.test(identity?.blob ?? "") || !/^[a-f0-9]{64}$/.test(identity?.sha256 ?? "") ||
      a2Git(root, "ls-tree", revision, "--", path) !== `100644 blob ${identity.blob}\t${path}`) {
    throw new Error(`a2-r188-reviewed-object-mismatch:${path}`);
  }
  const stat = lstatSync(file);
  if (!stat.isFile() || (stat.mode & 0o111) || sha256(readFileSync(file)) !== identity.sha256) {
    throw new Error(`a2-r188-reviewed-checkout-mismatch:${path}`);
  }
}

function verifyToolingTree(root, revision, expectedTree) {
  const path = "scripts/ground-glass-a2";
  if (!sha.test(expectedTree ?? "") || a2Git(root, "rev-parse", "--verify", `${revision}:${path}`) !== expectedTree) {
    throw new Error("a2-r188-tooling-tree-mismatch");
  }
  const files = a2Git(root, "ls-tree", "-r", "-z", revision, "--", path).split("\0").filter(Boolean);
  for (const row of files) {
    const match = /^(100644|100755) blob ([a-f0-9]{40})\t(scripts\/ground-glass-a2\/[A-Za-z0-9_.-]+)$/.exec(row);
    if (!match) throw new Error("a2-r188-tooling-object-unverified");
    const [, mode, blob, file] = match;
    const stat = lstatSync(join(root, file), { throwIfNoEntry: false });
    if (!stat?.isFile() || Boolean(stat.mode & 0o111) !== (mode === "100755")) {
      throw new Error(`a2-r188-tooling-checkout-mismatch:${file}`);
    }
    const bytes = readFileSync(join(root, file));
    if (createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex") !== blob) {
      throw new Error(`a2-r188-tooling-checkout-mismatch:${file}`);
    }
  }
}

function verifyQualificationInstall(root, threeVersion) {
  const rapierVersion = threeVersion === "0.188.0" ? "0.21.0" : "0.12.0";
  const expected = {
    three: threeVersion,
    "@types/three": threeVersion,
    "@dimforge/rapier3d-compat": rapierVersion,
  };
  for (const [name, version] of Object.entries(expected)) {
    const file = join(root, "node_modules", name, "package.json");
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile()) throw new Error(`a2-r188-install-unverified:${name}`);
    const installed = JSON.parse(readFileSync(file, "utf8"));
    if (installed.name !== name || installed.version !== version) throw new Error(`a2-r188-install-unverified:${name}`);
  }
}

function verifyOptionalCheckoutInputs(root, revision, paths) {
  const listing = a2Git(root, "ls-tree", "-z", revision, "--", ...paths);
  const entries = new Map(listing.split("\0").filter(Boolean).map((row) => {
    const [, mode, blob, path] = /^(100644|100755) blob ([a-f0-9]{40})\t([^\0]+)$/.exec(row) ??
      ["", "", "", ""];
    if (!paths.includes(path)) throw new Error("a2-r188-optional-object-unverified");
    return [path, { mode, blob }];
  }));
  for (const path of paths) {
    const stat = lstatSync(join(root, path), { throwIfNoEntry: false });
    const expected = entries.get(path);
    if (!expected && !stat) continue;
    if (!expected || !stat?.isFile() || Boolean(stat.mode & 0o111) !== (expected.mode === "100755") ||
        a2Git(root, "hash-object", "--no-filters", "--", path) !== expected.blob) {
      throw new Error(`a2-r188-optional-checkout-mismatch:${path}`);
    }
  }
}

function verifyCaptureTooling(candidateRoot, source, execution) {
  const candidate = checkSource(candidateRoot, source);
  const authority = a2Git(authorityRoot, "rev-parse", "HEAD");
  if (a2Git(authorityRoot, "status", "--porcelain")) throw new Error("a2-authority-checkout-not-clean");
  const transition = execution?.authority.r188Transition;
  if (Object.hasOwn(execution?.authority ?? {}, "r188Transition")) {
    if (!transition || !same(transition.candidate, candidate)) throw new Error("a2-r188-candidate-mismatch");
    verifyReviewedFile(authorityRoot, authority, r188EvaluatorPath, transition.evaluator);
    verifyToolingTree(authorityRoot, authority, transition.toolingTree);
    verifyToolingTree(candidateRoot, source, transition.toolingTree);
    // The resolver binds this descriptor at the enrolled Git object. Status
    // alone would miss ignored inputs like .env.local or local npm settings.
    const { optionalPaths } = JSON.parse(a2Git(authorityRoot, "show", `${authority}:${authorityPolicyPath}`));
    if (!Array.isArray(optionalPaths) || !optionalPaths.length) throw new Error("a2-r188-optional-inventory-unverified");
    verifyOptionalCheckoutInputs(authorityRoot, authority, optionalPaths);
    verifyOptionalCheckoutInputs(candidateRoot, source, optionalPaths);
  }
  for (const file of captureInputs) {
    if (transition && packageFields.has(file)) {
      verifyReviewedFile(candidateRoot, source, file, transition.packagePair?.[packageFields.get(file)]);
      continue;
    }
    const expected = a2Git(authorityRoot, "rev-parse", "--verify", `${authority}:${file}`);
    const actual = a2Git(candidateRoot, "rev-parse", "--verify", `${source}:${file}`);
    if (expected !== actual) throw new Error(`a2-capture-tooling-unreviewed:${file}`);
  }
  return candidate;
}

async function capture(candidateRoot, source, evidenceRoot, scratch, execution) {
  const candidate = verifyCaptureTooling(candidateRoot, source, execution);
  mkdirSync(evidenceRoot, { recursive: true });
  if (readdirSync(evidenceRoot).length) throw new Error("a2-candidate-evidence-directory-not-empty");
  if (execution?.authority.r188Transition) {
    verifyQualificationInstall(candidateRoot, "0.188.0");
    const { captureR188 } = await import("./source-era-r188.mjs");
    const captureWithReset = resetProducer => captureOriginalObservations(candidateRoot, evidenceRoot, scratch, resetProducer);
    await captureR188({ captureWithReset });
    verifyQualificationInstall(candidateRoot, "0.188.0");
    // A candidate process can write observations, including in this directory.
    // The wrapper never overwrites a marker and the clean assessment job
    // reconstructs its expected contents from its own authority resolution.
    writeFileSync(join(evidenceRoot, A2_R188_RAW_MARKER), a2R188Marker(execution, candidate), { flag: "wx" });
    verifyCaptureTooling(candidateRoot, source, execution);
  } else {
    captureOriginalObservations(candidateRoot, evidenceRoot, scratch);
    if (!same(checkSource(candidateRoot, source), candidate)) throw new Error("a2-candidate-source-changed-during-capture");
  }
}

function captureOriginalObservations(candidateRoot, evidenceRoot, scratch,
  resetProducer = "scripts/ground-glass-a2/capture.mjs") {
  const renderer = sha256(readFileSync(join(candidateRoot, "src/render/GroundGlassRTT.tsx")));
  const run = candidateProcess(candidateRoot);
  run([resetProducer, candidateRoot, join(evidenceRoot, "reset"), renderer, "transition"]);
  run(["scripts/ground-glass-a2/capture-tilted.mjs", candidateRoot, join(evidenceRoot, "tilted"), renderer, "capture"]);
  run(["node_modules/playwright/cli.js", "test", "--config=playwright.rq3a.config.ts", "--project=chromium",
    "--workers=1", "--retries=0", `--output=${scratch}`,
    ...[...fixtures.keys()].map((name) => `ground-glass-a2-${name}.spec.ts`)]);
  mkdirSync(join(evidenceRoot, "fixtures"));
  for (const filename of fixtures.values()) {
    const matches = listFiles(scratch).filter((path) => path.endsWith(`/${filename}`));
    if (matches.length !== 1) throw new Error(`a2-candidate-fixture-output-missing:${filename}`);
    copyFileSync(join(scratch, matches[0]), join(evidenceRoot, "fixtures", filename));
  }
}

function candidateProcess(candidateRoot) {
  // The candidate subprocesses receive browser and process configuration, but
  // no GitHub credentials, workflow output paths, or artifact upload token.
  const env = {
    PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR, CI: "true",
    VITE_BASE_PATH: "/", PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH,
    PLAYWRIGHT_SOFTWARE_RENDERER_STANDARD: "1",
    ...(process.platform === "linux" ? { A2_CURRENT_SOFTWARE_WEBGL: "1" } : {}),
  };
  return (args) => execFileSync(process.execPath, args, {
    cwd: candidateRoot, env, stdio: "inherit", timeout: 600_000,
  });
}

async function assess(candidateRoot, source, evidenceRoot, resultFile, execution) {
  const candidate = verifyCaptureTooling(candidateRoot, source, execution);
  const raw = rawInventory(evidenceRoot);
  verifyA2R188Inventory(raw, execution, candidate);
  const transition = execution?.authority.r188Transition;
  if (transition) verifyQualificationInstall(authorityRoot, transition.kind === "same-pair" ? "0.188.0" : "0.187.0");
  const evaluate = transition ? (await import("./source-era-r188.mjs")).assessR188
    : (await import("./candidate-assessment.mjs")).assessA2CandidateEvidence;
  const assessment = await evaluate({ repositoryRoot: candidateRoot, candidateSha: source, candidateTree: candidate.tree, evidenceRoot });
  if (transition && !same(raw, rawInventory(evidenceRoot))) throw new Error("a2-r188-observations-changed-during-assessment");
  const output = JSON.stringify({ candidate, scope: A2_SCOPE, execution, raw, assessment }, null, 2) + "\n";
  writeFileSync(resultFile, output);
  if (assessment?.accepted !== true || (transition && !acceptedA2Assessment(assessment, candidate, execution.authority))) {
    throw new Error("a2-candidate-runtime-rejected");
  }
  return { inventoryDigest: digest(JSON.stringify(raw)), assessmentDigest: digest(output) };
}

function hostedExecution() {
  const { A2_AUTHORITY_IDENTITY, GITHUB_SHA, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = process.env;
  const authority = JSON.parse(A2_AUTHORITY_IDENTITY);
  const runId = Number(GITHUB_RUN_ID);
  const attempt = Number(GITHUB_RUN_ATTEMPT);
  if (process.env.GITHUB_REPOSITORY !== A2_REPOSITORY || process.env.GITHUB_EVENT_NAME !== "workflow_dispatch" ||
      process.env.GITHUB_REF !== "refs/heads/main" || authority.dispatchSha !== GITHUB_SHA ||
      authority.source !== authority.executionSha || authority.executionSha !== a2Git(authorityRoot, "rev-parse", "HEAD") ||
      ![runId, attempt].every((v) => Number.isSafeInteger(v) && v > 0)) {
    throw new Error("a2-authority-workflow-context-unverified");
  }
  return { repository: A2_REPOSITORY, authority, runId, attempt };
}

function retainedUpload(id, digest) {
  const value = Number(id);
  if (!Number.isSafeInteger(value) || value <= 0 || !/^[a-f0-9]{64}$/.test(digest ?? "")) {
    throw new Error("a2-upload-identity-unverified");
  }
  return { id: value, digest: `sha256:${digest}` };
}

function receipt(candidateRoot, source, assessmentFile, out, execution) {
  const { A2_RAW_ARTIFACT_ID, A2_RAW_ARTIFACT_DIGEST, A2_ASSESSMENT_ARTIFACT_ID,
    A2_ASSESSMENT_ARTIFACT_DIGEST, A2_HISTORICAL_REPLAY_REPORT } = process.env;
  if (!execution) throw new Error("a2-authority-workflow-context-unverified");
  const historical = JSON.parse(readFileSync(A2_HISTORICAL_REPLAY_REPORT, "utf8"));
  if (historical.decision !== "A2_IMMUTABLE_HISTORICAL_REPLAY_PASS" ||
      historical.source !== A2_HISTORICAL_PROFILE.source || historical.tree !== A2_HISTORICAL_PROFILE.tree) {
    throw new Error("a2-receipt-historical-replay-unverified");
  }
  const transition = execution.authority.r188Transition;
  const candidate = transition ? verifyCaptureTooling(candidateRoot, source, execution) : checkSource(candidateRoot, source);
  const bytes = readFileSync(assessmentFile);
  const report = JSON.parse(bytes);
  if (!same(report.execution, execution) || !same(report.candidate, candidate) || report.assessment?.accepted !== true ||
      report.scope !== A2_SCOPE || Object.hasOwn(report, "r188Transition") ||
      (transition && !acceptedA2Assessment(report.assessment, candidate, execution.authority))) {
    throw new Error("a2-final-assessment-mismatch");
  }
  verifyA2R188Inventory(report.raw, execution, candidate);
  writeFileSync(join(out, "a2-receipt.json"), JSON.stringify({
    schemaVersion: transition ? 3 : 2, ...execution, scope: A2_SCOPE, decision: "A2_CURRENT_CANDIDATE_QUALIFIED", candidate, historical,
    raw: { ...retainedUpload(A2_RAW_ARTIFACT_ID, A2_RAW_ARTIFACT_DIGEST), inventoryDigest: digest(JSON.stringify(report.raw)) },
    assessment: { ...retainedUpload(A2_ASSESSMENT_ARTIFACT_ID, A2_ASSESSMENT_ARTIFACT_DIGEST), contentDigest: digest(bytes) },
  }, null, 2) + "\n");
}

try {
  const [command, candidateRoot, source, evidenceRoot, out] = process.argv.slice(2);
  if (!candidateRoot || !source) throw new Error("a2-candidate-root-and-source-required");
  const execution = process.env.A2_AUTHORITY_IDENTITY ? hostedExecution() : null;
  if (command === "verify") console.log(JSON.stringify(verifyCaptureTooling(resolve(candidateRoot), source, execution)));
  else if (command === "capture" && evidenceRoot && out) await capture(resolve(candidateRoot), source, resolve(evidenceRoot), resolve(out), execution);
  else if (command === "assess" && evidenceRoot && out) await assess(resolve(candidateRoot), source, resolve(evidenceRoot), resolve(out), execution);
  else if (command === "receipt" && evidenceRoot && out) receipt(resolve(candidateRoot), source, resolve(evidenceRoot), resolve(out), execution);
  else throw new Error("usage: candidate-execution.mjs verify|capture|assess|receipt <root> <source> [evidence] [output]");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
