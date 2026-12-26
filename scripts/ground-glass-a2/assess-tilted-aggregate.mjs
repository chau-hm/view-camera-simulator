import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  A2_TILTED_CAPTURE_SOURCE_PINS,
  evaluateTiltedQualification,
} from "./assess-tilted.mjs";
import { evaluateA2GroundGlassTiltedResponseObservation } from "./tilted-response-assessment.ts";

const APPLICATION_SOURCE_TAGS = Object.freeze([
  "tilted-calibrated-legacy",
  "tilted-calibrated-extended",
  "tilted-stress-legacy",
  "tilted-stress-extended",
]);
const WITNESS_PAIRS = Object.freeze([
  "calibrated:commonNear", "calibrated:commonFar", "calibrated:recovered",
  "stress:commonNear", "stress:commonFar", "stress:recovered",
]);
const OPTICAL_FAULT_REASON = "local-response-outside-independent-source-row-contract";
const PHYSICAL_FOOTPRINT_REASONS = Object.freeze([
  "major-radius-outside-independent-1-32-pixel-limit",
  "minor-radius-outside-independent-1-32-pixel-limit",
]);

const isRecord = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const addIssue = (issues, issue) => { if (!issues.includes(issue)) issues.push(issue); };
const values = (value) => isRecord(value) ? Object.values(value) : [];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

const qualifyApplicationAssessment = (application, candidateContext = {}) => {
  const issues = [];
  if (!isRecord(application) || application.accepted !== true) {
    addIssue(issues, "application:tilted-reference-assessment-not-qualified");
  }
  if (!isRecord(application)) return { accepted: false, issues, summary: null };
  if (!Array.isArray(application.issues) || application.issues.length !== 0) {
    addIssue(issues, "application:assessment-report-has-missing-or-failing-issues");
  }

  const acceptedSourceProfiles = new Map([
    [A2_TILTED_CAPTURE_SOURCE_PINS.finalIntegrationRecapture, "final-integration-clean-recapture"],
    [A2_TILTED_CAPTURE_SOURCE_PINS.postMainRecapture, "post-main-clean-recapture"],
  ]);
  if (typeof candidateContext.candidateSha === "string") {
    acceptedSourceProfiles.set(candidateContext.candidateSha, "current-candidate");
  }
  if (acceptedSourceProfiles.get(application.captureSource) !== application.captureSourceProfile ||
      !acceptedSourceProfiles.has(application.captureSource)) {
    addIssue(issues, "application:final-clean-recapture-source-not-qualified");
  }
  const sourceEvidence = application.sourceEvidence;
  const sources = APPLICATION_SOURCE_TAGS.map((tag) => isRecord(sourceEvidence) ? sourceEvidence[tag] : null);
  if (!isRecord(sourceEvidence) || Object.keys(sourceEvidence).length !== APPLICATION_SOURCE_TAGS.length ||
      sources.some((item) => !isRecord(item) || item.equivalent !== true || item.source !== application.captureSource)) {
    addIssue(issues, "application:four-capture-source-identities-not-equivalent");
  }

  const witnessResults = application.witnessResults;
  if (!isRecord(witnessResults) || Object.keys(witnessResults).length !== WITNESS_PAIRS.length ||
      WITNESS_PAIRS.some((key) => !isRecord(witnessResults[key]) || witnessResults[key].accepted !== true)) {
    addIssue(issues, "application:six-tilted-witness-pairs-not-qualified");
  }
  if (!Array.isArray(application.signWitnesses) ||
      !application.signWitnesses.includes("foreground-negative") || !application.signWitnesses.includes("background-positive")) {
    addIssue(issues, "application:required-foreground-and-background-signs-not-qualified");
  }

  const visibility = application.visibility;
  for (const state of ["calibrated", "stress"]) {
    const ledger = isRecord(visibility) ? visibility[state] : null;
    const preservedCount = isRecord(ledger) ? values(ledger.preservedByKind).reduce((sum, count) => sum + (Number.isInteger(count) && count >= 0 ? count : 0), 0) : 0;
    const recovered = isRecord(ledger) ? ledger.newlyVisibleByKind : null;
    if (typeof candidateContext.candidateSha === "string" &&
        (ledger?.profile !== "a2-swiftshader-visibility/v1" || !Array.isArray(ledger.explained) ||
         !Array.isArray(ledger.unexplained) || ledger.unexplained.length !== 0)) {
      addIssue(issues, `application:${state}-missing-raster-correspondence`);
    }
    if (!isRecord(ledger) || ledger.sampleCount !== 5120 || ledger.openSamples <= 0 || preservedCount <= 0 ||
        !isRecord(recovered) || !Number.isInteger(recovered.architecture) || recovered.architecture <= 0 ||
        !Number.isInteger(recovered["added-ground"]) || recovered["added-ground"] <= 0 ||
        ledger.unexpectedFirstHitChanges !== 0) {
      addIssue(issues, `application:${state}-full-visibility-ledger-not-qualified`);
    }
  }

  const summary = {
    accepted: application.accepted === true && issues.length === 0,
    issues: [...(Array.isArray(application.issues) ? application.issues : [])],
    captureSource: application.captureSource ?? null,
    captureSourceProfile: application.captureSourceProfile ?? null,
    sourceEvidence: isRecord(sourceEvidence)
      ? Object.fromEntries(APPLICATION_SOURCE_TAGS.map((tag) => [tag, sourceEvidence[tag] ?? null]))
      : null,
    witnessPairs: isRecord(witnessResults)
      ? Object.fromEntries(WITNESS_PAIRS.map((key) => [key, witnessResults[key]?.accepted === true]))
      : null,
    visibility: isRecord(visibility)
      ? Object.fromEntries(["calibrated", "stress"].map((state) => [state, visibility[state] ?? null]))
      : null,
  };
  if (Array.isArray(application.issues)) {
    for (const issue of application.issues) addIssue(issues, `application-assessment:${issue}`);
  }
  summary.accepted = application.accepted === true && issues.length === 0;
  return { accepted: summary.accepted, issues, summary };
};

