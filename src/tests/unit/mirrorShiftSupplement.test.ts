import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { executeMirrorShiftSupplement } from "../../../scripts/mirror-shift-supplement.mjs";
// @ts-expect-error Existing JavaScript helper has no declarations
import { compatibleQualifiedArtifactPaths, reviewedPreRq1OwnerManifest } from "../../../scripts/historical-source-execution.mjs";

const source = "a".repeat(40), tree = "b".repeat(40);
describe("selected-source Mirror Shift supplemental evidence", () => {
  it("runs both required lanes without workflow credentials and removes its worktree", () => {
    const tempRoot = mkdtempSync(join(tmpdir(), "vcs-mirror-test-"));
    const calls: { command: string; args: string[]; env: Record<string, string> }[] = [];
    const run = (command: string, args: string[], options: { env: Record<string, string> }) => {
      calls.push({ command, args, env: options.env });
      const result = args.join(" ") === `rev-parse ${source}^{tree}` || args.join(" ") === "rev-parse HEAD^{tree}" ? tree : args.join(" ") === "rev-parse HEAD" ? source : args[1]?.endsWith(":.github/workflows/mirror-shift-qualification.yml") ? "28afdd9eed1d88749cf3956233ffdb04f30090a9" : "";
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
      stdout: args.join(" ") === `rev-parse ${source}^{tree}` || args.join(" ") === "rev-parse HEAD^{tree}" ? tree : args.join(" ") === "rev-parse HEAD" ? source : args[1]?.endsWith(":.github/workflows/mirror-shift-qualification.yml") ? "28afdd9eed1d88749cf3956233ffdb04f30090a9" : "" });
    try {
      expect(() => executeMirrorShiftSupplement({ source, tree }, { run, tempRoot })).toThrow(/mirror-supplement-command-failed:npm[\s\S]*browser diagnostic/);
      expect(readdirSync(tempRoot)).toEqual([]);
    } finally { rmSync(tempRoot, { recursive: true, force: true }); }
  });
  it("runs only a missing gather lane", () => {
    const tempRoot = mkdtempSync(join(tmpdir(), "vcs-mirror-test-"));
    const calls: string[][] = [];
    const run = (_command: string, args: string[]) => { calls.push(args); return { status: 0,
      stdout: args.join(" ") === `rev-parse ${source}^{tree}` || args.join(" ") === "rev-parse HEAD^{tree}" ? tree : args.join(" ") === "rev-parse HEAD" ? source : args[1]?.endsWith(":.github/workflows/mirror-shift-qualification.yml") ? "28afdd9eed1d88749cf3956233ffdb04f30090a9" : "passed" }; };
    try {
      // Empty status output is required for the clean-checkout assertion.
      const cleanRun = (command: string, args: string[]) => args[0] === "status" ? { status: 0, stdout: "" } : run(command, args);
      const result = executeMirrorShiftSupplement({ source, tree }, { run: cleanRun, tempRoot, lanes: { reflection: false, sharedGather: true } });
      expect(result).toMatchObject({ reflection: "NOT_RUN", sharedGather: "EXECUTED" });
      expect(calls.some((args) => args.includes("mirror-shift-reflection"))).toBe(false);
      expect(calls.some((args) => args.includes("src/tests/e2e/ground-glass-dof-stability.spec.ts"))).toBe(true);
    } finally { rmSync(tempRoot, { recursive: true, force: true }); }
  });
  it.each(["complete", "failed control", "changed dependency", "local-only workflow"])("executes the selected seeded gather contract: %s", (scenario) => {
    const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
    const ref = scenario === "local-only workflow" ? "HEAD" : "307676ca7acb7147ba1f859f387f50ec39547801";
    const selected = { source: git("rev-parse", ref), tree: git("rev-parse", ref + "^{tree}") };
    const tempRoot = mkdtempSync(join(tmpdir(), "vcs-mirror-test-"));
    const executedSeeds: string[] = [];
    const browserCommands: string[][] = [];
    const run = (command: string, args: string[], { env }: { env: Record<string, string> }) => {
      if (command === "git") {
        if (args[0] !== "rev-parse") return { status: 0, stdout: "" };
        if (scenario === "changed dependency" && args.at(-1)?.endsWith(":src/tests/e2e/helpers/groundGlassStabilityTap.ts")) {
          return { status: 0, stdout: "0".repeat(40) };
        }
        // The trapped worktree represents the selected historical checkout.
        return { status: 0, stdout: git(...args.map(arg => arg.replace(/^HEAD/, selected.source))) };
      }
      browserCommands.push(args);
      if (args[0] === "ci") return { status: 0, stdout: "" };
      const seed = env.GROUND_GLASS_STABILITY_SEED;
      if (seed) {
        executedSeeds.push(seed);
        expect(env.PLAYWRIGHT_SOFTWARE_RENDERER_STANDARD).toBe("1");
        expect(args).toContain("src/tests/e2e/ground-glass-dof-stability.spec.ts");
      }
      if (command === "npx") {
        expect(args).toContain("--grep");
        expect(args).toContain("--retries=0");
        return { status: 0, stdout: `Ground Glass seeded stability evidence {"seed":"${seed}","requestId":"fixture"}` };
      }
      if (seed) return { status: 0, stdout: "PASS: Playwright Chromium: ground-glass-dof-stability.spec.ts" };
      expect(args).toEqual(["run", "render-quality:rq3a:verify"]);
      return { status: scenario === "failed control" ? 1 : 0, stdout: "Ground Glass DOF depth-edge fixture: {}\n1 passed" };
    };
    try {
      const execute = () => executeMirrorShiftSupplement(selected, { run, tempRoot, lanes: { reflection: false, sharedGather: true } });
      if (scenario === "local-only workflow") {
        expect(execute).toThrow("mirror-supplement-unreviewed-workflow");
        expect(browserCommands).toEqual([]);
        expect(readdirSync(tempRoot)).toEqual([]);
        return;
      }
      if (scenario === "complete") {
        expect(execute()).toMatchObject({ ...selected, reflection: "NOT_RUN", sharedGather: "EXECUTED",
          details: { controlsLog: expect.stringContaining("depth-edge fixture") } });
      } else {
        expect(execute).toThrow(scenario === "failed control" ? /command-failed:npm/ : /dependency:.*groundGlassStabilityTap/);
      }
      if (scenario === "changed dependency") expect(browserCommands).toEqual([]);
      else expect(executedSeeds).toEqual(["2326068016", "1308956167", "2216828045", "2706139994"]);
      expect(readdirSync(tempRoot)).toEqual([]);
    } finally { rmSync(tempRoot, { recursive: true, force: true }); }
  });

});

describe("initial qualification policy compatibility", () => {
  it("allows only the reviewed qualification path additions", () => {
    // Exercise the actual initial qualification policy, prior to later
    // owner registrations. Current-source compatibility uses exact blob edges.
    const initial = reviewedPreRq1OwnerManifest(readFileSync("scripts/historical-evidence-manifest.json"));
    expect(initial?.blob).toBe("2aec92a04f57065a0275ed6ce72a55d562e16090");
    const current = initial.manifest;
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
