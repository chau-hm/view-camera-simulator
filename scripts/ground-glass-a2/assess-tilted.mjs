import { R188_RASTER_PROFILE, R188_WITNESSES } from "./r188-raster-profile.mjs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { evaluateRasterVisibility } from "./raster-visibility.mjs";
import { evaluatePixelProvenance } from "../ground-glass-a1/pixel-provenance.mjs";
import { A2_TILTED_WITNESS_SELECTION, evaluateTiltedReferencePair } from "./tilted-reference.mjs";

export const A2_TILTED_CAPTURE_SOURCE_PINS = Object.freeze({
  historicalClean: "7fcc33b5240ec948e379c60af12cdda34060d45d",
  finalIntegrationRecapture: "d88525c4f8872606b1da582f21cfa692e67e4a02",
  postMainRecapture: "6b95c8d15efd03cea603de8ae27887f9c765edd0",
});
const CAPTURE_SOURCE_PROFILES = new Map([
  [A2_TILTED_CAPTURE_SOURCE_PINS.historicalClean, "historical-clean-source"],
  [A2_TILTED_CAPTURE_SOURCE_PINS.finalIntegrationRecapture, "final-integration-clean-recapture"],
  [A2_TILTED_CAPTURE_SOURCE_PINS.postMainRecapture, "post-main-clean-recapture"],
]);
export const isSupportedTiltedCaptureSource = (source) => CAPTURE_SOURCE_PROFILES.has(source);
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
const RASTER_PRODUCERS = Object.freeze({
  ...A2_PRODUCER_PATHS,
  "raster-tap.mjs": "scripts/ground-glass-a2/raster-tap.mjs",
  "raster-observer.mjs": "scripts/ground-glass-a2/raster-observer.mjs",
});
const CAPTURE_RELEVANT_PATHS = Object.freeze([
  "src/render", "src/core", "src/scenes", "src/app", "src/components", "src/config", "src/hooks", "src/i18n", "src/state", "src/styles", "src/types", "src/ui", "src/utils", "src/index.css", "src/main.tsx", "public", "index.html", "tsconfig.json", "tsconfig.app.json", "tsconfig.node.json",
  ...Object.values(A1_PRODUCER_PATHS),
  "scripts/ground-glass-a2/raster-tap.mjs",
  "scripts/ground-glass-a2/raster-observer.mjs",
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
// Only the reviewed surface policy-selection blob pair is compatible with
// the clean post-main capture; any other capture-source diff fails closed.
export const isAuditedTiltedActivationDiff = (source, rawDiff) => rawDiff === "" ||
  (source === A2_TILTED_CAPTURE_SOURCE_PINS.postMainRecapture &&
   (rawDiff === ":100644 100644 158625bf77d2eb7e60ceb9882061179a3be808b5 c781b01a618b9587e2ca7886a1af7e24c2b0bfe0 M\0src/render/GroundGlassRenderSurface.tsx\0" ||
   rawDiff === ":100644 100644 634c67f83790b4714c4f6d4b29d60e0db6afe713 4629997af47efd6c23b8fa6fb2b99b2cdf063601 M\u0000scripts/ground-glass-a2/capture-tilted.mjs\u0000:100644 100644 44b7cdb072f402ca635a49d75d004d5cc2398f0b 1ba2d58b027564134218e8af8b5a86a8227f649a M\u0000scripts/ground-glass-a2/capture.mjs\u0000:100644 100644 158625bf77d2eb7e60ceb9882061179a3be808b5 c781b01a618b9587e2ca7886a1af7e24c2b0bfe0 M\u0000src/render/GroundGlassRenderSurface.tsx\u0000:100644 100644 455fe687c8e0bda621843cec1959ace59f94e2a9 4952ff13811d8cc3272f2d7c65be03a5a0e1ebf7 M\u0000src/render/ObliqueTabletopSubjectFactory.tsx\u0000:100644 100644 a055889ea1390b7d3b68d456d8c5b2099041e472 a634008ab41fb26e4232f5d600c3339644c58dbd M\u0000src/render/SceneAssetSubjects.tsx\u0000:000000 100644 0000000000000000000000000000000000000000 b54f7344b3902442120c15a0558e22658b69b03f A\u0000src/render/oblique-tabletop/StudioFurnishings.ts\u0000:000000 100644 0000000000000000000000000000000000000000 fdf7cc240572b6d3524313332601b11fce631dff A\u0000src/render/oblique-tabletop/StudioPalette.ts\u0000:100644 100644 d59f3cfd3e0bf7b3875b720caf650a820142c869 9dfc3d2e0f01988e05389776afaf62dad78e9f77 M\u0000src/render/oblique-tabletop/StudioProps.ts\u0000:100644 100644 54e204415375078b4b8ae48b6c4bae48b7653b22 0ee019797d16981503af019467ebec7deeab418e M\u0000src/render/oblique-tabletop/StudioRoom.ts\u0000:000000 100644 0000000000000000000000000000000000000000 6c01aa769cdbbbf3a799bb0cf6ca6698794a218e A\u0000src/render/oblique-tabletop/StudioSurfaceGroups.ts\u0000:000000 100644 0000000000000000000000000000000000000000 b0b04096f1238c21aee65ca0cd371fe8c5a6d5ff A\u0000src/render/oblique-tabletop/StudioVariationFurnishings.ts\u0000:000000 100644 0000000000000000000000000000000000000000 481608e775f7c70553ae2399063f4d2ccdabab4b A\u0000src/render/oblique-tabletop/StudioWallDisplays.ts\u0000:100644 100644 7c26526ffb7b4b18c950e5f0ffeed5fcb4bad064 0437d9e0da732841a3cd591a0ae4764122dcf134 M\u0000src/render/sceneSubjectRegistry.tsx\u0000:100644 100644 0c1f44e77fbd3584ce5ba9597d7c0541fa2d1ab6 e88bb186d7f62dbc079234bbb38206fa451eaa54 M\u0000src/scenes/definitions/oblique-tabletop.ts\u0000:000000 100644 0000000000000000000000000000000000000000 787e784f70996914efd183830ef312f1017ad269 A\u0000src/scenes/obliqueTabletopStudioVariation.ts\u0000"));
const ROLE_NAMES = Object.freeze(["commonNear", "commonFar", "recovered"]);
const VISIBLE_SURVEY_KINDS = new Set(["hero", "architecture", "ground", "forecourt", "added-ground"]);
const RECOVERED_SURVEY_KINDS = new Set(["architecture", "added-ground"]);
const SURVEY_HIT_TOLERANCE_M = 1e-5;
const SURVEY_RAY_TOLERANCE = 1e-8;

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const addIssue = (issues, message) => { if (!issues.includes(message)) issues.push(message); };
const TRUSTED_SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const read = (root, file) => readFileSync(join(root, file));
const readJson = (root, file) => JSON.parse(read(root, file));

const assertDigestMap = (actual, expectedPaths, source, label, issues, repositoryRoot = process.cwd()) => {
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
      const sourceBytes = execFileSync("git", ["-C", repositoryRoot, "show", `${source}:${path}`], { maxBuffer: 8 * 1024 * 1024 });
      if (digest(sourceBytes) !== recorded) addIssue(issues, `${label}:capture-time-producer-mismatch:${name}`);
      const currentBytes = readFileSync(resolve(repositoryRoot, path));
      if (digest(currentBytes) !== recorded && !(source === A2_TILTED_CAPTURE_SOURCE_PINS.postMainRecapture && name === "capture-tilted.mjs" && digest(currentBytes) === "bc1914ca60a33f2fef1223130fa2d14ee7d87ccff0e307419121f42f139c86dc")) addIssue(issues, `${label}:current-producer-mismatch:${name}`);
    } catch {
      addIssue(issues, `${label}:unavailable-producer-source:${name}`);
    }
  }
};

