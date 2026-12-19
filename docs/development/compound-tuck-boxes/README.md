# Compound Macro Still Life

Open `/simulator/free/macro-compound-movements` and select Upright Assist. The lens stays at the origin. From this viewpoint the near box looks larger and shows more of its spine. Rotating the film changes how the fronts project. Focusing determines where the print resolves. Look at the long gold rules for the first effect and the engraved motifs for the second.

| Sharp print with converging fronts | Corrected fronts with soft print |
| --- | --- |
| ![Front movements alone](front.webp) | ![Rear movements alone](rear.webp) |
| **Both corrections at f/5.6** | **Same pose at f/16** |
| ![Joint alignment](joint.webp) | ![Stopped down with natural illumination](stopped.webp) |

## Reproduce the exercise

Use the four angle sliders in degrees and focus in mm. The table gives maximum opposite-edge convergence across the three faces, then worst physical circle of confusion per patch in mm, ordered sunrise, compass star, tower. All rows retain full box coverage. Click a state for the captured frame.

| State | Rear tilt / swing | Front tilt / swing | Focus | Top–bottom / sides | Patch CoC | Sharp |
| --- | --- | --- | ---: | --- | --- | ---: |
| [Neutral](neutral.webp) | 0 / 0 | 0 / 0 | 500 | 1.479° / 0.932° | .9288 / .0318 / .9120 | 0 |
| [Rear tilt](rearTilt.webp) | +6.9 / 0 | 0 / 0 | 500 | 1.474° / .008° | 1.0337 / .1945 / .8921 | 0 |
| [Rear swing](rearSwing.webp) | 0 / −7.4 | 0 / 0 | 500 | 0° / .999° | .3636 / .0697 / .3344 | 0 |
| [Rear only](rear.webp) | +6.9 / −7.4 | 0 / 0 | 500 | 0° / 0° | .4746 / .1660 / .3135 | 0 |
| [Front only](front.webp) | 0 / 0 | −1.5 / +8.4 | 470 | 1.479° / .932° | .0155 / .0118 / .0114 | 3 |
| [Front tilt](tilt.webp) | +6.9 / −7.4 | +3.4 / 0 | 490 | 0° / 0° | .2780 / .1340 / .4526 | 0 |
| [Front swing](swing.webp) | +6.9 / −7.4 | 0 / +3.2 | 490 | 0° / 0° | .0625 / .2830 / .1073 | 0 |
| [Joint f/5.6](joint.webp) | +6.9 / −7.4 | +3.4 / +3.2 | 490 | 0° / 0° | .0131 / .0118 / .0104 | 3 |
| [Change rear tilt](shapeError.webp) | +2 / −7.4 | +3.4 / +3.2 | 490 | 0° / .711° | .0845 / .1587 / .0258 | 0 |
| [Change focus](focusError.webp) | +6.9 / −7.4 | +3.4 / +3.2 | 510 | 0° / 0° | .4779 / .4704 / .4615 | 0 |
| [Joint f/16](stopped.webp) | +6.9 / −7.4 | +3.4 / +3.2 | 490 | 0° / 0° | .0046 / .0041 / .0036 | 3 |

At neutral the star is Acceptable (68%) and both outer details are Soft. Correct the film orientation first. With that rear pose held, refocusing alone bottoms out at .4746 mm worst CoC. Sweeping each front axis separately over ±10° at 0.1° intervals with all ten focus settings (450–540 mm) gives minima of .3357 mm and .1737 mm respectively. Each sweep covers 2,010 poses. The joint pose gives 87%, 88% and 90%, all Sharp. The judge accepts any pose that satisfies the physical criteria.

| Sunrise at 4× | Star at 4× |
| --- | --- |
| ![Fine sun rays](loupe0.webp) | ![Star engraving](loupe1.webp) |
| **Tower at 4×** | **Star at 4×, f/16** |
| ![Tower and disc](loupe2.webp) | ![Stopped down](stoppedLoupe1.webp) |

The loupe samples 31.75 × 25.4 mm of film. At f/16 the depth of field widens as the natural illumination gain drops from 1.88255 to .23061. The dark image retains the actual exposure. A fresh f/5.6 check at the current pose prevents aperture from hiding a missed alignment. Try +3.6° front tilt at f/16. All three details still read Sharp there, but none pass at f/5.6. Only the three small patches are scored.

[Aligned feedback](feedback.webp) · [Reset](reset.webp) · [Traditional Chinese controls](zh.webp)

## Physical set

![Printed fronts and supports](close.webp)

The supplied reference pack guided the palette, themes and folding details. All printing including letterforms, rear patterns and spine ornaments is generated from original strokes in `tuckBoxArtwork.ts` and `tuckBoxArtworkPlate.ts`. No reference bitmap is shipped. Separate colour and finish maps give the foil a light-dependent response and shallow relief. The estimated 65 × 90 × 18 mm packs use 0.32 mm stock, 0.42 mm folds, a 6 mm radius cutout, a tongue recessed 0.48 mm and a four-flap base.

