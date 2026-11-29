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
# Independent reset optical acceptance specification (pre-confirmatory)

Decision for the bounded A2 pilot: qualify the reset CoC/footprint field as a source-resolution accuracy contract, with depth, optical calculation, and target storage errors reported separately. This is an engineering acceptance bound for the observed WebGL2 profile, not a proof for all GPUs or tilted configurations. It must be fixed before collecting any new confirmatory optical capture.

## Scope and physical scale

Use only the neutral Architecture + Foreground reference: focal length 150 mm, aperture f/11, no tilt/swing/body pitch, parallel lens and film planes, Standard Ground Glass, WebGL2, internal source target 655 × 524 over 127 × 101.6 mm of sampled film, with half-float millimetre CoC/footprint storage. Require actual fragment highp precision of at least 23 mantissa bits and query the actual target format. This contract does not qualify the RGBA8 fallback, another quality profile, an arbitrary driver, or tilted optics.

The source-pixel film pitch is `p = max(127/655, 101.6/524) = 0.19389312977 mm/pixel` (the two axes agree). Set the physical CoC-diameter error limit to `E_C = p/16 = 0.01211832061 mm`, equivalent to 1/16 source pixel. Set each footprint-radius error limit to `E_R = p/32 = 0.00605916031 mm`, equivalent to 1/32 source pixel. These are predeclared product accuracy limits derived from the actual film sampling scale; they are not fitted to candidate residuals. A 1/16-pixel diameter cap is substantially below one resolvable source pixel and still rejects wrong sign, zero blur and doubled radii at the required nonzero references below.

## Independent optical reference

Use lens-normal object distance `U`, not camera-forward depth, in millimetres. For parallel planes, calculate `v(U)=fU/(U-f)` and signed CoC diameter `C(U)=(f/N) × (v(F)/v(U)-1)`. Under the existing convention, foreground is negative and background is positive. The parallel circular footprint radius on each axis is `R=abs(C)/2`. Convert diameter to source pixels using `abs(C) × renderWidth/filmWidth`; convert each radius likewise. The 655 × 524 and 127 × 101.6 profile has equal X/Y pixel pitch.

Retain reset observations and report them with different meanings: at F=9490 mm, the common U≈9578.5 mm surface is near-zero (`C≈+0.00202343 mm`, about 0.01044 px diameter) and must be treated as sign-ambiguous; the recovered U≈14826 mm surface is a nonzero background witness (`C≈+0.07881970 mm`, about 0.40651 px diameter). A subpixel witness alone is not the meaningful-blur control.

For meaningful positive and negative response, add two reachable settings in the same public scene, keeping f/11 and choosing stable interior pixels on the existing parallel ground/building planes: F=3500 mm with a background hit near U=9578.5 mm gives independently predicted `C≈+0.38747523 mm` (1.9984 px diameter; 0.9992 px radius); F=12500 mm with a foreground ground hit near U=4700 mm gives `C≈−0.27486511 mm` (−1.4176 px diameter; 0.7088 px radius). The scene range is 3500–12500 mm in 10 mm steps, so both settings are reachable. Recompute from the actual retained first-hit point and actual lens normal during capture; these guide values only establish that the selected public states produce a meaningful signal. If the intended hit differs, derive its reference from that actual point before evaluating its GPU result.

## Error accounting and decisions

