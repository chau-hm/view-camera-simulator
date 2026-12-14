# Release cutover rehearsal and retirement inventory

**Blocked for activation.** [The single workflow](SINGLE_RELEASE.md) is inert. The production fallback uses its existing dispatch and environment controls. Activation requires a separate owner decision.

## Evidence and cutover checklist

| Gate | Status | Scope and next evidence |
|---|---|---|
| Exact selection, review packet | MERGED | #436 landed as 3278e90d. Recheck candidate qualification at release time. |
| Canonical integration | DEFERRED | #437 includes main `afc4c06b`; main advanced to `40cf78d3` with #418 historical-routing and source-era ownership changes. Reconcile after the isolated lifecycle and metadata decision. |
| Single graph and corrections | PENDING_REVIEW | Review #437 against main, then the two-file cutover increment against #437. |
| Recovery procedure | PASS_LOCAL | [Request, failure classes and stop conditions](SINGLE_RELEASE.md#reconciliation-and-rollback) documented. |
| Recovery implementation | PASS_LOCAL | Actual retained-request consumer, operation, job steps, live-byte fixture, ambiguous recording and post-approval recheck. Unknown outcomes block. |
| Recovery and cancellation on hosted GitHub | PARTIAL | Qualification and retention reuse after cancellation passed. Actual owner rejection prevented publication. Recording failure and explicit incident recovery remain NOT_RUN. |
| Authenticated pre-execution rejection | PASS_READ_ONLY / PENDING_REVIEW | The rejected job had no runner or steps; the corrected reader authenticated the rejection and traversed to C using actual read-only evidence. Live admission and subsequent publication remain NOT_RUN. |
| Durable association writer | PASS_HOSTED | Isolated A, B, retained A rollback and C recorded their own binding after live Pages success and public sampling. |
| Durable association reader | PASS_READ_ONLY | A, B, original A rollback and C authenticate from exact historical evidence. C parent remains cancelled; actual live admission after the correction is NOT_RUN. |
| Binding visibility after completion | PASS_READ_ONLY | A kept binding 24650633861 and success 24650635644 after becoming inactive. Missing evidence still blocks. |
| Authentic previous deployment and eligible successor | PASS_LOCAL | Authenticate A's source, retention, bytes and recorded deployment. A revoked A can be observed and replaced by eligible B. Selecting A or revoking B before publication blocks the writer. |
| Replacing a revoked deployment on GitHub | NOT_RUN | Once other C-eligible experiments finish, propose revoking current C, replacing it with eligible B and rejecting rollback to C. |
| Legacy reader closure | PASS_LOCAL | The scratch directory contains the retained reader, exact transport and source/run identity checks. It excludes current qualification code, the profile operand and legacy orchestration. |
| Original hosted evidence | PASS_READ_ONLY | Exact GETs for the deployment, legacy qualified archive and both Releases below. |
| Hosted workflow retirement | NOT_RUN | Disable, remove entry points, rename and delete only in the disposable repository, repeating the original lookups after each operation. |
| Retained rollback contract | PASS_HOSTED | The original A retained archive was republished after B without rebuilding, requalification or another Release. |
| Exact hosted publication and rollback | PASS_HOSTED | The protected A → B → retained A sequence passed with final association and public payload checks. |
| Known fallback and eligibility | PASS_READ_ONLY | 8439943337 / 48540496403 / 149131526948 at the verified snapshot. Refresh mutable state before use. |
| QSP load order | PASS_LOCAL | Subprocess controls exercise the actual qualification entry point, checked Release B boundary and protected imports. The retained reader also runs from the reduced scratch directory. |
| Authoritative CI and final A2 | A2_PENDING_FINAL_CANDIDATE | Inspect current-head checks for [#437](https://github.com/chau-hm/view-camera-simulator/pull/437/checks) and [#438](https://github.com/chau-hm/view-camera-simulator/pull/438/checks). Final exact-candidate A2 is deliberately deferred until the source and isolated lifecycle stabilize; no qualification gate is waived. |
| Isolated target setup | PASS_HOSTED | The R1 fixture uses assigned repository and environment IDs. Preserve the registered paths. |
| Isolated publication | PARTIAL | SEED and A/B/A passed. C completed under a cancelled parent and is now the authenticated current predecessor. Both switches remain off; lifecycle and retirement work remains. |
| Metadata lifetime and trust | CONDITIONAL | Long-idle recovery remains undecided. Current paths block missing bindings or execution evidence. Before cutover, obtain owner acceptance of this limit or a separately reviewed recovery procedure. [Evidence matrix](ISOLATED-HOSTED-REHEARSAL.md). |
| Single-writer cutover and fallback retirement | BLOCKED | Requires independent review, successful hosted matrix, verified fallback, drained writers and explicit owner authorization. |

Until the [workflow identity retirement experiment](ISOLATED-HOSTED-REHEARSAL.md) proves otherwise, preserve original workflow identities at their original paths, disabled, and keep authenticated historical lookups. Never leave a second usable production writer. An inert identity file is a historical dependency and yields no claim of active orchestration savings.


## Repeat the read-only snapshot

From a clean full checkout with the research and implementation commits available, fetch origin and run `node src/tests/release/cutover.mjs`. The offline check counts the original and canonical baselines, verifies that the feature contains current main, and compares the active fallback files with main. It loads the committed reader modules from a temporary subset, then exercises the real association and rollback consumers. Git history supplies source and tree identities. The script removes the temporary files after each run. It intentionally remains blocked while current main `40cf78d3` is not integrated; a separate count-only inventory does not replace this gate.

The subset contains the run identity helper, transport verifier, archive extractor, retained readers, public sample helper, package identity and invalidation data. New qualification additionally requires the reviewed issuer, preflight and source-era policy, including `rq1a-source-profile.mjs`. These modules stay on the qualification path. The historical archive retains source-policy references and verified qualification bytes. Authentication reads Git objects for those source-era references.

`node src/tests/release/cutover.mjs --read-github` additionally uses authenticated GETs against pinned legacy records. No workflow dispatch or release mutations. The original 10 MB qualification ZIP has a three-minute read budget in this diagnostic. The production reader is unchanged. The diagnostic reads the latest Pages environment deployment independently of the fixed historical examples. It checks before and after the snapshot, and stops on drift, expiry or missing evidence. Re-audit inputs independently before replacing any example. Never use this snapshot as a latest selector.

| Checked object | Exact identity |
|---|---|
| Deployed application | `99f17a7e267a35be0d044086c5618606855f449a` · Release 474023611 · archive 851307374 · descriptor 851307377 |
| Workflow source, also subsequently retained | `e582eb023498b9bdc4b9cf396d1a2f572cdd2774` · Release 476687673 · archive 860441198 · descriptor 860441197 |
| Original qualified archive | `ffa46525125531cdb60de98073326e258aa80bc0` · issuer 48809146466/1 · artifact 16537704792 |

The three sources share payload SHA-256 `d263b03c92a13049544e00dd5a4d3e296528a04da985bf9465e3c52154c56a52`. Identical bytes cannot identify the deployed source. The fallback check joins the successful environment status URL to the canonical job, prior successful publication and verified tag and descriptor. Original Actions ZIP availability is unnecessary for retained reads. Execution metadata remains necessary. A local projection cannot predict whether GitHub still resolves workflow IDs after deletion.

## What can retire

| Current files or contracts | Dependency and disposition after proof |
|---|---|
| `deploy-production.yml`, `scripts/deploy-production.mjs`, `scripts/deploy-qualified-inventory.mjs` | Quiesce and replace the manual parent. Retire the only caller of global inventory, ranking, child dispatch, budgets, polling and child retries together. Remove orchestration-only assertions from deployProduction and deployQualifiedInventory after porting stale-state and ambiguous-outcome checks. |
| `qualified-artifact.yml` and `retained-release.yml` | Transfer issuance, retention, packaging and deployment to the single graph. Keep workflow paths and historical metadata queryability. Test disabled, renamed and deleted workflow lookups in isolation before removing executable routes. If a lookup fails, keep a non-executing identity at the required path or defer retirement. |
| `scripts/release-candidate.mjs` | Parent imports it and release-artifact-qualify checks its presence. Historical manifest, source execution, releaseCandidate and output tests, README and CI_COMMANDS reference it. Retire the request generator, search and stale operator instructions only with compatible diagnostics and a reviewed orchestration-path update. Never edit historical fixtures to simulate parity. |
| `qualified-artifact-issuer`, `qualified-artifact-verify`, `retained-release`, `retained-release-workflow` | Keep original run, step and archive readers, invalidations, current environment, previous-outcome and recovery checks. After handover remove legacy list/CLI branches, cross-workflow waits and duplicate stage transfer/restore code. Preserve visibility checks on current uploads. |
| Main producer, preflight, source profiles, historical and Mirror proofs, retained archive, tar and public checks | Keep. Maintain the independent producer logs, pinned pilot and D1 inputs, original A1/A2 evidence, source-era routing, test fixtures and local diagnostic commands. Retain the canonical QSP1 profile, reviewed transport pin and guarded qualification imports. |

## Historical success after replacement

After B replaced A, Pages returned `purging_cdn` and later an empty status for A. The original reader rejected A despite the preserved association. The trusted writer required live `succeed` before recording the binding. Authenticate the original operation from the log and recorded evidence without polling its mutable state again. An empty or transitional state cannot authorize a live recording or resolve an incident. Lost logs, workflow metadata, approvals, bindings or assets still block. Review the writer invariant before any activation.

The isolated A → B → retained A sequence has passed, as have cancellation-aware qualification and retention reuse. A later accidentally approved C publication completed its protected deployment and binding while its parent ended cancelled. The corrected reader authenticates deployment 8511801686 as C, using complete attempt-one job and step evidence; the parent remains cancelled. C and A have identical public payload bytes but distinct source, Release and descriptor identities. C is the current authenticated predecessor. A real post-correction admission was not dispatched; the current-predecessor conclusion is a read-only inventory and association check.

The owner actually rejected the intended B request; its protected job received no runner and no steps, and public C remained unchanged. The focused reader requires a trusted writer graph, exact owner rejection, complete job and deployment histories, unassigned runner and consistent timestamps before treating that record as non-executed. Real read-only traversal then authenticated C; no live admission was dispatched. Its conservative single-workflow inventory check blocks a potentially truncated 100-entry list, ambiguous equal-second deployments or invalid ordering.

The one-line recording-failure patch was independently accepted but remains unexecuted. Before eventual recovery, independently verify the real Pages operation is `succeed`, since that injected exit skips the recorder's own status check. Incident recovery, actual revocation replacement and historical retirement remain unexecuted. Finish all C-eligible experiments before revoking current C, replacing it with eligible B and rejecting rollback to C. Fresh protected publications require the owner's individual approval and a separately authorized hosted resumption. Missing binding, approval, log, workflow identity or archive still blocks; no metadata-independent replacement is implied.

## Comparable size and cost

The ledger counts complete physical files (including blanks) and the 42-line Main producer block. Shared policy, tests, documentation and the 570-line promotion surface are outside it. The new transport helper and the run-identity module are counted in full. The 12-line shared RQ1-A profile is a qualification operand.

| Scope | Files / physical LOC | Dedicated workflows | Child dispatches / polling | REST cold / retained | Payload transfers cold / retained |
|---|---|---|---|---|---|
| Original implementation baseline | 28 / 4,297 | 3 | 2 / yes | 105 / 41 | 19 + variable / 8 |
| Current canonical legacy path at `40cf78d3`, including #429 A2 caller | 30 / 4,522 | 3 | 2 / yes | 105 / 41 | 19 + variable / 8 |
| Previous review-fix stack on original baseline | 30 / 4,996 | 3 active + 1 disabled | Existing production path | Previously projected 105 / 76 | Previously projected 14 / 8 |
| Dormant stack before final main integration | 33 / 5,457 | 3 active + 1 disabled | Existing production path | Existing production path | Existing production path |
| Projected single workflow before final main integration | 28 / 4,359 | 1 | 0 / none | Prior model 103 / 74 | 14 / 8 |
| Later removal of candidate CLI, if approved | 27 / 4,095 | 1 | 0 / none | Same prior model | Same |

**Projection assumptions.** Counts are separate source snapshots: current main includes #418 while the dormant feature has not integrated it. They do not prove latest-main compatibility. The comparison includes the 88-line A2 caller added by #429; shared A2 authority and evidence machinery remains outside this release-specific count. The five proposed retirements total 1,098 lines. The CLI accounts for a further 264 lines. A required inert workflow identity would add its actual files and lines at cutover. Until the metadata experiment succeeds, all five legacy paths remain in the production ledger.

**Modeled costs.** Counts describe one previous deployment, distinct prior and target Releases, four illustrative Mirror reads and zero retries. They exclude Git operations, public HTTP samples and service-internal requests. Each normal successful-parent single-workflow association costs 13 repository REST reads at admission and again after approval. A cancelled-parent predecessor adds one attempt-specific jobs-inventory read at each of those boundaries; the rollback prior check already reads that inventory. The pre-#429 cold model is 103 reads and 14 transfers; A2 authority and receipt reads are additional and have not been bounded in this projection. A retained path uses the previous model of 74 reads and 8 transfers when the predecessor parent succeeded. A cancelled-parent predecessor adds one attempt-inventory read at admission and another at protected revalidation (76 reads in that model). Reusing an already authenticated target Release within each check saves 16 reads and two downloads when it is the same Release as the predecessor. The two operator actions are dispatch and protected approval. At cold qualification the Release B gate makes one Git `ls-remote` read of main, as in the preceding draft. Compared with canonical QSP1, the single issuer checks three additional paths, each with four local Git operations (canonical blob, tracked blob, diff and unfiltered file hash). Retained publication omits this first-issue gate. The existing job entry and protected publication checks also read remote main. These Git operations are outside the REST estimate. Historical revocation classification uses the same authenticated descriptor and archive.

**Incident and rejection costs.** A retained replacement following a failed recording, with no stored binding and a three-file public observation, was modeled at 73 REST calls and seven payload transfers under the earlier assumptions; it retains live outcome reads and is not a completed-publication exception. For one authenticated rejected record, after the existing status/job/attempt/workflow reads the new exceptional path adds five REST GETs (latest run, repository, environment, approvals and attempt jobs) and one local Git blob lookup. Successful predecessor paths add no rejection-specific REST requests; all single-workflow paths now check the fetched deployment list in memory. A cancelled-parent predecessor adds its separate attempt-inventory reads. These are operation models, exclude the additional #429 A2 authority/receipt cost, and do not establish a measured runtime reduction.

## Handover and recovery

1. Review the stack in order. After each merge reconcile bases with actual history, review incremental and cumulative changes, rerun affected checks and authenticate the resulting Main artifact. Do not force-update branches.
2. Before any real switch, exercise isolated deployment, rejection, timeout, retention conflict, changed prior deployment, missing metadata, post-submit failure, failed recording and retained rollback. Verify permission limits and log/status durability. Do not use production credentials for this.
3. With explicit authorization, freeze new dispatches, drain the queue, recheck the known fallback and current public sample, then retire old writer entry points and enable the single route in one reviewed transition. Confirm the production-push path remains excluded by environment policy. Do not rely on queue order or the shared switch alone. Stop on overlap.
4. A first production publication requires separate authorization. Capture the exact approved package and predecessor. Inspect the final job, Pages operation, status binding, descriptor and sampled public bytes. Only then complete deferred deletion and recheck historical readers. If reverting the route, disable and drain the new writer before restoring the old one. A route change alone does not restore content.
5. Before submission, an expired package or changed intent requires a fresh selection and approval. A tag collision, incomplete draft or lost write response requires direct inspection of tag target, binding, Release ID, assets and originating execution. Reuse only an authenticated completed retention. Never overwrite, retry blindly or reconstruct revoked bytes.
6. After possible submission, freeze publication. Preserve the deployment/status IDs, run/attempt/job, approval, exact step log, operation status and asset hashes. Compare public index and sampled assets against the verified archive. Treat missing proof, a timeout or a recording failure as unknown even if the job failed. Use the reviewed optional recovery input for an exactly identified terminal incident. An unknown operation or missing required evidence remains blocked. A fresh request remains blocked until the previous state is established. Require a newly approved rollback to a verified prior deployment. No automatic rollback or generic success override.

Production branch retirement is a separate owner decision. Preserve `origin/production`, both promote commands, promote-production.mjs, the pages.yml production job, historical-production-release, historical-qualification-ci-gate and incident regression readers. First migrate every historical comparison and operator dependency, prove alternative release and recovery evidence, audit environment policy and obtain separate branch authorization.
