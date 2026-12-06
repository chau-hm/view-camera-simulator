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

Reviewed implementation: `src/render/groundGlassDofShaders.ts` (physical footprint, depth distance, tolerance and far-sample weight), `src/render/groundGlassDofShaderSources.ts` (CoC and gather passes), `src/tests/e2e/fixtures/ground-glass-dof-edge-harness.ts` (camera, materials, geometry, target formats and sample pattern), and `scripts/ground-glass-a2/clip-fixture-assessment.ts` (policy clips and D16 evidence contract). The fixed A1 fixture and evaluator remain unchanged.

## Source semantics and expected optics

`groundGlassPhysicalCocFragmentShader` samples the depth texture and reconstructs a world point; it has no special `depth == 1` branch. The reconstruction maps depth 1 exactly to the camera far plane. `depthDistanceMm` and the far-gather evaluator also accept the closed [0,1] interval. Thus clear depth is treated as a finite far-plane optical sample in this implementation; it is not automatically neutral CoC and does not mean an object at infinity. A nonfinite depth is rejected by the gather distance helper; nonfinite reconstructed world data makes the physical footprint invalid and the CoC shader writes its neutral invalid-footprint encoding. These are distinct states.

For this axial, parallel lens/film reference, with focal length `f=150 mm`, f-number `N=2.8`, focus `U_f=400 mm`, film distance `F=f U_f/(U_f-f)=240 mm`, and sample distance `U`, the independent expectation is:

- `V=f U/(U-f)`
- signed CoC diameter `C=(f/N) * (F/V - 1)`; positive is far/background here because `U > U_f` and `V < F`.
- circular major/minor radii `R=C/2` for this neutral on-axis point; this 4:3 fixture uses a physical film window `169.333333 x 127 mm`, so render conversion is `512/169.333333 = 384/127 = 3.023622 px/mm` on both axes.

At the finite plane `U=410 mm`, `C=+0.783972 mm`, each radius is `0.391986 mm` (`2.37044 px` diameter, `1.18522 px` radius). The expected sign is positive and the two axes equal within the independently derived D16 plus RGBA8 storage error. The fixture must verify the finite surface depth against the D16 projection code interval, not just its requested distance.

At clear depth 1, `U=far` exactly: physical CoC is about `+31.192588 mm` for legacy far 13.53 m and `+31.428571 mm` for extended far 18 m. The fixture's byte CoC range is fixed at 12 mm and footprint radius range at 6 mm, so both clear values intentionally saturate to positive CoC code 255 and both radii to code 255 (6 mm decoded). The far gather then caps the ellipse to 16 source pixels. Saturation and the different physical values between policies are expected representation behavior, not failures.

The production far gather accepts only finite depth/CoC data and rejects negative-CoC samples plus any sample nearer than `centerDistance - tolerance`. Its D16 two-code tolerance at the clear centers is approximately 558 mm (legacy) and 988 mm (extended); the finite surface is respectively 13,120 mm and 17,590 mm nearer. Therefore the candidate must reject that finite surface when the clear sample is the center. A clear/finite edge is one-way: the near-side sample may legitimately scatter outward under the near gather, so acceptance must not require blanket rejection in both directions.

## Fixed fixture and preselected samples

Use one separately identified A2 case; do not edit the original 420 x 320 mm A1 geometry or its evaluator. Keep the existing 512 x 384 target, axial camera, and `f=150 mm`, focus 400 mm, f/2.8 state. For this A2 case, set the physical/sample film dimensions to `169.333333 x 127 mm` to match the 4:3 camera frustum. Derive the vertical camera FOV from the 127 mm film height at `F=240 mm`; do not feed the 169.333 mm width to Three.js's vertical-FOV parameter. This preserves the existing projection while making physical mm-to-pixel scaling consistent in x and y. Use one centered-in-Y plane `200 x 120 mm` at `z=410 mm`, with the existing high-contrast blue/cyan stripe material; translate its world center to `x=+33.333 mm`.

This camera's Three.js `fov` is vertical. `lookAt((0,0,0),(0,0,1),+Y)` makes camera-right world `−X`; the projected horizontal view at 410 mm is 289.277778 mm. The plane projects to 353.985 px wide and 212.391 px high. The explicit projection is `pixelX = 256 - worldX * 1.769925` at the plane, so `x=+33.333 mm` places its left edge at raster `x≈20.01` and right edge at `x≈373.99`; its bottom and top edges are `y≈85.80` and `y≈298.20` (bottom-origin raster). The corrected film window gives equal raster scales of 3.023622 px/mm on both axes. The plane center and all chosen samples are away from silhouettes except the nominated edge sample.

Record these fixed bottom-origin pixel centers before capture:

- Clear edge: `(19,192)`. Its pixel center is `x=19.5`, just outside the left edge; raw source must be clear RGBA zero and actual depth must be 1.
- Clear interior: `(256,50)`. It is about 35.3 px below the finite plane, beyond the 16 px gather cap; raw source is clear RGBA zero and depth is 1.
- Finite interior: `(256,192)`. It lies well inside the plane; source color must be distinguishable from clear and depth must match 410 mm under the actual clip.

