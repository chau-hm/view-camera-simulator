// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  A2_CURRENT_DEPENDENCY_PROFILE,
  classifyA2Candidate,
} from "../../../scripts/ground-glass-a2/current-dependency-profile.mjs";

const root = process.cwd();
const baseline = A2_CURRENT_DEPENDENCY_PROFILE.baselineSha;
const missingObject = "4141414141414141414141414141414141414141";
let fixture: string;

const git = (repositoryRoot: string, args: string[], input?: string) => execFileSync("git", [
  "--no-replace-objects", ...args,
], {
  cwd: repositoryRoot, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"],
}).trim();

beforeAll(() => {
  fixture = mkdtempSync(join(tmpdir(), "a2-current-dependencies-"));
  git(fixture, ["init", "-q"]);
  const canonicalObjects = git(root, ["rev-parse", "--path-format=absolute", "--git-path", "objects"]);
  const info = join(fixture, ".git", "objects", "info");
  mkdirSync(info, { recursive: true });
  writeFileSync(join(info, "alternates"), canonicalObjects + "\n");
});

afterAll(() => {
  if (fixture) rmSync(fixture, { recursive: true, force: true });
});

function changedCommit(path: string, { contents = "test-only tracked mutation\n", blob, mode = "100644" }: {
  contents?: string; blob?: string; mode?: string;
} = {}) {
  git(fixture, ["read-tree", baseline]);
  const object = blob ?? git(fixture, ["hash-object", "-w", "--stdin"], contents);
  git(fixture, ["update-index", "--add", "--cacheinfo", `${mode},${object},${path}`]);
  const tree = git(fixture, ["write-tree", "--missing-ok"]);
  const commit = git(fixture, [
    "-c", "user.name=A2 dependency test", "-c", "user.email=a2-test@invalid",
    "-c", "commit.gpgsign=false", "commit-tree", tree, "-p", baseline,
  ], "Controlled source change\n");
  return { tree, commit };
}

const classifyFixture = (candidateSha: string) => classifyA2Candidate({ repositoryRoot: fixture, candidateSha });

describe("A2 current dependency qualification", () => {
  it("allows a home-page-only picture change within the original qualification scope", () => {
    const path = "public/assets/landing/hero-1024.webp";
    const reviewed = classifyFixture(baseline);
    const unrelated = changedCommit(path);
    expect(reviewed).toMatchObject({
      decision: "A2_EXISTING_QUALIFICATION_REUSABLE",
      candidateSha: baseline,
      candidateTree: "32cb5792d0a51bb7da439b0bf42f5d7c2caba165",
      changedPaths: [],
      unknownPaths: [],
    });
    expect(reviewed.dependencyDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(classifyFixture(unrelated.commit)).toMatchObject({
      decision: "A2_EXISTING_QUALIFICATION_REUSABLE",
      candidateSha: unrelated.commit,
      candidateTree: unrelated.tree,
      candidateParents: [baseline],
      changedPaths: [],
      unknownPaths: [],
      unrelatedPaths: [path],
      dependencyDigest: reviewed.dependencyDigest,
    });
  });

  it.each([
    "src/render/GroundGlassRTT.tsx",
    "src/render/TeachingLighting.tsx",
    "src/render/sceneCapacityProfiling.ts",
    "src/scenes/sceneVariation.ts",
    "src/components/simulator/OpticalDebugPanel.tsx",
    "scripts/ground-glass-a2/capture-tilted.mjs",
    "scripts/ground-glass-a2/assess-reset.mjs",
    "playwright.rq3a.config.ts",
    ".github/workflows/mirror-shift-qualification.yml",
    "docs/architecture/environment-readiness/a2-tilted-response-spec.md",
    "scripts/retained-release.mjs",
    "src/tests/unit/releaseEvidenceTransport.test.ts",
    "src/tests/unit/releaseConsumerTransport.integration.test.ts",
    "src/tests/unit/fixtures/cancelled-c-qualified.zip",
    "src/render/newUnevaluatedRuntime.ts",
  ])("requires fresh qualification when %s is changed or added", (path) => {
    const changed = changedCommit(path);
    const result = classifyFixture(changed.commit);
    expect(result).toMatchObject({
      decision: "A2_CURRENT_QUALIFICATION_REQUIRED",
      candidateTree: changed.tree,
      changedPaths: [path],
      unknownPaths: [],
    });
    expect(result.dependencyDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(result.dependencyDigest).not.toBe(classifyFixture(baseline).dependencyDigest);
  });

  it("treats a mode-only change as a dependency change", () => {
    const path = "scripts/ground-glass-a2/capture.mjs";
    const blob = git(fixture, ["rev-parse", `${baseline}:${path}`]);
    const changed = changedCommit(path, { blob, mode: "100755" });
    expect(classifyFixture(changed.commit)).toMatchObject({
      decision: "A2_CURRENT_QUALIFICATION_REQUIRED", changedPaths: [path],
    });
  });

  it("blocks reuse for an unclassified runtime location or a symlink substitution", () => {
    const unexpected = "a2-candidate-bootstrap.mjs";
    const symlink = "public/assets/landing/hero-1024.webp";
    for (const [path, options] of [
      [unexpected, {}],
      [symlink, { mode: "120000", contents: "../another-input\n" }],
    ] as const) {
      const changed = changedCommit(path, options);
      expect(classifyFixture(changed.commit)).toMatchObject({
        decision: "A2_DEPENDENCY_CLOSURE_UNRESOLVED",
        candidateTree: changed.tree,
        unknownPaths: [path],
      });
    }
  });

  it("blocks when a required dependency object is absent despite its committed tree entry", () => {
    const path = "src/render/GroundGlassRTT.tsx";
    const changed = changedCommit(path, { blob: missingObject });
    expect(classifyFixture(changed.commit)).toMatchObject({
      decision: "A2_DEPENDENCY_CLOSURE_UNRESOLVED",
      candidateTree: changed.tree,
      changedPaths: [path],
      dependencyDigest: null,
      reason: "required-dependency-object-unavailable",
    });
  });

  it("rejects a missing candidate and disallows symbolic source names", () => {
    expect(classifyFixture(missingObject)).toMatchObject({
      decision: "A2_DEPENDENCY_CLOSURE_UNRESOLVED", candidateTree: null,
    });
    expect(classifyFixture("HEAD")).toMatchObject({
      decision: "A2_DEPENDENCY_CLOSURE_UNRESOLVED", reason: "candidate-identity-invalid",
    });
  });

  it("never uses Git replace refs or grafted parents as candidate evidence", () => {
    const path = "src/render/GroundGlassRTT.tsx";
    const changed = changedCommit(path);
    const grafts = join(fixture, ".git", "info", "grafts");
    try {
      git(fixture, ["replace", changed.commit, baseline]);
      expect(classifyFixture(changed.commit)).toMatchObject({
        decision: "A2_CURRENT_QUALIFICATION_REQUIRED",
        candidateTree: changed.tree,
        candidateParents: [baseline],
        changedPaths: [path],
      });
      writeFileSync(grafts, changed.commit + "\n");
      expect(classifyFixture(changed.commit)).toMatchObject({
        decision: "A2_DEPENDENCY_CLOSURE_UNRESOLVED", reason: "repository-grafts-unverified",
      });
    } finally {
      git(fixture, ["replace", "-d", changed.commit]);
      rmSync(grafts, { force: true });
    }
  });

});
