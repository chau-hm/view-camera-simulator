# ROI sampling and resolution

The pilot adds distinct area IDs through [pilotRegions](../../../src/tests/render-quality/lighting/pilotRegions.ts). The original RQ1-A probes, fixture definitions, 480 × 360 raster, and reported ROI coordinate convention remain intact. The [retained Playwright report](chromium-webgl2-playwright.json.gz) carries all requested normalized bounds, half-open pixel bounds, complete RGB/luminance statistics and coverage for each observation. Raster ROI statistics were also rederived from each same-draw PNG in the browser.

The pilot compares compatible regions with nine first-hit witnesses (corners, edge centres and centre at sampled pixel centres). Floor witnesses must share one mesh and lie on the floor plane. This bounds geometric contamination in these authored views. It does not prove exhaustive per-pixel attribution. Two rejected scouting boxes crossed a foreground fixture surface (F02 contact and F03 occlusion). They were narrowed or offset as separate pilot-only descriptors. A dark contact-core region and a lateral shadow-edge region are retained separately.

| Fixture / region | Opaque point → area pixels | Point → area mean luminance | Area p05 / p95 | Suitable use |
| --- | ---: | ---: | ---: | --- |
| F01 coupon | 8 → 432 | 0.155926 → 0.154843 | 0.152926 / 0.155926 | Point samples centre response. Area includes systematic distance/incidence variation: 109 and 110 across RGB channels. |
| F02 lit and shadow core, respectively | 12 → 180, 8 → 180 | 0.141263 → 0.141263, 0 → 0 | 0.141263 / 0.141263 and 0 / 0 | Stable anchors for shadow/lit and absolute differences with shadow on/off. |
| F02 contact and lateral edge | 12 → 180 core, 170 edge | 0 → 0 core, 0.071313 edge | Core 0 / 0, edge 0 / 0.141263 | Core alone misses the transition. Edge straddles the illumination boundary on one floor surface. Shadows-off edge is uniformly 0.141263. |
| F03 exposed neutral floor | 12 → 572 | 0.152005 → 0.151724 | 0.086500 / 0.223228 | Point misses the broad spatial variation. Area summarizes the distribution. A slope or profile would additionally need spatially indexed values. |
| F03 shadow edge on neutral floor | 8 → 77 | 0 → 0.017654 | 0 / 0.124772 | The area crosses an illumination boundary, unlike the pure dark point. Neither establishes a bounce signal. |
| F04 direct footprint / outside footprint | 12 → 336, 12 → 276 | 0.132868 → 0.132868, 0 → 0 | 0.132868 / 0.132868 and 0 / 0 | Useful paired floor controls for a later environment intervention. |
| F05 middle and matched side spheres | 8 → 2,496 middle, 8 → 2,544 each side | Baseline 0.122139 → 0.109227 middle; glossy 0.931579 → 0.115309 middle | Middle baseline 0.095307 / 0.119538, glossy 0.090842 / 0.135633 | Point overweights the highlight. Glossy middle saturated 4/8 point and 4/2,496 area pixels. Both area references stayed at 0.108974. Compare percentiles and report saturation. |
| F06 Raw-oriented centre | 1,620 per setting | 0.020223 at f/11, 0.003013 at f/22 | Uniform in both | This is the existing central area on the backing buffer. It is reproducible in the captured pair, with stage limits in the [E08 plan](04-ground-glass-throughput-acquisition-plan.md). |

Every retained ROI had opaque valid coverage with zero excluded pixels. All threshold counts were zero except the two overlapping F05 glossy ROIs above. Their four clipped pixels are the same highlight, counted within each ROI. The threshold is 1.0 in input display RGB. A saturated pixel is any pixel with at least one channel at this value. It does not localize upstream clipping.

## Resolution perturbation

The separate 960 × 720 observations keep camera, 4:3 aspect, geometry, material, light, output transfer and normalized ROI meanings fixed. They keep the 1024² PCF shadow map and bias fixed as well. Raster sample positions and filtering correspondence still change. The pair measures this particular resolution perturbation, not a scene-independent tolerance.

| Region | 480 × 360 bounds, coverage | 960 × 720 bounds, coverage | Mean at low → high |
| --- | --- | --- | --- |
| F01 coupon point | [238,179,242,181], 8 | [476,357,484,363], 48 | 0.155926467 → 0.155926467 |
| F01 coupon area | [228,171,252,189], 432 | [456,342,504,378], 1,728 | 0.154843021 → 0.154808295 |
| F02 shadow core | [175,205,193,215], 180 | [351,410,385,430], 680 | 0 → 0 |
| F02 contact core | [166,199,186,208], 180 | [333,398,371,415], 646 | 0 → 0 |
| F02 lateral edge | [145,202,162,212], 170 | [290,404,324,424], 680 | 0.071312931 → 0.071328443 |

The two changed means are consistent with redistribution of quantized samples at different pixel centres. Those deltas do not isolate rasterization from PCF/filter effects. A point probe with eight pixels and one distinct code is adequate for centre-response tests but cannot characterize tails or a transition away from the point. Larger counts cannot recover sub-code changes in uniform dark samples and do not represent independent replicates. An appropriate ROI depends on the surface and effect, so this pilot sets no universal minimum size.
