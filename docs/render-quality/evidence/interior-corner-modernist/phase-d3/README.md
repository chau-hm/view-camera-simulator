# Interior Corner · Phase D.3

**`INTEGRATED_APPEARANCE_READY_FOR_HUMAN_REVIEW`**

The selected preview uses restrained daylight from the right window, matte surface response and a quieter rear display. It retains the D.2 prints, room, furnishings, opaque walnut table, open window apertures and garden. The independent critic selected Round 3 after matched Observer and Ground Glass review. [Observer comparisons](observer-comparison.jpg) · [Source and shadow comparisons](daylight-and-shadows.jpg) · [Material response](material-response.jpg) · [Lantern comparison](lantern-comparison.jpg)

| Source | Revision |
| --- | --- |
| Reviewed starting ref | `b35768b65336603edebf42c18de6ea63dfafa747` |
| Accepted D.2 runtime | `7d55605ea304d1dc42a6dd681330886ef6f086ce` |
| Verified and already integrated main | `99f17a7e267a35be0d044086c5618606855f449a` |
| Selected mounted D.3 source | `191db70512583d9515bc31b1d6946b50e5b11a72` |

The exact approved target is *Warm Modernist Gallery Living Room.png*, 1448 × 1086, SHA-256 `00dc6d77b99ac1e47411e8e365890f7a675d77b71c1f7487fb6857f1445e4069`. The [lighting audit](lighting-audit.md) identifies the source ownership and isolates the warm wall and floor pools and the teaching-key bars. The [three round decisions](candidate-decisions.md) record the rejected practical source, the independently reviewed caster diff and the final visual judgment.

## Selected lighting and materials

- The one preview-owned directional source uses #e7efff at 0.95, from (−5.60, 2.80, 7.60) toward (1.20, 1.15, 9.65) in world metres. Its shallow direction crosses the first open window bay above the lower transom and beneath the upper one. This adds no shadow map. The canonical point and shared presentation rigs retain their recipes.
- Two exact preview meshes, the window head and middle upper transom, stop casting through the existing teaching policy. The remaining five transoms, sill, foliage, artwork frames and furniture still participate as tested. Shorter bars and useful floor contacts remain.
- The selected warm #b3a491 teaching plaster shares the retained matte plaster maps. Rear plaster remains #c1b9af. The floor retains its directional atlas with a lower-key walnut tint. The foreground stoneware uses a rougher separate material with the same glaze map. The daylight-lit paper shade and ribs remain non-emitting, with quieter fine normal detail.
- The protected simulation surfaces remain the 150 mm lens, 127 × 101.6 mm film, 0.01–12.17 m clip interval, teaching artwork face at X 2373 mm and target plane at X 2392 mm. The independent preview asset gate retains the accepted delivery and fixture identities.

## Ground Glass and teaching

The [matched aperture views](ground-glass-aperture-comparison.jpg) hold the Reset lens state and Standard quality fixed at f/5.6, f/11 and f/22. The actual control enumerates f/5.6 as its widest aperture. Both narrower apertures darken in the established order. The final film uses the same physical projection, blur, exposure and orientation. The [guided and focus captures](ground-glass-and-lesson.jpg) include Raw and Upright, processed and existing raw RTT diagnostic images, the left-art Focus Loupe, and separate 5800 mm and 10400 mm settings.

| Expanded Upright Reset sample | D.2 | Round 2 | Selected D.3 |
| --- | ---: | ---: | ---: |
| Teaching-wall hotspot, median displayed luma | 249.95 | 252.03 | 214.18 |
| Teaching-wall hotspot, any RGB channel ≥250 | 90.0% | 89.0% | 62.7% |
| Floor highlight, any RGB channel ≥250 | 29.5% | 2.3% | 2.3% |
| Table vase, any RGB channel ≥250 | 45.6% | 9.6% | 9.6% |

The three teaching print samples are pixel-identical to Round 2 at the three aperture settings. The [target-aware measurements](lighting-measurements.json) include ROI bounds, luma percentiles and clipping proxies for all three prints, adjacent plaster, rear art, floor and vessel. These are image-space display values, with the same UI grid present in each view. The near print is still partially cropped at Reset, and the far print’s narrow footprint limits the detail at f/22. Luma and tonal spread describe the displayed render.

The public Guided Lesson exercised Reset, Observe with Top Geometry, Rise +33 mm, rejection of the −3.6° Swing, correct +3.6° Swing, focus 38140 mm, Focus Distribution, f/11 completion and restart. The script moves real sliders by pointer and keyboard and checks the public step and value. The completed mounted view shows all three targets at 100%. Existing ray-hit, UV and physical-blur tests retain their inserted teaching occluder.

## Compatibility and ownership

