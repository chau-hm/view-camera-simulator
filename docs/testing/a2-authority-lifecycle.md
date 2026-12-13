# Versioned A2 qualification authority

Repository maintainers enroll reviewed sources through the Actions repository variable `A2_AUTHORITY_REGISTRY`. The source must be an exact commit on fetched canonical main. Keep an independently approved record of each registry update. Preserve the association of a profile ID with its original source. The source identifies immutable Git objects for the workflow, the evidence contract, and all required authority inputs.

## Enroll and rotate

For a future successor, preserve the complete existing registry and append an
independently reviewed entry with the following shape. Replace every placeholder
with values from the actual canonical source and the approved transition window.
The example is an entry, not a complete registry; do not reuse an existing ID.

```json
{
  "profileId": "<new-reviewed-profile-id>",
  "source": "<full canonical enrollment commit SHA>",
  "startsAt": "<UTC ISO 8601 issuance start>",
  "status": "active",
  "comparisonPolicy": {
    "schemaVersion": 1,
    "comparatorVersion": "git-ls-tree-v1",
    "policyId": "a2-as2-v1",
    "descriptorSha256": "<SHA-256 of enrolled descriptor bytes>",
    "resolverBlob": "<Git blob ID of enrolled resolver>"
  }
}
```

After independent review and canonical integration, an authorized maintainer installs the registry.

```sh
gh variable set A2_AUTHORITY_REGISTRY --repo chau-hm/view-camera-simulator < reviewed-registry.json
```

The canonical main workflow checks out the active enrollment by commit and compares its authority inputs with the actual dispatch commit. It records the profile ID, enrollment source, dispatch SHA, execution SHA, and workflow blob. Candidate commit, tree, parents and dependency digest are separate receipt fields. New main commits with identical authority inputs can issue through the same enrollment. The active version must match at both the capture and the assessment job. A rotation while a run is in progress can require a new dispatch.

Rotation enrolls a new source and distinct profile ID, points `activeSource` at that source, and marks the previous profile `retired` with an exclusive UTC `endsAt`. Preserve previous registry entries to support verification. A receipt from a retired version must fall within its issuance window and satisfy its original source, scope, evidence and retention rules. Marking a version `revoked` blocks all its evidence. A compromised active version should be revoked immediately, including when no replacement is ready. An empty or invalid registry blocks qualification until an active version is available.

## Authority inputs

`scripts/ground-glass-a2/authority-profile.mjs` compares Git object names, file modes, paths and tree entries. It covers the A1/A2 capture, replay, classifier, assessment and admission modules, source-fetch and Mirror Shift dependencies, extraction, optical specifications, test fixtures, render-quality helpers, frame/orientation checks, package manifest and lock, and browser/build configuration. The closure also checks optional local config, package resolution boundaries and alternative config files when present. The workflow pins GitHub Actions to commit SHAs and selects Node 24.3.0 and Ubuntu 24.04. GitHub runner images and browser/GPU execution remain external runtime inputs, observed by the capture.

Candidate application and shader bytes are measured inputs to C2/C3. The independent assessment job reads candidate source data from its separate checkout and executes the enrolled tooling. The capture runner executes the selected candidate and cannot establish isolation from malicious application code sharing its filesystem. The canonical workflow and independent admission check are both necessary. The reusable verifier obtains enrollment only from a repository-controlled registry and checks dispatch ancestry and exact authority object equality, including for previously issued receipts.

An authority-affecting change requires a separately reviewed enrollment. No enrollment change is necessary for unrelated application work that leaves these inputs identical. Release and PR gates should select the exact candidate and rerun admission after a receipt is produced. See the bootstrap runbook for the integration order.

## Source-bound comparison policy

The trusted registry selects the original policy using the complete profile ID
and enrollment source, not the receipt's preferred comparator. The three
existing pairs are fixed:

