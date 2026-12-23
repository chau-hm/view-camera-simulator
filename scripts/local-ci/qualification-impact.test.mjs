// Run from a trusted checkout with node --test scripts/local-ci/qualification-impact.test.mjs.
// All candidate histories and untrusted file contents live in disposable repositories.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { RQ1A_BUILD_SOURCE_BLOBS, RQ1A_RELOAD_BUDGET_BUILD_SOURCE_BLOBS } from "../release-candidate-eligibility.mjs";

const checkout = fileURLToPath(new URL("../../", import.meta.url));
const install = mkdtempSync(join(tmpdir(), "ciq-trusted-fixture-"));
after(() => rmSync(install, { recursive: true, force: true }));
const cli = join(install, "scripts/local-ci/qualification-impact.mjs");
const env = {
  ...process.env,
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_NO_LAZY_FETCH: "1",
  GIT_NO_REPLACE_OBJECTS: "1",
  GIT_TERMINAL_PROMPT: "0",
  GIT_AUTHOR_NAME: "Fixture",
  GIT_AUTHOR_EMAIL: "fixture@example.invalid",
  GIT_COMMITTER_NAME: "Fixture",
  GIT_COMMITTER_EMAIL: "fixture@example.invalid",
};
// These fixtures deliberately inspect a different repository from the trusted reader.
const git = (dir, ...args) =>
  execFileSync("git", ["-C", dir, ...args], { env, encoding: "utf8" }).trimEnd();
