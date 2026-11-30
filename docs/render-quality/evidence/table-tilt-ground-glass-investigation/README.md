# Table Tilt Ground Glass investigation — interim findings

**DEFERRED — HISTORICAL TEACHING LEGIBILITY INVESTIGATION.** This report records an incomplete investigation of draft PR #401 at `43d74bec060be9a388359f7481ac71f28bab5c14`. No final optical solution was selected and no experimental optical implementation was retained. The historical limitation is deferred to a separate future investigation. Phase D qualifies whether its changes introduce or materially aggravate a regression.

The existing photographic camera, diagnostics, calibration, L2 light, O3 Observer presentation and production renderer remain unchanged. The locked 1448 × 1086 visual reference retains SHA-256 `a685b8efb8ea101827c49945c124c5afa21be1680f53cd18433b55319f1521f9`. [Phase C.1 evidence](../table-tilt-editorial-studio/phase-c1/README.md) retains the earlier matched captures.

## Geometry and sampling

The canonical world frame uses millimetres, +X right, +Y up and +Z from the lens toward the tabletop. The renderer converts millimetres to world units at 0.001. The photographic lens is at the origin, with a 150 mm lens and 127 × 101.6 mm film. At +9° and focus 6130 mm, the lens normal is `(0, −sin 9°, cos 9°)`, the image distance is 153.76254 mm and the level film center is at z = −151.86947 mm. The calibration plane is at y = −958.868 mm. The tabletop top is at y = −1052.468 mm.

The near, middle and far chart centers are (−350, −958.868, 3148), (0, −958.868, 4600), and (350, −958.868, 5900) mm. Independent source-derived calculations reproduce the earlier Raw positions at 514 × 411 as (188.66, 18.37), (257.00, 77.44), and (293.46, 105.66) pixels. Raw maps physical film UV to (1−u, v), and Upright maps it to (u, 1−v). Both near tabletop top corners project outside the film in the selected state.

The projected patch short axes are approximately 6.99, 3.39 and 1.93 displayed pixels. Fine features along the compressed depth direction have estimated periods of 0.77, 0.34 and 0.21 pixels. The far checker's wider horizontal columns remain recognizable in the retained public view, while its compressed rows do not establish full two-dimensional pattern recognition. Numeric focus scores establish the model's calculated focus relationship, while the retained images show that near and middle patterns remain difficult to identify.

## Renderer findings and alignment boundary

A fresh public Standard Chromium WebGL2 capture recorded a 514 × 411 CSS film, 771 × 616 drawing buffer and 655 × 524 internal RTT. The 4× Focus Loupe changes the off-axis camera frustum to a 0.25 × 0.25 film window, rerendering the physical crop at the existing RTT dimensions. It increases local linear sampling density by four. The near chart is close to the film edge, so the bounded crop cannot center it. Raw RTT Debug bypasses CoC and near/far gathers. Relative illumination gain remains neutral, natural illumination and image-circle coverage masking are disabled, and the final composite and orientation mapping remain active.

A temporary Vite transform injected colored, depth-disabled point markers at the three calibrated centers. At high quality and DPR 2, the observed full Raw marker centers differed from predictions obtained by applying the mounted RTT camera matrix by roughly 1.6–1.7 device pixels. A deliberately displaced marker at +700 mm X moved 273.18 pixels versus 273.35 predicted. This supports approximate Raw coordinate plumbing in that configuration. It does not establish the pixel positions or visibility of the actual chart surfaces. The probe does not cover chart corners, Upright, the baseline Standard target, or other optical states. The independent reviewer also found false color matches for out-of-frame markers in two Loupe crops. Those matches are excluded. **Projection alignment remains inconclusive** against the requested acceptance criteria.

The original-scene high-resolution reference attempt did not produce a completed capture and metadata after a local Chromium/server retry. No conclusion is supported yet about whether additional sampling restores the near or middle patterns, the individual loss from the DOF stages, or L2's effect on resolved chart contrast.

## Candidate boundary

A source-derived experiment translating the rear film frame by +34 mm brings the tabletop corners and chart regions within the film, while leaving the computed focus plane unchanged. It does not enlarge their projected footprints. Its image-circle coverage, illumination and mounted result remain unqualified. It is a composition candidate and does not demonstrate a legibility improvement. Higher RTT resolution, a local inspection change, physical reframing, altered chart patterns and a hybrid remain experimental alternatives. Their comparative benefit and cost have not been measured sufficiently to recommend an implementation.

Shelf Swing has recognizable chart patterns in retained imagery at the same recorded Standard display and RTT dimensions. It uses different chart geometry and viewpoint, so it is a bounded qualitative comparison. Oblique Tabletop and Macro Oblique Plane are available, but comparable current raster evidence was not obtained.

## Evidence and verification

Independent reviewers inspected the source geometry and the marker method. The latter identified mixed marker-height metadata in an earlier capture and false matches in the color classifier. The corrected matrix calculation and the explicit limitations above reflect that review. Temporary scripts, captures and instrumentation remain under the ignored local investigation directory, separate from production source.

Focused baseline checks passed 57 tests across Table Tilt geometry, optics, mounted visibility, film projection and RTT orientation. Additional source-level optical checks passed 30 tests. These checks do not establish rendered pattern recognition.

At the reviewed head, GitHub historical qualification and Mirror Shift qualification passed. The main hosted CI job reported all 4,968 tests passing but failed on the unhandled Vitest worker `onTaskUpdate` timeout. Hosted smoke and Production Preview were skipped. [Reviewed CI](https://github.com/chau-hm/view-camera-simulator/actions/runs/46282752512)

A future investigation should obtain a completed unaltered high-resolution reference, independently identify actual chart surfaces and corners in Raw and Upright, measure the relevant pipeline stages and compare correct and incorrect focus. It should then evaluate a bounded candidate set and obtain independent review. Human visual acceptance and external merge review remain separate.
