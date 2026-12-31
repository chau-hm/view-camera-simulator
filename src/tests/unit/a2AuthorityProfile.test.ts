import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error The authority CLI exports its Git verifier from JavaScript.
import { resolveA2Authority } from "../../../scripts/ground-glass-a2/authority-profile.mjs";

const v1Source = "51a72616fd02038e919beb5d4ee91b95781d0fe7";
const v2Source = "08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a";
const v3Source = "d7e1a29660792ce00fd158d284da249365df6512";
const v1v2ResolverBlob = "4eec7ba86fc8ebe54dc8717655fcb389429edec0";
const v3ResolverBlob = "6378f6e92eece2158679885bc3cfb224b0be8c27";
const workflow = ".github/workflows/a2-qualification.yml";
const resolverPath = "scripts/ground-glass-a2/authority-profile.mjs";
const descriptorPath = "scripts/ground-glass-a2/authority-policy.json";
const rq1Path = "scripts/rq1a-source-profile.mjs";
import { classifyA2Candidate } from "../../../scripts/ground-glass-a2/current-dependency-profile.mjs";

const canonicalOrigin = "https://github.com/chau-hm/view-camera-simulator.git";
const v1Start = "2026-12-10T14:23:57.845Z";
const v1End = "2026-12-10T15:36:07.967Z";
const v2Start = v1End;
const v2End = "2026-12-12T02:34:10.864Z";
const v3Start = v2End;
const issueAt = {
  "a2-v1": "2026-12-10T14:24:00.000Z",
  "a2-v2": "2026-12-10T15:37:00.000Z",
  "a2-v3": "2026-12-12T02:35:00.000Z",
} as const;

type ProfileId = keyof typeof issueAt;
type RegistryEntry = {
  profileId: string;
  source: string;
  startsAt: string;
  status: "active" | "retired" | "revoked";
  endsAt?: string;
  comparisonPolicy?: Record<string, unknown>;
  r188Transition?: Record<string, unknown>;
  r188SamePair?: Record<string, unknown>;
};
type Registry = { activeSource: string; profiles: RegistryEntry[] };
type GitEdit =
  | { kind: "put"; path: string; bytes: string | Buffer; mode?: string }
  | { kind: "remove"; path: string }
  | { kind: "executable"; path: string }
  | { kind: "symlink"; path: string; target: string };
type Resolve = typeof resolveA2Authority;

let fixtureRoot: string;
let gitDir: string;
let worktree: string;
let originalModuleDir: string;
let originalV1Path: string;
let originalV2Path: string;
let originalV3Path: string;
let originalV1SourceText: string;
let originalV2SourceText: string;
let originalV3SourceText: string;
let descriptorBytes: Buffer;

function git(...args: string[]): string {
  return execFileSync("git", ["-C", worktree, ...args], {
    encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
  }).trimEnd();
}

function gitBytes(...args: string[]): Buffer {
  return execFileSync("git", ["-C", worktree, ...args], { maxBuffer: 8 * 1024 * 1024 });
}

function gitWithInput(args: string[], input: string | Buffer): string {
  return execFileSync("git", ["-C", worktree, ...args], {
    input, encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
  }).trimEnd();
}

function hashBlob(bytes: string | Buffer): string {
  const file = join(fixtureRoot, "blob-input");
  writeFileSync(file, bytes);
  return git("hash-object", "-w", "--no-filters", file);
}

function commitFrom(parent: string, edits: GitEdit[], title: string): string {
  git("read-tree", parent);
  for (const edit of edits) {
    if (edit.kind === "remove") {
      git("update-index", "--force-remove", edit.path);
      continue;
    }
    if (edit.kind === "executable") {
      const blob = git("rev-parse", `${parent}:${edit.path}`);
      git("update-index", "--add", "--cacheinfo", `100755,${blob},${edit.path}`);
      continue;
    }
    const mode = edit.kind === "symlink" ? "120000" : edit.mode ?? "100644";
    const bytes = edit.kind === "symlink" ? edit.target : edit.bytes;
    const oid = hashBlob(bytes);
    git("update-index", "--add", "--cacheinfo", `${mode},${oid},${edit.path}`);
  }
  const tree = git("write-tree");
  const commit = git("commit-tree", tree, "-p", parent, "-m", title);
  git("update-ref", "refs/remotes/origin/main", commit);
  return commit;
}

function makeOrphanCommit(): string {
  const tree = gitWithInput(["mktree"], Buffer.alloc(0));
  return git("commit-tree", tree, "-m", "unrelated authority fixture");
}

function onlyProfileRegistry(profileId: ProfileId, source = epochSource[profileId]): Registry {
  return {
    activeSource: source,
    profiles: [{ profileId, source, startsAt: epochStart[profileId], status: "active" }],
  };
}

function fullHistoricalRegistry(): Registry {
  return {
    activeSource: v3Source,
    profiles: [
      { profileId: "a2-v1", source: v1Source, startsAt: v1Start, status: "retired", endsAt: v1End },
      { profileId: "a2-v2", source: v2Source, startsAt: v2Start, status: "retired", endsAt: v2End },
      { profileId: "a2-v3", source: v3Source, startsAt: v3Start, status: "active" },
    ],
  };
}

const epochSource: Record<ProfileId, string> = {
  "a2-v1": v1Source,
  "a2-v2": v2Source,
  "a2-v3": v3Source,
};
const epochStart: Record<ProfileId, string> = {
  "a2-v1": v1Start,
  "a2-v2": v2Start,
  "a2-v3": v3Start,
};

function inventoryFromOriginal(sourceText: string, name: "authorityInputs" | "optionalInputs"): string[] {
  const start = sourceText.indexOf(`const ${name} = [`);
  if (start < 0) throw new Error(`original ${name} array not found`);
  const end = sourceText.indexOf("];", start);
  if (end < 0) throw new Error(`original ${name} array is incomplete`);
  return [...sourceText.slice(start, end).matchAll(/"([^"\\]+)"/g)].map((match) => match[1]);
}

function inventoryListing(revision: string, required: string[], optional: string[]): Buffer {
  return gitBytes("ls-tree", "-z", revision, "--", ...required, ...optional);
}

function expectResolveFailure(input: Parameters<Resolve>[0], pattern: RegExp = /a2-authority-/): void {
  expect(() => resolveA2Authority(input)).toThrow(pattern);
}

function invokeResolverModule(modulePath: string, input: Parameters<Resolve>[0]): ReturnType<Resolve> {
  const loader = [
    'import { pathToFileURL } from "node:url";',
    "const modulePath = process.argv[2];",
    "const input = JSON.parse(process.argv[3]);",
    "const resolver = await import(pathToFileURL(modulePath).href);",
    "process.stdout.write(JSON.stringify(resolver.resolveA2Authority(input)));",
  ].join("\n");
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", loader,
    "invoke-authority", modulePath, JSON.stringify(input)], {
    encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const reason = /(?:^|\n)Error: (a2-authority-[a-z-]+)/m.exec(result.stderr)?.[1];
    throw new Error((reason ?? result.stderr) || `resolver exited ${result.status}`);
  }
  return JSON.parse(result.stdout) as ReturnType<Resolve>;
}

function createFutureSuccessor(options: {
  descriptor?: Buffer | null;
  descriptorMode?: string;
  resolverBytes?: Buffer;
  binding?: Record<string, unknown>;
  enrollmentEdits?: GitEdit[];
} = {}): { source: string; registry: Registry; binding: Record<string, unknown>; descriptor: Buffer; resolverBlob: string } {
  const futureResolverBytes = options.resolverBytes ?? readFileSync(join(process.cwd(), resolverPath));
  const futureDescriptor = options.descriptor === undefined ? descriptorBytes : options.descriptor;
  const resolverBlob = hashBlob(futureResolverBytes);
  const edits: GitEdit[] = [{ kind: "put", path: resolverPath, bytes: futureResolverBytes }];
  if (futureDescriptor !== null) {
    edits.push({
      kind: "put", path: descriptorPath, bytes: futureDescriptor,
      ...(options.descriptorMode ? { mode: options.descriptorMode } : {}),
    });
  }
  edits.push(...(options.enrollmentEdits ?? []));
  const source = commitFrom(v3Source, edits, "synthetic reviewed authority enrollment");
  const policy = {
    schemaVersion: 1,
    comparatorVersion: "git-ls-tree-v1",
    policyId: "a2-as2-v1",
    descriptorSha256: createHash("sha256").update(futureDescriptor ?? descriptorBytes).digest("hex"),
    resolverBlob,
    ...options.binding,
  };
  const cutoff = "2027-01-01T00:00:00.000Z";
  const previous = fullHistoricalRegistry();
  previous.activeSource = source;
  previous.profiles[2] = { ...previous.profiles[2], status: "retired", endsAt: cutoff };
  previous.profiles.push({
    profileId: "a2-future-test", source, startsAt: cutoff, status: "active", comparisonPolicy: policy,
  });
  return { source, registry: previous, binding: policy, descriptor: futureDescriptor ?? descriptorBytes, resolverBlob };
}

