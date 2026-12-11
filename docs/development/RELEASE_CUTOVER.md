# Release cutover rehearsal and retirement inventory

**Blocked for activation.** [The single workflow](SINGLE_RELEASE.md) is inert. The production fallback still has its original dispatch and environment controls. A successful test or PR merge conveys no deployment permission.

## Evidence and cutover checklist

| Gate | Status | Scope and next evidence |
|---|---|---|
| Exact selection, review packet | PASS_LOCAL | #436 approved in the supplied independent review. GitHub merge and future main qualification remain separate. |
| Single graph and corrections | PENDING_REVIEW | Review #437 at its corrected head, then this incremental PR. |
| Recovery procedure | PASS_LOCAL | [Request, failure classes and stop conditions](SINGLE_RELEASE.md#reconciliation-and-rollback) documented. |
| Recovery implementation | PASS_LOCAL | Actual retained-request consumer, operation, job steps, live-byte fixture, ambiguous recording and post-approval recheck. Unknown outcomes block. |
| Recovery and cancellation on hosted GitHub | NOT_RUN | Exercise rejection, cancellation timing, partial writes, ambiguous Pages/status response and a newly approved recovery. |
| Durable association writer | PASS_LOCAL | Single status POST after sampling and exact read-back. |
| Durable association reader | PASS_LOCAL | Final job, approval, log/Pages outcome, unique earlier bot status and exact retained identity checked together. |
| Binding visibility after completion | NOT_RUN | Confirm platform final status, inactive history, permission and step-log visibility. Previous statuses age out after 90 days. |
| Legacy reader closure | PASS_LOCAL | Projected readers load and reject unresolved evidence without old parent, issuer workflow or discovery CLI. |
| Original hosted evidence | PASS_READ_ONLY | Exact GETs for the deployment, legacy qualified archive and both Releases below. |
| Hosted workflow retirement | NOT_RUN | Disable, remove entry points, rename and delete only in the disposable repository, repeating the original lookups after each operation. |
| Retained rollback contract | PASS_LOCAL | Exact single-workflow association and original legacy publication evidence. |
| Exact hosted publication and rollback | NOT_RUN | Distinguishable payloads A → B → A under fresh approvals. |
| Known fallback and eligibility | PASS_READ_ONLY | 8439943337 / 48540496403 / 149131526948 at the verified snapshot. Refresh mutable state before use. |
| Current CI, QSP and historical policy compatibility | PENDING_REVIEW | Reconcile base and #423, CI and candidate evidence after any merge. |
| Isolated setup, review and credentials | PENDING_AUTHORIZATION | [Disposable target, bootstrap and evidence matrix](ISOLATED-HOSTED-REHEARSAL.md). |
| Metadata lifetime and trust | CONDITIONAL | If required execution, status or archive proof disappears, stop. Owner must accept the supported retention window or commission a reviewed alternative. |
| Single-writer cutover and fallback retirement | BLOCKED | Requires independent review, successful hosted matrix, verified fallback, drained writers and explicit owner authorization. |

Until the [workflow identity retirement experiment](ISOLATED-HOSTED-REHEARSAL.md) proves otherwise, preserve original workflow identities at their original paths, disabled, and keep authenticated historical lookups. Never leave a second usable production writer. An inert identity file is a historical dependency and yields no claim of active orchestration savings.


## Repeat the read-only snapshot

From a clean full checkout with the research and implementation commits available, fetch origin and run `node src/tests/release/cutover.mjs`. The offline check recounts committed files and imports the replacement readers from a temporary subset without the legacy dispatchers or candidate CLI. It retains Git object access for provenance and removes its own scratch directory.

`node src/tests/release/cutover.mjs --read-github` additionally uses authenticated GETs against pinned legacy records. No workflow dispatch or release mutations. The original 10 MB qualification ZIP has a three-minute read budget in this diagnostic. The production reader is unchanged. These fixed examples deliberately stop on drift, expiry or missing metadata. Re-audit inputs independently before replacing any example. Never use this snapshot as a latest selector.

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
| Main producer, preflight, source profiles, historical and Mirror proofs, retained archive, tar and public checks | Keep. Maintain the independent producer logs, pinned pilot and D1 inputs, original A1/A2 evidence, source-era routing, test fixtures and local diagnostic commands. Reconcile QSP changes before altering any trusted blob. |

## Comparable size and cost

Physical LOC includes blanks, all helpers in the original ledger and lines 267–308 of pages.yml. Tests, documentation, shared policy and the separate 570-line promotion scope are excluded. The ledger in the rehearsal counts the new helper and disabled YAML in full.

| Scope | Files / physical LOC | Dedicated workflows | Cold children / polling | REST cold / retained | Payload transfers cold / retained | Operator actions |
|---|---|---|---|---|---|---|
| Live production, unchanged | 28 / 4,297 | 3 | 2 / yes | 105 / 41 | 19 + variable / 8 | 2 |
| Previous draft | 30 / 4,796 | 3 live + 1 disabled | Production unchanged | Previous projected 83 / 51 | 12 / 6 | 2 |
| Corrected draft | 30 / 4,996 | 3 live + 1 disabled | Production unchanged | No operational change | No operational change | 2 |
| Projected single graph | 25 / 3,904 | 1 | 0 / none | 105 / 76 | 14 / 8 | 2 |
| Projected without the candidate CLI | 24 / 3,642 | 1 | 0 / none | Same | Same | 2 |
| Actual final production | Unverified | Unverified | Unverified | Unmeasured | Unmeasured | Unverified |

No active legacy component was retired. The extra 200 runtime lines are in four existing files. Cancellation chronology shares an issuer helper, the completed binding reader reuses retained authentication and the deployment-step parser, and the optional incident input reuses the legacy public sample and terminal-operation checks. This adds a status format and failure cases to maintain. Five removable paths represent 1,092 lines. The CLI's additional 262 lines still need a compatibility decision. Even removing it would leave 62 lines above the 3,580-line upper budget. Separate promotion remains excluded.

**Comparable model.** Explicit repository REST operations only, one prior deployment, no retries, four illustrative Mirror reads and a distinct prior retained Release. A complete previous single-workflow association adds 14 reads per boundary (job, attempt, workflow, step log, Pages, approval and eight retained reads). Authenticate it at admission and after approval. Ordinary staging uses admitted intent and need not read the previous deployment again. Three redundant current-attempt reads and one old-predecessor status read at recording also disappear. Cold arithmetic is 83 − 2 − 3 − 1 + 28 = 105. For retained publication it is 51 − 2 − 1 + 28 = 76. When the target is also the previous Release, two within-check reuses save 16 reads and two archive downloads. A legacy predecessor requires only job and attempt identification at each boundary, giving 81 cold or 52 retained reads. Cross-approval evidence remains fresh. The corrected cold model reaches the old 105-call illustration despite eliminating cross-workflow dispatch, polling and global discovery. Timing, retries and service-internal reads remain unmeasured.

**Incident path, counted separately.** For retained publication with a failed recording, one identified failed deployment, three-file public observations and no persisted binding, the model is 73 REST calls and 7 payload transfers. Admission and stage each cost 15, package checking 3, protected revalidation 33 and recording 7. A persisted binding adds three approval reads and, if the failed job targeted another Release, up to 24 more retained reads and three downloads. A retained-identity public sample in place of an observation adds two verified Release reads per boundary (48 calls, six downloads across three boundaries). Public HTTP samples are separate. Rollback adds authentication of the supplied prior run, deployment, package identity and steps. No incident costs or real deployments are included in ordinary figures.


## Handover and recovery

1. Review the stack in order. After each merge reconcile bases with actual history, review incremental and cumulative changes, rerun affected checks and authenticate the resulting Main artifact. Do not force-update branches.
2. Before any real switch, exercise isolated deployment, rejection, timeout, retention conflict, changed prior deployment, missing metadata, post-submit failure, failed recording and retained rollback. Verify permission limits and log/status durability. Do not use production credentials for this.
3. With explicit authorization, freeze new dispatches, drain the queue, recheck the known fallback and current public sample, then retire old writer entry points and enable the single route in one reviewed transition. Confirm the production-push path remains excluded by environment policy. Do not rely on queue order or the shared switch alone. Stop on overlap.
4. A first production publication requires separate authorization. Capture the exact approved package and predecessor. Inspect the final job, Pages operation, status binding, descriptor and sampled public bytes. Only then complete deferred deletion and recheck historical readers. If reverting the route, disable and drain the new writer before restoring the old one. A route change alone does not restore content.
5. Before submission, an expired package or changed intent requires a fresh selection and approval. A tag collision, incomplete draft or lost write response requires direct inspection of tag target, binding, Release ID, assets and originating execution. Reuse only an authenticated completed retention. Never overwrite, retry blindly or reconstruct revoked bytes.
6. After possible submission, freeze publication. Preserve the deployment/status IDs, run/attempt/job, approval, exact step log, operation status and asset hashes. Compare public index and sampled assets against the verified archive. Treat missing proof, a timeout or a recording failure as unknown even if the job failed. Use the reviewed optional recovery input for an exactly identified terminal incident. An unknown operation or missing required evidence remains blocked. A fresh request remains blocked until the previous state is established. Require a newly approved rollback to a verified prior deployment. No automatic rollback or generic success override.

Production branch retirement is a separate owner decision. Preserve `origin/production`, both promote commands, promote-production.mjs, the pages.yml production job, historical-production-release, historical-qualification-ci-gate and incident regression readers. First migrate every historical comparison and operator dependency, prove alternative release and recovery evidence, audit environment policy and obtain separate branch authorization.
