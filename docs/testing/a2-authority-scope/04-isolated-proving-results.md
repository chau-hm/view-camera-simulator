# Local scenario evidence

## What was run

The fixture ran the existing v2 authority resolver, candidate verify command, and C2 classifier in three independent calls. Node v24.3.0 ran the code from a clean detached checkout of `08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a`. Candidate trees were constructed on canonical `ffa46525125531cdb60de98073326e258aa80bc0`, except for the separately identified historical control. Only disposable repositories received synthetic commits, a fixture registry and a simulated canonical ref. No candidate modules, installations, capture jobs or receipt writers ran. Git blob comparisons used the 27 entries from v2's `captureInputs`, including all three expanded E2E spec names.

In the table **A** reports the prospective canonical dispatch check. **Keep** means the v2 authority closure is compatible. **Rotate** means v2 rejected the dispatch, so a reviewed rotation or an alternative integration sequence would be necessary before issuing from that canonical state. A candidate branch alone does not rotate authority. **B** reports the verify-only CLI, including checkout and C2 checks before pin comparison. **Pins Δ** independently counts unequal or missing capture-input blobs even when B stopped early. **C2** reports the absolute result against the historical optical baseline. **Fresh** requires current candidate qualification. **Hold** means unresolved and prevents classification or capture until corrected. No row qualifies any candidate.

The retained-policy comparison is identical to the observed behavior in each row. No narrower runtime model was proven. In the last column, **fresh** means the local tooling could proceed but lacked current qualification. **A**, **B** and **C** name actual rejection points. For the wrong-checkout case, A and C used the valid requested object, while B checked the mismatched checkout. Commit prefixes identify the case in the fixture data.

| Scenario | Fixture commit | A | B | Pins Δ | C2 | Gate that holds |
| --- | --- | --- | --- | ---: | --- | --- |
| Unchanged canonical candidate | `ffa465251255` | Keep | Clears | 0 | Fresh | fresh |
| Unrelated narrative Markdown | `a99d3e9cc800` | Keep | Clears | 0 | Fresh | fresh |
| Passive research descriptor in a reviewed evidence location | `bdd6b26dd535` | Keep | Clears | 0 | Fresh | fresh |
| Add actual #422 Lighting research fixture | `95eb064f7823` | Rotate | Clears | 0 | Fresh | A |
| Edit actual #422 research measurement helper after seeding it | `079b75dcf362` | Rotate | Clears | 0 | Fresh | A |
| Edit used A2 clear-edge harness | `4054c0a79114` | Rotate | Pin differs | 1 | Fresh | A/B |
| Edit authority-side tilted assessor | `a2db4b62ccda` | Rotate | Clears | 0 | Fresh | A |
| Edit transitive Mirror evidence helper | `e6085f050b0e` | Rotate | Clears | 0 | Fresh | A |
| Add actual QSP1 helper and its changed importer | `a18ef868ebfc` | Rotate | Clears | 0 | Fresh | A |
| Remove required A1 source-injection helper | `8490ed5b3b56` | Rotate | Missing pin | 1 | Fresh | A/B |
| Edit Vite configuration | `d6b6160f55d3` | Rotate | Pin differs | 1 | Fresh | A/B |
| Introduce comment-only optional npm configuration | `375a491be002` | Rotate | Clears | 0 | Fresh | A |
| Introduce empty nested fixture package manifest | `cc095a0772ba` | Rotate | Clears | 0 | Fresh | A |
| Use exact #422 package manifest | `dc65773d6994` | Rotate | Pin differs | 1 | Fresh | A/B |
| Change lockfile bytes only | `faac250ac331` | Rotate | Pin differs | 1 | Fresh | A/B |
| Edit Ground Glass candidate renderer | `06dee4882492` | Keep | Clears | 0 | Fresh | fresh |
| Edit candidate scene geometry | `17cc4dce6f62` | Keep | Clears | 0 | Fresh | fresh |
| Edit authority workflow | `70357877410c` | Rotate | Clears | 0 | Fresh | A |
| Edit hosted receipt-verification module | `2e1f85a077a0` | Rotate | Clears | 0 | Fresh | A |
| Request unavailable commit | `000000000000` | Invalid | Checkout | N/A | Hold | A/B/C |
| Add inert symlink inside listed fixtures | `8a6163667eba` | Rotate | C2 hold | 0 | Hold | A/B/C |
| Add uninitialized gitlink inside listed fixtures | `bce14d34698e` | Rotate | C2 hold | 0 | Hold | A/B/C |
| Change authority workflow executable bit only | `2b837bb5ec05` | Rotate | Clears | 0 | Fresh | A |
| Copy exact #425 compressed evidence file | `797db54b3b3b` | Keep | C2 hold | 0 | Hold | B/C |
| Present different checkout for requested main SHA | `ffa465251255` | Keep | Checkout | 0 | Fresh | B |

