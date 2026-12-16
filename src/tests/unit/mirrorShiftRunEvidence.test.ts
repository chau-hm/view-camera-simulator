import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { assessMirrorShiftRun, findExecutedMirrorShiftRun, verifyBrowserSource, verifySeededGatherEvidence } from "../../../scripts/mirror-shift-run-evidence.mjs";

const source = "7a19cd887ca1cb5308d3e908ffdf7f749c8a9bee";
const blob = "28afdd9eed1d88749cf3956233ffdb04f30090a9";
const route = "Select current-head browser contracts";
const setup = "Install dependencies and Chromium";
const reflection = "Run Mirror Shift WebGL reflection qualification";
const gather = "Run ordinary Ground Glass gather qualification";
const steps = ["Checkout reviewed head", "Set up Node.js", route, setup, reflection, gather].map((name, i) => ({
  name, number: i + 1, status: "completed", conclusion: i < 3 ? "success" : "skipped",
}));
const log = (r: boolean, g: boolean) => `2026-11-29T11:52:50.3857589Z Inspected 10 changed paths. Mirror Shift reflection: ${r}. Shared gather: ${g}.\n`;
function fixture() {
  const run = { id: 42, run_attempt: 1, path: ".github/workflows/mirror-shift-qualification.yml", event: "push", head_branch: "main", head_sha: source,
    repository: { full_name: "chau-hm/view-camera-simulator" }, head_repository: { full_name: "chau-hm/view-camera-simulator" }, status: "completed", conclusion: "success" };
  const job = { id: 55, name: "reflection", run_id: 42, run_attempt: 1, head_sha: source, status: "completed", conclusion: "success", steps: structuredClone(steps) };
  return { source, workflowBlob: blob, run, attempt: 1, jobs: { total_count: 1, jobs: [job] }, routeLog: log(false, false) };
}
describe("source-bound Mirror Shift push evidence", () => {
  it("distinguishes a proven skipped push from cumulative qualification", () => {
    expect(assessMirrorShiftRun(fixture())).toMatchObject({ reflection: "NOT_APPLICABLE_TO_PUSH", sharedGather: "NOT_APPLICABLE_TO_PUSH", cumulativeQualification: "NOT_ESTABLISHED" });
  });
  it("accepts successful required browser steps", () => {
    const x = fixture(); x.routeLog = log(true, true);
    for (const step of x.jobs.jobs[0].steps) step.conclusion = "success";
    expect(assessMirrorShiftRun(x)).toMatchObject({ reflection: "EXECUTED", sharedGather: "EXECUTED" });
  });
  it.each(["failure", "skipped"])("rejects a required reflection step with %s conclusion", (conclusion) => {
    const x = fixture(); x.routeLog = log(true, false); x.jobs.jobs[0].steps[3].conclusion = "success"; x.jobs.jobs[0].steps[4].conclusion = conclusion;
    expect(() => assessMirrorShiftRun(x)).toThrow();
  });
  it("rejects the wrong source, unreviewed workflow, and missing routing evidence", () => {
    for (const mutate of [
      (x: ReturnType<typeof fixture>) => { x.run.head_sha = "0".repeat(40); },
      (x: ReturnType<typeof fixture>) => { x.workflowBlob = "0".repeat(40); },
      (x: ReturnType<typeof fixture>) => { x.routeLog = ""; },
      (x: ReturnType<typeof fixture>) => { x.jobs.total_count = 2; },
      (x: ReturnType<typeof fixture>) => { x.routeLog += x.routeLog; },
      (x: ReturnType<typeof fixture>) => { x.jobs.jobs[0].id = 0; },
      (x: ReturnType<typeof fixture>) => { x.jobs.jobs[0].steps[0].conclusion = "skipped"; },
      (x: ReturnType<typeof fixture>) => { x.jobs.jobs[0].steps[1].number = x.jobs.jobs[0].steps[0].number; },
      (x: ReturnType<typeof fixture>) => { x.jobs.jobs.push(structuredClone(x.jobs.jobs[0])); x.jobs.total_count = 2; },
    ]) { const x = fixture(); mutate(x); expect(() => assessMirrorShiftRun(x)).toThrow(); }
  });
  it("rejects inconsistent routing and skipped required gather", () => {
    const x = fixture(); x.routeLog = log(false, true); expect(() => assessMirrorShiftRun(x)).toThrow();
    x.routeLog = log(true, true); x.jobs.jobs[0].steps[3].conclusion = "success"; x.jobs.jobs[0].steps[4].conclusion = "success";
    expect(() => assessMirrorShiftRun(x)).toThrow();
  });
});