The 32-sample golden-angle far gather has radius 16 px for the clear sample. At `(19,192)`, 15 of its precomputed proposals have `dx >= 0.5 px`, so nearest-filter sampling reaches the plane beginning at raster x=20; all proposed y positions remain inside the plane's vertical span. The plane material's two colors have a blue component of at least 168/255. A 33-term far average (center plus 32 proposals) receives more than 10 byte codes from just two valid plane hits. Set the predeclared fault-detection floor to an 8-code max-channel increase over that clear edge source. This is conservative with respect to the deterministic geometry and input colors and is specified without candidate-output measurements. Capture and retain the actual source buffer so the test also verifies the nominated color samples.

## Per-policy acceptance and controls

Run the identical fixed scene and material under actual WebGL2 with camera, inverse projection, CoC uniforms and gather uniforms all matching `(near=.01 m, far=13.53 m)` and `(near=.01 m, far=18 m)`. Verify actual `FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE=16`, clear value/depth 1, D16 finite-plane witness, byte CoC/footprint targets and their declared 12/6 mm ranges, 16 px gather cap, 32 sample count, and raw source/final readbacks. Under the corrected film window, a stored 6 mm clear radius maps to 18.142 px and therefore still reaches the 16 px cap. No policy may be represented by metadata alone.

For each policy, execute and pass the same evaluator over:

1. **Candidate production shader:** edge and interior clear RGB remain within 1 byte code of their clear source; clear depths are 1; clear CoC/axes match the expected positive saturated storage (not neutral); finite interior has the expected positive CoC/radii within D16 plus the existing storage quantization bound.
2. **One test-owned GPU fault:** keep the finite checks and negative-CoC check, but remove only `sampleUmm < centerUmm - toleranceMm` from `calculateFarSampleWeight`. This deliberately lets the positive-CoC 410 mm plane leak into a far-plane clear center. The same `(19,192)` edge witness must increase by at least 8 codes in its maximum RGB channel. This is a fixture-only mutation, not production injection.
3. **Restored production shader:** repeat the candidate checks; restore output must byte-match candidate for the fixed pixels/ROI (prefer whole final buffer where already captured).

The edge contract concerns clear-center rejection of a much nearer finite surface. It does not require suppressing legitimate near-side scatter from the plane into clear pixels. Clear-interior and finite-interior samples prevent a test from passing merely because the fixture has no clear or no valid surface. Preserve separate clear-versus-finite state in the observation and do not infer clear state from CoC bytes alone.

No GPU experiment was run while preparing this specification. If the fixed source colors, actual edge coverage, depth attachment or deterministic fault sensitivity differ from these predeclared premises, retain the observation as failed/incomplete and correct the fixture contract before a new confirmatory run; do not tune acceptance to candidate output.

## Clear-depth confirmation and reset pilot decision

**RESET_OPTICAL_PILOT: QUALIFIED**, limited to the retained neutral application reference and the two specified WebGL2 clip policies. The preceding contract was fixed before the confirmatory capture. In the A2-only 512 × 384 clear-edge fixture, the actual D16 depth samples, camera projection and inverse, clip uniforms and RGBA8 CoC storage matched the contract. Clear depth 1 reconstructs the effective far plane and produces saturated positive encoded CoC; it is not treated as invalid or zero blur. The finite 410 mm surface has independently predicted signed CoC +0.783972 mm. The clear-center ordering contract rejects contributions from this much nearer positive-CoC surface, while not prohibiting legitimate near-side scatter in general.

For both 0.01–13.53 m and 0.01–18 m, candidate and restored clear-edge RGB differed from the clear source by 0 codes and their full final buffers were byte-identical. A single test-owned GPU fault removing the far-gather nearer-depth rejection produced an 84-code edge difference and was rejected by the same evaluator (predeclared threshold ≥8). This is a bounded test-owned fixture executing production CoC/gather shader sources and bindings, not a new execution of the application's scene pass or a claim about every background or GPU. The original A1 fixture and its historical evidence remain unchanged.

The aggregate independently re-evaluates the five retained application witnesses, the original dual-clip surface-to-surface fixture, and the new raw clear-edge evidence; its result is QUALIFIED. Missing clear evidence, fabricated pass claims, finite depth presented as clear, candidate contamination, an undetected fault, and contradictory clip/depth metadata were rejected in synthetic mutation controls. The earlier discovery capture with changed geometry and saturated clear CoC remains a historical finding, not a substitute for this confirmation.

Current main's Mirror Shift redesign changes only five audited capture-scope Git objects, including two exact shared-registry additions. The source-equivalence check permits only that exact reviewed old/new blob set while requiring all other capture-relevant paths and producer identities to match and tracked inputs to remain clean. This reuses the original capture bytes; it is not a broad scene or path exemption. Historical A1, request ownership and revocation, the 393 recovered samples and exact legacy rollback remain preserved. Production default remains legacy. Full tilted, movement-extrema, scene-compatibility, native WebGPU and broad E2E qualification remain outside this result; seed-sensitive stability and historical-test isolation maintenance have separate dispositions.
# Independent A2 tilted optical acceptance specification (pre-confirmatory)

