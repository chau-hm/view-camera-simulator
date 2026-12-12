# AS2 — source-bound A2 authority comparison

## Boundary and reviewed epochs

AS2 selects the dispatch comparator from the trusted registry's exact profile ID
and canonical enrollment source. It retains the existing authority identity
object and schema-v2 receipt/admission checks. Current retirement, revocation,
half-open windows, authenticated receipt-upload time, artifact expiry and C3
assessment are separate checks. Candidate data and receipts cannot authorize a
comparator. This change versions Contract A only.

AS2 began at canonical QSP1 squash
`d7e1a29660792ce00fd158d284da249365df6512`, tree
`56dcb7423585d0cfd403290c2897ee06c3b81eaa`. Canonical main subsequently
advanced to `3278e90d94a4f8e8415c05a3ee0be0f966faa57f` (PR #436), tree
`abbec3ab6af315d8e1439d61cc479562e9d7e20c`; it was integrated into the feature
branch without conflicts. Its release-selection tests and README do not change
the authority resolver or active v3 dispatch closure. The enrolled bindings are:

| Profile / source | Policy | Original resolver blob | Required / optional paths |
| --- | --- | --- | --- |
| `a2-v1` / `51a72616fd02038e919beb5d4ee91b95781d0fe7` | `a2-legacy-v1` | `4eec7ba86fc8ebe54dc8717655fcb389429edec0` | 21 / 25 |
| `a2-v2` / `08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a` | `a2-legacy-v1` | `4eec7ba86fc8ebe54dc8717655fcb389429edec0` | 21 / 25 |
| `a2-v3` / `d7e1a29660792ce00fd158d284da249365df6512` | `a2-qsp1-v1` | `6378f6e92eece2158679885bc3cfb224b0be8c27` | 21 / 26 |

The read-only registry preflight matched SHA-256
`e2087f60db4f0fb09ecb5f2b5d013b811c1370731976cc3d16c11a36c1696ec8`:
v1 was retired at `2026-12-10T15:36:07.967Z`, v2 was retired at
`2026-12-12T02:34:10.864Z`, and v3 was active from that same boundary. These
are observed history, not permission to mutate the registry. The v3 workflow
blob is `e4e509d4291a285ae4d30a6c762f9110593e9533`; its enrolled closure
SHA-256 is `69dfba899d4fa766f8c05bba34780f2b67341ccf9e37cc7b9b98ddce57c50454`.

All use `git-ls-tree-v1`. V3 adds optional presence and exact blob binding for
`scripts/rq1a-source-profile.mjs` (reviewed blob
`b4b28d322afab7b556445ae768cdc9a30112fe0e`). Earlier policies do not acquire
that path retroactively. The original resolver Git objects and their actual
arrays were independently read from all three enrollment sources.

## Prospective successor contract

The single supported successor policy is `a2-as2-v1`, schema `1`, comparator
`git-ls-tree-v1`. Its canonical UTF-8 JSON descriptor lives at
`scripts/ground-glass-a2/authority-policy.json` in the enrolled Git commit.
The exact reviewed descriptor SHA-256 is
`e8f66c4dd1d02e05307deebe176c88e589a30f3be502fb21a266d3c7875437d1`.
The verifier pins this policy ID to that digest and uses the authenticated
descriptor's frozen arrays, independently of later current-inventory constants.
The separately named `git-ls-tree-v1` comparator retains its original behavior;
a later semantic change requires a new comparator version. The descriptor
declares the same 21 required and 26 optional operands as v3, in a fixed order.
The protected `scripts/ground-glass-a2` tree includes the descriptor
and selector. No existing required path or subtree is removed.

A future registry entry must contain exactly this binding object, with the two
identities obtained from its independently reviewed canonical source:

```json
{
  "schemaVersion": 1,
  "comparatorVersion": "git-ls-tree-v1",
  "policyId": "a2-as2-v1",
  "descriptorSha256": "<64 lowercase hexadecimal SHA-256 of descriptor bytes>",
  "resolverBlob": "<40 lowercase hexadecimal Git blob of enrolled resolver>"
}
```

The descriptor must be a regular `100644` Git blob at the fixed path, with
canonical JSON, exactly the supported fields and operands, and the registered
byte digest. The resolver blob must also be a regular file, match the registry,
and not be an old legacy resolver. Future required directory operands must be
Git trees, required or present optional files must be regular blobs, and the
four protected trees cannot contain symlinks or gitlinks that escape the bound
closure. This source validation does not alter legacy comparison semantics. The
source must be canonical and ancestral to dispatch; dispatch must be ancestral
to fetched main. Unknown pairs, absent
bindings, unsupported versions, duplicate or extra fields and inputs, changed
modes, wrong digests, and missing objects fail closed. No environment variable,
candidate file, receipt field or dynamically executed descriptor chooses a
policy. A later supported inventory needs a reviewed verifier and enrollment;
it must extend the policy-ID-to-digest mapping while preserving the AS2-v1 pin
and its comparator, rather than replacing them. This implementation does not
authorize a narrower policy. Missing or invalid
Git history now receives `a2-authority-canonical-history-unverified` instead
of leaking a native Git command error; the trust decision remains rejection.
Ambiguous registry JSON and conflicting policy fields are also rejected.

The descriptor is registered as shared qualification infrastructure in
manifest `708c150573968ee52db7cf44ba203f2603a999eb`. Its exact predecessor is
QSP1 manifest `c7b216ebcba56bf4ac75d24fa8b24c6f6c1a7e3f`; the prior QSP1 to
CIQ edge `fab6acb1750115e8c6b795948d5c5b36786687a6` is retained. Reformatting,
substitution or unknown ownership is not a compatible transition.

## Initial evidence and limitations

A fresh local replay of the authenticated retained archive
`fb5a82c01abd6d7115165211732d2a9eeaf020d0325537bdeba49c179f2b1758`
returned `A2_IMMUTABLE_HISTORICAL_REPLAY_PASS` at source
`7d781fc9592dc976c7c6185ca4228167abfda0f4`: 194 inputs, three manifests,
original Reset `QUALIFIED` and tilted aggregate accepted. No new capture or
operational receipt was issued. The live workflow inventory contained no
successful v1, v2 or v3 receipt.

The focused authority suite executes the three original resolver blobs as
separate Node modules extracted from their actual enrollment commits. It compares
original and AS2 decisions for each epoch, including unchanged descendants,
protected and optional changes, required removal, mode and type substitution,
origin and ancestry failures, and issuance windows. On the same controlled
dispatch, original v1/v2 accept an RQ1-A helper change that original v3 rejects;
the source-bound selector rejects the deliberately mixed profile/source pairs.
Separate descendants of the actual v1/v2 sources confirm the selector retains
their valid helper-addition behavior. A separate, test-only future resolver and
narrowed descriptor show why an excluded dependency can be accepted by the
synthetic future policy while the original v3 comparator rejects it; production
rejects the synthetic policy ID. Root and nested symlinks with changed outside
targets are rejected at successor enrollment.

The hosted-admission suite exercises the real selector and the unchanged
schema-v2 wire identity against synthetic API and artifact fixtures, including
all three epochs, retirement, revocation, expiry, mixed identities and failed
capture or assessment. The integrated focused run passed 312 tests in 13 files;
qualification-impact's frozen-source suite passed 13 tests. The first full
Affected run exposed a five-second timeout in a grouped Git parity fixture; the
same controls were split by epoch with bounded per-test timeouts before the
focused rerun. The first hosted head also timed out in three admission fixtures
that checked out complete disposable trees. Those fixtures now build exact Git
objects without checkout and retain bounded per-test timeouts; their assertions
and real resolver calls are unchanged. Lint, typecheck and production build
passed locally. Exact-source prospective successor and current-head
hosted evidence are recorded in the PR implementation handoff. A synthetic
admission fixture is not hosted evidence.
An AS2 canonical squash changes the protected A2 tree, so current v3 cannot
issue from the incompatible future main until a separately approved successor
is enrolled. The exact profile ID, canonical source, cutoff, descriptor digest,
resolver blob and complete closure require review after an authorized merge.
Versioning does not itself reduce the number of rotations.

## Independent workstreams

PR #429 has a materially older hosted verifier and conflicts with current
canonical A2 and release paths. Its reconciliation must retain this selector,
trusted registry, schema-v2 three-artifact admission, authenticated upload
completion time, independent assessment and Release B import boundary. Do not
substitute its older authority-SHA admission path. #436 is now canonical and
adds release-selection tests and documentation. #437 remains separate and
changes transitive release consumers; #438 remains a stacked descendant and
requires parent reconciliation with the current #437 and canonical histories.
No release workflow change or #429 enforcement is part of AS2.

AS2 does not address RQ1-A package bridging, research archive/checksum
classification, candidate/tooling filesystem separation, optical calibration,
or downstream #422/#425/#426 reconciliation. C2 applicability and fresh C3
admission remain independent. No live registry update, rotation, hosted A2
qualification, receipt, release or deployment is authorized by this PR.

## Independent review corrections

At reviewed head `6d6e76abe82600ed17962557c661cdb2a60d9cdc`, resolver
`f7c51296e93308267705459e485dd30bc22b1f85` used one successor pin. Its
proposed closure was
`1afb30d9e2df8cb6ed5f7bcd1335b80c9e0015c9661f5f3e3a73d87bac559e20`.
The initial narrowed-policy test replaced that pin. The tree listing
authenticated object names but could succeed without readable blob bodies.
This was a completeness gap. No forged operational receipt was observed.

### P2-01 — additive selection

The verifier now looks up an immutable entry by exact policy ID. Each entry
binds descriptor schema, ordered fields, digest, counts, comparator, frozen
tree roots and inventory validation. Production supports only `a2-as2-v1`
as a descriptor policy. Its schema, 21 required and 26 optional paths, and
`git-ls-tree-v1` are unchanged. A future change must preserve this entry
and add a separately reviewed policy or comparator as appropriate.

A disposable later verifier adds a 20-required-path policy beside AS2-v1.
A single five-epoch registry retains v1/v2/v3, retires the AS2-v1 fixture
and activates the test policy. The same verifier accepts earlier in-window
evidence and later dispatch, rejects retired issuance, revocation, mixed
bindings and the exclusive end time, and still rejects changes to the Mirror
Shift helper under AS2-v1. Fixed-source comparisons isolate that helper from
the descriptor and resolver changes between epochs. The later test policy
ignores the helper. Production rejects that policy.

### P2-02 — protected Git objects

AS2-v1 has never been enrolled. Its corrected pre-enrollment contract now
requires complete local objects. After listing equality, the verifier walks
the four selected roots with recursive tree entries, checks modes and types,
deduplicates OIDs and reads one `git cat-file --batch` response. It checks
the exact order, ID, type, size, binary framing and end of output, then
checks each object's Git SHA-1 over the typed header and raw body. The
descriptor remains independently pinned by SHA-256. Existing legacy epochs
retain their original listing comparator without this additional check.

Git has an 8 MiB output limit per call and a 10-second timeout for a
descriptor enrollment. Disabled replacement objects, grafts, lazy fetching
and transport protocols keep the operation local. Failures and oversized
responses reject. This checks only the selected closure. It does not audit
unrelated objects or guarantee later availability.

In a disposable repository disconnected from alternates, the controls
withheld a required blob, present optional helper, nested file, resolver,
protected root, nested tree, descriptor, workflow and shared blob in turn.
Parent listings stayed identical. Every removal rejected and restoration
recovered eligibility. Other controls cover body substitution, truncation,
extra records, inconsistent headers, symlinks, gitlinks and type changes.

### Corrected proposal and admission

| Proposed input | Identity |
| --- | --- |
| Resolver | `5a2b6e02a50df31d19ca837c72a0875645d63448` |
| Descriptor | `92e9ae831cdcc7c9f9b8973c9162364ef6addcbc` |
| Protected A2 subtree | `ffd3146f820a6a03ff81a5d4466f6686f6196de7` |
| Full listing SHA-256 | `c44df610defbf713967dd1860053e4ca12abd03a89d77805ed9af5bf6c2179fe` |

The local fixture on this protected tree covered 126 distinct blobs and
seven trees in a 2,263,605-byte batch. Five complete resolver calls took
163–180 ms each. These timings describe one local checkout. The registry,
descriptor digest, workflow, hosted verifier and AS2 manifest transition
remain as reviewed. The PR handoff records the final source and CI.

The hosted-admission regression uses the real selector with a synthetic
schema-v2 receipt and independent assessment across three artifacts. It
checks active and retired in-window admission, the authenticated upload
boundary, revocation, wrong policies and sources, missing protected bytes,
artifact integrity and assessment failure. These fixtures confer no C3
admission. Current main still resolves under v3. The corrected protected
tree requires a drained issuance window and independent review of the
actual canonical squash and successor binding before any enrollment.
