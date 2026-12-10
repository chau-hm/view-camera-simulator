# E08 re-acquisition on the accepted F06 contract

The original E08 producer used the old dataset arm. Under the corrected parent API a post-blit stage read can precede the parent's accepted PNG by several frames. Matching the aperture, request and pixels alone would allow a false join. The [original observations](standard-webgl2-playwright.json.gz) remain historical, with clean producer `44faa7dabaa8fba8fdd32666e8d4f222f7f96c69` and archive SHA-256 `3b21df0b9dfdbc1e2347a4671c8dc15c9b99b8935221e1d46a49a5bd58c70499`.

## Ownership and sampling

The child branched from #425 at `ff75412c9e942a277e3ab7e32a87de0208eac395`. Integration commit `73e23e6ddfe027d4e3435748c6159ce5a0231b6e` incorporates the independently accepted parent `a7e79fb668f589294894601babbb759a795ab3d6`. The dedicated Vite server checks the exact renderer and parent harness digests and requires each injection site to occur once. Neither tracked source was edited.

A fresh parent request is issued for each experiment, including a repeat at the same aperture. The [transaction](../../../src/tests/render-quality/lighting/e08Transaction.ts) starts only if the parent accepts the arm. Its receipt binds token, variant, request, renderer, runtime owner, allocation, aperture and fixture subject. At the source draw the hook checks that receipt against the actual mounted plane and target before substituting any material. It restores the original material and disposes the temporary shader in a finally block. Each authorized candidate repeats the same intervention through the real Standard draw chain.

After the display blit the probe synchronously copies numeric values into one provisional slot for that source draw. No render target is retained. Failed frames, cleanup, owner changes and consumption invalidate the transaction. An ordinary successful frame without an accepted parent PNG drops the provisional sample and leaves the arm active. On acceptance the source draw, stage sample, parent completion and PNG must have the same frame identity. The runtime request, renderer, resource and owner must agree. Each run has its own ID, distinct from the one-use capture token. Readback restores framebuffer target, viewport, scissor, dithering and diagnostic counters. Direct canvas samples agreed with the PNG after readback. The full ordinary F06 PNGs matched the accepted parent's standalone captures.

## Integrated observations

New clean producer `dcdc9c294e101e853143fa82f42d40ff242c3b5f`. All draws used Chromium WebGL2 on one ANGLE SwiftShader host, 150 mm lens, 8,890 mm plane, Standard quality and processed Raw orientation. Browser DPR was 1, configured and observed renderer DPR 1.5. Both backing scales were 1.5. The mounted 500 × 400 logical canvas had 750 × 600 backing pixels, matching the default framebuffer and decoded PNG. All five intermediate targets measured 638 × 510 at scale 0.85, rounded without clamping.

| Variant | Aperture | Request ordinal | Accepted frame ordinal | Earlier provisional samples discarded |
| --- | --- | ---: | ---: | ---: |
| Known quadrants | f/11 | 2 | 10 | 1 |
| Known quadrants | f/22 | 3 | 29 | 0 |
| Wrong-input GPU intervention | f/22 | 4 | 56 | 2 |
| F06 initial | f/11 | 2 | 9 | 2 |
| F06 stopped | f/22 | 3 | 25 | 2 |
| F06 restored | f/11 | 4 | 45 | 1 |

Controls used renderer `42a6b23c-fb38-484d-a58d-b2b21c0db1e7`. Ordinary F06 used renderer `d2d24206-68c4-4f58-9c4e-956a29cb46b5`. The [supplementary archive](standard-webgl2-integrated-review-fix.json.gz) contains each run ID, arm receipt, source digests, scoped completion, stage words and PNG under its own Playwright attempt. Its SHA-256 is `f7317b95a9eb6f8f716e25acab78433da789f46f158d2b0f5e268cc7c6314f61`.

All 16 known texels matched the predeclared quadrants at each aperture. All 12 sampled channels per known draw rejected the extra sRGB encode. Each incorrect Raw mapping rejected 16 texels and swapped channels rejected four. The GPU intervention changed one quadrant and failed the unchanged known-input reference at four texels. Synthetic controls rejected an adjacent completion, stale request, different renderer or allocation, missing parent acceptance, and token reuse. Mutating a recorded target width failed resolution validation. A real later f/11 request refused an earlier known-input arm and its unprobed parent PNG matched the stock plane byte-for-byte.

For each ordinary F06 observation, 36 matched texels gave source and far RGB (40,40,39), zero near alpha and zero signed CoC. Depth agreed with the projected first hit within 9.60 × 10⁻⁹. The same camera, target identities and film factors were observed across the pair and restoration. Bound gain changed from 0.966538913 to 0.241634728. Composite, backing and PNG witnesses were (39,39,38) and (10,10,9). On return to f/11 the stage texels and full PNG restored exactly. The three v2 manifests each contain 1,620 valid opaque ROI pixels.

The independent evaluator reproduced a gain ratio of **0.25**, weighted numeric output ratio of **0.255031**, and sRGB-decoded display-linear ratio of **0.149005**. The [H1–H6 dispositions](04-throughput-discrepancy-disposition.md) therefore hold for this witness. The Standard copy preserves the sampled numeric values into an sRGB-described canvas. Decoding that output has a measurable consequence for display luminance. The intended product response has not been established by this experiment.

## Verification and remaining decisions

With the locked dependencies and Node 24, run the following from the repository root. The [verifier](../../../src/tests/render-quality/lighting/verifyE08Archive.ts) checks the clean producer's Git blobs, attempt-local identities, sources, framebuffer formats, coordinates, raw stage words, independent assessment, PNG bytes and F06 ROI statistics.

```sh
node_modules/.bin/vite-node --config vitest.config.ts \
  src/tests/render-quality/lighting/verifyE08Archive.ts dcdc9c294e101e853143fa82f42d40ff242c3b5f
```

The focused run passed 60 tests. Both serial research browser tests passed with zero retries. Lint, TypeScript, production build and bundle isolation passed. The [PR handoff](https://github.com/chau-hm/view-camera-simulator/pull/426) records hosted checks against the reviewed head. The [original hosted run](https://github.com/chau-hm/view-camera-simulator/actions/runs/48352922532) had 24 historical profile failures. Its local Affected counterpart also had eight timeouts. Those results describe the original stack.

Close the bounded E08 investigation. E01, the F01 fixed-coupon intensity intervention, is a suitable next display-domain baseline. A separate Standard output-color review would first need an intended display response, teaching-scene exposure and appearance requirements, and current browser and optical qualification. No production correction is proposed here. Parent PRs #425, #422 and #423 remain separate integration gates. Reconciliation of QSP1 with canonical main's A2 authority belongs upstream.
