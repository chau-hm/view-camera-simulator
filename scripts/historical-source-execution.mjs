import { RQ1A_VALIDATION_BLOBS } from "./rq1a-source-profile.mjs";
import { expectedSourcePins, verifySourcePins } from "./historical-source-pins.mjs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { A2_R188_BRIDGE_OWNER_MANIFEST, browserProfile, findExecutedMirrorShiftRun } from "./mirror-shift-run-evidence.mjs";
import { executeMirrorShiftSupplement } from "./mirror-shift-supplement.mjs";
import { HISTORICAL_EVIDENCE_MANIFEST } from "./historical-evidence-routing.mjs";

// These inputs define the selected source's historical runner contract. Changes
// require a reviewed compatibility decision, not copying newer code into it.
const CONTRACT_PATHS = ["scripts/run-historical-qualification.mjs", "scripts/historical-evidence-routing.mjs", "scripts/historical-evidence-manifest.json", "scripts/historical-qualification-baseline.json", "scripts/historical-qualification-baseline.mjs", "scripts/fetch-m7k-execution-source.mjs", "package.json", "package-lock.json"];
// Narrow compatibility for this PR's routing registration only. The historical
// source runner has the same validators and pins before these paths existed.
const ALLOWED_ADDED_PATHS = new Set(["scripts/historical-source-execution.mjs", "scripts/release-candidate.mjs", "scripts/release-candidate-eligibility.mjs", "src/tests/unit/releaseCandidate.test.ts", "scripts/historical-source-pins.mjs", "src/tests/unit/historicalSourcePins.test.ts", "src/tests/unit/nativeWebGpuQualificationPrerequisite.test.ts", "scripts/release-artifact-qualify.mjs", "src/tests/unit/historicalSourceExecution.test.ts", "src/tests/unit/releaseArtifactQualification.test.ts"]);
const pattern = /^[a-f0-9]{40}$/;

export function compatibleSourceRouter(sourceBlob, trustedBlob) {
  const originalRouters = ["3154067aa1e0de98b14b31ff7ccb513d607f5793", "f1e895f1db08b29a427c7500b24e4737b9800066"];
  const auditedRouter = "3a6800c5f91df9b7f65499b6ab428bdc83a6a3eb";
  const mirrorRouter = "c94b322e18973652dce1e6546f9ab4388ba3265b";
  // The Dream Loop transition adds current ownership. Selected older sources
  // still execute their own router and the same retained validator closure.
  const dreamLoopRouter = "19d87bdc45e8594cbe12990358411ce34b15bc25";
  const activatedRouter = "992bb8f1c27a3034ee506797f959cbb4a1504d85";
  if (trustedBlob === activatedRouter && sourceBlob === dreamLoopRouter) return true;
  const reviewedTrusted = trustedBlob === activatedRouter ? dreamLoopRouter : trustedBlob;
  if (reviewedTrusted === dreamLoopRouter && sourceBlob === mirrorRouter) return true;
  const checkedRouter = reviewedTrusted === dreamLoopRouter ? mirrorRouter : reviewedTrusted;
  return (originalRouters.includes(sourceBlob) && checkedRouter === auditedRouter) ||
    ([...originalRouters, auditedRouter].includes(sourceBlob) && checkedRouter === mirrorRouter);
}

// These two registrations entered together on an exact byte edge. Neither
// may participate in the older structural compatibility fallbacks.
function hasQsp1Registration(manifest) {
  return (Array.isArray(manifest?.sharedQualificationPaths) && manifest.sharedQualificationPaths.includes("scripts/release-artifact-transport.mjs")) ||
    (Array.isArray(manifest?.ordinaryCiPaths) && manifest.ordinaryCiPaths.some(entry => entry?.path === "scripts/rq1a-source-profile.mjs"));
}

export function compatibleHistoricalManifest(source, trusted) {
  if (hasQsp1Registration(source) || hasQsp1Registration(trusted)) return false;
  if (!Array.isArray(source?.sharedQualificationPaths) || !Array.isArray(trusted?.sharedQualificationPaths)) return false;
  const { sharedQualificationPaths: sourcePaths, ordinaryCiPaths: sourceCi, ...sourcePolicy } = source;
  const { sharedQualificationPaths: trustedPaths, ordinaryCiPaths: trustedCi, ...trustedPolicy } = trusted;
  if (JSON.stringify(sourcePolicy) !== JSON.stringify(trustedPolicy) || !Array.isArray(sourceCi) || !Array.isArray(trustedCi)) return false;
  const extraCi = trustedCi.filter((entry) => !sourceCi.some((old) => JSON.stringify(old) === JSON.stringify(entry)));
  if (sourceCi.some((entry) => !trustedCi.some((current) => JSON.stringify(current) === JSON.stringify(entry))) || extraCi.some((entry) => JSON.stringify(entry) !== JSON.stringify({ path: "src/tests/unit/cagePhaseEvidence.test.ts", owner: "ordinary-ci:unit-tests" }))) return false;
  const oldPaths = new Set(sourcePaths), currentPaths = new Set(trustedPaths);
  return oldPaths.size === sourcePaths.length && currentPaths.size === trustedPaths.length &&
    [...oldPaths].every((path) => currentPaths.has(path)) &&
    [...currentPaths].filter((path) => !oldPaths.has(path)).every((path) => ALLOWED_ADDED_PATHS.has(path));
}

