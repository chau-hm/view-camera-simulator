# PR 412 review fix: visible studio identity, support and performance

The approved Architectural Drafting Studio reference remains `TARGET_STYLE_ONLY` (SHA-256 `476bca64b64bf15511becbc49176847a49ab46f3c35b87451b319d04f04988b9`). This review fix retains the canonical drawing, board, optical geometry, room envelope, camera pose and Phase C.4 illumination. Runtime source for the selected captures is `689c0a4def8294540a3296b6b40a98d83f14035a`; subsequent commits add tests and evidence. Phase C.4 baseline A is `95743abeb325cb09ae24fbc77f6619ec4b837245`, and reviewed Phase D baseline B is `c8c3fc30b98d1d00c0bfa115159adf5dc3e274d5`.

## Visibility and composition

The default Observer shows the worktable, inclined board, rear project wall and window-side bench; most generated east-wall floor furnishings lie outside its frame. The central board masks much of the rear bench. Expanded and alternate views expose more of the surrounding architecture; the photographic camera concentrates on the board. The key-light clearance check follows rays toward the west glazing. These descriptions are visibility observations, not a claim that a central ray tests the full frustum.

Guided now uses two supported under-bench storage units and work groups, with a mixed archive and model-making arrangement. Free profiles retain their existing scene identities and deterministic selection. The worktop, cutting mat, floor, wall, bench and cabinet finishes use profile/material-stream roles, while the drawing, markers and detail graphics remain unchanged. Window-side storage, project displays and bench activities provide supporting profile cues:

| Profile | Seeds | Functional character |
| --- | --- | --- |
| Architecture school | 0, 4 | Critique boards, paired seats, multiple studies and shared reference storage |
| Model-making workshop | 1, 3 | Toolboard, work-in-progress stock and open fabrication storage |
| Contemporary studio | 2, 5 | Aligned presentation wall, closed archive and curated samples |
| Traditional drafting | 9, 15 | Framed drawings, flat files, rolls and warm timber |

The planner's serialized Oblique Tabletop schema-v1 plans and profile/stream selection are unchanged; this unreleased PR changes the renderer's presentation for existing identities. Other scenes and URL contracts are unchanged.

A fresh blind reviewer correctly paired and classified all eight selected screenshots. Pairing confidence was high; profile confidence was moderate for Workshop and Traditional and low-to-moderate for School and Contemporary. Contemporary and Workshop shared much of their visible composition; wall tools and cabinet fronts were the primary distinctions. The reviewer concluded that **all four identities are not reliably recognizable at normal size**. After the three authorized passes, `PROFILE_DISTINCTIVENESS_LIMITED` and `PHASE_D_NEEDS_REVIEW` apply; human aesthetic acceptance remains `AWAITING_HUMAN_REVIEW`. An earlier reviewer likewise found the second pass's School and Contemporary identities too ambiguous. The improvements are real but do not establish the requested visual acceptance criterion.

## Physical construction

The reviewed archive body stopped 20 mm above the floor. A real plinth now meets the floor and supports it. Shelf-book blocks and spines, material samples, drawing rolls, stacked publications and project-panel backing contacts were corrected. Mounted checks use physical parts, actual geometry and rays: the cabinet plinth, bookshelf and roll supports; two under-bench storage pedestals; bench activity contact, containment and neighbor clearance; paper/backing/wall contact; rear-project backing; and the school chairs' floor contact, mutual/storage clearance and upright-to-seat contact. A deliberate 20 mm plinth gap and 4 mm paper gap fail the same contact checks. Tolerance is 0.1 mm. These are targeted witnesses, not a general collision or physics simulation.

## Protected optical behavior

The actual mounted checks cover Guided and seeds 0, 4, 1, 3, 2, 5, 9, 15: analytical surfaces, focus details and reference markers from neutral, Tilt-only, compound and f/22 lens positions; all eleven recorded Observer centre sightlines; and added geometry along west-directed key rays. The existing inserted lens-blocker negative witness is retained. They do not assert full-frustum or physical daylight simulation. The scene lighting remains key offset `(-8.8, 2.7, 0)` m, key `1.75`, fill `1.05`, key color `#fff1dd`.

All selected seed snapshots and Guided recorded Standard quality, effective RTT DPR 1.5 and 655 × 524 internal resolution at 1440 × 1000 browser viewport and the existing `(3.273, 2.316, -0.134)` m Observer position. Four representative profiles have neutral, Tilt-only and compound f/11 Ground Glass images; Guided has f/11 and f/22, and the retained modes include Raw RTT Debug, processed Raw, Upright and loupe. They are display-encoded captures, not linear-radiance or native-GPU measurements.

## Performance interpretation

The earlier Phase D script did not choose a quality, so the application used its High default; both its visual and capacity captures used High. Historical Phase C used Standard. The reported 2.3–2.9× cadence comparison mixed 655 × 524 / DPR 1.5 and 1028 × 822 / DPR 2 (about 2.46× as many pixels); it cannot isolate the effect of scene complexity. The original evidence remains intact with a correction notice. A matched Standard comparison follows below; CPU submission is not GPU execution time, and headless software-renderer timings do not qualify native hardware.

An independent critic found the Guided workspace modestly richer, with the board dominant and unobstructed in clean and expanded views, but described the aesthetic as substantially simpler than the target. The Guided f/11 and f/22 screenshots are byte-identical between matched reviewed and selected runs (SHA-256 f/11 `0586f8b789a9d09c1920062395e598fdd64456eaada69c99167c430b4e8dcee5`; f/22 `8ef09c41e9184a9bab877aebba264f4b818a819ebe553f5ee49582f1cd79d6a0`). The critic found f/22 very dark and fine detail difficult to read, and noted that the Guided task panel and teaching overlays obscure much of the narrow Observer. These are existing presentation limitations; identical screenshots do not prove focus accuracy or photometric equivalence.

