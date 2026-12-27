import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it, vi } from "vitest";
// @ts-expect-error JavaScript helper without declarations
import { expectedSourcePins } from "../../../scripts/historical-source-pins.mjs";
import { HISTORICAL_EVIDENCE_MANIFEST } from "../../../scripts/historical-evidence-routing.mjs";
// @ts-expect-error JavaScript helper without declarations
import { qualifyCandidate, verifyReleaseBContract, RELEASE_B_BLOBS, ORCHESTRATION_PATHS } from "../../../scripts/release-artifact-qualify.mjs";

const source = "a".repeat(40), tree = "b".repeat(40), main = "c".repeat(40);
const args = [source, "10", "2", "20", "1", "30"];
const families = HISTORICAL_EVIDENCE_MANIFEST.families.filter(({ alwaysInOrdinaryCi }) => !alwaysInOrdinaryCi);
const validators = families.flatMap((family) => family.commands.map((command) => ({ family: family.id, name: command.name, exitCode: 0 })));
validators.push({ family: "M7F", name: "standalone versus M7G child replay equivalence", exitCode: 0 });
function fixture() {
  const candidate = { status: "RELEASE_PREFLIGHT_VERIFIED", qualification: "RELEASE_QUALIFICATION_PENDING", deployment: "NOT_DEPLOYED", repository: "chau-hm/view-camera-simulator", source, tree, main, ci: { runId: "10", attempt: 2 }, producer: { runId: "20", attempt: 1 }, artifact: { id: "30", transportDigest: `sha256:${"d".repeat(64)}` }, identity: { sourceCommit: source, sourceTree: tree, manifestSha256: "e".repeat(64), contentDigest: "f".repeat(64) } };
  const plan = { planOnly: true, decision: "QUALIFIED_WITH_LEGACY_ARCHIVAL", fetchedMainSha: main, releaseProof: { promotedSourceSha: source, sourceTreeSha: tree, policyIdentity: { commit: "baseline" } }, qualificationCoverage: { unresolvedPaths: [] as string[], legacyDispositions: [{ path: "archive" }] }, unsupported: [], families: families.map(({ id }) => id), changedPaths: ["src/a"], planningTimings: { baselineMs: 1, routingMs: 1 } };
  const pins = expectedSourcePins(source, families.map(({ id }) => id), process.cwd(), (path: string) => readFileSync(path));
  const pinInventory = () => pins;
  const evidence = { evidenceOnly: true, sourceSha: source, sourceTreeSha: tree, qualificationManifestBlob: "f".repeat(40), families: families.map(({ id }) => id), validators: validators.map((v) => ({ ...v })), sourceFetches: pins.map((pin: object) => ({ ...pin, exitCode: 0 })), missingArtifacts: [], checkoutMs: 1, installMs: 1, executionMs: 1 };
  const preflight = vi.fn(async () => candidate);
  const planner = vi.fn(async () => plan);
  const execute = vi.fn(async () => evidence);
  const runGit = vi.fn(async () => `${main}\trefs/heads/main\n`);
  const sourceEra = vi.fn(async () => ({ status: "SOURCE_ERA_ORDINARY_CI_VERIFIED", currentOnlyOwnerStatus: "NOT_APPLICABLE_TO_SOURCE_ERA" }));
  const requireA2 = vi.fn(async () => ({ decision: "A2_CURRENT_CANDIDATE_QUALIFIED", candidate: { source, tree } }));
  return { candidate, plan, evidence, preflight, planner, execute, runGit, pinInventory, sourceEra, requireA2 };
}

const profilePath = "scripts/rq1a-source-profile.mjs";