function replaceExactlyOnce(source: string, search: string, replacement: string): string {
  const occurrences = source.split(search).length - 1;
  if (occurrences !== 1) throw new Error(`expected one test-only transform anchor, found ${occurrences}: ${search}`);
  return source.replace(search, replacement);
}

function syntheticNarrowedResolver(source: string, policyId: string, descriptor: Buffer): Buffer {
  // Add one reviewed entry to a disposable verifier. Preserve the production
  // entry verbatim, including its digest, counts and validation function.
  const anchor = "const descriptorPolicies = Object.freeze({";
  const extra = [
    '  "' + policyId + '": Object.freeze({',
    '    schemaVersion: 1, comparatorVersion: "git-ls-tree-v1",',
    '    descriptorSha256: "' + createHash("sha256").update(descriptor).digest("hex") + '",',
    '    fields: Object.freeze(["schemaVersion", "comparatorVersion", "policyId", "requiredPaths", "optionalPaths"]),',
    '    requiredCount: 20, optionalCount: 26,',
    '    protectedTrees: Object.freeze(["scripts/ground-glass-a1", "scripts/ground-glass-a2", "src/tests/render-quality", "src/tests/e2e/fixtures"]),',
    '    verifyInventory: verifyProtectedObjectsV1,',
    '  }),',
  ].join("\n");
  return Buffer.from(replaceExactlyOnce(source, anchor, anchor + "\n" + extra));
}

beforeAll(() => {
  originalModuleDir = mkdtempSync(join(tmpdir(), "a2-authority-original-resolvers-"));
  const sourceRepo = process.cwd();
  const originalV1Bytes = execFileSync("git", ["show", `${v1Source}:${resolverPath}`], { cwd: sourceRepo });
  const originalV2Bytes = execFileSync("git", ["show", `${v2Source}:${resolverPath}`], { cwd: sourceRepo });
  const originalV3Bytes = execFileSync("git", ["show", `${v3Source}:${resolverPath}`], { cwd: sourceRepo });
  originalV1SourceText = originalV1Bytes.toString("utf8");
  originalV2SourceText = originalV2Bytes.toString("utf8");
  originalV3SourceText = originalV3Bytes.toString("utf8");
  originalV1Path = join(originalModuleDir, "authority-v1.mjs");
  originalV2Path = join(originalModuleDir, "authority-v2.mjs");
  originalV3Path = join(originalModuleDir, "authority-v3.mjs");
  writeFileSync(originalV1Path, originalV1Bytes);
  writeFileSync(originalV2Path, originalV2Bytes);
  writeFileSync(originalV3Path, originalV3Bytes);
  descriptorBytes = readFileSync(join(sourceRepo, descriptorPath));
});

beforeEach(() => {
  fixtureRoot = mkdtempSync(join(tmpdir(), "a2-authority-source-bound-"));
  gitDir = join(fixtureRoot, "repository.git");
  worktree = join(fixtureRoot, "checkout");
  execFileSync("git", ["init", "--bare", "--quiet", gitDir]);
  const objectDirectory = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-path", "objects"], {
    cwd: process.cwd(), encoding: "utf8",
  }).trim();
  const alternates = join(gitDir, "objects", "info", "alternates");
  mkdirSync(dirname(alternates), { recursive: true });
  writeFileSync(alternates, `${objectDirectory}\n`);
  execFileSync("git", ["--git-dir", gitDir, "config", "core.bare", "false"]);
  execFileSync("git", ["--git-dir", gitDir, "config", "core.worktree", worktree]);
  mkdirSync(worktree);
  writeFileSync(join(worktree, ".git"), `gitdir: ${gitDir}\n`);
  copyFileSync(join(process.cwd(), "scripts/ground-glass-a2/current-dependency-profile.mjs"),
    join(fixtureRoot, "current-dependency-profile.mjs"));
  git("remote", "add", "origin", canonicalOrigin);
  git("config", "user.name", "A2 source-bound tests");
  git("config", "user.email", "a2-source-bound@example.invalid");
  git("update-ref", "refs/remotes/origin/main", v3Source);
});

afterEach(() => rm(fixtureRoot, { recursive: true, force: true }));
afterAll(() => rmSync(originalModuleDir, { recursive: true, force: true }));