| Profile | Enrollment source | Comparator policy | Resolver blob |
| --- | --- | --- | --- |
| `a2-v1` | `51a72616fd02038e919beb5d4ee91b95781d0fe7` | `a2-legacy-v1` | `4eec7ba86fc8ebe54dc8717655fcb389429edec0` |
| `a2-v2` | `08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a` | `a2-legacy-v1` | `4eec7ba86fc8ebe54dc8717655fcb389429edec0` |
| `a2-v3` | `d7e1a29660792ce00fd158d284da249365df6512` | `a2-qsp1-v1` | `6378f6e92eece2158679885bc3cfb224b0be8c27` |

Both policies use the reviewed `git-ls-tree-v1` comparison: the exact
NUL-delimited Git tree entries, including modes, types, paths, object IDs and
optional-file absence, must match the enrollment. V1/v2 retain their original
25 optional paths. V3 adds the optional `scripts/rq1a-source-profile.mjs` and
therefore binds its absence or exact presence. The resolver authenticates the
original resolver blob at each registered source. Mixed pairs and policy
metadata attached to a legacy pair fail closed.

For a future separately reviewed enrollment, the registry entry must add a
`comparisonPolicy` object with exactly `schemaVersion`, `comparatorVersion`,
`policyId`, `descriptorSha256`, and `resolverBlob`. The supported values are
schema `1`, comparator `git-ls-tree-v1`, and policy `a2-as2-v1`. The descriptor
is the canonical JSON file `scripts/ground-glass-a2/authority-policy.json` at
the enrolled source. Its SHA-256 is compared with `descriptorSha256`; the
regular Git blob of the enrolled resolver must match `resolverBlob`. These
identities are supplied by an independently reviewed registry entry after the
actual canonical source exists, avoiding a commit containing its own hash.

The immutable descriptor policy table currently admits only `a2-as2-v1`.
Each entry fixes the schema and field order, digest, comparator, inventory
counts, protected tree roots and validation function. The enrolled Git blob
supplies the frozen arrays. Its digest binds every path and its order. The
descriptor and resolver are covered by the required A2 subtree. Add a new
reviewed entry for a changed inventory or validation rule and version any
changed comparator separately. Keep all earlier entries and implementations.
An active successor cannot change which rules apply to a retired authority.

Before first enrollment, AS2-v1 gained a completeness check. After comparing
listings, the verifier traverses all four protected trees, rejects symlinks and
gitlinks, and reads each distinct protected blob and tree via Git's binary
batch protocol. It recomputes each Git object ID from its type, size and
content. This includes present optional files, nested trees, workflow,
resolver and descriptor. The descriptor also has its own SHA-256 check.
The v1/v2/v3 comparison rules remain unchanged.

Missing objects, traversal failures, malformed or incomplete responses,
unsupported policy bindings and mismatched bytes block resolution. The
verifier disables lazy fetching. Restore the complete authenticated Git
history explicitly before retrying. A batch exceeding 8 MiB or a Git call
exceeding 10 seconds also blocks descriptor-based resolution. Review any
limit change before enrollment. Never switch to another policy to recover
from an unavailable object.

See the [AS2 review correction](a2-authority-scope/07-source-bound-policy-versioning.md#independent-review-corrections)
for exact proposed identities, coexistence and synthetic admission evidence.
Enrollment still requires a separately reviewed registry entry. No policy
comes from a working tree, candidate or receipt.

Retirement, revocation, original upload time, half-open issuance windows,
artifact expiry and all admission checks still apply. The receipt's claimed
profile ID is only a lookup input. Its existing authority identity and schema
remain unchanged. Source-bound comparison freezes Contract A; it does not
version future optical evaluators or candidate dependency policy and does not
establish current C3 evidence.

Before integrating an authority-affecting change, coordinate a drained
issuance window. Independently review the actual canonical squash, descriptor,
resolver blob and complete closure, then separately authorize a distinct
successor registration. Preserve all prior entries and windows, use one shared
exclusive/inclusive UTC boundary, read the registry back and verify dispatch
before resuming. If the write is ambiguous, read back before any further
operation; keep issuance paused on an unexpected state and obtain a separate
reviewed correction. Do not reuse IDs or rewrite historical windows.
