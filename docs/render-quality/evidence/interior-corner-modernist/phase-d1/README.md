# Interior Corner · Phase D.1

The development preview now has a rear-set timber window, an olive courtyard and a preview-owned daylight fill. Review the [architectural comparison](architectural-comparison.jpg), [construction details](construction-details.jpg), [daylight comparison](daylight-comparison.jpg) and [Ground Glass and Guided Lesson](ground-glass-and-lesson.jpg). The [capture index](capture-index.json) records each original PNG hash, capture revision, camera state, pose, renderer and clip values. Native-size captures are retained under `.dream-loop/interior-corner/phase-d1/` in the review worktree.

## Reference and source

The approved reference is *Warm Modernist Gallery Living Room.png*, 1448 × 1086, SHA-256 `00dc6d77b99ac1e47411e8e365890f7a675d77b71c1f7487fb6857f1445e4069`. The composition uses its warm framed window, rear display, and layered foliage. The view camera's canonical room, diagnostic prints, and open front remain the basis of the simulator scene.

| Source | Revision |
| --- | --- |
| Starting PR head | `baf13c2c27cbacee9ce64b636a37c559f60cc937` |
| Reviewed Phase C capture source | `717d111d9ce554291900f7abcd5057dfb84d8164` |
| Integrated main | `99f17a7e267a35be0d044086c5618606855f449a` |
| Merge into the feature branch | `2289ac82d96c3f0bbae57b4d5adadda66e9e7a81` |
| W1 timber assembly | `cef9b4ef` |
| Window and garden with L0 light | `bc672fe9` |
| Preliminary L1 light comparison | `3596f5dd` |
| D.1 after the shadow correction | `7c2459ab95866a08253f9e75bb073c9c746c2394` |
| Selected mounted D.1 source | `4a5ce1090394d69c1e0a8c1b3775167377168a4c` |

## Window, garden and glazing

All dimensions below are world millimetres. Canonical +X remains screen left in the photographic view. The window belongs on the opposite side. The floor is at Y −1400, the ceiling at Y 4200, and the nominal room is 5600 × 9600. The teaching wall centre, interior surface and target plane remain at X +2500, +2410 and +2392, respectively. The near, middle and far targets remain at Z 5800, 8000 and 10400. The 150 mm lens and 127 × 101.6 mm film retain the existing projection and movement signs.

| Element | Layout |
| --- | --- |
| W0 open edge | Accepted Phase C baseline and comparison control |
| W1 selected opening | X −2705, Z 7860–10910 with 3050 total span. Approximately 6460 of the room's front depth stays open for camera and teaching sightlines |
| Window structure | Floor plinth rises 188 into a 62 mm sill with a 222 mm depth. Posts rise from sill top Y −1150 to the head underside at Y 3947. The 108 mm head meets the edge beam at Y 4055 |
| Timber subdivision | Three bays, two 72 mm interior mullions, two 103 mm end jambs, 16 mm stop/rebate strips, and 64 mm transoms at Y 720 and 2440 |
| Terrace | X −3450 to −2800, Y −1490, Z approximately 7900–11900; five pavers and a 90 mm step down. A 42 × 40 × 3100 mm limestone riser closes the 10 mm gap beneath the room slab |
| Planting bed | X −5200 to −3580, soil top Y −1456, Z 8020–11700. A 95 mm terrace kerb, olive trunk at X −3700 and Z 10500, five low shrub clusters |
| Enclosure | Overall garden X −5340 to −2800, Z 7900–11900. Rear wall starts at Z 11750. The 1827 mm wall and 36 mm cap frame the far view. Low 622 mm side wall and 32 mm cap leave the near entry open. Olive reaches approximately 3.90 m above terrace |
| W2 extended window | Rejected on sightline and cutaway grounds. The mounted W1 geometry already reads in the film and leaves the room open in Observer |
| W3 glazed window | Deferred. Recesses and stop details define the open apertures. No pane participates in depth, shadows, transmission or sorting |

WebGL2 showed visible timber edges, paving, foliage and rear enclosure through the physically open bays in both consumers. Available experimental renderers have separate material and transparency paths. Prior supported glass uses do not establish safe architectural glazing across Observer and film, so this packet chose the glass-free option and made no native or cross-backend glass claim. Window and furniture materials remain schematic.

