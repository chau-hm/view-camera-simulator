# Table Tilt Phase C.1 qualification

This follow-up to the [Phase C review](../phase-c/README.md) examines teaching legibility, refines the courtyard visible through the studio window, measures the resulting workload and verifies the production Observer vantage. [PR #401](https://github.com/chau-hm/view-camera-simulator/pull/401) remains a draft.

The locked 1448 × 1086 target was reverified as SHA-256 `a685b8efb8ea101827c49945c124c5afa21be1680f53cd18433b55319f1521f9`. [Phase A](../README.md), [Phase B](../phase-b/README.md) and [Phase C](../phase-c/README.md) retain their original evidence. The [capture index](capture-index.json) identifies comparison sources, image hashes and measurement settings.

| Sheet | Evidence |
| --- | --- |
| [C1-A · Ground Glass](ground-glass-qualification.jpg) | Physical-film regions, lighting control, actual +9°/−9° image and Focus Loupe comparison, apertures and viewing modes |
| [C1-B · Courtyard](courtyard-refinement.jpg) | Reviewed C and selected C.1 in the default Observer, matched window and shadow crops, expanded and overhead views |
| [C1-C · Performance](performance-qualification.jpg) | Matched startup and steady-state comparisons, isolated exterior and timber measurements, resource counts and measurement limits |
| [C1-D · Technical integration](technical-qualification.jpg) | Production and historical Observer evidence, teaching contracts, deterministic replay, lifecycle, scope and independent critique |

## Teaching illumination

The comparison uses the existing physical film-plane projection and display UV mapping. It projects each calibrated patch's four corners at its actual surface height and masks the native, displayed PNG at pixel centers. It uses linearized sRGB display luminance for descriptive statistics. It records the rendered Raw and Upright orientations and the actual inspection crop from the public 4× Focus Loupe. The browser window is 1440 × 1000 at DPR 1, the displayed film canvas is 514 × 411, and the Standard WebGL2 internal RTT is 655 × 524. The matched comparisons use f/11 and 6130 mm. The selected +9° scores are 100% / 100% / 100%, and the opposite −9° scores are 0% / 0% / 0%.

All corners of the near card, middle notebook and far book patches are inside the film. Their projected areas are 12.50, 6.63 and 2.90 mm², or about 205, 108 and 47 native display pixels. The short axes are 6.99, 3.39 and 1.93 pixels, with modeled fine-feature pitches of 0.77, 0.34 and 0.21 pixels in the compressed direction. The near target center falls about 4.5% down the raw film, so the bounded 25%-height Loupe keeps it near the crop edge. The [capture index](capture-index.json) records which statistics are descriptive and which frames use the Loupe.

The earlier wall-heavy central crop went from 52.4 to 41.7 on the reported display scale. At +9°, provisional masked medians in the matched standard film run are:

| Display luminance, linearized (0–1) | Phase B | C.1 geometry with B light | Selected C.1 L2 |
| --- | ---: | ---: | ---: |
| Near cup patch | 0.00666 | 0.00381 | 0.01196 |
| Middle notebook patch | 0.03523 | 0.01224 | 0.00832 |
| Far book patch | 0.02624 | 0.02445 | 0.02297 |

These values describe small projected regions. They cannot establish pattern contrast when the pattern is undersampled. Camera, film, chart and focus parameters retain their Phase B calibration. The raw bypass, processed Raw and Upright Assist are included, with public f/5.6, f/11 and f/22 gains of 3.858, 1.000 and 0.250.

The independent mounted review identified the far checker at both tilts. The +9° Loupe shows better separated light and dark checks and a clearer book edge. The −9° image spreads the light bands. The difference is subtle at normal size. The projected near card and middle notebook regions could be located by coordinates. Their intended bars and lines remained indistinct in the public, panned Loupe at either tilt. Phase B exhibits the same recognition problem. The far pattern has a roughly 5-pixel coarse horizontal period at standard size, which explains why alternating columns remain visible while its thinner rows are unresolved.

The fixed-environment light comparison brightened the near patch and reduced the sampled middle patch contrast under L2. The effect on actual middle-line readability is unresolved. The reviewed C and selected C.1 native processed images are pixel-identical at each of +9° and −9°. This establishes that the courtyard candidate introduced no visible difference in those matched film frames.

**Outcome C · teaching illumination needs review.** Retain L2 since the controlled images do not establish a lighting change that restores the unreadable patterns. The unresolved near and middle charts block the Phase C.1 teaching gate for Phase D and final merge. A separate Table Tilt Ground Glass Framing Investigation can examine how the narrow tabletop projection and label locations correspond to the actual raster. All 15 physical sample points are in the film, while both near tabletop corners fall outside. Leave the photographic camera, projection and teaching calibration under their existing contracts during Phase C.1.

## Courtyard

The selected courtyard adds fuller forked olive crowns and low vegetation rooted in a shallow masonry border on the existing paving. The olives, sill dressing, wall and return establish depth at the retained O3 entry pose. With the seed, renderer, pose and optics matched, 5,361 of 9,951 sampled window pixels changed and all 79,982 sampled table and floor pixels were identical. The four modeled openings are clear in both directions. Ray probes found zero new intersections with the 15 canonical or 1,875 dense chart-to-key rays, and zero intersections for 3,111 table rays inside the key shadow camera. The exterior geometry adds no texture maps. The independent critic found clearer silhouettes and depth while the studio remained the primary visual subject. One integrated refinement round was sufficient for the exterior.

The production visibility test resolves the Observer camera placement through the scene framing helper. Tests inspect first registered-mesh hits for both sill props, all four panes, the solid dividers, courtyard depths and three diagnostic centers. Additional rays exercise the original Observer pose, soil and planter support, and placement beyond the window reveal. Historical camera coordinates remain a regression input. Production presentation uses the separately resolved scene definition.

## Performance and ownership

The benchmark compares the Phase B candidate, the exact reviewed C finish and integrated C.1. The startup comparison uses four fresh Node processes per mode. One browser interval measures both surfaces and page scheduling. Renderer submission counts include work such as shadow passes. The texture estimate sums the RGBA base level plus generated mipmaps and excludes render targets and driver overhead. CPU time around texture upload calls covers submission through the first contentful frame. GPU transfer and compositing time are outside those measurements.

In the matched C.1 factory comparison, the second seeded consumer dropped from 157.5 to 63.4 ms median after the two immutable timber color and detail pixel bundles could be reused by the same live descriptor. The first consumer measured 314.2 and 309.5 ms. A weak key bounds the cache to the descriptor lifetime. A fresh descriptor generates both role bundles again, and the same seed reproduces the role-map bytes. Two seeded timber roles use about 3 MiB of CPU pixel data across two consumers, down from about 6 MiB. Separate materials, DataTexture wrappers, texture sources and renderer contexts retain ownership, so the per-subject texture storage estimate is unchanged by this optimization.

Bundled Chromium 149 identified SwiftShader for both WebGL2 surfaces on an Apple M4 Pro. Two fresh browser contexts per phase used the legacy Observer pose for the matched three-way comparison, with eight warm-up intervals and 24 measured intervals each. Phase B cadence p50 was 258.2 / 216.7 ms, reviewed C was 233.2 / 216.8 ms, and selected C.1 was 216.7 / 233.3 ms. The second C.1 run had a 366.6 ms p95 tail. These samples expose variability and did not reproduce a consistent slowdown from Phase B to reviewed C. They do reproduce greater rendering work. Observer draws rose 350 → 378 → 382 and Ground Glass draws 338 → 353 → 355. Effective subject triangles rose 32,200 → 42,504 → 50,062, with estimated texture storage of 3.92 → 14.75 → 14.75 MiB per subject. Ground Glass CPU submit p50 was 0.7–0.8 ms.

An isolated reviewed C run without courtyard construction removed 8,740 subject triangles. Observer submissions went from 378 draws and 75,020 submitted triangles to 366 draws and 66,196 triangles. Ground Glass changed by three draws and 84 triangles. The software cadence result is a one-pair diagnostic. Separate browser startup measurements show shared descriptor identity in both factory calls and second factory wall time of 99.0–102.8 ms at reviewed C and 43.9–54.5 ms at C.1. First contentful Ground Glass timing includes a diagnostic readback. In the browser, the final first-contentful reports varied across runs, so the factory optimization supports a startup work reduction without proving earlier presentation. Material cost and texture upload completion are unresolved.

One separate headed Chrome 158 run identified ANGLE Metal Apple M4 Pro in both WebGL2 contexts. At the final O3 pose it recorded whole-page cadence of 16.7 ms p50 and 17.7 ms p95 over 24 intervals. Ground Glass reported hardware GPU query timing of 13.23 ms p50 and 15.01 ms p95 over 55 samples. After timed sampling, the shadow probe reported 143 draws and 48,458 submitted triangles per surface per sampled shadow pass. Matched Phase B and C native samples and native WebGPU remain outside this result.

## Integration and replay

The protected Phase B teaching-only signatures and the independent Phase C subject signatures outside the ornamental courtyard matched. Existing 60 canonical sample rays, 2,916 dense visibility rays, obstruction negative controls, public calibration and chart materials remain covered. The selected appearance passes cleared the Dream Loop guard against `70fdfe69` for the exterior and `0225a442` for the timber change. The test-only commit covers both production and historical Observer views and checks actual disposal events and seed replay.

In the mounted hardware browser run, the public All Scenes link and another scene detached both original canvases without reloading the document. Returning to Table Tilt mounted fresh canvases and a new Ground Glass owner. Observer recovered 155 geometries and 52 textures. Ground Glass recovered 148 geometries and 59 textures. Both matched their positive counts before navigation with the same view and overlays.

The public schema-v1 routes rendered seeds 0, 1, 284719 and 4294967295 in both consumers. Regenerate followed by browser Back replayed 284719 in the same document. Ground Glass replay matched the complete image and PNG hash. The Observer scenes matched pixel for pixel within an 8-pixel inset. Four pixels changed at the outer rounded corner in the complete screenshot. CPU role-map bytes matched on a fresh equivalent descriptor, while the live-descriptor test verified independent geometry, materials, textures and disposal events.

The reviewed GitHub run timed out in the Table Tilt resource assertion. The revised test compares identities independently of pixel contents, checks disposal events, and preserves byte equality tests. Its exact-runtime focused run passed in 468 ms. [Reviewed GitHub CI run](https://github.com/chau-hm/view-camera-simulator/actions/runs/46274611154)

## Validation record

The first C.1 evidence revision, `8eff85684a39a810172b1f2f91fb9dde6569f3c2`, passed all 4,944 unit and integration tests in 405 files. CSS structure, lint, typecheck, build, the official Dream Loop capture, M7R evidence integrity, M7V policy integrity and seven targeted Table Tilt Chromium checks also passed. The build reported the existing chunk-size warning. The exact runtime source tree is `ba561e967aff997868795d1bc3e2408bd359267f`.

Local Affected selected the full Vitest fallback for provisional scene owners and unmapped retained evidence. After Vitest and the Mirror Shift Guided spec passed, the Mirror Shift rig browser spec stopped the sequence on local loading and viewport timing assertions. The first assertion reproduced on reviewed Phase C. The second passed on the C.1 retry and also showed a timing failure on reviewed Phase C at a later readiness check. The PR handoff records subsequent owner checks and separates local results from the authoritative workflow.

The first published workflow rejected its historical routing metadata after the existing main base was refreshed in the PR API. Local changed-path historical routing reports `NOT_APPLICABLE` with Mirror Shift under ordinary CI. This separate documentation revision allows a fresh authoritative event with the refreshed PR base. [First C.1 workflow attempt](https://github.com/chau-hm/view-camera-simulator/actions/runs/46279966548)