**Purpose.** This fixes the optical oracle and acceptance limits for the two required Architecture + Foreground states before either candidate GPU result is evaluated. It reuses the accepted A2 neutral engineering accuracy scale. It is a bounded WebGL2 engineering qualification for these two rendered states, not a formal all-driver shader proof or a general tilt qualification.

No GPU observations were used to select these limits. The prior retained A2 stress guide points are only scale checks; they are not pixel witnesses and are not acceptance targets.

## 1. Fixed scope and physical limits

Capture the two states below at seed 284719/schema 1, standard Ground Glass quality, actual WebGL2, processed Ground Glass, Upright Assist, with matched browser/device/viewport/DPR and matched source target dimensions. Require runtime `attachmentDepthBits = 24`, fragment highp precision of at least 23 bits, and the actual half-float millimetre CoC/footprint target for this profile; if any differs, report the actual format and do not silently apply this contract. In each state, capture legacy and validated extended clipping using the same semantic camera state. Record the actual near/far values per frame; retain the accepted 0.01 m near plane and do not assume that the reset 18.00 m far value applies after movement.

| State | Front rise | Front tilt | Focus control | Focal length | Aperture |
| --- | ---: | ---: | ---: | ---: | ---: |
| Calibrated | +20 mm | +2.0° | 6830 mm | 150 mm | f/11 |
| High-tilt stress | +20 mm | +6.6° | 7750 mm | 150 mm | f/11 |

For the supported source profile, film sampling is 127 × 101.6 mm over 655 × 524 pixels. Both pitches are equal:

```text
p = max(127 / 655, 101.6 / 524)
  = 0.19389312977 mm/source-pixel
```

Keep the accepted neutral physical accuracy limits unchanged:

```text
signed CoC diameter absolute error: E_C = p / 16 = 0.01211832061 mm = 1/16 source pixel
individual footprint radius absolute error: E_R = p / 32 = 0.00605916031 mm = 1/32 source pixel
```

Use these as additive physical limits around the independently predicted interval. Do not loosen them based on candidate residuals. The f/11 aperture radius is `150 / (2 × 11) = 6.818181818 mm`.

## 2. Coordinate and sign contract

Use world millimetres for positions, millimetres for lengths, and unit vectors for directions. The scene convention is camera right `+X`, up `+Y`, forward `+Z`; verify the actual captured pose rather than assuming it. For the expected movement convention, positive front tilt rotates the lens normal toward `−Y` from `+Z`; the runtime lens centre, normal, and film geometry remain authoritative.

For each selected **actual pixel-centre first hit** `P`, use the captured runtime lens centre `L` and normalized lens normal `nL`:

```text
U = dot(P − L, nL)                 (lens-normal object distance, mm)
q = (P − L) − U nL                (off-axis object displacement, mm)
v = f U / (U − f)                 (Gaussian image distance, mm)
I = L − v nL − (v / U) q          (independent ideal image point, world mm)
```

This is the independent thin-lens image of the actual off-axis surface point. Do not use Euclidean distance, camera-forward depth, the focus control value, or a teaching target centre in place of `U` or `P`. The focus control sets the canonical runtime state and film; it is not the object distance of an arbitrary pixel hit.

Determine sign from the side of `I` relative to the captured actual film plane, using the film-normal direction toward the lens. Preserve the accepted convention: foreground/near-side is negative and background/far-side is positive. Compute an interval for this signed result. Require the sign only when the whole independent interval lies outside `[-E_C, +E_C]`; within that near-zero ambiguity band compare absolute value and validity but do not claim a sign.

## 3. Independent physical footprint reference

Use captured runtime lens aperture-plane basis directions and actual film point `F0`, normal `nF`, and orthonormal in-plane basis `(uF, vF)`. Normalize/orthogonalize the captured directions in the reference implementation and reject non-finite or contradictory plane data.

For the circular aperture boundary, parameterize

```text
A(φ) = L + rA (e1 cos φ + e2 sin φ),  rA = f / (2N)
```

and independently trace each ray from `A(φ)` through `I` to the actual film plane:

```text
t(φ) = dot(F0 − A(φ), nF) / dot(I − A(φ), nF)
Q(φ) = A(φ) + t(φ) (I − A(φ))
filmPoint(φ) = (dot(Q−F0,uF), dot(Q−F0,vF))
```

Require finite denominators that stay away from zero across the aperture. A boundary crossing the film-plane horizon is an invalid witness; choose another interior pixel, do not widen the acceptance limit.

The production field is a **local affine** aperture footprint. Derive its independent 2×2 local map by differentiating this ray/plane projection at the aperture centre (or an independently checked symmetric numerical derivative), then use an SVD/eigen-decomposition to obtain major/minor semiaxes and major-axis orientation in the captured film basis. Independently trace the aperture boundary (at least 32 evenly spaced samples) to check that this local ellipse describes the bounded ray bundle to within `E_R` at the selected witness. If the local-to-boundary remainder exceeds `E_R`, the witness does not qualify this local-field contract; select another stable interior pixel. Do not call `computePhysicalBlurFootprint`, shader functions, or the candidate observer to produce the independent expected result.