The eight Observer and two Ground Glass frames remain byte-identical to D.2 for seeds 0, 1, 284719 and 4294967295 across schema v1 and v2. Same-document navigation verifies regenerate, Back and Forward, removal of the old canvases and mounted Observer light, a fresh equivalent light and target on return, and a new Ground Glass owner and accepted frame. Registered Observer and RTT ownership tests measure equivalent configuration, distinct object identities, isolation after mutation and one disposal per light. Both historical and flag-off subjects omit the preview light.

Production Preview built with the flag still mounts the historical canonical and seeded subjects at 72 and 76 meshes in each consumer, with zero preview-owned subject lights. A bundle scan found none of the four artwork streams. All four selected D.2 asset digests still authenticate.

## D.0 and review boundary

**`HISTORICAL_SOURCE_COMPATIBILITY_BLOCKED`**

The accepted object fetch authenticated all four dependencies. Current canonical main passes all 85 focused historical checks. The D.3 source passes 84 of 85, reproducing the A2 exact-current-tree assertion at `groundGlassA2ReviewFix.test.ts:38`. Mirror Shift’s pinned profile passes. The separately owned compatibility gate still prevents PR merge readiness. [D.0 source diagnosis](../phase-d1/preflight.md)

The critic accepted the amber wall pool, shorter window stripes and bright exterior as remaining differences within the protected lighting architecture. The shade remains unlit and close to the daylight comparison selected in Round 1. The technical evidence qualifies the development preview for human visual review. D.2 design and art remain the accepted scope. Seed migration and any production activation remain separate phases.

## Resource and timing comparison

The matched D.2 and D.3 sources were served on the same browser and machine at Standard, 1440 × 1000, DPR 1, Chromium WebGL2 with SwiftShader. Warm runs used 15 subject constructions and 30 page frame samples. Initial acceptance is one navigation to active Observer and a contentful, accepted Ground Glass frame. It includes application and renderer startup.

| Metric | Reviewed D.2 | Matched D.2 | Selected D.3 |
| --- | ---: | ---: | ---: |
| Renderable meshes per consumer | 206 | 206 | 206 |
| Effective triangles per consumer | 43,516 | 43,516 | 43,516 |
| Materials per consumer | 40 | 40 | 42 |
| Textures per consumer | 36 | 36 | 36 |
| Estimated mipmapped texture allocation per consumer | 14.21 MiB | 14.21 MiB | 14.21 MiB |
| Registered subject lights per consumer | 1 | 1 | 1 |
| Observer active renderer geometries | — | 200 | 200 |
| Observer active renderer textures | — | 47 | 47 |
| Warm construction median | 15.2 ms | 17.5 ms | 17.5 ms |
| Software page frame interval median | 206.0 ms | 216.3 ms | 223.7 ms |
| Ground Glass software timing median | 158.4 ms | 174.9 ms | 178.5 ms |
| First accepted frame after navigation | — | 8725 ms | 5758 ms |

Both mounted consumers use the same one preview-owned DirectionalLight. The represented world point and presentation hemisphere and directional key resolve separately. The shared directional key owns the observed 1024 × 1024 shadow map. Preview fill owns no shadow map. The two additional local materials reuse existing maps. The measurements describe software rendering and estimated allocation. [Runtime records](runtime-measurements.json)

## Validation

- `npm run dream-loop:guard -- --pilot interior-corner --base <round-baseline>` passed the three appearance rounds with two, three and two allowed files respectively. Both pilot-scoped temporary controls also passed. The existing allowlist and protected paths stayed in force. The separate exact-name caster diff had dedicated focused tests and an independent read-only diff review.
- The focused Interior Corner lighting, daylight, blockout, registration, and guard suites passed all 86 tests on the selected source. The cases include real registered Observer and RTT geometries, independent scene-owned light/target instances, disposal and historical gating. The earlier rounds passed their applicable focused tests.
- CSS, ESLint and TypeScript passed. `npm run ci:local:affected -- --base origin/main --workers 4` returned **FAIL** after selecting full Vitest for provisional and unmapped ownership. Its fallback passed 5,228 tests and failed only the known A2 assertion. The fallback is Vitest coverage. The browser coverage in this report comes from direct runs against the needed flows.
- Six historical preflight suites on exact main passed 85/85. The same six on the selected D.3 source reproduced 84/85 after all four Git objects authenticated. The remaining gate concerns exact branch-vs-source authentication.
- The user-visible baseline and selected harness pairs passed, with the existing canonical review query in an isolated capture checkout. Mounted Standard WebGL2 qualification covers Raw and Upright, processed and bypass views, the public f/5.6–f/22 comparison, the Focus Loupe, the actual Guided Lesson, ten historical PNGs, same-document light teardown and remount, and flag-enabled Production Preview.
- Production compilation, bundle asset hash isolation and targeted browser proof passed. Native WebGPU, native GPU timing, the broad browser suite, and release or merge qualification were outside the targeted scope. Exact-head hosted CI at publication is recorded on the draft PR.
