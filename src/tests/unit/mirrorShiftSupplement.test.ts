import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { executeMirrorShiftSupplement } from "../../../scripts/mirror-shift-supplement.mjs";
import { readFileSync } from "node:fs";
// @ts-expect-error Existing JavaScript helper has no declarations
import { compatibleQualifiedArtifactPaths } from "../../../scripts/historical-source-execution.mjs";

const source = "a".repeat(40), tree = "b".repeat(40);
describe("selected-source Mirror Shift supplemental evidence", () => {
  it("runs both required lanes without workflow credentials and removes its worktree", () => {
    const tempRoot = mkdtempSync(join(tmpdir(), "vcs-mirror-test-"));
    const calls: { command: string; args: string[]; env: Record<string, string> }[] = [];
    const run = (command: string, args: string[], options: { env: Record<string, string> }) => {
      calls.push({ command, args, env: options.env });
      const result = args.join(" ") === `rev-parse ${source}^{tree}` || args.join(" ") === "rev-parse HEAD^{tree}" ? tree : args.join(" ") === "rev-parse HEAD" ? source : "";
      return { status: 0, stdout: result };
    };
    try {
      expect(executeMirrorShiftSupplement({ source, tree }, { run, tempRoot, environment: { PATH: "/bin", GH_TOKEN: "secret", GITHUB_OUTPUT: "untrusted" } })).toMatchObject({ reflection: "EXECUTED", sharedGather: "EXECUTED" });
      const npm = calls.filter((c) => c.command === "npm");
      expect(npm).toHaveLength(3);
      expect(npm.every((c) => !("GH_TOKEN" in c.env) && !("GITHUB_OUTPUT" in c.env))).toBe(true);
      expect(npm[1].args).toContain("mirror-shift-reflection");
      expect(npm[1].args).toContain("--verbose");
      expect(npm[2].args).toContain("src/tests/e2e/ground-glass-dof-stability.spec.ts");
      expect(npm[2].args).toContain("--verbose");
      expect(calls.at(-1)?.args.slice(0, 3)).toEqual(["worktree", "remove", "--force"]);
      expect(readdirSync(tempRoot)).toEqual([]);
    } finally { rmSync(tempRoot, { recursive: true, force: true }); }
  });
  it("fails closed on a failed browser run and still cleans up", () => {
    const tempRoot = mkdtempSync(join(tmpdir(), "vcs-mirror-test-"));
    const run = (command: string, args: string[]) => ({ status: command === "npm" && args.includes("mirror-shift-reflection") ? 1 : 0, stderr: command === "npm" && args.includes("mirror-shift-reflection") ? "browser diagnostic" : "",
      stdout: args.join(" ") === `rev-parse ${source}^{tree}` || args.join(" ") === "rev-parse HEAD^{tree}" ? tree : args.join(" ") === "rev-parse HEAD" ? source : "" });
    try {
      expect(() => executeMirrorShiftSupplement({ source, tree }, { run, tempRoot })).toThrow(/mirror-supplement-command-failed:npm[\s\S]*browser diagnostic/);
      expect(readdirSync(tempRoot)).toEqual([]);
    } finally { rmSync(tempRoot, { recursive: true, force: true }); }
  });
  it("runs only a missing gather lane", () => {
    const tempRoot = mkdtempSync(join(tmpdir(), "vcs-mirror-test-"));
    const calls: string[][] = [];
    const run = (_command: string, args: string[]) => { calls.push(args); return { status: 0,
      stdout: args.join(" ") === `rev-parse ${source}^{tree}` || args.join(" ") === "rev-parse HEAD^{tree}" ? tree : args.join(" ") === "rev-parse HEAD" ? source : "passed" }; };
    try {
      // Empty status output is required for the clean-checkout assertion.
      const cleanRun = (command: string, args: string[]) => args[0] === "status" ? { status: 0, stdout: "" } : run(command, args);
      const result = executeMirrorShiftSupplement({ source, tree }, { run: cleanRun, tempRoot, lanes: { reflection: false, sharedGather: true } });
      expect(result).toMatchObject({ reflection: "NOT_RUN", sharedGather: "EXECUTED" });
      expect(calls.some((args) => args.includes("mirror-shift-reflection"))).toBe(false);
      expect(calls.some((args) => args.includes("src/tests/e2e/ground-glass-dof-stability.spec.ts"))).toBe(true);
    } finally { rmSync(tempRoot, { recursive: true, force: true }); }
  });
});

describe("initial qualification policy compatibility", () => {
  it("allows only the reviewed qualification path additions", () => {
    const current = JSON.parse(readFileSync("scripts/historical-evidence-manifest.json", "utf8"));
    const previous = structuredClone(current);
    previous.sharedQualificationPaths = previous.sharedQualificationPaths.filter((path: string) => !["scripts/mirror-shift-run-evidence.mjs", "scripts/mirror-shift-run-evidence.d.mts", "scripts/mirror-shift-supplement.mjs", "scripts/mirror-shift-supplement.d.mts", "scripts/qualified-artifact-issuer.mjs", "scripts/qualified-artifact-verify.mjs", "scripts/qualified-artifact-invalidations.json", "src/tests/unit/mirrorShiftRunEvidence.test.ts", "src/tests/unit/mirrorShiftSupplement.test.ts", "src/tests/unit/qualifiedArtifactVerify.test.ts"].includes(path));
    expect(compatibleQualifiedArtifactPaths(previous, current)).toBe(true);
    const beforeStudio = structuredClone(previous);
    beforeStudio.ordinaryCiPaths = beforeStudio.ordinaryCiPaths.filter((entry: { path: string }) => entry.path !== "src/render/MirrorShiftStudioRoom.ts");
    expect(compatibleQualifiedArtifactPaths(beforeStudio, current)).toBe(true);
    const extra = structuredClone(current); extra.sharedQualificationPaths.push("scripts/unreviewed.mjs");
    expect(compatibleQualifiedArtifactPaths(previous, extra)).toBe(false);
    const altered = structuredClone(current); altered.broadFallback = "invalid";
    expect(compatibleQualifiedArtifactPaths(previous, altered)).toBe(false);
    const alteredOwner = structuredClone(current);
    alteredOwner.ordinaryCiPaths.find((entry: { path: string }) => entry.path === "src/render/MirrorShiftStudioRoom.ts").owner = "ordinary-ci:unit-tests";
    expect(compatibleQualifiedArtifactPaths(beforeStudio, alteredOwner)).toBe(false);
    const pin = structuredClone(current); pin.sourcePins[0].sha = "0".repeat(40);
    expect(compatibleQualifiedArtifactPaths(previous, pin)).toBe(false);
    const validator = structuredClone(current); validator.families[0].commands[0].name = "changed";
    expect(compatibleQualifiedArtifactPaths(previous, validator)).toBe(false);
    const removed = structuredClone(current); removed.sharedQualificationPaths.shift();
    expect(compatibleQualifiedArtifactPaths(previous, removed)).toBe(false);
  });
});