describe("reuse of exact-source browser runs", () => {
  function evidence(executed: boolean) {
    const x = fixture();
    if (executed) for (const step of x.jobs.jobs[0].steps) step.conclusion = "success";
    x.routeLog = log(executed, executed);
    const calls: string[] = [];
    const runCommand = (_command: string, args: string[]) => {
      const endpoint = args.at(-1) ?? ""; calls.push(endpoint);
      if (args.includes("--slurp")) return Buffer.from(JSON.stringify([{ total_count: 1, workflow_runs: [x.run] }]));
      if (endpoint.includes("/jobs?")) return Buffer.from(JSON.stringify(x.jobs));
      if (endpoint.endsWith("/logs")) return Buffer.from(endpoint.includes("/steps/3/") ? x.routeLog : "browser output");
      return Buffer.from(JSON.stringify(x.run));
    };
    return { x, calls, runCommand };
  }
  it("reuses both executed lanes only for the exact source", () => {
    const f = evidence(true);
    const result = findExecutedMirrorShiftRun({ source, tree: "b".repeat(40), workflowBlob: blob }, { runCommand: f.runCommand });
    expect(result).toMatchObject({ status: "MIRROR_SHIFT_SOURCE_RUN_VERIFIED", source, reflection: "EXECUTED", sharedGather: "EXECUTED" });
    expect(f.calls.filter((call) => call.endsWith("/logs"))).toHaveLength(3);
    f.x.run.head_sha = "0".repeat(40);
    expect(findExecutedMirrorShiftRun({ source, tree: "b".repeat(40), workflowBlob: blob }, { runCommand: f.runCommand })).toBeNull();
  });
  it("falls back to supplementation for skipped lanes or unavailable metadata", () => {
    const f = evidence(false);
    expect(findExecutedMirrorShiftRun({ source, tree: "b".repeat(40), workflowBlob: blob }, { runCommand: f.runCommand })).toBeNull();
    expect(findExecutedMirrorShiftRun({ source, tree: "b".repeat(40), workflowBlob: blob }, { runCommand: () => { throw new Error("API unavailable"); } })).toBeNull();
    f.x.run.conclusion = "failure";
    expect(findExecutedMirrorShiftRun({ source, tree: "b".repeat(40), workflowBlob: blob }, { runCommand: f.runCommand })).toBeNull();
  });
  it("retains an executed reflection lane while leaving a skipped gather lane for supplementation", () => {
    const f = evidence(true); f.x.routeLog = log(true, false); f.x.jobs.jobs[0].steps[5].conclusion = "skipped";
    const result = findExecutedMirrorShiftRun({ source, tree: "b".repeat(40), workflowBlob: blob }, { runCommand: f.runCommand });
    expect(result).toMatchObject({ reflection: "EXECUTED", sharedGather: "NOT_APPLICABLE_TO_PUSH" });
    expect(f.calls.filter((call) => call.endsWith("/logs"))).toHaveLength(2);
  });
});

describe("PR #411 seeded browser evidence", () => {
  const workflowBlob = "28cdb0cd1ba372f3ddb357851374fa2dfe610ac2";
  const controls = "Run Ground Glass optical-response fault controls";
  it("requires actual control execution whenever the seeded gather lane runs", () => {
    const x = fixture();
    x.workflowBlob = workflowBlob;
    x.routeLog = log(true, true);
    for (const step of x.jobs.jobs[0].steps) step.conclusion = "success";
    expect(() => assessMirrorShiftRun(x)).toThrow(/step:Run Ground Glass optical-response/);
    x.jobs.jobs[0].steps.push({ name: controls, number: 7, status: "completed", conclusion: "success" });
    expect(assessMirrorShiftRun(x).sharedGather).toBe("EXECUTED");
    x.jobs.jobs[0].steps[6].conclusion = "skipped";
    expect(() => assessMirrorShiftRun(x)).toThrow(/step:Run Ground Glass optical-response/);
    x.routeLog = log(true, false);
    x.jobs.jobs[0].steps[5].conclusion = "skipped";
    expect(assessMirrorShiftRun(x).sharedGather).toBe("NOT_APPLICABLE_TO_PUSH");
  });

  it("rejects missing seed evidence, missing focused completion and missing control output", () => {
    const seedLines = ["1308956167", "2216828045", "2706139994"].map((seed) =>
      `Ground Glass seeded stability evidence {"seed":"${seed}","requestId":"example"}`);
    const focused = "PASS: Playwright Chromium: ground-glass-dof-stability.spec.ts";
    const controlLog = "Ground Glass DOF depth-edge fixture: {}\n1 passed (9s)";
    const complete = [focused, ...seedLines].join("\n");
    expect(() => verifySeededGatherEvidence(complete, controlLog)).not.toThrow();
    for (const line of [focused, ...seedLines]) {
      expect(() => verifySeededGatherEvidence(complete.replace(line, ""), controlLog)).toThrow(/seeded-gather/);
    }
    expect(() => verifySeededGatherEvidence(complete, "1 passed")).toThrow(/optical-response-controls/);
  });
});