| Back patterns | Three-quarter |
| --- | --- |
| ![Back panels](back.webp) | ![Oblique view](threeQuarter.webp) |
| **Top closures** | **Spines and seams** |
| ![Closed lids](top.webp) | ![Side view](inspect.webp) |

![Underside of navy pack](end.webp)

The set uses one-sided studio flats so the underside and backs can be inspected. The other two bases sit on risers. Observer and Ground Glass instantiate the same registered asset and transforms with separate ownership. Tests compare matrices, surface intersections, UVs and disposal including the shadow map.

## Construction and measurements

The corrected film frame defines the common panel basis at (0, 0, 500) mm. +U points left in Upright Assist, +V up, and inward N = (−.127863, −.120137, .984489). For the 150 mm finite lens the joint public settings give a continuous focus plane through (27.30439, −29.06012, 488.37483) with normal (−.436073, −.076534, −.896651). Intersect the line through each chosen printed detail parallel to N with this plane to determine the pack offset once. The scene then remains stationary.

| Pack | Front centre (U, V, N) mm | Riser mm | Anchor world XYZ mm | Upright centre of detail px |
| --- | --- | ---: | --- | --- |
| Navy | 72, −25, −44.8411 | 0 | 77.4433, −14.4681, 462.7450 | 94.19, 204.48 |
| Green | −5, 25, −4.4452 | 50 | −4.8851, 32.3023, 498.7921 | 231.81, 129.87 |
| Oxblood | −83, −4, 54.2738 | 21 | −89.2792, −4.5348, 542.9802 | 348.91, 186.28 |

[Calibration data](calibration.json) includes the frame, all world corners, centres, four samples per detail, film projections in both orientations and per-state optics. Settings are rear tilt, rear swing, front tilt, front swing, focus, aperture. Front corners run (−U,−V), (+U,−V), (+U,+V), (−U,+V) at half-extents 32.5 and 45 mm, followed by the same chain 18 mm deeper. Samples remain on the printed face at ±0.55 U and ±0.85 V from the anchor. Rays from both the lens and default Observer hit the correct printed surface first at each of the 15 points.

- Project using the actual film corners and lens centre. Convert UV to 127 × 101.6 mm film coordinates, check winding and correspondence, then measure the four edges per front. Neutral maxima are 2.244% opposite-length mismatch, 2.832% aspect error and 2.908° right-angle error. Joint residuals round to zero.
- Limits are 0.4° convergence in each direction, 0.7% opposite-length mismatch, 1% aspect error and 0.6° shear. The first two correspond to roughly one pixel across a 151 px edge. Small departures can pass. The shape test never compares widths across packs.
- Framing requires all 24 outer corners inside film and full lens coverage, front-facing panels and separated projected silhouettes. At the joint setting the image-circle radius is 157.0614 mm with nonparallel conic coverage. The boxes occupy x = 39.6–393.6 and y = 71.3–288.5 px. Widths are 109.2, 100.2 and 89.4 px. No rise or shift is needed.

## Capture checks

| Main at 26a0670d | Feature at d77aa68a |
| --- | --- |
| ![Previous teaching overlays](base-teaching.webp) | ![Default Observer with teaching overlays](teaching.webp) |
| ![Previous Observer](base-observer.webp) | ![Observer](observer.webp) |
| ![Previous Upright](base-neutral.webp) | ![Neutral Upright](neutral.webp) |
| ![Previous Raw](base-raw.webp) | ![Neutral Raw](raw.webp) |
| **Joint Raw** | **Joint Upright** |
| ![Joint Raw](jointRaw.webp) | ![Joint Upright](joint.webp) |

[Capture manifest](manifest.json) records full source revisions, SHA-256 hashes of original PNGs and review WebPs, frame IDs, backend and diagnostics. Matched development runs used Chrome 159.0.8154.108 with ANGLE Metal requested, 1280 × 900 at browser DPR 1, Standard, Three r187, WebGL2 on both surfaces. The 450 × 360 Ground Glass used 574 × 459 internal targets (effective DPR 1.5 and scale .85). Each recorded Ground Glass request completed with matching latest ID and contentful output. No application or optics fallback or page/console errors were observed. Expanded Observer crops use the production build and public orbit controls. The first Observer row retains the default teaching planes. The second row uses the same pose with overlays off. Canvas captures hide overlay controls. The separate Camera inspection preset keeps its earlier orbit for the coverage contour check. These are fresh WebGL2 observations. Native WebGPU qualification and historic RQ3F baselines are separate.

[Pixel measurements](measured.json) compare 144 projected front corners across 12 original 450 × 360 frames. Search ±10 px around each predicted border for leading foil (R > 125, G > 68), excluding ornaments and the notch. Fit four independent least-squares lines, intersect them and extrapolate the 1.5 mm inset from the 62 × 87 mm rule. Raw uses the complementary coordinates on both axes. Maximum corner discrepancy is 0.93 px at joint alignment in either orientation and 1.39 px overall. Pixel quantization, defocus and the narrow-strip affine approximation limit this check. Hidden back corners are checked geometrically. Review images are compressed after measurement.
