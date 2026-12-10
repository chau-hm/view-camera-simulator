import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error The authority CLI exports its Git verifier from JavaScript.
import { resolveA2Authority } from "../../../scripts/ground-glass-a2/authority-profile.mjs";

const workflow = ".github/workflows/a2-qualification.yml";
const now = "2026-12-10T00:00:00Z";
const cutoff = "2026-12-11T00:00:00Z";
let root: string, a: string;
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const write = (path: string, contents: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), contents);
};
const commit = (title: string) => {
  git("add", ".");
  git("commit", "-qm", title);
  const sha = git("rev-parse", "HEAD");
  git("update-ref", "refs/remotes/origin/main", sha);
  return sha;
};
const v1 = () => ({ profileId: "a2-v1", source: a, startsAt: now, status: "active" });
const registry = () => ({ activeSource: a, profiles: [v1()] });
const issue = (dispatchSha: string) => resolveA2Authority({ repositoryRoot: root, registry: JSON.stringify(registry()), dispatchSha, issuedAt: now, issuing: true });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "a2-profile-history-"));
  git("init", "-q", "-b", "main");
  git("config", "user.name", "A2 authority tests");
  git("config", "user.email", "a2@example.invalid");
  git("remote", "add", "origin", "https://github.com/chau-hm/view-camera-simulator.git");
  for (const path of [workflow, "scripts/ground-glass-a1/source-injection.mjs", "scripts/ground-glass-a2/authority-profile.mjs",
    "scripts/ground-glass-a2/candidate-assessment.mjs", "scripts/fetch-a2-test-sources.mjs", "scripts/mirror-shift-run-evidence.mjs",
    "scripts/extract-pages-artifact.py", "scripts/e2e-spec-policy.mjs", "src/tests/render-quality/groundGlassA1OpticalAcceptance.ts",
    "src/tests/e2e/fixtures/ground-glass-a2-clear-edge.html", "src/tests/e2e/helpers/groundGlassA1Frame.ts",
    "src/tests/e2e/helpers/groundGlassA1Orientation.ts", "docs/architecture/environment-readiness/a2-tilted-response-spec.md",
    "docs/architecture/environment-readiness/11-opt-in-courtyard-render-extent.md", "package.json", "package-lock.json", "playwright.config.ts",
    "playwright.rq3a.config.ts", "vite.config.ts", "tsconfig.json", "tsconfig.app.json", "tsconfig.node.json"]) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    copyFileSync(path, join(root, path));
  }
  a = commit("independently enrolled canonical source");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("versioned A2 authority from canonical Git history", () => {
  it("issues at A and later B with unchanged authority inputs, and verifies A after advancement", () => {
    const original = issue(a);
    write("src/components/Gallery.tsx", "export const title = 'Gallery';");
    const b = commit("unrelated application work");
    expect(issue(b)).toEqual({ ...original, dispatchSha: b });
    expect(original).toMatchObject({ source: a, executionSha: a, profileId: "a2-v1", dispatchSha: a });
    expect(resolveA2Authority({ repositoryRoot: root, registry: registry(), profileId: "a2-v1", issuedAt: now, dispatchSha: a })).toEqual(original);
  });
  it.each([workflow, "scripts/ground-glass-a2/candidate-assessment.mjs", "scripts/ground-glass-a1/source-injection.mjs",
    "scripts/mirror-shift-run-evidence.mjs", "package-lock.json", ".npmrc", "playwright.config.js", "src/tests/e2e/helpers/groundGlassA1Frame.ts", "src/tests/render-quality/new-helper.ts"])("rejects an unauthorized change in %s", (path) => {
    write(path, "changed");
    expect(() => issue(commit("change trusted dependency"))).toThrow("closure-mismatch");
  });
  it("binds the presence and subsequent bytes of the RQ1-A Mirror Shift policy", () => {
    const path = "scripts/rq1a-source-profile.mjs";
    write(path, "export const reviewed = true;");
    const added = commit("new trusted policy input");
    expect(() => issue(added)).toThrow("closure-mismatch");
    const enrolled = { activeSource: added, profiles: [{ ...v1(), source: added }] };
    const check = (dispatchSha: string) => resolveA2Authority({
      repositoryRoot: root, registry: enrolled, dispatchSha, issuedAt: now, issuing: true,
    });
    expect(check(added).executionSha).toBe(added);
    write(path, "export const reviewed = false;");
    expect(() => check(commit("substituted policy"))).toThrow("closure-mismatch");
    expect(issue(a).executionSha).toBe(a);
  });
  it("rotates without accepting retired issuances, revoked receipts or false version claims", () => {
    const original = issue(a);
    write(workflow, "independently reviewed V2 workflow");
    const c = commit("V2 workflow");
    const old = { ...v1(), status: "retired", endsAt: cutoff };
    const next = { profileId: "a2-v2", source: c, startsAt: cutoff, status: "active" };
    const policy = { activeSource: c, profiles: [old, next] };
    const before = { repositoryRoot: root, registry: policy, dispatchSha: a, issuedAt: now, profileId: old.profileId };
    expect(resolveA2Authority(before)).toEqual(original);
    expect(() => resolveA2Authority({ ...before, issuedAt: cutoff })).toThrow("outside-issuance-window");
    expect(() => resolveA2Authority({ ...before, issuing: true })).toThrow("version-ineligible");
    expect(() => resolveA2Authority({ ...before, profileId: "forged" })).toThrow("version-ineligible");
    expect(resolveA2Authority({ ...before, dispatchSha: c, issuedAt: cutoff, profileId: next.profileId, issuing: true })).toMatchObject({ source: c, executionSha: c });
    old.status = "revoked";
    expect(() => resolveA2Authority(before)).toThrow("version-ineligible");
  });
  it("rejects candidate-branch enrollment and noncanonical origins", () => {
    write("README.md", "candidate-only commit");
    const side = commit("feature branch");
    git("update-ref", "refs/remotes/origin/main", a);
    expect(() => issue(side)).toThrow("canonical-history-unverified");
    expect(() => resolveA2Authority({ repositoryRoot: root, registry: { activeSource: side, profiles: [{ ...v1(), source: side }] },
      dispatchSha: side, issuedAt: now, issuing: true })).toThrow("canonical-history-unverified");
    git("remote", "set-url", "origin", "https://example.invalid/fork");
    expect(() => issue(a)).toThrow("origin-unverified");
  });
});
