// Select an existing commit for a maintainer dispatch. This command issues no evidence.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const repo = "chau-hm/view-camera-simulator";
const sha = /^[a-f0-9]{40}$/;
export function qualificationSource(root, source, { base, feature } = {}) {
  if (!sha.test(source) || (base !== undefined && !sha.test(base)) || (feature !== undefined && !sha.test(feature))) {
    throw new Error("a2-source-identity-invalid");
  }
  const read = (...args) => execFileSync("git", ["--no-replace-objects", "-C", root, ...args], {
    env: { PATH: process.env.PATH, HOME: process.env.HOME, GIT_GRAFT_FILE: "/dev/null" }, encoding: "utf8",
  }).trim();
  const [commit, tree, ...parents] = read("show", "-s", "--format=%H %T %P", source).split(" ");
  if (commit !== source || !sha.test(tree)) throw new Error("a2-source-identity-mismatch");
  if (base !== undefined || feature !== undefined) {
    if (parents.length !== 2 || parents[0] !== base || parents[1] !== feature) throw new Error("a2-synthetic-merge-stale");
  }
  return { source, tree, parents };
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
  } else throw new Error("usage: qualification-source.mjs pr NUMBER | main | exact SHA");
  console.log(JSON.stringify(selected));
}