// The later A1 evidence registration adds only ordinary-CI path ownership.
// Exact blob identities prevent this exception from authorizing arbitrary policy
// revisions. Older pre-consolidation manifest 93e is already reviewed against f34.
export function compatibleA1Manifest(sourceBlob, trustedBlob, reviewed, trusted) {
  if (!["f34f261ff0dd04fa821316df1151e40174dfae90", "93eefe0eb920838ee74cf9ee655c514b3761750d"].includes(sourceBlob) || trustedBlob !== "c93d370d3a35af868f38976dc50347f8d8b2cf3d") return false;
  const { ordinaryCiPaths: oldPaths, ...oldPolicy } = reviewed ?? {};
  const { ordinaryCiPaths: newPaths, ...newPolicy } = trusted ?? {};
  if (!Array.isArray(oldPaths) || !Array.isArray(newPaths) || JSON.stringify(oldPolicy) !== JSON.stringify(newPolicy)) return false;
  const oldEntries = oldPaths.map((entry) => JSON.stringify(entry));
  const newEntries = newPaths.map((entry) => JSON.stringify(entry));
  if (new Set(oldEntries).size !== oldEntries.length || new Set(newEntries).size !== newEntries.length || oldEntries.some((entry) => !newEntries.includes(entry))) return false;
  const extra = newPaths.filter((entry) => !oldEntries.includes(JSON.stringify(entry)));
  return extra.length === 76 && extra.every((entry) => Object.keys(entry).sort().join(',') === 'owner,path' && entry.owner === 'ordinary-ci:unit-tests' && typeof entry.path === 'string');
}

// D1 registers only its exact preparation and archive-inspection ownership.
export function compatibleD1Manifest(sourceBlob, trustedBlob, consolidated, a1, trusted) {
  if (trustedBlob !== "3ab10b1642bd19eab1b44c5f2e1c29e0bb30da92" || !["c93d370d3a35af868f38976dc50347f8d8b2cf3d", "f34f261ff0dd04fa821316df1151e40174dfae90", "93eefe0eb920838ee74cf9ee655c514b3761750d"].includes(sourceBlob)) return false;
  const added = ["scripts/release-preparation.mjs", "scripts/release-preparation-request.mjs", "scripts/release-pages-inspect.py", "src/tests/unit/releasePreparation.test.ts"];
  if (!Array.isArray(trusted?.sharedQualificationPaths) || added.some((path) => trusted.sharedQualificationPaths.filter((entry) => entry === path).length !== 1)) return false;
  const normalized = { ...trusted, sharedQualificationPaths: trusted.sharedQualificationPaths.filter((path) => !added.includes(path)) };
  if (JSON.stringify(normalized) !== JSON.stringify(a1)) return false;
  return sourceBlob === "c93d370d3a35af868f38976dc50347f8d8b2cf3d" || compatibleA1Manifest(sourceBlob, "c93d370d3a35af868f38976dc50347f8d8b2cf3d", consolidated, a1);
}

// Exact ownership delta reviewed in Mirror Shift PR #394. This is not evidence
// that an older source ran the newly introduced browser workflow.
const MIRROR_SHIFT_ADDITIONS = [
  {
    "path": "docs/architecture/environment-readiness/a1-evidence/current/capture-source/GroundGlassRTT.tsx.gz",
    "owner": "ordinary-ci:unit-tests"
  },
  {
    "path": "docs/architecture/environment-readiness/a1-evidence/current/capture-source/groundGlassDofShaderSources.ts.gz",
    "owner": "ordinary-ci:unit-tests"
  },
  {
    "path": "playwright.mirror-shift-reflection.config.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/ConceptualViewCamera.tsx",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/GroundGlassRTT.tsx",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/MirrorShiftObserverPlanarCapture.tsx",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/MirrorShiftSubjectFactory.tsx",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/SceneAssetSubjects.tsx",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/SceneRenderer.tsx",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/groundGlassCleanupEvidence.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/groundGlassDofShaders.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/groundGlassDofShaderSources.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/groundGlassRadianceContribution.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/groundGlassSceneProfiles.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/mirrorShiftGroundGlassFocus.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/mirrorShiftLighting.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/mirrorShiftPlanarCapture.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/mirrorShiftShadowParticipation.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/planarReflectionCamera.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/render/sceneSubjectRegistry.tsx",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/scenes/definitions/mirror-shift.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/tests/e2e/ground-glass-dof-stability.spec.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/tests/mirror-shift-reflection/mirror-shift-ground-glass-gather-depth.fixture.tsx",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/tests/mirror-shift-reflection/mirror-shift-ground-glass-gather-depth.html",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/tests/mirror-shift-reflection/mirror-shift-ground-glass-gather-depth.spec.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/tests/mirror-shift-reflection/mirror-shift-ground-glass-reflection-focus.fixture.tsx",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/tests/mirror-shift-reflection/mirror-shift-ground-glass-reflection-focus.html",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/tests/mirror-shift-reflection/mirror-shift-ground-glass-reflection-focus.spec.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/tests/mirror-shift-reflection/mirror-shift-planar-reflection.spec.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/tests/mirror-shift-reflection/mirror-shift-public-frame-probe.ts",
    "owner": "ordinary-ci:mirror-shift-reflection"
  },
  {
    "path": "src/tests/unit/mirrorShiftPlanarCapture.test.ts",
    "owner": "ordinary-ci:unit-tests"
  }
];
export function compatibleMirrorManifest(sourceBlob, trustedBlob, consolidated, a1, d1, trusted) {
  if (trustedBlob !== "9f3d1feddb76a213192098168b639949872e693e" || !["3ab10b1642bd19eab1b44c5f2e1c29e0bb30da92", "c93d370d3a35af868f38976dc50347f8d8b2cf3d", "f34f261ff0dd04fa821316df1151e40174dfae90", "93eefe0eb920838ee74cf9ee655c514b3761750d"].includes(sourceBlob)) return false;
  if (!Array.isArray(trusted?.ordinaryCiPaths) || !Array.isArray(d1?.ordinaryCiPaths)) return false;
  const key = (entry) => JSON.stringify(entry);
  const actual = trusted.ordinaryCiPaths.map(key), prior = d1.ordinaryCiPaths.map(key), additions = MIRROR_SHIFT_ADDITIONS.map(key);
  if (new Set(actual).size !== actual.length || new Set(prior).size !== prior.length || prior.some((entry) => !actual.includes(entry)) || additions.some((entry) => !actual.includes(entry))) return false;
  if (actual.length !== prior.length + additions.length) return false;
  const normalized = { ...trusted, ordinaryCiPaths: trusted.ordinaryCiPaths.filter((entry) => !additions.includes(key(entry))) };
  if (JSON.stringify(normalized) !== JSON.stringify(d1)) return false;
  return sourceBlob === "3ab10b1642bd19eab1b44c5f2e1c29e0bb30da92" || compatibleD1Manifest(sourceBlob, "3ab10b1642bd19eab1b44c5f2e1c29e0bb30da92", consolidated, a1, d1);
}