The independent signed equivalent diameter is the sign above times `2 sqrt(Rmajor Rminor)`. Check that it agrees with the independent area-equivalent aperture projection. Require finite `Rmajor ≥ Rminor ≥ 0`. Convert each radius and orientation to source-pixel vectors using the actual film dimensions and render dimensions. With this profile:

```text
majorPx = (cos θ · Rmajor · 655/127, −sin θ · Rmajor · 524/101.6)
minorPx = (−sin θ · Rminor · 655/127, −cos θ · Rminor · 524/101.6)
```

The `Y` inversion is for top-origin raster coordinates; keep physical film-basis signs intact in the optical reference. Compare the stored alpha orientation after decoding it as `angle = alpha × π`, modulo π. The half-float CoC target's alpha channel is the orientation encoding; do not treat it as a fourth physical distance.

## 4. Uncertainty and storage accounting

### Depth and hit

For each frame, use its witnessed D24 attachment and actual sampled binary32 depth bits. Use the actual policy-specific near/far and the captured projection. Under the conventional WebGL perspective mapping, positive view depth `z` and normalized depth `d` satisfy:

```text
d = fclip/(fclip−n) − fclip·n/((fclip−n)z)
z = fclip·n / (fclip − d(fclip−n))
Δz_code ≈ z²(fclip−n)/(fclip·n(2²⁴−1))
```

Retain one full local D24 code interval unless that attachment's quantizer rounding is independently established. Add the separate sampled-float32 neighbor/conversion allowance. Do not call a float sample an integer D24 code. Propagate the resulting `z` interval through the exact pixel-centre camera ray and then project the world-position interval onto `nL` to obtain the lens-normal `U` interval. Camera-forward depth and `U` remain separate quantities.

Select stable interior hits on demonstrated constant-camera-forward-depth triangles where available, avoiding silhouette, mixed-coverage, and depth-discontinuity samples. Verify independent hit-to-ray residual and compare the projected independent hit against the sampled D24 interval. Do not open a general arbitrary-triangle interpolation investigation for this packet.

### Reconstruction and optics

Retain the actual GPU replay observer's reconstructed world-position bits as a distinct diagnostic measurement. Independently reconstruct the same pixel from the current projection inverse and camera matrix and bound binary32 operation uncertainty for the actual matrices; the existing `reconstructResetPositionFloat32Candidates` path is reset-specific and cannot be used unchanged for these tilted matrices. The observed replay position must be compatible with the geometry/depth interval and the actual projection/inverse pair.

Propagate the full accepted world-position interval through `U`, `I`, signed diameter, both footprint radii, and orientation. Compute interval extrema with a conservative interval method or establish monotonicity for the selected bounded interval; do not rely only on endpoint evaluation without that check. Apply the independent optics oracle to both (a) the independent geometric/depth interval and (b) the observer's accepted reconstructed position. This keeps depth/reconstruction correctness separate from the optical arithmetic comparison.

Keep four decisions distinct:

1. depth/hit and reconstructed-position compatibility;
2. physical signed CoC and local footprint accuracy;
3. production target storage quantization;
4. local gather/blur behavior.

At each witness, compare observer replay pre-storage CoC and radii to the independent physical prediction at its reconstructed position with `E_C` and `E_R`. This is test-owned shader-function replay, not a direct observation of production shader registers. Separately compare actual production CoC target channels against the geometry/depth-propagated expected intervals expanded by the same physical limits plus one full binary16 ULP per stored channel. Report observer-minus-reference residual, target-minus-observer storage delta, and target gather-radius cap independently. Reject a clamped/encoded fallback target for this bounded contract unless its actual code spacing is demonstrated to fit the same physical limits; do not infer half-float from source declaration alone.

## 5. Orientation decision

Orientation is a line direction modulo π. It is meaningful only when the independently predicted major/minor eigendirections are resolved. Include the propagated depth, reconstruction, and boundary-to-local-map uncertainty in the predicted axis intervals. If the minimum possible major-minus-minor gap is at most `2E_R` plus those uncertainty widths, mark orientation **ambiguous** and do not assert an angle.

For a resolved anisotropic witness, compare the actual stored orientation against the independent reference modulo π. Bound the angle tolerance before candidate evaluation from (1) the maximum independent reference-angle interval width and (2) the angle that displaces a major-axis endpoint by at most `E_R` on the film plane:

```text
θaccuracy = 2 asin(min(1, E_R / (2 Rmajor_min)))
```

Then add one full binary16 ULP of the normalized stored alpha, converted to an angle by multiplying by π. If `Rmajor_min` is not positive or the interval is not resolved, orientation is not an acceptance metric for that witness. This makes the orientation tolerance derive from the already accepted film-space accuracy scale and the actual uncertainty, rather than an arbitrary fixed angle or observed candidate output.

## 6. Minimum witness selection and paired-policy rules

Before reading/evaluating candidate CoC values, declare pixel coordinates selected from the fixed 80 × 64 ray survey or equivalent existing survey. For each tilted state, use a small set containing:

