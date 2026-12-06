# Interior Corner contract map

Baseline is GitHub `main` at `ce8946a6fafe34657c432ddaf636e5d0c8530b20`. GitHub's ref API confirmed the SHA against the local tracking ref. The physical teaching sequence uses Front Rise to frame the upper interior and room corner, then Front Swing and Focus to align one plane across three depths at f/5.6. The final aperture stage adds depth around the aligned plane.

## Locked

| Contract | Verified baseline and owner | Consumers and proof |
| --- | --- | --- |
| Datum, units and axes | Millimetres, lens datum (0, 0, 0), Y up, +Z into the scene, positive X toward the teaching wall. The physical camera preset is 150 mm and uses rear-standard thin-lens focus extension, baseline-origin lens datum, and lens-to-focus-plane distance. Film is 127 × 101.6 mm. [Geometry](../../../../src/scenes/interiorCornerGeometry.ts), [scene](../../../../src/scenes/definitions/interior-corner.ts), [constants](../../../../src/utils/constants.ts) | Canonical derived optics, 2D Top Geometry, Observer overlays, Ground Glass and task criteria. Existing Interior Corner foundation, state, reachability and browser suites. |
| Room and orientation | Floor Y −1400, ceiling Y 4200, width 5600, depth 9600, near Z 1400, rear wall center Z 11000, teaching wall center X 2500, interior teaching surface X 2410, rear face Z 10910. All ten historical coordinate values in the packet match current source. Observer position (−6600, 2900, −5600), target (450, 850, 6700). [Geometry](../../../../src/scenes/interiorCornerGeometry.ts) | Canonical bounds and Observer cutaway. Positive-X wall projects to the left in Observer and upright view. Confirm against matched crops and film orientation mapping. |
| Focus identity and geometry | `interior-wall-near`, `interior-wall-middle` and `interior-wall-far` at Z 5800/8000/10400, Y 1850, plane X 2392. Their panel sizes are 620 × 820, 560 × 760, 500 × 700 mm. Each has five samples at the center and ±34% along width and height. [Geometry](../../../../src/scenes/interiorCornerGeometry.ts) | Focus Distribution, Top Geometry, camera overlay and guided focus. Foundation, swing/focus and mounted mesh raycasts. |
| Composition | Upper architecture, room corner and receding-wall bounds belong to canonical geometry. Upper focus point (200, 3950, 8200). Rise criteria require both upper architecture and room corner anchors inside the normalized [0.1, 0.9] window. [Geometry](../../../../src/scenes/interiorCornerGeometry.ts), [Rise evaluator](../../../../src/scenes/interiorCornerRiseComposition.ts) | Public Compose stage and free feedback. Test Reset versus +33 mm through the public input. |
| Controls and calibration | Rise 0…40 mm at 1 mm. Swing −10…+10° at 0.1°. Focus 4000…40000 mm at 10 mm. Reset is 0 mm, 0°, 8000 mm and f/5.6. Positive Swing is the calibrated side; the raw solution is about +3.59532° and 38144.43 mm, while the public solution is +3.6° and 38140 mm. Guided plausible Swing range is +3.0…+4.2°. Acceptable patch-equivalent CoC is at most 0.1 mm at f/5.6. Public apertures are f/5.6, 8, 11, 16, 22 and 32. [Calibration](../../../../src/scenes/interiorCornerSwingFocus.ts), [steps](../../../../src/utils/constants.ts), [criterion](../../../../src/core/optics/physicalSharpness.ts) | Compare opposite Swing, aligned focus, aperture completion and reset through inputs. Existing reachability and swing/focus tests. CoC is a model criterion. |
| Scene and lesson | `interior-corner` public identity. Observe, Compose, Front Swing, Refine Focus, Aperture. Task suffixes are `compose-01`, `swing-01`, `refine-01`, `aperture-01`. Final aperture f/11 requires the focus criterion at f/5.6. [Lesson](../../../../src/scenes/interiorCornerGuidedLesson.ts) | Public routes, task registry, learning overlay and feedback. Guided lesson and route-initialization suites. |
| Film presentation | Physical film coordinates map to Raw (1−u, v) and Upright (u, 1−v). Preview assist changes presentation, and the two displays are related by a 180° rotation. [Projection](../../../../src/render/groundGlassTargetProjection.ts), [film projection](../../../../src/render/groundGlassFilmPlaneProjection.ts) | Ground Glass and Focus Distribution. Compare both mounted previews and target positions; retain shipping orientation checks. |

## Conditional