// Accept only this reviewed, additive ownership registration during initial
// qualification. This is not used by qualified-record verification.
const QUALIFIED_ARTIFACT_PATHS = new Set([
  "scripts/mirror-shift-run-evidence.mjs", "scripts/mirror-shift-run-evidence.d.mts",
  "scripts/mirror-shift-supplement.mjs", "scripts/mirror-shift-supplement.d.mts",
  "scripts/qualified-artifact-issuer.mjs", "scripts/qualified-artifact-verify.mjs",
  "scripts/qualified-artifact-invalidations.json", "src/tests/unit/mirrorShiftRunEvidence.test.ts",
  "src/tests/unit/mirrorShiftSupplement.test.ts", "src/tests/unit/qualifiedArtifactVerify.test.ts",
]);
const MIRROR_STUDIO_OWNER = { path: "src/render/MirrorShiftStudioRoom.ts", owner: "ordinary-ci:mirror-shift-reflection" };
export function compatibleQualifiedArtifactPaths(source, trusted) {
  if (hasQsp1Registration(source) || hasQsp1Registration(trusted)) return false;
  if (!Array.isArray(source?.sharedQualificationPaths) || !Array.isArray(trusted?.sharedQualificationPaths) || !Array.isArray(source?.ordinaryCiPaths) || !Array.isArray(trusted?.ordinaryCiPaths)) return false;
  const rq1 = { path: "src/tests/unit/renderQualityRq1CaptureProvenance.test.ts", owner: "ordinary-ci:unit-tests" };
  const rq1Path = rq1.path;
  const sourceRq1 = source.ordinaryCiPaths.filter((entry) => entry.path === rq1Path);
  const trustedRq1 = trusted.ordinaryCiPaths.filter((entry) => entry.path === rq1Path);
  if (sourceRq1.length > 1 || trustedRq1.length > 1 || [...sourceRq1, ...trustedRq1].some((entry) => JSON.stringify(entry) !== JSON.stringify(rq1))) return false;
  if (sourceRq1.length === 0 && trustedRq1.length === 1) {
    trusted = { ...trusted, ordinaryCiPaths: trusted.ordinaryCiPaths.filter((entry) => entry.path !== rq1Path) };
    if (JSON.stringify(source) === JSON.stringify(trusted)) return true;
  }
  const old = source.sharedQualificationPaths, next = trusted.sharedQualificationPaths;
  if (new Set(old).size !== old.length || new Set(next).size !== next.length || old.some((path) => !next.includes(path))) return false;
  const additions = next.filter((path) => !old.includes(path));
  if (additions.length !== QUALIFIED_ARTIFACT_PATHS.size || additions.some((path) => !QUALIFIED_ARTIFACT_PATHS.has(path))) return false;
  let owners = trusted.ordinaryCiPaths;
  const ownerKey = JSON.stringify(MIRROR_STUDIO_OWNER);
  if (!source.ordinaryCiPaths.some((entry) => JSON.stringify(entry) === ownerKey)) {
    if (owners.filter((entry) => JSON.stringify(entry) === ownerKey).length > 1) return false;
    owners = owners.filter((entry) => JSON.stringify(entry) !== ownerKey);
  }
  return JSON.stringify({ ...trusted, sharedQualificationPaths: next.filter((path) => !QUALIFIED_ARTIFACT_PATHS.has(path)), ordinaryCiPaths: owners }) === JSON.stringify(source);
}

