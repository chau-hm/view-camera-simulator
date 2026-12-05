# Ground Glass Seeded Stability Migration — Predeclared Acceptance Rationale

Date: 2026-12-02
Scope: Architecture + Foreground high-tilt stability contract on canonical main. This specification is limited to test acceptance. It does not qualify A2, alter production optics, or change any other scene's variance assertion.

## Decision basis

The affected statistic compares population variance over an entire seeded image. It changes with scene composition, projected geometry and material variation as well as optical processing. The retained failures include main and A2 legacy output for seed 1308956167 with byte-identical screenshots and the same ratio (0.4993828987), and an A2 matched policy pair for seed 2706139994 with 0.50308 legacy and 0.46578 extended. The 0.5 cutoff therefore rejects at least one unchanged main image and varies across a matched clip-policy pair. It is not an isolated optical-response measurement. Keep variance and the existing raw/final minimum-content checks as descriptive/sanity evidence, but do not use this global ratio as the high-tilt optical acceptance criterion.

The replacement has two separate observable contracts:

1. The application test proves each settled control state and each Raw toggle has a newly completed semantic request, with same-frame source/final pixel observations, correct actual execution mode, finite preparation, and nonblank content. The processed application output must not be an exact copy of the source bytes. This identity check has no candidate-fitted tolerance: with equal dimensions, raster origin, `NoColorSpace` RGBA8 representation and the same display-copy operation, a sharp-source copy produces the same bytes; an identical source/final buffer is rejected for a processed request. A fault that copies the actual source target into the processed output must fail this same comparator. Intentional Raw RTT is evaluated as bypass and may legitimately reproduce the source; it must have the fresh request and bypass pass sequence.
2. The independently qualified A1 depth-edge fixture provides the physical optical-response requirement and executable fault sensitivity. A same-frame application pixel difference alone is not treated as proof of correct physical blur.

For the application observation, use raw source and final output captured for the same completed frame/request, target dimensions, raster origin and pixel representation. Do not compare a DOM screenshot against an RTT target or compare different frames. If current instrumentation cannot establish these identities, the application pixel claim remains unproven; do not replace it with DOF props, stale contentful flags, profiler counters, or expected state.

## Independent A1 physical reference

Reuse `src/tests/render-quality/groundGlassA1OpticalAcceptance.ts` and the existing WebGL2 A1 depth-edge fixture. Its declared reference is a parallel 150 mm thin lens, focus at 400 mm, finite background at 410 mm, f/2.8, 127 mm film width, 512 × 384 source, and a 32-sample disk gather. The fixture uses a D16 depth attachment with near/far distances 10/4000 mm, RGBA8 source and output, and independently known stripe geometry.

The thin-lens image distances are:

- Focus: `vF = fF/(F-f) = 240 mm`.
- Background: `vD = fD/(D-f) = 236.5384615 mm`.

With the fixture's declared sign convention, the independently expected background signed CoC diameter is `+0.7839721 mm` (far-side positive). Aperture radius is `f/(2N) = 26.7857143 mm`; the parallel-plane aperture-to-film scale `|1-vF/vD|` gives a circular footprint radius of `0.3919861 mm`, or `1.58029` source pixels using `512/127 px/mm`.

The existing evaluator's allowances are fixed by representation, not candidate measurements:

- Perspective D16 depth uses 65,535 intervals. At 410 mm, half-code inverse-projection uncertainty is `0.1279714 mm`; propagated through the thin-lens CoC relation it contributes `0.0097910 mm` diameter uncertainty.
- Signed CoC is RGBA8-encoded over 12 mm with 127 positive intervals, so the output half-code is `0.0472441 mm`. Combined diameter allowance is `0.0570351 mm`.
- Footprint radius storage is RGBA8 over 6 mm; its half-code plus half the propagated depth-CoC error gives `0.0166602 mm` (`0.06717 px`) radius allowance.
- The local contrast prediction starts from the actual RGBA8 source luminance row, applies the physical radius, declared uniform-area disk quadrature plus center sample, and nearest source filtering. Final RGBA8 luminance rounding is bounded by 0.5 code because the luma weights sum to one; the existing additional 0.01-code accumulation margin yields ratio tolerance `0.51/sourceDefocusedContrast`. It is not tuned to candidate output.

The fixture acceptance requires the measured signed CoC and radius to be inside those bounds, predicted and observed local contrast ratio to agree within the independently calculated source-specific quantization interval, focused detail ratio within the existing 0.97–1.03 interval, and edge red contamination within the existing two-code limit. These values and rules come from the independent geometry, source pattern, sample layout and storage formats.

## Required executable control outcomes

Run the existing A1 fixture test as part of the same required focused browser qualification route as the seeded stability test; the stability result alone cannot satisfy optical qualification. Preserve the fixture's current behavior and require the same evaluator for each actual GPU variant:

- Production candidate: accepted.
- Existing GPU zero-blur shader fault: rejected for `insufficient-defocus`.
- Existing GPU excessive-footprint fault: rejected for both `optical-footprint-mismatch` and `excessive-blur`.
- Restored production shader: accepted and pixel-identical to candidate.
- Intentional raw bypass: accepted only in bypass mode with the actual bypass pass sequence; presented as processed must fail pass identity.

This reuses the already exercised A1 production shader functions and actual WebGL2 fixture fault path. Do not claim that a prop mutation or an offline-only metric mutation is GPU fault sensitivity. Do not repeat the complete A1 research matrix for each seed.

## Application request and Raw-toggle requirements

After final rise, tilt, focus and aperture changes, wait for the semantic request ID to change and for that same ID to be the last completed request with `completed` status before reading metrics or pixels. For each of the four Raw toggles, record the prior request, make the toggle, then wait for a fresh matching completed request before reading. Bind the completion, source readback, final readback, preparation and pass observation to the same frame ID, renderer/resource generation and subject generation where exposed.

For processed mode require the actual processed pass list (`sceneRender`, `cocFootprint`, `farGather`, `nearGather`, `composite`, `display`) from the current transaction; do not infer it from enabled flags or accumulated profiler counters. For Raw mode require the intentional bypass list (`sceneRender`, `composite`, `display`) and treat source/final equality as permitted. In both modes require equal readback dimensions, compatible RGBA8 representation/origin, complete buffers, opaque expected pixels, spatially nonuniform source/final content, and finite same-frame optical preparation. For processed mode reject byte-identical source/final observations and exercise the same check with a test-owned GPU source-copy fault. The physically expected blur magnitude and fault rejection come from the separately required A1 control above, not from a threshold selected on an Architecture + Foreground candidate frame.

Preserve the six-state transition sequence, all four Raw toggles, focus diagnostics, page/console error checks, existing timeouts, other scenes' variance assertions, and the original two Playwright test declarations/titles to retain M7V inventory identity. Keep all known failing seeds as regression references; keep one previously passing reference. Seed 2706139994's extended result is contextual only and must not introduce A2 behavior into this main-based PR.

## Qualification boundary

A replacement is review-ready only when (a) current application evidence rejects stale, blank, unexpected-bypass and source-copy output, (b) the required A1 GPU fixture passes its physical candidate and restored checks and rejects the actual zero-blur and excessive-footprint faults, (c) all fixed seeds execute against settled current frames, and (d) the historical/M7V inventories remain valid without relaxed expectations. This specification supplies no evidence that these runtime gates have passed.
