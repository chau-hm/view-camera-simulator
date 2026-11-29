# A2 — Courtyard render extent: dormant support

**Status: dormant; extended courtyard clipping is not enabled or qualified.** Architecture + Foreground and every other scene continue to use their existing render-bounds policies. This slice prepares a bounded declaration and request-side plumbing; it does not establish the runtime evidence required to turn the declaration on. No teaching bounds, focus limits, optics, scene geometry, material, near-plane policy or legacy variance assertions are changed.

## Ownership and rollback

The scene-local v1 declaration in `architectureForeground.ts` encloses the courtyard and canonical teaching envelope in millimetres: min (−13000, −2000, −5000), max (13000, 4000, 17000). It is a conservative candidate, not a physical camera clip. Actual schema-1 mounted courtyard subtrees for seeds 284719, 1 and 4294967295 fit within it in focused tests; the complete subtree Box3 includes transformed and instanced geometry and is deliberately conservative. This does not establish photographic participation, first-hit visibility, or an ownership-bound certificate for arbitrary future assets.

The existing Ground Glass profile boundary remains the owner of render bounds. Its courtyard resolver explicitly falls back to canonical bounds when the declaration is absent, disabled, ineligible, unsupported, or requested without a qualified mounted-identity/lifecycle witness. There is no public control and no activated extended policy. The ordinary camera still obtains the near/far range from `getGroundGlassClipRangeWorld`: near 0.01 m and far `max(4 m, maximum camera-forward bounds depth + 1 m)`. No new constant far plane is installed. Dormant request plumbing is not evidence that a valid extent can currently be activated; the associated lifecycle, variation identity and stale-frame checks remain release gates.

Removing the declaration and dormant request plumbing is a direct rollback. No geometry is hidden or changed. The mounted-identity gate must not be removed before a witness is bound to the actual registered asset, its material-variation identity and subject lifetime.

## Baseline and visibility evidence

The current-main baseline is `e41d675aff3da1317d1ccbf173df299e5c1d9fe2`. A1 retained-evidence focused tests passed 24/24. A real seeded (284719, schema 1) stress-state Chromium WebGL2 capture used a 655 × 524 target and a 0.01–13.53 m clip; it observed the processed and genuine bypass pass sequences. Reset and calibrated browser baselines have not been captured in this slice.

A current-source rerun of the historical 80 × 64 ray survey, using unseeded mounted geometry, compared legacy 13.53 m against an experimental 17.4 m far plane. It is a CPU geometric comparison, not an enabled production policy or raster qualification:

| State | Far-clipped → environment | Subject preserved | Existing environment preserved | Open preserved |
| --- | ---: | ---: | ---: | ---: |
| Reset | 393 | 3492 | 280 | 955 |
| Rise 20 mm, tilt 2°, focus 6830 mm, f/11 | 395 | 2580 | 286 | 1859 |
| Rise 20 mm, tilt 6.6°, focus 7750 mm, f/11 | 394 | 2606 | 274 | 1846 |

Film/NDC X/Y differences were zero for these survey states. These are unseeded geometric observations; they do not prove current matched extended-policy raster output, movement extrema, occluder correctness, or policy transition freshness. The actual extended clip has not been applied to the production renderer in this slice.

## Independent depth and optical reference

Current WebGL depth uses Three.js r187 `UnsignedIntType`, mapped to `DEPTH_COMPONENT24`. The older A0 auxiliary capture packed depth to 16 bits and cannot establish current D24 precision. For a perspective depth at axial distance `z`, near `n`, far `f` and `L = 2^24 − 1` depth intervals, a local full-code spacing is approximately `z²(f−n)/(n f L)`; nearest-code error is at most approximately half this away from clip boundaries. At 13.8–15.622 m for the candidate range, this is approximately 1.13–1.46 mm per code. This excludes raster interpolation, pixel-center/edge and shader arithmetic errors, which must be bounded independently.

For tilted film, a parallel-plane CoC formula is not sufficient. A bounded independent reference can construct the Gaussian image point from the known world surface point, lens center, lens normal, focal length and aperture, trace aperture-boundary rays to the actual film plane, and measure the resulting footprint in film coordinates. Depth uncertainty should be propagated along the actual pixel-center ray and combined with output half-float quantization. These are analytical expectations, not measured A2 GPU acceptance results. Stable interior first-hit points, 24-bit-capable depth readback, actual rendered CoC/footprint and boundary behavior are still required.

## Historical A1 and current qualification

A1 retained records and their capture-time identities remain intact. The historical validator verifies the immutable byte-equivalent A1 merge source and keeps the currently executed historical comparators pinned. In shallow checkouts prepare the source before running A1 tests:

```sh
node scripts/fetch-m7k-execution-source.mjs --sha=e41d675aff3da1317d1ccbf173df299e5c1d9fe2 --verify-path=src/render/GroundGlassRTT.tsx
npm run test -- --run src/tests/unit/a1RetainedEvidence.test.ts src/tests/unit/a1IntegratedEvidence.test.ts src/tests/unit/a1IntegratedFullEvidence.test.ts src/tests/unit/groundGlassA1SourceInjection.test.ts
```

The historical source-injection test tests A1's historical renderer, not a current A2 producer. A separately identified current producer and fresh A2 runtime observations are still required; historical A1 frames cannot qualify an extended policy.

