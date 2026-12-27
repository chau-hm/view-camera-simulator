import { expectedSourcePins, verifySourcePins } from "./historical-source-pins.mjs";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { planMainSource } from "./historical-production-release.mjs";
import { HISTORICAL_EVIDENCE_MANIFEST } from "./historical-evidence-routing.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const allowed = new Set(["QUALIFIED", "QUALIFIED_WITH_LEGACY_ARCHIVAL"]);
const sha = /^[a-f0-9]{40}$/;
const digest = /^[a-f0-9]{64}$/;

const git = async (args, cwd = root, allowFailure = false) => {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (result.error) throw result.error;
  const response = { status: result.status ?? 1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
  if (!allowFailure && response.status !== 0) throw new Error(`git-${args[0]}-failed:${response.stderr.slice(-1000)}`);
  return allowFailure ? response : response.stdout;
};

// Release B's reviewed implementation and its transitive artifact helpers must
// be tracked at HEAD and unmodified before this CLI imports them. A future
// reviewed Release B policy update must explicitly update these identities.
export const RELEASE_B_BLOBS = Object.freeze({
  "scripts/release-artifact-preflight.mjs": "d7a3d1f52f56ade8cd4e0894a874d976cc3cf811",
  "scripts/release-artifact-transport.mjs": "c3059897df7b9fe7f5f8031ac0cb2d3b46af9d88",
  "scripts/extract-pages-artifact.py": "716bdcc4e0f5ee7d74dbe68faf702672b9919914",
  "scripts/pages-artifact.mjs": "2e5268c81b9ee0cc6ed9fe2b677b82aa1770667d",
});

// Compare orchestration to canonical main without embedding this file's own
// hash. Static Release B pins remain separate and require explicit review.
export const ORCHESTRATION_PATHS = Object.freeze([".github/workflows/release-preparation.yml", "scripts/release-preparation.mjs", "scripts/release-preparation-request.mjs", "scripts/release-pages-inspect.py", "scripts/release-candidate.mjs", "scripts/release-artifact-qualify.mjs", "scripts/historical-source-execution.mjs", "scripts/historical-source-pins.mjs", "scripts/historical-production-release.mjs", "scripts/historical-evidence-routing.mjs", "scripts/historical-evidence-manifest.json", "scripts/historical-qualification-baseline.mjs", "scripts/historical-qualification-baseline.json", "scripts/release-candidate-eligibility.mjs",
  "scripts/require-a2-qualification.mjs",
  "scripts/qualified-artifact-issuer.mjs", "scripts/mirror-shift-run-evidence.mjs",
  "scripts/mirror-shift-supplement.mjs", "scripts/rq1a-source-profile.mjs", "scripts/release-run-identity.mjs",
]);

// The dormant template acquires this exact workflow path only at reviewed activation.
const singleIssuerPaths = ["scripts/release-single.mjs", ".github/workflows/release-single.yml"];

export async function verifyReleaseBContract({ runGit = git, repositoryRoot = root, singleIssuer = false } = {}) {
  const origin = await runGit(["remote", "get-url", "origin"], repositoryRoot, true);
  if (origin.status !== 0 || !["https://github.com/chau-hm/view-camera-simulator.git", "git@github.com:chau-hm/view-camera-simulator.git"].includes(origin.stdout.trim())) throw new Error("release-orchestration-remote-mismatch");
  const remote = await runGit(["ls-remote", "--heads", "origin", "refs/heads/main"], repositoryRoot, true);
  const local = await runGit(["rev-parse", "--verify", "refs/remotes/origin/main^{commit}"], repositoryRoot, true);
  const refs = remote.stdout.trim().split(/\s+/);
  if (remote.status !== 0 || local.status !== 0 || !sha.test(refs[0] ?? "") || refs[1] !== "refs/heads/main" || local.stdout.trim() !== refs[0]) throw new Error("release-orchestration-main-stale");
  for (const [path, expected] of Object.entries(RELEASE_B_BLOBS)) {
    const onMain = await runGit(["rev-parse", "--verify", `refs/remotes/origin/main:${path}`], repositoryRoot, true);
    if (onMain.status !== 0 || onMain.stdout.trim() !== expected) throw new Error(`release-b-reviewed-contract-not-on-main:${path}`);
    const tracked = await runGit(["rev-parse", "--verify", `HEAD:${path}`], repositoryRoot, true);
    if (tracked.status !== 0 || tracked.stdout.trim() !== expected) throw new Error(`release-b-reviewed-contract-not-integrated:${path}`);
    const unchanged = await runGit(["diff", "--quiet", "HEAD", "--", path], repositoryRoot, true);
    if (unchanged.status !== 0) throw new Error(`release-b-reviewed-contract-modified:${path}`);
    const actual = await runGit(["hash-object", "--no-filters", "--", path], repositoryRoot, true);
    if (actual.status !== 0 || actual.stdout.trim() !== expected) throw new Error(`release-b-reviewed-contract-modified:${path}`);
  }
  for (const path of singleIssuer ? [...ORCHESTRATION_PATHS, ...singleIssuerPaths] : ORCHESTRATION_PATHS) {
    const onMain = await runGit(["rev-parse", "--verify", `refs/remotes/origin/main:${path}`], repositoryRoot, true);
    const tracked = await runGit(["rev-parse", "--verify", `HEAD:${path}`], repositoryRoot, true);
    const unchanged = await runGit(["diff", "--quiet", "HEAD", "--", path], repositoryRoot, true);
    const actual = await runGit(["hash-object", "--no-filters", "--", path], repositoryRoot, true);
    if (onMain.status !== 0 || tracked.status !== 0 || unchanged.status !== 0 || actual.status !== 0 || !sha.test(onMain.stdout.trim()) || onMain.stdout.trim() !== tracked.stdout.trim() || tracked.stdout.trim() !== actual.stdout.trim()) throw new Error(`release-orchestration-not-canonical:${path}`);
  }
}

/** Re-establishes preflight; injected functions are for controlled tests only. */
export async function qualifyCandidate(args, { preflight, planner = planMainSource, execute, runGit = git, repositoryRoot = root, pinInventory = expectedSourcePins, sourceEra, requireA2 } = {}) {
  if (!Array.isArray(args) || args.length !== 6 || !sha.test(args[0] ?? "") || !args.slice(1).every((v) => /^[1-9][0-9]{0,15}$/.test(v))) throw new Error("qualification-identifiers-invalid");
  if (typeof preflight !== "function") throw new Error("trusted-release-preflight-unavailable");
  const startedAt = Date.now();
  const before = Date.now();
  const candidate = await preflight(args);
  const preflightMs = Date.now() - before;
  const [source, ciId, ciAttempt, producerId, producerAttempt, artifactId] = args;
  if (candidate?.status !== "RELEASE_PREFLIGHT_VERIFIED" || candidate.qualification !== "RELEASE_QUALIFICATION_PENDING" || candidate.deployment !== "NOT_DEPLOYED" || candidate.repository !== "chau-hm/view-camera-simulator" || candidate.source !== source || !sha.test(candidate.tree ?? "") || !sha.test(candidate.main ?? "") || candidate.ci?.runId !== ciId || candidate.ci?.attempt !== Number(ciAttempt) || candidate.producer?.runId !== producerId || candidate.producer?.attempt !== Number(producerAttempt) || candidate.artifact?.id !== artifactId || !/^sha256:[a-f0-9]{64}$/.test(candidate.artifact?.transportDigest ?? "") || candidate.identity?.sourceCommit !== source || candidate.identity?.sourceTree !== candidate.tree || !digest.test(candidate.identity?.manifestSha256 ?? "") || !digest.test(candidate.identity?.contentDigest ?? "")) throw new Error("qualification-preflight-identity-mismatch");
  const planningStart = Date.now();
  const plan = await planner({ repository: candidate.repository, sourceSha: source, sourceTreeSha: candidate.tree, expectedMainSha: candidate.main }, { runGit, repositoryRoot });
  const planningMs = Date.now() - planningStart;
  if (!plan.planOnly || !allowed.has(plan.decision) || plan.fetchedMainSha !== candidate.main || plan.releaseProof?.promotedSourceSha !== source || plan.releaseProof?.sourceTreeSha !== candidate.tree || plan.qualificationCoverage?.unresolvedPaths?.length || plan.unsupported?.length) throw new Error("qualification-source-plan-unverified");
  // Load the enforcement caller only after Release B has authenticated orchestration.
  const gate = requireA2 ?? (await import("./require-a2-qualification.mjs")).requireA2;
  const a2Qualification = await gate({ repositoryRoot, source, tree: candidate.tree, ci: candidate.ci, release: true });
  const selected = a2Qualification?.decision === "A2_PRE_POLICY_RELEASE_SOURCE" ? a2Qualification
    : ["A2_CURRENT_CANDIDATE_QUALIFIED", "A2_EXISTING_QUALIFICATION_REUSABLE"].includes(a2Qualification?.decision)
      ? a2Qualification.candidate : null;
  if (selected?.source !== source || selected.tree !== candidate.tree) throw Error("qualification-a2-source-unverified");
  // The source-era runner loads the current browser policy. Keep it behind Release B.
  const { executeSourceValidators, sourceEraOwnership } = await import("./historical-source-execution.mjs");
  const sourceEraEvidence = await (sourceEra ?? sourceEraOwnership)(source, plan.qualificationCoverage, { repositoryRoot });
  const legacySource = sourceEraEvidence?.currentOnlyOwnerStatus === "NOT_APPLICABLE_TO_SOURCE_ERA";
  const supplementalSource = sourceEraEvidence?.currentOnlyOwnerStatus === "SUPPLEMENT_EXECUTED" && sourceEraEvidence.browserEvidence?.status === "MIRROR_SHIFT_SUPPLEMENT_EXECUTED" && sourceEraEvidence.browserEvidence.source === source && sourceEraEvidence.browserEvidence.tree === candidate.tree && sourceEraEvidence.browserEvidence.reflection === "EXECUTED" && sourceEraEvidence.browserEvidence.sharedGather === "EXECUTED";
  const reusedBrowser = ((sourceEraEvidence?.currentOnlyOwnerStatus === "SOURCE_RUN_EXECUTED" && sourceEraEvidence.browserEvidence?.status === "MIRROR_SHIFT_SOURCE_RUN_VERIFIED") || (sourceEraEvidence?.currentOnlyOwnerStatus === "SOURCE_RUN_AND_SUPPLEMENT" && sourceEraEvidence.browserEvidence?.status === "MIRROR_SHIFT_COMBINED_VERIFIED")) && sourceEraEvidence.browserEvidence.source === source && sourceEraEvidence.browserEvidence.tree === candidate.tree && sourceEraEvidence.browserEvidence.reflection === "EXECUTED" && sourceEraEvidence.browserEvidence.sharedGather === "EXECUTED" && /^[1-9][0-9]*$/.test(sourceEraEvidence.browserEvidence.runId ?? "") && Number.isSafeInteger(sourceEraEvidence.browserEvidence.attempt) && sourceEraEvidence.browserEvidence.attempt > 0;
  if (sourceEraEvidence?.status !== "SOURCE_ERA_ORDINARY_CI_VERIFIED" || (!legacySource && !supplementalSource && !reusedBrowser)) throw new Error("qualification-source-era-ordinary-ci-unverified");
  const evidence = await (execute ?? executeSourceValidators)({ sourceSha: source, sourceTreeSha: candidate.tree }, { repositoryRoot });
  const requiredFamilies = HISTORICAL_EVIDENCE_MANIFEST.families.filter(({ alwaysInOrdinaryCi }) => alwaysInOrdinaryCi !== true);
  const requiredValidators = requiredFamilies.flatMap((family) => family.commands.map((command) => `${family.id}:${command.name}`));
  if (requiredFamilies.some(({ id }) => id === "M7F") && requiredFamilies.some(({ id }) => id === "M7G")) requiredValidators.push("M7F:standalone versus M7G child replay equivalence");
  if (!evidence?.evidenceOnly || evidence.sourceSha !== source || evidence.sourceTreeSha !== candidate.tree || !sha.test(evidence.qualificationManifestBlob ?? "") || !Array.isArray(evidence.validators) || JSON.stringify(evidence.validators.map((v) => `${v.family}:${v.name}`)) !== JSON.stringify(requiredValidators) || evidence.validators.some((v) => v.exitCode !== 0 || v.signal || v.error) || !verifySourcePins(evidence.sourceFetches, pinInventory(source, requiredFamilies.map(({ id }) => id), repositoryRoot)) || evidence.missingArtifacts?.length || JSON.stringify(evidence.families) !== JSON.stringify(plan.families) || JSON.stringify(plan.families) !== JSON.stringify(requiredFamilies.map(({ id }) => id))) throw new Error("qualification-validator-evidence-mismatch");
  const refs = (await runGit(["ls-remote", "--heads", "origin", "refs/heads/main"], repositoryRoot)).trim().split(/\s+/);
  if (refs[0] !== candidate.main || refs[1] !== "refs/heads/main") throw new Error("qualification-main-moved");
  const ownershipCounts = (plan.qualificationCoverage.pathOwnership ?? []).reduce((counts, entry) => {
    counts[entry.classification] = (counts[entry.classification] ?? 0) + 1;
    return counts;
  }, {});
  return {
    schemaVersion: 1,
    status: "RELEASE_HISTORICALLY_QUALIFIED",
    historicalDecision: plan.decision,
    deploymentAuthorization: "NOT_GRANTED",
    deployment: "NOT_DEPLOYED",
    ordinaryCiEvidenceReused: true,
    historicalValidatorsReexecuted: true,
    ordinaryCiReruns: 0,
    pagesArtifactBuilds: 0,
    candidate,
    qualification: { mode: "exact-source", source, tree: candidate.tree, sourceEraOrdinaryCiEvidence: sourceEraEvidence, a2Qualification, ownershipCounts, changedPathCount: plan.changedPaths.length, baseline: plan.releaseProof.policyIdentity, qualificationManifestBlob: evidence.qualificationManifestBlob, executionSource: evidence.sourceSha, executionTree: evidence.sourceTreeSha, executionScopeSelector: evidence.scopeSelector, executionCleanup: evidence.cleanup, changedPaths: plan.changedPaths, coverage: { ...plan.qualificationCoverage, currentPolicyOwnershipIsPlanningOnly: true, exactMainWorkflowEvidenceReused: true }, families: plan.families, validators: evidence.validators, sourceFetches: evidence.sourceFetches, missingArtifacts: evidence.missingArtifacts },
    timings: { preflightMs, planningMs, baselineMs: plan.planningTimings?.baselineMs, routingMs: plan.planningTimings?.routingMs, checkoutMs: evidence.checkoutMs, dependencyInstallMs: evidence.installMs, validatorsMs: evidence.executionMs, totalMs: Date.now() - startedAt },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (resolve(process.cwd()) !== root) throw new Error("qualification-must-run-from-repository-root");
    // This fixed local import is deliberately fail-closed until Release B lands.
    await verifyReleaseBContract();
    const { runPreflight } = await import(/* @vite-ignore */ new URL("./release-artifact-preflight.mjs", import.meta.url).href);
    const result = await qualifyCandidate(process.argv.slice(2), { preflight: runPreflight });
    console.log(JSON.stringify(result, null, 2));
    console.error(`Historical qualification ${result.historicalDecision}; deployment authorization not granted.`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.log(JSON.stringify({ schemaVersion: 1, status: "RELEASE_QUALIFICATION_FAILED", deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED", reason }));
    console.error(`Release qualification failed: ${reason}`);
    process.exitCode = 1;
  }
}