- at least one same-surface common visible hit in the legacy and extended frames;
- one additional common hit at a materially different lens-normal distance if available (prefer near legacy far range);
- at least one independently confirmed extended-only distant courtyard surface;
- a foreground or background witness whose reference CoC interval is outside the sign-ambiguity band;
- where the projected footprint is resolved anisotropic, one orientation witness.

A witness may satisfy several bullets. Choose pixels by geometry/coverage/depth criteria without inspecting candidate CoC. Capture the mesh/object identity, face/triangle, instance and world transforms, actual pixel centre and ray, independent first hit, D24 sample bits, source/final pixel provenance, actual request/policy, camera matrices, lens and film geometry, optics, actual pass completion, and all stored/observer CoC channels.

Compare policies only at hits that are genuinely present in both. The extended-only surface has no legacy CoC value and must not be assigned one. For common hits, require identical intended first-hit identity and compatible world hit/depth; a mismatch is an unexplained geometry/visibility change, not an optical residual. Report actual per-frame clips; do not hard-code 18 m except where the measured request reports it.

## 7. Candidate and sensitivity controls

Use the same fail-closed evaluator for the captured candidate and deterministic comparator mutations. These mutations are synthetic evidence, not actual GPU fault injections. Preserve each unmodified candidate observation and identify the mutation explicitly.

Require rejection of:

- flipped signed CoC for a witness whose independent interval is outside the sign-ambiguity band;
- zeroed CoC and both radii at a meaningful defocus witness;
- excessive radii (e.g. doubled axes) and collapsed/contradictory axes at a witness whose physical interval resolves them;
- a quarter-turn orientation substitution modulo π for an independently resolved anisotropic witness;
- a projection/inverse pair or matrix from another frame/policy;
- a depth sample or first-hit triangle/world point moved enough to fall outside the D24/reconstruction envelope;
- a legacy frame or observer attached to an extended semantic request, and vice versa.

For near-zero or near-circular witnesses, do not demand rejection based solely on sign or orientation; route those through absolute error, finite-value, axis-order, and matching request/depth controls. Candidate, fault, and restored records must be evaluated under identical rules.

## 8. Evidence boundary

This specification qualifies only the two listed Architecture + Foreground states, selected visible interior witnesses, standard 655 × 524 / 127 × 101.6 WebGL2 profile, f/11, and the actual per-frame clips. It does not qualify arbitrary tilted configurations, all movement values, native WebGPU, other storage fallbacks, or the full compatibility matrix. It does not revive historical A0 guide points as exact pixel expectations or change any previously accepted reset result.

## 9. Current capture-path gaps to close without a new framework

Existing A2 capture/witness tools already retain actual frame request and clip, D24 sampled-float bits, the 80 × 64 interior ray/first-hit/triangle ledger, world transforms, full target buffer, and observer `worldX/Y/Z`, signed CoC, major radius, and minor radius. The target buffer retains all four half-float channels, including orientation alpha.

The current `assess-reset.mjs` evaluator is explicitly parallel-only and calls a reset-specific sparse f32 reconstruction helper. It cannot qualify these tilted states unchanged. The current observer does not expose its pre-storage `orientationRad`; add that channel only if reporting/checking observer replay orientation is needed. The actual target alpha is already available. The tilted evaluator must consume the captured actual film basis and matrices, apply per-frame clips to depth uncertainty, and preserve the distinction between observer replay and production target storage. No production shader change or new capture framework is indicated by this independent specification.

## Full A2 qualification round: current disposition

**A2_QUALIFICATION_BLOCKED.** Reset optical pilot remains QUALIFIED. The current main `4a3690929ada22e7c9d71d600456552e52ab451b` was merged without changes to the retained capture-relevant renderer, scene, capture or dependency paths; the existing reset aggregate still returns QUALIFIED. Existing A1 evidence and capture identities remain intact.

The separately identified tilted capture recorded actual processed WebGL2 D24 legacy/extended pairs from clean source `7fcc33b5240ec948e379c60af12cdda34060d45d`, seed 284719, standard quality and Upright Assist. Actual near/far were 0.01/13.53 m legacy and 0.01/18 m extended in both +20 mm/+2°/6830 mm and +20 mm/+6.6°/7750 mm states. Valid current requests, pixel provenance and stale cross-policy rejection were observed. The geometry/raster ledger recovered 395 calibrated and 394 high-tilt sampled cells, each with legacy clear-to-extended finite depth and changed raw RGB; no unexplained first-hit changes were found. The independent tilted assessment accepts the six selected common/recovered witness pairs, including lens-normal depth, physical CoC/axes and storage checks. Predicted stress common-near CoC was approximately −0.18394 mm and calibrated recovered CoC approximately +0.16421 mm; no selected footprint had independently resolved anisotropic orientation. A prior first capture with `trackedSourceClean:false` remains historical and was not used as qualified source provenance; a clean-source recapture was used.

**Tilted qualification remains incomplete.** The required actual tilted local optical response is not yet qualified: the old A1 protected ROI no longer has the same verified surface, and the retained 3×3 candidate windows have sparse first-hit evidence and very low texture. Their contrast figures are descriptive, not an optical acceptance oracle. The existing dual-policy controlled local blur/depth-rejection evidence remains qualified, but cannot replace the required bounded actual tilted response. No threshold, production optics or geometry was changed to make it pass.

