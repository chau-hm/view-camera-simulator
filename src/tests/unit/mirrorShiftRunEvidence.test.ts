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
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const workflow = "28cdb0cd1ba372f3ddb357851374fa2dfe610ac2";
  const pinned = {
    source: "7d781fc9592dc976c7c6185ca4228167abfda0f4",
    tree: "32cb5792d0a51bb7da439b0bf42f5d7c2caba165",
  };
  const registry = "src/render/sceneSubjectRegistry.tsx";
  const oblique = "0437d9e0da732841a3cd591a0ae4764122dcf134";
  const hasselblad = "7b019d78ad2204e3439c10a3ad03326ab2fdab9e";
  const specialty = {
    "scripts/ci-local.mjs": "78c7fcb4e0a9dda057a978e66478d548c9141d79",
    "scripts/local-ci/selection.mjs": "164e90b64fc7c55f3d595a1da3298ab99a15c4b3",
    "scripts/local-ci/reporting.mjs": "71e6d8594012583fa11bb97ceb54435845839c27",
  };
  const rq1a = {
    [registry]: oblique,
    "package.json": "77fa4ffdc163dd2c66020b42350af128b1d90a61",
    "scripts/local-ci/owners.json": "08ef650b35b5fa63501a6151e10e8904cc50a889",
    "scripts/ci-local.mjs": "ce202075568c5ad01596810d5a2f5d0c6d52b5b4",
    "scripts/local-ci/reporting.mjs": "17f8e55ffab2ae1da58d9cae3cf3c3174c396936",
  };

  // Overlay only the reviewed deltas on the A2 source fetched by CI. Cache
  // immutable Git reads across the matrix, never HEAD or verifier decisions.
  const reads = new Map<string, string>();
  const verifyFixture = (overrides: Record<string, string>) => verifyBrowserSource(pinned, workflow, {
    runCommand: (_command, args) => {
      const ref = args.at(-1)!;
      const path = ref.startsWith(`${pinned.source}:`) ? ref.slice(pinned.source.length + 1) : "";
      if (Object.hasOwn(overrides, path)) return overrides[path];
      if (!reads.has(ref)) reads.set(ref, git(...args));
      return reads.get(ref)!;
    },
  });

  it("verifies the final hosted profile, pinned A2 and canonical seeded sources directly from Git", () => {
    for (const ref of ["307676ca7acb7147ba1f859f387f50ec39547801", pinned.source, "bd116ad2eb40959d298e6fa78c24a8907b1bdf37"]) {
      const source = git("rev-parse", ref), tree = git("rev-parse", `${ref}^{tree}`);
      expect(() => verifyBrowserSource({ source, tree }, workflow)).not.toThrow();
    }
  });

  it("does not accept local-first HEAD as a historical hosted browser source", () => {
    const source = git("rev-parse", "HEAD"), tree = git("rev-parse", "HEAD^{tree}");
    expect(() => verifyBrowserSource({ source, tree }, workflow)).toThrow(/source-profile/);
  });

  it("binds the workflow, source and tree to the same commit", () => {
    const canonical = "bd116ad2eb40959d298e6fa78c24a8907b1bdf37";
    expect(() => verifyBrowserSource({ ...pinned, source: canonical }, workflow)).toThrow(/source-profile/);
    expect(() => verifyBrowserSource({ ...pinned, tree: "0".repeat(40) }, workflow)).toThrow(/source-profile/);
    expect(() => verifyBrowserSource(pinned, blob)).toThrow(/source-profile/); // recognized legacy workflow
    expect(() => verifyBrowserSource(pinned, "0".repeat(40))).toThrow(/source-profile/);
  });

  it("preserves both oblique runners but admits only the complete specialty runner for the 2000FC", () => {
    const entries = Object.entries(specialty);
    for (let mask = 0; mask < 8; mask++) {
      const runner = Object.fromEntries(entries.filter((_, index) => mask & (1 << index)));
      const historical = () => verifyFixture({ ...runner, [registry]: oblique });
      const successor = () => verifyFixture({ ...runner, [registry]: hasselblad });
      if (mask === 0 || mask === 7) expect(historical).not.toThrow();
      else expect(historical).toThrow(/dependency:/);
      if (mask === 7) expect(successor).not.toThrow();
      else expect(successor).toThrow(/dependency:/);
    }
    expect(() => verifyFixture({ ...rq1a, [registry]: hasselblad })).toThrow(/dependency:/);
  });

  it("rejects unreviewed registries, routing changes and altered A2 dependencies", () => {
    for (const path of [registry, "scripts/local-ci/owners.json", "src/tests/e2e/helpers/groundGlassStabilityTap.ts",
      "src/render/GroundGlassRenderSurface.tsx", "src/render/groundGlassFrameRequest.ts"]) {
      for (const profile of [{}, { ...specialty, [registry]: hasselblad }]) {
        expect(() => verifyFixture({ ...profile, [path]: "0".repeat(40) })).toThrow(/dependency:/);
      }
    }
  });

  const manifest = "scripts/historical-evidence-manifest.json";
  const router = "scripts/historical-evidence-routing.mjs";
  const owners = "scripts/local-ci/owners.json";
  const release = {
    [manifest]: "d35124757b9fa617fe47f6e5c08c3409bf6bfceb",
    [registry]: oblique,
    [owners]: "6d13bb9468cd1b32129afdcb1be0dd7e5f30bb0c",
    [router]: "19d87bdc45e8594cbe12990358411ce34b15bc25",
  };
  const integrated = {
    ...release, ...specialty, [registry]: hasselblad,
    [owners]: "01790f6d60aaa3668b9537bb6c17e226e7018fae",
    [router]: "992bb8f1c27a3034ee506797f959cbb4a1504d85",
  };

  it("admits the readiness pair only as a complete integrated release profile", () => {
    const surface = "src/render/GroundGlassRenderSurface.tsx";
    const host = "src/render/GroundGlassRenderHost.tsx";
    const original = {
      [surface]: "c781b01a618b9587e2ca7886a1af7e24c2b0bfe0",
      [host]: "7829d042259d5f741d34b1854813c759b3d861db",
    };
    const corrected = {
      [surface]: "66b4d6ab30d7e53e27322e6988dc6ef49e3a5513",
      [host]: "7ae98bf5a19fffa045c414a775098c7a27bbdf69",
    };
    for (const pair of [original, corrected]) {
      expect(() => verifyFixture({ ...integrated, ...pair })).not.toThrow();
      for (const path of [surface, host] as const) {
        const other = pair === original ? corrected : original;
        for (const value of [other[path], "0".repeat(40), ""]) {
          expect(() => verifyFixture({ ...integrated, ...pair, [path]: value })).toThrow(/dependency:/);
        }
      }
    }
    const olderProfiles: Record<string, string>[] = [
      {}, { [registry]: oblique }, rq1a, { ...specialty, [registry]: oblique },
      { ...specialty, [registry]: hasselblad }, release,
    ];
    for (const older of olderProfiles) {
      expect(() => verifyFixture({ ...older, ...corrected })).toThrow(/dependency:/);
    }
    for (const path of [manifest, router, owners, registry, ...Object.keys(specialty)]) {
      expect(() => verifyFixture({ ...integrated, ...corrected, [path]: "0".repeat(40) })).toThrow(/dependency:/);
    }
  });

  it("keeps each release owner on its exact registry, router and complete runner", () => {
    for (const profile of [release, integrated]) {
      expect(() => verifyFixture(profile)).not.toThrow();
      for (const field of [registry, owners, router]) {
        const other = profile === release ? integrated : release;
        expect(() => verifyFixture({ ...profile, [field]: other[field as keyof typeof release] })).toThrow(/dependency:/);
      }
      expect(() => verifyFixture({ ...profile, [owners]: "f67d3f8ed08756771e4226d7acd7be3d11a6852f" })).toThrow(/dependency:/);
      expect(() => verifyFixture({ ...profile, [manifest]: "5637b80b67a757427335ac293c8b2820e9789bed" })).toThrow(/dependency:/);
    }
    for (const path of Object.keys(specialty)) {
      expect(() => verifyFixture({ ...integrated, [path]: git("rev-parse", `${pinned.source}:${path}`) })).toThrow(/dependency:/);
    }
    expect(() => verifyFixture({ ...release, ...specialty })).toThrow(/dependency:/);
  });

  it("accepts the exact RQ1-A extension and rejects a mixed route or changed test helper", () => {
    expect(() => verifyFixture(rq1a)).not.toThrow();
    for (const [path, value] of Object.entries({
      "scripts/local-ci/owners.json": "f67d3f8ed08756771e4226d7acd7be3d11a6852f",
      "src/tests/e2e/helpers/groundGlassStabilityTap.ts": "0".repeat(40),
    })) {
      expect(() => verifyFixture({ ...rq1a, [path]: value })).toThrow(`dependency:${path}`);
    }
    expect(() => verifyFixture({ ...rq1a, "package.json": "f".repeat(40) })).toThrow(/dependency:/);
  });
});

