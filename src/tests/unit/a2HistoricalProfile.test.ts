// @vitest-environment node
import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  A2_HISTORICAL_PROFILE,
  authenticateA2HistoricalEvidence,
  authenticateA2HistoricalProfile,
} from "../../../scripts/ground-glass-a2/historical-profile.mjs";

const profile = A2_HISTORICAL_PROFILE;
const compare = (left: readonly string[], right: readonly string[]) => left.join("\0") === right.join("\0");

describe("immutable A2 source and replay identity", () => {
  it("authenticates original parents, exact source diffs, and the whole-tree squash incorporation", () => {
    const proof = authenticateA2HistoricalProfile();
    expect(proof).toMatchObject({
      source: "7d781fc9592dc976c7c6185ca4228167abfda0f4",
      tree: "32cb5792d0a51bb7da439b0bf42f5d7c2caba165",
      producerAncestryVerified: [
        "dc9f4983616e7b741e65f2c35fe01f9e8fd15908",
        "6b95c8d15efd03cea603de8ae27887f9c765edd0",
        "18afdcfd468b3bcc602f7b42c003bf5189e52ede",
      ],
      rawDiffSha256: "338d0ff89415a986b602e4b10bc315b01e2c0af9195bfaee9d2e9fce2f742253",
      incorporation: {
        reviewedFeature: "1240d3e04f970961c28243e067ac48b35fe195aa",
        canonicalIntegration: "4f3419bdc0a94854ec133a0446ee7128ad07ff8d",
        tree: "1d0905dd0f19f85401478cd6874b76f8ea18060a",
      },
    });
  });

  const mutations = [
    { label: "producer commit", match: (args: string[]) => compare(args, ["rev-parse", "--verify", `${profile.resetProducer}^{commit}`]), reason: /historical commit mismatch/ },
    { label: "producer tree", match: (args: string[]) => compare(args, ["rev-parse", "--verify", `${profile.resetProducer}^{tree}`]), reason: /historical tree mismatch/ },
    { label: "producer blob", match: (args: string[]) => compare(args, ["rev-parse", "--verify", `${profile.resetProducer}:src/render/GroundGlassRTT.tsx`]), reason: /historical blob mismatch/ },
    { label: "reviewed integration tree", match: (args: string[]) => compare(args, ["rev-parse", "--verify", `${profile.source}^{tree}`]), reason: /historical tree mismatch/ },
    { label: "reviewed integration evaluator", match: (args: string[]) => compare(args, ["show", `${profile.source}:scripts/ground-glass-a2/assess-pilot.mjs`]), reason: /evaluator blob mismatch/ },
    { label: "parent topology", match: (args: string[]) => compare(args, ["merge-base", "--is-ancestor", profile.tiltedFixtureProducer, profile.source]), reason: /producer parent graph unavailable/ },
    { label: "raw source diff", match: (args: string[]) => args[0] === "diff" && args.includes(profile.tiltedProducer), reason: /historical raw source diff mismatch/ },
    { label: "canonical origin", match: (args: string[]) => compare(args, ["remote", "get-url", "origin"]), reason: /canonical origin required/ },
  ];

  it.each(mutations)("rejects altered $label", ({ label, match, reason }) => {
    let exercised = false;
    const run = ((command: string, args: string[], options: SpawnSyncOptions) => {
      expect(args[0]).toBe("--no-replace-objects");
      expect(options.env).toMatchObject({ GIT_NO_REPLACE_OBJECTS: "1", GIT_GRAFT_FILE: devNull });
      const result = spawnSync(command, args, options);
      if (!match(args.slice(1))) return result;
      expect(result.status).toBe(0);
      exercised = true;
      if (label === "parent topology") return { ...result, status: 1 };
      const wrongBytes = label === "producer blob" ? "44b7cdb072f402ca635a49d75d004d5cc2398f0b" : profile.canonicalIntegration;
      return { ...result, stdout: typeof result.stdout === "string" ? wrongBytes : Buffer.from(wrongBytes) };
    }) as typeof spawnSync;
    expect(() => authenticateA2HistoricalProfile({ run })).toThrow(reason);
    expect(exercised).toBe(true);
  });

  it("fails closed on unavailable or replaced replay manifests", () => {
    const temp = mkdtempSync(join(tmpdir(), "a2-historical-evidence-test-"));
    try {
      expect(() => authenticateA2HistoricalEvidence({ evidenceRoot: temp })).toThrow(/archive manifest unavailable/);
      const archive = join(temp, "fa2-reset-recapture-dc9f4983");
      mkdirSync(archive);
      writeFileSync(join(archive, "SHA256SUMS"), `${"0".repeat(64)}  final-historical/legacy-reset.json\n`);
      expect(() => authenticateA2HistoricalEvidence({ evidenceRoot: temp })).toThrow(/archive manifest digest mismatch/);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
});