The independent critic compared the separately captured clean Phase C.4 Guided baseline, reviewed Guided and selected Guided with the same default pose and Standard quality. The baseline-to-selected change was noticeable side by side and functionally legible as a better-equipped studio, but modest and peripheral; the alternate view remains sparse. The result supports `CANONICAL_COMPOSITION_PASS` only as a narrow functional-enrichment assessment, not target-level fidelity or human approval.

Verified serial Chromium 149.0.7827.55 / SwiftShader WebGL2 runs used a fresh context per sample, browser viewport 1440 × 1000 and DPR 1, Standard quality, effective RTT DPR 1.5, 655 × 524 internal/gather resolution, gather scale 1, 32 DOF samples, neutral reset controls, aperture f/11, Upright, reset Observer pose, no inspection window, and a 60-frame rolling sample after initialization plus a further five-second wait. Both actual canvas sizes and the renderer's focus, DOF and optical overlay flags were asserted and recorded for every sample. Guided had those three overlays visible; Free had them hidden. The timed window may still include some initialization samples; mount and regeneration cost were not isolated. Two A/B/C Guided repetitions produced:

| Revision | Frame cadence p50 ms | Frame cadence p95 ms | Renderable meshes | Effective triangles | Subject materials / textures | Renderer geometries / textures |
| --- | --- | --- | ---: | ---: | --- | --- |
| A Phase C.4 | 177.9 / 184.2 | 183.2 / 192.4 | 132 | 8,140 | 58 / 22 | 127 / 31 |
| B reviewed Phase D | 185.3 / 183.3 | 189.9 / 189.4 | 172 | 10,344 | 80 / 22 | 164 / 31 |
| C selected | 187.8 / 183.4 | 194.2 / 189.2 | 189 | 10,740 | 82 / 22 | 181 / 31 |

Ground Glass CPU-submit p50 ranged from 0.6 to 0.7 ms. GPU timings and draw calls were unavailable. The overlapping repetitions do not demonstrate a clear material cadence regression under these conditions; the stronger composition has a measurable scene-resource cost. Free profiles were each measured twice with overlays hidden: p50 ranges were 181.2–182.3 ms (0), 180.7–181.5 ms (1), 180.7–180.9 ms (2) and 179.7–180.5 ms (9). They are separate from the Guided comparison because their overlay state differs. Native GPU performance is not qualified. Per-sample diagnostics are retained in [benchmark results](benchmark-results.json); the earlier unverified overlay indicator is not used for these numbers.

## Reviewer captures

[Phase C.4 Guided](phase-c-guided-clean.jpg) · [reviewed Guided](reviewed-guided-clean.jpg) · [selected Guided](guided-clean.jpg) · [expanded](guided-expanded.jpg) · [teaching](guided-teaching.jpg) · [Guided f/11](guided-f11.jpg) · [Guided f/22](guided-f22.jpg).

The default and alternate files preserve the 514 × 411 native Observer framing, converted to JPEG for compact review. [Capture index](capture-index.json) records source, seed, camera poses and actual RTT settings.

| Profile | Seed | Reviewed default | Selected default | Selected alternate | Selected Ground Glass f/11 |
| --- | ---: | --- | --- | --- | --- |
| School | 0 | [reviewed](reviewed-0-default.jpg) | [selected](selected-0-default.jpg) | [alternate](selected-0-alternate.jpg) | [neutral](selected-0-neutral.jpg) · [tilt](selected-0-tilt.jpg) · [compound](selected-0-compound.jpg) |
| School | 4 | [reviewed](reviewed-4-default.jpg) | [selected](selected-4-default.jpg) | [alternate](selected-4-alternate.jpg) | — |
| Workshop | 1 | [reviewed](reviewed-1-default.jpg) | [selected](selected-1-default.jpg) | [alternate](selected-1-alternate.jpg) | [neutral](selected-1-neutral.jpg) · [tilt](selected-1-tilt.jpg) · [compound](selected-1-compound.jpg) |
| Workshop | 3 | [reviewed](reviewed-3-default.jpg) | [selected](selected-3-default.jpg) | [alternate](selected-3-alternate.jpg) | — |
| Contemporary | 2 | [reviewed](reviewed-2-default.jpg) | [selected](selected-2-default.jpg) | [alternate](selected-2-alternate.jpg) | [neutral](selected-2-neutral.jpg) · [tilt](selected-2-tilt.jpg) · [compound](selected-2-compound.jpg) |
| Contemporary | 5 | [reviewed](reviewed-5-default.jpg) | [selected](selected-5-default.jpg) | [alternate](selected-5-alternate.jpg) | — |
| Traditional | 9 | [reviewed](reviewed-9-default.jpg) | [selected](selected-9-default.jpg) | [alternate](selected-9-alternate.jpg) | [neutral](selected-9-neutral.jpg) · [tilt](selected-9-tilt.jpg) · [compound](selected-9-compound.jpg) |
| Traditional | 15 | [reviewed](reviewed-15-default.jpg) | [selected](selected-15-default.jpg) | [alternate](selected-15-alternate.jpg) | — |

Ground Glass modes for seed 2: [Raw RTT Debug](mode-rtt-debug.jpg) · [processed Raw](mode-processed-raw.jpg) · [Upright](mode-upright.jpg) · [loupe](mode-loupe.jpg). Browser mode capture explicitly checked Standard, RTT DPR 1.5 and 655 × 524 before the sequence.
