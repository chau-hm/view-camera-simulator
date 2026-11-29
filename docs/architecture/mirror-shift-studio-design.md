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

## Visual refinement round 1

The new public Scene focus starts at (1.53, 0.73, −2.33) m and looks toward (0.26, 0.04, 1.67) m. It keeps the physical camera, the aperture and the teaching props in view at the normal split-pane size. The pose changes only the Observer presentation. Camera focus still follows the camera, Scene focus restores the room target, and Reset returns to the selected preset.

| Candidate | Position → target (m) | Browser observation |
| --- | --- | --- |
| Wide room | (2.20, 1.15, −3.65) → (0.16, −0.18, 1.89) | Shows the architecture, with a small foreground camera. |
| Interior | (1.58, 0.76, −2.43) → (0.22, −0.12, 1.68) | Gives the camera and mirror more space. The final pose raises the aim and leaves more separation from the teaching controls. |
| Camera and mirror | (1.08, 0.44, −1.65) → (0.16, −0.17, 1.35) | Gives the camera more prominence and clips the mirror. |

The open-side regression gesture moves 24 px left and 8 px up from the default. It crosses to the other side of the Scene focus axis, moves the Observer 3.0 m to approximately (−1.31, −0.25, −2.36) m, and retains a non-normal incidence of about 22° from the plane normal. The earlier large gesture passed out of the supported reflecting half-space from the original wider starting pose. Moving further toward the closed side from the closer preset can also send the mirror landmarks off-screen. The supported alternate view retains the reflected stool and blue cabinet. The test matches the captured source pose to the active Observer and verifies target reuse.

The layered brass finish has dark grooves and burnished edges within the existing frame profile. Softer wood grain and fitted bench and cabinet faces distinguish the furniture from the floor and wall. The sash has an apron and an authored garden texture behind it. The raised wall finish reduces the bright top edge visible in the mirror, while the rear bookcase remains physical room geometry. The shared presentation light uses softer warm daylight and a quieter sky fill. The composition keeps the open-sided view, the small canonical monorail camera, and the simplified procedural exterior. These are the main visual differences from the target image.

### Browser captures

The candidates and the previous/final comparison use High at a 1280 × 800 browser viewport with the teaching overlays hidden. The default capture uses the same browser viewport and the public teaching overlays. The expanded inspection is High at 1660 × 1000 with the overlays hidden, using the default Scene pose. The alternate orbit and the Low Ground Glass regression views are separate from these visual inspections.

- [Original primitive baseline](../render-quality/evidence/mirror-shift-studio/observer-baseline.jpg)
- [Reviewed and final visual presentation](../render-quality/evidence/mirror-shift-studio/round-1-before-after.jpg) (reviewed left, final right)
- [Observer candidates](../render-quality/evidence/mirror-shift-studio/round-1-candidates.jpg) (wide and interior above, close and selected below)
- [Final normal public view](../render-quality/evidence/mirror-shift-studio/round-1-default.jpg)
- [Final expanded studio and furniture detail](../render-quality/evidence/mirror-shift-studio/round-1-expanded.jpg)
- [Final Camera focus](../render-quality/evidence/mirror-shift-studio/round-1-camera-focus.jpg)
- [Final alternate Observer](../render-quality/evidence/mirror-shift-studio/round-1-alternate.jpg)
- [Ground Glass comparison](../render-quality/evidence/mirror-shift-studio/round-1-ground-glass.jpg) (A/B/C above, Raw/Upright/Focus Loupe below)

The local `.agents/output/ci-local/mirror-shift-studio/review-round-1/visual-comparison.html` pairs the supplied target with the actual final expanded view. It also includes the composition candidates and intermediate materials pass.

### Optical regression and cost

The public stool mask combines rendered amber pixels, the primary aperture tag and the nearest opaque hit in the reflected room and camera meshes. The check covers face-side rules, mirror clipping and teaching-overlay exclusion. A same-color occluder in the test fixture intersects the ray first even though it still intersects the stool. Moving the occluder behind the reflective half-space restores the stool hit.

On the public 120 mm, f/11, 6000 mm path, aperture horizontal centroids remain 0.520, 0.207 and 0.483 across A/B/C. Visible stool centroids are 0.651, 0.290 and 0.734. Twelve depth-matched samples identify the actual camera in A. State C clears the full camera with 19.78 source texels of minimum projected clearance. The independent apparent-position and GPU marker/stool signed CoC pairs are −0.006100/−0.006092 mm and −0.043486/−0.043457 mm. Raw/Upright, Focus Loupe, reflected gather and mixed-boundary checks retain their optical assertions.

Matched Observer counts below use a 1280 × 800 Chromium viewport, WebGL2, Low preset and State A at (7.6, 4.2, −8.2) m → (0, −0.1, 3) m, with both public viewports mounted. The final pose is temporarily overridden for this comparison. The cadence quantiles are from 72 steady frames per revision. Prior exact-source Ground Glass CPU submissions are shown alongside the new samples at the same settings.

| Local Chromium measurement | Primitive baseline | Reviewed studio | Final studio |
| --- | ---: | ---: | ---: |
| Subject meshes / triangles | 16 / 288 | 92 / 2,448 | 87 / 2,472 |
| Subject materials / textures | 9 / 2 | 28 / 16 | 28 / 17 |
| Steady Observer draws per frame | 92 | 257 | 247 |
| Displayed frame interval, median / p95 | 16.7 / 17.5 ms | 16.7 / 33.6 ms | 16.8 / 33.6 ms |
| Ground Glass capture CPU, A/B/C | 0.7 / 0.6 / 0.4 ms | 1.1 / 0.9 / 0.8 ms | 1.0 / 0.9 / 0.9 ms |

