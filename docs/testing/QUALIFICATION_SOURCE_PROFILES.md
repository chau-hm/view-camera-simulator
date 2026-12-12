# Qualification source profiles

## Audit

Scope is the canonical `main` source at `71881047b9d91c197cdd044d2d3fb7157cec1521` and PR #422 at `2a56ef0537613dff4e0a6ee0e72b46d715ea4730`. The clean main baseline passed all 131 tests in the seven affected suites. The original PR #422 Affected report at `.agents/output/ci-local/2026-12-08T00-05-17-034Z-48069-0c176050/report.json` in the RQ1-A worktree had 24 failures. They were clustered around the source guards below.

| Boundary and owner | Source identities and purpose | Attribution of the original failures |
| --- | --- | --- |
| Integrated A1 D1–D6, `scripts/validate-a1-retained-evidence.mjs` | Capture commits, SHA-256 of complete producer inventory, retained renderer and shader bytes, observation provenance and digests. The retained byte-equivalent Git revision is `e41d675a`. The current evaluator additionally pins the executed pixel, frame, orientation and optical modules, package and lock. | 17 A1 retained-evidence assertions stopped at the producer package check against the running checkout. Expected SHA-256 `a0dde059…`; actual `01b6bc12…`. The downstream optical and malformed-evidence controls had yet to execute. |
| A2 post-main reset and tilted capture, `scripts/ground-glass-a2/assess-{pilot,tilted}.mjs` | Exact capture commits `dc9f4983…`, `6b95c8d1…` and exact Git diff tuples including path and mode. Earlier capture and simultaneous Oblique variation deltas each have an enumerated policy. | One source-set assertion rejected the additional `package.json` raw-diff tuple. The observed package blob changed from `67632e46…` to `77fa4ffd…`. |
| Seeded Mirror Shift, `scripts/mirror-shift-run-evidence.mjs` and `scripts/mirror-shift-supplement.mjs` | Workflow blob `28cdb0cd…`, tree, source-specific full runner/dependency set and legacy, seeded, A2, and A2/Oblique variants. Pins include package and lock, Local CI command/selection/reporting/fingerprint inputs, Playwright configs, and the actual test specs and helpers. Fresh supplements and trusted same-source workflow results still need the required seeds and optical fault controls. | Five tests across source verification, supplemental execution and issuer sequencing stopped at `owners.json` (`f67d3f8e…` versus `08ef650b…`). The package, runner and report module would also differ. One dependency-fault test was intercepted before the intended tap-helper rejection. |
| Retained Pages artifacts, `scripts/release-candidate-eligibility.mjs`, `scripts/release-candidate.mjs`, `scripts/release-artifact-preflight.mjs` and `scripts/qualified-artifact-issuer.mjs` | Reviewed workflow blobs, integrated Pages build/Preview blobs, retrieval helpers and split seeded-navigation variant. Source, run, attempt, repository, job/step inventory, artifact metadata, archive transport and payload, and historical qualification are separate gates. | One build-profile assertion rejected the new package blob. It is part of the actual npm build/Preview contract, even though the observed single script addition is research-only. |
| Historical routing, `scripts/historical-evidence-{routing,manifest}.*`, and Local CI, `scripts/ci-local.mjs` and `scripts/local-ci/{selection,reporting,source-state}.mjs` | Historical replay selects reviewed source objects, inventories and owners. Local CI fingerprints source, maps changed paths to current checks, and verifies actual executed spec/project/configuration. | Changing package or routing can affect both selection and source identity. A successful focused RQ1-A browser report cannot satisfy the seeded or production qualification policies. |

The sole package change adds `render-quality:rq1a:verify`. The lock, deployment workflow, existing scripts and lifecycle hooks, Vite, renderer, Playwright configurations and qualification helpers retain their inspected bytes. CI runner, owner map, and runtime reporting changes add an RQ1-A lane. Type declarations describe its output and do not execute in the qualification runner.

## Evolution contract

QSP1 extends the existing explicit profiles and separates the A1 producer package lookup from the current evaluator package check. A1 verifies the original digest using the already prepared retained source object. The current evaluator accepts the exact old or exact proposed RQ1-A package bytes while still requiring the same lock and executed evaluator bytes. A2 extends only its two enumerated integrated Oblique raw-diff sets by the complete known package tuple. Other A2 variants retain their existing rules.

The small `scripts/rq1a-source-profile.mjs` module centralizes the exact candidate identities derived from PR #422. The seeded browser profile extends only the A2/Oblique dependency combination. Release recognition extends only the reviewed retrieval workflow with the split Preview spec, expected build files, exact RQ1-A routing combination and the lock. Historical variants remain available through their existing workflow-specific contracts. The profile selection and independent verification gates still apply when old and new source trees coexist. Missing data, mixed candidate inputs and unknown changes fail closed at the appropriate boundary.

A broad package semantic projection could accidentally exclude build or lifecycle signals. Replacing existing digests would revoke historical identities. A generic registry would add unnecessary indirection for this bounded transition. Standalone QSP1 needs no RQ1-A file or command in the live tree. The proposed candidate cannot satisfy release verification using feature-branch test results.

### Maintaining a profile