const qualifyFixtureAssessment = (fixture, candidateContext = {}) => {
  const issues = [];
  if (!isRecord(fixture) || fixture.accepted !== true) {
    addIssue(issues, "fixture:controlled-tilted-response-assessment-not-qualified");
  }
  if (!isRecord(fixture)) return { accepted: false, issues, summary: null };
  if (!Array.isArray(fixture.issues) || fixture.issues.length !== 0) {
    addIssue(issues, "fixture:assessment-report-has-missing-or-failing-issues");
  }
  if (!isRecord(fixture.producer) || fixture.producer.accepted !== true ||
      typeof fixture.producer.sourceCommit !== "string" || !/^[a-f0-9]{40}$/.test(fixture.producer.sourceCommit) ||
      typeof fixture.producer.currentHead !== "string" || !/^[a-f0-9]{40}$/.test(fixture.producer.currentHead) ||
      !Array.isArray(fixture.producer.issues) || fixture.producer.issues.length !== 0) {
    addIssue(issues, "fixture:capture-source-producer-verification-not-qualified");
  }
  if (typeof candidateContext.candidateSha === "string" &&
      (fixture.producer?.sourceCommit !== candidateContext.candidateSha || fixture.producer?.currentHead !== candidateContext.candidateSha)) {
    addIssue(issues, "fixture:candidate-source-identity-mismatch");
  }

  const policySummary = {};
  if (!isRecord(fixture.policies) || Object.keys(fixture.policies).length !== 2 ||
      !["legacy", "extended"].every((name) => Object.hasOwn(fixture.policies, name))) {
    addIssue(issues, "fixture:legacy-extended-policy-set-incomplete-or-contradictory");
  }
  for (const policyName of ["legacy", "extended"]) {
    const policy = isRecord(fixture.policies) ? fixture.policies[policyName] : null;
    const variants = isRecord(policy) ? policy.variants : null;
    if (!isRecord(policy) || policy.accepted !== true || !Array.isArray(policy.issues) || policy.issues.length !== 0 ||
        !isRecord(variants) || Object.keys(variants).length !== 4 ||
        !["candidate", "excessiveBlur", "zeroBlur", "restored"].every((name) => Object.hasOwn(variants, name))) {
      addIssue(issues, `fixture:${policyName}-policy-not-qualified`);
      policySummary[policyName] = null;
      continue;
    }

    const candidate = variants.candidate;
    const excessive = variants.excessiveBlur;
    const zeroBlur = variants.zeroBlur;
    const restored = variants.restored;
    if (!isRecord(candidate) || candidate.accepted !== true || !Array.isArray(candidate.issues) || candidate.issues.length !== 0) {
      addIssue(issues, `fixture:${policyName}-production-candidate-not-qualified`);
    }
    if (!isRecord(excessive) || excessive.accepted !== false || !Array.isArray(excessive.issues) ||
        !PHYSICAL_FOOTPRINT_REASONS.some((reason) => excessive.issues.includes(reason)) ||
        !excessive.issues.includes(OPTICAL_FAULT_REASON)) {
      addIssue(issues, `fixture:${policyName}-excessive-footprint-fault-not-rejected-for-physical-and-local-response`);
    }
    if (!isRecord(zeroBlur) || zeroBlur.accepted !== false || !Array.isArray(zeroBlur.issues) ||
        !zeroBlur.issues.includes(OPTICAL_FAULT_REASON)) {
      addIssue(issues, `fixture:${policyName}-zero-blur-fault-not-rejected-for-local-response`);
    }
    if (!isRecord(restored) || restored.accepted !== true || !Array.isArray(restored.issues) || restored.issues.length !== 0) {
      addIssue(issues, `fixture:${policyName}-restored-production-not-qualified`);
    }
    const reference = policy.reference;
    if (!isRecord(reference) || !Number.isFinite(reference.signedCoCDiameterMm) || reference.signedCoCDiameterMm <= 0 ||
        !Number.isFinite(reference.majorRadiusMm) || reference.majorRadiusMm <= 0 ||
        !Number.isFinite(reference.minorRadiusMm) || reference.minorRadiusMm <= 0 ||
        !Number.isFinite(reference.localContrastRatio) || reference.localContrastRatio <= 0 || reference.localContrastRatio >= 1 ||
        !Number.isFinite(reference.localContrastRatioAllowance) || reference.localContrastRatioAllowance <= 0) {
      addIssue(issues, `fixture:${policyName}-independent-optical-response-reference-invalid`);
    }
    const responseFields = (variant) => isRecord(variant) &&
      Number.isFinite(variant.signedCoCDiameterMm) && Number.isFinite(variant.majorRadiusMm) && variant.majorRadiusMm > 0 &&
      Number.isFinite(variant.minorRadiusMm) && variant.minorRadiusMm > 0 && variant.majorRadiusMm >= variant.minorRadiusMm &&
      Number.isFinite(variant.localContrastRatio) && variant.localContrastRatio > 0 && variant.localContrastRatio < 1;
    if (!responseFields(candidate) || !responseFields(restored) ||
        candidate.localContrastRatio !== restored.localContrastRatio ||
        candidate.signedCoCDiameterMm !== restored.signedCoCDiameterMm ||
        candidate.majorRadiusMm !== restored.majorRadiusMm || candidate.minorRadiusMm !== restored.minorRadiusMm ||
        !Number.isFinite(reference?.localContrastRatio) || !Number.isFinite(reference?.localContrastRatioAllowance) ||
        Math.abs(candidate.localContrastRatio - reference.localContrastRatio) > reference.localContrastRatioAllowance) {
      addIssue(issues, `fixture:${policyName}-candidate-restored-response-invalid-or-mismatched`);
    }
    policySummary[policyName] = {
      accepted: policy.accepted === true,
      issues: Array.isArray(policy.issues) ? [...policy.issues] : [],
      variants: Object.fromEntries(["candidate", "excessiveBlur", "zeroBlur", "restored"].map((name) => {
        const variant = variants[name];
        return [name, isRecord(variant) ? {
          accepted: variant.accepted === true,
          issues: Array.isArray(variant.issues) ? [...variant.issues] : [],
          signedCoCDiameterMm: variant.signedCoCDiameterMm ?? null,
          majorRadiusMm: variant.majorRadiusMm ?? null,
          minorRadiusMm: variant.minorRadiusMm ?? null,
          localContrastRatio: variant.localContrastRatio ?? null,
        } : null];
      })),
      candidateRestoredBuffersEqual: policy.accepted === true &&
        !policy.issues.includes("restored-buffers-differ-from-production-candidate"),
      reference: policy.reference ?? null,
    };
  }
  for (const issue of Array.isArray(fixture.issues) ? fixture.issues : []) {
    addIssue(issues, `fixture-assessment:${issue}`);
  }
  const summary = {
    accepted: fixture.accepted === true && issues.length === 0,
    issues: Array.isArray(fixture.issues) ? [...fixture.issues] : [],
    producer: isRecord(fixture.producer) ? {
      accepted: fixture.producer.accepted === true,
      sourceCommit: fixture.producer.sourceCommit ?? null,
      currentHead: fixture.producer.currentHead ?? null,
      issues: Array.isArray(fixture.producer.issues) ? [...fixture.producer.issues] : [],
    } : null,
    policies: policySummary,
  };
  summary.accepted = fixture.accepted === true && issues.length === 0;
  return { accepted: summary.accepted, issues, summary };
};

