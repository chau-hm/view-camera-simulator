import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { devNull } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { isDeepStrictEqual } from "node:util";
import { classifyA2Candidate } from "./current-dependency-profile.mjs";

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

// This bridge only covers the reviewed Three.js transition. General
// dependency updates and alternative evaluator paths have no admission here.
const evaluatorPath = "scripts/ground-glass-a2/source-era-r188.mjs";
const r188Scope = "architecture-foreground-reset-and-tilted-webgl2-v1";
const reviewedPairs = {
  predecessor: {
    manifest: { blob: "67632e46d4929703cfea38ebb7635f2f3bed58e0", sha256: "a0dde0590582cf55972d4074c0a2da02a1848feb08bccf0e7538d351f2b4fbbd" },
    lock: { blob: "c2c2b080d313809454c394ca3f4c2271443cc988", sha256: "a65fa1145f80dd969f814db546fe115181e5773d4f83256e9edae82d513af802" },
  },
  successor: {
    manifest: { blob: "e6f1be3befa39f5f7540e88f2f17cd527b6bae5d", sha256: "48898cc4ab31e961047f523fad52434252648f8e2f2f23cd9eba3dd5fa3ac82d" },
    lock: { blob: "3d549e7dcbeb8f897f75235468859ee2ffdaad4b", sha256: "90805862f8f3cbe677a07c425df25fc9de84b347c787ce8d0b4a11f2641dad94" },
  },
};
const r188PackagePaths = Object.freeze(["package.json", "package-lock.json"]);
const candidateSlots = ["feature", "merge", "canonical"];
const validTransitionSha = (value) => typeof value === "string" && sha.test(value);
const validTransitionDigest = (value) => typeof value === "string" && sha256.test(value);
const hashTransitionBytes = (bytes) => createHash("sha256").update(bytes).digest("hex");
const failTransition = (reason) => { throw new Error("a2-r188-transition-" + reason); };

function hasOnlyKeys(value, keys) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function validBlob(value) {
  return hasOnlyKeys(value, ["blob", "sha256"]) && validTransitionSha(value.blob ?? "") && validTransitionDigest(value.sha256 ?? "");
}

function validTransitionCandidate(value) {
  return hasOnlyKeys(value, ["source", "tree", "parents", "profile", "dependencyDigest"]) &&
    validTransitionSha(value.source ?? "") && validTransitionSha(value.tree ?? "") && validTransitionDigest(value.dependencyDigest ?? "") &&
    typeof value.profile === "string" && Array.isArray(value.parents) && value.parents.length > 0 &&
    value.parents.every((parent) => validTransitionSha(parent));
}

function readBlob(git, gitBytes, source, path) {
  try {
    const listing = git("ls-tree", "-z", source, "--", path);
    const expected = /^100644 blob ([a-f0-9]{40})\t([^\0]+)\0$/.exec(listing);
    if (!expected || expected[2] !== path) failTransition("object-unverified:" + path);
    return { blob: expected[1], sha256: hashTransitionBytes(gitBytes("cat-file", "blob", expected[1])) };
  } catch {
    failTransition("object-unverified:" + path);
  }
}

function packagePair(git, gitBytes, source) {
  return {
    manifest: readBlob(git, gitBytes, source, r188PackagePaths[0]),
    lock: readBlob(git, gitBytes, source, r188PackagePaths[1]),
  };
}

function declaresR188(git, gitBytes, source) {
  const manifest = git("rev-parse", "--verify", `${source}:package.json`);
  const lock = git("rev-parse", "--verify", `${source}:package-lock.json`);
  if (manifest === reviewedPairs.successor.manifest.blob || lock === reviewedPairs.successor.lock.blob) return true;
  const resolved = JSON.parse(gitBytes("cat-file", "blob", lock)).packages;
  return resolved?.["node_modules/three"]?.version === "0.188.0" ||
    resolved?.["node_modules/@types/three"]?.version === "0.188.0";
}

function r188CandidateIdentity(repositoryRoot, candidateSource) {
  const report = classifyA2Candidate({ repositoryRoot, candidateSha: candidateSource });
  if (report.decision !== "A2_CURRENT_QUALIFICATION_REQUIRED") failTransition("candidate-mismatch");
  return {
    source: report.candidateSha, tree: report.candidateTree, parents: report.candidateParents,
    profile: report.profileId, dependencyDigest: report.dependencyDigest,
  };
}