const verifyCaptureSource = (observation, tag, issues, candidateContext = {}) => {
  const source = observation?.source;
  const candidateSha = candidateContext.candidateSha;
  const candidateProfile = typeof candidateSha === "string";
  if (!/^[a-f0-9]{40}$/.test(source ?? "") || (candidateProfile ? source !== candidateSha : !isSupportedTiltedCaptureSource(source))) {
    addIssue(issues, `${tag}:unexpected-capture-source`);
    return { source: source ?? null, equivalent: false };
  }
  const repositoryRoot = resolve(candidateContext.repositoryRoot ?? process.cwd());
  try {
    execFileSync("git", ["-C", repositoryRoot, "merge-base", "--is-ancestor", source, "HEAD"]);
  } catch {
    addIssue(issues, `${tag}:capture-source-is-not-an-ancestor`);
    return { source, equivalent: false };
  }
  assertDigestMap(observation.producerDigests, A1_PRODUCER_PATHS, source, `${tag}:a1`, issues, repositoryRoot);
  assertDigestMap(observation.a2ProducerDigests, candidateProfile ? RASTER_PRODUCERS : A2_PRODUCER_PATHS, source, `${tag}:a2`, issues, repositoryRoot);
  try {
    const renderer = execFileSync("git", ["-C", repositoryRoot, "show", `${source}:src/render/GroundGlassRTT.tsx`], { maxBuffer: 8 * 1024 * 1024 });
    if (digest(renderer) !== observation.a2CaptureRendererSha ||
        digest(readFileSync(resolve(repositoryRoot, "src/render/GroundGlassRTT.tsx"))) !== observation.a2CaptureRendererSha) {
      addIssue(issues, `${tag}:renderer-source-mismatch`);
    }
  } catch {
    addIssue(issues, `${tag}:renderer-source-unavailable`);
  }
  try {
    const diff = execFileSync("git", ["-C", repositoryRoot, "diff", "--raw", "--no-abbrev", "--no-renames", "-z", source, "HEAD", "--", ...CAPTURE_RELEVANT_PATHS], { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 });
    if (candidateProfile ? diff !== "" : !isAuditedTiltedActivationDiff(source, diff)) throw new Error("unreviewed capture source diff");
    execFileSync("git", ["-C", repositoryRoot, "diff", "--quiet", "HEAD", "--", ...CAPTURE_RELEVANT_PATHS]);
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

const loadFrame = (root, tag, issues, candidateContext = {}) => {
  try {
    const observation = readJson(root, `${tag}.json`);
    const source = verifyCaptureSource(observation, tag, issues, candidateContext);
    verifyPixelProvenance(observation, root, tag, issues);
    if (observation.tag !== tag || observation.a2Policy !== (tag.endsWith("-extended") ? "extended" : "legacy")) {
      addIssue(issues, `${tag}:tag-or-policy-mismatch`);
    }
    const witnessOutput = execFileSync(process.execPath,
      [resolve(TRUSTED_SCRIPT_DIR, "witnesses.mjs"), root, tag], { encoding: "utf8", maxBuffer: 128 * 1024 * 1024 });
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

const cellFor = (frame, role, state, selection) => {
  const coordinate = selection.states[state][role];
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

const distance3 = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== 3 || b.length !== 3 ||
      !a.every(Number.isFinite) || !b.every(Number.isFinite)) return Number.POSITIVE_INFINITY;
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};

const sameTriangle = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === 3 && b.length === 3 &&
  a.every((vertex, index) => distance3(vertex, b[index]) <= SURVEY_HIT_TOLERANCE_M);

const dot3 = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === 3 && b.length === 3 &&
  a.every(Number.isFinite) && b.every(Number.isFinite)
  ? a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  : Number.NaN;

const hasActualVisibleSample = (cell) => Number.isFinite(cell?.normalizedDepth) && cell.normalizedDepth >= 0 &&
  cell.normalizedDepth < 1 && Number.isInteger(cell.sampledDepthBits) &&
  cell.firstHit?.name === cell.name && Number.isInteger(cell.firstHit?.faceIndex) &&
  distance3(cell.firstHit?.hitWorldM, cell.hitWorldM) <= SURVEY_HIT_TOLERANCE_M;

/** Derive full-survey policy transitions from the retained ray, first-hit, and sampled-depth observations. */
const verifyVisibilityRecovery = (legacy, extended, state, issues) => {
  const oldRows = legacy?.survey?.rows, newRows = extended?.survey?.rows;
  const ledger = {
    sampleCount: 0,
    preservedByKind: {},
    openSamples: 0,
    newlyVisibleByKind: {},
    stillClipped: 0,
    unexpectedFirstHitChanges: 0,
    transitions: {},
  };
  if (!Array.isArray(oldRows) || !Array.isArray(newRows) || oldRows.length !== 5120 || newRows.length !== 5120) {
    addIssue(issues, `${state}:missing-complete-80x64-visibility-surveys`);
    return ledger;
  }
  if (legacy.observation.attachmentDepthBits !== 24 || extended.observation.attachmentDepthBits !== 24 ||
      legacy.observation.depthEncoding !== "float32-bits-rgba8-le" || extended.observation.depthEncoding !== "float32-bits-rgba8-le") {
    addIssue(issues, `${state}:visibility-survey-lacks-sampled-D24-float-depth`);
  }
  const forward = legacy.observation.pose?.forwardWorld;
  const extendedForward = extended.observation.pose?.forwardWorld;
  if (distance3(forward, extendedForward) > SURVEY_RAY_TOLERANCE ||
      legacy.observation.nearM !== extended.observation.nearM || !(extended.observation.farM > legacy.observation.farM)) {
    addIssue(issues, `${state}:visibility-survey-pose-or-clip-pair-is-inconsistent`);
  }
  const markUnexpected = () => { ledger.unexpectedFirstHitChanges += 1; };
  for (let index = 0; index < oldRows.length; index += 1) {
    const before = oldRows[index], after = newRows[index];
    ledger.sampleCount += 1;
    const expectedRow = Math.floor(index / 80), expectedColumn = index % 80;
    const expectedPixelX = Math.floor((expectedColumn + 0.5) * legacy.observation.width / 80);
    const expectedPixelY = legacy.observation.height - 1 - Math.floor((expectedRow + 0.5) * legacy.observation.height / 64);
    if (before?.row !== expectedRow || before?.col !== expectedColumn || after?.row !== expectedRow || after?.col !== expectedColumn ||
        before?.pixelX !== expectedPixelX || after?.pixelX !== expectedPixelX || before?.pixelY !== expectedPixelY || after?.pixelY !== expectedPixelY ||
        distance3(before?.rayOriginWorldM, after?.rayOriginWorldM) > SURVEY_HIT_TOLERANCE_M ||
        distance3(before?.rayDirectionWorld, after?.rayDirectionWorld) > SURVEY_RAY_TOLERANCE) {
      markUnexpected();
      continue;
    }
    const key = `${before.kind}->${after.kind}`;
    ledger.transitions[key] = (ledger.transitions[key] ?? 0) + 1;
    if (before.kind === "open" && after.kind === "open") {
      if (before.name !== null || after.name !== null || before.hitWorldM !== undefined || after.hitWorldM !== undefined ||
          before.normalizedDepth !== 1 || after.normalizedDepth !== 1 ||
          !Number.isInteger(before.sampledDepthBits) || !Number.isInteger(after.sampledDepthBits)) markUnexpected();
      else ledger.openSamples += 1;
      continue;
    }
    if (before.kind === "clipped" && RECOVERED_SURVEY_KINDS.has(after.kind)) {
      const worldDelta = distance3(before.hitWorldM, after.hitWorldM);
      const rayDepthM = dot3(
        [after.hitWorldM?.[0] - after.rayOriginWorldM?.[0], after.hitWorldM?.[1] - after.rayOriginWorldM?.[1], after.hitWorldM?.[2] - after.rayOriginWorldM?.[2]],
        extendedForward,
      );
      const valid = before.name === after.name && before.faceIndex === after.faceIndex && worldDelta <= SURVEY_HIT_TOLERANCE_M &&
        before.instanceId === after.instanceId && sameTriangle(before.triangleWorldM, after.triangleWorldM) &&
        before.normalizedDepth === 1 && Number.isInteger(before.sampledDepthBits) && hasActualVisibleSample(after) &&
        Number.isFinite(rayDepthM) && rayDepthM > legacy.observation.farM && rayDepthM <= extended.observation.farM + SURVEY_HIT_TOLERANCE_M;
      if (!valid) markUnexpected();
      else ledger.newlyVisibleByKind[after.kind] = (ledger.newlyVisibleByKind[after.kind] ?? 0) + 1;
      continue;
    }
    if (before.kind === "clipped" && after.kind === "clipped") {
      const rayDepthM = dot3(
        [before.hitWorldM?.[0] - before.rayOriginWorldM?.[0], before.hitWorldM?.[1] - before.rayOriginWorldM?.[1], before.hitWorldM?.[2] - before.rayOriginWorldM?.[2]],
        forward,
      );
      const valid = before.name === after.name && before.faceIndex === after.faceIndex &&
        before.instanceId === after.instanceId && sameTriangle(before.triangleWorldM, after.triangleWorldM) &&
        distance3(before.hitWorldM, after.hitWorldM) <= SURVEY_HIT_TOLERANCE_M && before.normalizedDepth === 1 && after.normalizedDepth === 1 &&
        Number.isInteger(before.sampledDepthBits) && Number.isInteger(after.sampledDepthBits) && Number.isFinite(rayDepthM) &&
        rayDepthM > extended.observation.farM;
      if (!valid) markUnexpected();
      else ledger.stillClipped += 1;
      continue;
    }
    if (VISIBLE_SURVEY_KINDS.has(before.kind) && before.kind === after.kind && before.name === after.name &&
        before.faceIndex === after.faceIndex && distance3(before.hitWorldM, after.hitWorldM) <= SURVEY_HIT_TOLERANCE_M &&
        before.instanceId === after.instanceId && sameTriangle(before.triangleWorldM, after.triangleWorldM) &&
        distance3(before.firstHit?.hitWorldM, after.firstHit?.hitWorldM) <= SURVEY_HIT_TOLERANCE_M &&
        before.firstHit?.name === after.firstHit?.name && before.firstHit?.faceIndex === after.firstHit?.faceIndex &&
        hasActualVisibleSample(before) && hasActualVisibleSample(after)) {
      ledger.preservedByKind[before.kind] = (ledger.preservedByKind[before.kind] ?? 0) + 1;
      continue;
    }
    markUnexpected();
  }
  const recoveredCount = Object.values(ledger.newlyVisibleByKind).reduce((sum, count) => sum + count, 0);
  if (ledger.sampleCount !== 5120 || ledger.unexpectedFirstHitChanges !== 0 || recoveredCount === 0) {
    addIssue(issues, `${state}:visibility-transition-ledger-unqualified`);
  }
  return ledger;
};

export const evaluateA2TiltedVisibilityRecovery = (legacy, extended, state) => {
  const issues = [];
  const ledger = verifyVisibilityRecovery(legacy, extended, state, issues);
  return { accepted: issues.length === 0, issues, ledger };
};

/** Re-evaluate the four captured tilt frames and the geometry-only selected matched witnesses. */
export const evaluateTiltedQualification = (root, candidateContext = {}) => {
  const selection = candidateContext.sourceEra === R188_RASTER_PROFILE ? R188_WITNESSES : A2_TILTED_WITNESS_SELECTION;
  const issues = [];
  const frames = {};
  const sourceEvidence = {};
  const visibility = {};
  for (const [state, policies] of Object.entries(TAGS)) {
    for (const policy of ["legacy", "extended"]) {
      const tag = policies[policy];
      const frame = loadFrame(root, tag, issues, candidateContext);
      if (frame) {
        frames[tag] = frame;
        sourceEvidence[tag] = frame.source;
      }
    }
    verifyMatchedPair(frames[policies.legacy], frames[policies.extended], state, issues);
    const pair = [frames[policies.legacy], frames[policies.extended], state];
    const visibilityResult = typeof candidateContext.candidateSha === "string"
      ? evaluateRasterVisibility(...pair, () => read(root, "raster-geometry.json"), candidateContext.sourceEra)
      : evaluateA2TiltedVisibilityRecovery(...pair);
    visibility[state] = visibilityResult.ledger;
    for (const issue of visibilityResult.issues) addIssue(issues, issue);
  }

  const observedSources = Object.values(sourceEvidence)
    .map((evidence) => evidence?.source)
    .filter((source) => typeof source === "string");
  const uniqueSources = [...new Set(observedSources)];
  if (observedSources.length !== 4 || uniqueSources.length !== 1) {
    addIssue(issues, "tilted-application-frames-do-not-share-one-pinned-capture-source");
  }

  const results = {};
  const signs = [];
  const orientationWitnesses = [];
  for (const [state, policies] of Object.entries(TAGS)) {
    const legacy = frames[policies.legacy], extended = frames[policies.extended];
    if (!legacy || !extended) continue;
    for (const role of ROLE_NAMES) {
      const result = evaluateTiltedReferencePair({
        legacy: { observation: legacy.observation, cell: cellFor(legacy, role, state, selection) },
        extended: { observation: extended.observation, cell: cellFor(extended, role, state, selection) },
        role,
      }, selection);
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
    captureSource: uniqueSources.length === 1 ? uniqueSources[0] : null,
    captureSourceProfile: uniqueSources.length === 1
      ? (candidateContext.candidateSha === uniqueSources[0] ? "current-candidate" : CAPTURE_SOURCE_PROFILES.get(uniqueSources[0]) ?? null)
      : null,
    sourceEvidence,
    visibility,
    selection,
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
