# Phase C.4: photographic-lighting review fix

The approved target remains **Architectural Drafting Studio in Detail**, `TARGET_STYLE_ONLY`, SHA-256 `476bca64b64bf15511becbc49176847a49ab46f3c35b87451b319d04f04988b9`. Images here are simulator runtime captures, not the target. Phase C evidence remains intact in the parent folder.

## Diagnosis and controlled comparison

| State | Source | Description |
| --- | --- | --- |
| A | `eb9c122bb7a9223de5b2bbf01dd44d471ca66ccc` | Phase B.3 baseline |
| B | `a92ecc02645f944bfb504c679dae356a37183cbb` | Materials **and supporting environment** changed; old lighting |
| C | `f4e516388110c3d97e412fc08a86fe8ee3006947` / reviewed `5c1ead95f1acc54b3bc1e292fcc320c2a96dabf6` | B plus Phase C lighting; later Observer framing does not change the photographic camera |
| D | `f293ac4f` | Selected correction; only scene-specific key placement/intensity and an incidence regression test changed |

[Compound comparison A, B, C, D](01-comparison.jpg) and [matched reviewed/selected neutral, tilt and compound](02-states.jpg) show the regression and recovery. B→C changes only the scene-lighting registry and a parity test; A→B also changes materials and supporting geometry. An additional isolated diagnostic restored only the old key direction under C's materials, fill, color and intensity: its paper-region median rose from 102.5 to 131.0. This confirms a lighting-direction contribution. Paper color, roughness and emissive intensity also changed in A→B, but their separate causal contributions were not isolated. No paper change is made by this correction.

The photographed face normal is `(-0.27165, 0.90631, -0.32374)`; the underside is its opposite. The original key offset `(-2.5, 3.5, -2.5)` gives face incidence cosine 0.937 at intensity 1.15. The reviewed west key `(-8.8, 2.7, 2)` gives 0.445 at 1.05. The selected `(-8.8, 2.7, 0)` gives 0.526 at 1.75. The corresponding unshadowed Lambert intensity proxies are 1.077, 0.467 and 0.920. They are directional comparisons, not measured rendered irradiance. The default 1024 PCF shadow map and ±8 m, 0.1–32 m shadow camera remain unchanged; the target and board lie in its intended extent, but this does not prove shadow-map correctness.

Analytic west-opening tests found reviewed and selected directions clear 5/7 focus-detail centers, and respectively 28/35 and 27/35 center-plus-corner samples; mullions and the window head intercept other rays. The old key proxy lies inside the room and is not a west-window source. These are geometric tests, not rendered irradiance measurements. The selected direction retains the west-window approximation and window shadows; the covered court and opaque glazing do not simulate transmission or calibrated daylight.

## Photographic measurements

Measurements use 514 × 412 Chromium/WebGL2 **display-encoded screenshots**, not linear source-target readback. Encoded RGB is combined with weights 0.2126/0.7152/0.0722; the result is a comparative screen-space statistic, not physical luminance. Coordinates are pixels from the upper left. The fixed paper rectangle is `(280,173)–(299,182)`; the ink/paper region is `(207,157)–(256,173)`. Its 10th–90th percentile span is a broad local tonal-separation proxy, not a calibrated ink contrast or a specific focus-target measurement. Screen-space regions mix drawing and paper and do not independently establish all seven target identities.

| Compound f/11 | A baseline | B material + environment | C reviewed | D selected |
| --- | ---: | ---: | ---: | ---: |
| Paper-region median, encoded 0–255 | 128.0 | 117.3 | 102.5 | 127.9 |
| Ink/paper region p10 / p90 | 99.0 / 128.8 | 91.6 / 118.3 | 80.3 / 103.5 | 100.3 / 128.8 |
| Ink/paper p90 − p10 | 29.8 | 26.7 | 23.2 | 28.5 |

[All broad-region coordinates and statistics](measurements.json) are retained for inspection. [Seven target-centered regions](target-regions.json) use actual compound-state film-plane projections and report encoded medians and p10/p90 values in 14 × 10 pixel windows; they include surrounding drawing and sometimes the crosshair, so their percentile spans are not pure pattern contrast. All seven medians increase from C to D (55.5–75.5 to 65.7–90.8 across targets). Repeated settled C capture reproduced the historical C measurement to the displayed 0.1 unit. Neutral, tilt (+3.6°, 3530 mm), and compound (+7.1°/+2.1°, 2500 mm) were captured at f/11 with unchanged rendering, physical camera, display and optics. [Loupe A/C/D](04-loupe.jpg) retains D's grid and fine lines; [Raw RTT Debug, processed Raw, Upright](05-raw-modes.jpg) distinguish bypass from display orientation. Small drawing labels still benefit from the loupe. No independent linear source readback or GPU depth/CoC readback was added.

## Observer, aperture and capacity

[Matched default, rear and elevated Observer views](03-observer.jpg) and [previous-pose reviewed/selected](07-old-pose.jpg) retain the board, rear brace, adjustment hardware and room. The previous pose was reached by public orbit (within 0.01° of the prior pitch and yaw). Independent native-size critique preferred D for Ground Glass readability, saw no clipping or new artifacts, and found hardware readable. It noted straighter, more prominent window-frame shadows and a flatter rear wall; fine details still need the loupe. Human aesthetic acceptance remains pending.

[Matched f/11 and f/22](06-aperture.jpg) use the same guided compound state; f/22 remains darker. The existing optical model retains `(11/22)² = 0.25` linear relative aperture throughput at equal extension, not a promise that encoded screen values have a 0.25 ratio. Observer and Ground Glass resolve the same registered profile. Neither exposure nor optical throughput changed.

Mounted subject counts C→D remain 190 objects, 132 meshes, 126 geometries, 58 materials, 22 textures and 8,140 effective triangles; renderer counts remain 127 geometries and 31 textures. No additional light or shadow map was created. Local headless frame p50 was 183.7→188.6 ms and Ground Glass CPU submit p50 0.6→0.6 ms; GPU time and draw calls were unavailable. These timings are descriptive, not thresholds. Same-document scene replacement passed; no full-page reload was used as lifecycle proof.

The 129 focused tests cover parity, board-face incidence proxy, physical illuminance, orientation, projection, scene bounds, room coverage, tilt/compound focus, guided/teaching behavior and resource disposal. Matched production-preview and public browser checks exercise the actual views. See the PR handoff for final current-head CI. Native WebGPU and independent source/depth readback were not run; the scene remains an approximation and unconstrained navigation can leave a finite room.