Representative unit checks cover Architecture + Foreground and six other profiles (Architecture Rise, Interior Corner, Macro DOF, Mirror Shift, View Camera Anatomy and Understanding Camera Movements), invalid extent fallback, projection/clip bounds, orientation and backend contracts. Seven actual AFG boundary frames covered Rise +40 mm, Tilt ±10°, Focus 3500–12500 mm, legacy/extended clips, processed and Raw RTT bypass, and Raw/Upright orientation; their request, provenance and projection/inverse checks passed. This is bounded coverage, not the full compatibility matrix or native WebGPU qualification. A local CPU microbenchmark (2 warm-ups, 6 samples) measured median subject creation 142.32 ms, standalone mounted validation 2.95 ms, legacy profile mount 148.59 ms and extended-intent mount 145.30 ms; it did not establish a material policy-related delta or explain hosted failures.

The unchanged high-tilt extended stability assertion failed at seed 2706139994: processed/raw variance ratio 0.46485 against >0.5. A same-seed current-frame capture reproduced 0.46500. This does not establish that legitimate new content alone caused the failure, and the assertion remains unchanged. The prior inherited legacy failing-seed issue is unresolved on main. Consequently default production activation and any variance assertion migration remain disabled; the internal DEV legacy opt-out remains the accepted pilot rollback. Tilted local response, independent stability disposition, complete scene compatibility, final release validation and production preview are required before default enablement. Broad E2E and native WebGPU remain not-qualified.

### Final integration: matched seeded observation (in progress)

At merged source `1bc89f20eeedc8c8e63fecf480f849e3966ac59f`, a same-session standard-quality WebGL2 capture of seed 2706139994 at rise +20 mm, tilt +6.6°, focus 7750 mm, 150 mm and f/11 measured legacy processed/raw sampled variance 0.50308 and extended 0.46578. The 32 × 32 render-sanity samples are whole-frame measurements, not local optical-response evidence. Legacy passed the unchanged 0.5 assertion and extended did not. The 80 × 64 first-hit survey found 394 newly visible cells and no other sampled first-hit changes. The current requests completed with the expected passes and pixel provenance. This comparison supports investigation of an extended-specific assertion disposition; it does not independently establish the cause of the variance change or qualify a replacement contract. The legacy assertion and production default remain unchanged.

The controlled tilted-response specification is predeclared in [A2 tilted response specification](a2-tilted-response-spec.md); its candidate and fault executions remain required before it can qualify the response. This test-owned fixture complements the actual tilted application depth and optical witnesses; it does not replace them or constitute an application capture. The previously reported full-qualification archive was not found after the temporary worktree disappeared, so its contents and retained observations require recovery and re-verification. The intervening Table Tilt registry change also requires independently reviewed exact-source reconciliation before retained assessments can be rerun.

A separately identified controlled tilted fixture was subsequently run under both legacy and extended clip intervals, using the predeclared nonparallel f/4 reference and the production CoC and gather shader functions. Both actual WebGL2 observations reported D24 depth and RGBA16F CoC storage. The source-row model predicted a contrast ratio of 0.872948 ± 0.008599; candidate and restored measured 0.871655, while actual zero-blur and excessive-footprint GPU faults measured 1.000000 and 0.436846 and were rejected by the same evaluator. Restored pixels matched candidate pixels. This is controlled-fixture evidence, not a courtyard application capture. Its captured source commit was `eeef8d468b7349b8956110cea23e11c6e8da3b6e`; the separately identified fixture and evaluator bytes were uncommitted during execution and are identified by the capture's producer digests. The aggregate tilted decision remains unqualified until the retained application evidence is available and source equivalence and aggregate prerequisites are verified.

An independent optics review confirmed that the recorded candidate and fault results satisfy the corrected pre-capture specification; the earlier planning range used a superseded projection. The targeted Chromium case was repeated successfully on committed fixture source `2b4aac1f2fe1348919163c5a04b11a03e35dde54`, with the same results. This does not resolve the missing application archive, qualify the full tilted aggregate, or independently resolve the seeded stability contract.

### Release closeout: recapture and tilted aggregate

The prior `environment-a2-full-qualification-evidence.zip` was not found in the bounded project/worktree locations and is not represented as recovered. New calibrated and stress legacy/extended captures were made from clean source `d88525c4` with the original fixed seed, controls and witness coordinates. Their persistent archive is `recapture-d885.zip`, SHA-256 `9f91f3c507f20d7dcf0dc5e1412f62a2ac70bbf6379a5a7bbc5281bf5e66c648`, under `/Users/homan/repo/view-camera-simulator/.dream-loop/evidence/environment-a2/`. The exact new capture source is separately pinned; capture-time producer hashes and capture-relevant source equivalence are checked against Git. The raw-data assessment accepts six witness pairs and derives 395 calibrated and 394 stress recovered samples with no unexpected sampled first-hit changes.