function r188Tooling({ registration, authority, git, gitBytes }) {
  const evaluator = readBlob(git, gitBytes, authority.executionSha, evaluatorPath);
  if (!isDeepStrictEqual(registration.evaluator, evaluator)) failTransition("evaluator-unverified");
  const toolingTree = git("rev-parse", "--verify", `${authority.executionSha}:scripts/ground-glass-a2`);
  if (!sha.test(toolingTree) || git("cat-file", "-t", toolingTree) !== "tree") failTransition("tooling-unverified");
  return { evaluator, toolingTree };
}

function resolveR188SamePair({ registration, authority, candidateSource, repositoryRoot, git, gitBytes, verifyInputs }) {
  if (!hasOnlyKeys(registration, ["schemaVersion", "scope", "evaluator"]) ||
      registration.schemaVersion !== 1 || registration.scope !== r188Scope ||
      !validBlob(registration.evaluator)) failTransition("same-pair-record-invalid");
  if (!isDeepStrictEqual(packagePair(git, gitBytes, authority.source), reviewedPairs.successor)) {
    failTransition("same-pair-enrollment-mismatch");
  }
  const actualPair = packagePair(git, gitBytes, candidateSource);
  if (!isDeepStrictEqual(actualPair, reviewedPairs.successor)) failTransition("same-pair-candidate-mismatch");
  const candidate = r188CandidateIdentity(repositoryRoot, candidateSource);
  if (git("merge-base", authority.dispatchSha, candidate.source) !== authority.dispatchSha) {
    failTransition("same-pair-dispatch-not-base");
  }
  verifyInputs();
  const tooling = r188Tooling({ registration, authority, git, gitBytes });
  const approvalDigest = hashTransitionBytes(JSON.stringify([1, r188Scope, "same-pair", authority, candidate, tooling, actualPair]));
  return { schemaVersion: 1, kind: "same-pair", candidate, ...tooling, packagePair: actualPair, approvalDigest };
}

function resolveR188Transition({
  registration, authority, candidateSource, issuedAt, repositoryRoot, git, gitBytes, verifyOtherInputs,
}) {
  if (!hasOnlyKeys(registration, ["schemaVersion", "scope", "evaluator", "feature", "merge", "canonical"]) ||
      registration.schemaVersion !== 1 || registration.scope !== r188Scope ||
      !validBlob(registration.evaluator) || !registration.feature) failTransition("record-invalid");
  const sources = new Set();
  for (const slot of candidateSlots) {
    const entry = registration[slot];
    if (entry === null && slot !== "feature") continue;
    if (!hasOnlyKeys(entry, ["candidate", "dispatchSha", "startsAt", "endsAt", "revoked"]) ||
        !validTransitionCandidate(entry.candidate) || !validTransitionSha(entry.dispatchSha ?? "") ||
        typeof entry.revoked !== "boolean" || sources.has(entry.candidate.source)) failTransition("record-invalid");
    if (timestamp(entry.startsAt) >= timestamp(entry.endsAt)) failTransition("window-invalid");
    sources.add(entry.candidate.source);
  }

  const slot = candidateSlots.find((key) => registration[key]?.candidate.source === candidateSource);
  if (!slot) return undefined;
  const { candidate: recorded, dispatchSha, startsAt, endsAt, revoked } = registration[slot];
  if (revoked || timestamp(issuedAt) < timestamp(startsAt) || timestamp(issuedAt) >= timestamp(endsAt)) failTransition("approval-ineligible");
  if (dispatchSha !== authority.dispatchSha) failTransition("dispatch-mismatch");
  if (candidateSource === dispatchSha || git("merge-base", dispatchSha, candidateSource) !== dispatchSha) failTransition("dispatch-not-base");

  const candidate = r188CandidateIdentity(repositoryRoot, candidateSource);
  if (!isDeepStrictEqual(recorded, candidate)) failTransition("candidate-mismatch");
  if (slot === "canonical" && candidate.parents[0] !== dispatchSha) failTransition("canonical-base-mismatch");
  if (slot === "merge" && !isDeepStrictEqual(candidate.parents, [dispatchSha, registration.feature.candidate.source])) {
    failTransition("merge-parents-mismatch");
  }
  if (!isDeepStrictEqual(packagePair(git, gitBytes, authority.source), reviewedPairs.predecessor)) failTransition("predecessor-mismatch");
  const actualPair = packagePair(git, gitBytes, candidateSource);
  if (!isDeepStrictEqual(actualPair, reviewedPairs.successor)) failTransition("package-pair-mismatch");
  verifyOtherInputs();
  const tooling = r188Tooling({ registration, authority, git, gitBytes });
  const approvalDigest = hashTransitionBytes(JSON.stringify([
    1, r188Scope, slot, authority, candidate, tooling, actualPair, startsAt, endsAt,
  ]));
  return { schemaVersion: 1, kind: "transition", candidate, ...tooling, packagePair: actualPair, approvalDigest };
}