describe("A2 exact seeded source profile", () => {
  it("accepts the pinned A2 and canonical sources and rejects mutated A2 dependencies", () => {
    const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
    const workflow = "28cdb0cd1ba372f3ddb357851374fa2dfe610ac2";
    for (const ref of ["HEAD", "7d781fc9592dc976c7c6185ca4228167abfda0f4", "bd116ad2eb40959d298e6fa78c24a8907b1bdf37"]) {
      const source = git("rev-parse", ref), tree = git("rev-parse", `${ref}^{tree}`);
      expect(() => verifyBrowserSource({ source, tree }, workflow)).not.toThrow();
    }
    const source = git("rev-parse", "HEAD"), tree = git("rev-parse", "HEAD^{tree}");
    for (const path of ["src/tests/e2e/helpers/groundGlassStabilityTap.ts", "src/render/GroundGlassRenderSurface.tsx", "src/render/groundGlassFrameRequest.ts", "src/render/sceneSubjectRegistry.tsx"]) {
      const runCommand = (_command: string, args: string[]) => args.at(-1) === `${source}:${path}` ? "0".repeat(40) : git(...args);
      expect(() => verifyBrowserSource({ source, tree }, workflow, { runCommand })).toThrow(/dependency:/);
    }
  });
  it("accepts both complete Local CI generations and rejects every mixed tuple", () => {
    const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
    const source = git("rev-parse", "HEAD"), tree = git("rev-parse", "HEAD^{tree}");
    const workflow = "28cdb0cd1ba372f3ddb357851374fa2dfe610ac2";
    const previous: Record<string, string> = {
      "scripts/ci-local.mjs": "7d9bd70b109309c12f534e701c4d95a7aa1e07b4",
      "scripts/local-ci/selection.mjs": "2fd4b14556e27f3818ae7c77419cd2117626ce06",
      "scripts/local-ci/reporting.mjs": "4eee685234a6eab396000d9031fc9f1ce9f22da3",
    };
    const paths = Object.keys(previous);
    const current = paths.map((path) => git("hash-object", path));
    const verify = (mask: number) => verifyBrowserSource({ source, tree }, workflow, {
      runCommand: (_command: string, args: string[]) => {
        const path = args.at(-1)!.slice(source.length + 1);
        const index = paths.indexOf(path);
        if (index < 0) return git(...args);
        return mask & (1 << index) ? current[index] : previous[path];
      },
    });
    expect(() => verify(0)).not.toThrow();
    expect(() => verify(7)).not.toThrow();
    for (let mask = 1; mask < 7; mask++) expect(() => verify(mask)).toThrow(/dependency:/);
  });

  it("accepts the exact RQ1-A extension and rejects a mixed route, changed test helper, or wrong tree", () => {
    const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
    const source = git("rev-parse", "HEAD"), tree = git("rev-parse", "HEAD^{tree}");
    const workflow = "28cdb0cd1ba372f3ddb357851374fa2dfe610ac2";
    const candidates: Record<string, string> = {
      "scripts/local-ci/selection.mjs": "2fd4b14556e27f3818ae7c77419cd2117626ce06",
      "package.json": "77fa4ffdc163dd2c66020b42350af128b1d90a61",
      "scripts/local-ci/owners.json": "08ef650b35b5fa63501a6151e10e8904cc50a889",
      "scripts/ci-local.mjs": "ce202075568c5ad01596810d5a2f5d0c6d52b5b4",
      "scripts/local-ci/reporting.mjs": "17f8e55ffab2ae1da58d9cae3cf3c3174c396936",
    };
    const resolver = (overrides: Record<string, string> = {}) => (_command: string, args: string[]) => {
      const ref = args.at(-1)!;
      const path = ref.slice(source.length + 1);
      return overrides[path] ?? candidates[path] ?? git(...args);
    };
    expect(() => verifyBrowserSource({ source, tree }, workflow, { runCommand: resolver() })).not.toThrow();
    for (const [path, blob] of Object.entries({
      "scripts/local-ci/owners.json": "f67d3f8ed08756771e4226d7acd7be3d11a6852f",
      "src/tests/e2e/helpers/groundGlassStabilityTap.ts": "0".repeat(40),
    })) {
      expect(() => verifyBrowserSource({ source, tree }, workflow, { runCommand: resolver({ [path]: blob }) }))
        .toThrow(new RegExp(`dependency:${path.replaceAll(".", "\\.")}`));
    }
    expect(() => verifyBrowserSource({ source, tree }, workflow, { runCommand: resolver({ "package.json": "f".repeat(40) }) }))
      .toThrow(/dependency:/);
    expect(() => verifyBrowserSource({ source, tree: "0".repeat(40) }, workflow, { runCommand: resolver() }))
      .toThrow(/source-profile/);
    expect(() => verifyBrowserSource({ source, tree }, "0".repeat(40), { runCommand: resolver() }))
      .toThrow(/source-profile/);
  });

});
