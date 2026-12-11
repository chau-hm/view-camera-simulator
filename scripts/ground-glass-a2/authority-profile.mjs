import { execFileSync } from "node:child_process";
import { devNull } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const workflow = ".github/workflows/a2-qualification.yml";
const sha = /^[a-f0-9]{40}$/;
const canonicalOrigins = new Set(["https://github.com/chau-hm/view-camera-simulator",
  "https://github.com/chau-hm/view-camera-simulator.git", "git@github.com:chau-hm/view-camera-simulator.git"]);
const authorityInputs = [
  workflow, "scripts/ground-glass-a1", "scripts/ground-glass-a2",
  "scripts/fetch-a2-test-sources.mjs", "scripts/mirror-shift-run-evidence.mjs",
  "scripts/extract-pages-artifact.py", "scripts/e2e-spec-policy.mjs",
  "src/tests/render-quality", "src/tests/e2e/fixtures", "src/tests/e2e/helpers/groundGlassA1Frame.ts",
  "src/tests/e2e/helpers/groundGlassA1Orientation.ts",
  "docs/architecture/environment-readiness/a2-tilted-response-spec.md",
  "docs/architecture/environment-readiness/11-opt-in-courtyard-render-extent.md",
  "package.json", "package-lock.json", "playwright.config.ts", "playwright.rq3a.config.ts", "vite.config.ts",
  "tsconfig.json", "tsconfig.app.json", "tsconfig.node.json",
];
// Include optional config files even when absent at enrollment.
// Older enrollments predate this Mirror Shift policy import. Bind its exact
// presence and blob whenever it exists in the enrolled execution source.
const optionalInputs = ["scripts/rq1a-source-profile.mjs", ".npmrc", ".node-version", ".nvmrc", ".env", ".env.production", ".env.development", ".env.local", ".env.test",
  ".env.development.local", ".env.production.local", ".env.test.local", "npm-shrinkwrap.json",
  "playwright.config.js", "playwright.config.cjs", "playwright.config.mjs",
  "vite.config.js", "vite.config.mjs", "vite.config.cjs", "vite.config.mts", "vite.config.cts",
  "scripts/package.json", "src/package.json", "src/tests/package.json", "src/tests/e2e/package.json", "src/tests/e2e/helpers/package.json"];
const fail = (reason) => { throw new Error("a2-authority-" + reason); };
const timestamp = (value) => {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms) || typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) fail("time-invalid");
  return ms;
};

function parseRegistry(input) {
  const registry = typeof input === "string" ? JSON.parse(input) : input;
  if (!registry || !sha.test(registry.activeSource) || !Array.isArray(registry.profiles) || !registry.profiles.length) fail("registry-unconfigured");
  const ids = new Set(), sources = new Set();
  for (const entry of registry.profiles) {
    if (!entry || !/^[a-z][a-z0-9-]{0,63}$/.test(entry.profileId) || !sha.test(entry.source) ||
        ids.has(entry.profileId) || sources.has(entry.source) || !["active", "retired", "revoked"].includes(entry.status)) fail("registry-invalid");
    const start = timestamp(entry.startsAt);
    if ((entry.status === "retired" && !entry.endsAt) || (entry.endsAt && timestamp(entry.endsAt) <= start)) fail("registry-window-invalid");
    ids.add(entry.profileId);
    sources.add(entry.source);
  }
  const active = registry.profiles.filter((entry) => entry.status === "active");
  if (active.length !== 1 || active[0].source !== registry.activeSource) fail("active-version-invalid");
  return registry;
}

export function resolveA2Authority({ repositoryRoot, dispatchSha, registry, issuedAt, issuing = false, profileId }) {
  const policy = parseRegistry(registry);
  if (!sha.test(dispatchSha)) fail("dispatch-invalid");
  const selected = profileId === undefined && issuing
    ? policy.profiles.find((entry) => entry.source === policy.activeSource)
    : policy.profiles.find((entry) => entry.profileId === profileId);
  if (!selected || selected.status === "revoked" || (issuing && selected.status !== "active")) fail("version-ineligible");
  const when = timestamp(issuedAt);
  if (when < timestamp(selected.startsAt) || (selected.endsAt && when >= timestamp(selected.endsAt))) fail("outside-issuance-window");

  const git = (...args) => execFileSync("git", ["--no-replace-objects", ...args], {
    cwd: repositoryRoot, encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
    env: { PATH: process.env.PATH, GIT_GRAFT_FILE: devNull, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: devNull, GIT_NO_LAZY_FETCH: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  }).trimEnd();
  if (!canonicalOrigins.has(git("remote", "get-url", "origin"))) fail("origin-unverified");
  // The workflow checkout fetches the complete canonical history. The admitting
  // process must independently refresh origin/main before calling this verifier.
  if (git("rev-parse", "--verify", selected.source + "^{commit}") !== selected.source ||
      git("rev-parse", "--verify", dispatchSha + "^{commit}") !== dispatchSha ||
      git("merge-base", selected.source, dispatchSha) !== selected.source ||
      git("merge-base", dispatchSha, "refs/remotes/origin/main") !== dispatchSha) fail("canonical-history-unverified");
  const listing = (rev) => git("ls-tree", "-z", rev, "--", ...authorityInputs, ...optionalInputs);
  const enrolled = listing(selected.source);
  const present = new Set(enrolled.split("\0").filter(Boolean).map((entry) => entry.split("\t")[1]));
  if (authorityInputs.some((path) => !present.has(path)) || listing(dispatchSha) !== enrolled) fail("closure-mismatch");
  const workflowBlob = git("rev-parse", "--verify", selected.source + ":" + workflow);
  return { profileId: selected.profileId, source: selected.source, dispatchSha, executionSha: selected.source, workflowBlob };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const identity = resolveA2Authority({
    repositoryRoot: process.cwd(), registry: process.env.A2_AUTHORITY_REGISTRY, dispatchSha: process.env.GITHUB_SHA,
    issuing: true, issuedAt: new Date().toISOString(),
  });
  if (process.env.GITHUB_REPOSITORY !== "chau-hm/view-camera-simulator" || process.env.GITHUB_REF !== "refs/heads/main" ||
      process.env.GITHUB_EVENT_NAME !== "workflow_dispatch" || process.env.GITHUB_WORKFLOW_SHA !== identity.dispatchSha ||
      process.env.GITHUB_WORKFLOW_REF !== "chau-hm/view-camera-simulator/" + workflow + "@refs/heads/main" ||
      execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim() !== identity.executionSha) fail("execution-context-invalid");
  console.log(JSON.stringify(identity));
}
