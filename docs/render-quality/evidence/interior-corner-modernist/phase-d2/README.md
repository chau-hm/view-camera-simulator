# Interior Corner · Phase D.2

Four original prints, directional timber, architectural finishes and differentiated furniture materials are mounted in the existing development preview. [Scene comparison](scene-comparison.jpg) · [Mounted prints](mounted-artwork.jpg) · [Material details](material-details.jpg) · [Film and Guided Lesson](film-and-lesson.jpg)

The approved target is *Warm Modernist Gallery Living Room.png*, 1448 × 1086, SHA-256 `00dc6d77b99ac1e47411e8e365890f7a675d77b71c1f7487fb6857f1445e4069`. The timber window, olive garden and cutaway are the accepted D.1 composition. The existing attached feature worktree is the execution checkout. The target informs subject and finish choices. Canonical optics supply the physical coordinates.

| Source | Revision |
| --- | --- |
| Independently reviewed branch start | `3343563654b325ca728612133b256394f77b21c7` |
| Accepted D.1 rendered source | `4a5ce1090394d69c1e0a8c1b3775167377168a4c` |
| Current integrated main | `99f17a7e267a35be0d044086c5618606855f449a` |
| Artwork-only source | `6ee33aca` |
| Initial material source | `01d21a60` |
| Selected rendered source | `7d55605ea304d1dc42a6dd681330886ef6f086ce` |

## Artwork and diagnostic surfaces

ImageGen produced one original candidate for each physical surface. The near print uses red maple forms and branching stems. The middle block print uses an arch, a crescent, and grouped ochre and charcoal. The far monochrome print places a dark summit above layered ridges and a negative valley. The rear mixed-media work uses ivory and sand, with an off-centre rust field and a charcoal anchor.

The [artwork manifest](artwork-manifest.json) records all prompts, generated file identities, original and runtime hashes, centre crops, dimensions and runtime paths. Unedited PNGs remain in the generated-image workspace and in the review worktree under `.dream-loop/interior-corner/phase-d2/artwork-sources/`. All four originals were selected. The artwork plate links image composition to actual mounted content.

| Surface | Image-bearing paper | Runtime dimensions |
| --- | ---: | ---: |
| Near | 620 × 820 mm | 558 × 738 px |
| Middle | 560 × 760 mm | 532 × 722 px |
| Far | 500 × 700 mm | 500 × 700 px |
| Rear | 1832 × 1632 mm before the existing slips overlap 12 mm at each edge | 916 × 816 px |

The three teaching prints map to the negative X face of their original 38 mm solids. The rear print maps to the negative Z face of the retained backing assembly. Both are matte lit paper. The teaching face still sits at X 2373 mm and the canonical target plane at X 2392 mm. The wall centre and inside surface remain at X 2500 and 2410 mm. The target depths remain 5800, 8000 and 10400 mm. The 150 mm lens, 127 × 101.6 mm film, 0.01–12.17 m clip range, sample locations and movement signs carry forward.

Replacing the raised coloured bars flattens their visible regions by up to 29 mm across the wall normal while preserving the existing main paper face. Across Observer and five configured lens states, 32 sampled rays resolve from a former bar to the corresponding flat print. Other main-face and grazing frame hits remain at the same positions. The CPU physical blur kernel found a largest blur ellipse diameter delta of 0.0412 internal pixels at 655 px film width on those test rays. The same rays retain their film directions. An inserted foreground blocker still intercepts the intended sample in the negative control. UV tests raycast the actual inward-facing solids at known quadrants so a mirror, quarter-turn or texture on the wrong face fails. The mounted plates show the same compositions as the originals from the expected side.

The near print is still partly cropped, with the middle and far footprints especially narrow at Reset. At roughly 514 × 411 logical film pixels, the prior visible spans were about 17 × 60, 13 × 69 and 7 × 47 px. The normal-size, expanded and Focus Loupe film comparisons show the bodies of the new motifs within those limits. Sharpness scores come from the simulation model. Image detail, exposure, filtering and appearance do not establish a physical resolution gain.

## Surface roles and local anatomy

