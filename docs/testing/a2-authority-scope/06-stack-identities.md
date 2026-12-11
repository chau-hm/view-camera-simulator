# Integration source identities

The following records separate actual Git objects from path-only comparisons on conflicting merges. The authority and candidate checks use pristine enrolled v2. A feature head is not itself a canonical dispatch. Positive B below means verify-only. None of these objects has a new C3 receipt.

## Actual objects

| Source | Commit, tree and ordered parents | Absolute C2 | First v2 capture preflight result |
| --- | --- | --- | --- |
| v2 | `08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a`<br>`6de49b7abfbbf657f6a38025513ce67a18874cf3`<br>`51a72616fd02038e919beb5d4ee91b95781d0fe7` | Fresh, 68 required, 0 unknown | `clean exact capture tooling` |
| prior main | `5e0d753b32df7c539f024a020d6801872764f230`<br>`a74d61222d3a6d0ae8380bb4508337bb8173a4cf`<br>`64fd420d8a0efe41a34b24a5a7ab5e3b00df0ba2` | Fresh, 72 required, 0 unknown | `clean exact capture tooling` |
| canonical main | `ffa46525125531cdb60de98073326e258aa80bc0`<br>`f3fc60ab1d107c5f3a7e3321b44494793801fbc5`<br>`5e0d753b32df7c539f024a020d6801872764f230` | Fresh, 76 required, 0 unknown | `clean exact capture tooling` |
| QSP1 head | `e1e197a7318ef82a2d521d9342414a83aa0ef128`<br>`b2633a28e27a6593206e319ec0cd3df3b1c9cf34`<br>`77399d2a40bee2885fd6b024745f4ec449ee7863` | Fresh, 82 required, 0 unknown | `clean exact capture tooling` |
| prior 422 head | `08111f742359f6b81a08df762929cd88151b950d`<br>`0015f3233c15339bcc905f726b108e66626a1684`<br>`2a56ef0537613dff4e0a6ee0e72b46d715ea4730`, `17a313f3fccf7da0977330fd85fd28479637ee94`, `99f17a7e267a35be0d044086c5618606855f449a` | Fresh, 63 required, 0 unknown | `a2-capture-tooling-unreviewed:scripts/ground-glass-a2/capture.mjs` |
| current 422 head | `ac7645351468b0a8a2e8a0d5b1e4939cb12b9017`<br>`189513ea4d19ecb06bff824c0c1f9f01a3c42a09`<br>`08111f742359f6b81a08df762929cd88151b950d` | Unresolved, 75 required, 2 unknown | `a2-candidate-dependencies-unresolved` |
| 425 head | `a7e79fb668f589294894601babbb759a795ab3d6`<br>`5dfeb5ffa68f6f66274bc2db21c9d5040b27b470`<br>`b2db773732174686b729686497b9ba0ba5aacac6` | Unresolved, 71 required, 2 unknown | `a2-candidate-dependencies-unresolved` |
| 426 head | `52594bb7bb4f925b78a197b51d2b72985739dee5`<br>`bd5017082dba75337a6780660ca50436a69b25d4`<br>`dcdc9c294e101e853143fa82f42d40ff242c3b5f` | Unresolved, 81 required, 4 unknown | `a2-candidate-dependencies-unresolved` |
| 427 sibling | `823b7773ec1cf0bfef45ac870d676efa488edd57`<br>`189513ea4d19ecb06bff824c0c1f9f01a3c42a09`<br>`91c1751be15f1f4a8f0e4976255ac9d222031811` | Unresolved, 75 required, 2 unknown | `a2-candidate-dependencies-unresolved` |
| 429 stack | `46d83ad9e3450095c8269c77a57ef4cfd51113c2`<br>`93211f50716518e763135eb53d6ec349130689db`<br>`609c6caf716ce3fdae53ac8c9f09a06e2d3c6911`, `88d05dfc41df8f037b3799f2c8ce2fdd8b81316b` | Fresh, 68 required, 0 unknown | `a2-capture-tooling-unreviewed:scripts/ground-glass-a2/capture.mjs` |
| QSP1 +422 historical | `a8457fea5ee5bc97d26089518a82981132ecf448`<br>`725234c05e5bf31999080115004c5f5c9b6d2ac7`<br>`e1e197a7318ef82a2d521d9342414a83aa0ef128`, `08111f742359f6b81a08df762929cd88151b950d` | Fresh, 95 required, 0 unknown | `a2-capture-tooling-unreviewed:package.json` |
| QSP1 +422 +425 historical | `e21703c7e2a003fbf473e414bd04eb7050e0d4a3`<br>`dbcbf3ae5672aa7fa7b6356d2458661dd6fa1fdb`<br>`a8457fea5ee5bc97d26089518a82981132ecf448`, `a7e79fb668f589294894601babbb759a795ab3d6` | Unresolved, 103 required, 2 unknown | `a2-candidate-dependencies-unresolved` |
| QSP1 +422 +425 +426 historical | `f07ee5dcce536a7df82e81b2b2bed8ed97d604f4`<br>`a6e05199f0db1a72cc28d3800d36e9fdd054b496`<br>`e21703c7e2a003fbf473e414bd04eb7050e0d4a3`, `52594bb7bb4f925b78a197b51d2b72985739dee5` | Unresolved, 113 required, 4 unknown | `a2-candidate-dependencies-unresolved` |

