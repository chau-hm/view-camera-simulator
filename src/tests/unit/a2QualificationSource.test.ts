import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
// @ts-expect-error The operational CLI is plain JavaScript.
import { qualificationSource } from "../../../scripts/ground-glass-a2/qualification-source.mjs";

it("distinguishes a feature, PR merge and canonical squash even when their trees match", () => {
  const root = mkdtempSync(join(tmpdir(), "a2-integration-"));
  const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
  try {
    git("init", "-q", "-b", "main");
    git("config", "user.name", "A2 fixture");
    git("config", "user.email", "fixture@example.invalid");
    git("commit", "--allow-empty", "-qm", "base");
    const base = git("rev-parse", "HEAD");
    git("switch", "-qc", "feature");
    writeFileSync(join(root, "scene"), "candidate");
    git("add", "scene");
    git("commit", "-qm", "feature");
    const feature = git("rev-parse", "HEAD");
    git("switch", "-q", "main");
    git("merge", "--no-ff", "-qm", "synthetic merge", feature);
    const merge = git("rev-parse", "HEAD");
    const tree = git("rev-parse", "HEAD^{tree}");
    const squash = git("commit-tree", tree, "-p", base, "-m", "squash");
    expect(qualificationSource(root, merge, { base, feature })).toEqual({ source: merge, tree, parents: [base, feature] });
    expect(qualificationSource(root, squash)).toEqual({ source: squash, tree, parents: [base] });
    expect(qualificationSource(root, feature).source).not.toBe(squash);
    expect(() => qualificationSource(root, squash, { base, feature })).toThrow("merge-stale");
    expect(() => qualificationSource(root, merge, { base: feature, feature: base })).toThrow("merge-stale");
  } finally { rmSync(root, { recursive: true, force: true }); }
});