describe("source-bound A2 authority comparison", () => {
  it("authenticates the actual three epochs and both immutable resolver generations", () => {
    expect(git("rev-parse", `${v1Source}:${resolverPath}`)).toBe(v1v2ResolverBlob);
    expect(git("rev-parse", `${v2Source}:${resolverPath}`)).toBe(v1v2ResolverBlob);
    expect(git("rev-parse", `${v3Source}:${resolverPath}`)).toBe(v3ResolverBlob);
    expect(originalV1SourceText).toBe(originalV2SourceText);
    expect(git("ls-tree", v1Source, "--", rq1Path)).toBe("");
    expect(git("ls-tree", v2Source, "--", rq1Path)).toBe("");
    expect(git("ls-tree", v3Source, "--", rq1Path)).not.toBe("");
  });

  it.each([
    { profileId: "a2-v1" as const, source: v1Source, resolver: "v1/v2" },
    { profileId: "a2-v2" as const, source: v2Source, resolver: "v1/v2" },
    { profileId: "a2-v3" as const, source: v3Source, resolver: "v3" },
  ])("matches the original $profileId resolver at its enrolled source", ({ profileId, source, resolver }) => {
    const input = {
      repositoryRoot: worktree, registry: onlyProfileRegistry(profileId, source),
      dispatchSha: source, issuedAt: issueAt[profileId], issuing: true,
    };
    const original = resolver === "v3" ? invokeResolverModule(originalV3Path, input)
      : profileId === "a2-v2" ? invokeResolverModule(originalV2Path, input) : invokeResolverModule(originalV1Path, input);
    expect(resolveA2Authority(input)).toEqual(original);
  });

  it.each([
    { profileId: "a2-v1" as const, source: v1Source, resolver: "v1/v2" },
    { profileId: "a2-v2" as const, source: v2Source, resolver: "v1/v2" },
    { profileId: "a2-v3" as const, source: v3Source, resolver: "v3" },
  ])("preserves $profileId comparison for a later descendant with unchanged protected inputs", ({ profileId, source, resolver }) => {
    const dispatchSha = commitFrom(source, [{
      kind: "put", path: "docs/testing/as2-unrelated-note.md", bytes: "Narrative-only fixture.\n",
    }], `${profileId} unrelated narrative descendant`);
    const input = {
      repositoryRoot: worktree, registry: onlyProfileRegistry(profileId, source),
      dispatchSha, issuedAt: issueAt[profileId], issuing: false, profileId,
    };
    const original = resolver === "v3" ? invokeResolverModule(originalV3Path, input)
      : profileId === "a2-v2" ? invokeResolverModule(originalV2Path, input) : invokeResolverModule(originalV1Path, input);
    expect(resolveA2Authority(input)).toEqual(original);
    expect(resolveA2Authority(input)).toMatchObject({ profileId, source, dispatchSha, executionSha: source });
  });

  it("accepts the later RQ1-A helper below each actual v1/v2 enrollment source", () => {
    const exactHelper = gitBytes("show", `${v3Source}:${rq1Path}`);
    for (const epoch of [
      { profileId: "a2-v1" as const, source: v1Source, resolver: originalV1Path },
      { profileId: "a2-v2" as const, source: v2Source, resolver: originalV2Path },
    ]) {
      const dispatchSha = commitFrom(epoch.source, [{ kind: "put", path: rq1Path, bytes: exactHelper }],
        `${epoch.profileId} descendant adds reviewed RQ1-A helper`);
      const input = {
        repositoryRoot: worktree, registry: onlyProfileRegistry(epoch.profileId), dispatchSha,
        issuedAt: issueAt[epoch.profileId], issuing: false, profileId: epoch.profileId,
      };
      expect(invokeResolverModule(epoch.resolver, input)).toMatchObject({
        profileId: epoch.profileId, source: epoch.source, dispatchSha,
      });
      expect(resolveA2Authority(input)).toMatchObject({
        profileId: epoch.profileId, source: epoch.source, dispatchSha,
      });
    }
  });

  it("executes both enrolled legacy resolver blobs and proves the v3 same-dispatch distinction", () => {
    const exactHelper = gitBytes("show", `${v3Source}:${rq1Path}`);
    const changedHelperDispatch = commitFrom(v3Source, [{
      kind: "put", path: rq1Path, bytes: Buffer.concat([exactHelper, Buffer.from("\nchanged\n")]),
    }], "change only the RQ1-A helper");
    const v3Input = {
      repositoryRoot: worktree, registry: onlyProfileRegistry("a2-v3", v3Source),
      dispatchSha: changedHelperDispatch, issuedAt: issueAt["a2-v3"], issuing: false, profileId: "a2-v3",
    };
    expect(() => invokeResolverModule(originalV3Path, v3Input)).toThrow("closure-mismatch");
    expectResolveFailure(v3Input, /closure-mismatch/);

    // The exact same enrolled source and dispatch, interpreted by each actual
    // legacy resolver blob, accepts a change to this path because that path was
    // outside the old inventories. The AS2 selector must reject these fake
    // profile/source pairs even though the historical code accepts them.
    for (const [profileId, legacyResolver] of [
      ["a2-v1", originalV1Path], ["a2-v2", originalV2Path],
    ] as const) {
      const legacyInput = {
        repositoryRoot: worktree, registry: onlyProfileRegistry(profileId, v3Source),
        dispatchSha: changedHelperDispatch, issuedAt: issueAt[profileId], issuing: false, profileId,
      };
      expect(invokeResolverModule(legacyResolver, legacyInput)).toMatchObject({
        profileId, source: v3Source, dispatchSha: changedHelperDispatch,
      });
      expectResolveFailure(legacyInput, /policy-binding-unverified/);
    }
    expect(inventoryFromOriginal(originalV1SourceText, "optionalInputs")).not.toContain(rq1Path);
    expect(inventoryFromOriginal(originalV3SourceText, "optionalInputs")).toContain(rq1Path);
  });

  it("rejects changed or missing v3 optional helper bytes under the real v3 enrollment", () => {
    const helperBytes = gitBytes("show", `${v3Source}:${rq1Path}`);
    const changed = commitFrom(v3Source, [{
      kind: "put", path: rq1Path, bytes: Buffer.concat([helperBytes, Buffer.from("\nchanged\n")]),
    }], "change the enrolled v3 helper");
    const registry = onlyProfileRegistry("a2-v3");
    const changedInput = {
      repositoryRoot: worktree, registry, dispatchSha: changed,
      issuedAt: issueAt["a2-v3"], issuing: false, profileId: "a2-v3",
    };
    expectResolveFailure(changedInput, /closure-mismatch/);

    const missing = commitFrom(v3Source, [{ kind: "remove", path: rq1Path }], "remove the enrolled v3 helper");
    expectResolveFailure({ ...changedInput, dispatchSha: missing }, /closure-mismatch/);
  });

  it.each([
    { profileId: "a2-v1" as const, source: v1Source, resolverEpoch: "v1" as const },
    { profileId: "a2-v2" as const, source: v2Source, resolverEpoch: "v2" as const },
    { profileId: "a2-v3" as const, source: v3Source, resolverEpoch: "v3" as const },
  ])("preserves $profileId failure on protected, optional, required, and mode/type changes", ({ profileId, source, resolverEpoch }) => {
    const originalResolver = resolverEpoch === "v1" ? originalV1Path
      : resolverEpoch === "v2" ? originalV2Path : originalV3Path;
    const originalSourceText = resolverEpoch === "v3" ? originalV3SourceText : originalV1SourceText;
    const sourceOptional = inventoryFromOriginal(originalSourceText, "optionalInputs");
    const absentOptional = sourceOptional.find((path) => git("ls-tree", source, "--", path) === "");
    if (!absentOptional) throw new Error(`no absent optional path in ${profileId} source`);
    const variants = [
      commitFrom(source, [{
        kind: "put", path: "scripts/mirror-shift-run-evidence.mjs",
        bytes: Buffer.concat([gitBytes("show", `${source}:scripts/mirror-shift-run-evidence.mjs`), Buffer.from("\nchanged\n")]),
      }], `${profileId} changed protected transitive helper`),
      commitFrom(source, [{ kind: "put", path: absentOptional, bytes: "# added optional input\n" }], `${profileId} added optional input`),
      commitFrom(source, [{ kind: "remove", path: workflow }], `${profileId} missing required workflow`),
      commitFrom(source, [{ kind: "executable", path: workflow }], `${profileId} executable workflow substitution`),
      commitFrom(source, [{ kind: "symlink", path: workflow, target: "../outside-workflow.yml" }], `${profileId} workflow symlink substitution`),
    ];
    for (const dispatchSha of variants) {
      const input = {
        repositoryRoot: worktree, registry: onlyProfileRegistry(profileId), dispatchSha,
        issuedAt: issueAt[profileId], issuing: false, profileId,
      };
      // Run the actual enrolled resolver and production selector against the
      // same source/dispatch pair for each protected-input negative.
      git("update-ref", "refs/remotes/origin/main", dispatchSha);
      expect(() => invokeResolverModule(originalResolver, input)).toThrow("closure-mismatch");
      expectResolveFailure(input, /closure-mismatch/);
    }
  }, 15_000);

  it("rejects swapped legacy profile/source pairs, added legacy comparators, and unknown profiles", () => {
    const wrongV1Source = onlyProfileRegistry("a2-v1", v2Source);
    expectResolveFailure({
      repositoryRoot: worktree, registry: wrongV1Source, dispatchSha: v2Source,
      issuedAt: issueAt["a2-v1"], issuing: false, profileId: "a2-v1",
    }, /policy-binding-unverified/);
    expectResolveFailure({
      repositoryRoot: worktree, registry: onlyProfileRegistry("a2-v3", v2Source), dispatchSha: v2Source,
      issuedAt: issueAt["a2-v3"], issuing: false, profileId: "a2-v3",
    }, /policy-binding-unverified/);

    const legacyWithPolicy = fullHistoricalRegistry();
    legacyWithPolicy.profiles[2]!.comparisonPolicy = {
      schemaVersion: 1, comparatorVersion: "git-ls-tree-v1", policyId: "a2-as2-v1",
      descriptorSha256: "a".repeat(64), resolverBlob: "b".repeat(40),
    };
    expectResolveFailure({
      repositoryRoot: worktree, registry: legacyWithPolicy, dispatchSha: v3Source,
      issuedAt: issueAt["a2-v3"], issuing: false, profileId: "a2-v3",
    }, /policy-binding-unverified/);
    expectResolveFailure({
      repositoryRoot: worktree, registry: fullHistoricalRegistry(), dispatchSha: v3Source,
      issuedAt: issueAt["a2-v3"], issuing: false, profileId: "a2-unknown",
    }, /version-ineligible/);

    const unknownSource = commitFrom(v3Source, [{
      kind: "put", path: "docs/testing/as2-unrecognized-successor.md", bytes: "unrecognized retired source\n",
    }], "unknown retired successor source");
    const withUnknownRetired = fullHistoricalRegistry();
    withUnknownRetired.profiles.push({
      profileId: "a2-v4-unknown", source: unknownSource,
      startsAt: "2026-12-13T00:00:00.000Z", endsAt: "2026-12-14T00:00:00.000Z", status: "retired",
    });
    expectResolveFailure({
      repositoryRoot: worktree, registry: withUnknownRetired, dispatchSha: unknownSource,
      issuedAt: "2026-12-13T12:00:00.000Z", issuing: false, profileId: "a2-v4-unknown",
    }, /policy-binding-unverified/);

    const conflictingTopLevel = fullHistoricalRegistry();
    (conflictingTopLevel.profiles[2] as RegistryEntry & { policyId?: string }).policyId = "a2-as2-v1";
    expectResolveFailure({
      repositoryRoot: worktree, registry: conflictingTopLevel, dispatchSha: v3Source,
      issuedAt: issueAt["a2-v3"], issuing: false, profileId: "a2-v3",
    }, /policy-binding-unverified/);

    const duplicateActiveSource = JSON.stringify(fullHistoricalRegistry())
      .replace('"profiles":[', `"activeSource":"${v3Source}","profiles":[`);
    expectResolveFailure({
      repositoryRoot: worktree, registry: duplicateActiveSource, dispatchSha: v3Source,
      issuedAt: issueAt["a2-v3"], issuing: false, profileId: "a2-v3",
    }, /registry-invalid/);
  });

  it("keeps historical verification separate from issuance, revocation, and half-open windows", () => {
    const registry = fullHistoricalRegistry();
    const input = (profileId: ProfileId, issuedAt: string) => ({
      repositoryRoot: worktree, registry, dispatchSha: epochSource[profileId], issuedAt, profileId,
    });
    expectResolveFailure(input("a2-v1", "2026-12-10T14:23:57.844Z"), /outside-issuance-window/);
    expect(resolveA2Authority(input("a2-v1", v1Start))).toMatchObject({ profileId: "a2-v1", source: v1Source });
    expectResolveFailure(input("a2-v1", v1End), /outside-issuance-window/);
    expectResolveFailure(input("a2-v1", "2026-12-10T15:36:07.968Z"), /outside-issuance-window/);
    expectResolveFailure({ ...input("a2-v1", issueAt["a2-v1"]), issuing: true }, /version-ineligible/);
    expectResolveFailure(input("a2-v2", "2026-12-10T15:36:07.966Z"), /outside-issuance-window/);
    expect(resolveA2Authority(input("a2-v2", v2Start))).toMatchObject({ profileId: "a2-v2", source: v2Source });
    expectResolveFailure(input("a2-v2", v2End), /outside-issuance-window/);
    expectResolveFailure(input("a2-v2", "2026-12-12T02:34:10.865Z"), /outside-issuance-window/);
    expectResolveFailure({ ...input("a2-v2", issueAt["a2-v2"]), issuing: true }, /version-ineligible/);
    expectResolveFailure(input("a2-v3", "2026-12-12T02:34:10.863Z"), /outside-issuance-window/);
    expect(resolveA2Authority({ ...input("a2-v3", v3Start), issuing: true })).toMatchObject({
      profileId: "a2-v3", source: v3Source, executionSha: v3Source,
    });

    const revoked = structuredClone(registry);
    revoked.profiles[0]!.status = "revoked";
    expectResolveFailure({ ...input("a2-v1", issueAt["a2-v1"]), registry: revoked }, /version-ineligible/);
  });

  it("accepts an explicitly bound successor descriptor from its source and ignores working-tree bytes", () => {
    const future = createFutureSuccessor();
    const priorEpochInput = {
      repositoryRoot: worktree, registry: fullHistoricalRegistry(), dispatchSha: future.source,
      issuedAt: issueAt["a2-v3"], issuing: true,
    };
    expectResolveFailure(priorEpochInput, /closure-mismatch/);

    const input = {
      repositoryRoot: worktree, registry: future.registry, dispatchSha: future.source,
      issuedAt: "2027-01-01T00:00:00.000Z", issuing: true,
    };
    const identity = resolveA2Authority(input);
    expect(identity).toMatchObject({
      profileId: "a2-future-test", source: future.source, dispatchSha: future.source,
      executionSha: future.source,
      workflowBlob: git("rev-parse", `${future.source}:${workflow}`),
    });
    expect(future.binding).toMatchObject({
      schemaVersion: 1, comparatorVersion: "git-ls-tree-v1", policyId: "a2-as2-v1",
      resolverBlob: future.resolverBlob,
    });
    expect(createHash("sha256").update(future.descriptor).digest("hex")).toBe(future.binding.descriptorSha256);

    const workingDescriptor = join(worktree, descriptorPath);
    mkdirSync(dirname(workingDescriptor), { recursive: true });
    writeFileSync(workingDescriptor, "candidate working-tree declaration\n");
    expect(resolveA2Authority(input)).toEqual(identity);

    const candidateDescriptor = Buffer.from("candidate committed declaration\n");
    const candidate = commitFrom(future.source, [{ kind: "put", path: descriptorPath, bytes: candidateDescriptor }], "candidate changes descriptor");
    expectResolveFailure({ ...input, dispatchSha: candidate }, /closure-mismatch/);
  });

  it("fails closed for unsupported, ambiguous, narrowed, or unauthenticated successor policies", () => {
    const baseDescriptor = JSON.parse(descriptorBytes.toString("utf8")) as {
      schemaVersion: number; comparatorVersion: string; policyId: string; requiredPaths: string[]; optionalPaths: string[];
    };
    const descriptorCases = [
      { name: "unsupported descriptor version", change: { ...baseDescriptor, schemaVersion: 2 } },
      { name: "unknown descriptor field", change: { ...baseDescriptor, candidateComparator: "use candidate value" } },
      { name: "duplicate path", change: { ...baseDescriptor, requiredPaths: [...baseDescriptor.requiredPaths, baseDescriptor.requiredPaths[0]!] } },
      { name: "unreviewed optional path", change: {
        ...baseDescriptor, optionalPaths: [...baseDescriptor.optionalPaths, "scripts/unreviewed-helper.mjs"],
      } },
      { name: "path traversal", change: { ...baseDescriptor, optionalPaths: ["../outside", ...baseDescriptor.optionalPaths.slice(1)] } },
      { name: "ambiguous required and optional path", change: { ...baseDescriptor, optionalPaths: [...baseDescriptor.optionalPaths, baseDescriptor.requiredPaths[0]!] } },
      { name: "narrowed protected inventory", change: {
        ...baseDescriptor,
        requiredPaths: baseDescriptor.requiredPaths.filter((path) => path !== "scripts/mirror-shift-run-evidence.mjs"),
      } },
    ];
    for (const { name, change } of descriptorCases) {
      const bytes = Buffer.from(`${JSON.stringify(change, null, 2)}\n`);
      const future = createFutureSuccessor({ descriptor: bytes });
      expect(() => resolveA2Authority({
        repositoryRoot: worktree, registry: future.registry, dispatchSha: future.source,
        issuedAt: "2027-01-01T00:00:00.000Z", issuing: true,
      }), name).toThrow(/policy-descriptor-unverified/);
    }

    const reorderedDescriptor = Buffer.from(`${JSON.stringify({
      policyId: baseDescriptor.policyId,
      comparatorVersion: baseDescriptor.comparatorVersion,
      schemaVersion: baseDescriptor.schemaVersion,
      requiredPaths: baseDescriptor.requiredPaths,
      optionalPaths: baseDescriptor.optionalPaths,
    }, null, 2)}\n`);
    const reordered = createFutureSuccessor({ descriptor: reorderedDescriptor });
    expectResolveFailure({
      repositoryRoot: worktree, registry: reordered.registry, dispatchSha: reordered.source,
      issuedAt: "2027-01-01T00:00:00.000Z", issuing: true,
    }, /policy-descriptor-unverified/);

    const duplicateKeyBytes = Buffer.from(descriptorBytes.toString("utf8")
      .replace('"schemaVersion": 1,', '"schemaVersion": 1,\n  "schemaVersion": 1,'));
    const duplicateKeyDescriptor = createFutureSuccessor({ descriptor: duplicateKeyBytes });
    expectResolveFailure({
      repositoryRoot: worktree, registry: duplicateKeyDescriptor.registry, dispatchSha: duplicateKeyDescriptor.source,
      issuedAt: "2027-01-01T00:00:00.000Z", issuing: true,
    }, /policy-descriptor-unverified/);

    const validFuture = createFutureSuccessor();
    const sourceInput = {
      repositoryRoot: worktree, registry: validFuture.registry, dispatchSha: validFuture.source,
      issuedAt: "2027-01-01T00:00:00.000Z", issuing: true,
    };
    const wrongDigest = structuredClone(validFuture.registry);
    wrongDigest.profiles[3]!.comparisonPolicy!.descriptorSha256 = "0".repeat(64);
    expectResolveFailure({ ...sourceInput, registry: wrongDigest }, /policy-descriptor-unverified/);

    const wrongResolver = structuredClone(validFuture.registry);
    wrongResolver.profiles[3]!.comparisonPolicy!.resolverBlob = v3ResolverBlob;
    expectResolveFailure({ ...sourceInput, registry: wrongResolver }, /policy-binding-unverified|policy-resolver-unverified/);

    const wrongSourceResolver = structuredClone(validFuture.registry);
    wrongSourceResolver.profiles[3]!.comparisonPolicy!.resolverBlob = "c".repeat(40);
    expectResolveFailure({ ...sourceInput, registry: wrongSourceResolver }, /policy-resolver-unverified/);

    const unsupportedComparator = structuredClone(validFuture.registry);
    unsupportedComparator.profiles[3]!.comparisonPolicy!.comparatorVersion = "git-ls-tree-v2";
    expectResolveFailure({ ...sourceInput, registry: unsupportedComparator }, /policy-version-unsupported/);

    const ambiguousBinding = structuredClone(validFuture.registry);
    ambiguousBinding.profiles[3]!.comparisonPolicy!.candidatePolicy = "newest";
    expectResolveFailure({ ...sourceInput, registry: ambiguousBinding }, /policy-binding-unverified/);

    const absent = createFutureSuccessor({ descriptor: null });
    expectResolveFailure({
      repositoryRoot: worktree, registry: absent.registry, dispatchSha: absent.source,
      issuedAt: "2027-01-01T00:00:00.000Z", issuing: true,
    }, /policy-source-unverified|policy-descriptor-unverified/);

    const symlinkDescriptor = createFutureSuccessor({ descriptorMode: "120000" });
    expectResolveFailure({
      repositoryRoot: worktree, registry: symlinkDescriptor.registry, dispatchSha: symlinkDescriptor.source,
      issuedAt: "2027-01-01T00:00:00.000Z", issuing: true,
    }, /policy-source-unverified/);
  }, 15_000);

  it("rejects successor enrollments with root or nested symlinks even when outside targets change", () => {
    const rootTarget = "as2-unprotected-package-target.json";
    const rootSymlink = createFutureSuccessor({ enrollmentEdits: [
      { kind: "symlink", path: "package.json", target: rootTarget },
      { kind: "put", path: rootTarget, bytes: gitBytes("show", `${v3Source}:package.json`) },
    ] });
    const rootDispatch = commitFrom(rootSymlink.source, [{
      kind: "put", path: rootTarget, bytes: "{\"fixture\":\"changed target\"}\n",
    }], "change target of unchanged root package symlink");
    expect(inventoryListing(rootSymlink.source, ["package.json"], []))
      .toEqual(inventoryListing(rootDispatch, ["package.json"], []));
    expectResolveFailure({
      repositoryRoot: worktree, registry: rootSymlink.registry, dispatchSha: rootDispatch,
      issuedAt: "2027-01-01T00:00:00.000Z", issuing: true,
    }, /policy-inventory-unverified/);

    const nestedTarget = "as2-unprotected-a1-target.json";
    const nestedSymlinkPath = "scripts/ground-glass-a1/as2-symlink-probe";
    const nestedSymlink = createFutureSuccessor({ enrollmentEdits: [
      { kind: "symlink", path: nestedSymlinkPath, target: `../../${nestedTarget}` },
      { kind: "put", path: nestedTarget, bytes: "original target\n" },
    ] });
    const nestedDispatch = commitFrom(nestedSymlink.source, [{
      kind: "put", path: nestedTarget, bytes: "changed target\n",
    }], "change target of unchanged nested A1 symlink");
    expect(inventoryListing(nestedSymlink.source, ["scripts/ground-glass-a1"], []))
      .toEqual(inventoryListing(nestedDispatch, ["scripts/ground-glass-a1"], []));
    expectResolveFailure({
      repositoryRoot: worktree, registry: nestedSymlink.registry, dispatchSha: nestedDispatch,
      issuedAt: "2027-01-01T00:00:00.000Z", issuing: true,
    }, /policy-inventory-unverified/);
  });

  it("keeps both descriptor policies in one verifier while production rejects the synthetic policy", () => {
    const required = inventoryFromOriginal(originalV3SourceText, "authorityInputs");
    const optional = inventoryFromOriginal(originalV3SourceText, "optionalInputs");
    const changed = commitFrom(v3Source, [{
      kind: "put", path: "scripts/mirror-shift-run-evidence.mjs",
      bytes: Buffer.concat([gitBytes("show", `${v3Source}:scripts/mirror-shift-run-evidence.mjs`), Buffer.from("\nchanged\n")]),
    }], "change a normally protected dependency");
    const originalInput = {
      repositoryRoot: worktree, registry: onlyProfileRegistry("a2-v3"), dispatchSha: changed,
      issuedAt: issueAt["a2-v3"], issuing: false, profileId: "a2-v3",
    };
    expect(() => invokeResolverModule(originalV3Path, originalInput)).toThrow("closure-mismatch");
    expectResolveFailure(originalInput, /closure-mismatch/);
    const oldListing = inventoryListing(v3Source, required, optional);
    const candidateListing = inventoryListing(changed, required, optional);
    expect(candidateListing).not.toEqual(oldListing);

    // This deliberately narrowed comparator exists only in the test to show
    // the unsafe acceptance it would create. The production selector has no
    // API for this inventory and the source-bound descriptor rejects it.
    const syntheticNarrowedRequired = required.filter((path) => path !== "scripts/mirror-shift-run-evidence.mjs");
    expect(inventoryListing(changed, syntheticNarrowedRequired, optional)).toEqual(
      inventoryListing(v3Source, syntheticNarrowedRequired, optional),
    );

    const narrowedDescriptor = JSON.parse(descriptorBytes.toString("utf8")) as {
      schemaVersion: number; comparatorVersion: string; policyId: string; requiredPaths: string[]; optionalPaths: string[];
    };
    narrowedDescriptor.policyId = "a2-as2-test-narrowed";
    narrowedDescriptor.requiredPaths = narrowedDescriptor.requiredPaths.filter((path) => path !== "scripts/mirror-shift-run-evidence.mjs");
    const first = createFutureSuccessor();
    const earlyDispatch = commitFrom(first.source, [
      { kind: "put", path: "unprotected.md", bytes: "early dispatch" },
    ], "eligible first descriptor dispatch");
    const dependency = "scripts/mirror-shift-run-evidence.mjs";
    const earlyChanged = commitFrom(earlyDispatch, [
      { kind: "put", path: dependency, bytes: "changed\n" },
    ], "change only the earlier protected dependency");
    const narrowedDescriptorBytes = Buffer.from(JSON.stringify(narrowedDescriptor, null, 2) + "\n");
    const transformedResolver = syntheticNarrowedResolver(
      readFileSync(join(process.cwd(), resolverPath), "utf8"), narrowedDescriptor.policyId, narrowedDescriptorBytes,
    );
    const later = commitFrom(earlyChanged, [
      { kind: "put", path: resolverPath, bytes: transformedResolver },
      { kind: "put", path: descriptorPath, bytes: narrowedDescriptorBytes },
      { kind: "put", path: dependency, bytes: gitBytes("show", first.source + ":" + dependency) },
    ], "enroll the additive test-only policy");
    const laterDispatch = commitFrom(later, [
      { kind: "put", path: dependency, bytes: "changed\n" },
    ], "change only the dependency excluded by the later policy");
    const cutoff = "2027-02-01T00:00:00.000Z";
    const registry = first.registry;
    registry.activeSource = later;
    Object.assign(registry.profiles[3]!, { status: "retired", endsAt: cutoff });
    registry.profiles.push({
      profileId: "a2-later-test", source: later, status: "active", startsAt: cutoff,
      comparisonPolicy: { ...first.binding, policyId: narrowedDescriptor.policyId,
        descriptorSha256: createHash("sha256").update(narrowedDescriptorBytes).digest("hex"),
        resolverBlob: hashBlob(transformedResolver) },
    });
    const early = { repositoryRoot: worktree, registry, dispatchSha: earlyDispatch, profileId: "a2-future-test",
      issuedAt: "2027-01-10T00:00:00.000Z", issuing: false };
    const active = { ...early, dispatchSha: laterDispatch, issuedAt: cutoff, issuing: true, profileId: "a2-later-test" };
    const modulePath = join(fixtureRoot, "additive-verifier.mjs");
    writeFileSync(modulePath, transformedResolver);
    const verify = (input: typeof early) => invokeResolverModule(modulePath, input);
    const historical = verify(early);
    expect(historical).toEqual(resolveA2Authority(early));
    expect(historical).toMatchObject({ source: first.source, dispatchSha: earlyDispatch });
    expect(verify(active)).toMatchObject({ source: later, dispatchSha: laterDispatch });
    expect(() => verify({ ...early, issuing: true })).toThrow("version-ineligible");
    expect(() => verify({ ...early, issuedAt: cutoff })).toThrow("outside-issuance-window");
    expect(() => verify({ ...early, dispatchSha: earlyChanged })).toThrow("closure-mismatch");
    expect(() => verify({ ...early, dispatchSha: laterDispatch })).toThrow("closure-mismatch");
    // Hold source and dispatch fixed to rule out a rejection explained only
    // by changes to the verifier and descriptor between enrollments.
    expect(inventoryListing(laterDispatch, required, optional)).not.toEqual(inventoryListing(later, required, optional));
    expect(inventoryListing(laterDispatch, syntheticNarrowedRequired, optional))
      .toEqual(inventoryListing(later, syntheticNarrowedRequired, optional));
    expect(inventoryListing(earlyChanged, syntheticNarrowedRequired, optional))
      .toEqual(inventoryListing(first.source, syntheticNarrowedRequired, optional));
    expect(() => invokeResolverModule(originalV3Path, active)).toThrow("closure-mismatch");
    expectResolveFailure(active, /policy-version-unsupported/);
    for (const change of [
      { status: "revoked" }, { source: later }, { comparisonPolicy: registry.profiles[4]!.comparisonPolicy },
      { comparisonPolicy: { ...first.binding, comparatorVersion: "git-ls-tree-v2" } },
      { comparisonPolicy: { ...first.binding, descriptorSha256: registry.profiles[4]!.comparisonPolicy!.descriptorSha256 } },
    ]) {
      const mixed = structuredClone(registry);
      Object.assign(mixed.profiles[3]!, change);
      expect(() => verify({ ...early, registry: mixed })).toThrow(/a2-authority-/);
    }
  }, 15_000);

  it("requires readable protected objects even when every parent still lists the expected OID", () => {
    // Disconnect the empty fixture from ALL shared objects before writing
    // anything. Only loose objects in this disposable Git directory are moved.
    renameSync(join(gitDir, "objects/info/alternates"), join(fixtureRoot, "disabled-alternates"));
    expect(git("count-objects", "-v")).not.toContain("alternate:");
    git("read-tree", "--empty");
    const { requiredPaths } = JSON.parse(descriptorBytes.toString()) as { requiredPaths: string[] };
    const nested = "src/tests/render-quality/probe";
    const trees = ["scripts/ground-glass-a1", "scripts/ground-glass-a2", "src/tests/render-quality", "src/tests/e2e/fixtures"];
    const resolverBlob = hashBlob(readFileSync(join(process.cwd(), resolverPath)));
    const shared = hashBlob("repeated file content\n");
    const files = new Map(requiredPaths.filter(path => !trees.includes(path)).map(path => [path, shared]));
    files.set("package.json", hashBlob("required"));
    files.set(workflow, hashBlob("workflow"));
    files.set(rq1Path, hashBlob("present optional"));
    files.set(resolverPath, resolverBlob);
    files.set(descriptorPath, hashBlob(descriptorBytes));
    files.set("scripts/ground-glass-a1/shared", shared);
    files.set("src/tests/e2e/fixtures/shared", shared);
    files.set(nested + "/file", hashBlob("nested file"));
    gitWithInput(["update-index", "--index-info"], [...files].map(([path, oid]) => "100644 " + oid + "\t" + path + "\n").join(""));
    const source = git("commit-tree", git("write-tree"), "-m", "isolated complete inventory");
    git("update-ref", "refs/remotes/origin/main", source);
    const input = {
      repositoryRoot: worktree, dispatchSha: source, issuing: true, issuedAt: "2027-01-01T00:00:00Z",
      registry: { activeSource: source, profiles: [{
        profileId: "isolated", source, startsAt: "2027-01-01T00:00:00Z", status: "active",
        comparisonPolicy: { schemaVersion: 1, policyId: "a2-as2-v1", comparatorVersion: "git-ls-tree-v1",
          resolverBlob, descriptorSha256: createHash("sha256").update(descriptorBytes).digest("hex") },
      }] },
    };
    expect(resolveA2Authority(input).source).toBe(source);
    const loose = (oid: string) => join(gitDir, "objects", oid.slice(0, 2), oid.slice(2));
    for (const path of ["package.json", rq1Path, nested + "/file", resolverPath, "src/tests/render-quality",
      nested, descriptorPath, workflow, "scripts/ground-glass-a1/shared"]) {
      const oid = git("rev-parse", source + ":" + path);
      const listed = inventoryListing(source, [path], []);
      expect(listed.toString()).toContain(oid);
      const saved = join(fixtureRoot, "withheld");
      renameSync(loose(oid), saved);
      try {
        expect(spawnSync("git", ["-C", worktree, "cat-file", "-e", oid]).status).not.toBe(0);
        expect(inventoryListing(source, [path], [])).toEqual(listed);
        expect(() => resolveA2Authority(input), path).toThrow(/protected-object-unavailable/);
      } finally {
        renameSync(saved, loose(oid));
      }
    }
    expect(resolveA2Authority(input).source).toBe(source);
    // A valid loose blob stored under another blob's name can pass a size
    // or type check. The verifier must hash the body, too.
    const substitute = hashBlob("forgery!");
    const required = files.get("package.json")!;
    renameSync(loose(required), join(fixtureRoot, "original"));
    renameSync(loose(substitute), loose(required));
    expect(git("cat-file", "-t", required)).toBe("blob");
    expectResolveFailure(input, /protected-object-(corrupt|unavailable)/);
  }, 15_000);

  it("rejects a nested gitlink and a directory in place of a required file", () => {
    const future = createFutureSuccessor();
    const input = { repositoryRoot: worktree, registry: future.registry, issuing: true, issuedAt: "2027-01-01T00:00:00Z" };
    for (const kind of ["gitlink", "directory"]) {
      git("read-tree", future.source);
      if (kind === "gitlink") {
        git("update-index", "--add", "--cacheinfo", "160000," + v3Source + ",scripts/ground-glass-a1/link");
      } else {
        git("update-index", "--force-remove", "package.json");
        git("update-index", "--add", "--cacheinfo", "100644," + hashBlob("child") + ",package.json/child");
      }
      const source = git("commit-tree", git("write-tree"), "-p", future.source, "-m", kind);
      git("update-ref", "refs/remotes/origin/main", source);
      future.registry.activeSource = future.registry.profiles[3]!.source = source;
      expectResolveFailure({ ...input, dispatchSha: source }, /policy-inventory-unverified/);
    }
  });

  it("rejects truncated, additional, malformed and inconsistent binary batch records", () => {
    // Expose the parser only inside this disposable module and feed it real
    // binary Git output before altering the framing, identity and payload.
    const modulePath = join(fixtureRoot, "batch-probe.mjs");
    writeFileSync(modulePath, readFileSync(resolverPath, "utf8") + "\nexport { verifyBatch };\n");
    // Keep argv[1] distinct from the imported module on platforms where
    // the temporary path has no symlink alias. Otherwise its CLI runs.
    const driver = join(fixtureRoot, "batch-driver.mjs");
    const probe = [
      'import assert from "node:assert/strict";',
      'import { execFileSync } from "node:child_process";',
      'import { verifyBatch } from "./batch-probe.mjs";',
      'const oid = process.argv[2];',
      'const objects = new Map([[oid, "blob"]]);',
      'const bytes = execFileSync("git", ["cat-file", "--batch"], {input: oid + "\\n"});',
      'verifyBatch(objects, bytes);',
      'const corrupt = Buffer.from(bytes); corrupt[corrupt.length - 2] ^= 1;',
      'for (const bad of [Buffer.alloc(0), bytes.subarray(0, -1), bytes.subarray(0, 4), corrupt,',
      '  Buffer.concat([bytes, bytes]), Buffer.from("bad header\\n"),',
      '  Buffer.from(bytes.toString().replace(oid, "0".repeat(40))), Buffer.from(bytes.toString().replace("blob", "tree"))]) {',
      '  assert.throws(() => verifyBatch(objects, bad), /protected-object-/);',
      '}',
    ].join("\n");
    writeFileSync(driver, probe);
    execFileSync(process.execPath, [driver, hashBlob("binary\0body\n")], { cwd: worktree });
  });

  it("rejects noncanonical origins, unrelated history, and missing source objects", () => {
    const registry = onlyProfileRegistry("a2-v3");
    const input = {
      repositoryRoot: worktree, registry, dispatchSha: v3Source,
      issuedAt: issueAt["a2-v3"], issuing: true,
    };
    git("remote", "set-url", "origin", "https://example.invalid/fork.git");
    expectResolveFailure(input, /origin-unverified/);
    git("remote", "set-url", "origin", canonicalOrigin);

    const orphan = makeOrphanCommit();
    expectResolveFailure({ ...input, dispatchSha: orphan }, /canonical-history-unverified/);
    const missingSource = "0".repeat(40);
    const missingRegistry: Registry = {
      activeSource: missingSource,
      profiles: [{ profileId: "a2-future-test", source: missingSource,
        startsAt: "2026-01-01T00:00:00.000Z", status: "active" }],
    };
    expectResolveFailure({
      ...input, registry: missingRegistry, profileId: "a2-future-test",
    }, /canonical-history-unverified/);
  });
});

