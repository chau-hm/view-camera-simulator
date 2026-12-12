import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { devNull } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const workflow = ".github/workflows/a2-qualification.yml";
const resolverPath = "scripts/ground-glass-a2/authority-profile.mjs";
const descriptorPath = "scripts/ground-glass-a2/authority-policy.json";
const sha = /^[a-f0-9]{40}$/;
const sha256 = /^[a-f0-9]{64}$/;
const canonicalOrigins = new Set(["https://github.com/chau-hm/view-camera-simulator",
  "https://github.com/chau-hm/view-camera-simulator.git", "git@github.com:chau-hm/view-camera-simulator.git"]);

// These are the original NUL-delimited Git-listing operands. The v1/v2 policy
// predates the RQ1-A import; v3 binds the additional optional path. Never edit
// an existing policy's operands to describe a later enrollment.
const authorityInputs = Object.freeze([
  workflow, "scripts/ground-glass-a1", "scripts/ground-glass-a2",
  "scripts/fetch-a2-test-sources.mjs", "scripts/mirror-shift-run-evidence.mjs",
  "scripts/extract-pages-artifact.py", "scripts/e2e-spec-policy.mjs",
  "src/tests/render-quality", "src/tests/e2e/fixtures", "src/tests/e2e/helpers/groundGlassA1Frame.ts",
  "src/tests/e2e/helpers/groundGlassA1Orientation.ts",
  "docs/architecture/environment-readiness/a2-tilted-response-spec.md",
  "docs/architecture/environment-readiness/11-opt-in-courtyard-render-extent.md",
  "package.json", "package-lock.json", "playwright.config.ts", "playwright.rq3a.config.ts", "vite.config.ts",
  "tsconfig.json", "tsconfig.app.json", "tsconfig.node.json",
]);
const originalOptionalInputs = Object.freeze([".npmrc", ".node-version", ".nvmrc", ".env", ".env.production", ".env.development", ".env.local", ".env.test",
  ".env.development.local", ".env.production.local", ".env.test.local", "npm-shrinkwrap.json",
  "playwright.config.js", "playwright.config.cjs", "playwright.config.mjs",
  "vite.config.js", "vite.config.mjs", "vite.config.cjs", "vite.config.mts", "vite.config.cts",
  "scripts/package.json", "src/package.json", "src/tests/package.json", "src/tests/e2e/package.json", "src/tests/e2e/helpers/package.json"]);
const qsp1OptionalInputs = Object.freeze(["scripts/rq1a-source-profile.mjs", ...originalOptionalInputs]);
const originalPolicy = Object.freeze({ id: "a2-legacy-v1", comparator: "git-ls-tree-v1", required: authorityInputs, optional: originalOptionalInputs });
const qsp1Policy = Object.freeze({ id: "a2-qsp1-v1", comparator: "git-ls-tree-v1", required: authorityInputs, optional: qsp1OptionalInputs });
const legacyEpochs = Object.freeze({
  "a2-v1": Object.freeze({ source: "51a72616fd02038e919beb5d4ee91b95781d0fe7", resolverBlob: "4eec7ba86fc8ebe54dc8717655fcb389429edec0", policy: originalPolicy }),
  "a2-v2": Object.freeze({ source: "08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a", resolverBlob: "4eec7ba86fc8ebe54dc8717655fcb389429edec0", policy: originalPolicy }),
  "a2-v3": Object.freeze({ source: "d7e1a29660792ce00fd158d284da249365df6512", resolverBlob: "6378f6e92eece2158679885bc3cfb224b0be8c27", policy: qsp1Policy }),
});
const legacySources = new Set(Object.values(legacyEpochs).map((entry) => entry.source));
const legacyResolverBlobs = new Set(Object.values(legacyEpochs).map((entry) => entry.resolverBlob));
// Extend this table additively. Each reviewed digest fixes the exact arrays,
// including order. The registry can select an entry but cannot define one.
const descriptorPolicies = Object.freeze({
  "a2-as2-v1": Object.freeze({
    schemaVersion: 1,
    comparatorVersion: "git-ls-tree-v1",
    descriptorSha256: "e8f66c4dd1d02e05307deebe176c88e589a30f3be502fb21a266d3c7875437d1",
    fields: Object.freeze(["schemaVersion", "comparatorVersion", "policyId", "requiredPaths", "optionalPaths"]),
    requiredCount: 21, optionalCount: 26,
    protectedTrees: Object.freeze([
      "scripts/ground-glass-a1", "scripts/ground-glass-a2",
      "src/tests/render-quality", "src/tests/e2e/fixtures",
    ]),
    verifyInventory: verifyProtectedObjectsV1,
  }),
});
const fail = (reason) => { throw new Error("a2-authority-" + reason); };
const timestamp = (value) => {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms) || typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) fail("time-invalid");
  return ms;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// JSON.parse accepts duplicate object keys. Reject ambiguous registry strings