| Contract | Owner and criterion |
| --- | --- |
| Observer pose and render extent | Preserve the accepted pose and canonical extent for this comparison. Adjustments require same-pose before/after evidence plus matched Raw and Upright frames. |
| Phase B wall thickness, ceiling beams, baseboards and furniture envelopes | [Registered asset](../../../../src/render/assets/sceneAssetRegistry.ts) and [scene factory](../../../../src/render/InteriorCornerSubjectFactory.tsx). Preserve artwork face positions, corner and clear lens rays. Validate actual meshes and support contacts. |
| Illumination and exposure | [World illumination](../../../../src/scenes/illumination/sceneWorldIllumination.ts) owns `interior-corner-local-light`. The teaching presentation rig and Ground Glass aperture-dependent pipeline remain in service. Any later scene-light change needs a fixed-camera comparison and regression evidence. |
| Seed identity and supports | [Scene policy](../../../../src/scenes/definitions/interior-corner.ts) defaults new Free identities to schema 2 and supports both 1 and 2. Bare explicit seed implies schema 1. [Material planner](../../../../src/scenes/interiorCornerMaterialVariation.ts), [prop planner](../../../../src/scenes/interiorCornerPropVariation.ts), and [placement helpers](../../../../src/scenes/variation/) own stable substreams, palette/props, and spatial constraints. The existing console, bench and rug supports are 1850 × 500 mm at X/Z −1050/9850, 1750 × 560 at −850/6500, and 2200 × 3300 at 180/5900. Phase B is isolated to the canonical development preview. Existing seeded requests take the legacy factory path, including development preview sessions. Phase E must decide how new layouts coexist with historical replays and plan/appearance signatures. |
| Ownership | [Subject registration](../../../../src/render/sceneSubjectRegistry.tsx) creates separate subject instances via the same asset factory for Observer and Ground Glass. Paired disposal traverses owned geometry, materials and textures. Existing lifecycle, seeded route and disposal tests provide evidence. |

## Rebuildable

Cabinet subdivisions and joinery, daybed upholstery and supports, lamp anatomy, table, rug edge, decorative ceramics, books and artwork outside the locked diagnostic faces can be developed within the review envelopes. A teaching artwork replacement needs useful broad tonal masses, medium-scale edges and fine natural detail. A texture replacement must keep physical sample hits, projected visibility and recognizable loss of detail with defocus.

## Teaching visibility

Each visible teaching panel is a 38 mm-deep box centered at X 2392. The main exposed face is X 2373 mm. Thin warm accent volumes reach X 2347 and 2344 mm. The canonical probes stay at X 2392, inside the original artwork solids. Side rails protrude farther than the main face, so foreshortening can reduce the visible panel near its edges. The raycast acceptance check compares first-hit artwork mesh names with baseline for all five samples at each depth. This checks actual panel and accent geometry instead of the zero-area probe objects. The comparison includes the Observer origin, Reset lens, +33 mm Rise and both Swing signs. Centers reach the artwork. At grazing angles a legacy frame rail already intercepts some off-center rays on the middle and far artworks. An inserted blocker establishes that the test detects foreground occlusion.

At Reset, the measured 514 × 411 px logical film frame projects the main faces to the following approximate bounding extents. Values are estimated from the face corners and the physical film projection with the bounds clipped to the visible frame. Raw rotates the locations through 180°.

| Upright face | Horizontal bounds | Vertical bounds | Visible bounding extent |
| --- | --- | --- | --- |
| Near | 0–3.3% | 0–14.5% | 17 × 60 px, clipped on the left and top |
| Middle | 13.0–15.5% | 6.5–23.3% | 13 × 69 px |
| Far | 21.9–23.2% | 17.4–28.8% | 7 × 47 px |

The far panel occupies the smallest footprint because of distance and strong foreshortening. Existing blue-grey paper and warm high-contrast marks remain the reference for those three diagnostic surfaces. Ambient direction and edge illumination stay baseline limitations. The planned daylight treatment must retain medium- and high-frequency detail in all three locations.

## Precedents

| Merge | Relevant evidence |
| --- | --- |
| [#334](https://github.com/chau-hm/view-camera-simulator/pull/334) | Interior Corner procedural plaster, wood and fabric role definitions in the shared material library. |
| [#337](https://github.com/chau-hm/view-camera-simulator/pull/337) | Schema-v1 role seeds, Observer/RTT instance independence and seed replay captures. |
| [#340](https://github.com/chau-hm/view-camera-simulator/pull/340) | Schema-v2 console, bench and rug plans and placement/signature coverage. |
| [#341](https://github.com/chau-hm/view-camera-simulator/pull/341) | Shared bounded-support and overlap helpers used by the prop planner. |
| [#345](https://github.com/chau-hm/view-camera-simulator/pull/345) | Public variation UX and visual impact audit, with historical capture grids. |
| [#401](https://github.com/chau-hm/view-camera-simulator/pull/401) | Separate architectural, furnishing and evidence stages for Table Tilt. Its signed-off room and visible diagnostic regions informed this evidence layout. |
| [#411](https://github.com/chau-hm/view-camera-simulator/pull/411), [#412](https://github.com/chau-hm/view-camera-simulator/pull/412), [#416](https://github.com/chau-hm/view-camera-simulator/pull/416) | Newer same-document Ground Glass stability coverage, curated Oblique Tabletop seed groupings and separate historical browser qualification. These remain independent of Phase B appearance. |