// Each edge authenticates exact bytes in both directions of reconstruction.
const ciqOwnerManifest = "fab6acb1750115e8c6b795948d5c5b36786687a6";
const a2BootstrapManifest = "e283a4355da5bc81a636037f8b4c1a4b126c3a38";
const qsp1OwnerManifest = "c7b216ebcba56bf4ac75d24fa8b24c6f6c1a7e3f";
const as2OwnerManifest = "708c150573968ee52db7cf44ba203f2603a999eb";
const enforcementManifest = "5637b80b67a757427335ac293c8b2820e9789bed";
const releaseEvidenceManifest = "d35124757b9fa617fe47f6e5c08c3409bf6bfceb";
const ownerTransitions = [
  [A2_R188_BRIDGE_OWNER_MANIFEST, releaseEvidenceManifest, `    "scripts/ground-glass-a2/assess-transition.mjs",
    "scripts/ground-glass-a2/capture-reset-r188.mjs",
    "scripts/ground-glass-a2/r188-raster-profile.mjs",
    "scripts/ground-glass-a2/raster-visibility.mjs",
    "scripts/ground-glass-a2/reset-source-era-r188.mjs",
    "scripts/ground-glass-a2/source-era-r188.mjs",
`],
  [releaseEvidenceManifest, enforcementManifest, `    "scripts/retained-release.mjs",
    "scripts/retained-qualified-archive.mjs",
    "scripts/retained-release-workflow.mjs",
    "scripts/release-single.mjs",
    "scripts/release-run-identity.mjs",
    "scripts/pages-artifact.mjs",
    "scripts/verify-published-pages.mjs",
    "scripts/release-artifact-preflight.mjs",
    "scripts/deploy-production.mjs",
    "scripts/deploy-qualified-inventory.mjs",
    "src/tests/unit/releaseEvidenceTransport.test.ts",
    "src/tests/unit/releaseConsumerTransport.integration.test.ts",
    "src/tests/unit/cancelledPublicationAssociation.test.ts",
    "src/tests/unit/singleDeploymentAssociation.test.ts",
    "src/tests/unit/retainedQualifiedArchive.test.ts",
    "src/tests/unit/releaseSingle.test.ts",
    "src/tests/unit/deployProduction.test.ts",
    "src/tests/unit/fixtures/cancelled-c-qualified.zip",
    "src/tests/unit/fixtures/cancelled-publication-c.json",
    "src/tests/unit/fixtures/rejected-publication-attempt1.json",
`,
    '    {"path": "scripts/local-ci/owners.json", "owner": "ordinary-ci:unit-tests"},\n'],
  [enforcementManifest, as2OwnerManifest, `    "scripts/require-a2-qualification.mjs",
    "src/tests/unit/a2Enforcement.test.ts",
`],
  [as2OwnerManifest, qsp1OwnerManifest,
    '    "scripts/ground-glass-a2/authority-policy.json",\n'],
  [qsp1OwnerManifest, ciqOwnerManifest,
    '    "scripts/release-artifact-transport.mjs",\n',
    '    {"path": "scripts/rq1a-source-profile.mjs", "owner": "ordinary-ci:unit-tests"},\n'],
  [ciqOwnerManifest, a2BootstrapManifest, `    {"path": "scripts/local-ci/qualification-impact.mjs", "owner": "ordinary-ci:unit-tests"},
    {"path": "scripts/local-ci/qualification-impact.test.mjs", "owner": "ordinary-ci:unit-tests"},
    {"path": "scripts/local-ci/qualification-impact-replay.mjs", "owner": "ordinary-ci:unit-tests"},
`],
  [a2BootstrapManifest, "6b311c87efb0d8044a1db3cbde83dc27bdf2c483", `    ".github/workflows/a2-qualification.yml",
    "scripts/ground-glass-a2/archive-zip.py",
    "scripts/ground-glass-a2/authority-profile.mjs",
    "scripts/ground-glass-a2/candidate-assessment.d.mts",
    "scripts/ground-glass-a2/candidate-assessment.mjs",
    "scripts/ground-glass-a2/candidate-execution.mjs",
    "scripts/ground-glass-a2/current-dependency-profile.d.mts",
    "scripts/ground-glass-a2/current-dependency-profile.mjs",
    "scripts/ground-glass-a2/historical-profile.d.mts",
    "scripts/ground-glass-a2/historical-profile.mjs",
    "scripts/ground-glass-a2/hosted-candidate.mjs",
    "scripts/ground-glass-a2/qualification-source.mjs",
    "scripts/ground-glass-a2/retained-archive.mjs",
    "src/tests/unit/a2AuthorityProfile.test.ts",
    "src/tests/unit/a2CurrentDependencyProfile.test.ts",
    "src/tests/unit/a2HistoricalProfile.test.ts",
    "src/tests/unit/a2HostedCandidate.test.ts",
    "src/tests/unit/a2QualificationSource.test.ts",
    "src/tests/unit/a2RetainedArchive.test.ts",
    "src/tests/unit/groundGlassA2CandidateAssessment.test.ts",
    "src/tests/unit/groundGlassA2ReviewFix.test.ts",
`],
  ["6b311c87efb0d8044a1db3cbde83dc27bdf2c483", "21c5bd12c047b9be6f410546fa463d8638a00c02",
    `      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/capture.mjs",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/tilted-reference.mjs",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/tilted-reference.d.mts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/assess-tilted.mjs",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/assess-tilted.d.mts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/assess-tilted-aggregate.mjs",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/assess-tilted-aggregate.d.mts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/unit/groundGlassA2TiltedAggregate.test.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/unit/groundGlassA2TiltedReference.test.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/unit/groundGlassA2TiltedCaptureSource.test.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/unit/groundGlassA2TiltedVisibility.test.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/unit/groundGlassA2TiltedResponseAssessment.test.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/unit/groundGlassA2Compatibility.test.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/capture-tilted.mjs",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/clear-edge-assessment.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/e2e/fixtures/ground-glass-a2-clear-edge.html",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/e2e/fixtures/ground-glass-a2-clear-edge-harness.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/render-quality/e2e/ground-glass-a2-clear-edge.spec.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/clip-fixture-assessment.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/render-quality/e2e/ground-glass-a2-clip-fixture.spec.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/e2e/fixtures/ground-glass-a2-tilted-response.html",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/e2e/fixtures/ground-glass-a2-tilted-response-harness.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/tilted-response-assessment.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/render-quality/e2e/ground-glass-a2-tilted-response.spec.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "docs/architecture/environment-readiness/a2-tilted-response-spec.md",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/assess-pilot.mjs",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/assess-pilot.d.mts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/unit/groundGlassA2PilotAggregate.test.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "scripts/ground-glass-a2/precision-observer.d.mts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/unit/groundGlassA2CaptureOracle.test.ts",
      "owner": "ordinary-ci:unit-tests"
    },
    {
      "path": "src/tests/unit/groundGlassA2TransitionEvidence.test.ts",
`],
  ["21c5bd12c047b9be6f410546fa463d8638a00c02", "614cc14aa0dffe17ad469f120f9b085f9467edeb",
    '    {"path": "src/tests/e2e/helpers/groundGlassStabilityTap.ts", "owner": "ordinary-ci:mirror-shift-reflection"},\n'],
  ["614cc14aa0dffe17ad469f120f9b085f9467edeb", "2aec92a04f57065a0275ed6ce72a55d562e16090",
    '    {"path": "src/tests/unit/renderQualityRq1CaptureProvenance.test.ts", "owner": "ordinary-ci:unit-tests"},\n'],
];
const manifestBlob = (bytes) => createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");