git(install, "init", "--quiet", "-b", "main");
for (const name of [
  "local-ci/qualification-impact.mjs",
  "historical-evidence-routing.mjs",
  "historical-evidence-manifest.json",
  "historical-source-pins.mjs",
  "release-candidate-eligibility.mjs",
  "release-run-identity.mjs",
  "mirror-shift-run-evidence.mjs",
  "local-ci/selection.mjs",
  "local-ci/owners.json",
]) {
  const dest = join(install, "scripts", name);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, readFileSync(join(checkout, "scripts", name)));
}
// The canonical expander reads this source-era inventory when inspecting M7W.
const inventoryPath = JSON.parse(
  readFileSync(join(install, "scripts/historical-evidence-manifest.json")),
).sourcePins.find((pin) => pin.id === "m7w-execution").verifyInventorySpecPathsFrom;
mkdirSync(dirname(join(install, inventoryPath)), { recursive: true });
writeFileSync(join(install, inventoryPath), readFileSync(join(checkout, inventoryPath)));
writeFileSync(join(install, "package.json"), '{"name":"before"}');
git(install, "add", "-A");
git(install, "commit", "--quiet", "-m", "trusted source fixture");
// A missing transitive module in a selected policy must never be borrowed
// from a candidate or from the newer installation working tree.
const missingProfilePolicy = git(install, "rev-parse", "HEAD");
const profilePath = "scripts/rq1a-source-profile.mjs";
writeFileSync(join(install, profilePath), readFileSync(join(checkout, profilePath)));
git(install, "add", profilePath);
writeFileSync(join(install, "package.json"), '{"name":"after"}');
git(install, "commit", "--quiet", "-am", "canonical policy moves");
const policy = git(install, "rev-parse", "HEAD");
git(install, "update-ref", "refs/remotes/origin/main", policy);
const fake = "0123456789012345678901234567890123456789";
function repo(t) {
  const dir = mkdtempSync(join(tmpdir(), "ciq-impact-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  git(dir, "init", "--quiet", "-b", "main");
  const put = (name, bytes) => {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), bytes);
  };
  const commit = (message) => {
    git(dir, "add", "-A");
    git(dir, "commit", "--quiet", "--allow-empty", "-m", message);
    return git(dir, "rev-parse", "HEAD");
  };
  const makeCommit = (tree, parents, message) =>
    git(dir, "commit-tree", tree, ...parents.flatMap((p) => ["-p", p]), "-m", message);
  put("README.md", "app\n");
  const base = commit("base");
  return {
    dir,
    put,
    commit,
    base,
    makeCommit,
    tree: (sha) => git(dir, "rev-parse", sha + "^{tree}"),
  };
}
function report(dir, base, head, extra = [], exit = 0, selectedPolicy = policy) {
  const result = spawnSync(
    process.execPath,
    [cli, "--json", "--base", base, "--head", head, "--policy", selectedPolicy, ...extra],
    { env, cwd: dir, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
  );
  assert.equal(result.status, exit, result.stderr + "\n" + result.stdout.slice(0, 1600));
  const r = JSON.parse(result.stdout);
  assert.equal(r.advisory, true);
  assert.equal(r.qualification, "UNASSESSED");
  assert.equal(r.comparison, exit === 0 ? "complete" : "incomplete");
  return r;
}
function contains(list, item) {
  assert.ok(list.includes(item), "missing " + item + " in " + JSON.stringify(list));
}

test("identical source keeps ordinary validation and distinguishes unavailable source objects", (t) => {
  const { dir, base, tree } = repo(t);
  const r = report(dir, base, base);
  assert.equal(r.base, base);
  assert.equal(r.head, base);
  assert.equal(r.policy, policy);
  assert.equal(r.mergeBase, base);
  assert.equal(r.tree, tree(base));
  assert.deepEqual(r.paths, []);
  assert.deepEqual(r.historical.families, []);
  contains(r.ordinary.requiredSteps, "Unit and integration tests");
  assert.ok(r.historicalSources.missingGroups.length > 0);
  assert.ok(r.historicalSources.groups.every((g) => g.availability === "missing-locally"));
  assert.ok(r.profiles.notEvaluated.length > 0);
});

test("reports each declared RQ1-A build operand independently of the candidate bytes", (t) => {
  const { dir, base, put, commit } = repo(t);
  put("scripts/ci-local.mjs", "// different candidate runner\n");
  const rows = report(dir, base, commit("candidate runner differs")).profiles.inputs;
  assert.deepEqual(Object.fromEntries(rows
    .filter((row) => Object.hasOwn(row.declaredSourceEraOperands, "rq1aBuild"))
    .map((row) => [row.path, row.declaredSourceEraOperands.rq1aBuild])), RQ1A_BUILD_SOURCE_BLOBS);
  assert.deepEqual(Object.fromEntries(rows
    .filter((row) => Object.hasOwn(row.declaredSourceEraOperands, "rq1aReloadBudgetBuild"))
    .map((row) => [row.path, row.declaredSourceEraOperands.rq1aReloadBudgetBuild])), RQ1A_RELOAD_BUDGET_BUILD_SOURCE_BLOBS);
  const pages = rows.find((row) => row.path === "src/tests/scene-variation-e2e/pages-artifact.spec.ts");
  assert.equal(pages.declaredSourceEraOperands.reloadBudget, "5aeadf69264119bea346cc950b046b3e37bb367c");
  const runner = rows.find((row) => row.path === "scripts/ci-local.mjs");
  assert.equal(runner.changedInPr, true);
  assert.notEqual(runner.headBlob, runner.declaredSourceEraOperands.rq1aBuild);
  const pkg = rows.find((row) => row.path === "package.json");
  assert.notEqual(pkg.declaredSourceEraOperands.integrated, pkg.declaredSourceEraOperands.rq1aBuild);
});

test("shared definitions select broader history, shared renderer keeps its ordinary owner, unknown inputs remain visible", (t) => {
  const { dir, base, put, commit } = repo(t);
  const paths = [
    "package-lock.json",
    ".github/workflows/pages.yml",
    "scripts/historical-evidence-manifest.json",
  ];
  for (const path of paths) {
    git(dir, "switch", "--quiet", "--detach", base);
    put(path, "{}\n");
    const r = report(dir, base, commit("change " + path));
    contains(r.paths, path);
    contains(r.historical.families, "M7W");
    contains(r.historical.families, "M7F");
  }
  git(dir, "switch", "--quiet", "--detach", base);
  const renderer = "src/render/GroundGlassRTT.tsx";
  put(renderer, "export {};\n");
  const rendererOnly = commit("renderer");
  const rr = report(dir, base, rendererOnly);
  contains(rr.paths, renderer);
  contains(rr.historical.ordinaryOwners, "ordinary-ci:mirror-shift-reflection");
  contains(rr.ordinary.requiredSteps, "Unit and integration tests");
  const unknown = "scripts/unknown-evidence-reader.mjs";
  put(unknown, "// uncertain ownership\n");
  const mixed = report(dir, base, commit("mixed known and unresolved"));
  contains(mixed.paths, renderer);
  contains(mixed.paths, unknown);
  contains(mixed.historical.unresolved, unknown);
  contains(mixed.historical.families, "M7W");
});

test("removed and renamed-from inputs participate in qualification routing", (t) => {
  const { dir, put, commit } = repo(t);
  const old = "scripts/unknown-evidence-renamed.mjs",
    deleted = "scripts/unknown-evidence-deleted.mjs";
  put(old, "// distinct file with an unchanged body\n");
  put(deleted, "// removed dependency\n");
  const base = commit("old names");
  renameSync(join(dir, old), join(dir, "renamed.mjs"));
  rmSync(join(dir, deleted));
  const r = report(dir, base, commit("rename and remove"));
  for (const path of [old, deleted, "renamed.mjs"]) contains(r.paths, path);
  for (const path of [old, deleted]) contains(r.historical.unresolved, path);
});

test("inspection never imports candidate router or executes package hooks and leaves refs and files alone", (t) => {
  const { dir, base, put, commit } = repo(t),
    marker = join(dir, "executed.txt");
  const markerCode =
    "import {writeFileSync} from 'node:fs'; writeFileSync(" + JSON.stringify(marker) + ",'ran');";
  put("scripts/historical-evidence-routing.mjs", markerCode);
  put("scripts/local-ci/selection.mjs", markerCode);
  put(profilePath, markerCode);
  put("scripts/release-run-identity.mjs", markerCode);
  put("package.json", JSON.stringify({ scripts: { prepare: "touch executed.txt" } }));
  const head = commit("untrusted candidate");
  const before = git(dir, "show-ref", "--head");
  const r = report(dir, base, head);
  contains(r.historical.families, "M7W");
  assert.deepEqual(r.policyInputs.find((entry) => entry.path === profilePath), {
    path: profilePath,
    trustedBlob: git(install, "rev-parse", policy + ":" + profilePath),
    headBlob: git(dir, "rev-parse", head + ":" + profilePath),
  });
  assert.equal(r.policyInputs.find(entry => entry.path === "scripts/release-run-identity.mjs").trustedBlob,
    git(install, "rev-parse", policy + ":scripts/release-run-identity.mjs"));
  const incomplete = report(dir, base, head, [], 2, missingProfilePolicy);
  assert.match(incomplete.error, /rq1a-source-profile\.mjs/);
  assert.equal(existsSync(marker), false);
  assert.equal(git(dir, "show-ref", "--head"), before);
  assert.equal(git(dir, "status", "--porcelain"), "");
});

test("absent objects and moving refs report incomplete without resolving a branch name", (t) => {
  const { dir, base, put, commit } = repo(t);
  report(dir, base, fake, [], 2);
  report(dir, base, "main", [], 2);
  put("README.md", "new\n");
  commit("move main");
  report(dir, base, "main", [], 2);
});

test("multiple best merge bases and shallow history remain incomplete", (t) => {
  const { dir, base, put, commit, tree, makeCommit } = repo(t);
  put("left", "L\n");
  const a = commit("left");
  git(dir, "switch", "--quiet", "--detach", base);
  put("right", "R\n");
  const b = commit("right");
  const x = makeCommit(tree(a), [a, b], "left merge"),
    y = makeCommit(tree(b), [b, a], "right merge");
  assert.deepEqual(git(dir, "merge-base", "--all", x, y).split("\n").sort(), [a, b].sort());
  report(dir, x, y, [], 2);
  // Both objects are locally present; parent links stop at the two shallow boundaries.
  writeFileSync(join(dir, ".git", "shallow"), a + "\n" + b + "\n");
  assert.equal(git(dir, "rev-parse", "--is-shallow-repository"), "true");
  report(dir, a, b, [], 2);
});

test("a merge observation binds both parents and stays distinct from the PR head", (t) => {
  const { dir, base, put, commit, tree, makeCommit } = repo(t);
  put("feature", "change\n");
  const head = commit("PR head");
  git(dir, "switch", "--quiet", "--detach", base);
  put("upstream", "change\n");
  const target = commit("upstream");
  put("feature", "change\n");
  git(dir, "add", "-A");
  const mergedTree = git(dir, "write-tree");
  const merge = makeCommit(mergedTree, [target, head], "observed merge fixture");
  assert.notEqual(tree(head), mergedTree);
  const bare = report(dir, target, head);
  assert.equal(bare.tree, tree(head));
  assert.equal(bare.merge.source, null);
  const bound = report(dir, target, head, ["--merge", merge]);
  assert.equal(bound.head, head);
  assert.equal(bound.merge.source, merge);
  assert.equal(bound.merge.tree, mergedTree);
  const unrelated = makeCommit(mergedTree, [head, target], "wrong parent order");
  report(dir, target, head, ["--merge", unrelated], 2);
});

test("a stacked change can inherit package bytes while adding a separate change", (t) => {
  const { dir, base, put, commit } = repo(t);
  put("package.json", '{"name":"upstream-fixture"}\n');
  const upstream = commit("upstream package edit");
  put("README.md", "feature text\n");
  const head = commit("child docs edit");
  const r = report(dir, base, head, ["--upstream", upstream]);
  const pkg = r.profiles.inputs.find((row) => row.path === "package.json");
  assert.ok(pkg);
  assert.equal(pkg.inherited, true);
  assert.equal(pkg.changedInPr, false);
  assert.equal(pkg.upstreamBlob, pkg.headBlob);
  assert.notEqual(pkg.policyBlob, pkg.headBlob);
  assert.deepEqual(r.changeAttribution.branchDelta, ["README.md"]);
  assert.deepEqual(r.changeAttribution.priorStackDelta, ["package.json"]);
  put("package.json", '{"name":"child-fixture"}\n');
  const next = report(dir, base, commit("child package edit"), ["--upstream", upstream]);
  const child = next.profiles.inputs.find((row) => row.path === "package.json");
  assert.equal(child.changedInPr, true);
  assert.equal(child.inherited, false);
});

// A known workflow OID can be named by a tree without its blob being present.
test("partial store cannot turn Mirror tree-entry identity into locally available source bytes", (t) => {
  const { dir, base, makeCommit } = repo(t);
  const mktree = (row) =>
    execFileSync("git", ["-C", dir, "mktree", "--missing"], {
      env,
      input: row + "\n",
      encoding: "utf8",
    }).trim();
  const reviewedLegacy = "28afdd9eed1d88749cf3956233ffdb04f30090a9";
  const workflows = mktree("100644 blob " + reviewedLegacy + "\tmirror-shift-qualification.yml");
  const github = mktree("040000 tree " + workflows + "\tworkflows");
  const root = mktree("040000 tree " + github + "\t.github");
  const partial = makeCommit(root, [base], "partial store with named but absent workflow");
  const r = report(dir, partial, partial);
  assert.equal(r.profiles.mirror.sourceBytes, "review-required-or-unavailable");
});

// A canonical ancestor has no topic delta merely because policy advanced.
test("policy-only evolution does not imply inherited PR edits", () => {
  const old = git(install, "rev-parse", policy + "~1");
  const r = report(install, old, old);
  assert.equal(r.changeAttribution.policyParentMergeBase, old);
  assert.ok(r.profiles.inputs.find((x) => x.path === "package.json").differentFromPolicyTree);
  assert.ok(r.profiles.inputs.every((x) => !x.inherited && !x.changedInPr));
});

test("a shortened or absent candidate inventory cannot erase trusted historical operands", (t) => {
  const { dir, base, put, commit } = repo(t);
  put("package-lock.json", "{}");
  const shortened = {
    profiles: { standard: { tests: [{ specPath: "src/tests/e2e/new-candidate.spec.ts" }] } },
  };
  put(inventoryPath, JSON.stringify(shortened));
  const visible = report(dir, base, commit("short candidate inventory")).historicalSources;
  const group = (r) => r.groups.find((x) => x.id === "m7w-execution");
  assert.match(visible.operandScope, /review required/);
  assert.ok(group(visible).operands.some((x) => x.path.endsWith("new-candidate.spec.ts")));
  rmSync(join(dir, inventoryPath));
  const absent = report(dir, base, commit("remove inventory")).historicalSources;
  assert.match(absent.operandScope, /unavailable/);
  const trusted = new Set(group(absent).operands.map((x) => x.path));
  assert.ok(trusted.size > 1);
  assert.deepEqual(
    new Set(group(visible).operands.map((x) => x.path)),
    new Set([...trusted, "src/tests/e2e/new-candidate.spec.ts"]),
  );
});

test("candidate manifest cannot assign its own unknown script to ordinary CI", (t) => {
  const { dir, base, put, commit } = repo(t);
  const file = "scripts/unreviewed-qualification-tool.mjs";
  const manifestPath = "scripts/historical-evidence-manifest.json";
  const candidate = JSON.parse(readFileSync(join(install, manifestPath), "utf8"));
  candidate.ordinaryCiPaths.push({ path: file, owner: "ordinary-ci:unit-tests" });
  put(manifestPath, JSON.stringify(candidate));
  put(file, "// no trusted owner\n");
  const result = report(dir, base, commit("self-declared candidate ownership"));
  assert.ok(result.historical.unresolved.includes(file));
  assert.equal(result.historical.routing, "unresolved");
  const operands = result.policyInputs.find((input) => input.path === manifestPath);
  assert.notEqual(operands.trustedBlob, operands.headBlob);
});