The separately identified tilted-response evaluator now rejects nonfinite or incorrectly ordered ROI optical values, incomplete RGBA16F channel metadata, inconsistent sampled-depth representation, contradictory Git producer digests and excessive-footprint faults without both physical and local-response rejection. Its committed-source fixture run initially failed because the evaluator expected the sampled depth probe at the wrong metadata level; the failed log and raw buffers are retained. After the metadata-reader correction, offline reevaluation of those same buffers passes both policies, without changing optics or thresholds. The derived aggregate re-evaluates the application and fixture raw observations and reports `TILTED_OPTICAL_QUALIFICATION: QUALIFIED` for the bounded reference. It does not qualify arbitrary tilted optics.

The Node 24 local matched seed `1308956167` main/A2-legacy comparison produced identical screenshots and a 0.499383 processed/raw variance ratio on both; the earlier hosted A2 failure was 0.499091 and lacks raw buffers or a matched Linux main capture. Seed `2706139994` remains 0.50308 legacy versus 0.46578 extended in the retained comparison. These observations support a scoped stability-contract review, but do not prove that newly visible content is the sole cause. The prior seed `2326068016` matched primary artifact and neutral/clear-depth raw records were not recovered. Until the stability replacement has independent acceptance and those release evidence dependencies are resolved, production default stays legacy and the PR remains blocked.

### Final activation integration: blocked interim disposition