The selected Reset film reports near 0.01 m and far 12.17 m with the original film projection. The garden's largest Z is 11.90 m. A unit check uses actual world bounds and camera depth at Reset, Rise, both Swing signs and aligned focus. An out-of-extent point fails the clip test. A ray from the configured camera through an open bay hits the actual rear garden wall and projects within the film. Moving a real jamb across the same ray blocks it. The pre-existing artwork regression casts through the three teaching targets from the lens and Observer views and includes a deliberately inserted blocker. No new extent profile or projection change was required.

## Daylight and artwork

The L0 comparison retained Phase C's teaching light, furniture shadows and practical light while mounting W1 and the garden. L1 adds one cool-neutral, non-shadow-casting directional fill from world metres (−5.1, 3.75, 7.55) towards (0.2, 0.65, 9.2), intensity 0.72, using the same preview activation in both renderers. The selected iteration keeps L1 and excludes only the exact four preview posts and six vertical rebates from the existing shadow-caster list. Sills, transoms, furniture and garden retain their contribution. The accepted B.1 ceiling and beam shadow exclusions remain in force. Existing contact shadows stay visible under the daybed, coffee table and credenza. The correction removes vertical striping around the display. Hard transom diagonals remain near its margins and on the surrounding rear wall.

Matched open-side samples use a 1074 × 763 Observer image from viewport 1440 × 1000, DPR 1, Standard quality, browser backend WebGL2 with SwiftShader. Camera position in metres is (−10.297589, 2.131900, −0.974515), target (0.45, 0.85, 6.7). Lens state is Reset at 8000 mm and f/5.6. Figures are image luma code-value mean and p90−p10 range.

| Artwork | Phase C | L0 | L1 and selected D.1 |
| --- | ---: | ---: | ---: |
| Near | 66.3 / 11.9 | 66.3 / 11.9 | 91.5 / 13.1 |
| Middle | 78.3 / 18.1 | 78.3 / 18.1 | 101.0 / 18.6 |
| Far | 69.9 / 18.0 | 69.9 / 18.0 | 94.3 / 19.4 |

All three faces retain their diagnostic markings with no new large decorative shadow line. The narrow far footprint and partial near crop remain visible as in Phase C. In one matched interior film rectangle, the mean falls from 226.9 at f/5.6 to 63.2 at f/11 with the same Reset composition. These are pixel samples from the rendered images. The Focus Distribution panel and completed Guided Lesson carry the optical evidence. The artwork patches and sky/exterior contrast remain appropriate items for final illumination tuning. L2 directional refinement and L3 extra fill stayed outside the selected pass. The paper lantern remains an opaque shade and retains its existing treatment.

## Mounted optical and compatibility evidence

The [Guided Lesson captures](ground-glass-and-lesson.jpg) show Observe with 2D Top Geometry, Compose at +33 mm Rise, the rejected opposite −3.6° Swing, correct +3.6° Swing and 38140 mm focus, the Focus Distribution panel, f/11 completion, and restart to Observe at Rise 0, Swing 0, focus 8000 and f/5.6. Both Reset film presentations were captured with the same scene and camera. The Raw image is rotated according to the existing film convention. No scoring or control thresholds were edited.

[Capture provenance](capture-index.json) compares eight numbered-seed Observer frames and two representative film frames to the retained Phase C PNGs. The matrix includes 0, 1, 284719 and 4294967295 under both existing schemas.

## Validation and production isolation