export function reviewedOwnerPredecessors(input) {
  let bytes = Buffer.from(input);
  const predecessors = [];
  for (;;) {
    const edge = ownerTransitions.find(([successor]) => successor === manifestBlob(bytes));
    if (!edge) return predecessors;
    const [, blob, ...insertions] = edge;
    let text = bytes.toString();
    for (const insertion of insertions) {
      if (text.split(insertion).length !== 2) return [];
      text = text.replace(insertion, "");
    }
    bytes = Buffer.from(text);
    if (manifestBlob(bytes) !== blob) return [];
    predecessors.push({ blob, bytes, manifest: JSON.parse(bytes.toString()) });
  }
}

export function reviewedPreRq1OwnerManifest(bytes) {
  return reviewedOwnerPredecessors(bytes).find(({ blob }) => blob === "2aec92a04f57065a0275ed6ce72a55d562e16090") ?? null;
}

// Retain the already reviewed Mirror Shift compatibility contract after the
// qualification tooling adds its own exact ownership registrations.
export function reviewedPreQualifiedManifest(bytes) {
  const text = bytes.toString();
  const studioOwnerLine = '{"path": "src/render/MirrorShiftStudioRoom.ts", "owner": "ordinary-ci:mirror-shift-reflection"},';
  const previous = text.split("\n").filter((line) => line.trim() !== studioOwnerLine && ![...QUALIFIED_ARTIFACT_PATHS].some((path) => line.trim() === `"${path}",`)).join("\n");
  const prior = Buffer.from(previous);
  const blob = createHash("sha1").update(`blob ${prior.length}\0`).update(prior).digest("hex");
  if (blob !== "9f3d1feddb76a213192098168b639949872e693e" || !compatibleQualifiedArtifactPaths(JSON.parse(previous), JSON.parse(text))) return null;
  return { blob, manifest: JSON.parse(previous) };
}

/** Attribute newly registered Mirror Shift paths using the selected source's
 * reviewed classifier. Newer source policies remain unverified until their
 * separate browser workflow can be independently established. */