function canonicalFixture(root: string) {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  git("init", "-q");
  git("remote", "add", "origin", "https://github.com/chau-hm/view-camera-simulator.git");
  for (const path of [...Object.keys(RELEASE_B_BLOBS), ...ORCHESTRATION_PATHS, profilePath]) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    copyFileSync(path, join(root, path));
  }
  const commit = () => {
    git("add", "-A");
    git("-c", "user.name=Release B test", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "fixture");
    return git("rev-parse", "HEAD");
  };
  let canonical = commit();
  const setCanonical = (sha: string) => {
    git("update-ref", "refs/remotes/origin/main", sha);
    canonical = sha;
  };
  setCanonical(canonical);
  // Only transport is simulated. The refs, objects, status and file hashes
  // come from Git in the isolated repository.
  const runGit = async (args: string[]) => {
    if (args[0] === "ls-remote") return { status: 0, stdout: `${canonical}\trefs/heads/main\n`, stderr: "" };
    const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
    return { status: result.status, stdout: result.stdout, stderr: result.stderr };
  };
  return { git, commit, setCanonical, verify: () => verifyReleaseBContract({ runGit, repositoryRoot: root }) };
}

describe("Release B source-tree consistency", () => {
  it("matches the reviewed fixed pins against real candidate bytes and tracked blobs", () => {
    for (const [path, expected] of Object.entries(RELEASE_B_BLOBS)) {
      const bytes = readFileSync(path);
      const blob = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
      expect(blob, path).toBe(expected);
      expect(execFileSync("git", ["rev-parse", "--verify", `HEAD:${path}`], { encoding: "utf8" }).trim(), path)
        .toBe(expected);
    }
    expect(ORCHESTRATION_PATHS).toContain(profilePath);
  });

  it.each(["clean", "missing", "untracked", "different HEAD", "modified", "substituted", "missing canonical object", "stale preflight"])(
    "verifies a real Git fixture with %s source",
    async (mode) => {
      const root = mkdtempSync(join(tmpdir(), "release-b-contract-"));
      try {
        const f = canonicalFixture(root);
        const clean = f.git("rev-parse", "HEAD");
        const file = join(root, profilePath);
        const replacement = readFileSync(file, "utf8").replace("77fa4ffdc163dd2c66020b42350af128b1d90a61", "0".repeat(40));
        await expect(f.verify()).resolves.toBeUndefined();
        if (mode === "clean") return;
        if (mode === "stale preflight") {
          writeFileSync(join(root, "scripts/release-artifact-preflight.mjs"), "// different preflight\n");
          f.setCanonical(f.commit());
          await expect(f.verify()).rejects.toThrow("release-b-reviewed-contract-not-on-main:scripts/release-artifact-preflight.mjs");
          return;
        }
        if (mode === "missing" || mode === "untracked" || mode === "missing canonical object") {
          rmSync(file);
          if (mode !== "missing") {
            const without = f.commit();
            if (mode === "missing canonical object") {
              f.setCanonical(without);
              f.git("checkout", "--detach", clean);
            } else copyFileSync(profilePath, file);
          }
        } else {
          if (mode === "substituted") f.git("update-index", "--assume-unchanged", profilePath);
          writeFileSync(file, replacement);
          if (mode === "different HEAD") f.commit();
          if (mode === "substituted") {
            expect(f.git("diff", "--name-only", "HEAD", "--", profilePath)).toBe("");
          }
        }
        await expect(f.verify()).rejects.toThrow(`release-orchestration-not-canonical:${profilePath}`);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    },
  );

  it("loads release entry points and retained archive readers without importing candidate policy", () => {
    // Observe Node's real transitive imports. Running the modules as libraries exercises
    // startup without invoking a release, fetching evidence or modifying the checkout.
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", `
      import { registerHooks } from 'node:module';
      const loaded = [];
      registerHooks({ load(url, context, next) { loaded.push(url); return next(url, context); } });
      for (const path of ['release-artifact-qualify', 'qualified-artifact-issuer', 'release-candidate',
        'release-preparation', 'release-single', 'qualified-artifact-verify', 'retained-release-workflow', 'deploy-qualified-inventory', 'deploy-production']) {
        await import('./scripts/' + path + '.mjs');
      }
      console.log(JSON.stringify(loaded));
    `], { encoding: "utf8" });
    expect(result.status, result.stderr).toBe(0);
    const loaded: string[] = JSON.parse(result.stdout);
    expect(loaded.some((url) => url.endsWith("/release-artifact-transport.mjs"))).toBe(true);
    for (const path of ["rq1a-source-profile", "release-artifact-preflight", "release-candidate-eligibility",
      "mirror-shift-run-evidence", "mirror-shift-supplement", "require-a2-qualification", "ground-glass-a2/hosted-candidate"]) {
      expect(loaded.filter((url) => url.endsWith("/" + path + ".mjs"))).toEqual([]);
    }
  });


  it("guards single-workflow qualification before evaluating the source profile", () => {
    const root = mkdtempSync(join(tmpdir(), "single-qsp-"));
    const workflow = ".github/workflows/release-single.yml";
    const repo = "chau-hm/view-camera-simulator";
    try {
      const f = canonicalFixture(root);
      for (const path of ["package.json", "package-lock.json", "scripts/release-single.mjs",
        ".github/workflows/pages.yml", ".github/workflows/historical-qualification.yml",
        "scripts/historical-qualification-ci-gate.mjs", "scripts/run-historical-qualification.mjs", "scripts/retrieve-ci-artifact.mjs", "scripts/qualified-artifact-verify.mjs",
        "scripts/retained-release.mjs", "scripts/retained-release-workflow.mjs", "scripts/retained-qualified-archive.mjs",
        "scripts/verify-published-pages.mjs", "scripts/qualified-artifact-invalidations.json"]) {
        copyFileSync(path, join(root, path));
      }
      // Pin the reviewed activation workflow in the isolated fixture.
      copyFileSync(workflow, join(root, workflow));
      const sha = f.commit();
      f.setCanonical(sha);
      const run = { id: 3, run_attempt: 1, path: ".github/workflows/pages.yml", workflow_id: 304398257,
        event: "push", status: "completed", conclusion: "success", head_sha: sha, head_branch: "main",
        repository: { full_name: repo }, head_repository: { full_name: repo } };
      const controller = { ...run, id: 81, workflow_id: 468284778, path: workflow, event: "workflow_dispatch",
        status: "in_progress", conclusion: null, repository: { id: 1283640696, full_name: repo }, head_repository: { id: 1283640696, full_name: repo } };
      const completed = { status: "completed", conclusion: "success" };
      const inventory = { total_count: 1, jobs: [{ ...completed, id: 82, run_id: 81, run_attempt: 1, name: "admit", head_sha: sha,
        steps: [{ ...completed, name: "Run node scripts/release-single.mjs admit" }] }] };
      // All local Git object, byte and status reads are real. Only remote Git and HTTP are simulated.
      const hook = `
        import cp from "node:child_process";
        import { registerHooks, syncBuiltinESMExports } from "node:module";
        const remote = ${JSON.stringify(sha + "\trefs/heads/main\n")};
        const exec = cp.execFileSync, spawn = cp.spawnSync;
        cp.execFileSync = (cmd, args, options) => {
          if (cmd === 'git' && args[0] === 'ls-remote') return remote;
          if (cmd === 'gh') {
            if (args.at(-1).endsWith('/actions/runs/81')) return Buffer.from(${JSON.stringify(JSON.stringify(controller))});
            if (args.at(-1).endsWith('/actions/runs/81/attempts/1/jobs?per_page=100')) return Buffer.from(${JSON.stringify(JSON.stringify(inventory))});
            if (args.at(-1).endsWith('/actions/runs/3')) return Buffer.from(${JSON.stringify(JSON.stringify(run))});
            throw Error('fixture remote read ' + args.at(-1));
          }
          return exec(cmd, args, options);
        };
        cp.spawnSync = (cmd, args, options) => {
          if (cmd === 'git' && args[0] === 'ls-remote') return { status: 0, stdout: remote, stderr: '' };
          const result = spawn(cmd, args, options);
          if (args[0] === 'hash-object' && args.at(-1) === '${workflow}' && result.status === 0)
            console.log('verified workflow bytes');
          return result;
        };
        syncBuiltinESMExports();
        registerHooks({load(url, context, next) {
          const loaded = next(url, context);
          if (url.endsWith('/rq1a-source-profile.mjs'))
            return {...loaded, source: "console.log('evaluated source profile');\\n" + loaded.source};
          return loaded;
        }});
      `;
      function invoke(job: string, request: object) {
        return spawnSync(process.execPath, ["--import", "data:text/javascript," + encodeURIComponent(hook),
          "scripts/release-single.mjs", job], { cwd: root, encoding: "utf8", env: { ...process.env,
          GITHUB_REPOSITORY: repo, GITHUB_EVENT_NAME: "workflow_dispatch", GITHUB_REF: "refs/heads/main",
          GITHUB_SHA: sha, GITHUB_WORKFLOW_SHA: sha, GITHUB_WORKFLOW_REF: repo + "/" + workflow + "@refs/heads/main",
          GITHUB_JOB: job, GITHUB_RUN_ID: "81", GITHUB_RUN_ATTEMPT: "1", REQUEST: JSON.stringify(request) } });
      }
      const fresh = { mode: "new", previous: "12", source: sha, run: "3", attempt: "1", artifact: "4" };
      const positive = invoke("qualify", fresh);
      expect(positive.stdout.trim().split("\n"), positive.stderr).toEqual(["verified workflow bytes", "evaluated source profile"]);
      // This fixture has no candidate pilot workflow. Preflight's own error proves the issuer actually entered it.
      expect(positive.stderr).toMatch(/UNVERIFIED: source workflow or build profile unavailable/);
      expect(positive.status).toBe(1);

      const profile = join(root, profilePath);
      f.git("update-index", "--assume-unchanged", profilePath);
      writeFileSync(profile, "throw Error('substituted profile executed');\n");
      expect(f.git("status", "--porcelain")).toBe("");
      for (const missing of [false, true]) {
        if (missing) rmSync(profile);
        const rejected = invoke("qualify", fresh);
        expect(rejected.status).toBe(1);
        expect(rejected.stderr).toMatch(/a2-modified-consumer|hash-object.*rq1a-source-profile/);
        expect(rejected.stdout).toBe("");
      }
      f.git("update-index", "--no-assume-unchanged", profilePath);
      f.git("checkout", "HEAD", "--", profilePath);
      const retained = invoke("admit", { mode: "retained", source: sha, previous: "12", release: "32", proof: "a".repeat(64) });
      expect(retained.stderr).toContain("fixture remote read");
      expect(retained.stderr).toContain("/releases/tags/vcs-" + sha);
      expect(retained.stdout).toBe("");
    } finally { rmSync(root, { recursive: true, force: true }); }
  }, 45_000);

  it("places the issuer CLI gate before preflight and source-profile consumers", () => {
    const script = readFileSync("scripts/qualified-artifact-issuer.mjs", "utf8");
    expect(script).not.toMatch(/^import .*from ['"].*(?:release-artifact-preflight|mirror-shift-(?:run-evidence|supplement))\.mjs['"]/m);
    expect(script).toContain("await import('./release-artifact-preflight.mjs')");
    expect(script.indexOf("await verifyReleaseBContract()")).toBeGreaterThan(-1);
    expect(script.indexOf("await verifyReleaseBContract()")).toBeLessThan(script.indexOf("await issueQualifiedArtifact(ids)"));
  });
});

describe("release artifact historical qualification", () => {
  it("requires the reviewed Release B implementation to be tracked and unchanged", async () => {
    const reviewed: Record<string, string> = {
      "scripts/release-artifact-preflight.mjs": "d7a3d1f52f56ade8cd4e0894a874d976cc3cf811",
      "scripts/release-artifact-transport.mjs": "c3059897df7b9fe7f5f8031ac0cb2d3b46af9d88",
      "scripts/extract-pages-artifact.py": "716bdcc4e0f5ee7d74dbe68faf702672b9919914",
      "scripts/pages-artifact.mjs": "2e5268c81b9ee0cc6ed9fe2b677b82aa1770667d",
    };
    const runGit = async (args: string[]) => {
      if (args[0] === "remote") return { status: 0, stdout: "https://github.com/chau-hm/view-camera-simulator.git", stderr: "" };
      if (args[0] === "ls-remote") return { status: 0, stdout: `${"b".repeat(40)}\trefs/heads/main`, stderr: "" };
      if (args.at(-1) === "refs/remotes/origin/main^{commit}") return { status: 0, stdout: "b".repeat(40), stderr: "" };
      if (args[0] === "diff") return { status: 0, stdout: "", stderr: "" };
      const path = args.at(-1)!.replace(/^(?:HEAD|refs\/remotes\/origin\/main):/, "");
      const value = reviewed[path] ?? "a".repeat(40);
      return { status: 0, stdout: value, stderr: "" };
    };
    await expect(verifyReleaseBContract({ runGit })).resolves.toBeUndefined();
    for (const path of ["scripts/historical-qualification-baseline.mjs", "scripts/historical-qualification-baseline.json", "scripts/release-candidate-eligibility.mjs", ".github/workflows/release-preparation.yml", "scripts/release-preparation.mjs", "scripts/release-preparation-request.mjs", "scripts/release-pages-inspect.py"]) {
      await expect(verifyReleaseBContract({ runGit: async (args: string[]) => args[0] === "diff" && args.at(-1) === path ? { status: 1, stdout: "", stderr: "" } : runGit(args) })).rejects.toThrow("orchestration-not-canonical");
      await expect(verifyReleaseBContract({ runGit: async (args: string[]) => args.at(-1) === `HEAD:${path}` ? { status: 1, stdout: "", stderr: "" } : runGit(args) })).rejects.toThrow("orchestration-not-canonical");
      await expect(verifyReleaseBContract({ runGit: async (args: string[]) => args.at(-1) === `HEAD:${path}` ? { status: 0, stdout: "c".repeat(40), stderr: "" } : runGit(args) })).rejects.toThrow("orchestration-not-canonical");
    }
    await expect(verifyReleaseBContract({ runGit: async (args: string[]) => args[0] === "ls-remote" ? { status: 0, stdout: `${"c".repeat(40)}\trefs/heads/main`, stderr: "" } : runGit(args) })).rejects.toThrow("main-stale");
    await expect(verifyReleaseBContract({ runGit: async () => ({ status: 1, stdout: "", stderr: "" }) })).rejects.toThrow("remote-mismatch");
    await expect(verifyReleaseBContract({ runGit: async (args: string[]) => args.at(-1)?.startsWith("HEAD:") ? { status: 1, stdout: "", stderr: "" } : runGit(args) })).rejects.toThrow("not-integrated");
    await expect(verifyReleaseBContract({ runGit: async (args: string[]) => args[0] === "diff" ? { status: 1, stdout: "", stderr: "" } : runGit(args) })).rejects.toThrow("modified");
    await expect(verifyReleaseBContract({ runGit: async (args: string[]) => args.at(-1) === "HEAD:scripts/release-candidate.mjs" ? { status: 1, stdout: "", stderr: "" } : runGit(args) })).rejects.toThrow("orchestration-not-canonical");
  });
  it("binds fresh preflight, source planning and completed validation without deployment authority", async () => {
    const f = fixture();
    const result = await qualifyCandidate(args, f);
    expect(result).toMatchObject({ status: "RELEASE_HISTORICALLY_QUALIFIED", historicalDecision: "QUALIFIED_WITH_LEGACY_ARCHIVAL", deploymentAuthorization: "NOT_GRANTED", deployment: "NOT_DEPLOYED", ordinaryCiReruns: 0, pagesArtifactBuilds: 0 });
    expect(result.qualification).toMatchObject({ sourceEraOrdinaryCiEvidence: { currentOnlyOwnerStatus: "NOT_APPLICABLE_TO_SOURCE_ERA" }, coverage: { currentPolicyOwnershipIsPlanningOnly: true } });
    expect(f.requireA2).toHaveBeenCalledWith(expect.objectContaining({ source, tree, release: true }));
    expect(result.qualification.a2Qualification).toMatchObject({ candidate: { source, tree } });
    expect(f.preflight).toHaveBeenCalledWith(args);
    expect(f.planner).toHaveBeenCalledWith(expect.objectContaining({ sourceSha: source, sourceTreeSha: tree, expectedMainSha: main }), expect.anything());
    expect(f.execute).toHaveBeenCalledWith({ sourceSha: source, sourceTreeSha: tree }, expect.anything());
  });
  it.each([
    { decision: "A2_CURRENT_CANDIDATE_QUALIFIED", candidate: { source: main, tree } },
    { decision: "A2_EXISTING_QUALIFICATION_REUSABLE", candidate: { source, tree: main } },
    { decision: "A2_PRE_POLICY_RELEASE_SOURCE", source: main, tree },
    { decision: "A2_CURRENT_QUALIFICATION_REQUIRED", candidate: { source, tree } },
    { decision: "A2_DEPENDENCY_CLOSURE_UNRESOLVED" },
  ])("blocks incomplete or mismatched A2 disposition %j", async (result) => {
    const f = fixture();
    await expect(qualifyCandidate(args, { ...f, requireA2: async () => result })).rejects.toThrow("qualification-a2-source-unverified");
    expect(f.execute).not.toHaveBeenCalled();
  });
  it("cannot use a caller-supplied result in place of the trusted preflight", async () => {
    await expect(qualifyCandidate(args)).rejects.toThrow("trusted-release-preflight-unavailable");
    const f = fixture(); f.preflight.mockRejectedValue(new Error("preflight failed"));
    await expect(qualifyCandidate(args, f)).rejects.toThrow("preflight failed");
    expect(f.planner).not.toHaveBeenCalled();
  });
  it("does not execute validators if source-era CI attribution is unavailable", async () => {
    const f = fixture();
    f.sourceEra.mockResolvedValue({ status: "UNVERIFIED", currentOnlyOwnerStatus: "UNVERIFIED" });
    await expect(qualifyCandidate(args, f)).rejects.toThrow("source-era-ordinary-ci-unverified");
    expect(f.execute).not.toHaveBeenCalled();
  });
  it("accepts only complete same-source reused browser evidence", async () => {
    const f = fixture();
    const browserEvidence = { status: "MIRROR_SHIFT_SOURCE_RUN_VERIFIED", source, tree, reflection: "EXECUTED", sharedGather: "EXECUTED", runId: "41", attempt: 1 };
    const sourceEra = async () => ({ status: "SOURCE_ERA_ORDINARY_CI_VERIFIED", currentOnlyOwnerStatus: "SOURCE_RUN_EXECUTED", browserEvidence });
    expect((await qualifyCandidate(args, { ...f, sourceEra })).status).toBe("RELEASE_HISTORICALLY_QUALIFIED");
    browserEvidence.source = main;
    await expect(qualifyCandidate(args, { ...f, sourceEra })).rejects.toThrow("source-era-ordinary-ci-unverified");
    browserEvidence.source = source; browserEvidence.sharedGather = "SKIPPED";
    await expect(qualifyCandidate(args, { ...f, sourceEra })).rejects.toThrow("source-era-ordinary-ci-unverified");
  });
  it.each(["source", "tree", "artifact", "producer", "plan-source", "unresolved", "validator", "fetch", "execution-source", "main-moved"]) ("rejects %s mismatch without deployment", async (mode) => {
    const f = fixture();
    if (mode === "source") f.candidate.source = main;
    if (mode === "tree") f.candidate.identity.sourceTree = main;
    if (mode === "artifact") f.candidate.artifact.id = "31";
    if (mode === "producer") f.candidate.producer.attempt = 2;
    if (mode === "plan-source") f.plan.releaseProof.promotedSourceSha = main;
    if (mode === "unresolved") f.plan.qualificationCoverage.unresolvedPaths = ["unknown"];
    if (mode === "validator") f.evidence.validators[0]!.exitCode = 1;
    if (mode === "fetch") f.evidence.sourceFetches[0]!.exitCode = 1;
    if (mode === "execution-source") f.evidence.sourceSha = main;
    if (mode === "main-moved") f.runGit.mockResolvedValue(`${source}\trefs/heads/main\n`);
    await expect(qualifyCandidate(args, f)).rejects.toThrow();
  });
});