- CSS, lint and typecheck passed. The selected Affected run returned **INCOMPLETE** with provisional renderer paths and unmapped evidence paths. Its full Vitest fallback passed 5,225 tests with the one known A2 exact-source failure. The earlier Table Tilt composition timeout passed in isolation and in the selected full fallback. The first D.1 ray-pick check initially hit the end jamb. The test now measures a clear bay, then moves the real jamb into the ray as its negative control.
- All 16 focused daylight, canonical preview and guard tests passed. The approved scene-local manifest accepted the subject factory, daylight and garden paths, including the final riser. The full diff remains outside the appearance guard because it includes evidence, test files and the separate exact-name shadow exclusions. The shared-file change preserves the shadow algorithm and legacy mesh behavior.
- The final production build passed with `VITE_INTERIOR_CORNER_BLOCKOUT=true`. Its files are byte-identical to the flagged build before the terrace riser. The served production route mounted 72 legacy meshes per consumer for the lesson and 76 for v2 seed 284719, with actual accepted Ground Glass frames. The development-only review parameter `?sv=0` stays within the existing review infrastructure.
- The mounted captures ran the current controls and lesson route in Chromium WebGL2, with Standard quality. Numbered seed replay matched all ten retained Phase C PNGs byte for byte. Live standard WebGL2 output captured the garden through the window. Chromium emitted the existing Three Clock deprecation and SwiftShader ReadPixels stall warnings.
- The SPA check used actual scene links and history to regenerate a seed, go back and forward, leave and re-enter the scene in the same document. Both old canvases detached. The returned preview acquired a fresh Ground Glass owner and a new accepted frame. The focused ownership test checks independent geometry, materials and textures and releases each consumer's owned resources once.

## Capacity and software performance

The Phase C reference is retained below. The matched check reran Phase C subject sources on the reconciled main base and then measured D.1 in the same browser environment. Both use Standard quality, 1440 × 1000 at device scale 1, Chromium WebGL2 with SwiftShader, a 655 × 524 Ground Glass internal target and 32 gather samples. Page medians use 30 warm animation frames. Construction medians use 15 warmed builds. The WebGL timing query reports software renderer time.

| Metric | Reviewed Phase C | Matched Phase C | Selected D.1 |
| --- | ---: | ---: | ---: |
| Renderable meshes per consumer | 177 | 177 | 214 |
| Effective triangles per consumer | 30,232 | 30,232 | 43,612 |
| Materials | 18 | 18 | 28 |
| Textures | 15 | 15 | 15 |
| Warm construction median | 11.7 ms | 11.5 ms | 14.7 ms |
| Software page frame interval median | 204.5 ms | 200.6 ms | 205.3 ms |
| Ground Glass software timer median | 167.7 ms | 163.1 ms | 167.6 ms |
| Scene-render pass software median | — | 16.2 ms | 19.2 ms |

W1 contributes 19 meshes and 1,380 triangles. The garden contributes 18 meshes and 12,000 triangles with the riser, of which vegetation is grouped into four batched branch and indexed foliage meshes. The fill adds one light and target. Both consumers have 214 renderable meshes, 43,612 effective triangles, 28 materials and 15 textures apiece, with zero geometry instances. The higher triangle count is localized in the planted garden. The matched timings and renderer resource counters are in the [runtime measurements](runtime-measurements.json).

## Independent visual critique

The critic reviewed the approved target, Phase C, W1, L0 and mounted D.1 across both consumers and the construction views. They found a physically credible timber head and sill, grounded shrubs and tree, and useful depth from apron to planting to boundary. They preferred D.1 in Observer and found better wall tonal separation under L0 in the film. The wide cutaway still clears the three teaching prints. In some alternate views mullions overlap the decorative rear cabinet and rear art.

The critic identified a continuous white hairline between the room slab and the apron. The final limestone riser closes that joint and retains the 90 mm step. The larger bright opening above the courtyard and at its rear setback remains visible sky. The critic recommends human review after that joint correction. They call out the yellow patch on the teaching wall, the remaining diagonal bars near the rear artwork and low film brightness at f/11 for Phase D.3. D.2 still owns material definition and final artwork.

## Deferred work

- D.2 owns final diagnostic art content and materials, including timber, leather, rugs, ceramics and the coffee-table glass. Architectural glazing remains deferred pending consistently supported rendering in both consumers.
- D.3 owns practical lamp glow and final daylight balance, including the brightness jump at the sky boundary and the residual transom bands on the rear wall.
- The current software Chromium workload measures the preview. Native hardware performance, native WebGPU, the broad development browser matrix and release qualification remain outside the validation scope.
- D.0 still blocks integration in [the preflight report](preflight.md). The hosted run at the published head will be recorded in the draft PR handoff.
