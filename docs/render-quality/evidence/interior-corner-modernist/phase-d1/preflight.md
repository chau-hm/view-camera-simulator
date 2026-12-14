# D.0 integration preflight

**`HISTORICAL_SOURCE_COMPATIBILITY_BLOCKED`**

The independently reviewed branch started at `baf13c2c27cbacee9ce64b636a37c559f60cc937`. A non-rewriting merge of remote `main` at `99f17a7e267a35be0d044086c5618606855f449a` produced `2289ac82d96c3f0bbae57b4d5adadda66e9e7a81` and includes [#421](https://github.com/chau-hm/view-camera-simulator/pull/421). The prior reviewed run reported historical object availability failures in A2 and Mirror Shift. [Hosted run 47671344415](https://github.com/chau-hm/view-camera-simulator/actions/runs/47671344415)

## Object availability

The accepted preflight in `scripts/fetch-a2-test-sources.mjs` authenticated these commits, tree IDs and capture blobs or precise seeded-browser profile dependencies on both checkouts. All the objects were already present in the local object store. The accepted implementation exact-fetches missing SHA-addressed objects before hosted Vitest.

| Required source | Identity | Authentication |
| --- | --- | --- |
| A2 Reset producer | `dc9f4983616e7b741e65f2c35fe01f9e8fd15908` | Capture blobs |
| A2 tilted producer | `6b95c8d15efd03cea603de8ae27887f9c765edd0` | Capture blobs |
| A2 seeded browser candidate | `7d781fc9592dc976c7c6185ca4228167abfda0f4` | Seeded browser profile |
| Canonical seeded browser candidate | `bd116ad2eb40959d298e6fa78c24a8907b1bdf37` | Seeded browser profile |

## Current-source compatibility

The same six suites ran on clean canonical main and the prospective integrated draft. They cover A2 Review Fix, A2 Compatibility, A2 Tilted Capture Source, Mirror Shift Run Evidence, Historical Evidence Routing and Historical Source Execution.

| Checkout | Result |
| --- | --- |
| Canonical main | 85 passed |
| Reconciled PR #418 before D.1 | 84 passed, one failed |
| Final integrated D.1 source | 84 passed, one failed |

The failure in `groundGlassA2ReviewFix.test.ts`, “accepts only the exact integrated source sets,” passes the current `HEAD` raw diff from the Reset producer to `isAuditedCaptureSourceDiff` and expects `true`. The Reset assertion fails first. The test builds the tilted producer diff from the same current candidate with its longer producer path set. These are current-tree authentication checks. The production source paths include all of `src/render`.

Against canonical main, this draft changes `InteriorCornerSubjectFactory.tsx`, adds the scene-local Interior Corner modules, and changes the pre-existing list of exact Interior Corner preview shadow exclusions in `TeachingLighting.tsx`. The A2 scene configuration, registry wiring, capture producer and shared camera and RTT code match canonical main. The exact raw diff nonetheless differs from the reviewed A2 records. The Mirror Shift workflow verifier passed, including its current-HEAD case and mutation controls, because its narrow pinned dependency list continues to authenticate. Historical routing and source-profile tests also passed.

The A2 historical evidence and CI owners should assess the distinction between fixture replay and current-candidate qualification in a separate infrastructure PR. This draft retains the tests, raw-byte criteria, producer identities, reviewed profiles and prior captures. The scene preview can be reviewed independently while the current-tree A2 gate remains blocked.