**A2_QUALIFICATION_BLOCKED.** Canonical main `28901fdd6978ee20437c2b15138d7ffdac0dc7bd` (including #411) was merged at `af634a20eff22d428fc090f33adac32252cb6c85`. The production default remains legacy. No production opt-out or activation has been qualified in this round.

The current test-owned stability tap is pinned to renderer SHA-256 `f30c880e59c44830d03ac07ea94538334c0909b796c3b6000cfc14b3adcdbbe2`. Its completion anchor was adapted to retain A2's resolved request identity; the historical A1 producer and pin were not changed. The four fixed-seed extended pilot stress observations and a matched explicit legacy observation for seed 2706139994 passed the same-frame processed/Raw contract and rejected an actual GPU source-copy fault. The extended pilot also passed the six-state sequence. The existing A1 WebGL2 optical-response fixture accepted its candidate and restored state and rejected zero-blur and excessive-footprint faults. These are local pre-activation observations, not production-preview or exact-head hosted qualification. The legacy request currently omits the optional effective-policy identity; explicit legacy identity remains to be resolved and verified.

The standalone transition assessor and reset aggregate now require changed RGB and clear-to-finite sampled depth at the same independently identified recovered first-hit pixel, retaining the separate counts and previous equality condition. Synthetic valid recovery passed; all-clear depth, equal counts at different pixels, missing depth, invalid depth, and stale-frame controls were rejected. Actual reset observations have not yet been re-evaluated in this round.

The persistent `recapture-d885.zip` and `environment-a2-release-closeout-evidence.zip` retain their original hashes `9f91f3c507f20d7dcf0dc5e1412f62a2ac70bbf6379a5a7bbc5281bf5e66c648` and `283c2c35829e97d18bdd385a0616f6905889215ffa9d25bcb456bccbed2b4d8b`; their 93- and 186-entry relative manifests were verified inside the ZIPs. The three original reset/accuracy/clear-edge archives have not been located in the searched home, temporary, and mounted-volume locations. The persistent-root inventory found none of the 35 direct reset application inputs; this does not establish their absence inside the missing archives.

The historical tilted aggregate's previously accepted result remains historical. Re-evaluation after the main merge fails closed with `capture-relevant-source-changed-since-capture`: main changed the shared subject registry and Oblique Tabletop sources after the d885 capture. An exact-source or reviewed exact-blob-set reconciliation is still required; the failed current assessment is retained in `fa2-tilted-post-main.json` in the persistent evidence root. No source exemption or regenerated historical hash was substituted. Activation, rollback, representative production compatibility, current-source aggregates and exact-head hosted workflows remain outstanding; native WebGPU and broad E2E are not claimed.

A separately identified reset reference recapture was subsequently made at clean source `dc9f4983616e7b741e65f2c35fe01f9e8fd15908` using the fixed configuration and existing producer. Its first invocation failed before producing observations because the Vite base path was not set; the retry with `VITE_BASE_PATH=/` succeeded, and both logs are retained. The current-capture profile pins 35 application inputs independently of the historical profile. The application assessment passes, including 393 joint RGB/depth recoveries and exact legacy return. The full reset aggregate remains BLOCKED for missing controlled clip and clear-edge observations. The separately manifested 111-entry capture is preserved as `fa2-reset-recapture-dc9f4983.zip`, SHA-256 `3e00caaccef24eb5cf2eaa381cd3e6a8da68062feb360391baf4c3c7f015d8fd`; this is not an original archive.

The two existing fixed clip and clear-depth GPU fixtures were rerun at clean source `6b95c8d15efd03cea603de8ae27887f9c765edd0` because their original observations were unavailable; both passed. Re-evaluating those new raw observations with the `current-dc9f4983` reset application capture yields `RESET_OPTICAL_PILOT: QUALIFIED` and 393 same-pixel depth-backed recoveries. The historical fixture records were not reconstructed or overwritten.

The four fixed tilted application frames were also recaptured at clean post-main source `6b95c8d15efd03cea603de8ae27887f9c765edd0`, avoiding an unreviewed equivalence exemption for the intervening shared registry and Oblique Tabletop changes. The expanded capture-source check covers all application source trees, configuration and capture producers and still fails closed on differences. With a separately named exact source profile, the tilted aggregate accepts the four frames and retained controlled response: 395 calibrated and 394 stress recovered cells, six accepted witness pairs and no unexpected sampled first-hit changes. These are pre-activation observations, not qualification of the eventual production default or eventual head. The original three requested ZIPs remain unlocated and their historical integrity has not been verified; A2 remains blocked, with production default disabled.

Affected validation at `7a10e3f8` failed one full-suite test: `historicalSourceExecution.test.ts`'s `previous-manifest` case passes the current manifest to an exact historical normalization and its mock returns an empty source JSON. The same normalization returns no match for the canonical `origin/main` manifest, so this requires a separately reviewed historical-governance integration disposition. The failed run and focused reproduction are retained; no release infrastructure was changed and the affected result is not a PASS. Required browser contracts were not completed by that affected run. Exact-head hosted CI and browser workflows are not yet final qualification.

## Canonical release compatibility and production activation

Canonical main `bd116ad2eb40959d298e6fa78c24a8907b1bdf37` integrates #411 and #416. The A2 historical manifest is authenticated by an exact additive edge from blob `6b311c87efb0d8044a1db3cbde83dc27bdf2c483` to canonical blob `21c5bd12c047b9be6f410546fa463d8638a00c02`; #416's predecessor chain remains intact. The seeded browser source verifier retains its canonical profile and authenticates the separately pinned A2 stability spec, test tap, scene-policy and ownership sources. Unknown source blobs fail closed. These checks establish compatibility for review; they do not issue a release artifact or authorize deployment.

Architecture + Foreground now requests its qualified photographic courtyard extent by default, subject to the existing mounted witness, owner-issued snapshot and completion-policy checks. It does not change canonical teaching bounds or camera controls. To roll back for an individual visit, add `a2Extent=legacy` to the Architecture + Foreground simulator URL, retaining any other query parameters. Remove that parameter and reload or navigate back to restore the extended default. Other scenes do not request the courtyard intent. An ordinary legacy request continues to omit the optional policy identity; active extended and fallback requests retain their stronger identity checks.

Current reset and tilted optical aggregates re-evaluate the existing raw observations after an exact before/after blob check for the sole capture-relevant production policy-selection change. Reset has 393 same-pixel RGB/depth recoveries; the tilted aggregate accepts six witness pairs, with 395 calibrated and 394 high-tilt recovered cells. These counts describe the captures, not thresholds. Historical capture hashes and original records remain unchanged. The three redundant original ZIPs were not available in the evidence root; the independently identified current raw captures and fixture observations were used, not reconstructed reports.

In an uninstrumented production preview, the reset near/far clips were 0.01/18 m by default, 0.01/13.53 m with the legacy override and 0.01/18 m after return; each transition completed a fresh request. Sampled film dimensions remained 127 × 101.6 mm. The extended view showed additional courtyard content and returned pixel-identically after rollback. Architecture Rise, Interior Corner, Macro DOF and Mirror Shift each completed a production-preview frame. Test-owned readback and GPU fault tests remain separately identified; native WebGPU, broad E2E and deployment are not qualified by this evidence. Exact-head hosted results and the final release disposition belong to the PR implementation handoff.

### Final review fixes: capture policy and #412

Main `ce8946a6fafe34657c432ddaf636e5d0c8530b20` (#412) was merged without altering its Oblique Tabletop implementation. The merged registry blob is `0437d9e0da732841a3cd591a0ae4764122dcf134`; its change forwards variation only to the Oblique Tabletop RTT asset. The existing browser source verifier now recognizes an additional exact integrated A2 profile, preserving the prior A2, #416 seeded and legacy profiles. Its policy-relevant dependencies remain pinned and unknown registry identities fail closed.

The A2 capture producers now choose `a2Extent=legacy` or `a2Extent=extended` explicitly. They verify the observed policy, current request and completion, frame identity, effective policy identity and measured host clip before saving a frame. On clean source `790905e038ecbe4b7ed218694f5b5f852623f9d5`, the neutral browser sequence produced legacy/extended/legacy at far clips 13.53/18/13.53 m; the tilted sequence produced legacy/extended/legacy/extended/legacy, with all saved frames bound to distinct current requests and the unchanged seed/schema. These are producer-operation observations, not replacement optical qualification captures.

The previously retained reset and tilted aggregates pass after exact capture-source reconciliation. The allowed Git diff includes file modes and both blob identities for the sole A2 policy selection change, the two producer corrections, and the reviewed Oblique Tabletop source changes; no arbitrary path exemption is used. Historical source producer hashes remain checked against their capture-time Git objects; only the separately pinned corrected current tilted producer is accepted alongside the exact integrated source diff. Original redundant ZIPs were not recovered or claimed. Exact-head hosted checks and their outcomes are recorded in the PR handoff and revision-specific evidence archive.