1. Inspect the exact candidate diff and identify whether it touches a historical producer, evaluator, qualification selection, workflow, production build or release verifier.
2. Retain historical object identities and describe the exact compatible successor under its workflow and scope. Review production scripts, lifecycle hooks, the lock and configuration even for a seemingly research-only package edit.
3. Record immutable candidate identities from the audited source. Keep matching whole combinations. A new workflow needs independent workflow-policy review. A new producer needs fresh evidence under its own identity.
4. Verify old and new positives and negative controls that reach the intended boundary. Include missing objects, a mixed profile, changed helper or evaluator, missing runtime qualification and invalid artifact evidence.
5. Run current-source qualification for the applicable lanes and publish the candidate and evidence for external review. Promotion requires a later canonical main run and the existing exact-source and artifact checks.

## PR #422 proving procedure

Use a private detached worktree from the QSP1 head and merge exact `2a56ef05` into it. The original branch and worktree are independent of this proving environment. Run the seven regression suites, RQ1-A measurement and routing tests, and the dedicated Chromium lane there. Compare actual source identities with the proposed profile before interpreting evidence. The PR implementation handoff records the exact proving commit, results, and any missing qualification.

After independent review and a QSP1 merge, update PR #422 non-destructively from authoritative `main` and verify the four candidate blobs still match. Re-run the seven suites, Local CI Affected with the required browser lanes, RQ1-A focused Chromium, and authoritative PR CI on the resulting head. A source change to the candidate combination requires a new review. Candidate discovery and release verification still need the applicable canonical main workflow and artifact evidence.

## Release B review correction

The reviewed QSP1 preflight adds Git-object lookups for the selected build profile. Release B pins its exact successor blob `0d747ce2eb95e68e032b33a38bf15c7d860d4490`. This is the current executable pin. The original preflight identity remains part of its historical source, and the extraction and Pages artifact pins retain their existing values.

The profile module is policy code. Release B checks its canonical `origin/main` blob, tracked local blob, Git diff and unfiltered working-tree hash. The issuer also checks its own canonical source and its browser policy modules. Candidate discovery, preparation and the qualification CLI already gate their preflight imports. The hosted issuer checks its canonical workflow invocation and runs Release B before importing the preflight, browser policy and their dependencies. Read-only archive readers use archive verification helpers. Standalone preflight output remains an input that the release entry points must independently re-establish.

An isolated Git fixture supplies the remote advertisement and exercises actual refs, index and working-tree bytes. It checks the proposed policy against the real candidate blob and rejects absent, untracked, substituted and changed sources. This simulates canonical source verification before merge. Actual canonical qualification still requires the updated policy on authoritative main and independently verified workflow and artifact evidence.

Historical routing assigns the exact profile module path to ordinary CI's unit tests, which cover A1, A2, seeded browser profiles, candidate eligibility and Release B. The manifest predecessor edge preserves the exact earlier ownership manifest for historical consumers. The Local CI provisional infrastructure fallback still runs the full suite. Its files retain their reviewed source-profile identities.

## Canonical reconciliation for PR #423

The audit above records the earlier design and results. This section describes the implementation against canonical `5e0d753b32df7c539f024a020d6801872764f230`. The previously observed main was `99f17a7e267a35be0d044086c5618606855f449a`. The actual Git merge base of the published QSP1 head `17a313f3fccf7da0977330fd85fd28479637ee94` and current main was `71881047b9d91c197cdd044d2d3fb7157cec1521`. The non-destructive merge `177f6fbd5bcbf6d3618cdf7c52f32da3e70228a9` has the old feature and new main as its ordered parents. `77399d2a40bee2885fd6b024745f4ec449ee7863` also excludes the QSP1 registrations from legacy structural manifest comparisons.