/** Derive a combined result only from the two executable assessment return values. */
export const deriveA2TiltedAggregate = (application, fixture, candidateContext = {}) => {
  const app = qualifyApplicationAssessment(application, candidateContext);
  const fixtureResult = qualifyFixtureAssessment(fixture, candidateContext);
  const issues = [...app.issues, ...fixtureResult.issues];
  return Object.freeze({
    schema: "a2-tilted-optical-aggregate/v1",
    accepted: app.accepted && fixtureResult.accepted && issues.length === 0,
    issues: Object.freeze(issues),
    application: Object.freeze(app.summary),
    controlledResponse: Object.freeze(fixtureResult.summary),
  });
};

/** Re-evaluate raw current application and fixture evidence; a stored decision object is ignored. */
export const evaluateA2TiltedAggregate = (applicationCaptureDirectory, fixtureObservationPath, candidateContext = {}) => {
  const appRoot = resolve(applicationCaptureDirectory);
  const fixturePath = resolve(fixtureObservationPath);
  const application = evaluateTiltedQualification(appRoot, candidateContext);
  let observation = null;
  let fixtureObservationSha256 = null;
  let evaluatedObservationSha256 = null;
  let cachedDecisionIgnored = false;
  const inputIssues = [];
  try {
    const bytes = readFileSync(fixturePath);
    fixtureObservationSha256 = sha256(bytes);
    const input = JSON.parse(bytes.toString("utf8"));
    if (isRecord(input) && Object.hasOwn(input, "decision")) cachedDecisionIgnored = true;
    observation = isRecord(input) && isRecord(input.observation) ? input.observation : input;
    evaluatedObservationSha256 = sha256(Buffer.from(JSON.stringify(observation)));
  } catch (error) {
    inputIssues.push(`fixture:observation-file-unavailable-or-invalid:${error instanceof Error ? error.message : String(error)}`);
  }
  // The pinned fixture evaluator resolves Git operands against its cwd.
  // Its module and all imports already belong to this authority checkout.
  // Only this synchronous Git/source verification sees the candidate cwd.
  let fixture;
  const assessorCwd = process.cwd();
  try {
    if (candidateContext.repositoryRoot) process.chdir(resolve(candidateContext.repositoryRoot));
    fixture = evaluateA2GroundGlassTiltedResponseObservation(observation);
  } finally {
    process.chdir(assessorCwd);
  }
  const derived = deriveA2TiltedAggregate(application, fixture, candidateContext);
  const issues = [...inputIssues, ...derived.issues];
  return Object.freeze({
    ...derived,
    accepted: derived.accepted && inputIssues.length === 0,
    issues: Object.freeze(issues),
    inputs: Object.freeze({
      applicationCaptureDirectory: appRoot,
      fixtureObservationPath: fixturePath,
      fixtureObservationSha256,
      evaluatedObservationSha256,
      cachedDecisionIgnored,
    }),
  });
};

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [applicationCaptureDirectory, fixtureObservationPath] = process.argv.slice(2);
  if (!applicationCaptureDirectory || !fixtureObservationPath) {
    throw new Error("Usage: node --experimental-strip-types scripts/ground-glass-a2/assess-tilted-aggregate.mjs <application-capture-directory> <fixture-observation.json>");
  }
  const result = evaluateA2TiltedAggregate(applicationCaptureDirectory, fixtureObservationPath);
  console.log(JSON.stringify(result, null, 2));
  if (!result.accepted) process.exitCode = 1;
}