The wall molding batch reduces separate draws. The garden adds one 256 × 192 mipmapped RGBA8 map (about 256 KiB nominal). Reflection uses the same renderer-local targets and invalidation path. The timing samples include browser scheduling and capture CPU submission, with no native GPU time measurement.

## Photographic background coverage

The first studio refinement reused the primitive scene's teaching bounds for Ground Glass. In the published 120 mm, f/11, 6000 mm setup, the direct lens camera and its derived reflection both used a near plane of 0.010 m and a far plane of 10.000 m. The independently identified physical rear-wall ray reaches Z = −3100 mm, which appears at Z = 11500 mm across the Z = 4200 mm mirror. A bookcase ray reaches Z = −3057 mm and appears at Z = 11457 mm. Both were beyond the far plane and returned clear reflected depth. Applying a browser-only far extension through the Ground Glass profile restored the same physical surfaces and their depth, with the room and camera setup held fixed.

| Bounds in world mm | Minimum (X, Y, Z) | Maximum (X, Y, Z) |
| --- | --- | --- |
| Canonical teaching bounds and former photographic input | (−3200, −1280, −700) | (3200, 1880, 9000) |
| Physical studio envelope | (−3225, −1202, −3100) | (2900, 2240, 4480) |
| Conservative reflected apparent envelope | (−3225, −1202, 3920) | (2900, 2240, 11500) |
| Effective photographic bounds | (−3225, −1202, −3100) | (2900, 2240, 11500) |

The physical envelope shares the room's rear wall, ceiling height, floor seam, mirror wall thickness and garden backdrop dimensions. It accounts for the public rig travel and Front Shift. A unit test checks actual mounted geometry, including the exterior window panel, and the browser check measures the actual camera body with a conservative allowance for both public rig endpoints and the full shift range. The photographic registration unions the physical bounds with the existing planar transform of all eight corners. Ground Glass reads this through the Mirror Shift `rttBounds` registration. The canonical teaching bounds and Observer preset retain their existing consumers.

The corrected direct and reflected cameras measured 0.010–12.500 m in States A, B and C. The reflection inherits the final direct projection and preserves the depth convention through inspection cropping. Both scene and reflected depth use WebGL `DEPTH_COMPONENT24`. The public probe checks independent nearest eligible source rays, aperture geometry and primary alpha, GPU depth, source radiance correspondence, direct/reflected depth equivalence and independent apparent-position CoC. The existing test-only probe reads the renderer's real frame resources.

| State A source | Actual physical hit (m) | Apparent Z (m) | Old → corrected GPU depth | Physical / apparent reconstruction error | CPU / GPU signed CoC |
| --- | --- | ---: | --- | ---: | --- |
| Bookcase back | (−1.0950, 0.6703, −3.0570) | 11.457 | 1 → 0.99992716 | 0.664 mm | +0.106041 / +0.106018 mm |
| Rear wall | (−2.7274, 1.8962, −3.1000) | 11.500 | 1 → 0.99993044 | 0.857 mm | +0.106477 / +0.106506 mm |

The test uses two 24-bit depth increments and 1 mm of arithmetic allowance, mapped through the exact projection (~2.6 mm for these distant rays). Actual ray and reconstructed positions agree within 0.86 mm at both landmarks. The mirror-surface CoC at the same pixels is about −0.095415 mm. Restoring only the previous bounds makes the new visibility assertion fail at the same bookcase texel with clear depth. The corrected Raw and Upright frames retain both distant sources, with the expected 180° display correspondence. The cropped projection keeps the same direct/reflected depth rows.

- [State A before and after](../render-quality/evidence/mirror-shift-studio/round-2-background-before-after.jpg) with reviewed range on the left and corrected range on the right.
- [A/B/C comparison](../render-quality/evidence/mirror-shift-studio/round-2-ground-glass-abc.jpg) with reviewed frames above and corrected frames below.
- [Orientation and inspection](../render-quality/evidence/mirror-shift-studio/round-2-ground-glass-orientation-inspection.jpg) with reviewed and corrected Upright above and corrected Raw and Focus Loupe below.
- [Observer physical room reference](../render-quality/evidence/mirror-shift-studio/round-1-expanded.jpg) from the accepted Observer presentation.

The corrected photographs show the rear wall, bookcase and framed print. The pale strip above the rear wall in Upright is the opening left by the intentional open ceiling. A tagged aperture ray that crosses the rear plane above the wall's top still returns clear depth. The independent rays, exact matrices and GPU readbacks are retained in the local `.agents/output/ci-local/mirror-shift-studio/review-round-2/` reports.

The matched 1280 × 800 Low WebGL browser samples used the same Observer pose, camera states and 293 × 234 Ground Glass reflection target. Capture counts remained 2, 3 and 4 across A/B/C. CPU submission was 1.0/0.8/0.8 ms before and 1.0/0.9/0.8 ms after. The 60-frame State A browser cadence was 32.95/33.50 ms median/p95 before and 32.45/34.40 ms after. The newly visible surfaces can contribute fragments with the same target size and capture invalidation cadence. The change adds zero production targets, reflection captures, rendering passes or scene copies. These measurements describe browser scheduling and CPU submission.
