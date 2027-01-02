import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, it } from "vitest";
// @ts-expect-error The review command is plain JavaScript.
import { equivalentTarget, verifyCheckout, verifyInstall, checkLanes } from "../../../scripts/local-qualification.mjs";

const scratch: string[] = [];
function temp() {
  const dir = mkdtempSync(join(tmpdir(), "local-review-"));
  scratch.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true });
});

it("checks actual ordered merge parents, tree, original and modes, without substituting a hosted receipt", () => {
  const root = temp();
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=test@example.invalid", ...args], { cwd: root, encoding: "utf8" }).trim();
  git("init", "-q");
  const file = join(root, "tool");
  writeFileSync(file, "first");
  git("add", ".");
  const base = git("commit-tree", git("write-tree"), "-m", "base");
  writeFileSync(file, "measured");
  git("add", ".");
  const tree = git("write-tree");
  const source = git("commit-tree", tree, "-p", base, "-m", "head");
  const measured = { source, tree, parents: [base] };
  const merge = (msg: string) => git("commit-tree", git("write-tree"), "-p", base, "-p", source, "-m", msg);
  const preview = merge("preview"), main = merge("canonical");
  expect(main).not.toBe(preview);
  for (const sha of [preview, main]) {
    expect(equivalentTarget(root, measured, sha, base)).toEqual({ source: sha, tree, parents: [base, source] });
    expect(() => equivalentTarget(root, measured, sha, source)).toThrow("merge-stale");
    expect(() => equivalentTarget(root, { ...measured, parents: [] }, sha, base)).toThrow("original-source-mismatch");
    expect(() => equivalentTarget(root, measured, sha)).toThrow("expected-merge-base");
  }
  git("update-index", "--chmod=+x", "tool");
  expect(() => equivalentTarget(root, measured, merge("executable"), base)).toThrow("changed-content");
  for (const name of ["fixture", "package-lock.json", "vite.config.ts", "docs.md"]) {
    git("read-tree", tree);
    writeFileSync(join(root, name), "edited");
    git("add", name);
    expect(() => equivalentTarget(root, measured, merge(name), base)).toThrow("changed-content");
  }
  git("read-tree", tree);
  rmSync(file);
  symlinkSync("fixture", file);
  git("add", "tool");
  expect(() => equivalentTarget(root, measured, merge("link"), base)).toThrow("changed-content");
});

it("checks actual installed versions, lock pairs, shim targets and executable bytes", () => {
  const dir = temp(), dep = join(dir, "node_modules/tool");
  mkdirSync(dep, { recursive: true });
  const lock = (version: string) => JSON.stringify({ packages: { "node_modules/tool": { version, integrity: "fixture" } } });
  const manifest = join(dep, "package.json"), binary = join(dep, "run");
  writeFileSync(join(dir, "package-lock.json"), lock("1"));
  writeFileSync(join(dir, "node_modules/.package-lock.json"), lock("2"));
  expect(() => verifyInstall(dir)).toThrow("unmatched-install");
  writeFileSync(join(dir, "node_modules/.package-lock.json"), lock("1"));
  writeFileSync(manifest, '{"version":"2"}');
  expect(() => verifyInstall(dir)).toThrow("unmatched-install");
  writeFileSync(manifest, '{"version":"1"}');
  writeFileSync(binary, "first");
  const before = verifyInstall(dir);
  chmodSync(binary, 0o755);
  expect(verifyInstall(dir)).not.toBe(before);
  const executable = verifyInstall(dir);
  writeFileSync(binary, "changed");
  expect(verifyInstall(dir)).not.toBe(executable);
  symlinkSync(manifest, join(dep, "helper"));
  symlinkSync(join(dir, "package-lock.json"), join(dep, "external"));
  expect(() => verifyInstall(dir)).toThrow("unexpected-tool-path");
});

it("requires each reflection spec, seeded gather and optical fault controls together", () => {
  const markers = ["ground-glass-gather-depth", "ground-glass-reflection-focus", "planar-reflection"]
    .map(name => "PASS: Playwright Mirror Shift WebGL: mirror-shift-" + name + ".spec.ts");
  const lanes = {
    reflectionLog: markers.join("\n"),
    gatherLog: ["PASS: Playwright Chromium: ground-glass-dof-stability.spec.ts",
      ...["1308956167", "2216828045", "2706139994"].map(seed => 'Ground Glass seeded stability evidence {"seed":"' + seed + '",')].join("\n"),
    controlsLog: "Ground Glass DOF depth-edge fixture: 1 passed",
  };
  expect(() => checkLanes(lanes)).not.toThrow();
  for (const [key, log] of Object.entries(lanes)) {
    for (const line of log.split("\n")) expect(() => checkLanes({ ...lanes, [key]: log.replace(line, "") })).toThrow();
  }
});

function checkoutFixture() {
  const root = temp();
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=test@example.invalid", ...args], { cwd: root, encoding: "utf8" });
  const put = (path: string) => {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, "fixture");
    return file;
  };
  git("init", "-q");
  writeFileSync(join(root, ".gitignore"), "*.log\n.env*\n.agents/output/ci-local/\nnode_modules/\ndist/\ntest-results/\nplaywright-report/\n");
  put(".agents/tracked");
  git("add", ".");
  git("commit", "-qm", "base");
  return { root, git, put };
}

it("accepts generated reports even when Git collapses their parent, but still checks its siblings", () => {
  const { root, git, put } = checkoutFixture();
  expect(() => verifyCheckout(root)).not.toThrow();
  put(".agents/output/ci-local/run/deep/report.json");
  const paths = git("ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "--no-empty-directory", "-z");
  expect(paths.split("\0")).toContain(".agents/output/");
  expect(() => verifyCheckout(root)).not.toThrow();
  for (const dir of ["dist", "node_modules", "test-results", "playwright-report"]) put(dir + "/generated");
  expect(() => verifyCheckout(root)).not.toThrow();
  for (const path of [
    ".agents/output/outside.log", ".agents/output/nested/other.log",
    ".agents/output/ci-local-other/error.log", ".agents/outside.log",
    ".agents/output/ci-local\nother.log", ".env.local", "untracked",
  ]) {
    const file = put(path);
    expect(() => verifyCheckout(root), path).toThrow("use-clean-isolated-checkout");
    rmSync(file);
  }
  expect(() => verifyCheckout(root)).not.toThrow();
  git("update-index", "--assume-unchanged", ".agents/tracked");
  writeFileSync(join(root, ".agents/tracked"), "changed");
  expect(() => verifyCheckout(root)).toThrow("hidden-index-state");
  git("update-index", "--no-assume-unchanged", ".agents/tracked");
  expect(() => verifyCheckout(root)).toThrow("use-clean-isolated-checkout");
});

it.each([".agents/output/ci-local", ".agents/output"])("rejects a file or symlink at %s", name => {
  const { root, put } = checkoutFixture();
  const path = put(name);
  expect(() => verifyCheckout(root)).toThrow("use-clean-isolated-checkout");
  rmSync(path);
  symlinkSync(temp(), path, "dir");
  expect(() => verifyCheckout(root)).toThrow("use-clean-isolated-checkout");
});