Main incorporated release recovery (#417 and #424), Dream Loop source-era routing (#428), the A2 bootstrap (#431, `51a72616`), its Linux capture correction (#434, `08ca50f1`), admission guidance (#432) and read-only local impact analysis (#433). The pending enforcement in [#429](https://github.com/chau-hm/view-camera-simulator/pull/429) was not integrated.

### Dispositions and merge decisions

| Original mechanism | Current consumer and canonical overlap | Disposition and proof |
| --- | --- | --- |
| A1 producer versus evaluator | The retained integrated validator reads the historical producer and executes present evaluator modules. | **RETAIN** the historical package digest at `e41d675a` and the exact current evaluator identities. The full retained-data and rehashed optical mutation tests reach the optics checks. |
| Exact RQ1-A package | Separate A1 digest, complete seeded and build combinations, and historical runner contract. | **RETAIN** the four Git objects in the audit below. When re-qualifying either supported older package era under RQ1-A, independently check all four trusted tree objects before executing the original source. Unknown and mixed tuples reject before installation. |
| A2 Reset compatibility | Immutable replay executes original code. Current admission selects fresh, exact candidate frames. The ordinary unit suite still compares its checkout to the Reset source. | **RETIRE** the evaluator exception. **ADAPT** the remaining legacy unit assertion to recognize only the ordered, exact package diff record before applying #434's reviewed launcher mapping. Remove the adapter when that assertion switches to immutable replay. |
| A2 tilted compatibility | The legacy assertion still covers the tilted source. The candidate assessor requires the actual candidate and an empty candidate capture diff. | **RETIRE** the evaluator exception with the same test-only retirement condition. Wrong, repeated and misplaced package tuples reject. Both production assessors are byte-identical to main. |
| Seeded Mirror Shift | Source verification selects the workflow, tree, package, lock, CI commands/selection/reporting, Playwright, specs and helpers. | **RETAIN** the one extended A2/Oblique combination. Reflection, seed coverage and optical fault controls require their own executed evidence. |
| Manifest predecessor | Main added the bootstrap and CIQ edges after the old proposed feature edge. | **SUPERSEDED** the unmerged `e7101159` edge. **ADAPT** to the exact successor below. No registrations are projected into a historical source as proof of execution. |
| Historical routing | Main's Dream Loop router and source-era Mirror run/supplement checks are still active. | **ADAPT** the explicit modern manifest set. The old rules remain separate. Mutated bytes or router and a missing browser lane fail. The CIQ reader materializes the additional policy file from the selected trusted Git tree when present and records its identity. |
| Release build compatibility | Candidate discovery and preflight check the integrated retrieval workflow and split Preview build inputs. | **RETAIN** the reviewed combination and exact lock. Build source matching cannot confer run, artifact, approval or deployment eligibility. |
| Release B static identity | The preflight collects the actual build blobs. Retained readers need only transport verification. | **ADAPT** the current preflight pin and extract the same size and SHA-256 checks into a statically pinned helper. Recovery, approval, retry and publication logic stay intact. |
| Release B transitive policy | Main now imports Mirror from historical source execution. Mirror and eligibility import the QSP1 profile. | **ADAPT** the issuer and qualification entry points to load that graph after canonical verification. A runtime loader regression follows the actual imports. Retained readers load only the transport helper. |
| Authority issuance from future main | The trusted historical acquisition path reaches the profile through source preparation and Mirror. | **BLOCKED_BY_UPSTREAM** for a future dispatch under v2. Include exact helper presence/bytes in the new inventory, preserve v1/v2 absence, coordinate a separately approved enrollment. |

Four textual conflicts occurred. In `historical-evidence-manifest.json` the two new registrations were applied to current canonical bytes. In `historical-source-execution.mjs` the entire canonical predecessor chain, exact router and source-era browser requirements were retained. In `historicalSourceExecution.test.ts` each of the three modern eras gets its own manifest fixture. In `groundGlassA2ReviewFix.test.ts` the narrow compatibility assertion retains the launcher checks and adds malformed-tuple controls. The two assessors and `historicalEvidenceRouting.test.ts` merged textually but required the semantic decisions above. The release entrypoints, retained readers, authority dependency closure and local impact reader required separate review even where Git detected no conflict.

### Exact identities

Removing the exact shared transport line and the single ordinary-unit profile record from `c7b216ebcba56bf4ac75d24fa8b24c6f6c1a7e3f` reconstructs canonical `fab6acb1750115e8c6b795948d5c5b36786687a6` byte for byte. The remaining authenticated edges descend through `e283a4355da5bc81a636037f8b4c1a4b126c3a38`, `6b311c87efb0d8044a1db3cbde83dc27bdf2c483`, `21c5bd12c047b9be6f410546fa463d8638a00c02`, `614cc14aa0dffe17ad469f120f9b085f9467edeb` and `2aec92a04f57065a0275ed6ce72a55d562e16090`. The combined transformation is atomic. Tests check predecessor identity and bytes, modified/duplicated/removed/reordered rows, unrelated content, unknown routing and a reformatted JSON document.

| Reviewed input at #422 `08111f742359f6b81a08df762929cd88151b950d` | Git blob |
| --- | --- |
| `package.json` | `77fa4ffdc163dd2c66020b42350af128b1d90a61` |
| `scripts/local-ci/owners.json` | `08ef650b35b5fa63501a6151e10e8904cc50a889` |
| `scripts/ci-local.mjs` | `ce202075568c5ad01596810d5a2f5d0c6d52b5b4` |
| `scripts/local-ci/reporting.mjs` | `17f8e55ffab2ae1da58d9cae3cf3c3174c396936` |

The real package SHA-256 is `01b6bc12791f1d84cdc0d6cdabc7e03bbaa9fd4c3700c3c857bbed1b71c32369`. The lock retains blob `c2c2b080d313809454c394ca3f4c2271443cc988`. The working profile and committed profile agree at `b4b28d322afab7b556445ae768cdc9a30112fe0e` after removing the unused A2 helper. Historical preflight `90a4dfd006153f030a4580805aafd1511780c991` became `0d747ce2eb95e68e032b33a38bf15c7d860d4490` on the old feature and `18fde0c091533f6c83bb38bdc6e2c964e0e25d7a` here. Transport blob `c3059897df7b9fe7f5f8031ac0cb2d3b46af9d88` is checked before use by Release B. Extraction and Pages artifact pins remain unchanged. The real canonical gate rejects the unpublished preflight, as expected. Temporary Git fixture positives demonstrate the gate logic only.

### Historical proof and operational boundary

**C1 passed.** On the reconciled merge, the authenticated 123,539,687-byte ZIP (asset `860838524`, SHA-256 `fb5a82c01abd6d7115165211732d2a9eeaf020d0325537bdeba49c179f2b1758`) yielded the original 194 inputs and three manifests. Detached `7d781fc9592dc976c7c6185ca4228167abfda0f4`, tree `32cb5792d0a51bb7da439b0bf42f5d7c2caba165`, accepted the original Reset and tilted aggregates with zero issues. Independent bit changes in a disposable raw capture, report and checksum manifest each failed at the digest check. Original capture sources and observations remain unchanged.

**C2 requires fresh evidence on #423 and #422. C3 is pending.** The active ordinary and release workflows still use the staged bootstrap gates. [Hosted attempt 48582402521/1](https://github.com/chau-hm/view-camera-simulator/actions/runs/48582402521/attempts/1) captured ten Reset frames, eight tilted frames and three fixtures, and passed C1. Trusted assessment rejected 38 depth disagreements out of 376 valid samples, with zero allowed. Receipt retention was skipped. The independent #429 workstream owns this rejection.

The live repository registry identified `a2-v2` at `08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a`, active since 2026-12-10 15:36:07.967 UTC. Retired `a2-v1` at `51a72616fd02038e919beb5d4ee91b95781d0fe7` ended at the same instant. Original in-window receipts retain only their own identity and scope while evidence remains available. Revocation invalidates the version. Neither observed attempt issued a receipt. V2 can issue from current main. Its pre-capture source verification accepted standalone QSP1 and rejected the isolated #422 candidate on `package.json`. These checks ran locally without dispatch.

| Future canonical change | Authority objects that change | Consequence |
| --- | --- | --- |
| #423 | A2 subtree `e310cad2 → 26d8af9b` (authority profile `4eec7ba8 → 6378f6e9`), Mirror `ead67018 → e60b8baa`, profile absent → `b4b28d32` | Canonical v2 inventory SHA-256 `ac8ce5277b61c7ee3993d12f677a362bb3492f2a08c4a274227ec1500c5edfb9` changes to `69dfba899d4fa766f8c05bba34780f2b67341ccf9e37cc7b9b98ddce57c50454`. V2 cannot issue from that future main. |
| #422 after #423 | Package `67632e46 → 77fa4ffd` and render-quality tree `161b23e8 → cc36c406` | Another rotation. An authority with the old package cannot capture this candidate. |
| #425 after #422 | Render-quality tree `cc36c406 → ae5c193e` | Rotation plus a separate C2 decision on both retained rq1b0 compressed archives. |
| #426 after #425 | Render-quality tree `ae5c193e → e9ba72b0` | Rotation plus a decision on both rq1b1 compressed archives in addition to the rq1b0 inputs. |
| #427 at initial observation, from #422 | Render-quality tree `cc36c406 → c29a2ca2` | Rotation, unresolved rq1b checksum and gzip inputs, and an unmapped historical dependency in `src/tests/render-quality/e2e/lightingEvidence.ts`. |

### Isolated proving and recommended order

The following private commits record a reproducible first proving pass. Each first parent is the previous row in the stack, except the #427 sibling starts at the #422 result. The initial first parent was `177f6fbd5bcbf6d3618cdf7c52f32da3e70228a9`. QSP1 made no downstream ref writes. During validation the owner of the #427 sibling published a newer revision.

| PR and second parent | Proving commit | Result tree |
| --- | --- | --- |
| #422 `08111f742359f6b81a08df762929cd88151b950d` | `169af1d66bc61d29aeaafed9b3aa3aad2f4b0e00` | `c76537143b622079984293a1e1a06efadd52924c` |
| #425 `a7e79fb668f589294894601babbb759a795ab3d6` | `b5d855a1bd5a3b82eaa7b87c105982c0783abff9` | `e12f3087d81766a7eb8f194f1cd57a86788d846c` |
| #426 `52594bb7bb4f925b78a197b51d2b72985739dee5` | `ff19d439720d5b152b9e7b27632baf2105a5fa1a` | `dd4fe1d10059967afdb7042c096b77aea6994ba7` |
| #427 `1097a81c6b71df32aa622679e5a7caf44d39bdbe` | `c4ee8ffe9b733fdb481d2050c5b80903253f1d9e` | `3229631f5afbc181e1c3cad0ae151886a9ad1cb5` |

All four simulations were conflict-free, retained the exact four input blobs, and kept all accepted compressed evidence objects and their capture-source identities. #422 passed 252 tests across the original seven failure families and adjacent suites, its dedicated Chromium measurement lane, and the controlled optical checks. Standalone testing included 163 historical/authority/admission assertions and a separate 243-test release/A1 group. The CIQ reader passed its trust-boundary controls and nine frozen hosted comparisons. Its operand inventory describes the complete trusted source-era profile without deciding release eligibility. A later full fallback exposed a legacy Mirror Shift test that modeled a prior policy using current manifest bytes. It now reconstructs the original qualified-artifact manifest, and its positive and mutation controls pass. The updated PR handoff records subsequent exact-head validation, browser execution versus skipped routing, and the Affected verdict.

1. **#423 can be reviewed independently before #429.** Before authorizing its merge, agree a rotation window with the A2 maintainer, ensure no in-flight run relies on changing dispatch inputs and verify the proposed complete tree. If uninterrupted issuance is needed or the maintainer cannot act, hold the merge. Following a separately approved merge, verify the actual canonical squash, immediately enroll its independently reviewed closure, reselect the canonical source and verify dispatch capability. Fresh candidate qualification and separate release gates remain outstanding.
2. **#422 follows the actual canonical #423.** Preserve the reviewed parent history when reconciling the child with a squash. A direct merge of a simulated squash into the old #422 produced ten conflicts and reintroduced retired assessors. First verify that the reviewed parent tip and its actual canonical squash have identical full trees. Merge those two parent histories in isolation, verify its tree is still identical, then merge that commit non-destructively into the child. This procedure reproduced all four private proving trees, including #425 and #426. If the trees differ, review the changed parent and repeat proving before proceeding. Verify ancestry and the entire resulting research-only diff. Recheck the four blobs, run focused RQ1-A, both browser contracts where required, Affected and hosted CI. Arrange a separately reviewed package-compatible authority before a mandatory pre-merge receipt is required. During bootstrap a coordinated canonical merge then immediate rotation is possible only under the current gates. Verify the actual squash and qualify it independently.
3. **#425 and #426 remain separate.** Reconcile each with its actual accepted canonical parent. Verify exact research delta, original archive manifests and capture-source identities, unchanged four-blob profile, source-bound tests and current CI. Coordinate the A2 classification decisions and one rotation per changed canonical closure. Require fresh assessment of each actual candidate when applicable. Historical F06 and E08 evidence can stand at their original sources. This round did not repeat those experiments.
4. **#427 remains a separate sibling.** The first observation was `1097a81c`. The refreshed head `823b7773ec1cf0bfef45ac870d676efa488edd57` adds archive verification and its own historical routing and predecessor edits. Its owner must reconcile those changes against the actual QSP1 successor and verify the resulting paths and bytes. The first simulation does not establish compatibility for that newer head. Its changes also overlap #425 in the lighting harness. Resolve ownership, source compatibility, historical routing and C2 independently before choosing a later integration order. Do not silently append it to #426.

If #429 enforcement activates before a planned merge, its positive source- and attempt-bound receipt becomes a prerequisite. A final squash is a different candidate. None of these private merges, C1 results, local tests or ordinary CI authorizes that receipt, release, or production publication.

## Final canonical integration for PR #423

This section supersedes the earlier integration and sibling-status observations while retaining them as historical evidence. The accepted QSP1 head was `e1e197a7318ef82a2d521d9342414a83aa0ef128`, on the previously reviewed main `5e0d753b32df7c539f024a020d6801872764f230`. Current main was `b058bb43f59f6281d49c09c74a93b2dcf67e94e4`, tree `f0045511e268612e063fb4213e0512d95f01c3db`, including #430 squash `ffa46525125531cdb60de98073326e258aa80bc0` and #435 squash `b058bb43`. The ordinary merge `5f792b207f0f70ed23606e960df153f3168e8bd7`, tree `b5c40e41483188ac4f66732c472aeef6dfc71475`, has the accepted feature and current main as ordered parents. The textual conflicts in `scripts/release-candidate-eligibility.mjs` and `src/tests/unit/releaseCandidate.test.ts` were resolved together.

### Reviewed complete release profiles

The rows select complete inventories; they are not independent file allowlists. `P0` is Pages spec `f14aa0bcab77431e020ae2f72b6a667ee2487d3e`, `P1` is `5aeadf69264119bea346cc950b046b3e37bb367c`, `N0` is seeded navigation `667d13eb3714272f98ff9e547491e8b90f7b8e3a`, `N1` is `5cf5f9bc73340259cb599c49d178ed6e3603a854`, `K0` is package `67632e46d4929703cfea38ebb7635f2f3bed58e0`, and `K1` is `77fa4ffdc163dd2c66020b42350af128b1d90a61`.

| Source era | Pages workflow | Pages / seeded / package | Retrieval | Lock and Local CI tuple | Evidence policy |
| --- | --- | --- | --- | --- | --- |
| Historical pilot | `37490702733b5130bd9ec125e0d41102751ed004` | No integrated build inventory imposed | No integrated retrieval inventory | Source lock SHA-256 must match the retained manifest; no new integrated lock or Local CI blob pin | Historical two-run CI plus pilot producer |
| Original integrated | `1f2f97b115ec4baf1b18ab8f3777eabe6efaa81e` | P0 / N0 / K0 | No retrieval inventory | Manifest lock check; no additional tuple | Integrated same-run, or separately verified two-run |
| Exact-ID retrieval | `c0fad04adc0a77d29397c5c0d3a04f012d98a743` | P0 / N0 / K0 | Exact reviewed pair | Manifest lock check; no additional tuple | Integrated same-run, or separately verified two-run |
| Split seeded navigation | `c0fad04adc0a77d29397c5c0d3a04f012d98a743` | P0 / N1 / K0 | Exact reviewed pair | Manifest lock check; no additional tuple | Integrated same-run, or separately verified two-run |
| #430 reload budget | `c0fad04adc0a77d29397c5c0d3a04f012d98a743` | P1 / N1 / K0 | Exact reviewed pair | Manifest lock check; no additional tuple | Integrated same-run, or separately verified two-run |
| Previously reviewed RQ1-A | `c0fad04adc0a77d29397c5c0d3a04f012d98a743` | P0 / N1 / K1 | Exact reviewed pair | Exact lock and complete RQ1-A tuple below | Integrated same-run, or separately verified two-run |
| RQ1-A plus #430 | `c0fad04adc0a77d29397c5c0d3a04f012d98a743` | P1 / N1 / K1 | Exact reviewed pair | Exact lock and complete RQ1-A tuple below | Integrated same-run, or separately verified two-run |

All rows still require historical workflow `3a449d8f6f896c2cc38252209362daa0778dc6d6` and pilot workflow `94b7feb1e0370ac020b24103f581dbc03a2f6643`. The retrieval pair is `scripts/retrieve-ci-artifact.mjs` `905c6894b1e499be54e9025001c0308073fedd45` and `scripts/extract-pages-artifact.py` `716bdcc4e0f5ee7d74dbe68faf702672b9919914`. Every integrated row also pins `scripts/pages-artifact.mjs` `2e5268c81b9ee0cc6ed9fe2b677b82aa1770667d`, `scripts/pages-artifact-server.mjs` `6f65062056965afa7618696f1116b7fbe65b3956`, `playwright.pages-artifact.config.ts` `53ded0849a0959728febc143baac6fb0651047cc`, `vite.config.ts` `2d5bd5682141657159e6b99c31f210729e2b62c2`, and `src/tests/e2e/architecture-rise-webgpu-production.spec.ts` `19ba2813a4e259a427dd606ae7a40e402ee17d42`. The RQ1-A rows additionally pin lock `c2c2b080d313809454c394ca3f4c2271443cc988`, owners `08ef650b35b5fa63501a6151e10e8904cc50a889`, runner `ce202075568c5ad01596810d5a2f5d0c6d52b5b4`, and reporting `17f8e55ffab2ae1da58d9cae3cf3c3174c396936`. K1's actual package SHA-256 is `01b6bc12791f1d84cdc0d6cdabc7e03bbaa9fd4c3700c3c857bbed1b71c32369`.

The last row is a newly proposed combination for independent review. The real #430 Pages spec differs from P0 only by the explicit 135-second test budget and its comment. The real RQ1-A package differs from K0 only by the opt-in `render-quality:rq1a:verify` script; the reviewed Local CI trio is retained as one tuple and the lock is unchanged. Neither change weakens existing build or Preview commands, renderer assertions, workflow identity, or retrieval verification. The complete combined tree and actual bytes were inspected; individually familiar blobs alone do not authorize a mix. The legacy workflow remains outside integrated profile checking, while either integrated workflow still requires its CI producer steps even when a separate pilot producer is selected.

The unfiltered Git objects at `5015b7d2`, `f80555e7`, `5e0d753b`, `b058bb43`, `08111f74`, and private integration `78480299601b69cede6b3efd1641cec8c3ab1b09` respectively matched the six integrated rows. The private checkout's actual raw file bytes also hashed to the selected combined inventory. These are source-profile checks, not release authorization. Synthetic complete orchestration controls additionally cover discovery, staged extra-blob collection and preflight. Wrong workflow or retrieval helper, unknown spec or navigation, P1 without the split journey, old/new mixed combinations, an incorrect RQ1-A tuple or lock, missing inputs, modified artifact association and missing actual producer execution reject or remain unverified. Existing transport, payload, metadata, pagination, child-identity and bounded-retry controls remain in force. Source profiles, historical two-run evidence, integrated CI, actual prebuilt qualification, eligibility and release authorization remain separate.

### Release B and historical evidence

No static pin was advanced: current preflight `18fde0c091533f6c83bb38bdc6e2c964e0e25d7a`, transport `c3059897df7b9fe7f5f8031ac0cb2d3b46af9d88`, and RQ1-A profile `b4b28d322afab7b556445ae768cdc9a30112fe0e` retain their exact bytes. #430's new retained-inventory module had imported candidate eligibility merely for repository and archive limits. Its existing limit and identity values now remain local to the retained reader, avoiding an early transitive candidate-policy import; behavior and retry rules are unchanged. A real module-loader control covers the retained reader and release entry points. Release B continues to authenticate authoritative origin/main, tracked HEAD, static pins, Git diff, and raw unfiltered working bytes before protected imports. The real current canonical gate rejected the unpublished preflight pin as expected; a temporary Git fixture pass is not canonical eligibility.

The standalone manifest remains `c7b216ebcba56bf4ac75d24fa8b24c6f6c1a7e3f`, with its existing exact predecessor `fab6acb1750115e8c6b795948d5c5b36786687a6`. No `e7101159` transition, archive exemption, or #427 owner rows were introduced. Production Reset assessor `d6d2905079a8446edcf0205f20d9ff6f736ed413` and tilted assessor `ad5f9de79294a0edc719e7cc68a3177ad3add810` match current main. Immutable A1 producer/current evaluator separation, test-only A2 compatibility, seeded Mirror evidence and the original accepted Lighting Research bytes remain intact. The trusted Local CI reader obtains policy operands from its selected trusted Git tree, and its nine frozen comparisons remain unchanged.

### Isolated downstream proving

The original #422 head `08111f742359f6b81a08df762929cd88151b950d` merged privately with `5f792b20` as `78480299601b69cede6b3efd1641cec8c3ab1b09`, tree `1c21ae505a4b53459b233af799194ff2f62b35a5`, with those ordered parents. The real four RQ1-A blobs, lock, split navigation, retrieval workflow and P1 are present. Thirteen focused suites passed 328 tests and the actual RQ1-A Chromium/WebGL2 measurement contract passed both tests without retries. The first fixture run used the clone's local-origin URL and eight A2 authentication controls correctly rejected it; after the disposable clone's origin was set to the canonical URL all 328 passed. No downstream branch was changed. This proof is local and supplies no current candidate receipt or release qualification.

#427 is already merged into #422: current #422 `ac7645351468b0a8a2e8a0d5b1e4939cb12b9017` has tree `189513ea4d19ecb06bff824c0c1f9f01a3c42a09`, the same tree as #427 head `823b7773ec1cf0bfef45ac870d676efa488edd57`. A private merge simulation against QSP1 has conflicts only in `scripts/historical-source-execution.mjs` and `src/tests/unit/historicalSourceExecution.test.ts`. Its auto-merged manifest is `e4b127cc91a2d48c7872771b50d93e5478e802d1`: its fourteen added ordinary-CI rows must be removed exactly to reconstruct QSP1 predecessor `c7b216eb`. That edge and both conflicted consumers need independent downstream reconciliation. The rq1b checksum file is blob `6bb882d4469999bf7daf8cb7b49d44f9f09cbe8f`, archive blob `5236f105fa6e1433f43015c3e61464e310f9456f`, and its actual SHA-256 and checksum entry both equal `3bf98f20f64d5f0205a30ac8ccee156b08c1a7a8049ef50042acb7a68bf1d7e9`. The current #422 C2 classifier reports both paths unknown. V2 capture tooling also rejects the original integrated #422 package. The current #422 result is a conflict-only projection, not an integrated source, candidate digest or qualification; its owner must resolve the historical edge, archive classification, package bridge where required, exact-source testing and hosted CI separately.

### Authority and validation handoff

Read-only registry inspection returned active `a2-v2` at `08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a`, started `2026-12-10T15:36:07.967Z`, with `a2-v1` retired at that boundary. The raw registry response including its newline had SHA-256 `ee88be1de318f1f6f457989250b153fa417eab1f2af1b1f21e5c778e14726943`. The active source is an ancestor of current main, the enrolled v2 resolver accepted dispatch from `b058bb43`, and both recorded A2 workflow runs were complete and failed; no queued or in-flight run was visible at inspection. The v2 candidate-execution verifier compared all 27 capture inputs and accepted standalone `5f792b20`; the same actual verifier rejected the private RQ1-A integration on `package.json`. This verifies tooling compatibility only, not C3.

The current main/v2 authority listing SHA-256 is `ac8ce5277b61c7ee3993d12f677a362bb3492f2a08c4a274227ec1500c5edfb9`; standalone QSP1 is `69dfba899d4fa766f8c05bba34780f2b67341ccf9e37cc7b9b98ddce57c50454`. Relative to main, required A2 subtree changes `e310cad284fedc9634f170046fcb3806110e6cb9 → 26d8af9bbd5775fe2d8f4d40e563b28fcf8b4c02`, required Mirror helper changes `ead67018416806c12de4cecf31700769613371d5 → e60b8baaebbb9c1b92c0d1537fade267d6b413ce`, and optional `scripts/rq1a-source-profile.mjs` changes absent → `b4b28d322afab7b556445ae768cdc9a30112fe0e`. This is the same authority impact assessed before #430; the new release changes alter C2 but not this A closure. A v2 resolver against a disposable simulated canonical QSP1 ref rejected with `a2-authority-closure-mismatch`.

The actual standalone C2 classifier at `5f792b20`, tree `b5c40e41483188ac4f66732c472aeef6dfc71475`, returned `A2_CURRENT_QUALIFICATION_REQUIRED`, digest `1a2bc8ed7a49a77ce75950d3e9401ffe34685f5e46a22f6e3fe27e1a45d52a49`, 86 required changed paths, and zero unknowns. Four newly required paths relative to accepted `e1e197a7` are `scripts/deploy-qualified-inventory.mjs`, `src/tests/scene-variation-e2e/pages-artifact.spec.ts`, `src/tests/unit/deployQualifiedInventory.test.ts` and `src/tests/unit/releaseArtifactOrchestration.test.ts`; other changed protected bytes also contribute to the new digest. C3 remains unissued. The independent #429 hosted rejection remains unresolved.

At code-bearing merge `5f792b20`, Local CI Affected against `b058bb43` passed all 11 steps: CSS, lint, typecheck, 5,387 Vitest cases in 439 files, production build, and all six selected Chromium browser suites (12 cases, no skips or flakes). Its aggregate is `INCOMPLETE` because 13 infrastructure paths have provisional ownership. Production Preview, native WebGPU and C3 were not run by this local route. The later reporting-only correction adds the canonical reload-budget operand to the trusted policy report; its 13 Local CI impact tests and all nine frozen replay comparisons passed, and an actual report using trusted canonical policy `b058bb43` showed both P0 and P1. Final-head validation and hosted CI are recorded in the PR handoff.

The reporting follow-up source `f9b88c6907334423cf945a89668540ee043f875a`, tree `b3eb9f4eab3873514b2cbe5b323a0c3d96461642`, retains 86 C2 required changes and zero unknowns; its dependency digest is `90ef90edf3f2038bf9852f72c918d0a9420f1b0c14db98c83e25f37f464a5401`. The enrolled v2 capture verifier accepted all of its pinned tooling. A new private merge with original #422 is `d0fb18d916c7934e763606205b22b22e17f66d70`, tree `6ff2fc7700e5a4c351e25e4973210d5ae965bdaf`, ordered parents `f9b88c69` and `08111f74`; all 328 focused tests passed again and its raw source bytes matched the combined profile. The current #422 private merge remained a two-conflict projection. These are local source/tooling checks; they are not a C3 receipt.

Before any merge, the authority owner must: (1) obtain independent review of final QSP1; (2) refresh main, registry and pending runs; (3) obtain explicit maintainer authorization; (4) drain issuance; (5) integrate normally; (6) verify the actual canonical squash and tree; (7) separately review and enroll a successor; (8) preserve v1/v2 history and original issuance windows; (9) read back the registry; (10) verify new dispatch compatibility; and (11) obtain fresh candidate evidence where applicable. Issuance can be interrupted between canonical integration and verified successor enrollment. Hold if enforcement changes, an operator cannot complete the transition, or uninterrupted issuance is required and cannot be maintained. The accepted AS1 decision stands; AS2 policy versioning, package bridging, archive classification, registry writes, dispatch, merge and deployment are outside this work.

<details><summary>Exact C2 required changed paths at 5f792b20</summary>

- `.github/workflows/a2-qualification.yml`
- `.github/workflows/deploy-production.yml`
- `.github/workflows/release-preparation.yml`
- `docs/architecture/environment-readiness/11-opt-in-courtyard-render-extent.md`
- `playwright.scene-variation.config.ts`
- `scripts/deploy-production.mjs`
- `scripts/deploy-qualified-inventory.mjs`
- `scripts/fetch-a2-test-sources.mjs`
- `scripts/ground-glass-a2/archive-zip.py`
- `scripts/ground-glass-a2/assess-pilot.d.mts`
- `scripts/ground-glass-a2/assess-pilot.mjs`
- `scripts/ground-glass-a2/assess-tilted-aggregate.d.mts`
- `scripts/ground-glass-a2/assess-tilted-aggregate.mjs`
- `scripts/ground-glass-a2/assess-tilted.d.mts`
- `scripts/ground-glass-a2/assess-tilted.mjs`
- `scripts/ground-glass-a2/authority-profile.mjs`
- `scripts/ground-glass-a2/candidate-assessment.d.mts`
- `scripts/ground-glass-a2/candidate-assessment.mjs`
- `scripts/ground-glass-a2/candidate-execution.mjs`
- `scripts/ground-glass-a2/capture-tilted.mjs`
- `scripts/ground-glass-a2/capture.mjs`
- `scripts/ground-glass-a2/current-dependency-profile.d.mts`
- `scripts/ground-glass-a2/current-dependency-profile.mjs`
- `scripts/ground-glass-a2/historical-profile.d.mts`
- `scripts/ground-glass-a2/historical-profile.mjs`
- `scripts/ground-glass-a2/hosted-candidate.mjs`
- `scripts/ground-glass-a2/qualification-source.mjs`
- `scripts/ground-glass-a2/retained-archive.mjs`
- `scripts/historical-evidence-manifest.json`
- `scripts/historical-evidence-routing.mjs`
- `scripts/historical-source-execution.mjs`
- `scripts/local-ci/qualification-impact-replay.mjs`
- `scripts/local-ci/qualification-impact.mjs`
- `scripts/local-ci/qualification-impact.test.mjs`
- `scripts/mirror-shift-run-evidence.mjs`
- `scripts/qualified-artifact-issuer.mjs`
- `scripts/qualified-artifact-verify.mjs`
- `scripts/release-artifact-preflight.mjs`
- `scripts/release-artifact-qualify.mjs`
- `scripts/release-artifact-transport.mjs`
- `scripts/release-candidate-eligibility.mjs`
- `scripts/release-candidate.mjs`
- `scripts/retained-release-workflow.mjs`
- `scripts/retained-release.mjs`
- `scripts/rq1a-source-profile.mjs`
- `scripts/test.mjs`
- `scripts/validate-a1-retained-evidence.mjs`
- `src/render/ObliqueTabletopSubjectFactory.tsx`
- `src/render/SceneAssetSubjects.tsx`
- `src/render/oblique-tabletop/StudioFurnishings.ts`
- `src/render/oblique-tabletop/StudioPalette.ts`
- `src/render/oblique-tabletop/StudioProps.ts`
- `src/render/oblique-tabletop/StudioRoom.ts`
- `src/render/oblique-tabletop/StudioSurfaceGroups.ts`
- `src/render/oblique-tabletop/StudioVariationFurnishings.ts`
- `src/render/oblique-tabletop/StudioWallDisplays.ts`
- `src/render/sceneSubjectRegistry.tsx`
- `src/scenes/definitions/oblique-tabletop.ts`
- `src/scenes/obliqueTabletopStudioVariation.ts`
- `src/tests/scene-variation-e2e/architecture-rise-seeded-materials-subpath-production.spec.ts`
- `src/tests/scene-variation-e2e/oblique-tabletop-variation.spec.ts`
- `src/tests/scene-variation-e2e/pages-artifact.spec.ts`
- `src/tests/unit/a1IntegratedEvidence.test.ts`
- `src/tests/unit/a2AuthorityProfile.test.ts`
- `src/tests/unit/a2CurrentDependencyProfile.test.ts`
- `src/tests/unit/a2HistoricalProfile.test.ts`
- `src/tests/unit/a2HostedCandidate.test.ts`
- `src/tests/unit/a2QualificationSource.test.ts`
- `src/tests/unit/a2RetainedArchive.test.ts`
- `src/tests/unit/deployProduction.test.ts`
- `src/tests/unit/deployQualifiedInventory.test.ts`
- `src/tests/unit/groundGlassA2CandidateAssessment.test.ts`
- `src/tests/unit/groundGlassA2ReviewFix.test.ts`
- `src/tests/unit/historicalEvidenceRouting.test.ts`
- `src/tests/unit/historicalSourceExecution.test.ts`
- `src/tests/unit/localCiContracts.test.ts`
- `src/tests/unit/mirrorShiftRunEvidence.test.ts`
- `src/tests/unit/mirrorShiftSupplement.test.ts`
- `src/tests/unit/obliqueTabletopMountedSupport.test.ts`
- `src/tests/unit/obliqueTabletopStudioGeometry.test.ts`
- `src/tests/unit/obliqueTabletopStudioVariation.test.ts`
- `src/tests/unit/obliqueTabletopVariationIntegration.test.tsx`
- `src/tests/unit/releaseArtifactOrchestration.test.ts`
- `src/tests/unit/releaseArtifactQualification.test.ts`
- `src/tests/unit/releaseCandidate.test.ts`
- `src/tests/unit/retainedQualifiedArchive.test.ts`

</details>
