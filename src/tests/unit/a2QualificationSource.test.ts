import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
// @ts-expect-error The operational CLI is plain JavaScript.
import { qualificationSource, verifyEventSource } from "../../../scripts/ground-glass-a2/qualification-source.mjs";

it("distinguishes a feature, PR merge and canonical squash even when their trees match", () => {
  const root = mkdtempSync(join(tmpdir(), "a2-integration-"));
  const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
  try {
    git("init", "-q", "-b", "main");
    git("config", "user.name", "A2 fixture");
    git("config", "user.email", "fixture@example.invalid");
    git("commit", "--allow-empty", "-qm", "base");
    const base = git("rev-parse", "HEAD");
    git("switch", "-qc", "feature");
    writeFileSync(join(root, "scene"), "candidate");
    for (const path of ["package.json", "package-lock.json"]) writeFileSync(join(root, path), readFileSync(path));
    git("add", "scene", "package.json", "package-lock.json");
    git("commit", "-qm", "feature");
    const feature = git("rev-parse", "HEAD");
    git("switch", "-q", "main");
    git("merge", "--no-ff", "-qm", "synthetic merge", feature);
    const merge = git("rev-parse", "HEAD");
    const tree = git("rev-parse", "HEAD^{tree}");
    const squash = git("commit-tree", tree, "-p", base, "-m", "squash");
    const repository = { id: 1283640696, full_name: "chau-hm/view-camera-simulator" };
    git("switch", "--detach", "-q", merge);
    git("remote", "add", "origin", "https://github.com/" + repository.full_name);
    const env = { GITHUB_REPOSITORY: repository.full_name, GITHUB_SHA: merge, GITHUB_EVENT_NAME: "pull_request", GITHUB_REF: "refs/pull/1/merge" };
    const pr = { repository, number: 1, pull_request: { base: { sha: base, repo: repository }, head: { sha: feature, repo: { full_name: "test-fork/view-camera-simulator" } } } };
    expect(verifyEventSource(root, env, pr)).toMatchObject({ event: "pull_request", source: merge, tree, parents: [base, feature],
      packageSha256: expect.stringMatching(/^[0-9a-f]{64}$/), packageLockSha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
    const eventPath = join(root, ".git", "event.json");
    writeFileSync(eventPath, JSON.stringify(pr));
    const cli = execFileSync(process.execPath, [resolve("scripts/ground-glass-a2/qualification-source.mjs"), "event"], {
      cwd: root, env: { PATH: process.env.PATH, ...env, GITHUB_EVENT_PATH: eventPath }, encoding: "utf8",
    });
    expect(JSON.parse(cli)).toEqual(verifyEventSource(root, env, pr));
    expect(() => verifyEventSource(root, { ...env, GITHUB_SHA: feature }, pr)).toThrow("checkout-mismatch");
    expect(() => verifyEventSource(root, env, { ...pr, number: 2 })).toThrow("pr-mismatch");
    expect(() => verifyEventSource(root, env, { ...pr, pull_request: { ...pr.pull_request, head: { sha: squash } } })).toThrow("merge-stale");
    const pushEnv = { ...env, GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/main" };
    const push = { repository, ref: pushEnv.GITHUB_REF, after: merge, deleted: false };
    expect(verifyEventSource(root, pushEnv, push)).toMatchObject({ event: "push", source: merge, tree });
    for (const invalid of [{ ref: "refs/heads/other" }, { after: feature }, { deleted: true }, { repository: { ...repository, id: 2 } }]) {
      expect(() => verifyEventSource(root, pushEnv, { ...push, ...invalid })).toThrow("mismatch");
    }
    expect(qualificationSource(root, merge, { base, feature })).toEqual({ source: merge, tree, parents: [base, feature] });
    expect(qualificationSource(root, squash)).toEqual({ source: squash, tree, parents: [base] });
    expect(qualificationSource(root, feature).source).not.toBe(squash);
    expect(() => qualificationSource(root, squash, { base, feature })).toThrow("merge-stale");
    expect(() => qualificationSource(root, merge, { base: feature, feature: base })).toThrow("merge-stale");
    git("remote", "set-url", "origin", "https://github.com/test-fork/view-camera-simulator");
    expect(() => verifyEventSource(root, env, pr)).toThrow("checkout-mismatch");
    git("remote", "set-url", "origin", "https://github.com/" + repository.full_name + ".git");
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    for (const change of [{ ...pkg, scripts: { ...pkg.scripts, preinstall: "exit 0" } }, { ...pkg, dependencies: { ...pkg.dependencies, three: "*" } }]) {
      writeFileSync(join(root, "package.json"), JSON.stringify(change));
      expect(() => verifyEventSource(root, pushEnv, push)).toThrow("checkout-mismatch");
      git("commit", "-qam", "modified producer inputs");
      const after = git("rev-parse", "HEAD");
      expect(() => verifyEventSource(root, { ...pushEnv, GITHUB_SHA: after }, { ...push, after })).toThrow("package-contract-mismatch");
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});
