# A2 F1 — Pre-capture tilted local-response specification

**Purpose.** Qualify the production physical-CoC → production gather response for one bounded nonparallel lens/film configuration. This controlled test-owned fixture complements the already accepted Architecture + Foreground tilted application captures; it is not an application capture and does not expand qualification to arbitrary tilts.

## Fixed profile

Reuse the test-owned A1 depth-edge pipeline and its production CoC and gather shader sources. Keep the legacy fixture and its evaluator/source pins unchanged. Use one finite patterned plane, fully covering the response ROI, so every gather tap in that ROI sees the same surface. Do not use depth-edge pixels for this local-response measurement; the already accepted neutral/clear-edge depth-rejection evidence remains the depth-edge qualification.

- Render target: 512 × 384; lock the historic A1 harness projection and horizontal film scale `512/127`, nearest source filtering, 32 golden-angle disk proposals plus the center sample, and actual source/final buffers. A different mapping requires a separately amended specification before candidate capture.
- Camera/lens center: world origin; camera forward and film normal: +Z.
- Focal length 150 mm; f/4; focus object plane has lens-normal distance 400 mm. Its image distance is 240 mm. Set the film plane through the focused on-axis image point at (0, 0, −240 mm), normal +Z.
- Lens tilt: 6.6° about camera X relative to the film plane. Lens normal `n=(0,sin(6.6°),cos(6.6°))`; aperture axes `X=(1,0,0)` and `Y=(0,cos(6.6°),−sin(6.6°))`.
- Defocused surface: one plane parallel to the lens plane, `n·p=450 mm`, with a known high-contrast striped material. Its center-ray witness is `(0,0,450/cos(6.6°))`, approximately `(0,0,453.002 mm)`. Use the fixed interior response ROI `x=[224,288), y=192` (WebGL bottom-left raster coordinates). Use the same plane geometry, stripes, materials, optical state, target dimensions and browser for both clips.
- Clip policies: near 0.01 m and far 13.53 m; near 0.01 m and far 18.00 m. The fixture’s camera projection/inverse, CoC and gather clip uniforms must each match the policy actually rendered.

This profile exercises a representative 6.6° lens/film nonparallel relation while keeping the sample surface’s lens-normal distance fixed across the horizontal response row. The independent aperture-boundary-to-affine-ellipse residual is 0.010663 mm (0.042988 source px), within the accepted 1/16 px diameter scale. The chosen aperture and object distance give a nonzero, measurable footprint below the 16 px gather cap.

## Independent physical reference

Use the existing independent tilted-lens derivation (`deriveTiltedOpticalReference` from `scripts/ground-glass-a2/tilted-reference.mjs`), not the production CoC implementation. At the stated center-ray hit, using the actual film plane and basis, it gives:

- lens-normal object distance: 450 mm;
- image point Z: −226.501076 mm; film-side distance: +13.498924 mm, hence positive far-side CoC;
- signed area-equivalent diameter: **+2.227492675 mm**;
- major/minor physical radii: **1.117455312 mm / 1.110049674 mm**;
- major axis X at the center witness; orientation: 0° modulo π;
- with the historic horizontal film scale `512/127`, major/minor projected radii are **4.505017 / 4.475161 px** and diameter is **8.980128 px**.

Use the existing accepted physical tolerances, independently scaled by the fixture’s source pixel pitch: signed diameter error ≤ 1/16 source pixel; each physical footprint radius error ≤ 1/32 source pixel. For the historic `512/127` horizontal mapping these are 0.015502 mm and 0.007751 mm respectively. Verify the stored half-float CoC/axis values and their actual decode contract.

At the center witness, the major/minor projected radius difference is 0.029856 px, below the 0.0625 px two-radius-tolerance resolution criterion. The footprint is therefore near-circular for this bounded accuracy contract: retain measured axes, but mark orientation unresolved and do not require or claim orientation discrimination. Across the fixed 64-pixel ROI the independent plane-point calculation should confirm that axis/radius variation remains within the same predeclared allowance; otherwise narrow the ROI before any confirmatory run and recompute the response model.

The source depth attachment must be measured at runtime. Prefer the actual 24-bit depth attachment. At 450 mm, a conservative full D24 code interval for the two clip ranges contributes approximately **0.000216 source pixel** to diameter uncertainty, below the 1/16 px diameter limit; include binary32 reconstruction and storage quantization separately. If the attachment is not D24, derive and report its own full-code optical uncertainty before judging candidate output. Do not apply the D24 bound to D16 or infer depth bits from the Three.js configured type.

## Local-response decision (fixed before candidate output)

Predict the local response from the captured **source input row only**, independent physical footprint, and the production gather’s declared sampling pattern: the source-center sample plus 32 uniform-area golden-angle disk proposals, transformed by the physical footprint, nearest-filter source lookup, and the fixed ROI. Compare population standard-deviation contrast of the predicted row with source contrast. Compare the actual processed candidate’s same ROI ratio to that prediction with the existing A1 final-RGBA8 rounding allowance `0.51 / sourceContrast` (luminance weights sum to one); do not tune this allowance from candidate pixels. Require source contrast ≥ 50 luminance codes so the bound remains ≤ 0.0102 and the row contains meaningful texture.

For sensitivity planning, the current A1 harness geometry/material (420 mm pattern plane, 24 alternating stripe cycles, same colors) produces a modelled period of about 28 px under its existing projection. With the fixed ROI and all stripe phases, the pre-capture model predicts candidate ratios **0.777–0.824**, zero-blur ratio **1.000**, and the ×3 footprint fault after the production 16 px cap **0.213–0.240**. These are analytical fixture-model outputs, not GPU observations or fitted acceptance values. Under a corrected physical film-aspect mapping the corresponding modeled intervals are 0.819–0.873 and 0.417–0.468; the fault separation remains sufficient. Lock one actual camera/film mapping in the fixture and use the matching precomputed model before any candidate run. If the actual source row differs in phase or byte values, the evaluator may recompute the prediction from that source row, but its fixed sampling, physical-radius and quantization rules must remain unchanged. Reject the fixture setup if the model’s candidate interval plus quantization allowance includes 1.0 or the excessive-footprint response.

A candidate passes only when each clip-policy observation independently passes physical signed-CoC/axis checks and actual local-response checks. A gather-only zero-blur GPU fault must return the sharp source and be rejected by the same evaluator. An actual CoC-stage ×3 major/minor radius GPU fault must be rejected for physical footprint and local-response mismatch. Restore production shader behavior and require it to pass the same evaluator. Run candidate, fault and restored under both clip policies. Preserve the actual source, depth, CoC and final pixel buffers and distinguish GPU shader faults from offline comparator mutations.

## Scope and evidence limits

This specification qualifies one fixed f/4, 6.6° test-owned local-response reference and the two declared clip intervals. It does not qualify arbitrary tilt, other apertures, depth-edge behavior beyond already accepted fixtures, the full courtyard’s local image response, native WebGPU, or every GPU’s arithmetic. The already accepted actual application tilted observations remain the evidence for Architecture + Foreground first-hit geometry, reconstructed depth, signed CoC, footprint and visibility. Do not infer application-capture status from the controlled fixture.