| Surface | D.2 finish |
| --- | --- |
| Credenza | Walnut cabinet veneer with vertical door grain, horizontal drawer grain and offset cuts across adjacent leaves. Solid framing retains a darker matte role. |
| Timber floor | Plank-aligned walnut atlas with subtle lane variation and long grain. The existing board geometry and shallow joints preserve the canonical floor at Y −1400 mm. |
| Walls and trim | Quiet plaster maps with low relief on walls and lower relief on the ceiling. Painted trim and shadow-caster policy follow D.1. |
| Window | Darker solid walnut with grain along jambs, sill, head and transoms. Geometry and open apertures follow D.1. |
| Daybed | Fine cognac leather, restrained sheen, continuous metric UVs, 32 mm quilting and 2.5 mm reveals. Seat height, mattress contacts, bolster support and footprint are retained. |
| Rug | Controlled woven grain with a lower-contrast bound edge at the existing rug outline. |
| Table | Opaque matte walnut top, continuous planar grain and directional timber supports. |
| Curated display | Warm speckled stoneware, satin dark ceramic bowl, aged bronze loop, lightly textured book cloth and grouped pages, heavier warm botanical stems and paper lantern ribs with a closer paper tone. |
| Exterior | Cut limestone paving and coping, restrained enclosure plaster and dark soil, split bark and foliage tones, and the same D.1 90 mm step, riser and garden extent. |

The longer preview top and bottom rails close the inherited corner notches. The opening, overall bounds and individual paper plane stay in the tested locations. The all-preview light configuration, shadows, exposure, clip and DOF pipeline retain the D.1 behavior.

## Glass disposition

**`OPAQUE_TIMBER_FALLBACK_SELECTED`**

The controlled G1 candidate used a standard material at 0.18 opacity with depth testing and no depth writes. Both candidates used the same 1130 × 1435 × 32 mm tabletop and item supports. G1 exposes the timber base and rug, but its grazing edge is too faint to communicate support. At 5190 mm focus the blended tabletop forms a bright band across the foreground in Ground Glass. The WebGL2 color/depth path supplies one scene depth per blended pixel. A checked CPU ray found tabletop intersections at Z 5250–5700 mm and next opaque hits at Z 7085–7793 mm. GPU depth readback and native WebGPU compatibility remain outside that trial. G2 stayed deferred because an additional transparent-layer depth path would require renderer work. [Mounted G0 and G1 comparison](glass-comparison.jpg) · [Prototype provenance](glass-feasibility.json)

## Independent visual critique

The independent critic preferred the integrated result for its recognizable print compositions, directional timber, quiet plaster, shallow leather seams, woven pile, speckled stoneware and clearly differentiated garden surfaces. They independently preferred G0 for its grounded props and coherent film silhouette. They identified the inherited notched teaching-frame corners in the close-ups, leading to the targeted preview-only frame corner correction. The critic rechecked all 12 corrected corners and confirmed that the image edges and corners remain visible.

The critic preferred the artwork-only floor tone under the current film lighting. The integrated floor and small vase catch more of the existing hot patch. The existing yellow wall wash, hard beam pattern, rib highlights and dark f/11 remain legible as D.3 lighting work. Native-size ordinary Observer and film preserve the intended hierarchy without the close-up inspection camera.

## Lifecycle and packaging

All four textures decode synchronously before the preview subject registers. Observer and Ground Glass create independent Three.js textures and materials backed by one read-only CPU array per print. The local resource disposer releases each owned Geometry, Material and Texture once, including textures shared by multiple materials inside that consumer. The same-document browser flow regenerates and replays a historical seed, leaves the preview, detaches both old canvases, and returns to a new Ground Glass owner and accepted frame.

The generated source files stay outside the build-copy public asset directory. The preview sources contain four compact base64-encoded zlib streams with a 256-entry RGBA palette and bottom-up index rows. Image processing resampled and centre-cropped the unframed originals to match the paper extents. Mipmaps and linear filtering use sRGB albedo. The production flag-enabled bundle excludes their payloads. Production Preview mounted 72 legacy canonical meshes and 76 historical numbered meshes in each consumer.

## Resource capacity and software performance

