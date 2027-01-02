import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { A2_REPOSITORY, A2_SCOPE, a2CandidateIdentity, a2Git, rawInventory } from "./hosted-candidate.mjs";
import { classifyA2Candidate } from "./current-dependency-profile.mjs";
import { A2_HISTORICAL_PROFILE } from "./historical-profile.mjs";

const authorityRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const sha = /^[a-f0-9]{40}$/;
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
  "package.json",
  "package-lock.json",
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const digest = (bytes) => `sha256:${sha256(bytes)}`;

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

function verifyCaptureTooling(candidateRoot, source) {
  const candidate = checkSource(candidateRoot, source);
  const authority = a2Git(authorityRoot, "rev-parse", "HEAD");
  if (a2Git(authorityRoot, "status", "--porcelain")) throw new Error("a2-authority-checkout-not-clean");
  for (const file of captureInputs) {
    const expected = a2Git(authorityRoot, "rev-parse", "--verify", `${authority}:${file}`);
    const actual = a2Git(candidateRoot, "rev-parse", "--verify", `${source}:${file}`);
    if (expected !== actual) throw new Error(`a2-capture-tooling-unreviewed:${file}`);
  }
  return candidate;
}

function capture(candidateRoot, source, evidenceRoot, scratch) {
  const candidate = verifyCaptureTooling(candidateRoot, source);
  mkdirSync(evidenceRoot, { recursive: true });
  if (readdirSync(evidenceRoot).length) throw new Error("a2-candidate-evidence-directory-not-empty");
  const renderer = sha256(readFileSync(join(candidateRoot, "src/render/GroundGlassRTT.tsx")));
  // The candidate subprocesses receive browser and process configuration, but
  // no GitHub credentials, workflow output paths, or artifact upload token.
  const env = {
    PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR, CI: "true",
    VITE_BASE_PATH: "/", PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH,
    PLAYWRIGHT_SOFTWARE_RENDERER_STANDARD: "1",
    A2_CURRENT_SOFTWARE_WEBGL: "1",
  };
  const run = (args) => execFileSync(process.execPath, args, {
    cwd: candidateRoot, env, stdio: "inherit", timeout: 600_000,
  });
  run(["scripts/ground-glass-a2/capture.mjs", candidateRoot, join(evidenceRoot, "reset"), renderer, "transition"]);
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
  if (JSON.stringify(checkSource(candidateRoot, source)) !== JSON.stringify(candidate)) {
    throw new Error("a2-candidate-source-changed-during-capture");
  }
}

// Validate the complete local capture, including the A1 end gate. Neither
// the reported decision nor the inventory alone proves successful execution.
function checkLocalCapture(root, raw, runtime) {
  const { browsers } = JSON.parse(readFileSync(join(authorityRoot, "node_modules/playwright-core/browsers.json")));
  const browser = browsers.find(item => item.name === "chromium-headless-shell")?.browserVersion;
  const args = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
  const expected = [...fixtures.values()].map(name => `fixtures/${name}`);
  expected.push("tilted/final-historical/raster-geometry.json");
  for (const kind of ["reset", "tilted"]) {
    const dir = `${kind}/final-historical`;
    const messages = JSON.parse(readFileSync(join(root, dir, "console.json")));
    if (!Array.isArray(messages) || messages.some(item => item.type !== "warning" || typeof item.message !== "string")) {
      throw new Error(`a2-local-${kind}-console-errors`);
    }
    expected.push(`${dir}/console.json`);
    for (const frame of runtime[kind + "Frames"]) {
      if (!browser || frame.browser !== browser || !/SwiftShader/.test(frame.adapter) ||
          frame.executionBackend !== process.platform + "-swiftshader-webgl2" ||
          JSON.stringify(frame.launchArgs) !== JSON.stringify(args)) throw new Error("a2-local-runtime-mismatch");
      const prefix = `${dir}/${frame.tag}`;
      expected.push(prefix + ".json");
      for (const label of ["raw", "final", "raw32", "final32"]) {
        expected.push(`${prefix}-${label}.rgba`, `${prefix}-${label}.png`);
      }
      if (frame.tag !== "control-bypass") expected.push(prefix + "-coc.bin.gz");
      if (!frame.tag.startsWith("control-") && frame.tag !== "stress-1") expected.push(prefix + "-depth80x64.rgba");
    }
  }
  if (runtime.adapters.length !== 1 || raw.some(item => !item.bytes) ||
      JSON.stringify(raw.map(item => item.path)) !== JSON.stringify(expected.sort())) {
    throw new Error("a2-local-capture-inventory-mismatch");
  }
}