1. **Depth / first hit:** retain the existing measured D24 attachment, sampled binary32 bits, exact pixel-centre ray, and independent first-hit point. Preserve the current conservative full D24 code allowance and separately calculated adjacent-float32 sample-conversion allowance; do not infer an attachment integer code from the sampled float. Restrict the pilot witnesses to demonstrated constant-depth interior triangles or explicitly bound raster interpolation for any other surface. Convert the resulting view-depth interval along the pixel ray into an interval for lens-normal `U`.
2. **Position reconstruction:** preserve the current actual inverse-projection/camera matrices and independent GPU reconstructed-position observation. Require the existing matrix-pair and bounded binary32 separate/FMA candidate checks. Convert its accepted position interval along the actual lens normal. Do not call camera-forward depth the optical object distance, even though these axes align in the neutral reset.
3. **Physical CoC/footprint arithmetic:** evaluate the thin-lens reference at the observed GPU-reconstructed position for the isolated Stage 3 check. The test-owned diagnostic draw may report the production shader function’s output in a separate pass, but is not a direct observation of production shader registers. Require the diagnostic signed diameter to differ from the independent thin-lens result by at most `E_C`; require each diagnostic radius to differ from `abs(C)/2` by at most `E_R`. Separately compare the actual production target channels against the physical reference interval from steps 1–2, expanded by `E_C`/`E_R`. This is the bounded accuracy contract; do not add an output-fitted arithmetic margin.
4. **Storage:** for half-float targets, report the actual stored-minus-pre-storage delta and allow at most one full binary16 ULP at the value under test. For actual stored values versus the geometric-hit interval, expand the depth-propagated optical interval by the independent accuracy limit plus one full output ULP. Keep this storage allowance separate from Stage 3. If the actual target is another format, derive its code step from that runtime format and qualify it only if the step can satisfy this same contract.

At the near-zero common reset witness, compare absolute CoC/radius errors and finite/valid state; do not assert a sign when the reference interval intersects the `±E_C` ambiguity band. Outside that band, require the physical sign. For every parallel-plane witness, require finite nonnegative axes, `major >= minor`, each axis within its independent radius interval, and symmetry `abs(major-minor) <= 2*E_R` plus the two actual storage ULPs. Require `2*sqrt(major*minor)` to agree with the signed-CoC magnitude under the same derived bounds. Orientation is immaterial for a circular footprint. Reject invalid, negative-radius, NaN/infinite, swapped/contradictory or out-of-range data.

## Negative controls

Run candidate and controls through the same evaluator and record the mutation as synthetic comparator evidence, distinct from GPU capture evidence. At the meaningful background and foreground references, flip the sign and require rejection; set CoC and both axes to zero at the background reference and require rejection; multiply both axes by two and require rejection; set contradictory axes (for example expected major with zero minor) and require rejection. Also mutate a sampled-depth word, pair a projection with the wrong inverse, and substitute a different surface-depth identity; the existing depth/reconstruction/provenance checks must reject these before a CoC pass can be claimed. Preserve current actual D24 and storage checks. These controls detect sign, collapse, excessive blur, anisotropy contradiction and incorrect geometry; they do not establish shader arithmetic precision by themselves.

## Limits

Passing this contract supports the bounded neutral reset optical field and the stated public focus settings only. It does not qualify an arbitrary scene, nonparallel planes, tilt/swing, native WebGPU, other attachment precision or fallback storage. Keep the original RGB24/one-code failures and all prior successful measurements as historical evidence. Do not change production optics unless the same evaluator shows a concrete defect outside this independently fixed contract.

## Historical stability checkpoint attribution (current round)

**INHERITED_BASELINE_FAILURE for the reproduced checkpoint; the qualification gate remains unresolved.** The unchanged `ground-glass-dof-stability.spec.ts` first stress assertion used rise +20 mm, tilt +6.6°, focus 7750 mm, f/11 and Standard quality. On local Darwin arm64 with Node 24.3.0, Playwright 1.61.1 and Chromium 149.0.7827.55 (1100 × 740, DPR 1), current main `44b8eef0c4de43b480e988d30a85e8b46480be99` and A2 legacy `0224785c6d8ee5b8052156b661f3fe63405f58b6` both produced exactly 3304.118327700855 against >3313.0145688308367 with the retained hosted-failure seed 2326068016/schema 1. The other stability transition passed in each run. An external test-only HTTP redirect selected this recorded failing seed; the spec and application were unchanged. The same values occurred in hosted feature attempt 1; hosted attempt 2 used a different random seed. An unseeded main pass and feature failure used different random seeds and cannot establish attribution on their own.