export function sourceEraOwnership(sourceSha, coverage, { repositoryRoot = process.cwd(), findMirrorEvidence = findExecutedMirrorShiftRun, supplementMirrorEvidence = executeMirrorShiftSupplement } = {}) {
  if (!pattern.test(sourceSha ?? "")) throw new Error("source-era-source-invalid");
  const root = resolve(repositoryRoot);
  const git = (...args) => {
    const result = spawnSync("git", args, { cwd: root, maxBuffer: 32 * 1024 * 1024 });
    if (result.error || result.status !== 0) throw new Error("source-era-git-evidence-unavailable");
    return result.stdout;
  };
  const sourceManifest = git("rev-parse", `${sourceSha}:scripts/historical-evidence-manifest.json`).toString().trim();
  const sourceRouter = git("rev-parse", `${sourceSha}:scripts/historical-evidence-routing.mjs`).toString().trim();
  const bridgeOwnerManifest = sourceManifest === A2_R188_BRIDGE_OWNER_MANIFEST;
  const releaseEra = sourceManifest === releaseEvidenceManifest || bridgeOwnerManifest;
  if (releaseEra || [a2BootstrapManifest, ciqOwnerManifest, qsp1OwnerManifest, as2OwnerManifest, enforcementManifest].includes(sourceManifest)) {
    const activatedCaptureRouter = (releaseEra || sourceManifest === enforcementManifest) &&
      sourceRouter === "992bb8f1c27a3034ee506797f959cbb4a1504d85";
    const legacyCaptureRouter = !bridgeOwnerManifest && sourceRouter === "19d87bdc45e8594cbe12990358411ce34b15bc25";
    if (!activatedCaptureRouter && !legacyCaptureRouter) {
      throw new Error("source-era-a2-router-unverified");
    }
    const tree = git("rev-parse", `${sourceSha}^{tree}`).toString().trim();
    const workflowBlob = git("rev-parse", `${sourceSha}:.github/workflows/mirror-shift-qualification.yml`).toString().trim();
    // The release eras use the seeded workflow. Its verifier binds the
    // router, owner registry and complete runner tuple on reuse and supplement.
    if (releaseEra && browserProfile(workflowBlob) !== "seeded") {
      throw new Error("source-era-release-workflow-unverified");
    }
    const reused = findMirrorEvidence({ source: sourceSha, tree, workflowBlob });
    if (reused && (reused.status !== "MIRROR_SHIFT_SOURCE_RUN_VERIFIED" || reused.source !== sourceSha ||
        reused.tree !== tree || reused.reflection !== "EXECUTED" || !["EXECUTED", "NOT_APPLICABLE_TO_PUSH"].includes(reused.sharedGather))) {
      throw new Error("source-era-mirror-shift-browser-evidence-unverified");
    }
    if (reused?.sharedGather === "EXECUTED") {
      return { status: "SOURCE_ERA_ORDINARY_CI_VERIFIED", sourceManifest, sourceRouter,
        currentOnlyOwnerStatus: "SOURCE_RUN_EXECUTED", browserEvidence: reused };
    }
    const browserEvidence = supplementMirrorEvidence({ source: sourceSha, tree }, { repositoryRoot: root });
    if (browserEvidence?.status !== "MIRROR_SHIFT_SUPPLEMENT_EXECUTED" || browserEvidence.source !== sourceSha ||
        browserEvidence.tree !== tree || browserEvidence.reflection !== "EXECUTED" || browserEvidence.sharedGather !== "EXECUTED") {
      throw new Error("source-era-mirror-shift-browser-evidence-unverified");
    }
    return { status: "SOURCE_ERA_ORDINARY_CI_VERIFIED", sourceManifest, sourceRouter,
      currentOnlyOwnerStatus: "SUPPLEMENT_EXECUTED", browserEvidence };
  }
  if (!["93eefe0eb920838ee74cf9ee655c514b3761750d", "f34f261ff0dd04fa821316df1151e40174dfae90", "c93d370d3a35af868f38976dc50347f8d8b2cf3d", "3ab10b1642bd19eab1b44c5f2e1c29e0bb30da92"].includes(sourceManifest) || !compatibleSourceRouter(sourceRouter, "c94b322e18973652dce1e6546f9ab4388ba3265b")) throw new Error("source-era-ordinary-ci-policy-unverified");
  // A newly introduced browser workflow needs an independent evidence contract.
  const workflow = git("ls-tree", sourceSha, "--", ".github/workflows/mirror-shift-qualification.yml").toString().trim();
  if (workflow) throw new Error("source-era-mirror-shift-browser-evidence-unverified");
  if (!Array.isArray(coverage?.ordinaryCiOwnedPaths)) throw new Error("source-era-ownership-unavailable");
  const affected = coverage.ordinaryCiOwnedPaths.filter(({ path, owners }) => MIRROR_SHIFT_ADDITIONS.some((entry) => entry.path === path && owners.includes(entry.owner))).map(({ path }) => path);
  if (new Set(affected).size !== affected.length || affected.some((path) => !MIRROR_SHIFT_ADDITIONS.some((entry) => entry.path === path))) throw new Error("source-era-ownership-unverified");
  const dir = mkdtempSync(join(tmpdir(), "vcs-source-era-"));
  try {
    mkdirSync(join(dir, "scripts"));
    writeFileSync(join(dir, "scripts/historical-evidence-routing.mjs"), git("cat-file", "blob", sourceRouter));
    writeFileSync(join(dir, "scripts/historical-evidence-manifest.json"), git("cat-file", "blob", sourceManifest));
    const program = `import { classifyCompleteChangedPaths } from './scripts/historical-evidence-routing.mjs';
import { execFileSync } from 'node:child_process';
const [source,root,paths] = process.argv.slice(1);
const readContent = (path) => execFileSync('git',['show',source + ':' + path],{cwd:root});
process.stdout.write(JSON.stringify(classifyCompleteChangedPaths(JSON.parse(paths),{readContent})));`;
    const env = { PATH: process.env.PATH ?? "", HOME: dir };
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", program, sourceSha, root, JSON.stringify(affected)], { cwd: dir, env, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
    if (result.error || result.status !== 0) throw new Error("source-era-classification-unavailable");
    const classification = JSON.parse(result.stdout);
    if (classification.decision === "UNVERIFIED" || !Array.isArray(classification.pathOwnership) || classification.pathOwnership.length !== affected.length || classification.pathOwnership.some((entry, index) => entry.path !== affected[index] || entry.unresolved || entry.ordinaryCiOwners?.includes("ordinary-ci:mirror-shift-reflection"))) throw new Error("source-era-classification-unverified");
    return { status: "SOURCE_ERA_ORDINARY_CI_VERIFIED", sourceManifest, sourceRouter, currentOnlyOwner: "ordinary-ci:mirror-shift-reflection", currentOnlyOwnerStatus: "NOT_APPLICABLE_TO_SOURCE_ERA", affectedPaths: classification.pathOwnership };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** Executes the existing historical runner on a detached source. This is evidence, not release authorization. */
export function executeSourceValidators({ sourceSha, sourceTreeSha }, { repositoryRoot = process.cwd(), run = spawnSync, tempRoot = tmpdir(), pinInventory = expectedSourcePins } = {}) {
  if (!pattern.test(sourceSha ?? "") || !pattern.test(sourceTreeSha ?? "")) throw new Error("source-execution-identity-invalid");
  const root = resolve(repositoryRoot);
  const call = (command, args, cwd, env = process.env) => {
    const result = run(command, args, { cwd, env, encoding: "utf8", maxBuffer: 32 * 1024 * 1024, timeout: 600_000 });
    if (result.error || result.status !== 0 || result.signal) throw new Error(`${command}-failed:${result.error?.message ?? result.signal ?? result.status}:${(result.stderr ?? "").slice(-1000)}`);
    return result.stdout ?? "";
  };
  const git = (args, cwd = root) => call("git", args, cwd).trim();
  if (git(["rev-parse", `${sourceSha}^{tree}`]) !== sourceTreeSha) throw new Error("source-execution-tree-mismatch");
  const contract = {};
  for (const path of CONTRACT_PATHS) {
    const sourceBlob = git(["rev-parse", `${sourceSha}:${path}`]);
    let trustedBlob = git(["rev-parse", `HEAD:${path}`]);
    let trustedManifest;
    if (sourceBlob !== trustedBlob) {
      let trustedManifestBytes;
      if (path === "scripts/historical-evidence-manifest.json") {
        trustedManifestBytes = call("git", ["show", `HEAD:${path}`], root);
        const ownerPredecessors = reviewedOwnerPredecessors(trustedManifestBytes);
        if (ownerPredecessors.some(({ blob }) => blob === sourceBlob)) { contract[path] = sourceBlob; continue; }
        const priorOwner = ownerPredecessors.at(-1);
        if (priorOwner) {
          trustedBlob = priorOwner.blob;
          trustedManifest = priorOwner.manifest;
          trustedManifestBytes = priorOwner.bytes;
        }
        if (sourceBlob === trustedBlob) { contract[path] = sourceBlob; continue; }
      }
      if (path === "scripts/historical-evidence-manifest.json" && compatibleQualifiedArtifactPaths(
        JSON.parse(call("git", ["show", `${sourceSha}:${path}`], root)),
        trustedManifest ?? JSON.parse(trustedManifestBytes),
      )) { contract[path] = sourceBlob; continue; }
      if (path === "scripts/historical-evidence-manifest.json") {
        const prior = reviewedPreQualifiedManifest(trustedManifestBytes);
        if (prior) { trustedBlob = prior.blob; trustedManifest = prior.manifest; }
      }
      if (sourceBlob === trustedBlob) { contract[path] = sourceBlob; continue; }
      // Exact reviewed pre-consolidation and post-consolidation contracts. The
      // source runs its own legacy npm commands; #389 retains their targets.
      const consolidatedPairs = {
        "package.json": ["15c2b4d2bc0f5e97b72ac7250b6b5f5ee445b066", "67632e46d4929703cfea38ebb7635f2f3bed58e0"],
        "scripts/historical-evidence-manifest.json": ["93eefe0eb920838ee74cf9ee655c514b3761750d", "f34f261ff0dd04fa821316df1151e40174dfae90"],
      };
      // Replay executes the selected source's original package. Authenticate
      // the complete newer validation tuple before comparing the two older eras.
      if (path === "package.json" && trustedBlob === RQ1A_VALIDATION_BLOBS[path] &&
          consolidatedPairs[path].includes(sourceBlob) &&
          Object.entries(RQ1A_VALIDATION_BLOBS).every(([file, blob]) => git(["rev-parse", `HEAD:${file}`]) === blob)) {
        contract[path] = sourceBlob;
        continue;
      }
      if (consolidatedPairs[path]?.[0] === sourceBlob && consolidatedPairs[path]?.[1] === trustedBlob) { contract[path] = sourceBlob; continue; }
      if (path === "scripts/historical-evidence-manifest.json" && trustedBlob === "c93d370d3a35af868f38976dc50347f8d8b2cf3d" && ["f34f261ff0dd04fa821316df1151e40174dfae90", "93eefe0eb920838ee74cf9ee655c514b3761750d"].includes(sourceBlob) && compatibleA1Manifest(sourceBlob, trustedBlob,
        JSON.parse(call("git", ["cat-file", "blob", "f34f261ff0dd04fa821316df1151e40174dfae90"], root)),
        trustedManifest ?? JSON.parse(call("git", ["show", `HEAD:${path}`], root)))) { contract[path] = sourceBlob; continue; }
      if (path === "scripts/historical-evidence-manifest.json" && trustedBlob === "3ab10b1642bd19eab1b44c5f2e1c29e0bb30da92" && ["c93d370d3a35af868f38976dc50347f8d8b2cf3d", "f34f261ff0dd04fa821316df1151e40174dfae90", "93eefe0eb920838ee74cf9ee655c514b3761750d"].includes(sourceBlob) && compatibleD1Manifest(sourceBlob, trustedBlob,
        JSON.parse(call("git", ["cat-file", "blob", "f34f261ff0dd04fa821316df1151e40174dfae90"], root)),
        JSON.parse(call("git", ["cat-file", "blob", "c93d370d3a35af868f38976dc50347f8d8b2cf3d"], root)),
        trustedManifest ?? JSON.parse(call("git", ["show", `HEAD:${path}`], root)))) { contract[path] = sourceBlob; continue; }
      if (path === "scripts/historical-evidence-manifest.json" && trustedBlob === "9f3d1feddb76a213192098168b639949872e693e" && compatibleMirrorManifest(sourceBlob, trustedBlob,
        JSON.parse(call("git", ["cat-file", "blob", "f34f261ff0dd04fa821316df1151e40174dfae90"], root)),
        JSON.parse(call("git", ["cat-file", "blob", "c93d370d3a35af868f38976dc50347f8d8b2cf3d"], root)),
        JSON.parse(call("git", ["cat-file", "blob", "3ab10b1642bd19eab1b44c5f2e1c29e0bb30da92"], root)),
        trustedManifest ?? JSON.parse(call("git", ["show", `HEAD:${path}`], root)))) { contract[path] = sourceBlob; continue; }
      if (path === "scripts/historical-evidence-manifest.json" && trustedBlob === "9f3d1feddb76a213192098168b639949872e693e") throw new Error(`source-execution-incompatible-contract:${path}`);
      // The current baseline verifier differs only in resolving its data relative
      // to its module; the selected source executes its original verifier.
      if (path === "scripts/historical-qualification-baseline.mjs" && sourceBlob === "2e5943399833f0d54c2457a0f3d17004364bd7e5" && trustedBlob === "987a01234db171f9795d27bd894d27200dda1c70") { contract[path] = sourceBlob; continue; }
      // The earlier audited router uses the same shared-infrastructure selector;
      // source ownership is classified separately by the current source-bound policy.
      if (path === "scripts/historical-evidence-routing.mjs" && compatibleSourceRouter(sourceBlob, trustedBlob)) { contract[path] = sourceBlob; continue; }
      if (path !== "scripts/historical-evidence-manifest.json" || !compatibleHistoricalManifest(
        JSON.parse(call("git", ["show", `${sourceSha}:${path}`], root)),
        trustedManifest ?? JSON.parse(call("git", ["show", `HEAD:${path}`], root)),
      )) throw new Error(`source-execution-incompatible-contract:${path}`);
    }
    contract[path] = sourceBlob;
  }
  const temp = mkdtempSync(join(tempRoot, "vcs-source-validation-"));
  const checkout = join(temp, "source");
  const reportPath = join(temp, "report.json");
  let added = false;
  try {
    const checkoutStart = Date.now();
    git(["worktree", "add", "--detach", checkout, sourceSha]);
    added = true;
    if (git(["rev-parse", "HEAD"], checkout) !== sourceSha || git(["rev-parse", "HEAD^{tree}"], checkout) !== sourceTreeSha || git(["status", "--porcelain"], checkout)) throw new Error("source-execution-checkout-mismatch");
    const checkoutMs = Date.now() - checkoutStart;
    const env = { ...process.env, CI: "false", HISTORICAL_QUALIFICATION_RESULT_PATH: reportPath };
    for (const key of Object.keys(env)) {
      if (["GITHUB_OUTPUT", "GITHUB_STEP_SUMMARY", "GITHUB_STATE", "GITHUB_ENV", "GITHUB_PATH", "GITHUB_TOKEN", "GH_TOKEN", "NODE_AUTH_TOKEN", "NPM_TOKEN", "GIT_ASKPASS", "GIT_CONFIG_COUNT"].includes(key) || /^ACTIONS_/.test(key) || /^GIT_CONFIG_(?:KEY|VALUE)_\d+$/.test(key)) delete env[key];
    }
    const installStart = Date.now();
    const installEnv = { ...env };
    for (const key of Object.keys(installEnv)) {
      if (["GITHUB_TOKEN", "GH_TOKEN", "GIT_CONFIG_COUNT"].includes(key) || /^GIT_CONFIG_(?:KEY|VALUE)_\d+$/.test(key)) delete installEnv[key];
    }
    call("npm", ["ci", "--no-audit", "--no-fund"], checkout, installEnv);
    const installMs = Date.now() - installStart;
    const executionStart = Date.now();
    // This existing shared-infrastructure selector requests all automatic
    // families without supplying a fabricated production event. Its path is a
    // scope selector, not the candidate's actual changed-path set.
    call(process.execPath, ["scripts/run-historical-qualification.mjs", "--files=scripts/historical-evidence-routing.mjs"], checkout, env);
    const executionMs = Date.now() - executionStart;
    const report = JSON.parse(readFileSync(reportPath, "utf8"));
    const families = HISTORICAL_EVIDENCE_MANIFEST.families.filter(({ alwaysInOrdinaryCi }) => alwaysInOrdinaryCi !== true);
    const expected = families.flatMap((family) => family.commands.map((command) => `${family.id}:${command.name}`));
    if (families.some(({ id }) => id === "M7F") && families.some(({ id }) => id === "M7G")) expected.push("M7F:standalone versus M7G child replay equivalence");
    const expectedPins = pinInventory(sourceSha, families.map(({ id }) => id), root);
    const actual = (report.validators ?? []).map((entry) => `${entry.family}:${entry.name}`);
    if (report.checkedOutSha !== sourceSha || report.decision !== "QUALIFIED" || JSON.stringify(report.families) !== JSON.stringify(families.map(({ id }) => id)) || JSON.stringify(actual) !== JSON.stringify(expected) || report.validators.some((entry) => entry.exitCode !== 0 || entry.signal || entry.error) || !verifySourcePins(report.sourceFetches, expectedPins) || report.missingArtifacts.length || report.unsupported.length) throw new Error("source-execution-evidence-incomplete");
    if (git(["rev-parse", "HEAD"], checkout) !== sourceSha || git(["rev-parse", "HEAD^{tree}"], checkout) !== sourceTreeSha || git(["status", "--porcelain"], checkout)) throw new Error("source-execution-checkout-mutated");
    return { evidenceOnly: true, cleanup: "REMOVED_ON_SUCCESS", scopeSelector: "scripts/historical-evidence-routing.mjs", sourceSha, sourceTreeSha, qualificationManifestBlob: contract["scripts/historical-evidence-manifest.json"], checkoutMs, installMs, executionMs, validators: report.validators, sourceFetches: report.sourceFetches, missingArtifacts: report.missingArtifacts, families: report.families };
  } finally {
    try {
      if (added || existsSync(join(checkout, ".git"))) git(["worktree", "remove", "--force", checkout]);
    } finally { rmSync(temp, { recursive: true, force: true }); }
  }
}
