// Read exact source identities. No optical evidence is issued or verified here.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const repo = "chau-hm/view-camera-simulator";
const sha = /^[a-f0-9]{40}$/;
const git = (root, ...args) => execFileSync("git", ["--no-replace-objects", "-c", "advice.graftFileDeprecated=false", "-C", root, ...args], {
  env: { PATH: process.env.PATH, HOME: process.env.HOME, GIT_GRAFT_FILE: "/dev/null" }, encoding: "utf8",
}).trim();

export function qualificationSource(root, source, { base, feature } = {}) {
  if (!sha.test(source) || (base !== undefined && !sha.test(base)) || (feature !== undefined && !sha.test(feature))) {
    throw new Error("a2-source-identity-invalid");
  }
  const [commit, tree, ...parents] = git(root, "show", "-s", "--format=%H %T %P", source).split(" ");
  if (commit !== source || !sha.test(tree)) throw new Error("a2-source-identity-mismatch");
  if (base !== undefined || feature !== undefined) {
    if (parents.length !== 2 || parents[0] !== base || parents[1] !== feature) throw new Error("a2-synthetic-merge-stale");
  }
  return { source, tree, parents };
}

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

// CI checks the real event and committed inputs before installing anything.
// Graph review and the local optical decision are separate human controls.
export function verifyEventSource(root, env, event) {
  const { GITHUB_EVENT_NAME: name, GITHUB_SHA: source, GITHUB_REF: ref } = env;
  const origins = [`https://github.com/${repo}`, `https://github.com/${repo}.git`, `git@github.com:${repo}.git`];
  if (!origins.includes(git(root, "remote", "get-url", "origin")) ||
      env.GITHUB_REPOSITORY !== repo || event.repository?.id !== 1283640696 ||
      event.repository.full_name !== repo || git(root, "rev-parse", "HEAD") !== source ||
      git(root, "status", "--porcelain", "--untracked-files=all")) throw Error("ci-checkout-mismatch");
  let parents;
  if (name === "pull_request") {
    const pr = event.pull_request;
    if (!Number.isSafeInteger(event.number) || event.number < 1 || ref !== `refs/pull/${event.number}/merge` ||
        pr?.base?.repo?.id !== event.repository.id || pr.base.repo.full_name !== repo ||
        !sha.test(pr.base.sha) || !sha.test(pr.head?.sha)) throw Error("ci-pr-mismatch");
    parents = { base: pr.base.sha, feature: pr.head.sha };
  } else if (name !== "push" || event.deleted !== false || event.after !== source ||
      event.ref !== ref || !ref?.startsWith("refs/heads/")) throw Error("ci-push-mismatch");
  const identity = qualificationSource(root, source, parents);
  const read = path => {
    const bytes = readFileSync(resolve(root, path));
    const blob = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
    if (git(root, "ls-tree", source, "--", path) !== `100644 blob ${blob}\t${path}`) throw Error("ci-package-source-mismatch");
    return bytes;
  };
  const manifest = read("package.json"), lock = read("package-lock.json");
  // Pin all producer scripts, lifecycle hooks and package settings separately
  // from dependency declarations. npm ci still validates the resolved graph.
  const { dependencies, devDependencies, ...settings } = JSON.parse(manifest);
  const locked = JSON.parse(lock).packages?.[""];
  if (sha256(JSON.stringify(settings)) !== "f900d5beb21037be64a80d207d5db06f92be969ab3e99f7ce5ed3903b2a35c27" ||
      !dependencies || !devDependencies || JSON.stringify(dependencies) !== JSON.stringify(locked?.dependencies) ||
      JSON.stringify(devDependencies) !== JSON.stringify(locked?.devDependencies)) throw Error("ci-package-contract-mismatch");
  return { event: name, ref, ...identity, packageSha256: sha256(manifest), packageLockSha256: sha256(lock) };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [mode, identifier] = process.argv.slice(2);
  const api = (path) => JSON.parse(execFileSync("gh", ["api", "repos/" + repo + "/" + path], { encoding: "utf8" }));
  let selected;
  if (mode === "pr" && /^[1-9][0-9]*$/.test(identifier)) {
    const pr = api("pulls/" + identifier);
    if (pr.state !== "open" || pr.base.ref !== "main" || pr.base.repo.full_name !== repo || pr.mergeable === false) throw new Error("a2-pr-base-or-state-unverified");
    selected = qualificationSource(".", pr.merge_commit_sha, { base: pr.base.sha, feature: pr.head.sha });
  } else if (mode === "main" && identifier === undefined) {
    selected = qualificationSource(".", api("git/ref/heads/main").object.sha);
  } else if (mode === "exact" && sha.test(identifier)) {
    selected = qualificationSource(".", identifier);
  } else if (mode === "event" && identifier === undefined) {
    selected = verifyEventSource(".", process.env, JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")));
  } else throw new Error("usage: qualification-source.mjs pr NUMBER | main | exact SHA | event");
  console.log(JSON.stringify(selected));
}