This establishes that main contains the reproduced failing checkpoint. It does not prove the physical cause, current-frame optical behavior at the failed checkpoint, or cross-OS adapter equivalence; hosted Linux main skipped this specific step. Neither the existing variance threshold nor the test was changed, and this inherited failure does not satisfy the browser qualification gate. The comparison, redirect and failed attempts are retained in the incremental evidence archive.

## Bounded optical experiment and present decision

**A2_QUALIFICATION_BLOCKED.** The specification above was committed before the new capture. The corrected WebGL2 capture used seed 284719/schema 1 and the unchanged production shader. The separate diagnostic draw replayed production functions; it did not observe production shader registers. The capture recorded source HEAD `8dd19fdc`, `trackedSourceClean: false` because the evaluator was being edited, and exact capture/instrumentation/observer producer digests. The renderer and producer were committed and their identities are retained with the evidence.

The independent bounded evaluator accepts the selected legacy common, extended common and recovered reset cells, and a focus-3500 background cell with approximately 2.00 px expected CoC diameter. At the reset cells the observed pre-storage diameter residuals were −0.0000016095, −0.0000029535 and −0.0000013083 mm respectively: at 655 px / 127 mm these correspond to at most 0.0000153 source pixels in diameter. Stored CoC and both footprint radii passed their separate physical and half-float checks. Same-evaluator synthetic controls reject sign reversal, zero blur, excessive or contradictory axes, wrong depth, inconsistent projection and contradictory hit evidence; these are comparator mutations, not production GPU faults. The old RGB24 and one-code failures remain historical and are not retroactively passing.

The focus-12500 foreground ground sample has a roughly −1.42 px independent diameter and passes the isolated bounded CoC/axis comparison. Its triangle varies in camera-forward depth, however, so it fails the existing constant-depth Stage 1 condition; no interpolation bound was established. This is not a full-chain pass. The pre-existing fixed A1 D6 ROI provides descriptive local image-response evidence: at focus 3500 mm its final/source luma standard-deviation ratio was 0.755, versus 0.964 near focus; a synthetic raw-to-raw no-blur comparator was 1. The existing stripe-fixture threshold does not transfer to this textured region, and the ROI center also lies on a varying-depth triangle, so this is observable response evidence rather than a qualified depth-to-image oracle. Thus the present results do not complete the optical pilot, even though the selected reset intermediate observations pass their bounded contract. Full tilted, movement-extrema and scene-compatibility qualification and default activation remain future work; native WebGPU and broad E2E remain not-qualified.

## Reset pilot closeout: qualified foreground and supported aperture

The retained `accuracy-foreground-12500-46-34` observation is a qualified negative-CoC application witness: the Architecture + Foreground forecourt building curb at internal pixel (282, 143), row 46/column 34 and face 10 has an approximately 8490 mm lens-normal object distance and a constant-depth triangle. At 150 mm, focus 12500 mm and f/11, independent signed CoC is −0.078227519 mm (approximately −0.4035 source pixels); the stored signed CoC is −0.078186035 mm and both stored radii are 0.039093018 mm. Depth, reconstruction, bounded physical accuracy and storage checks all pass. This evidence was independently re-evaluated from the retained observations; it is distinct from the varying-depth ground witness at row 60/column 18, whose full-chain result remains failed historically.

An independent aperture review checked the actual public options `[5.6, 8, 11, 16, 22, 32]`. f/4 is unsupported. At the same curb and focus, the widest supported f/5.6 predicts approximately −0.1536612 mm or −0.7925 source pixels, so no supported aperture can provide the requested greater-than-one-pixel curb confirmation without changing product controls. No aperture sweep, evaluator tolerance change or production control change was made. The f/11 witness remains qualified; the stronger confirmation is unavailable under the existing aperture domain.

## Controlled clip-policy fixture and aggregate decision

The A2 test-owned wrapper captured the original A1 420 × 320 mm multi-depth plane geometry under both legacy (0.01–13.53 m) and extended (0.01–18 m) camera clips. Actual WebGL2 depth attachments reported 16-bit DEPTH_COMPONENT16; camera projection/inverse and production CoC/gather clip uniforms were checked against each policy. Both candidates passed the shared A1 optical-response evaluator, and actual test-owned GPU wrong-sign, zero-blur, excessive-footprint and legacy depth-rejection faults were rejected under the same evaluator. The primary fixture and historical evaluator files and pins are unchanged.