Before activation, independently establish: ownership-bound mounted extent validation and its invalidation; request transitions in both directions with stale-frame rejection; actual effective clips, projection/inverse and resource/diagnostic semantics; matched reset/calibrated/stress and movement-boundary captures; first-hit and raster recovery; independently bounded depth, tilted CoC and local blur/depth rejection; compatibility cases; and the variance assertion disposition under both policies. No A2 extended-policy evidence is claimed here. Broad E2E and native WebGPU are not qualified by this work.

## Internal activation pilot — reset evidence, optical gate incomplete

The prior dormant state above is historical. The current test-only development route can request a mounted-ownership-validated courtyard extent; the ordinary production default remains legacy. The registered RTT subject supplies a lifetime-bound witness, and the host must issue a fresh semantic request before the renderer applies the validated bounds. The actual WebGL2 reset transition on clean capture source `7b31142486b216a379f2a57ace237bb1e4afb334` completed legacy → extended → legacy at near/far 0.01/13.53 m → 0.01/18 m → 0.01/13.53 m, with distinct request IDs and the same renderer generation. The 18 m range is calculated from the declaration and camera pose, not a global constant.

All six raw/final samples passed current-target provenance; substitution of the legacy frame for extended and the extended frame for returning legacy was rejected. The 80 × 64 actual-camera ray ledger found 393 clipped-to-visible samples, with all remaining classifications and nearer sampled hits unchanged. The corresponding 393 sampled raw raster pixels changed and moved from clear legacy depth to non-clear extended depth. These sampled observations are not a full-image occlusion proof. Canonical captured camera state matched; broader canonical optics, composition and movement-extrema checks remain required.

The test-owned RGB24 capture queried the actual WebGL2 attachment as 24 bits. A separate known-depth fixture exercised 16 depths and clear depth, passing with maximum error 5.7742e-8 after fixing clear-depth overflow. This fixture result is not an independent proof of every attachment and packing error term in the application.

**Reset depth and CoC remain unqualified.** At the exact common-surface hit, the predeclared one-code depth oracle rejected the legacy depth (9579.1916 mm measured versus 9578.4998 mm ray hit), and the independent CoC oracle rejected legacy and extended values. At 150 mm, f/11 and 9490 mm focus, its expected signed diameter was +0.00202343 mm; legacy measured +0.00201607 mm and extended +0.00200844 mm. The plausible effect of float32 inverse-projection cancellation requires an independently established error budget; no acceptance tolerance was tuned to these observations. No tilted or full A2 release qualification is claimed. Historical A1 records and the default legacy policy remain unchanged.

## Depth precision and request-integrity closeout

**Current status: A2_QUALIFICATION_BLOCKED.** The previously recorded RGB24 one-code/CoC failures above remain historical. Main subsequently changed the RTT and DOF shader for Mirror Shift; a fresh reset capture on `2e2c4ff5aade526f0cc5981562187c991e362ffc` uses the integrated renderer. Later main integration changes only Shelf Swing registration and does not alter the captured foreground rendering path. Default production clipping remains legacy; the pilot is internal and development-only.

The test-owned readback now uses `texelFetch` and `floatBitsToUint`, storing the sampled binary32 bit pattern as little-endian RGBA8. A separate WebGL2 known-depth fixture passed exact bit roundtrips for 26 values including clear and adjacent near-clear samples; the actual framebuffer reported 24 depth bits. The sampled float is a direct observation, **not** a direct read of the integer D24 attachment code. A separate diagnostic draw executes production shader functions to observe reconstructed position and pre-storage CoC; it is not itself the production pass.

For the selected constant-depth interior triangles, sampled depth differed from independent first-hit projection by +0.266 D24-equivalent code (legacy common), −0.626 (extended common), and +0.511 (extended recovered), within the conservative full-code allowance plus separately accounted binary32 sample conversion. Captured inverse-projection FMA/separate-operation candidates contain the observed reconstructed positions. Stored CoC differs from observed pre-storage CoC by no more than one full binary16 ULP. These checks qualify only the individual measured stages and witnesses; they do not establish a general raster or shader error bound.

The independent neutral thin-lens CoC at the observed reconstructed positions is +0.002018956, +0.002012172 and +0.078822498 mm for legacy common, extended common and recovered respectively. The corresponding diagnostic pre-storage output differs by −1.6095e−6, −2.9535e−6 and −1.3083e−6 mm. The physical-footprint shader's image-point, covariance, eigenvalue, square-root and sign branches need a source-derived arithmetic interval; no such complete bound has been established. The evaluator therefore leaves Stage 3 unqualified and returns no complete-chain acceptance. These small numerical deviations do not by themselves prove a production defect or justify changing optics.

Request integrity is separately corrected: witness authority is scoped to an owning renderer mount slot, and the host checks effective policy identity at completion. Revoking an accepted extended witness rejects incompatible legacy completion and causes a fresh legacy request. A controlled test-only browser owner-replacement witness observed this behavior on WebGL2; it is not a natural navigation test. A fresh actual reset legacy→extended→legacy capture retained current frame provenance, both stale controls and sampled 393-cell raster recovery. Tilted response, complete compatibility and movement-boundary qualification remain future work; broad E2E and native WebGPU remain not-qualified.