// before treating their values as administrative policy bindings.
function uniqueJsonKeys(text) {
  let index = 0;
  const space = () => { while (/\s/.test(text[index] ?? "")) index++; };
  const string = () => {
    const start = index++;
    while (index < text.length) {
      const character = text[index++];
      if (character === "\\") index++;
      else if (character === '"') return JSON.parse(text.slice(start, index));
    }
    fail("registry-invalid");
  };
  const value = () => {
    space();
    if (text[index] === '"') { string(); return; }
    if (text[index] === "{") {
      index++; space();
      const keys = new Set();
      if (text[index] === "}") { index++; return; }
      for (;;) {
        space();
        const key = string();
        if (keys.has(key)) fail("registry-invalid");
        keys.add(key); space(); index++; value(); space();
        if (text[index++] === "}") return;
      }
    }
    if (text[index] === "[") {
      index++; space();
      if (text[index] === "]") { index++; return; }
      for (;;) {
        value(); space();
        if (text[index++] === "]") return;
      }
    }
    while (index < text.length && !/[\s,\]}]/.test(text[index])) index++;
  };
  value();
}

function parseRegistry(input) {
  let registry;
  try {
    registry = typeof input === "string" ? JSON.parse(input) : input;
    if (typeof input === "string") uniqueJsonKeys(input);
  } catch { fail("registry-invalid"); }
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

// Paths used here are fixed by this trusted verifier, never supplied by the
// registry, a candidate, or a receipt. Check mode and type before reading bytes.
function regularBlob(git, source, path) {
  let listing;
  try { listing = git("ls-tree", "-z", source, "--", path); } catch { fail("policy-source-unverified"); }
  const match = /^100644 blob ([a-f0-9]{40})\t([^\0]+)\0$/.exec(listing);
  if (!match || match[2] !== path) fail("policy-source-unverified");
  return match[1];
}

function selectedPolicy(entry, git, gitBytes) {
  if (["policy", "policyId", "comparatorVersion", "descriptorSha256", "descriptorPath", "resolverBlob"].some((key) => Object.hasOwn(entry, key))) fail("policy-binding-unverified");
  const epoch = Object.hasOwn(legacyEpochs, entry.profileId) ? legacyEpochs[entry.profileId] : undefined;
  if (epoch || legacySources.has(entry.source)) {
    if (!epoch || epoch.source !== entry.source || Object.hasOwn(entry, "comparisonPolicy")) fail("policy-binding-unverified");
    if (regularBlob(git, entry.source, resolverPath) !== epoch.resolverBlob) fail("policy-resolver-unverified");
    return epoch.policy;
  }
  // All later epochs require an explicit, separately reviewed registry binding.
  // A parseable descriptor, source ancestry or profile name alone grants nothing.
  const binding = entry.comparisonPolicy;
  if (!binding || typeof binding !== "object" || Array.isArray(binding) ||
      !same(Object.keys(binding).sort(), ["comparatorVersion", "descriptorSha256", "policyId", "resolverBlob", "schemaVersion"])) fail("policy-binding-unverified");
  if (typeof binding.policyId !== "string" || !Object.hasOwn(descriptorPolicies, binding.policyId)) fail("policy-version-unsupported");
  const reviewed = descriptorPolicies[binding.policyId];
  if (binding.schemaVersion !== reviewed.schemaVersion || binding.comparatorVersion !== reviewed.comparatorVersion) fail("policy-version-unsupported");
  if (!sha256.test(binding.descriptorSha256 ?? "") || !sha.test(binding.resolverBlob ?? "") || legacyResolverBlobs.has(binding.resolverBlob)) fail("policy-binding-unverified");
  if (binding.descriptorSha256 !== reviewed.descriptorSha256) fail("policy-descriptor-unverified");
  if (regularBlob(git, entry.source, resolverPath) !== binding.resolverBlob) fail("policy-resolver-unverified");
  const descriptorBlob = regularBlob(git, entry.source, descriptorPath);
  let size, bytes;
  try {
    size = git("cat-file", "-s", descriptorBlob);
    if (!/^[0-9]+$/.test(size) || Number(size) > 32768) fail("policy-descriptor-unverified");
    bytes = gitBytes("cat-file", "blob", descriptorBlob);
  } catch { fail("protected-object-unavailable:descriptor:" + descriptorBlob); }
  if (createHash("sha256").update(bytes).digest("hex") !== binding.descriptorSha256) fail("policy-descriptor-unverified");
  let descriptor;
  try { descriptor = JSON.parse(bytes.toString("utf8")); } catch { fail("policy-descriptor-unverified"); }
  if (!descriptor || typeof descriptor !== "object" || Array.isArray(descriptor) ||
      !same(Object.keys(descriptor), reviewed.fields) ||
      !Buffer.from(JSON.stringify(descriptor, null, 2) + "\n").equals(bytes) ||
      descriptor.schemaVersion !== reviewed.schemaVersion || descriptor.comparatorVersion !== reviewed.comparatorVersion ||
      descriptor.policyId !== binding.policyId ||
      !Array.isArray(descriptor.requiredPaths) || !Array.isArray(descriptor.optionalPaths) ||
      descriptor.requiredPaths.length !== reviewed.requiredCount || descriptor.optionalPaths.length !== reviewed.optionalCount) fail("policy-descriptor-unverified");
  const paths = [...descriptor.requiredPaths, ...descriptor.optionalPaths];
  if (new Set(paths).size !== paths.length || paths.some((path) => typeof path !== "string" ||
      !/^(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+$/.test(path) || path.split("/").some((part) => part === "." || part === ".."))) fail("policy-descriptor-unverified");
  // This policy ID pins exact reviewed descriptor bytes. Its immutable arrays
  // come from the enrolled source, not a later verifier's current inventory.
  // New policies require separately reviewed verifier support and enrollment.
  return Object.freeze({ id: binding.policyId, comparator: reviewed.comparatorVersion, reviewed,
    required: Object.freeze([...descriptor.requiredPaths]), optional: Object.freeze([...descriptor.optionalPaths]) });
}

// --batch emits raw binary content after each header. A listing or a
// --batch-check alone cannot establish readability or detect a substituted body.
function verifyBatch(objects, bytes) {
  let offset = 0;
  for (const [oid, type] of objects) {
    const end = bytes.indexOf(10, offset);
    if (end < offset || end - offset > 80) fail("protected-object-response-invalid:" + oid);
    const header = bytes.toString("latin1", offset, end);
    if (header === oid + " missing") fail("protected-object-unavailable:" + type + ":" + oid);
    const match = /^([a-f0-9]{40}) (blob|tree) (0|[1-9][0-9]*)$/.exec(header);
    if (!match || match[1] !== oid || match[2] !== type) fail("protected-object-response-invalid:" + oid);
    const start = end + 1;
    const next = start + Number(match[3]);
    if (!Number.isSafeInteger(next) || next >= bytes.length || bytes[next] !== 10) fail("protected-object-response-invalid:" + oid);
    const actual = createHash("sha1").update(type + " " + match[3] + "\0").update(bytes.subarray(start, next)).digest("hex");
    if (actual !== oid) fail("protected-object-corrupt:" + oid);
    offset = next + 1;
  }
  if (offset !== bytes.length) fail("protected-object-response-invalid:trailing-data");
}

function verifyProtectedObjectsV1(listing, policy, git, readBatch) {
  const { protectedTrees } = policy.reviewed;
  const allowed = new Set([...policy.required, ...policy.optional]);
  if (protectedTrees.some((path) => !policy.required.includes(path))) fail("policy-inventory-unverified");
  const objects = new Map();
  const roots = new Set();
  const seen = new Set();
  function collect(rows, nested) {
    if (rows && !rows.endsWith("\0")) fail("policy-inventory-unverified");
    for (const row of rows.split("\0").slice(0, -1)) {
      const match = /^(040000 tree|100(?:644|755) blob) ([a-f0-9]{40})\t([^\0]+)$/.exec(row);
      if (!match) fail("policy-inventory-unverified");
      const [, modeType, oid, path] = match;
      const type = modeType.split(" ")[1];
      if (!nested) {
        if (!allowed.has(path) || seen.has(path) || protectedTrees.includes(path) !== (type === "tree")) fail("policy-inventory-unverified");
        seen.add(path);
        if (type === "tree") roots.add(oid);
      }
      if (objects.has(oid) && objects.get(oid) !== type) fail("policy-inventory-unverified");
      objects.set(oid, type);
    }
  }
  collect(listing, false);
  for (const root of roots) {
    let nested;
    // Start at the protected tree itself. -t includes intermediate trees,
    // without adding unrelated ancestors such as the entire scripts tree.
    try { nested = git("ls-tree", "-r", "-t", "-z", root); }
    catch { fail("protected-object-unavailable:tree-traversal:" + root); }
    collect(nested, true);
  }
  let bytes;
  try { bytes = readBatch([...objects.keys()].join("\n") + "\n"); }
  catch { fail("protected-object-unavailable:batch-read"); }
  verifyBatch(objects, bytes);
}

// Preserve this comparator's original NUL-delimited Git listing behavior.
// A later semantic change must add a separately reviewed comparator version.
function compareGitLsTreeV1(git, source, dispatch, policy, readBatch) {
  const listing = (rev) => {
    try { return git("ls-tree", "-z", rev, "--", ...policy.required, ...policy.optional); }
    catch (error) {
      if (policy.reviewed) fail("protected-object-unavailable:inventory:" + rev);
      throw error;
    }
  };
  const enrolled = listing(source);
  const present = new Set(enrolled.split("\0").filter(Boolean).map((entry) => entry.split("\t")[1]));
  if (policy.required.some((path) => !present.has(path)) || listing(dispatch) !== enrolled) fail("closure-mismatch");
  if (policy.reviewed) policy.reviewed.verifyInventory(enrolled, policy, git, readBatch);
}
const comparators = Object.freeze({ "git-ls-tree-v1": compareGitLsTreeV1 });

export function resolveA2Authority({ repositoryRoot, dispatchSha, registry, issuedAt, issuing = false, profileId }) {
  const policy = parseRegistry(registry);
  if (!sha.test(dispatchSha)) fail("dispatch-invalid");
  const selected = profileId === undefined && issuing
    ? policy.profiles.find((entry) => entry.source === policy.activeSource)
    : policy.profiles.find((entry) => entry.profileId === profileId);
  if (!selected || selected.status === "revoked" || (issuing && selected.status !== "active")) fail("version-ineligible");
  const when = timestamp(issuedAt);
  if (when < timestamp(selected.startsAt) || (selected.endsAt && when >= timestamp(selected.endsAt))) fail("outside-issuance-window");

  const options = { cwd: repositoryRoot, maxBuffer: 8 * 1024 * 1024,
    env: { PATH: process.env.PATH, GIT_GRAFT_FILE: devNull, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: devNull, GIT_NO_LAZY_FETCH: "1" },
    stdio: ["ignore", "pipe", "pipe"] };
  if (Object.hasOwn(selected, "comparisonPolicy")) {
    options.timeout = 10_000;
    options.killSignal = "SIGKILL";
    options.env.GIT_ALLOW_PROTOCOL = "";
  }
  const gitBytes = (...args) => execFileSync("git", ["--no-replace-objects", ...args], options);
  const git = (...args) => gitBytes(...args).toString("utf8").trimEnd();
  if (!canonicalOrigins.has(git("remote", "get-url", "origin"))) fail("origin-unverified");
  // The caller independently refreshes origin/main. Selection never trusts the
  // candidate checkout or the receipt to determine comparator semantics.
  try {
    if (git("rev-parse", "--verify", selected.source + "^{commit}") !== selected.source ||
        git("rev-parse", "--verify", dispatchSha + "^{commit}") !== dispatchSha ||
        git("merge-base", selected.source, dispatchSha) !== selected.source ||
        git("merge-base", dispatchSha, "refs/remotes/origin/main") !== dispatchSha) fail("canonical-history-unverified");
  } catch { fail("canonical-history-unverified"); }
  const policyForSource = selectedPolicy(selected, git, gitBytes);
  if (!Object.hasOwn(comparators, policyForSource.comparator)) fail("policy-version-unsupported");
  const readBatch = (input) => execFileSync("git", ["--no-replace-objects", "cat-file", "--batch"], {
    ...options, stdio: ["pipe", "pipe", "pipe"], input,
  });
  comparators[policyForSource.comparator](git, selected.source, dispatchSha, policyForSource, readBatch);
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