**Reset optical pilot: BLOCKED.** The original geometry covers the view; it does not provide a sensitive clear-depth edge witness. An earlier supplemental discovery capture shortened the plane to expose clear pixels and found a saturated clear-depth CoC even where final RGB was preserved, but it changed the fixture geometry and did not establish a sensitive clear-specific fault. It is retained as historical discovery, not qualification. A later original-geometry pair preserves the required fixture and explicitly reports `clear-depth-edge-sensitivity-unqualified`. The executable aggregate rechecks actual application and fixture evidence and does not infer a pass from stored decision flags. A separate clear-edge sensitivity proof is still required; this does not invalidate the already qualified f/11 application foreground witness, preserved extent recovery, rollback or request integrity. Native WebGPU, broad E2E, tilted configurations, movement extrema, scene compatibility and default activation remain outside this pilot.
# A2 clear-depth edge contract (pre-confirmatory)

Prepared from the current Ground Glass shader and test-owned clip fixture before the new GPU observation. Scope is one fixed WebGL2 fixture with D16 depth under the two accepted clip policies. This is an engineering contract for this fixture, not a general sky or infinite-background model.

## Source semantics and expected optics

`groundGlassPhysicalCocFragmentShader` samples the depth texture and reconstructs a world point; it has no special `depth == 1` branch. The reconstruction maps depth 1 exactly to the camera far plane. `depthDistanceMm` and the far-gather evaluator also accept the closed [0,1] interval. Thus clear depth is treated as a finite far-plane optical sample in this implementation; it is not automatically neutral CoC and does not mean an object at infinity. A nonfinite depth is rejected by the gather distance helper; nonfinite reconstructed world data makes the physical footprint invalid and the CoC shader writes its neutral invalid-footprint encoding. These are distinct states.

For this axial, parallel lens/film reference, with focal length `f=150 mm`, f-number `N=2.8`, focus `U_f=400 mm`, film distance `F=f U_f/(U_f-f)=240 mm`, and sample distance `U`, the independent expectation is:

- `V=f U/(U-f)`
- signed CoC diameter `C=(f/N) * (F/V - 1)`; positive is far/background here because `U > U_f` and `V < F`.
- circular major/minor radii `R=C/2` for this neutral on-axis point; render conversion is `512/127 = 4.031496 px/mm`.

At the finite plane `U=410 mm`, `C=+0.783972 mm`, each radius is `0.391986 mm` (`3.16058 px` diameter, `1.58029 px` radius). The expected sign is positive and the two axes equal within the independently derived D16 plus RGBA8 storage error. The fixture must verify the finite surface depth against the D16 projection code interval, not just its requested distance.

At clear depth 1, `U=far` exactly: physical CoC is about `+31.192588 mm` for legacy far 13.53 m and `+31.428571 mm` for extended far 18 m. The fixture's byte CoC range is fixed at 12 mm and footprint radius range at 6 mm, so both clear values intentionally saturate to positive CoC code 255 and both radii to code 255 (6 mm decoded). The far gather then caps the ellipse to 16 source pixels. Saturation and the different physical values between policies are expected representation behavior, not failures.

The production far gather accepts only finite depth/CoC data and rejects negative-CoC samples plus any sample nearer than `centerDistance - tolerance`. Its D16 two-code tolerance at the clear centers is approximately 558 mm (legacy) and 988 mm (extended); the finite surface is respectively 13,120 mm and 17,590 mm nearer. Therefore the candidate must reject that finite surface when the clear sample is the center. A clear/finite edge is one-way: the near-side sample may legitimately scatter outward under the near gather, so acceptance must not require blanket rejection in both directions.

## Fixed fixture and preselected samples

