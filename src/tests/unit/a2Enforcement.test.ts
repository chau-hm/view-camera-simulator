import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
// @ts-expect-error JavaScript dependency without declarations
import { load } from "js-yaml";
import { describe, expect, it, vi } from "vitest";
// @ts-expect-error Plain JavaScript CI entry point.
import { eventCandidate, requireA2 } from "../../../scripts/require-a2-qualification.mjs";

const commit = "a".repeat(40), base = "b".repeat(40), feature = "c".repeat(40), tree = "d".repeat(40);
const ref = "refs/heads/production";
const push = { eventName: "push", ref, commit, event: { after: commit, ref } };
const proof = { promotedSourceSha: base, sourceTreeSha: tree, destinationTreeSha: tree,
  eventAfterSha: commit, sourceIsVerifiedMainAncestor: true };

describe("A2 exact event selection", () => {
  it.each(["refs/heads/main", "refs/heads/feature/scene"])("uses the pushed SHA on %s", (ref) => {
    const input = { ...push, ref, event: { after: commit, ref }, report: { releaseProof: proof } };
    expect(eventCandidate(input)).toEqual({ source: commit });
    expect(() => eventCandidate({ ...input, commit: feature })).toThrow("push-mismatch");
  });
  it("binds the PR merge to both event parents in order", () => {
    const event = { pull_request: { base: { sha: base }, head: { sha: feature } } };
    expect(eventCandidate({ eventName: "pull_request", commit, event })).toEqual({ source: commit, base, feature });
    expect(() => eventCandidate({ eventName: "pull_request", commit, event: {} })).toThrow("parents-unavailable");
  });
  it("selects only the promoted source from the verified production event", () => {
    expect(eventCandidate({ ...push, report: { releaseProof: proof } })).toEqual({ source: base, tree, release: true });
    for (const mutation of [{ eventAfterSha: base }, { sourceIsVerifiedMainAncestor: false },
      { destinationTreeSha: feature }, { promotedSourceSha: "" }]) {
      expect(() => eventCandidate({ ...push, report: { releaseProof: { ...proof, ...mutation } } })).toThrow("release-proof");
    }
    expect(() => eventCandidate(push)).toThrow("release-proof");
  });
  it("never exempts an ordinary source from the registry requirement", async () => {
    const source = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    vi.stubEnv("A2_AUTHORITY_REGISTRY", "");
    try {
      await expect(requireA2({ source })).rejects.toThrow("authority-unconfigured");
      await expect(requireA2({ source, release: true, tree })).rejects.toThrow("source-mismatch");
    } finally { vi.unstubAllEnvs(); }
  });
});

type Step = { name?: string; run?: string; env?: Record<string, string>; if?: string };
type Job = { steps?: Step[]; if?: string; permissions?: Record<string, string> };
function workflow(name: string) {
  return (load(readFileSync(".github/workflows/" + name + ".yml", "utf8")) as { jobs: Record<string, Job> }).jobs;
}

it("keeps source admission on deduplicated pushes and wires both release callers", () => {
  const historical = workflow("pages")["historical-qualification"]!;
  expect(historical.if).not.toContain("covered-by-pr");
  expect(historical.if).toContain("no-commit");
  expect(historical.permissions?.actions).toBe("read");
  for (const [name, command] of [["historical-qualification", "require-a2-qualification.mjs"],
    ["release-preparation", "release-preparation.mjs prepare"], ["qualified-artifact", "qualified-artifact-issuer.mjs"]] as const) {
    const steps = Object.values(workflow(name)).flatMap(job => job.steps ?? []);
    const gate = steps.find(step => step.run?.trimEnd().endsWith("node scripts/" + command));
    if (name === "historical-qualification") {
      const caller = execFileSync("git", ["hash-object", "--no-filters", "scripts/require-a2-qualification.mjs"], { encoding: "utf8" }).trim();
      expect(gate?.run).toContain('test "$(git hash-object --no-filters scripts/require-a2-qualification.mjs)" = "' + caller + '"');
      expect(gate?.if).toBe("github.event_name == 'pull_request' || github.event_name == 'push'");
    }
    expect(gate?.env?.GH_TOKEN).toBe("${{ github.token }}");
    for (const key of ["A2_AUTHORITY_REGISTRY", "A2_HISTORICAL_RELEASE_ASSET_ID", "A2_HISTORICAL_EVIDENCE_ARTIFACT_ID"]) {
      expect(gate?.env?.[key]).toBe("${{ vars." + key + " }}");
    }
  }
});