The three historical integration rows use the earlier accepted QSP1 source on its prior main base and the original #422. Recomputing the Git merge trees from their ordered parents reproduced all three. Standalone research heads predate some current capture tooling. The historical integrated rows isolate the package delta. Neither set is a substitute for a repaired current candidate.

## Changes in authority and capture inputs

| Compared source | Changes versus predecessor, or versus v2 where specified | Consequence |
| --- | --- | --- |
| Main versus v2 | Identical A inventory SHA-256 `ac8ce5277b61c7ee3993d12f677a362bb3492f2a08c4a274227ec1500c5edfb9`. All 27 B entries match. | v2 can issue from observed canonical main. C2 still requires fresh evidence. |
| #423 versus v2 | A2 tree `e310cad2 → 26d8af9b`, Mirror `ead67018 → e60b8baa`, optional profile absent → `b4b28d32`. Successor inventory `69dfba899d4fa766f8c05bba34780f2b67341ccf9e37cc7b9b98ddce57c50454`. All 27 B entries match. | v2 cannot issue after those canonical changes. Main + #423 has two conflicts outside A/B. No resulting candidate exists. |
| Historical QSP1 + original #422 | Package `67632e46 → 77fa4ffd`, render-quality tree `161b23e8 → cc36c406`. Only package changes in B. | Changed A needs rotation. B rejects the package. |
| Historical + #425, then + #426 | Render-quality tree `cc36c406 → ae5c193e → e9ba72b0`. No additional B pin changes. | Each canonical step needs rotation. Two, then four gzip files are unresolved. |
| #427 and its squash onto original #422 | Same tree, different commit/parents. Its render-quality tree is `cd42a7bbf07b99261958560f5d08cbce325a88b2`. | No second sibling merge is pending. The two RQ1-B archive/checksum unknowns now apply to live #422. |
| QSP1 head + current #422 | Two conflicts outside A/B. Unconflicted path projection has the three #423 changes plus package and render-quality, A inventory `27872bb6aa747128895903f195a1b9d0a2a1984c3eaec561b842d34c75d4aabd`, only package differs in B. | This digest describes selected paths. There is no resolved full tree, C2 result, or exact authorized successor. |
| Current #422 + #425 or + #426 | Both conflict in `src/tests/render-quality/lighting/harness.tsx`, inside A. #426 targets #425. | No combined A digest. If all retained files survive, the unions contain four unknowns through #425 and six through #426. Recompute from the actual resolutions. |

## Historical transition and archives

#427 adds fourteen ordinary-CI owner rows. The separate feature manifest transition is `f7a5e8f5eb2dec49558452a696b207fa0e248e77 → e7101159ba3655b7104be819038f0d5b45f02c61`. The QSP1 combination textually constructs manifest `e4b127cc91a2d48c7872771b50d93e5478e802d1` from `c7b216ebcba56bf4ac75d24fa8b24c6f6c1a7e3f`. The helper and its test conflict. An automatically merged manifest cannot authenticate its own predecessor or routing. Preserve the older source eras and independently verify the actual combined bytes, row ownership, readers and mutation controls.

All six files below are mode 100644. #427’s verifier hashes the exact archive and checksum line before bounded 4 MiB decoding, then checks the records. The first F06 and E08 captures are hashed and the review supplements decoded. These are material inputs to research validation even though A2 uses different retained inputs.

| File | Git blob |
| --- | --- |
| `docs/render-quality/rq1b/SHA256SUMS` | `6bb882d4469999bf7daf8cb7b49d44f9f09cbe8f` |
| `docs/render-quality/rq1b/chromium-webgl2-records.json.gz` | `5236f105fa6e1433f43015c3e61464e310f9456f` |
| `docs/render-quality/rq1b0/chromium-webgl2-playwright.json.gz` | `5686ee07c8578a918b55e13d709226874b0b9859` |
| `docs/render-quality/rq1b0/f06-review-fix.json.gz` | `64eaa78552fa271fbcfed124e927263004aea14f` |
| `docs/render-quality/rq1b1/standard-webgl2-integrated-review-fix.json.gz` | `c4a65cb52c7d821de1445393ab5bb37afc574cdd` |
| `docs/render-quality/rq1b1/standard-webgl2-playwright.json.gz` | `403ebe88b97eeb240d4c6932382a01a56ac7ccf9` |

## Reproducing conflict and identity checks

In a disposable object-complete clone, use `git show -s --format="%H %T %P" <source>`. Run `git merge-tree --write-tree <left> <right>` on each ordered pair below. Nonzero status and reported conflicts mean its first output tree is unresolved. Do not use it as a candidate. The historical private merges can be reconstructed from the recorded parents if those local commit IDs are unavailable. For each clean checkout run the [three independent probes](04-isolated-proving-results.md#reproduction). Hash raw NUL-delimited `git ls-tree -z` bytes over the source-era required and optional lists. Inspect all B OIDs separately when C2 stops the CLI early.

| Left | Right | Observed conflicts |
| --- | --- | --- |
| Main `ffa46525` | #423 `e1e197a7` | Release eligibility helper and its unit test |
| #423 `e1e197a7` | #422 `ac764535` | Historical source helper and its unit test |
| #422 `ac764535` | #425 `a7e79fb6` or #426 `52594bb7` | Lighting harness |
| Main `ffa46525` | #422 `ac764535` | Six conflicts including release, historical and A2 tests |
