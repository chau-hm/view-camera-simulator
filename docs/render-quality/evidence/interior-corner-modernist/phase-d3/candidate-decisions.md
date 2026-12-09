# D.3 candidate decisions

Three integrated implementation and critique rounds were used. The primary Codex worker retained the shared lighting and material direction throughout. The critic ran independently with a fresh context for Round 1 and retained the comparisons for Rounds 2–3. The critic used the inherited session model and reasoning configuration, whose identifiers were unavailable. The independently configured regression worker used `gpt-6-luna` at max reasoning effort.

| Round | Candidate | Disposition |
| --- | --- | --- |
| 1 | L0 exact D.2 appearance at `b35768b6` | Baseline, with the D.2 rendering at `7d55605e` as its accepted predecessor. |
| 1 | L1 shallow window direction at `c28ec321` | Direction retained. The strength of 1.16 gave better far-print definition and a slightly quieter floor, but increased clipping on the wall and vessel. |
| 1 | L2 L1 plus an isolated warm, non-shadow-casting spot below the lamp | Rejected. The small pool changed sill, floor and tripod, while the lamp shade was visually and numerically unchanged. The control retains the exact D.2 material values. The patch and SHA are in the ignored review evidence and capture index. |
| 2 | Scene-local materials and lower window strength at `48f3368a` with shadow integration at `56aff37b` | Retained as the integrated foundation. The daylight is shallower and restrained at 0.95. Matte plaster, floor tint, paper and glaze temper the response. The removed caster names address the observed rear artwork bars. |
| 2 | Material-only control at `48f3368a` with the D.2 window settings restored in the isolated harness | Comparison evidence. The original shadow pattern persists, isolating the effect of the subsequent exact caster choices and the retained lighting direction. |
| 3 | A warmer lower-reflectance teaching-wall plaster at `191db705` | Selected. The single local wall material rolls off the near-white patch and warms the Observer without changing the sampled print interiors, floor or vase. |

## Independent visual assessment

| Dimension | Selected versus D.2 | Direct observation |
| --- | --- | --- |
| Target alignment | IMPROVED | Calmer rear display, warmer teaching-wall plaster and restrained foreground highlights better express the approved room. |
| Daylight direction | IMPROVED | The right opening reads as the primary perceived daylight direction and the window return retains useful directional shadow. |
| Wall appearance | IMPROVED | Teaching-wall tones regain visible gradation around the warm pool. |
| Architectural shadows | IMPROVED | The strongest diagonal clears the rear artwork. Shorter window-side bands and furniture contact shadows remain. |
| Material differentiation | IMPROVED | The existing walnut, leather, plaster, woven textiles, ceramics and paper are easier to distinguish in the now quieter highlights. |
| Furniture highlights | IMPROVED | The bright board strip and vessel crest both lose most of their clipped pixels. |
| Practical lamp | UNCHANGED | Paper ribs remain intact. The neutral daylight-lit shade is unlit, because the tested spot gave unmotivated spill without improving the shade. |
| Exterior relationship | UNCHANGED | The cutaway pattern and garden depth remain useful. The bright sky beyond the enclosure retains strong contrast with the foliage. |
| Ground Glass readability | IMPROVED | The three printable structures retain their physical projection and usable aligned cues. The two darker apertures honour the existing exposure response. |

The critic recommends the third round for human review. The left-wall point-driven pool remains partly clipped at f/5.6, the outdoor background is still conspicuously bright, and f/22 is dark. These are documented as nonblocking on the accepted direction. The fixed represented point and existing aperture model explain part of the remaining difference from the atmospheric reference.

## Separately reviewed shadow integration

Commit `56aff37b` adds only `interior-corner-window-head` and `interior-corner-window-transom-2440-1` to the existing shared exact-name set. The independent worker checked current membership in both the Observer wrapper and mounted Ground Glass subject, verified both names are exclusive to the Modernist preview factory branch, and confirmed that the algorithm and receiver behavior were untouched. The test asserts the head and middle upper transom exclusions and preserves the other five transoms, sill, garden wall, print frame, credenza casting and floor receiver as controls. The protected-file exception is separate from all three passing appearance guards.
