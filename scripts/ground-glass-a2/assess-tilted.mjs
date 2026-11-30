import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { evaluatePixelProvenance } from "../ground-glass-a1/pixel-provenance.mjs";
import { A2_TILTED_WITNESS_SELECTION, evaluateTiltedReferencePair } from "./tilted-reference.mjs";

const CAPTURE_SOURCE = "7fcc33b5240ec948e379c60af12cdda34060d45d";
const TAGS = Object.freeze({
  stress: Object.freeze({ legacy: "tilted-stress-legacy", extended: "tilted-stress-extended" }),
  calibrated: Object.freeze({ legacy: "tilted-calibrated-legacy", extended: "tilted-calibrated-extended" }),
});
const A1_PRODUCER_PATHS = Object.freeze({
  "capture.mjs": "scripts/ground-glass-a1/capture.mjs",
  "assess.mjs": "scripts/ground-glass-a1/assess.mjs",
  "source-injection.mjs": "scripts/ground-glass-a1/source-injection.mjs",
  "rtt-tap.txt": "scripts/ground-glass-a1/rtt-tap.txt",
  "pixel-provenance.mjs": "scripts/ground-glass-a1/pixel-provenance.mjs",
});
const A2_PRODUCER_PATHS = Object.freeze({
  "capture-tilted.mjs": "scripts/ground-glass-a2/capture-tilted.mjs",
  "instrumentation.mjs": "scripts/ground-glass-a2/instrumentation.mjs",
  "precision-observer.mjs": "scripts/ground-glass-a2/precision-observer.mjs",
});
const CAPTURE_RELEVANT_PATHS = Object.freeze([
  ...Object.values(A1_PRODUCER_PATHS),
  "scripts/ground-glass-a2/capture-tilted.mjs",
  "scripts/ground-glass-a2/capture.mjs",
  "scripts/ground-glass-a2/instrumentation.mjs",
  "scripts/ground-glass-a2/precision-observer.mjs",
  "scripts/ground-glass-a2/witnesses.mjs",
  "src/render/GroundGlassRTT.tsx",
  "src/render/groundGlassDofShaders.ts",
  "src/render/groundGlassDofShaderSources.ts",
  "src/render/groundGlassDofRenderState.ts",
  "src/render/groundGlassShaderBindings.ts",
  "src/render/groundGlassFrameRequest.ts",
  "src/render/groundGlassSceneProfiles.ts",
  "src/render/sceneSubjectRegistry.tsx",
  "src/scenes/presentation/architectureForeground.ts",
  "src/scenes/architectureForegroundGeometry.ts",
  "src/scenes/architectureForegroundMaterialVariation.ts",
  "src/scenes/definitions/architecture-foreground.ts",
  "src/core/optics/calculateImageDistance.ts",
  "src/core/optics/computePhysicalBlurFootprint.ts",
  "src/core/optics/deriveOpticsState.ts",
  "src/core/optics/calculateLensPlane.ts",
  "src/core/optics/calculateFiniteFocusFilmPlane.ts",
  "src/core/optics/physicalSharpness.ts",
  "src/types/optics.ts",
  "src/tests/e2e/helpers/groundGlassA1Frame.ts",
  "package.json",
  "package-lock.json",
  "vite.config.ts",
  "playwright.config.ts",
  "vitest.config.ts",
]);
const ROLE_NAMES = Object.freeze(["commonNear", "commonFar", "recovered"]);

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const addIssue = (issues, message) => { if (!issues.includes(message)) issues.push(message); };
const read = (root, file) => readFileSync(join(root, file));
const readJson = (root, file) => JSON.parse(read(root, file));

const assertDigestMap = (actual, expectedPaths, source, label, issues) => {
  const keys = Object.keys(actual ?? {}).sort();
  const expectedKeys = Object.keys(expectedPaths).sort();
  if (keys.join("\0") !== expectedKeys.join("\0")) {
    addIssue(issues, `${label}:producer-identity-set-mismatch`);
    return;
  }
  for (const [name, path] of Object.entries(expectedPaths)) {
    const recorded = actual[name];
    if (typeof recorded !== "string" || !/^[a-f0-9]{64}$/.test(recorded)) {
      addIssue(issues, `${label}:invalid-producer-digest:${name}`);
      continue;
    }
    try {
      const sourceBytes = execFileSync("git", ["show", `${source}:${path}`], { maxBuffer: 8 * 1024 * 1024 });
      if (digest(sourceBytes) !== recorded) addIssue(issues, `${label}:capture-time-producer-mismatch:${name}`);
      const currentBytes = readFileSync(resolve(path));
      if (digest(currentBytes) !== recorded) addIssue(issues, `${label}:current-producer-mismatch:${name}`);
    } catch {
      addIssue(issues, `${label}:unavailable-producer-source:${name}`);
    }
  }
};