async function assess(candidateRoot, source, evidenceRoot, resultFile, reassess = false) {
  const execution = process.env.A2_AUTHORITY_IDENTITY ? hostedExecution() : null;
  if (!lstatSync(evidenceRoot).isDirectory()) throw new Error("a2-raw-directory-required");
  const raw = rawInventory(evidenceRoot);
  let original;
  if (reassess) {
    if (execution || !lstatSync(resultFile).isFile()) throw new Error("a2-local-original-required");
    original = readFileSync(resultFile);
    const report = JSON.parse(original);
    if (report.execution !== null || report.scope !== A2_SCOPE || report.candidate?.source !== source ||
        report.assessment?.accepted !== true || JSON.stringify(report.raw) !== JSON.stringify(raw)) {
      throw new Error("a2-local-original-mismatch");
    }
  }
  const candidate = verifyCaptureTooling(candidateRoot, source);
  const { assessA2CandidateEvidence } = await import("./candidate-assessment.mjs");
  let assessment = await assessA2CandidateEvidence({ repositoryRoot: candidateRoot, candidateSha: source,
    candidateTree: candidate.tree, evidenceRoot });
  if (!execution && assessment.accepted) {
    if (assessment.assessment.revision !== source) throw new Error("a2-local-assessor-source-mismatch");
    checkLocalCapture(evidenceRoot, raw, assessment.runtime);
    // Only filesystem locations are relative so a reviewer can relocate the
    // original checkout and raw files. All Git and scientific identities remain.
    assessment = { ...assessment, assessment: { ...assessment.assessment, repositoryRoot: "." },
      evidence: { ...assessment.evidence, root: "." },
      tilted: { ...assessment.tilted, inputs: { ...assessment.tilted.inputs,
        applicationCaptureDirectory: "tilted/final-historical",
        fixtureObservationPath: "fixtures/" + fixtures.get("tilted-response") } } };
  }
  const output = JSON.stringify({ candidate, scope: A2_SCOPE, execution, raw, assessment }, null, 2) + "\n";
  if (!reassess) writeFileSync(resultFile, output, { flag: "wx" });
  if (assessment.accepted !== true) throw new Error("a2-candidate-runtime-rejected");
  if (reassess && !original.equals(Buffer.from(output))) throw new Error("a2-local-reassessment-mismatch");
  const { browserVersions, adapters, executionBackends } = assessment.runtime;
  return { candidate, scope: A2_SCOPE, inventoryDigest: digest(JSON.stringify(raw)), assessmentDigest: digest(output),
    runtime: { browserVersions, adapters, executionBackends } };
}

function hostedExecution() {
  const { A2_AUTHORITY_IDENTITY, GITHUB_SHA, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = process.env;
  const authority = JSON.parse(A2_AUTHORITY_IDENTITY);
  const runId = Number(GITHUB_RUN_ID);
  const attempt = Number(GITHUB_RUN_ATTEMPT);
  if (process.env.GITHUB_REPOSITORY !== A2_REPOSITORY || process.env.GITHUB_EVENT_NAME !== "workflow_dispatch" ||
      process.env.GITHUB_REF !== "refs/heads/main" || authority.dispatchSha !== GITHUB_SHA ||
      authority.executionSha !== a2Git(authorityRoot, "rev-parse", "HEAD") ||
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

function receipt(candidateRoot, source, assessmentFile, out) {
  const { A2_RAW_ARTIFACT_ID, A2_RAW_ARTIFACT_DIGEST, A2_ASSESSMENT_ARTIFACT_ID,
    A2_ASSESSMENT_ARTIFACT_DIGEST, A2_HISTORICAL_REPLAY_REPORT } = process.env;
  const execution = hostedExecution();
  const historical = JSON.parse(readFileSync(A2_HISTORICAL_REPLAY_REPORT, "utf8"));
  if (historical.decision !== "A2_IMMUTABLE_HISTORICAL_REPLAY_PASS" ||
      historical.source !== A2_HISTORICAL_PROFILE.source || historical.tree !== A2_HISTORICAL_PROFILE.tree) {
    throw new Error("a2-receipt-historical-replay-unverified");
  }
  const candidate = checkSource(candidateRoot, source);
  const bytes = readFileSync(assessmentFile);
  const report = JSON.parse(bytes);
  if (JSON.stringify(report.execution) !== JSON.stringify(execution) ||
      JSON.stringify(report.candidate) !== JSON.stringify(candidate) || report.assessment?.accepted !== true ||
      report.scope !== A2_SCOPE) throw new Error("a2-final-assessment-mismatch");
  writeFileSync(join(out, "a2-receipt.json"), JSON.stringify({
    schemaVersion: 2, ...execution, scope: A2_SCOPE, decision: "A2_CURRENT_CANDIDATE_QUALIFIED", candidate, historical,
    raw: { ...retainedUpload(A2_RAW_ARTIFACT_ID, A2_RAW_ARTIFACT_DIGEST), inventoryDigest: digest(JSON.stringify(report.raw)) },
    assessment: { ...retainedUpload(A2_ASSESSMENT_ARTIFACT_ID, A2_ASSESSMENT_ARTIFACT_DIGEST), contentDigest: digest(bytes) },
  }, null, 2) + "\n");
}

try {
  const [command, candidateRoot, source, evidenceRoot, out] = process.argv.slice(2);
  if (!candidateRoot || !source) throw new Error("a2-candidate-root-and-source-required");
  if (command === "verify") console.log(JSON.stringify(verifyCaptureTooling(resolve(candidateRoot), source)));
  else if (command === "capture" && evidenceRoot && out) capture(resolve(candidateRoot), source, resolve(evidenceRoot), resolve(out));
  else if (command === "assess" && evidenceRoot && out) await assess(resolve(candidateRoot), source, resolve(evidenceRoot), resolve(out));
  else if (command === "reassess" && evidenceRoot && out) {
    console.log(JSON.stringify(await assess(resolve(candidateRoot), source, resolve(evidenceRoot), resolve(out), true)));
  } else if (command === "receipt" && evidenceRoot && out) await receipt(resolve(candidateRoot), source, resolve(evidenceRoot), resolve(out));
  else throw new Error("usage: candidate-execution.mjs verify|capture|assess|reassess|receipt <root> <source> [evidence] [output]");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