All 25 observed triples agreed with the declared expectations after the gitlink checkout was made clean. With the gitlink worktree directory absent, B rejected earlier on checkout cleanliness. Creating its empty directory left the index and commit unchanged and B then rejected the unresolved dependency. The missing-object case uses an all-zero requested SHA, not a real commit.

## Controls and limitations

- The data-only positive control adds inert JSON in the already classified `docs/render-quality/evidence/` location. Its C2 dependency digest remained identical to canonical main, as did the narrative-only case. In contrast, the Lighting fixture and measurement helper are under the pinned render-quality tree. B cleared both, but A rejected both. A second comparison enrolled the seeded measurement fixture only inside the disposable repository, then changed one newline in that existing helper. A again rejected. There is no proof that a general exemption for research modules or archives is safe.
- Separate changes to an actual assessor and a transitive dependency each caused v2 to reject canonical dispatch. The latter is the Mirror evidence helper imported by `fetch-a2-test-sources.mjs`, which the historical replay module imports. The QSP1 control used the actual changed importer and new module together. The rejection establishes that the importer changed inside v2's authority inventory. It does not establish that the new module would independently be bound by that inventory after a transition.
- The `.npmrc` contained only a comment. The nested manifest contained only `{}`. Neither case executed configuration or changed package resolution. The observed A rejection supports retaining the existing conservative rule. A passing B alone cannot establish runtime independence.
- Current canonical main already has 76 reviewed dependencies changed from immutable `7d781fc9592dc976c7c6185ca4228167abfda0f4`. This explains **Fresh** for a main-plus-docs tree. In a separate historical-baseline-plus-docs control, commit `84a0ba9ba97d09d4465bfb89e4534de5beee6ce6` and tree `3e764949031b69c66d7db5c56d7fc2aa0fc19095` gave `A2_EXISTING_QUALIFICATION_REUSABLE` and zero reviewed changes. No historical receipt was issued or admitted.
- The workflow mode experiment changed only `100644` to `100755`. C2 treats both regular-file modes as recognized, and A detected the mode change. Symlink and gitlink controls each independently returned unresolved in C2. The real #425 archive had the same pin tuple as v2 but stopped before B compared it. No evidence supports a blanket archive exception.

## Reproduction

Use the ordinary v2 source functions in a disposable copy for each synthetic commit. Set the disposable candidate repository's canonical tracking ref to that commit and supply a fixture registry containing v2 as the one active source. Run the three calls below. No network is necessary once the canonical, v2, #422, #423, #425 and historical Git objects are available.

1. Call `resolveA2Authority({repositoryRoot, dispatchSha, registry, issuedAt, issuing:true})` from the fixed v2 checkout with the prospective commit.
2. Run `node "$V2/scripts/ground-glass-a2/candidate-execution.mjs" verify "$CANDIDATE" "$SOURCE"` with the candidate checkout and exact requested SHA.
3. Call `classifyA2Candidate({repositoryRoot, candidateSha})` from the fixed v2 checkout and inspect its decision, reason, changed paths, unknown paths, tree and dependency digest. Compare the 27 v2 and candidate input blob IDs separately via `git ls-tree -r`.