Use one separately identified A2 case; do not edit the original 420 x 320 mm A1 geometry or its evaluator. Keep the existing 512 x 384 target, 127 mm film width, axial camera and `f=150 mm`, focus 400 mm, f/2.8 state. Use one centered-in-Y plane `200 x 120 mm` at `z=410 mm`, with the existing high-contrast blue/cyan stripe material; translate its world center to `x=+33.333 mm`.

This camera's Three.js `fov` is vertical. `lookAt((0,0,0),(0,0,1),+Y)` makes camera-right world `−X`; the projected horizontal view at 410 mm is 289.277778 mm. The plane projects to 353.985 px wide and 212.391 px high. The explicit projection is `pixelX = 256 - worldX * 1.769925` at the plane, so `x=+33.333 mm` places its left edge at raster `x≈20.01` and right edge at `x≈373.99`; its bottom and top edges are `y≈85.80` and `y≈298.20` (bottom-origin raster). The plane center and all chosen samples are away from silhouettes except the nominated edge sample.

Record these fixed bottom-origin pixel centers before capture:

- Clear edge: `(19,192)`. Its pixel center is `x=19.5`, just outside the left edge; raw source must be clear RGBA zero and actual depth must be 1.
- Clear interior: `(256,50)`. It is about 35.3 px below the finite plane, beyond the 16 px gather cap; raw source is clear RGBA zero and depth is 1.
- Finite interior: `(256,192)`. It lies well inside the plane; source color must be distinguishable from clear and depth must match 410 mm under the actual clip.

The 32-sample golden-angle far gather has radius 16 px for the clear sample. At `(19,192)`, 15 of its precomputed proposals have `dx >= 0.5 px`, so nearest-filter sampling reaches the plane beginning at raster x=20; all proposed y positions remain inside the plane's vertical span. The plane material's two colors have a blue component of at least 168/255. A 33-term far average (center plus 32 proposals) receives more than 10 byte codes from just two valid plane hits. Set the predeclared fault-detection floor to an 8-code max-channel increase over that clear edge source. This is conservative with respect to the deterministic geometry and input colors and is specified without candidate-output measurements. Capture and retain the actual source buffer so the test also verifies the nominated color samples.

## Per-policy acceptance and controls

Run the identical fixed scene and material under actual WebGL2 with camera, inverse projection, CoC uniforms and gather uniforms all matching `(near=.01 m, far=13.53 m)` and `(near=.01 m, far=18 m)`. Verify actual `FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE=16`, clear value/depth 1, D16 finite-plane witness, byte CoC/footprint targets and their declared 12/6 mm ranges, 16 px gather cap, 32 sample count, and raw source/final readbacks. No policy may be represented by metadata alone.

For each policy, execute and pass the same evaluator over:

1. **Candidate production shader:** edge and interior clear RGB remain within 1 byte code of their clear source; clear depths are 1; clear CoC/axes match the expected positive saturated storage (not neutral); finite interior has the expected positive CoC/radii within D16 plus the existing storage quantization bound.
2. **One test-owned GPU fault:** keep the finite checks and negative-CoC check, but remove only `sampleUmm < centerUmm - toleranceMm` from `calculateFarSampleWeight`. This deliberately lets the positive-CoC 410 mm plane leak into a far-plane clear center. The same `(19,192)` edge witness must increase by at least 8 codes in its maximum RGB channel. This is a fixture-only mutation, not production injection.
3. **Restored production shader:** repeat the candidate checks; restore output must byte-match candidate for the fixed pixels/ROI (prefer whole final buffer where already captured).

The edge contract concerns clear-center rejection of a much nearer finite surface. It does not require suppressing legitimate near-side scatter from the plane into clear pixels. Clear-interior and finite-interior samples prevent a test from passing merely because the fixture has no clear or no valid surface. Preserve separate clear-versus-finite state in the observation and do not infer clear state from CoC bytes alone.

No GPU experiment was run while preparing this specification. If the fixed source colors, actual edge coverage, depth attachment or deterministic fault sensitivity differ from these predeclared premises, retain the observation as failed/incomplete and correct the fixture contract before a new confirmatory run; do not tune acceptance to candidate output.
