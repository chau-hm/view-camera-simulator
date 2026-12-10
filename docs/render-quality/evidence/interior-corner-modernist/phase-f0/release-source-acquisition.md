## Track B release-test source availability

**Local verdict** `RELEASE_TEST_SOURCE_AVAILABILITY_PASS`

| Checkout | Depth | Required history before preparation | Existing release tests |
| --- | ---: | --- | --- |
| Reviewed E.1 `fe31ee52f39b3880941ca960d09260a0384b89b4` | 50 | The selected commit was absent | 14 passed, 1 failed with `fatal: bad object 95743abeb325cb09ae24fbc77f6619ec4b837245` |
| Current main `e582eb023498b9bdc4b9cf396d1a2f572cdd2774` | 50 | All three commits and the workflow were present | 25 passed |
| Feature after the normal main merge `fe587dc57bd0135973e9d5e208d756e6efcaf7f0` | 50 | All three commits and the workflow were present | 25 passed with `CI=true` and 25 passed with `CI=false` |

Each checkout used a fresh object database and had no alternates. The reviewed E.1 checkout fetched directly from GitHub. The two later shallow packs were served from the same canonical repository's local object database using Git's file transport and explicit verified source SHAs. The integrated checkout's two parents were the reviewed E.1 head and current main. The selected, issuer and older-application revisions occur at first-parent positions 61, 67 and 68 of the earlier feature, and positions 14, 20 and 21 of current main. The merge's second-parent history brought the required segment inside the hosted depth.

Before running the integrated test, `git rev-list --first-parent` returned 36 commits for the selected revision and 30 for the issuer. The first eight selected revisions included the exact selected, issuer and older-application commits in the expected order. The issuer workflow resolved to Git blob `a96e4488a35ea3b6c50a7d1acfe99b2d1165c0b6`, with SHA-256 `2e0f454a78ae5cc6c3f79c6241dd86b0f2f86a45ed8319b5add4c060be57f239`. Ordinary CI preparation fetched missing A2 producer sources in the integrated checkout after these release-test objects were already verified.

```sh
git fetch --no-tags --depth=50 <canonical-url-or-file-transport> <exact-source-sha>
git checkout --detach FETCH_HEAD
git rev-parse --is-shallow-repository
test ! -e .git/objects/info/alternates
git rev-list --first-parent --max-count=8 95743abeb325cb09ae24fbc77f6619ec4b837245
git rev-list --first-parent --count 95743abeb325cb09ae24fbc77f6619ec4b837245
git rev-list --first-parent --count 4a3690929ada22e7c9d71d600456552e52ab451b
git rev-parse 4a3690929ada22e7c9d71d600456552e52ab451b:.github/workflows/qualified-artifact.yml
git cat-file blob 4a3690929ada22e7c9d71d600456552e52ab451b:.github/workflows/qualified-artifact.yml | shasum -a 256
npm test -- --run src/tests/unit/deployProduction.test.ts
CI=true npm test -- --run src/tests/unit/deployProduction.test.ts
```

The existing real-history assertion and expired-evidence rejection controls ran unchanged. Main integration supplied the required release-test objects, so Track B has no separate prerequisite PR. Exact-head hosted results are tracked separately. [Original hosted feature validation](https://github.com/chau-hm/view-camera-simulator/actions/runs/48357316955/job/148494919370) · [Current main CI](https://github.com/chau-hm/view-camera-simulator/actions/runs/48347253795)
