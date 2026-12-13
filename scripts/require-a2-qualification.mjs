// CI and release callers share the same source selection and enrolled verifier.
// No application or verifier module is imported from the candidate checkout.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const repository = "chau-hm/view-camera-simulator";
const sha = /^[0-9a-f]{40}$/;
// Last main commit before enforcement. Only release selection uses this boundary.
const preEnforcement = "5def4b503ef2bc908bd74535138d9d6fd161188f";

export function eventCandidate({ eventName, ref, commit, event, report }) {
  if (!sha.test(commit ?? "")) throw Error("a2-event-commit-invalid");
  if (eventName === "pull_request") {
    const pr = event.pull_request;
    if (!sha.test(pr?.base?.sha ?? "") || !sha.test(pr?.head?.sha ?? "")) throw Error("a2-pr-parents-unavailable");
    return { source: commit, base: pr.base.sha, feature: pr.head.sha };
  }
  if (eventName !== "push" || event.deleted || event.after !== commit || event.ref !== ref) throw Error("a2-push-mismatch");
  if (ref !== "refs/heads/production") return { source: commit };
  const { promotedSourceSha: source, sourceTreeSha: tree } = report?.releaseProof ?? {};
  if (!sha.test(source ?? "") || !sha.test(tree ?? "") || report.releaseProof.eventAfterSha !== commit ||
      report.releaseProof.sourceIsVerifiedMainAncestor !== true || report.releaseProof.destinationTreeSha !== tree) {
    throw Error("a2-release-proof-missing");
  }
  return { source, tree, release: true };
}

export async function requireA2({ source, tree, base, feature, release = false, repositoryRoot = process.cwd() }) {
  const git = (...args) => execFileSync("git", ["--no-replace-objects", ...args], {
    cwd: repositoryRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, GIT_GRAFT_FILE: "/dev/null", GIT_TERMINAL_PROMPT: "0" },
  }).trim();
  if (!sha.test(source ?? "") || git("rev-parse", "--verify", source + "^{commit}") !== source ||
      (release && (!sha.test(tree ?? "") || git("rev-parse", source + "^{tree}") !== tree))) throw Error("a2-source-mismatch");
  if (!["https://github.com/" + repository, "https://github.com/" + repository + ".git",
    "git@github.com:" + repository + ".git"].includes(git("remote", "get-url", "origin"))) throw Error("a2-origin-invalid");
  if (release && git("merge-base", preEnforcement, source) === source) {
    return { decision: "A2_PRE_POLICY_RELEASE_SOURCE", source, tree, cutoff: preEnforcement };
  }

  const registry = process.env.A2_AUTHORITY_REGISTRY;
  const authority = JSON.parse(registry || "{}").activeSource;
  if (!sha.test(authority ?? "")) throw Error("a2-authority-unconfigured");
  git("fetch", "--no-tags", "origin", "refs/heads/main:refs/remotes/origin/main");
  if (git("merge-base", authority, "refs/remotes/origin/main") !== authority) throw Error("a2-authority-not-canonical");

  const root = mkdtempSync(join(tmpdir(), "a2-enrolled-"));
  const trusted = join(root, "authority");
  const load = name => import(pathToFileURL(join(trusted, "scripts/ground-glass-a2", name)).href);
  let attached = false;
  try {
    git("worktree", "add", "--detach", trusted, authority);
    attached = true;
    const { resolveA2Authority } = await load("authority-profile.mjs");
    // Authenticate the active toolchain. Receipts are independently resolved
    // against their own dispatch, profile and authenticated upload time.
    resolveA2Authority({ repositoryRoot: trusted, registry, dispatchSha: authority,
      issuing: true, issuedAt: new Date().toISOString() });
    const { qualificationSource } = await load("qualification-source.mjs");
    const selected = qualificationSource(repositoryRoot, source, { base, feature });
    const { requireA2CandidateQualification } = await load("hosted-candidate.mjs");
    const result = await requireA2CandidateQualification({ repositoryRoot: trusted, candidateSha: source, registry });
    if (!["A2_CURRENT_CANDIDATE_QUALIFIED", "A2_EXISTING_QUALIFICATION_REUSABLE"].includes(result?.decision) ||
        result.candidate?.source !== source || result.candidate.tree !== selected.tree ||
        JSON.stringify(result.candidate.parents) !== JSON.stringify(selected.parents) ||
        !/^[a-f0-9]{64}$/.test(result.candidate.dependencyDigest ?? "")) throw Error("a2-admission-mismatch");
    return result;
  } finally {
    if (attached) git("worktree", "remove", trusted);
    rmdirSync(root);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { GITHUB_REPOSITORY, GITHUB_EVENT_NAME: eventName, GITHUB_REF: ref, GITHUB_SHA: commit,
    GITHUB_EVENT_PATH, A2_HISTORICAL_REPORT } = process.env;
  if (GITHUB_REPOSITORY !== repository) throw Error("a2-repository-mismatch");
  if (execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim() !== commit) {
    throw Error("a2-checkout-mismatch");
  }
  const json = path => JSON.parse(readFileSync(path, "utf8"));
  const selected = eventCandidate({ eventName, ref, commit, event: json(GITHUB_EVENT_PATH),
    report: ref === "refs/heads/production" ? json(A2_HISTORICAL_REPORT) : undefined });
  console.log(JSON.stringify(await requireA2(selected)));
}