The matched run served the accepted D.1 source and the final D.2 source in the same Chromium SwiftShader environment at 1440 × 1000 and DPR 1. Warm measurements use Standard quality, 15 subject constructions and 30 browser frame intervals. Initial admission is one browser navigation per source at its initial quality, including page and device startup, scene construction and the first contentful Ground Glass request accepted with Observer active.

| Metric | Reviewed D.1 | Matched D.1 | Selected D.2 |
| --- | ---: | ---: | ---: |
| Renderable meshes per consumer | 214 | 214 | 206 |
| Effective triangles per consumer | 43,612 | 43,612 | 43,516 |
| Materials per consumer | 28 | 28 | 40 |
| Textures per consumer | 15 | 15 | 36 |
| Mounted Observer geometries | — | 208 | 200 |
| Mounted Observer renderer textures | — | 26 | 47 |
| Decoded texture allocation estimate per consumer | — | 0.94 MiB | 10.66 MiB |
| Allocation estimate with mipmaps per consumer | — | 1.25 MiB | 14.21 MiB |
| Warm construction median | 14.7 ms | 13.9 ms | 15.2 ms |
| Software page frame interval median | 205.3 ms | 201.1 ms | 206.0 ms |
| Ground Glass software timing median | 167.6 ms | 164.7 ms | 158.4 ms |
| First accepted frame after navigation | — | 6863 ms | 5367 ms |

The four prints account for 7.22 MiB of shared CPU RGBA texels and an estimated 9.63 MiB of mipmapped allocation per consumer. Each consumer owns its texture objects independently. Total disk payload for the preview print streams is 2,077,871 bytes. Decoded texture estimates omit driver overhead and framebuffer attachments. All timing values describe a software WebGL2 workload. [Runtime measurements](runtime-measurements.json)

## Validation results

- The final scene-local appearance guard passed all 13 allowed paths. CSS, lint, typecheck, and all 17 focused artwork, daylight and guard tests passed.
- The final Affected run was **INCOMPLETE**. It reported 15 provisional renderer or tooling paths and 23 unmapped evidence paths. The full Vitest fallback passed 5,226 tests and failed the known A2 exact-current-source assertion at `groundGlassA2ReviewFix.test.ts:38`. The separately invoked six historical preflight suites reproduced 84 passes and the same failure after all four required objects authenticated. Mirror Shift's pinned dependencies and routing tests passed.
- The public Guided Lesson passed Reset, Observe with Top Geometry, Rise +33 mm, wrong Swing −3.6° rejection, correct Swing +3.6°, focus 38140 mm, Focus Distribution, f/11 completion and restart. Raw and Upright Reset, expanded film, 5800 mm and 10400 mm focus, and the 4× left-side Focus Loupe were captured. f/22 and a broad browser matrix were outside the targeted coverage.
- All eight Observer seed frames and both Ground Glass seed frames are byte-identical to retained D.1. The checked matrix contains seeds 0, 1, 284719 and 4294967295 under both existing schemas.
- The mounted lifecycle checked seeded regeneration and Back/Forward, followed by navigation away and back through actual scene links in the same document. Both old canvases detached. The returned preview has a new RTT owner and accepted request. All four print textures are present on first-ready admission because their pixels are completed during subject construction.
- The flag-enabled production build passes and excludes the four D.2 asset streams and any standalone artwork bytes. The Production Preview also renders the accepted legacy composition for the lesson and for the v2 seed. The normal chunk-size warning, Three Clock deprecation, and software ReadPixels stalls are retained in the evidence.
- Native WebGPU, native hardware performance, merge qualification and release checks remain outside this development-preview qualification. The exact-head hosted status is recorded in the draft PR.

The current main ref remains the previously integrated 99f17a7e. The independent historical-source issue remains assigned to the A2 infrastructure owner. [D.0 preflight from Phase D.1](../phase-d1/preflight.md)

## Deferred work

- D.3 owns the integrated daylight and practical-lamp balance, especially wall spill, beam contrast, hot furniture highlights and film exposure.
- E owns redesigned seed migration. F owns release qualification and production activation.
- Architectural glazing and transparent tabletop depth remain separate follow-up decisions.
- The exact-source A2 authentication issue remains with the historical infrastructure owner. [D.0 preflight](../phase-d1/preflight.md)