it("binds the release owner registry to the exact manifest, router and runner generation", () => {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const source = "307676ca7acb7147ba1f859f387f50ec39547801", tree = git("rev-parse", source + "^{tree}");
  const workflow = "28cdb0cd1ba372f3ddb357851374fa2dfe610ac2";
  const verify = (changes: Record<string, string>) => verifyBrowserSource({ source, tree }, workflow, {
    runCommand: (_cmd: string, args: string[]) => changes[args.at(-1)!.slice(source.length + 1)] ?? git(...args),
  });
  expect(git("rev-parse", source + ":scripts/local-ci/owners.json")).toBe("01790f6d60aaa3668b9537bb6c17e226e7018fae");
  expect(() => verify({})).not.toThrow();
  for (const key of ["scripts/local-ci/owners.json", "scripts/local-ci/selection.mjs",
    "scripts/historical-evidence-manifest.json", "scripts/historical-evidence-routing.mjs"]) {
    expect(() => verify({ [key]: "0".repeat(40) })).toThrow("dependency:" + key);
  }
  expect(() => verify({ "scripts/historical-evidence-manifest.json": "5637b80b67a757427335ac293c8b2820e9789bed" }))
    .toThrow("dependency:scripts/historical-evidence-manifest.json");
  expect(() => verify({ "package.json": "77fa4ffdc163dd2c66020b42350af128b1d90a61" })).toThrow(/dependency:/);
});
