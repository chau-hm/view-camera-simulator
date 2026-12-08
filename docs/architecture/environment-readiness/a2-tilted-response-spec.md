# A2 F1 — Pre-capture tilted local-response specification

**Purpose.** Qualify the production physical-CoC → production gather response for one bounded nonparallel lens/film configuration. This controlled test-owned fixture complements the already accepted Architecture + Foreground tilted application captures; it is not an application capture and does not expand qualification to arbitrary tilts.

## Fixed profile

Reuse the test-owned A1 depth-edge pipeline and its production CoC and gather shader sources. Keep the legacy fixture and its evaluator/source pins unchanged. Use one finite patterned plane, fully covering the response ROI, so every gather tap in that ROI sees the same surface. Do not use depth-edge pixels for this local-response measurement; the already accepted neutral/clear-edge depth-rejection evidence remains the depth-edge qualification.

- Render target: 512 × 384; film window 127 × 95.25 mm. Set camera vertical FOV to `2 atan(95.25/(2·240))` and aspect to 512/384, so horizontal FOV matches 127 mm at the 240 mm image-side reference. Set sampled film width/height to 127/95.25 mm. Both axes then have 512/127 = 384/95.25 source pixels/mm and 127/512 mm/source-pixel. Preserve nearest source filtering, 32 golden-angle disk proposals plus the center sample, and actual source/final buffers.
- Camera/lens center: world origin; camera forward and film normal: +Z.
- Focal length 150 mm; f/4. Use 400 mm as the declared nominal thin-lens object-distance reference, giving a 240 mm image-side axial reference. Set the actual film plane point to (0, 0, −240 mm), normal +Z. Since lens and film are nonparallel, derive the sample CoC from the full tilted reference and actual film plane; do not treat the nominal 400 mm plane as a parallel-plane focus oracle.
- Lens tilt: 6.6° about camera Y relative to the film plane. Lens normal `n=(0,sin(6.6°),cos(6.6°))`; aperture axes `X=(1,0,0)` and `Y=(0,cos(6.6°),−sin(6.6°))`.
- Defocused surface: one plane parallel to the lens plane, `n·p=450 mm`, with a known high-contrast striped material. Use the fixed interior response ROI `x=[224,288), y=192` (WebGL bottom-left raster coordinates). With the Three.js `lookAt(+Z)` camera world basis `diag(-1,+1,-1)`, the mandatory center witness is the actual pixel-center ray at UV `(256.5/512, 192.5/384)`, intersected with this plane at world point `(-0.234081354, +0.234081354, 452.975067304) mm`. Do not substitute the optical-axis point. Use the same plane geometry, stripes, materials, optical state, target dimensions and browser for both clips.
- Clip policies: near 0.01 m and far 13.53 m; near 0.01 m and far 18.00 m. The fixture’s camera projection/inverse, CoC and gather clip uniforms must each match the policy actually rendered.

This profile exercises a representative 6.6° lens/film nonparallel relation while keeping the sample surface’s lens-normal distance fixed across the horizontal response row. The independent aperture-boundary-to-affine-ellipse residual is 0.010676 mm (0.04304 source px), within the accepted 1/16 px diameter scale. The chosen aperture and object distance give a nonzero, measurable footprint below the 16 px gather cap.

## Independent physical reference

Use the existing independent tilted-lens derivation (`deriveTiltedOpticalReference` from `scripts/ground-glass-a2/tilted-reference.mjs`), not the production CoC implementation. At the exact raster pixel-center hit above, using lens center `(0,0,0)`, the declared lens/aperture basis, and the actual film plane/basis, it gives:

- lens-normal object distance: 450 mm;
- image point `(+0.117040677, -0.117040677, -226.487533652) mm`; film-side distance: +13.512466348 mm, hence positive far-side CoC;
- signed area-equivalent diameter: **+2.229927269 mm**;
- major/minor physical radii: **1.118643371 mm / 1.111296002 mm**;
- major axis X at the center witness; orientation: 3.137085988 rad modulo π;
- with the matched film-to-target scale (`512/127` in X and `384/95.25` in Y), the major-axis vector is approximately `(-4.509761, -0.020324) px` and the minor-axis vector `(-0.020191, +4.480140) px`. Use these vectors in the gather-response model.

