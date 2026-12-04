# Oblique Tabletop · Phase B.1/B.2 review fix

The reviewed scene at `c3890f0e50fdaf755fd12202244412631ed87470` established the architectural studio and Courtyard Pavilion direction. This pass completes the visible environmental shell for the measured teaching views and makes the seven raised focus details easier to find. The original Phase A/B comparison and the user’s style reference provenance remain in the [original evidence](../README.md).

## Matched runtime evidence

- [Original, reviewed, and selected Observer](three-states.jpg) in left-to-right order. Clean above, teaching below.
- [Ordinary inspection views](inspection.jpg) with the reviewed version at left and the selected version at right. Left orbit, right orbit, six-step dolly out, elevated, lower, and rear support from top to bottom.
- [Expanded Observer](expanded.jpg) at the same camera pose and expanded viewport size.
- [Native Ground Glass](focus-states.jpg) with the reviewed version at left and the selected version at right. Neutral, Tilt-only, compound, and guided f/22 from top to bottom. The first three show processed Upright Assist.
- [Processed, Raw RTT, and the existing 4× focus loupe](presentation-and-loupe.jpg) at matched settings. The loupe row is additional close inspection evidence.
- [Capture index](capture-index.json) with pose, canvas dimensions, projection, source revisions, capacity, lifecycle and image hashes.

## Measured Observer envelope

The default camera is (3.6, 3.4, 0.9) m with orbit target (0, −0.08, 4.55) m and a 45° vertical field of view. Its orbit radius is 6.196 m. The measured six-wheel-event dolly-out reached 8.429 m. Left and right rotation used approximately +43° and −46° relative to the default yaw. The elevated and lower eye positions reached y=5.571 m and y=−1.034 m. The rear camera reached z=8.705 m.

Orbit permits a full turn, polar travel exists between 0 and π, and the camera has no finite dolly distance clamp. The right-drag pan attempt left the position and target fixed, consistent with the disabled pan control. Reset restored the source pose. Expanding retained the pose and changed the canvas from 514 × 410 CSS pixels to 1074 × 763. At a 412 × 915 CSS-pixel viewport the canvas was 115 × 91 and the pose was unchanged. The camera keeps its vertical field of view as aspect ratio changes.

## Why the room grew in more than one direction

The earlier decorative floor used the 8.2 × 9.0 m canonical footprint. The 4.68 m window wall and 5.513 m display wall rose 3.94 m above the floor. The floor and walls terminated inside ordinary view frusta. Several low and side positions also put the camera beyond the old floor footprint. The open front, right edge, and overhead space exposed the world background. The window aperture had no represented exterior.

The decorative floor now spans 17.6 × 18.5 m, from x=−8.8 to +8.8 and z=−4.7 to +13.8 m. Wall centerlines follow the footprint. The overhead slab underside is at y=6.6 m, 8.65 m above the floor and about one metre above the measured elevated eye. The six-step wide orbit radius informed the lateral clearance. The underside also sits above the existing shadow light placement. This double-height volume accommodates the oversized 4.0 × 4.2 m central worktable and circulation. The canonical floor data, floor elevation of −2.05 m and table contacts are preserved.

The west wall faces a 4.1 m covered service court. Its continuous sill, lintel and mullions frame the opposite workshop facade and sash bays. A 3.68 m trestle workbench sits below the windows. The rear wall holds the plan archive and drawing displays above the model-making bench. The front loading aisle ends in a framed 2.38 × 2.74 m opening with closed leaves. The east aisle and board perimeter retain clearance for teaching inspection.

The demonstrated coverage applies to the measured public poses. Users can still dolly past the perimeter, orbit behind walls or descend below the floor at the unconstrained extremes. The retained windows open onto a represented court and the loading doors occupy their openings.

## Focus detail and optical regression

The seven raised detail faces now use pale reference paper, a dark architectural callout band, clearly bounded glazing divisions and a fine hatched sill. These provide a coarse identification feature, medium edge groups for the regular Ground Glass and fine structure for the focus loupe. The blue-gray tab received deeper ink within its own reference-marker design. The original drawing set and the three tab positions still define the photographic composition.

The detail artwork is printed in the registered physical asset. The seven visible detail heights and positions, seven analytical regions, marker probes, board position and table geometry retain their canonical values. The test checks actual first-hit photographic rays to the expected surface for neutral, Tilt-only, compound and guided f/22. The opaque blocker witness remains. Separate Observer coverage rays sample nine captured poses and check clear rays to the drafting board. The frozen reviewed geometry exposes 119 of 567 sampled rays. The selected graph covers all 567 including through its represented window court.

Runtime acceptance still uses Tilt-only +3.6° / 3530 mm and compound +7.1° Tilt / +2.1° Swing / 2500 mm / f/11. The guided aperture stage finishes at f/22.

## Candidate selection

1. The shell blockout extended the floor, joined the perimeter and upper enclosure and kept the measured station sightlines. The critic found the default view more coherent and asked for clearer window character.
2. The selected pass added the fitted loading doors, window-side bench, lighter courtyard sashes and clearer focus graphics. The independent critic checked all eight full-size Observer presentations and found their room boundaries covered. The seven details can be counted in expanded Observer. Their dark edges are easier to find in standard Ground Glass, and the loupe resolves the separate D and glazing grid.

## Capacity and ownership

| Matched production-preview metric | Reviewed | Selected |
| --- | ---: | ---: |
| Observer / RTT objects | 179 / 178 | 184 / 183 |
| Renderable meshes per subject | 121 | 126 |
| Unique geometries / materials / textures | 115 / 54 / 7 | 120 / 56 / 7 |
| Effective triangles per subject | 5,994 | 7,806 |
| RTT renderer geometries / textures | 116 / 16 | 109 / 16 |
| Ground Glass CPU submit p50 / p95 | 0.6 / 0.8 ms | 0.6 / 0.6 ms |
| Frame cadence p50 / p95 | 184.3 / 203.6 ms | 193.5 / 217.8 ms |

The room adds shell and workshop geometry, with parts consolidated by material. The renderer counts are snapshots of active resources. Both CPU-fallback snapshots contain 39 samples at 655 × 524 internal RTT resolution with Standard quality. Draw calls and GPU RTT timing were unavailable. Frame cadence describes this headless comparison.

The same typed asset factory creates independent Observer and RTT resources. The matched same-document route visits detach previous canvases and allocate fresh RTT owner and renderer generation identifiers.

At the reviewed Phase B.2 head, the expanded walls fell beyond the Ground Glass far depth. The [Phase B.3 comparison](b3/README.md) documents the subsequent render-bounds correction. The optical pane consequently has a simpler blue-gray background behind the board. The f/22 presentation remains dark and gridded, with the smallest marks better inspected through the loupe. The rear lock remains in deep shadow under the fixed lighting. Phase C can develop daylight and glazing character, rear hardware visibility and material finishes through controlled comparisons.

Human visual acceptance remains `AWAITING_HUMAN_REVIEW`.
