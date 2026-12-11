# Release cutover rehearsal and retirement inventory

**Blocked for activation.** [The single workflow](SINGLE_RELEASE.md) is inert. The production fallback still has its original dispatch and environment controls. A successful test or PR merge conveys no deployment permission.

## Evidence and cutover checklist

| Prerequisite | State | Meaning or evidence needed |
|---|---|---|
| Exact selection contract accepted (#436) | PENDING_REVIEW | Review the allowlisted transport and negative cases. |
| Single graph independently approved (#437) | PENDING_REVIEW | Review the exact stack base, jobs, read-back and revocation handling. |
| Isolated exact publication | NOT_RUN | No authorized target. Exercise real hosted credentials and approvals in an independently reviewed isolated copy. |
| Isolated retained rollback | NOT_RUN | Deploy two distinguishable payloads and return to the first by pinned ID and earlier successful run. Include approval rejection and staging expiry. |
| Current CI and qualification compatibility | PENDING_REVIEW | Recheck PR and merged-main CI, cumulative plan, source policy, Mirror, QSP and authority pins after each merge. |
| Trust and approval policy | PENDING_AUTHORIZATION | Owner accepts actual writer scope and self-review policy or approves changes separately. |
| Durable deployment identity | BLOCKED | Demonstrate in-job log access and operation identity, status visibility after final success, job and approval correlation, read-back and failure containment. |
| Historical retained readers | PASS | Read-only snapshot below with the legacy dispatchers absent in the scratch copy. Hosted workflow deletion effects remain unverified. |
| Expiring metadata disposition | PENDING_AUTHORIZATION | Prove an equivalent trusted source or preserve every required workflow/run/job lookup. Fail closed on missing proof. |
| Known fallback | PASS | Deployment 8439943337, run 48540496403/1, job 149131526948. Re-resolve before any operational use. |
| Fallback eligibility | PASS | At the recorded snapshot only. Recheck current main, invalidations, both assets, deployment association and current eligibility before use. |
| No competing writers at handover | BLOCKED | Drain pending and in-flight runs. Confirm reachability and environment controls for all old manual and production-push routes. |
| Recovery procedure | PASS | Documented below. Hosted failure injection and reconciliation remain outstanding. |
| Switch writers and retire fallback | PENDING_AUTHORIZATION | Explicit owner decision after review and evidence. |

## Repeat the read-only snapshot

From a clean full checkout with the research and implementation commits available, fetch origin and run `node src/tests/release/cutover.mjs`. The offline check recounts committed files and imports the replacement readers from a temporary subset without the legacy dispatchers or candidate CLI. It retains Git object access for provenance and removes its own scratch directory.

`node src/tests/release/cutover.mjs --read-github` additionally uses authenticated GETs against pinned legacy records. No workflow dispatch or release mutations. These fixed examples deliberately stop on drift, expiry or missing metadata. Re-audit inputs independently before replacing any example. Never use this snapshot as a latest selector.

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

| Scope | Files / LOC | Dedicated workflows | Cold children / polling | Illustrative REST | Payload transfers cold / retained | Operator actions |
|---|---|---|---|---|---|---|
| Research and b058bb43 | 28 / 4,297 | 3 | 2 / yes | 105 | 19 + variable / 8 | 2 |
| Draft combined footprint | 30 / 4,796 | 3 live + 1 disabled | Existing live path unchanged | Same live model | Same live model | 2 |
| Single graph in isolation | 25 / 3,704 with candidate CLI | 1 | 0 / none | 83 | 12 / 6 | 2 |
| After separate CLI retirement | 24 / 3,442 before further edits | 1 | 0 / none | Same | Same | 2 |
| Final production | Unverified | Unverified | Unverified | Unmeasured | Unmeasured | Unverified |

Zero legacy files retired here. The first projection subtracts five paths (1,092 lines). The optional CLI subtraction is another 262 lines and needs the dependency changes above. It would fit the 3,160–3,580 line range but still exceed the approximate 23-file target by one. With diagnostics retained, the projection is 124 lines above the upper bound. The separate job entry point and explicit evidence readers account for the extra surface.

Count explicit REST calls as in the research, excluding action/CLI internals, redirects, Git, public probes, retries and operator interactions. For one successful prior deployment and four illustrative Mirror reads, admission uses 3 calls, qualification 14, exact receipt 6, retention 16, stage 11, package 4, protected recheck 21 and recording 8. Total 83 exceeds the 40–50 estimate. Repeated checks cover changed attempts, mutable Releases and approval/deployment state, including the additional post-publication association. Child polling and global inventory disappear from this graph. The cold payload model counts two candidate reads, two qualified movements, five Release movements and three Pages movements. Warm selection opens the Release at admission, stage and deployment, then counts the same three Pages movements. Preserve these checks until equivalent evidence is demonstrated.

## Handover and recovery

1. Review the stack in order. After each merge reconcile bases with actual history, review incremental and cumulative changes, rerun affected checks and authenticate the resulting Main artifact. Do not force-update branches.
2. Before any real switch, exercise isolated deployment, rejection, timeout, retention conflict, changed prior deployment, missing metadata, post-submit failure, failed recording and retained rollback. Verify permission limits and log/status durability. Do not use production credentials for this.
3. With explicit authorization, freeze new dispatches, drain the queue, recheck the known fallback and current public sample, then retire old writer entry points and enable the single route in one reviewed transition. Confirm the production-push path remains excluded by environment policy. Do not rely on queue order or the shared switch alone. Stop on overlap.
4. A first production publication requires separate authorization. Capture the exact approved package and predecessor. Inspect the final job, Pages operation, status binding, descriptor and sampled public bytes. Only then complete deferred deletion and recheck historical readers. If reverting the route, disable and drain the new writer before restoring the old one. A route change alone does not restore content.
5. Before submission, an expired package or changed intent requires a fresh selection and approval. A tag collision, incomplete draft or lost write response requires direct inspection of tag target, binding, Release ID, assets and originating execution. Reuse only an authenticated completed retention. Never overwrite, retry blindly or reconstruct revoked bytes.
6. After possible submission, freeze publication. Preserve the deployment/status IDs, run/attempt/job, approval, exact step log, operation status and asset hashes. Compare public index and sampled assets against the verified archive. Treat missing proof, a timeout or a recording failure as unknown even if the job failed. Escalate for explicit incident reconciliation. A fresh request remains blocked until the previous state is established. Require a newly approved rollback to a verified prior deployment. No automatic rollback or generic success override.

Production branch retirement is a separate owner decision. Preserve `origin/production`, both promote commands, promote-production.mjs, the pages.yml production job, historical-production-release, historical-qualification-ci-gate and incident regression readers. First migrate every historical comparison and operator dependency, prove alternative release and recovery evidence, audit environment policy and obtain separate branch authorization.