Use the existing accepted physical tolerances, independently scaled by the fixture’s source pixel pitch: signed diameter error ≤ 1/16 source pixel; each physical footprint radius error ≤ 1/32 source pixel. The matched axis pitch is 127/512 = 95.25/384 = 0.248046875 mm/source-pixel, giving 0.015503 mm diameter error and 0.007751 mm radius error. Verify the stored half-float CoC/axis values and their actual decode contract.

At the center witness, the major/minor radius difference is 0.007347 mm, or 0.02962 px, below the 0.0625 px two-radius-tolerance resolution criterion. The footprint is therefore near-circular for this bounded accuracy contract: retain measured axes, but mark orientation unresolved and do not require or claim orientation discrimination. The independent plane-point calculation across `x=[224,288), y=192` gives major/minor radius variation of approximately 0.00055 mm, within the predeclared radius allowance. Keep this geometry-only check; if the final fixture projection changes, recalculate it and the source-row model before candidate execution.

The source depth attachment must be measured at runtime. Prefer the actual 24-bit depth attachment. At this approximately 450 mm witness, a conservative full D24 code interval for the two clip ranges contributes approximately **0.000216 source pixel** to diameter uncertainty, below the 1/16 px diameter limit; include binary32 reconstruction and storage quantization separately. If the attachment is not D24, derive and report its own full-code optical uncertainty before judging candidate output. Do not apply the D24 bound to D16 or infer depth bits from the Three.js configured type.

## Local-response decision (fixed before candidate output)

Predict the local response from the captured **source input row only**, independent physical footprint, and the production gather’s declared sampling pattern: the source-center sample plus 32 uniform-area golden-angle disk proposals, transformed by the physical footprint, nearest-filter source lookup, and the fixed ROI. Compare population standard-deviation contrast of the predicted row with source contrast. Compare the actual processed candidate’s same ROI ratio to that prediction with the existing A1 final-RGBA8 rounding allowance `0.51 / sourceContrast` (luminance weights sum to one); do not tune this allowance from candidate pixels. Require source contrast ≥ 50 luminance codes so the bound remains ≤ 0.0102 and the row contains meaningful texture.

For sensitivity planning, use the 420 mm patterned plane, 24 alternating stripe cycles and the existing A1 colors. Under the corrected physical projection, the modeled stripe period is 37.38 px. Across all stripe phases at the fixed ROI, the pre-capture model predicts candidate ratios **0.819–0.873**, zero-blur ratio **1.000**, and the ×3 footprint fault (13.53 px, below the production 16 px cap) **0.417–0.468**. The source contrast is 58.26–59.31 luminance codes, so the predeclared output-quantization allowance is at most 0.008754. These are analytical fixture-model outputs, not GPU observations or fitted acceptance values. If the actual source row differs in phase or byte values, the evaluator may recompute the prediction from that source row, but its fixed sampling, physical-radius and quantization rules must remain unchanged. Reject the fixture setup if the model’s candidate interval plus quantization allowance includes 1.0 or the excessive-footprint response.

A candidate passes only when each clip-policy observation independently passes physical signed-CoC/axis checks and actual local-response checks. A gather-only zero-blur GPU fault must return the sharp source and be rejected by the same evaluator. An actual CoC-stage ×3 major/minor radius GPU fault must be rejected for physical footprint and local-response mismatch. Restore production shader behavior and require it to pass the same evaluator. Run candidate, fault and restored under both clip policies. Preserve the actual source, depth, CoC and final pixel buffers and distinguish GPU shader faults from offline comparator mutations.

## Scope and evidence limits

This specification qualifies one fixed f/4, 6.6° test-owned local-response reference with a 127 × 95.25 mm film window and matching 512 × 384 projection, under the two declared clip intervals. It does not qualify arbitrary tilt, other apertures, depth-edge behavior beyond already accepted fixtures, the full courtyard’s local image response, native WebGPU, or every GPU’s arithmetic. The already accepted actual application tilted observations remain the evidence for Architecture + Foreground first-hit geometry, reconstructed depth, signed CoC, footprint and visibility. Do not infer application-capture status from the controlled fixture.
