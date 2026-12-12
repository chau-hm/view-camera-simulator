# Phase B.1 architectural correction

The approved reference remains **Warm Modernist Gallery Living Room.png**, 1448 × 1086. The approved bytes were located in the ignored pilot target directory and verified at SHA-256 `00dc6d77b99ac1e47411e8e365890f7a675d77b71c1f7487fb6857f1445e4069`. The three left-wall artworks, warm cabinet and bright opening establish the hierarchy. The simulator's positive-X teaching wall and physical room establish geometry.

## Shadow comparison

| Candidate | Implementation and disposition |
| --- | --- |
| S0 | Independently reviewed Phase B at `acaaaddc48024859e9faa281fdd1471fe51fa7b6`. The main slab already skips the teaching shadow pass. The four transverse members, open-side header and upper trim cast hard diagonals across all three teaching artworks and a crossing pattern on the rear display wall. |
| S1 | `d6443d761014a524399ee8137171afbdcc419bae`. Exclude the six exact preview mesh names using the existing shadow exclusion table. Give preview upper trim a distinct name to keep legacy cornice participation. Preserve the slab and all architecture dimensions for the controlled comparison. Observer and Ground Glass both use the existing participation function. This candidate substantially removed the decorative shadows and was selected. |
| S2 and S3 | Geometry and illumination alternatives were unnecessary after the matched S1 result. |

The [mounted S0/S1 sheet](shadow-comparison.jpg) compares ordinary and expanded Observer, the same open-side orbit, Raw and Upright Reset, +33 mm Rise, opposite Swing and the aligned +3.6° / 38140 mm state. Each pair holds Observer pose, camera inputs, display mode, renderer, quality and image size constant. Both passes use the established scene light and teaching rig. The S1 ceiling retains its geometric depth and the floor still receives the cabinet, daybed and table shadows. Shadow participation has a focused geometry test. Scene-wide shadow logic and the material/lighting pipeline retain their established behavior.

At the matched 1074 × 763 open-side orbit, rectangular samples inside the three painted surfaces showed these descriptive changes in image brightness. This measures removal of a cast shadow in the Observer image. Focus acceptance uses the unchanged optical criterion and the guided test.

| Artwork | Pixels sampled | Mean display luma change, 0–255 | Share brighter by at least 12 levels |
| --- | ---: | ---: | ---: |
| Near | 1472 | +11.22 | 35.1% |
| Middle | 936 | +11.99 | 41.1% |
| Far | 561 | +11.92 | 37.8% |

Raw and Upright retain their 180° relationship. Reset still clips the near artwork at the film's corner, and the far artwork still occupies a narrow, foreshortened footprint. First-hit tests cover physical artwork and the existing grazing frame edges. The mounted images provide the separate lighting evidence.

## Frozen development-preview envelopes

One massing pass at `f0af817eb16d0b38be03444be713949c85df3d02` widened and lowered the rear display composition and brought the lounge forward. The 5600 mm-high room, open side and artwork coordinates follow the [canonical contract](../contract-map.md). Values below are physical millimetres. Furniture rests on the floor at Y −1400 except where shown.

| Asset | Center and orientation | Envelope and support |
| --- | --- | --- |
| Credenza | X −700, Z 10610, front faces −Z | 2520 × 510 footprint, 690 high, tabletop Y −710. Back edge has 45 mm to the rear wall. |
| Rear artwork | X −700, Y 920, Z 10884, front faces −Z | 1900 × 1700 with 52 mm rear mounting envelope, on rear wall Z 10910. The frame sits 780 mm above the cabinet top. |
| Daybed | X −1530, Z 5790, long axis +Z | 800 × 2280, seat surface 507 above floor, bolster toward rear. Approximately 50 mm from rug edge and 845 mm from the table edge across X. |
| Rug | X 145, Z 5290, parallel to room | 2450 × 3810 and 18 mm thick, pile top Y −1382. |
| Coffee table | X 280, Z 5190, long axis +Z | 1130 × 1435 and 358 mm above the rug. Top Y −1024, occupied by a vase and a low book stack. |
| Tripod lamp | X −2140, Z 8630 | Shade about 610 mm wide, overall height 1810. Three separate pads contact the floor. |

The shorter route to the lounge leaves a clear camera approach and an open teaching wall. The lantern overlaps the console slightly from some Observer angles, with clear separation in the mounted film. The enlarged arrangement was inspected in ordinary, expanded, orbit and film views before integrating the anatomy. The historical two seed schemas retain the earlier cabinet, bench and rug supports. Phase E owns any use of these new envelopes in seeded layouts.