The fixture harness records the edit and exact source identities for each case. It uses empty or inert changes except for exact already published source blobs copied as data. The independent A, B and C results describe local planning evidence only.

## Existing regression and discovery checks

On canonical `ffa46525`, the authority profile (12), current dependency profile (17), hosted candidate (34), qualification source (1), historical profile (10), retained archive (4) and candidate assessment (4) Vitest suites passed, 82 tests in seven files. To reproduce, run the matching files under `src/tests/unit/` with `npx vitest run`. The [immutable replay](01-current-contracts-and-execution-graph.md#historical-replay-observed-locally) separately executed the frozen evaluators on retained bytes.

On a clean disposable checkout of `ac7645351468b0a8a2e8a0d5b1e4939cb12b9017`, use Node 24.3.0 and the unmodified lock. After `npm ci --ignore-scripts`, run the actual Playwright CLI with `test --config=playwright.rq3a.config.ts --project=chromium --workers=1 --retries=0 --list` and the three fixture names from the capture command. It listed three tests in three files. A separate cold `DEBUG=vite:deps node node_modules/vite/bin/vite.js optimize --force` explicitly listed `src/tests/render-quality/lighting/index.html` among the crawl entries. This invokes the optimizer directly for visibility. Discovery does not prove runtime execution of all discovered modules. Neither check started a GPU capture.

## Fixture identities

These local objects were created with author and committer `AS1 Fixture <as1@example.invalid>`, both dates `2001-01-01T00:00:00Z`, and the case name as commit subject. The historical Markdown control used subject `original scope narrative`. The measurement seed used `seed research measurement`. Append edits add one newline. Copy edits use the exact blob at the indicated source.

| Case | Edit | Commit and tree |
| --- | --- | --- |
| canonical-reference | `[]` | `ffa46525125531cdb60de98073326e258aa80bc0` / `f3fc60ab1d107c5f3a7e3321b44494793801fbc5` |
| documentation | `[["put","docs/testing/as1-narrative.md","AS1 narrative.\n"]]` | `a99d3e9cc80002d4cd8f51daaae7cfa52c2111ea` / `8421a665b5cb36721583f821a131574c05337b74` |
| declared-passive-research-data | `[["put","docs/render-quality/evidence/as1-fixture.json","{\"descriptor\":\"illustrative-only\"}\n"]]` | `bdd6b26dd5356609d96e323d2fb88c52bde73d86` / `7dc8b1e1f5950e29fda79d0f93d96facbfcc8ae5` |
| research-fixture | `[["copy","src/tests/render-quality/lighting/fixtures.ts","08111f742359f6b81a08df762929cd88151b950d"]]` | `95eb064f782391ddd263f71eb245377d016cc37d` / `e743dfb0517fb2d5e704c8606efbbab68232e2bf` |
| research-measurement-helper | `[["append","src/tests/render-quality/lighting/measurement.ts"]]` | `079b75dcf3629ee719a384d399b3fbdc4b51b91d` / `e3c28037555b32d73f0f97b4ff22158f64951088` |
| a2-fixture | `[["append","src/tests/e2e/fixtures/ground-glass-a2-clear-edge-harness.ts"]]` | `4054c0a79114b8a73a750a07727cedea3948723c` / `f27b59d9ee3af7e79e5e28d7cf694fcd0aff6401` |
| trusted-assessor | `[["append","scripts/ground-glass-a2/assess-tilted.mjs"]]` | `a2db4b62ccda9336c54867b80b0db8706a81bb9a` / `25e4881d9d74a0d7bdfcdfeeb5f658fa1d7e6707` |
| transitive-trusted-helper | `[["append","scripts/mirror-shift-run-evidence.mjs"]]` | `e6085f050b0edf68c55de1673d06ea39403c7af4` / `90c3ef6e74f66eb94a2cc3f600d45d1f06c3e621` |
| new-imported-helper | `[["copy","scripts/mirror-shift-run-evidence.mjs","e1e197a7318ef82a2d521d9342414a83aa0ef128"],["copy","scripts/rq1a-source-profile.mjs","e1e197a7318ef82a2d521d9342414a83aa0ef128"]]` | `a18ef868ebfc8c4b0ba18cac8de22c5eb40c859d` / `592e1cbac451abbd4832bf2635f9ebfbafa58768` |
| remove-required-helper | `[["remove","scripts/ground-glass-a1/source-injection.mjs"]]` | `8490ed5b3b56ca92edbeb5f5863041c712c683ed` / `0350e626b035978601a14e944eb782f2da5eb051` |
| changed-vite | `[["append","vite.config.ts"]]` | `d6b6160f55d3654e8fd0e16d087a48131253d4db` / `102fe58e57480eb157f2c4f31e7ea15bcb97b3c7` |
| new-optional-config | `[["put",".npmrc","# AS1 inert comment\n"]]` | `375a491be002e8207c59a59703e7fbd26150c05d` / `f4808ed309f05a159e6b023ea1b073383fbc513b` |
| nested-package-in-listed-fixtures | `[["put","src/tests/e2e/fixtures/package.json","{}\n"]]` | `cc095a0772ba3aa2853067d7ee2f5519fa98183b` / `06ecd2cfc1a7d4728f1df5045c0a3562c81c5ac5` |
| reviewed-rq1a-package | `[["copy","package.json","08111f742359f6b81a08df762929cd88151b950d"]]` | `dc65773d69948c66929c8cf975fc946b3bbd1cfc` / `3732e88d248658e051a96613304dc00f33d05e6f` |
| lockfile-bytes | `[["append","package-lock.json"]]` | `faac250ac3317ad71951d9066ae314d45fe7679e` / `f11fe08bbc98fe358b724b5506a406a825b3ec64` |
| candidate-renderer | `[["append","src/render/GroundGlassRTT.tsx"]]` | `06dee488249239e885417bf4c339de28ccc9a2ff` / `ccbfea44e49b0f38e01e7bbb0b1237506d32c0ca` |
| candidate-scene | `[["append","src/scenes/architectureForegroundGeometry.ts"]]` | `17cc4dce6f62ad6d8f83bf6b358fb61a925c062b` / `e3074dec2f0fa6d1a59acbe75ee697bdb67a05c8` |
| authority-workflow | `[["append",".github/workflows/a2-qualification.yml"]]` | `70357877410ce2cef3d945002e044cf5c3b31c5a` / `8daf008c60c6b8dad41a259109964e034ec7ee53` |
| receipt-policy | `[["append","scripts/ground-glass-a2/hosted-candidate.mjs"]]` | `2e1f85a077a07e1c07d686438f9f6c2f607bfd58` / `8e9a6a55603ec4e440c2ffa375529549642f4a53` |
| unknown-object | `[]` | `0000000000000000000000000000000000000000` / `unavailable` |
| symlink | `[["link","src/tests/e2e/fixtures/as1-inert-link","as1-absent-target"]]` | `8a6163667eba1f0b2d2078df16752b7c5c3e13ff` / `494ac7964b807a47909914d900d12feac5612be1` |
| gitlink | `[["gitlink","src/tests/e2e/fixtures/as1-gitlink","08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a"]]` | `bce14d34698e92cc72613354e3f8d48060981953` / `fe69688f3828c2707377fd8c0c557160a14bbdcb` |
| mode | `[["execbit",".github/workflows/a2-qualification.yml"]]` | `2b837bb5ec058218745eff2def31363f48ddd503` / `d329f7af0342a60e6e9fdcf13c98bdfd50009d56` |
| archive-unknown | `[["copy","docs/render-quality/rq1b0/f06-review-fix.json.gz","a7e79fb668f589294894601babbb759a795ab3d6"]]` | `797db54b3b3b990dab0b5acfa69a0ebed59d79ad` / `4fba1dc61854eacd0dfffddac4cdee6b8d12ed9c` |
| wrong-candidate-checkout | `[]` | `ffa46525125531cdb60de98073326e258aa80bc0` / `f3fc60ab1d107c5f3a7e3321b44494793801fbc5` |