const verifyCaptureSource = (observation, tag, issues) => {
  const source = observation?.source;
  if (source !== CAPTURE_SOURCE || !/^[a-f0-9]{40}$/.test(source ?? "")) {
    addIssue(issues, `${tag}:unexpected-capture-source`);
    return { source: source ?? null, equivalent: false };
  }
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", source, "HEAD"]);
  } catch {
    addIssue(issues, `${tag}:capture-source-is-not-an-ancestor`);
    return { source, equivalent: false };
  }
  assertDigestMap(observation.producerDigests, A1_PRODUCER_PATHS, source, `${tag}:a1`, issues);
  assertDigestMap(observation.a2ProducerDigests, A2_PRODUCER_PATHS, source, `${tag}:a2`, issues);
  try {
    const renderer = execFileSync("git", ["show", `${source}:src/render/GroundGlassRTT.tsx`], { maxBuffer: 8 * 1024 * 1024 });
    if (digest(renderer) !== observation.a2CaptureRendererSha ||
        digest(readFileSync("src/render/GroundGlassRTT.tsx")) !== observation.a2CaptureRendererSha) {
      addIssue(issues, `${tag}:renderer-source-mismatch`);
    }
  } catch {
    addIssue(issues, `${tag}:renderer-source-unavailable`);
  }
  try {
    execFileSync("git", ["diff", "--quiet", source, "HEAD", "--", ...CAPTURE_RELEVANT_PATHS]);
    execFileSync("git", ["diff", "--quiet", "HEAD", "--", ...CAPTURE_RELEVANT_PATHS]);
  } catch {
    addIssue(issues, `${tag}:capture-relevant-source-changed-since-capture`);
  }
  if (observation.trackedSourceClean !== true) addIssue(issues, `${tag}:capture-worktree-was-not-clean`);
  return { source, equivalent: !issues.some((issue) => issue.startsWith(`${tag}:`)) };
};

const verifyPixelProvenance = (observation, root, tag, issues) => {
  for (const mode of ["raw", "final"]) {
    try {
      const source = read(root, `${tag}-${mode}.rgba`);
      const sample = read(root, `${tag}-${mode}32.rgba`);
      const errors = evaluatePixelProvenance(source, sample, observation.pixelProvenance?.[mode], observation.frameId);
      for (const error of errors) addIssue(issues, `${tag}:${mode}-pixel-provenance:${error}`);
    } catch {
      addIssue(issues, `${tag}:${mode}-pixel-provenance-missing`);
    }
  }
};

