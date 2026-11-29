# Mirror Shift studio design

The supplied reference `a_highly_realistic_photoreal_3d_rendered_studio_s.png` shows a large-format camera across from a layered brass mirror, with warm wood, painted wall panels, framed work, and daylight from a side window. Mirror Shift uses those materials and construction details within the geometry of the existing lesson. The simulator keeps the shared monorail camera and a restrained room that can be inspected from outside. It leaves the working area in front of the mirror open.

## Layout

The existing mirror wall remains the +Z wall. A continuous timber floor extends behind the lens. A window on the negative-X wall explains a high side key, and a shallow bookshelf and framed print furnish the rear of the room. Their geometry shares the same physical subject root as the mirror and teaching props. An open ceiling and a room-facing rear wall let the Observer look inside from its exterior starting pose. The rear wall remains visible to mirror rays coming from inside the room.

The frame has a mitred bronze profile within its existing decorative margin. The original receiver still defines the reflective plane and opening. The blue Tall Marker reads as an equipment cabinet, with a fitted face and hardware. The amber Round Stool keeps its original seat radius and height envelope, with legs and bracing. The Context Plinth retains its footprint and becomes a compact equipment bench. Rear furniture stays outside the camera rail and tripod sweep. Decorative room coordinates belong to the renderer asset.

Use warm low-chroma plaster, quiet timber, muted bronze and dark iron. Keep the blue and amber teaching landmarks distinctive. The lighting uses a scene-local recipe for the existing shared presentation light. Both renderers still capture the same physical geometry and lighting, with the existing [planar reflection and focus contracts](mirror-shift-planar-reflection.md).

## Baseline

Baseline source is qualified main `44b8eef0c4de43b480e988d30a85e8b46480be99`. The intervening documentation-only main commit `2379ce51952832c28aa848f013974a2b839ca72a` is the PR base. It has the same runtime as the captured baseline. The public capture uses Chromium, the 1280 × 800 browser viewport and Low render quality. Evidence under `.agents/output/ci-local/mirror-shift-studio/` records the camera poses, captured target dimensions, A/B/C, Raw and Upright views, Focus Loupe, and reflection submission diagnostics. Compare final captures at the same poses and quality. Frame timings describe this local Chromium environment.


## Rendered comparison

The matched Observer pose is (7.6, 4.2, −8.2) m looking at (0, −0.1, 3) m. Low Ground Glass uses 120 mm, f/11 and a 6000 mm focus distance. The paired Observer renders exclude teaching overlays through the public controls. The guided capture separately retains the teaching overlays. The expanded view keeps a different public Observer pose for construction detail.

| Baseline Observer | Refined Observer |
| --- | --- |
| ![Baseline at the default Observer pose](../render-quality/evidence/mirror-shift-studio/observer-baseline.jpg) | ![Refined studio at the same default Observer pose](../render-quality/evidence/mirror-shift-studio/observer-final.jpg) |

![Refined room in the expanded Observer](../render-quality/evidence/mirror-shift-studio/observer-detail.jpg)

The full local comparison is `.agents/output/ci-local/mirror-shift-studio/visual-comparison.html`. It includes the supplied target, default and alternate Observer poses, teaching mode, Ground Glass A/B/C, Raw/Upright and Focus Loupe. The source target stays in the local comparison. Its file SHA-256 is `298baefa4ebaa7a0db3147c775f2ee1fa869aa6ac8c959531c09b1baa049411e`. The paired capture can be reproduced with the dedicated Chromium configuration and `MIRROR_SHIFT_STUDIO_CAPTURE=1`. The ordinary teaching-geometry case records Image Circle and physical scale separately.

The render uses a quiet open-sided room, an off-white wall palette, restrained bronze and authored monochrome print artwork. The window has a simplified exterior light panel. The shared camera is smaller in the public Scene framing than the foreground camera in the supplied reference. The existing catalog card depicts the earlier, simpler arrangement.

## Geometry and resource cost

The interior-facing shell uses ordinary front-sided materials. The ground-level exterior approach sees through the back of the rear wall, while capture rays arriving from inside the room see the wall and physically mounted bookcase. The open ceiling and open positive-X side keep inspection possible. Both surfaces use the same registered room factory. The room creates its own texture and material instances; the existing subject disposer releases them. The mirror receiver still borrows the renderer-local reflection material during capture.

The presentation light points through the window opening and casts the window-frame shadow onto the floor. The existing shared shadow rig is used in both passes. The plank floor and books are batched across matching geometry and material layouts.

| Matched local Chromium WebGL measurement | Baseline | Refined |
| --- | ---: | ---: |
| Subject meshes and distinct geometries | 16 | 92 |
| Subject triangles | 288 | 2,448 |
| Subject materials | 9 | 28 |
| Subject textures | 2 | 16 |
| Observer draws per steady frame, 12-frame sample | 92 | 257 |
| Observer displayed frame interval, median of the same sample | 16.8 ms | 33.2 ms |
| Ground Glass reflection CPU submission across A/B/C | 0.4–0.7 ms | 0.9 ms |
| Observer reflection target | 450 × 359 | 450 × 359 |
| Ground Glass reflection target | 293 × 234 | 293 × 234 |

The refined subject uses fifteen 128 × 128 procedural RGBA8 maps and one 64 × 64 marker map. With full mip chains their nominal payload is about 1.27 MiB per subject instance. The two baseline 64 × 64 maps total about 43 KiB. These are texture estimates. The cadence includes browser scheduling and the mounted application. The capture submission sample measures CPU time, and the draw calls describe steady Observer frames with both public viewports mounted. The measurements do not identify native GPU time. The captures retain the existing per-invalidation target reuse. No additional render target, light rig or reflection pass was introduced.

## Optical evidence

The dedicated GPU probe follows actual reflected rays to the marker and stool seat. The measured source depths are 2559.999996 and 3380.443 mm, while the teaching anchors remain 2400 and 3100 mm. GPU signed CoCs were −0.006092 and −0.043457 mm, against independent apparent-position values of −0.006100 and −0.043486 mm. The direct mirror-frame texel reconstructs to the mounted lip within 0.28 mm and retains the original neighboring aperture, depth and gather checks. Mixed-boundary and same-sign reflected gather checks keep their original tests.

The public aperture centroid moves from 0.520 to 0.207 to 0.483 across A/B/C. State A contains 12 depth-matched samples from the real camera. State C has zero overlapping physical camera bounds and 19.78 source texels of minimum projected clearance. The stool landmark now pairs rendered amber pixels with an actual ray hit on the mounted seat or support and the production primary aperture tag. It measures horizontal centroids of 0.651, 0.290 and 0.734. Raw and Upright each identify 479 Stool pixels, with their centroids rotating by 180°. The off-center Focus Loupe matches the projected Raw crop centroid to within 0.008 of the normalized image height.
