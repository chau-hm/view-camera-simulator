// Run THIS entry point from a trusted installation. The inspected repository is cwd.
// Reads committed objects only. Temporary files contain only modules from trusted main history.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const installation = fileURLToPath(new URL("../../", import.meta.url));
const SHA = /^[0-9a-f]{40}$/;
const policyFiles = [
  "historical-evidence-routing.mjs",
  "historical-evidence-manifest.json",
  "historical-source-pins.mjs",
  "release-candidate-eligibility.mjs",
  "mirror-shift-run-evidence.mjs",
  "local-ci/selection.mjs",
  "local-ci/owners.json",
];
const gitEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
);
Object.assign(gitEnv, { GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "", GIT_TERMINAL_PROMPT: "0" });
function git(cwd, args, input) {
  return execFileSync(
    "git",
    [
      "--no-optional-locks",
      "--no-replace-objects",
      "--literal-pathspecs",
      "-c",
      "core.fsmonitor=false",
      ...args,
    ],
    { cwd, env: gitEnv, input, stdio: ["pipe", "pipe", "pipe"], maxBuffer: 32 * 1024 * 1024 },
  );
}
const one = (cwd, ...args) => git(cwd, args).toString().trim();
function parse(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === "--json" && !options.json) {
      options.json = true;
      continue;
    }
    if (
      !["--base", "--head", "--policy", "--upstream", "--merge"].includes(k) ||
      Object.hasOwn(options, k.slice(2))
    )
      throw Error("Unknown or duplicate option.");
    const v = argv[++i];
    if (!SHA.test(v ?? ""))
      throw Error(
        k +
          " requires an immutable full lowercase commit SHA. Resolve moving refs before invoking.",
      );
    options[k.slice(2)] = v;
  }
  if (!options.base || !options.head || !options.policy)
    throw Error(
      "Required: --base SHA --head SHA --policy SHA [--upstream SHA] [--merge SHA] [--json]",
    );
  return options;
}
function commit(cwd, id) {
  let type;
  try {
    type = one(cwd, "cat-file", "-t", id);
  } catch {
    throw Error("Commit unavailable in this local object store: " + id + ". No fetch attempted.");
  }
  if (type !== "commit") throw Error("Expected a local commit object: " + id);
}
function ancestor(cwd, a, b) {
  try {
    git(cwd, ["merge-base", "--is-ancestor", a, b]);
    return true;
  } catch (e) {
    if (e.status === 1) return false;
    throw e;
  }
}
function decode(bytes) {
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
}
function diffPaths(cwd, from, to, routing) {
  const raw = decode(
    git(cwd, [
      "diff",
      "--no-ext-diff",
      "--no-textconv",
      "--ignore-submodules=none",
      "--find-renames",
      "--name-status",
      "-z",
      from,
      to,
      "--",
    ]),
  );
  const paths = [...new Set(routing.parseNameStatusZ(raw))].sort();
  if (paths.some((p) => /[\x00-\x1f\x7f\\]/u.test(p)))
    throw Error("Changed path cannot be represented unambiguously by the canonical router.");
  return paths;
}
// A tree entry can exist in a partial clone without its blob being available.
function treeEntries(cwd, sha) {
  const rows = decode(git(cwd, ["ls-tree", "-rz", "--full-tree", sha]))
    .split("\0")
    .filter(Boolean);
  return new Map(
    rows.map((row) => {
      const tab = row.indexOf("\t"),
        [mode, type, id] = row.slice(0, tab).split(" ");
      if (tab < 0 || !SHA.test(id)) throw Error("Incomplete tree listing.");
      return [row.slice(tab + 1), { mode, type, id }];
    }),
  );
}
function readBlob(cwd, entries, path) {
  const e = entries.get(path);
  if (!e || !["100644", "100755"].includes(e.mode))
    throw Error("Unavailable regular file: " + path);
  return git(cwd, ["cat-file", "blob", e.id]);
}
async function withTrustedPolicy(sha, fn) {
  commit(installation, sha);
  const anchor = one(installation, "rev-parse", "--verify", "refs/remotes/origin/main^{commit}");
  if (
    sha !== anchor &&
    !one(installation, "rev-list", "--first-parent", anchor).split("\n").includes(sha)
  )
    throw Error(
      "Policy is outside the trusted installation’s locally recorded main first-parent history.",
    );
  const entries = treeEntries(installation, sha);
  const dir = mkdtempSync(join(tmpdir(), "ciq-policy-"));
  try {
    const files = {};
    // Earlier canonical policies are self-contained. QSP1's Mirror and Release B
    // modules import this additional file from the same trusted Git tree.
    const names = [...policyFiles, ...["rq1a-source-profile.mjs", "release-run-identity.mjs"]
      .filter(name => entries.has("scripts/" + name))];
    for (const name of names) {
      const path = "scripts/" + name,
        dest = join(dir, name);
      mkdirSync(dirname(dest), { recursive: true });
      files[path] = entries.get(path)?.id;
      writeFileSync(dest, readBlob(installation, entries, path));
    }
    const mod = (name) => import(pathToFileURL(join(dir, name)).href);
    return await fn({
      anchor,
      entries,
      files,
      routing: await mod(policyFiles[0]),
      pins: await mod(policyFiles[2]),
      release: await mod(policyFiles[3]),
      mirror: await mod(policyFiles[4]),
      selection: await mod(policyFiles[5]),
      owners: JSON.parse(readBlob(installation, entries, "scripts/local-ci/owners.json")).owners,
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
function classify(cwd, policy, paths, entries) {
  const unavailable = new Set();
  const readContent = (path) => {
    try {
      return readBlob(cwd, entries, path);
    } catch (e) {
      unavailable.add(path);
      throw e;
    }
  };
  const r = policy.routing.classifyCompleteChangedPaths(paths, { readContent });
  return {
    routing:
      r.decision === "UNVERIFIED"
        ? "unresolved"
        : r.families.length
          ? "replay-selected"
          : "none-selected",
    families: r.families,
    unresolved: r.pathOwnership.filter((x) => x.unresolved).map((x) => x.path),
    broad: r.broad,
    reasons: r.reasons,
    pathOwnership: r.pathOwnership,
    unsupported: r.unsupported,
    unavailableAuditInputs: [...unavailable],
    ordinaryOwners: r.currentOwners,
  };
}
function pinAvailability(cwd, policy, head, entries, families) {
  try {
    // M7R runs in ordinary CI even when the changed-path archive route is empty.
    const ordinary = policy.routing.HISTORICAL_EVIDENCE_MANIFEST.families
      .filter((f) => f.alwaysInOrdinaryCi)
      .map((f) => f.id);
    const selected = [...new Set([...families, ...ordinary])];
    const inventories = policy.routing.HISTORICAL_EVIDENCE_MANIFEST.sourcePins
      .filter(
        (pin) =>
          pin.verifyInventorySpecPathsFrom && pin.families.some((id) => selected.includes(id)),
      )
      .map((pin) => {
        const path = pin.verifyInventorySpecPathsFrom;
        return {
          group: pin.id,
          path,
          policyBlob: policy.entries.get(path)?.id ?? null,
          headBlob: entries.get(path)?.id ?? null,
        };
      });
    const expand = (reader) => policy.pins.expectedSourcePins(head, selected, cwd, reader);
    const trusted = expand((path) => readBlob(installation, policy.entries, path));
    let candidate = [],
      inventoryError = null;
    try {
      candidate = expand((path) => readBlob(cwd, entries, path));
    } catch (e) {
      inventoryError = message(e);
    }
    // An inspected inventory can name additional operands. It cannot remove a trusted operand.
    const additional = new Map(candidate.map((pin) => [pin.id, pin.verifyPaths]));
    const expected = trusted.map((pin) => ({
      ...pin,
      verifyPaths: [...new Set([...pin.verifyPaths, ...(additional.get(pin.id) ?? [])])],
    }));
    const requests = expected.flatMap((pin) => [
      pin.sha,
      pin.sha + "^{tree}",
      ...pin.verifyPaths.map((p) => pin.sha + ":" + p),
    ]);
    if (requests.some((p) => /[\r\n\0]/.test(p))) throw Error("Unrepresentable source-pin path");
    const answers = requests.length ? oneBatch(cwd, requests) : [];
    let pos = 0;
    const groups = expected.map((pin) => {
      const available = answers[pos++].type === "commit",
        tree = answers[pos++];
      const operands = pin.verifyPaths.map((path) => {
        const object = answers[pos++];
        return { path, blob: object.type === "blob" ? object.id : null };
      });
      const missingPaths = operands.filter((x) => !x.blob).map((x) => x.path);
      return {
        id: pin.id,
        commit: pin.sha,
        retainedRef: pin.retainedRef,
        pathCount: pin.verifyPaths.length,
        tree: tree.type === "tree" ? tree.id : null,
        operands,
        availability:
          available && tree.type === "tree" && !missingPaths.length
            ? "present-locally"
            : "missing-locally",
        missingPaths,
      };
    });
    return {
      scope:
        "selected registry groups plus ordinary-CI families; union of trusted and inspected operands; local object presence only",
      operandScope: inventoryError
        ? "inspected inventory unavailable"
        : inventories.some((x) => x.policyBlob !== x.headBlob)
          ? "inventory differs; review required"
          : "inventories unchanged",
      inventories,
      inventoryError,
      groups,
      missingGroups: groups.filter((g) => g.availability === "missing-locally").map((g) => g.id),
    };
  } catch (e) {
    return {
      scope: "registry expansion incomplete",
      error: message(e),
      groups: null,
      missingGroups: null,
    };
  }
}
function oneBatch(cwd, requests) {
  const lines = git(
    cwd,
    ["cat-file", "--batch-check=%(objecttype) %(objectname)"],
    requests.join("\n") + "\n",
  )
    .toString()
    .trimEnd()
    .split("\n");
  if (lines.length !== requests.length) throw Error("Incomplete object availability response.");
  return lines.map((line) => {
    if (line.endsWith(" missing")) return { type: null, id: null };
    const [type, id] = line.split(" ");
    if (!SHA.test(id)) throw Error("Invalid object identity response.");
    return { type, id };
  });
}
function profiles(cwd, p, head, tree, fork, up, entries, prChanges, common) {
  const declared = {
    legacyWorkflow: p.release.WORKFLOWS,
    integrated: p.release.INTEGRATED_SOURCE_BLOBS,
    retrieval: p.release.RETRIEVAL_SOURCE_BLOBS,
    // Earlier release policies did not declare the RQ1-A build profile.
    rq1aBuild: p.release.RQ1A_BUILD_SOURCE_BLOBS ?? {},
    splitBuild: p.release.SPLIT_BUILD_SOURCE_BLOBS ?? {},
    reloadBudgetBuild: p.release.RELOAD_BUDGET_BUILD_SOURCE_BLOBS ?? {},
    rq1aReloadBudgetBuild: p.release.RQ1A_RELOAD_BUDGET_BUILD_SOURCE_BLOBS ?? {},
  };
  const paths = [...new Set(Object.values(declared).flatMap(Object.keys))].sort();
  const inputs = paths.map((path) => {
    const get = (map) => map.get(path)?.id ?? null;
    const policyBlob = get(p.entries),
      forkBlob = get(fork),
      upstreamBlob = get(up),
      headBlob = get(entries);
    const commonBlob = common ? get(common) : undefined;
    const parentDelta =
      forkBlob !== upstreamBlob || (common !== null && commonBlob !== upstreamBlob);
    const operands = {};
    for (const [name, values] of Object.entries(declared)) {
      if (values[path]) operands[name] = values[path];
    }
    if (path === ".github/workflows/pages.yml")
      Object.assign(operands, {
        integratedPages: p.release.INTEGRATED_PAGES_BLOB,
        retrievalPages: p.release.RETRIEVAL_PAGES_BLOB,
      });
    if (path === p.release.SEEDED_NAVIGATION_SPEC)
      operands.splitSeeded = p.release.SPLIT_SEEDED_NAVIGATION_BLOB;
    if (path === p.release.PAGES_ARTIFACT_SPEC && p.release.RELOAD_BUDGET_BLOB)
      operands.reloadBudget = p.release.RELOAD_BUDGET_BLOB;
    return {
      path,
      policyBlob,
      forkBlob,
      upstreamBlob,
      headBlob,
      commonBlob,
      declaredSourceEraOperands: operands,
      changedInPr: prChanges.has(path),
      inherited: parentDelta && upstreamBlob !== policyBlob && headBlob === upstreamBlob,
      differentFromPolicyTree: headBlob !== policyBlob,
    };
  });
  const mirrorPath = ".github/workflows/mirror-shift-qualification.yml",
    workflow = entries.get(mirrorPath)?.id;
  let mirror;
  try {
    p.mirror.verifyBrowserSource({ source: head, tree }, workflow, {
      cwd,
      runCommand: (bin, args) => {
        if (bin !== "git" || args[0] !== "rev-parse" || args[1] !== "--verify" || args.length !== 3)
          throw Error("Unsupported source lookup.");
        const id = one(cwd, ...args);
        // Verify availability as well as tree-entry identity in a partial clone.
        if (
          !SHA.test(id) ||
          one(cwd, "cat-file", "-t", id) !== (args[2].endsWith("^{tree}") ? "tree" : "blob")
        )
          throw Error("Mirror source operand unavailable: " + args[2]);
        return id;
      },
    });
    mirror = { sourceBytes: "reviewed-inputs-match", variant: p.mirror.browserProfile(workflow) };
  } catch (e) {
    mirror = { sourceBytes: "review-required-or-unavailable", reason: message(e) };
  }
  return {
    inputs,
    mirror,
    notEvaluated: [
      "Mirror browser execution, run evidence and cumulative lane coverage",
      "Historical source-era compatibility predicates and release candidate eligibility",
      "Nonregistry historical source availability (including ordinary A1/A2), remote recoverability, native/browser evidence, retention, approval and deployment",
    ],
    interpretation:
      "Input rows compare Git blob identities to the policy tree, not to every accepted historical operand. A difference is not a release rejection.",
  };
}
function message(e) {
  return String(e.message).split("\n")[0];
}
async function inspect(r, opts, cwd) {
  const { base, head, policy, upstream, merge } = opts;
  Object.assign(r, { base, head, policy });
  for (const id of [base, head, upstream, merge].filter(Boolean)) commit(cwd, id);
  if (one(cwd, "rev-parse", "--is-shallow-repository") !== "false")
    throw Error("Shallow repository: complete ancestry not established.");
  const bases = one(cwd, "merge-base", "--all", base, head).split("\n").filter(Boolean);
  if (bases.length !== 1) throw Error("Expected one merge-base; found " + bases.length);
  const fork = bases[0],
    parent = upstream ?? fork;
  if (!ancestor(cwd, fork, parent) || !ancestor(cwd, parent, head))
    throw Error("Attributed parent must be between the merge-base and head.");
  Object.assign(r, {
    mergeBase: fork,
    attributionParent: parent,
    tree: one(cwd, "rev-parse", head + "^{tree}"),
  });
  if (merge && one(cwd, "show", "-s", "--format=%P", merge) !== base + " " + head)
    throw Error("Provided merge does not have the exact base/head parents in order.");
  return withTrustedPolicy(policy, async (p) => {
    r.policyAnchor = p.anchor;
    const cache = new Map();
    const entries = (id) => {
      if (!cache.has(id)) cache.set(id, treeEntries(cwd, id));
      return cache.get(id);
    };
    const atHead = entries(head);
    const paths = diffPaths(cwd, fork, head, p.routing);
    const authored = parent === fork ? paths : diffPaths(cwd, parent, head, p.routing);
    r.paths = paths;
    r.changeAttribution = {
      parent,
      branchDelta: authored,
      priorStackDelta: parent === fork ? [] : diffPaths(cwd, fork, parent, p.routing),
    };
    r.historical = classify(cwd, p, paths, atHead);
    r.ordinary = {
      requiredSteps: p.release.CI_STEPS,
      ownerSelection: p.selection.resolveOwnerSelection(paths, p.owners, (path) =>
        atHead.has(path),
      ),
      scope:
        "Required ordinary CI remains independent of this projection. No application checks executed.",
    };
    // Distinguish an older canonical parent from a stack that changed the bytes.
    // A separate inspected clone need not contain the trusted policy history.
    let common = null;
    try {
      const candidates = one(cwd, "merge-base", "--all", policy, parent).split("\n");
      if (candidates.length === 1 && SHA.test(candidates[0])) common = candidates[0];
    } catch {
      /* Missing/unrelated policy ancestry leaves this attribution unknown. */
    }
    r.changeAttribution.policyParentMergeBase = common;
    r.profiles = profiles(
      cwd,
      p,
      head,
      r.tree,
      entries(fork),
      entries(parent),
      atHead,
      new Set(authored),
      common ? entries(common) : null,
    );
    r.policyInputs = Object.entries(p.files).map(([path, trustedBlob]) => ({
      path,
      trustedBlob,
      headBlob: atHead.get(path)?.id ?? null,
    }));
    r.historicalSources = pinAvailability(cwd, p, head, atHead, r.historical.families);
    r.merge = merge
      ? {
          source: merge,
          tree: one(cwd, "rev-parse", merge + "^{tree}"),
          historical: classify(cwd, p, paths, entries(merge)),
          scope:
            "Supplied two-parent commit, PR paths with merge bytes. No hosted identity or execution authenticated.",
        }
      : {
          source: null,
          scope: "PR-head bytes only. Prospective merge tree and hosted run not inspected.",
        };
    r.comparison = "complete";
  });
}
function human(r) {
  const out = [
    "Advisory only · qualification UNASSESSED",
    "Local committed comparison: " + r.comparison,
  ];
  for (const k of ["base", "head", "mergeBase", "policy", "tree"])
    if (r[k]) out.push(k + " " + r[k]);
  if (r.error) out.push("Cannot complete comparison: " + r.error);
  if (r.comparison !== "complete") return out.join("\n");
  const list = (xs) => (xs.length ? xs.join(", ") : "(none)");
  out.push(
    "Historical routing: " + r.historical.routing,
    "Historical families: " + list(r.historical.families),
    "Unresolved historical ownership: " + list(r.historical.unresolved),
    "Historical routing notes: " + list(r.historical.reasons),
    "Unavailable audit inputs: " + list(r.historical.unavailableAuditInputs),
    "Ordinary CI required: " + list(r.ordinary.requiredSteps),
    "Unmapped local owner paths: " + list(r.ordinary.ownerSelection.unknownPaths),
    "Provisional local owner paths: " + list(r.ordinary.ownerSelection.provisionalPaths),
    "Historical source groups missing locally: " +
      (r.historicalSources.missingGroups ? list(r.historicalSources.missingGroups) : "unknown"),
    "Source availability scope: " +
      r.historicalSources.scope +
      (r.historicalSources.operandScope ? " (" + r.historicalSources.operandScope + ")" : "") +
      (r.historicalSources.error ? " (" + r.historicalSources.error + ")" : ""),
    "Mirror source bytes: " +
      r.profiles.mirror.sourceBytes +
      (r.profiles.mirror.reason ? " (" + r.profiles.mirror.reason + ")" : ""),
  );
  for (const x of r.profiles.inputs.filter((x) => x.differentFromPolicyTree || x.changedInPr))
    out.push(
      (x.changedInPr
        ? "PR path change"
        : x.inherited
          ? "Inherited stack change"
          : "Policy/parent difference") +
        " " +
        x.path +
        "  policy " +
        x.policyBlob +
        "  parent " +
        x.upstreamBlob +
        "  head " +
        x.headBlob,
    );
  out.push(
    "Outside this assessment: " + list(r.profiles.notEvaluated),
    r.merge.scope,
    "Use --json for per-path ownership, source operands and local availability.",
  );
  return out.join("\n");
}
const report = {
  schemaVersion: 1,
  advisory: true,
  qualification: "UNASSESSED",
  comparison: "incomplete",
};
try {
  await inspect(report, parse(process.argv.slice(2)), process.cwd());
} catch (e) {
  report.error = message(e);
  process.exitCode = 2;
}
console.log(process.argv.includes("--json") ? JSON.stringify(report, null, 2) : human(report));