const loadFrame = (root, tag, issues) => {
  try {
    const observation = readJson(root, `${tag}.json`);
    const source = verifyCaptureSource(observation, tag, issues);
    verifyPixelProvenance(observation, root, tag, issues);
    if (observation.tag !== tag || observation.a2Policy !== (tag.endsWith("-extended") ? "extended" : "legacy")) {
      addIssue(issues, `${tag}:tag-or-policy-mismatch`);
    }
    const witnessOutput = execFileSync(process.execPath,
      [resolve("scripts/ground-glass-a2/witnesses.mjs"), root, tag], { encoding: "utf8", maxBuffer: 128 * 1024 * 1024 });
    const survey = JSON.parse(witnessOutput);
    if (survey.rows?.length !== A2_TILTED_WITNESS_SELECTION.survey.width * A2_TILTED_WITNESS_SELECTION.survey.height) {
      addIssue(issues, `${tag}:survey-cell-count-mismatch`);
    }
    return { observation, survey, source };
  } catch (error) {
    addIssue(issues, `${tag}:capture-load-failed:${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
};

const cellFor = (frame, role, state) => {
  const coordinate = A2_TILTED_WITNESS_SELECTION.states[state][role];
  return frame?.survey?.rows?.[coordinate.row * 80 + coordinate.col] ?? null;
};

const verifyMatchedPair = (legacy, extended, state, issues) => {
  if (!legacy || !extended) return;
  const left = legacy.observation, right = extended.observation;
  if (left.request?.requestId === right.request?.requestId) addIssue(issues, `${state}:legacy-and-extended-share-request-identity`);
  if (left.nearM !== right.nearM || !(right.farM > left.farM)) addIssue(issues, `${state}:actual-policy-clips-are-not-a-matched-legacy-extended-pair`);
  if (left.browser !== right.browser || left.adapter !== right.adapter || JSON.stringify(left.viewport) !== JSON.stringify(right.viewport) ||
      left.width !== right.width || left.height !== right.height || left.profile?.devicePixelRatio !== right.profile?.devicePixelRatio) {
    addIssue(issues, `${state}:browser-adapter-viewport-or-dpr-mismatch`);
  }
  if (JSON.stringify(left.cameraState) !== JSON.stringify(right.cameraState) ||
      JSON.stringify(left.pose) !== JSON.stringify(right.pose) ||
      JSON.stringify(left.preparation?.lens) !== JSON.stringify(right.preparation?.lens) ||
      JSON.stringify(left.preparation?.film) !== JSON.stringify(right.preparation?.film) ||
      JSON.stringify(left.preparation?.optics) !== JSON.stringify(right.preparation?.optics)) {
    addIssue(issues, `${state}:canonical-optical-or-camera-state-changed-with-policy`);
  }
  const leftProjection = left.projection, rightProjection = right.projection;
  if (!Array.isArray(leftProjection) || !Array.isArray(rightProjection) || leftProjection.length !== 16 || rightProjection.length !== 16) {
    addIssue(issues, `${state}:missing-policy-projection-matrices`);
  } else if (leftProjection.some((value, index) => index !== 10 && index !== 14 && Math.abs(value - rightProjection[index]) > 1e-10)) {
    addIssue(issues, `${state}:projection-changed-outside-the-clip-depth-terms`);
  }
};

/** Re-evaluate the four captured tilt frames and the geometry-only selected matched witnesses. */
export const evaluateTiltedQualification = (root) => {
  const issues = [];
  const frames = {};
  const sourceEvidence = {};
  for (const [state, policies] of Object.entries(TAGS)) {
    for (const policy of ["legacy", "extended"]) {
      const tag = policies[policy];
      const frame = loadFrame(root, tag, issues);
      if (frame) {
        frames[tag] = frame;
        sourceEvidence[tag] = frame.source;
      }
    }
    verifyMatchedPair(frames[policies.legacy], frames[policies.extended], state, issues);
  }

  const results = {};
  const signs = [];
  const orientationWitnesses = [];
  for (const [state, policies] of Object.entries(TAGS)) {
    const legacy = frames[policies.legacy], extended = frames[policies.extended];
    if (!legacy || !extended) continue;
    for (const role of ROLE_NAMES) {
      const result = evaluateTiltedReferencePair({
        legacy: { observation: legacy.observation, cell: cellFor(legacy, role, state) },
        extended: { observation: extended.observation, cell: cellFor(extended, role, state) },
        role,
      });
      results[`${state}:${role}`] = result;
      if (!result.accepted) addIssue(issues, `${state}:${role}:optical-pair-unqualified`);
      for (const policy of ["legacy", "extended"]) {
        const decision = result[policy];
        if (decision?.accepted) {
          signs.push(decision.propagatedGeometryOptics?.sign);
          if (decision.acceptance?.orientationResolved) orientationWitnesses.push(`${state}:${policy}:${role}`);
        }
      }
    }
  }
  if (!signs.includes("foreground-negative")) addIssue(issues, "no-selected-witness-has-a-resolved-foreground-negative-sign");
  if (!signs.includes("background-positive")) addIssue(issues, "no-selected-witness-has-a-resolved-background-positive-sign");
  return {
    schema: "a2-tilted-optical-qualification/v1",
    accepted: issues.length === 0 && Object.keys(results).length === 6 && Object.values(results).every((result) => result.accepted),
    issues,
    captureSource: CAPTURE_SOURCE,
    sourceEvidence,
    selection: A2_TILTED_WITNESS_SELECTION,
    witnessResults: results,
    signWitnesses: signs,
    orientationQualifiedWitnesses: orientationWitnesses,
    limitations: [
      "Two declared Architecture + Foreground f/11 tilt states only.",
      "Selected interior pixels and the actual per-frame WebGL2 clip intervals only.",
      "Does not qualify arbitrary tilted configurations, movement extrema, native WebGPU, or the full compatibility matrix.",
    ],
  };
};

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [root] = process.argv.slice(2);
  if (!root) throw new Error("Usage: node scripts/ground-glass-a2/assess-tilted.mjs <capture-directory>");
  const result = evaluateTiltedQualification(resolve(root));
  console.log(JSON.stringify(result, null, 2));
  if (!result.accepted) process.exitCode = 1;
}
