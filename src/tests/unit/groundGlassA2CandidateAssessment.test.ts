import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { assessA2CandidateEvidence } from "../../../scripts/ground-glass-a2/candidate-assessment.mjs";

type AssessmentSummary = {
  accepted: boolean;
  issues: string[];
  candidate?: { cleanTrackedAndUntrackedSource: boolean };
  reset?: { accepted: boolean; fixture: { clip: { accepted: boolean; issues: string[] } } };
  tilted?: { accepted: boolean };
};

const temporaryRoots: string[] = [];

const git = (root: string, args: string[]): string =>
  execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();

const runAssessment = (repositoryRoot: string, candidateSha: string, candidateTree: string, evidenceRoot: string) => {
  const completed = spawnSync(process.execPath, [
    "--experimental-strip-types",
    resolve("scripts/ground-glass-a2/candidate-assessment.mjs"),
    repositoryRoot,
    candidateSha,
    candidateTree,
    evidenceRoot,
  ], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (!completed.stdout) throw new Error(completed.stderr || `Candidate assessment failed with exit ${completed.status}`);
  return JSON.parse(completed.stdout) as AssessmentSummary;
};

const makeCandidate = (): { root: string; sha: string; tree: string } => {
  const root = mkdtempSync(join(tmpdir(), "a2-candidate-assessment-"));
  temporaryRoots.push(root);
  execFileSync("git", ["init", "--quiet", "-b", "main", root]);
  git(root, ["config", "user.name", "A2 Candidate Test"]);
  git(root, ["config", "user.email", "a2-candidate-test@example.invalid"]);
  writeFileSync(join(root, "README.md"), "candidate source fixture\n");
  git(root, ["add", "README.md"]);
  git(root, ["commit", "--quiet", "-m", "test candidate"]);
  git(root, ["remote", "add", "origin", "https://github.com/example/view-camera-simulator.git"]);
  return { root, sha: git(root, ["rev-parse", "HEAD"]), tree: git(root, ["rev-parse", "HEAD^{tree}"]) };
};

const makeSelfDeclaredEvidence = (candidateSha: string): string => {
  const root = mkdtempSync(join(tmpdir(), "a2-candidate-evidence-"));
  temporaryRoots.push(root);
  const evidenceRoot = join(root, "evidence");
  for (const path of ["reset/final-historical", "tilted/final-historical", "fixtures"]) {
    mkdirSync(join(evidenceRoot, path), { recursive: true });
  }
  const observation = {
    schema: "unqualified-empty-observation",
    producer: { sourceCommit: candidateSha, currentSourceSha256: {} },
  };
  writeFileSync(join(evidenceRoot, "fixtures/a2-clip-fixture-observation.json"), JSON.stringify({
    observation,
    decision: { accepted: true, issues: [] },
    accepted: true,
  }));
  writeFileSync(join(evidenceRoot, "fixtures/a2-clear-depth-edge-observation.json"), JSON.stringify({
    clearEdgeObservation: observation,
    decision: { accepted: true, issues: [] },
    accepted: true,
  }));
  writeFileSync(join(evidenceRoot, "fixtures/a2-tilted-local-response-observation.json"), JSON.stringify({
    observation,
    decision: { accepted: true, issues: [] },
    accepted: true,
  }));
  return evidenceRoot;
};

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("A2 current candidate evidence assessment", () => {
  it("denies a caller-supplied imitation of the enrolled raster source era", async () => {
    const { root, sha, tree } = makeCandidate();
    const result = await assessA2CandidateEvidence({
      repositoryRoot: root,
      candidateSha: sha,
      candidateTree: tree,
      evidenceRoot: makeSelfDeclaredEvidence(sha),
      sourceEra: { id: "a2-architecture-foreground-r188-raster/v1" },
    });
    expect(result.accepted).toBe(false);
    expect(result.issues).toEqual(["unreviewed-raster-source-era"]);
  });

  it("rejects a candidate SHA or tree that does not match the checkout", async () => {
    const candidate = makeCandidate();
    const result = runAssessment(candidate.root, "f".repeat(40), candidate.tree, join(candidate.root, "missing-evidence"));
    expect(result.accepted).toBe(false);
    expect(result.issues).toContain("candidate-head-mismatch");

    const wrongTree = runAssessment(candidate.root, candidate.sha, "e".repeat(40), join(candidate.root, "missing-evidence"));
    expect(wrongTree.accepted).toBe(false);
    expect(wrongTree.issues).toContain("candidate-tree-mismatch");
  });

  it("rejects evidence from a dirty candidate checkout", async () => {
    const candidate = makeCandidate();
    writeFileSync(join(candidate.root, "untracked-source.txt"), "dirty\n");
    const result = runAssessment(candidate.root, candidate.sha, candidate.tree, join(candidate.root, "missing-evidence"));
    expect(result.accepted).toBe(false);
    expect(result.candidate?.cleanTrackedAndUntrackedSource).toBe(false);
    expect(result.issues).toContain("candidate-worktree-dirty");
  });

  it("recomputes observations and rejects a self-declared accepted summary", async () => {
    const candidate = makeCandidate();
    const evidenceRoot = makeSelfDeclaredEvidence(candidate.sha);
    const result = runAssessment(candidate.root, candidate.sha, candidate.tree, evidenceRoot);
    expect(result.accepted).toBe(false);
    expect(result.reset?.accepted).toBe(false);
    expect(result.tilted?.accepted).toBe(false);
    expect(result.reset?.fixture.clip.issues.length).toBeGreaterThan(0);
  });

  it("rejects a fixture observation produced by another candidate", async () => {
    const candidate = makeCandidate();
    const evidenceRoot = makeSelfDeclaredEvidence("a".repeat(40));
    const result = runAssessment(candidate.root, candidate.sha, candidate.tree, evidenceRoot);
    expect(result.accepted).toBe(false);
    expect(result.reset?.fixture.clip.accepted).toBe(false);
    expect(result.reset?.fixture.clip.issues.some((issue) => issue.includes("candidate fixture source does not match"))).toBe(true);
  });
});