describe("exact registered Three r188 transition", () => {
  const r187 = v3Source;
  const evaluatorPath = "scripts/ground-glass-a2/source-era-r188.mjs";
  const evaluatorBytes = "export const fixture = true;\n";
  const issueAt = "2027-01-02T00:00:00.000Z";

  function exactCandidatePair(): Extract<GitEdit, { kind: "put" }>[] {
    const manifest = JSON.parse(git("show", `${r187}:package.json`));
    const lock = JSON.parse(git("show", `${r187}:package-lock.json`));
    for (const input of [manifest, lock.packages[""]]) {
      input.dependencies.three = "0.188.0";
      input.devDependencies["@types/three"] = "0.188.0";
    }
    const packages = [
      ["@dimforge/rapier3d-compat", "0.21.0", "rapier3d-compat",
        "tCl1HPGwOhn5aCQbgqWbOH+Nx/5fnr3IPAnzQuR7zIhC/raqi2yxC6LhvZqjdI2El5hQgY5RDAwDrAjAi2FdPA=="],
      ["@types/three", "0.188.0", "three",
        "3X6QHg/isN1e9lCVKr2nrKGTSYQ20j2qRn1YMDOJi1RK2fIpGarD6X6T5+s+o4Tr7Dl6Y4GG6fLKzS70UQTJzw=="],
      ["three", "0.188.0", "three",
        "GaivmqgAanchd5Jcw3qV2BY6HwWjkJsYDIuG7MHFNAiVFqrJJjgUtZR+wfCNNIfoWb7pFGcI5nywzfeyvCamYg=="],
    ];
    for (const [name, version, filename, integrity] of packages) {
      Object.assign(lock.packages[`node_modules/${name}`], {
        version, resolved: `https://registry.npmjs.org/${name}/-/${filename}-${version}.tgz`, integrity: `sha512-${integrity}`,
      });
    }
    lock.packages["node_modules/@types/three"].dependencies["@dimforge/rapier3d-compat"] = "~0.21.0";
    const pair = [
      { kind: "put", path: "package.json", bytes: JSON.stringify(manifest, null, 2) + "\n" },
      { kind: "put", path: "package-lock.json", bytes: JSON.stringify(lock, null, 2) + "\n" },
    ] satisfies Extract<GitEdit, { kind: "put" }>[];
    expect(pair.map(({ bytes }) => hashBlob(bytes))).toEqual([
      "e6f1be3befa39f5f7540e88f2f17cd527b6bae5d", "3d549e7dcbeb8f897f75235468859ee2ffdaad4b",
    ]);
    return [...pair];
  }

  function fixture(extra: GitEdit[] = []) {
    const resolverBlob = hashBlob(readFileSync(join(process.cwd(), resolverPath)));
    const source = commitFrom(r187, [
      { kind: "put", path: resolverPath, bytes: gitBytes("cat-file", "blob", resolverBlob) },
      { kind: "put", path: descriptorPath, bytes: descriptorBytes },
      { kind: "put", path: evaluatorPath, bytes: evaluatorBytes },
      ...extra,
    ], "r187 transition resolver fixture");
    const record = (candidateSource: string) => {
      const info = classifyA2Candidate({ repositoryRoot: worktree, candidateSha: candidateSource });
      return {
        candidate: { source: info.candidateSha, tree: info.candidateTree, parents: info.candidateParents,
          profile: info.profileId, dependencyDigest: info.dependencyDigest },
        dispatchSha: source, revoked: false, startsAt: "2027-01-01T12:00:00Z", endsAt: "2027-01-03T12:00:00Z",
      };
    };
    const registration = {
      schemaVersion: 1, scope: "architecture-foreground-reset-and-tilted-webgl2-v1",
      evaluator: { blob: hashBlob(evaluatorBytes), sha256: createHash("sha256").update(evaluatorBytes).digest("hex") },
      feature: null as ReturnType<typeof record> | null,
      merge: null as ReturnType<typeof record> | null,
      canonical: null as ReturnType<typeof record> | null,
    };
    const profile: RegistryEntry = {
      profileId: "a2-r188-fixture", source, startsAt: "2027-01-01T00:00:00Z", status: "active",
      comparisonPolicy: {
        schemaVersion: 1, comparatorVersion: "git-ls-tree-v1", policyId: "a2-as2-v1", resolverBlob,
        descriptorSha256: createHash("sha256").update(descriptorBytes).digest("hex"),
      },
      r188Transition: registration,
    };
    const registry = { activeSource: source, profiles: [profile] };
    const resolveCandidate = (candidateSource: string, options: Record<string, unknown> = {}) => {
      git("update-ref", "refs/remotes/origin/main", source);
      return resolveA2Authority({ repositoryRoot: worktree, dispatchSha: source, registry, issuedAt: issueAt,
        issuing: true, candidateSource, ...options });
    };
    return { source, record, registration, profile, registry, resolveCandidate };
  }

  it("adopts only the exact feature or independently registered ordered merge and preserves ordinary r187", () => {
    const model = fixture();
    const feature = commitFrom(model.source, exactCandidatePair(), "exact pair feature");
    const tree = git("rev-parse", `${feature}^{tree}`);
    const merge = git("commit-tree", tree, "-p", model.source, "-p", feature, "-m", "separate merge");
    model.registration.feature = model.record(feature);
    const featureProof = model.resolveCandidate(feature).r188Transition;
    expect(featureProof.candidate.source).toBe(feature);
    expect(model.resolveCandidate(model.source)).not.toHaveProperty("r188Transition");
    expect(() => model.resolveCandidate(merge)).toThrow("r188-candidate-registration-required");
    model.registration.merge = model.record(merge);
    expect(model.resolveCandidate(merge).r188Transition).toMatchObject({
      candidate: { source: merge, tree, parents: [model.source, feature] },
      evaluator: model.registration.evaluator, packagePair: featureProof.packagePair,
    });
    expect(model.resolveCandidate(merge).r188Transition.approvalDigest).not.toBe(featureProof.approvalDigest);
    const canonical = git("commit-tree", tree, "-p", model.source, "-m", "separate canonical");
    model.registration.canonical = model.record(canonical);
    expect(model.resolveCandidate(canonical).r188Transition.candidate.source).toBe(canonical);
    const differentBase = git("commit-tree", tree, "-p", feature, "-m", "distinct canonical base");
    model.registration.canonical = model.record(differentBase);
    expect(() => model.resolveCandidate(differentBase)).toThrow("canonical-base-mismatch");
    const reversed = git("commit-tree", tree, "-p", feature, "-p", model.source, "-m", "reversed parents");
    model.registration.merge = model.record(reversed);
    expect(() => model.resolveCandidate(reversed)).toThrow("merge-parents-mismatch");
    model.registration.merge = model.record(feature);
    expect(() => model.resolveCandidate(feature)).toThrow("record-invalid");
  }, 30_000);

  it("rejects invalid scope, old or expired approvals, wrong dispatch, mismatched operands and unknown enrollment", () => {
    const model = fixture();
    const feature = commitFrom(model.source, exactCandidatePair(), "exact pair feature");
    model.registration.feature = model.record(feature);
    expect(() => model.resolveCandidate(feature, { issuedAt: "2027-01-01T11:59:59Z" })).toThrow("approval-ineligible");
    expect(() => model.resolveCandidate(feature, { issuedAt: "2027-01-03T12:00:00Z" })).toThrow("approval-ineligible");
    model.registration.feature.revoked = true;
    expect(() => model.resolveCandidate(feature)).toThrow("approval-ineligible");
    model.registration.feature.revoked = false;
    const record = model.record(feature);
    for (const key of ["tree", "dependencyDigest", "profile"] as const) {
      model.registration.feature = { ...record, candidate: { ...record.candidate, [key]: "a".repeat(64).slice(0, key === "tree" ? 40 : 64) } };
      expect(() => model.resolveCandidate(feature)).toThrow("candidate-mismatch");
    }
    model.registration.feature = { ...record, dispatchSha: r187 };
    expect(() => model.resolveCandidate(feature)).toThrow("dispatch-mismatch");
    model.registration.feature = record;
    model.registration.scope = "another-scene";
    expect(() => model.resolveCandidate(feature)).toThrow("record-invalid");
    model.registration.scope = "architecture-foreground-reset-and-tilted-webgl2-v1";
    model.registration.evaluator.blob = "a".repeat(40);
    expect(() => model.resolveCandidate(feature)).toThrow("evaluator-unverified");
    delete model.profile.r188Transition;
    expect(() => model.resolveCandidate(feature)).toThrow("r188-candidate-registration-required");
    expect(model.resolveCandidate(model.source)).not.toHaveProperty("r188Transition");
  }, 30_000);

  it("rejects genuine Git objects with mixed, mode-changed, absent, altered or replacement protected inputs", () => {
    const model = fixture();
    const pair = exactCandidatePair();
    const cases: [string, GitEdit[], string][] = [
      ["manifest only", [pair[0]], "package-pair-mismatch"],
      ["lock only", [pair[1]], "package-pair-mismatch"],
      ["executable", [...pair, { kind: "put", path: "package.json", bytes: pair[0].bytes, mode: "100755" }], "object-unverified:package.json"],
      ["whitespace", [...pair, { kind: "put", path: "package-lock.json", bytes: pair[1].bytes + "\n" }], "package-pair-mismatch"],
      ["missing lock", [pair[0], { kind: "remove", path: "package-lock.json" }], "object-unverified:package-lock.json"],
      ["resolution override", [...pair, { kind: "put", path: ".npmrc", bytes: "ignore-scripts=false\n" }], "closure-mismatch"],
      ["capture override", [...pair, { kind: "put", path: "scripts/ground-glass-a2/capture.mjs", bytes: "fixture\n" }], "closure-mismatch"],
      ["evaluator override", [...pair, { kind: "put", path: evaluatorPath, bytes: "fixture\n" }], "closure-mismatch"],
    ];
    for (const [name, edits, failure] of cases) {
      const source = commitFrom(model.source, edits, name);
      model.registration.feature = model.record(source);
      expect(() => model.resolveCandidate(source), name).toThrow(failure);
    }
  }, 30_000);

  it("selects the strict same-pair evaluator only for a reviewed r188 enrollment", () => {
    const model = fixture(exactCandidatePair());
    const candidate = commitFrom(model.source, [
      { kind: "put", path: "src/r188-review-fixture.ts", bytes: "export {};\n" },
    ], "an ordinary r188 candidate");
    expect(() => model.resolveCandidate(candidate)).toThrow("same-pair-registration-required");
    model.profile.r188SamePair = {
      schemaVersion: 1, scope: model.registration.scope, evaluator: { ...model.registration.evaluator },
    };
    expect(() => model.resolveCandidate(candidate)).toThrow("r188-era-ambiguous");
    delete model.profile.r188Transition;
    const proof = model.resolveCandidate(candidate).r188Transition;
    expect(proof).toMatchObject({
      kind: "same-pair", candidate: { source: candidate },
      toolingTree: git("rev-parse", `${model.source}:scripts/ground-glass-a2`),
      evaluator: model.registration.evaluator,
    });
    expect(model.resolveCandidate(model.source).r188Transition.candidate.source).toBe(model.source);

    const changedTool = commitFrom(model.source, [
      { kind: "put", path: "scripts/ground-glass-a2/capture.mjs", bytes: "substitute\n" },
    ], "changed capture");
    expect(() => model.resolveCandidate(changedTool)).toThrow("closure-mismatch");
    const altered = commitFrom(model.source, [
      { kind: "put", path: "package-lock.json", bytes: exactCandidatePair()[1].bytes + "\n" },
    ], "unreviewed pair");
    expect(() => model.resolveCandidate(altered)).toThrow("same-pair-candidate-mismatch");
    model.profile.r188SamePair = { ...model.profile.r188SamePair, evaluator: { ...model.registration.evaluator, blob: "a".repeat(40) } };
    expect(() => model.resolveCandidate(candidate)).toThrow("evaluator-unverified");
    model.profile.r188SamePair = { ...model.profile.r188SamePair, scope: "unreviewed-scope" };
    expect(() => model.resolveCandidate(candidate)).toThrow("same-pair-record-invalid");

    const r187Model = fixture();
    delete r187Model.profile.r188Transition;
    r187Model.profile.r188SamePair = { schemaVersion: 1, scope: model.registration.scope, evaluator: model.registration.evaluator };
    expect(() => r187Model.resolveCandidate(r187Model.source)).toThrow("same-pair-enrollment-mismatch");

    const rewritten = fixture(exactCandidatePair().map(file => ({ ...file, bytes: file.bytes + "\n" })));
    delete rewritten.profile.r188Transition;
    expect(() => rewritten.resolveCandidate(rewritten.source)).toThrow("r188-same-pair-registration-required");
  }, 30_000);

  it("denies a missing enrolled evaluator and retains exact in-window proof after authority retirement", () => {
    const missing = fixture([{ kind: "remove", path: evaluatorPath }]);
    const candidate = commitFrom(missing.source, exactCandidatePair(), "missing evaluator target");
    missing.registration.feature = missing.record(candidate);
    expect(() => missing.resolveCandidate(candidate)).toThrow("object-unverified:" + evaluatorPath);

    const model = fixture();
    const feature = commitFrom(model.source, exactCandidatePair(), "exact pair feature");
    model.registration.feature = model.record(feature);
    const original = model.resolveCandidate(feature).r188Transition;
    const successor = commitFrom(feature, [], "a later enrolled canonical source");
    model.profile.status = "retired";
    model.profile.endsAt = "2027-01-04T00:00:00Z";
    model.registry.activeSource = successor;
    model.registry.profiles.push({ ...model.profile, profileId: "a2-r188-successor-fixture",
      source: successor, status: "active", startsAt: model.profile.endsAt, endsAt: undefined });
    expect(model.resolveCandidate(feature, { issuing: false, profileId: model.profile.profileId }).r188Transition).toEqual(original);
    expect(() => model.resolveCandidate(feature, { issuing: true, profileId: model.profile.profileId })).toThrow("version-ineligible");
    model.profile.status = "revoked";
    expect(() => model.resolveCandidate(feature, { issuing: false, profileId: model.profile.profileId })).toThrow("version-ineligible");
  }, 30_000);
});
