import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

export const A2_CURRENT_DEPENDENCY_PROFILE = Object.freeze({
  id: "a2-architecture-foreground-webgl2-v1",
  baselineSha: "7d781fc9592dc976c7c6185ca4228167abfda0f4",
  baselineTree: "32cb5792d0a51bb7da439b0bf42f5d7c2caba165",
  sceneId: "architecture-foreground",
  seed: 284719,
  schemaVersion: 1,
  backend: "webgl2",
});

const decisions = Object.freeze({
  reusable: "A2_EXISTING_QUALIFICATION_REUSABLE",
  required: "A2_CURRENT_QUALIFICATION_REQUIRED",
  unresolved: "A2_DEPENDENCY_CLOSURE_UNRESOLVED",
});
const oid = /^[a-f0-9]{40}$/;
const decoder = new TextDecoder("utf-8", { fatal: true });

// The simulator entry, shared state, asset and scene registries, and runtime
// renderer selection do not form a closed, scene-local import tree. Protect
// the full application and verification trees, including dynamic entry points.
const protectedRoots = ["src/", "public/", "scripts/", ".github/"];
const protectedFiles = new Set([
  "index.html", "package.json", "package-lock.json",
  ".npmrc", ".nvmrc", ".node-version", ".gitattributes",
  "docs/architecture/environment-readiness/11-opt-in-courtyard-render-extent.md",
  "docs/architecture/environment-readiness/a2-tilted-response-spec.md",
  "docs/testing/ground-glass-seeded-stability-contract.md",
]);
const reviewedNonRuntimeFiles = new Set([
  "AGENTS.md", "MODEL_ROUTING.md", "README.md",
  ".gitignore", ".prettierignore", ".prettierrc", "eslint.config.js",
  // LandingHero is the only consumer of this passive picture resource. The
  // landing route doesn't mount during A2; its imports and router stay pinned.
  "public/assets/landing/hero-1024.webp",
]);