export function resolveA2Authority({ repositoryRoot, dispatchSha, registry, issuedAt, issuing = false, profileId, candidateSource }) {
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
  const authority = { profileId: selected.profileId, source: selected.source, dispatchSha, executionSha: selected.source, workflowBlob };
  const samePair = Object.hasOwn(selected, "r188SamePair");
  const transition = Object.hasOwn(selected, "r188Transition");
  if (samePair && transition) fail("r188-era-ambiguous");
  if (candidateSource !== undefined && (samePair || transition) && (!sha.test(candidateSource) || !policyForSource.reviewed)) {
    fail("r188-transition-context-invalid");
  }
  if (candidateSource !== undefined && samePair) {
    const verifyInputs = () => compareGitLsTreeV1(git, selected.source, candidateSource, policyForSource, readBatch);
    return { ...authority, r188Transition: resolveR188SamePair({ registration: selected.r188SamePair,
      authority, candidateSource, repositoryRoot, git, gitBytes, verifyInputs }) };
  }
  // A known r188 enrollment needs the reviewed same-pair era. Missing the
  // registration must not resume the legacy evaluator or issue schema 2.
  if (candidateSource !== undefined && policyForSource.reviewed && declaresR188(git, gitBytes, authority.source)) {
    fail("r188-same-pair-registration-required");
  }
  if (candidateSource !== undefined && transition) {
    const verifyOtherInputs = () => compareGitLsTreeV1(git, selected.source, candidateSource, {
      ...policyForSource, required: policyForSource.required.filter((path) => !r188PackagePaths.includes(path)),
    }, readBatch);
    const r188Transition = resolveR188Transition({ registration: selected.r188Transition, authority, candidateSource,
      issuedAt, repositoryRoot, git, gitBytes, verifyOtherInputs });
    if (r188Transition) return { ...authority, r188Transition };
  }
  // An enrolled bridge must refuse an unregistered r188 candidate at the
  // resolver boundary as well as at the later package-equality check.
  if (candidateSource !== undefined && policyForSource.reviewed &&
      (transition || git("ls-tree", "-z", authority.source, "--", evaluatorPath)) &&
      declaresR188(git, gitBytes, candidateSource)) fail("r188-candidate-registration-required");
  return authority;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const identity = resolveA2Authority({
    repositoryRoot: process.cwd(), registry: process.env.A2_AUTHORITY_REGISTRY, dispatchSha: process.env.GITHUB_SHA,
    issuing: true, issuedAt: new Date().toISOString(), candidateSource: process.env.SOURCE_SHA,
  });
  if (process.env.GITHUB_REPOSITORY !== "chau-hm/view-camera-simulator" || process.env.GITHUB_REF !== "refs/heads/main" ||
      process.env.GITHUB_EVENT_NAME !== "workflow_dispatch" || process.env.GITHUB_WORKFLOW_SHA !== identity.dispatchSha ||
      process.env.GITHUB_WORKFLOW_REF !== "chau-hm/view-camera-simulator/" + workflow + "@refs/heads/main" ||
      execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim() !== identity.executionSha) fail("execution-context-invalid");
  console.log(JSON.stringify(identity));
}
