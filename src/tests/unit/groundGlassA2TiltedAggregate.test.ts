import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { deriveA2TiltedAggregate, evaluateA2TiltedAggregate } from "../../../scripts/ground-glass-a2/assess-tilted-aggregate.mjs";

const APP_SOURCE = "d88525c4f8872606b1da582f21cfa692e67e4a02";
const FIXTURE_SOURCE = "18afdcfd468b3bcc602f7b42c003bf5189e52ede";
const CURRENT_HEAD = "508d3bd0af0b4977a0db38b57463fe27d0fa5232";
const OPTICAL_FAULT = "local-response-outside-independent-source-row-contract";
const FOOTPRINT_FAULT = "major-radius-outside-independent-1-32-pixel-limit";
const tags = [
  "tilted-calibrated-legacy", "tilted-calibrated-extended",
  "tilted-stress-legacy", "tilted-stress-extended",
];
const pairs = [
  "calibrated:commonNear", "calibrated:commonFar", "calibrated:recovered",
  "stress:commonNear", "stress:commonFar", "stress:recovered",
];

const makeApplication = () => ({
  accepted: true,
  issues: [],
  captureSource: APP_SOURCE,
  captureSourceProfile: "final-integration-clean-recapture",
  sourceEvidence: Object.fromEntries(tags.map((tag) => [tag, { source: APP_SOURCE, equivalent: true }])),
  witnessResults: Object.fromEntries(pairs.map((key) => [key, { accepted: true }])),
  signWitnesses: ["foreground-negative", "background-positive"],
  visibility: Object.fromEntries(["calibrated", "stress"].map((state) => [state, {
    sampleCount: 5120,
    preservedByKind: { hero: 10, ground: 4 },
    openSamples: 8,
    newlyVisibleByKind: { architecture: 3, "added-ground": 2 },
    unexpectedFirstHitChanges: 0,
  }])),
});

const makePolicy = () => ({
  accepted: true,
  issues: [],
  reference: {
    signedCoCDiameterMm: 2.23,
    majorRadiusMm: 1.12,
    minorRadiusMm: 1.11,
    localContrastRatio: 0.87,
    localContrastRatioAllowance: 0.01,
  },
  variants: {
    candidate: { accepted: true, issues: [], signedCoCDiameterMm: 2.23, majorRadiusMm: 1.12, minorRadiusMm: 1.11, localContrastRatio: 0.87 },
    excessiveBlur: { accepted: false, issues: [FOOTPRINT_FAULT, OPTICAL_FAULT], signedCoCDiameterMm: 2.23, majorRadiusMm: 3.36, minorRadiusMm: 3.33, localContrastRatio: 0.43 },
    zeroBlur: { accepted: false, issues: [OPTICAL_FAULT], signedCoCDiameterMm: 0, majorRadiusMm: 0, minorRadiusMm: 0, localContrastRatio: 1 },
    restored: { accepted: true, issues: [], signedCoCDiameterMm: 2.23, majorRadiusMm: 1.12, minorRadiusMm: 1.11, localContrastRatio: 0.87 },
  },
});

const makeFixture = () => ({
  accepted: true,
  issues: [],
  producer: { accepted: true, sourceCommit: FIXTURE_SOURCE, currentHead: CURRENT_HEAD, issues: [] },
  policies: { legacy: makePolicy(), extended: makePolicy() },
});

describe("A2 tilted optical aggregate", () => {
  it("derives acceptance from both application witnesses and the controlled response faults", () => {
    const result = deriveA2TiltedAggregate(makeApplication(), makeFixture());
    expect(result.accepted).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.application.witnessPairs).toMatchObject({
      "calibrated:recovered": true,
      "stress:recovered": true,
    });
    expect(result.controlledResponse.policies).toMatchObject({
      legacy: { variants: { candidate: { accepted: true }, excessiveBlur: { accepted: false }, zeroBlur: { accepted: false }, restored: { accepted: true } } },
      extended: { variants: { candidate: { accepted: true }, excessiveBlur: { accepted: false }, zeroBlur: { accepted: false }, restored: { accepted: true } } },
    });
  });

  it("accepts the separately pinned post-main capture and rejects a mismatched profile", () => {
    const application = makeApplication();
    application.captureSource = "6b95c8d15efd03cea603de8ae27887f9c765edd0";
    application.captureSourceProfile = "post-main-clean-recapture";
    application.sourceEvidence = Object.fromEntries(tags.map((tag) => [tag, { source: application.captureSource, equivalent: true }]));
    expect(deriveA2TiltedAggregate(application, makeFixture()).accepted).toBe(true);
    application.captureSourceProfile = "final-integration-clean-recapture";
    expect(deriveA2TiltedAggregate(application, makeFixture()).issues).toContain("application:final-clean-recapture-source-not-qualified");
  });

  it("rejects an incomplete application witness set or visibility ledger despite a top-level PASS", () => {
    const application = makeApplication();
    delete application.witnessResults["stress:recovered"];
    application.visibility.calibrated.newlyVisibleByKind["added-ground"] = 0;
    const result = deriveA2TiltedAggregate(application, makeFixture());
    expect(result.accepted).toBe(false);
    expect(result.issues).toContain("application:six-tilted-witness-pairs-not-qualified");
    expect(result.issues).toContain("application:calibrated-full-visibility-ledger-not-qualified");
  });

  it("rejects an accepted-looking fixture when either actual fault lacks its required rejection evidence", () => {
    const fixture = makeFixture();
    fixture.policies.legacy.variants.excessiveBlur = {
      ...fixture.policies.legacy.variants.excessiveBlur,
      accepted: false,
      issues: [FOOTPRINT_FAULT],
    };
    fixture.policies.extended.variants.zeroBlur = {
      ...fixture.policies.extended.variants.zeroBlur,
      accepted: false,
      issues: [],
    };
    const result = deriveA2TiltedAggregate(makeApplication(), fixture);
    expect(result.accepted).toBe(false);
    expect(result.issues).toContain("fixture:legacy-excessive-footprint-fault-not-rejected-for-physical-and-local-response");
    expect(result.issues).toContain("fixture:extended-zero-blur-fault-not-rejected-for-local-response");
  });

  it("ignores a cached external PASS and fails closed on missing raw application and fixture observations", () => {
    const root = mkdtempSync(join(tmpdir(), "a2-tilted-aggregate-"));
    try {
      const fixturePath = join(root, "fixture.json");
      writeFileSync(fixturePath, JSON.stringify({
        observation: { schema: "partial" },
        decision: { accepted: true, policies: { legacy: { accepted: true }, extended: { accepted: true } } },
      }));
      const result = evaluateA2TiltedAggregate(root, fixturePath);
      expect(result.accepted).toBe(false);
      expect(result.inputs?.cachedDecisionIgnored).toBe(true);
      expect(result.inputs?.evaluatedObservationSha256).toMatch(/^[a-f0-9]{64}$/);
      expect(result.issues).toContain("application:tilted-reference-assessment-not-qualified");
      expect(result.issues).toContain("fixture:controlled-tilted-response-assessment-not-qualified");
      expect(result.controlledResponse.issues).toContain("missing-producer-identity");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