const gitEnvironment = () => {
  const env = { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0" };
  for (const key of [
    "GIT_DIR", "GIT_COMMON_DIR", "GIT_WORK_TREE", "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_NAMESPACE", "GIT_INDEX_FILE",
    "GIT_SHALLOW_FILE",
  ]) {
    delete env[key];
  }
  return env;
};

const git = (cwd, args, input) => decoder.decode(execFileSync("git", ["--no-replace-objects", ...args], {
  cwd,
  env: gitEnvironment(),
  input,
  stdio: ["pipe", "pipe", "pipe"],
  maxBuffer: 16 * 1024 * 1024,
  timeout: 30_000,
}));

const pathClass = (path, entry) => {
  if (entry && !["100644", "100755"].includes(entry.mode)) return "unknown";
  if (protectedFiles.has(path) || /^(?:playwright|vite|vitest|tsconfig)(?:\.[^/]+)+$/.test(path)) {
    return "required";
  }
  if (reviewedNonRuntimeFiles.has(path)) return "unrelated";
  if (protectedRoots.some((prefix) => path.startsWith(prefix))) return "required";
  if ((path.startsWith("docs/") || path.startsWith(".agents/skills/")) && path.endsWith(".md")) {
    return "unrelated";
  }
  if (/^docs\/render-quality\/evidence\/.+\.(?:json|jpe?g|png|webp)$/.test(path)) return "unrelated";
  return "unknown";
};

function readCommit(repositoryRoot, commit) {
  const object = git(repositoryRoot, ["cat-file", "commit", commit]);
  const observedId = createHash("sha1").update(`commit ${Buffer.byteLength(object)}\0`).update(object).digest("hex");
  if (observedId !== commit) throw new Error("commit-object-mismatch");
  const headers = object.split("\n\n", 1)[0].split("\n");
  const tree = headers[0]?.startsWith("tree ") ? headers[0].slice(5) : "";
  const parents = headers.filter((line) => line.startsWith("parent ")).map((line) => line.slice(7));
  if (!oid.test(tree) || parents.some((parent) => !oid.test(parent))) {
    throw new Error("commit-headers-unverified");
  }
  return { tree, parents };
}

function readTree(repositoryRoot, tree) {
  const entries = new Map();
  const rows = git(repositoryRoot, ["ls-tree", "-r", "-z", "--full-tree", tree]).split("\0");
  if (rows.pop() !== "") throw new Error("tree-listing-incomplete");
  for (const row of rows) {
    const tab = row.indexOf("\t");
    const header = row.slice(0, tab);
    const match = /^([0-7]{6}) (blob|commit) ([a-f0-9]{40})$/.exec(header);
    const path = row.slice(tab + 1);
    if (!match || !path || entries.has(path)) throw new Error("tree-entry-unverified");
    const [, mode, type, blob] = match;
    entries.set(path, { mode, type, blob });
  }
  return entries;
}

function verifyRequiredObjects(repositoryRoot, entries) {
  const objects = [...new Set(entries.map(([, entry]) => entry.blob))].sort();
  const checked = git(repositoryRoot, ["cat-file", "--batch-check=%(objectname) %(objecttype)"],
    `${objects.join("\n")}\n`).trimEnd().split("\n");
  if (checked.length !== objects.length || checked.some((row, index) => row !== `${objects[index]} blob`)) {
    throw new Error("required-dependency-object-unavailable");
  }
}

function comparableEntry(entry) {
  return entry ? `${entry.mode} ${entry.type} ${entry.blob}` : "";
}

function describeChanges(baseline, candidate) {
  const changes = { required: [], unknown: [], unrelated: [] };
  for (const path of [...new Set([...baseline.keys(), ...candidate.keys()])].sort()) {
    const before = baseline.get(path);
    const after = candidate.get(path);
    if (comparableEntry(before) !== comparableEntry(after)) {
      // A replaced or removed symlink or submodule has no reviewed impact
      // model, including when its new destination looks like a normal file.
      const category = [before, after].some((entry) => entry && pathClass(path, entry) === "unknown")
        ? "unknown" : pathClass(path, after ?? before);
      changes[category].push(path);
    }
  }
  return changes;
}

/** Classify bytes from a Git commit. Reuse applies only to the reviewed profile scope. */
export function classifyA2Candidate({ repositoryRoot = process.cwd(), candidateSha } = {}) {
  const { id: profileId, baselineSha, baselineTree } = A2_CURRENT_DEPENDENCY_PROFILE;
  const report = {
    decision: decisions.unresolved,
    candidateSha: typeof candidateSha === "string" ? candidateSha : null,
    candidateTree: null,
    candidateParents: [],
    profileId,
    baselineSha,
    baselineTree,
    dependencyDigest: null,
    changedPaths: [],
    unknownPaths: [],
    unrelatedPaths: [],
    reason: "candidate-identity-invalid",
  };
  if (!oid.test(candidateSha ?? "")) return report;

  let unavailable = "repository-grafts-unverified";
  try {
    const grafts = git(repositoryRoot, ["rev-parse", "--git-path", "info/grafts"]).trim();
    if (!grafts || existsSync(resolve(repositoryRoot, grafts))) {
      return { ...report, reason: "repository-grafts-unverified" };
    }

    unavailable = "candidate-commit-unavailable";
    const candidate = readCommit(repositoryRoot, candidateSha);
    report.candidateTree = candidate.tree;
    report.candidateParents = candidate.parents;

    unavailable = "baseline-commit-unavailable";
    const baseline = readCommit(repositoryRoot, baselineSha);
    if (baseline.tree !== baselineTree) return { ...report, reason: "baseline-tree-mismatch" };

    unavailable = "baseline-tree-unavailable";
    const before = readTree(repositoryRoot, baselineTree);
    unavailable = "candidate-tree-unavailable";
    const after = readTree(repositoryRoot, candidate.tree);
    const changes = describeChanges(before, after);
    report.changedPaths = changes.required;
    report.unknownPaths = changes.unknown;
    report.unrelatedPaths = changes.unrelated;
    const required = (tree) => [...tree].filter(([path, entry]) => pathClass(path, entry) === "required");
    const candidateDependencies = required(after);
    unavailable = "required-dependency-object-unavailable";
    verifyRequiredObjects(repositoryRoot, [...required(before), ...candidateDependencies]);
    const digest = createHash("sha256");
    digest.update(JSON.stringify([profileId, candidateDependencies.map(([path, entry]) =>
      [path, entry.mode, entry.type, entry.blob])]));
    report.dependencyDigest = digest.digest("hex");

    if (changes.unknown.length) return { ...report, reason: "new-or-changed-dependency-unclassified" };
    if (changes.required.length) {
      return { ...report, decision: decisions.required, reason: "reviewed-dependency-changed" };
    }
    return { ...report, decision: decisions.reusable, reason: "reviewed-dependency-identities-unchanged" };
  } catch (error) {
    const reason = error instanceof Error && error.message === "commit-object-mismatch"
      ? error.message : unavailable;
    return { ...report, reason };
  }
}
