# RQ1-B qualification results

The isolated WebGL2 fixtures support relative scene-linear lighting comparisons. Cornell Box and Window-lit Interior measure the direct-only response and the separate effect of adding a controlled neutral environment. Ground Glass has a qualified display sweep and a separate development-HDR center-patch measurement. The ordinary Ground Glass byte intermediates remain unqualified.

| Dimension | Verdict |
| --- | --- |
| Acquisition | `RQ1B_ACQUISITION_PARTIALLY_QUALIFIED` |
| Baseline | `RQ1_BASELINE_QUALIFIED` for the measured WebGL2 configurations |
| Ground Glass | `THROUGHPUT_STAGE_RESPONSE_PARTIALLY_EXPLAINED` |
| Repeatability | `RQ1_REPEATABILITY_QUALIFIED` on the measured backend and machine |
| RQ2 | `RQ2_READY_WITH_LIMITATIONS` |
| Merge | `HOLD_DEPLOYMENT_FREEZE` |

## Acquisition

| Stage or metric | Status | Witness and scope |
| --- | --- | --- |
| RGBA8 fixture canvas | Qualified | Explicit Three.js WebGL2 draw, synchronized byte readback and same-draw PNG. Browser decoding reproduced every declared ROI statistic. sRGB channel values and decoded relative display luminance. |
| Fixture scene-linear RGB | Qualified | Complete RGBA32F color framebuffer, linear-sRGB, no tone mapping, checked float readback. The rendered control returned RGBA `[1.75, 0.375, 0.0625, 1]`. Switching only the canvas to Reinhard reduced displayed luminance while the prior fixture-linear coupon RGB and control stayed identical. |
| Standard Ground Glass | Qualified for display and gain | Actual completed WebGL2 display blit, Raw orientation, requested and actual dimensions plus frame, request and resource identities. The aperture/extension gain is a scalar runtime diagnostic. |
| Development Ground Glass HDR | Qualified for matched center patch | Checked RGBA16F scene, far-gather and composite framebuffer storage. Four central texels per stage, bottom-left indices, HalfFloat decoded after same-request processing. Matching display callback uses the same frame ID. Raw reversal preserves the centered symmetric patch of the neutral plane. |
| Standard Ground Glass source/gather/composite RGB | Not verified | The standard mode has no matching intermediate taps in this fixture. Its 32 × 32 sanity path passes through a display shader and is unsuitable for same-patch quantitative proof. The development-HDR branch uses different storage and presentation. |
| Public Observer and Ground Glass | Qualified for display | Actual free-mode canvas screenshots from seed 20261210, with stable per-surface identities and camera diagnostics. Canvas capture hides DOM controls and the grid. Observer optical guides were disabled through the public overlays menu. |
| GPU execution timing | Unsupported in this acquisition | The measured software WebGL2 contexts did not expose `EXT_disjoint_timer_query_webgl2`. No completed GPU timer queries. |
| Native WebGPU | Not verified | The browser exposed the API entry point. The controlled fixture producer uses WebGLRenderer, and there is no matched native acquisition in this package. |
| Calibrated scene radiance or film illumination | Unsupported | No calibrated emission, sensor, film response or physical reference. Public surfaces still combine scene, teaching and presentation contributions. |

## Controlled experiments

| Experiment | Observed result |
| --- | --- |
| E01 intensity | F01 center followed 0.50000× and 2.00000× at half and twice the source intensity. The scene-linear reference mean at the nominal 1 m source position was 0.155170. |
| E02 distance | Ratios of 0.24751 and 0.10964 at nominal 2 m and 3 m. The face sits 10 mm forward, giving predicted ratios of 0.24749 and 0.10963 from axial distances 0.99, 1.99 and 2.99 m. |
| E03 incidence | The 60° point ratio was 0.51052. The finite-thickness coupon front face intersects the axis at 0.98 m from the light, so cosine times the distance correction predicts 0.51026. The broader area gave 0.52735 and includes off-axis incidence and distance variation. |
| E04 shadow/contact | Lit floor stayed at 0.141399. With shadows on, the core and contact areas were zero and the lateral transition had p05/p95 of 0/0.141399. With shadows off, the sampled floor was uniformly 0.141399. The shadow-on lit-to-core ratio was below the denominator floor. |
| E05 Cornell | Direct floor 0.15155 → 0.24068 and occluded floor 0 → 0.08913. The two neutral near-wall probes both went from neutral 0.07256 to 0.16169 in each RGB channel. The 77-pixel boundary area went from p05/p95 0/0.12388 to 0.08913/0.21301. |
| E06 window | Direct footprint 0.13311 → 0.22224. Beside the footprint and under the sill, direct-only observations were zero and the environment intervention raised both to 0.08913. The 336-pixel footprint and 276-pixel outside area corroborate those point observations. |
| E07 material | The dark center-sphere preset gave 0.20941× at the direct center point. Direct glossy raised the center point to 1.16462 scene-linear while the wider highlight area averaged 0.11607. Four of 2,496 area pixels saturated in the display. Metal center increased from 0.04881 to 0.08453 when adding the environment at fixed material. Both reference spheres stayed stable when only the central material changed. |
| E08 throughput | All six supported aperture settings produced accepted standard Ground Glass frames. The stage analysis is below. |
| E09 and E10 public baselines | Both live free-mode routes produced matched-seed Observer and Raw Ground Glass evidence. Surface-specific results are below. |
| E11 backend | WebGL2 and Three.js r187 on Chromium ANGLE SwiftShader. A comparable native run was not available in the measured setup. |
| E12 repeatability | Three draws in each of three freshly launched processes for the F01 direct fixture and both direct-only/environment configurations of F03 and F04. F06 f/11 and f/22 were confirmed in three fresh launches. Details below. |

E05 and E06 add a deterministic 16 × 8 linear equirectangular input with neutral RGB 0.25, Three.js PMREM and environment intensity 1. Matched runs hold geometry, materials, source, placement, projection, shadow map and output pipeline fixed. The intervention illuminates occluded surfaces because this environment input has no room-occlusion transport. The open viewing face and the finite biased shadow map remain limitations. Zero on the sampled direct-only probes establishes a below-floor observation in those regions, not a universal statement about leakage. Neutral near-wall RGB is a useful control for a future colored interreflection test.

F01's point covers 8 pixels at 480 × 360 and 48 at 960 × 720. Its wider area scales from 432 to 1,728 pixels with a scene-linear mean shift of about 0.00000145. The separate F02 shadow-edge area scales from 170 to 680 pixels and shifts about 0.0000208 in the float mean. These are resolution-sensitivity observations. The same-resolution comparisons carry matched bounds, valid coverage, explicit stages, full distributions, both run IDs and the changed properties.

## Ground Glass aperture response

The standard path renders the neutral plane into a byte scene-color target, builds the CoC and gather signal, composites the near/far contribution, and applies relative illuminance, spatial natural illumination and film coverage in the composite shader. The standard final-target blit copies RGB into the canvas. The development-HDR path instead uses RGBA16F color targets and explicitly applies display exposure, Reinhard and sRGB in its blit. [RTT implementation](../../../src/render/GroundGlassRTT.tsx) · [Composite shader](../../../src/render/groundGlassDofShaderSources.ts)

| Aperture | Gain ratio vs f/11 | Standard display-linear center mean |
| --- | ---: | ---: |
| f/5.6 | 3.858418 | 0.29928790 |
| f/8 | 1.890625 | 0.06636488 |
| f/11 | 1.000000 | 0.02022314 |
| f/16 | 0.472656 | 0.00604883 |
| f/22 | 0.250000 | 0.00301336 |
| f/32 | 0.118164 | 0.00149572 |

At f/22 versus f/11, the mean stored sRGB code ratio was exactly 0.25 in the captures. Decoding the displayed codes gives 0.149005 of the f/11 luminance, near 0.75 stops below the scalar gain prediction. Applying the gain to the baseline code then quantizing and decoding predicts 0.00303527, within 0.00002192 of the measurement. The same simplified calculation differs by as much as 0.00126 at f/5.6. The neutral-plane result establishes how presentation and 8-bit code values account for most of the apparent discrepancy. The exact division of the residual among ordinary source/gather storage, filtering and composite quantization remains open.

The matched development-HDR readback gave f/22:f/11 ratios of `1, 1, 0.25` at the scene, far gather and composite. Doubling HDR display exposure left all twelve sampled RGB triplets unchanged and increased measured display luminance by 0.10138. The display sweep and HDR controls answer different parts of the question. They support keeping standard PNG luminance out of a linear aperture or GI comparison.

## RQ2 scope

Start with same-backend RGBA32F comparisons in F03 and F04. Pair the direct-only and neutral-environment controls with each new method under the same geometry, camera, light, material and render settings. Use the Cornell neutral floor near the colored walls for differential RGB and the window/sill pair for transported illumination. Use additive effects at the black floor and retain paired predictions and negative controls. Any future instrumented Ground Glass or public-scene experiment that requires relative radiance needs matched intermediate acquisition on that path. An environment lift, brighter display or material highlight alone cannot establish scene-dependent bounce illumination.

## Public-route baselines

Both pairs used the public High preset, seed 20261210 and the default optical controls. The filesystem and renderer identities are in the evidence archive. Observer backing buffers were 1028 × 820, with 514 × 411 PNGs. Ground Glass had a 1028 × 822 internal target and a 514 × 412 PNG. Both captures used browser DPR 1, with the app scaling the drawing buffers.

| Scene and represented-world state | Observer display-linear means | Raw Ground Glass display-linear means |
| --- | --- | --- |
| Table Tilt, schema 1, 4600 mm/f/11 | Tabletop 0.15093, floor 0.15234 | Tabletop 0.01876, wall 0.01812 |
| Interior Corner, schema 2, 8000 mm/f/5.6 | Side wall 0.22366, floor 0.08782 | Cabinet 0.03125, bright wall 0.97873 |

Table Tilt uses the `table-tilt-studio-daylight` teaching profile and has no registered world light or environment. Interior Corner adds its warm local world point light at (420, −90, 8300) mm, intensity 5, decay 2 and 7500 mm range, plus the standard teaching rig with scene-specific placement. Its Observer reported no world environment. The Interior Corner bright-wall ROI reached an input-channel saturation fraction of 1.00 in the Ground Glass PNG. Use the cabinet and non-saturated regions for display regression comparisons that need room for changes. Separate lighting effects on either public route would require an independent intervention.

## Performance and confirmation

Headless Chromium 149, Three.js r187, Darwin arm64 and ANGLE Vulkan SwiftShader software WebGL2. These measurements characterize this run under one serial worker. The near-zero CPU times are limited by the browser timer resolution. The much higher readback measurements include draining submitted work, plus pixel transfer. They cannot establish GPU frame time. Resource counts are tracked render objects and workload counters.

| Scope | Measurement | Sample size and reported result |
| --- | --- | --- |
| F01 | CPU submission, then queued RGBA8 readback | 30 per launch. Session p50 0.0 ms, p95 0.1 ms. Separate readback 56.5–62.5 ms. |
| F03 direct-only | CPU submission, then queued RGBA8 readback | 30 per launch. Session p50 0.1 ms, p95 0.3–0.4 ms. Separate readback 426.8–509.5 ms. Typical recorded draw 40 calls and 480 triangles. |
| F04 direct-only | CPU submission, then queued RGBA8 readback | 30 per launch. Session p50 0.1 ms, p95 0.1–0.2 ms. Separate readback 181.6–229.1 ms. Typical recorded draw 16 calls and 192 triangles. |
| F03/F04 environment | CPU submission after the environment was initialized | 30 per configuration per launch. F03 p50/p95 0.1/0.2 ms. F04 p50/p95 0.0/0.1 ms. Separate readbacks 506.3–642.2 and 242.7–348.2 ms. |
| F06 | Callback cadence and control-to-completed-blit latency | 30 intervals per launch. Cadence p50 101.0–128.0 ms and p95 120.5–160.3 ms. 10 changed-aperture completions gave p50/p95 113.6/166.4 ms. |
| Table Tilt | Whole-page animation-frame cadence | 30 intervals, p50/p95 512.6/564.6 ms. Separate canvas screenshots about 10.7 and 10.2 s. |
| Interior Corner | Whole-page animation-frame cadence | 30 intervals, p50/p95 439.9/509.5 ms. Separate canvas screenshots about 10.1 and 9.7 s. |

F06 used a 500 × 400 logical viewport, 638 × 510 internal target and 750 × 600 captured backing buffer, with six calls, twelve triangles, two tracked geometries and eleven textures in the RTT diagnostic sample. Within each aperture sweep the resource generation stayed fixed. Table Tilt and Interior Corner reported 349 and 158 RTT calls and 143/52 and 70/33 geometries/textures respectively. These counters are scoped to the RTT diagnostics and do not include the Observer. For isolated fixture disposal, the RQ1-A and RQ1-B tests check fixture-owned geometry, material and shadow disposal. RQ1-A also checks an in-document F06 remount. WebGL caches may retain shared allocations after the fixture resources are disposed.

The timed fixture batches used an explicit warm draw and 30 submissions without reads. Public frame-callback probes ran before screenshot capture. F06 latency used the first matching completed display blit after the public fixture aperture event, before PNG export. Initialization, browser composition latency and individual GPU passes were outside the qualified timing scope.

All 468 fixture repeat comparisons and eight f/11 or f/22 display confirmations had zero measured mean-luminance drift, with zero fixture RGB mean drift and no excluded ROI samples. Each independently launched browser reused the same backend. Distinct frame and renderer identities, a fresh process per session and repeats in both environment conditions preserve the boundaries of this result. The archived p50/p95 spread illustrates why timing variation uses different criteria from image-signal variation.

## Evidence and source

The suite passed all five research browser tests and the existing two RQ1-A browser tests at clean acquisition commit `a54257f10e43fc373bc1b6c73fbef18d702d437b`, tree `5c77a2244208761fccb9292946ada15d93636f9e`. The archive holds 148 unique v2 run records, 660 ROI records, linked directed comparisons and 85 run-specific PNG references verified against the retained Playwright HTML attachments. The archive records numeric data and references. The local Playwright report holds the corresponding image bytes. Use the [reproduction command](README.md) to regenerate reviewable images from the acquisition source. [Archive](chromium-webgl2-records.json.gz) · [SHA-256](SHA256SUMS)

The reviewed browser-source verifier accepted this acquisition commit and both reviewed prerequisite commits. The feature diff contains research tests and documentation. The source-profile pins, ordinary validation and historical qualification machinery retain their reviewed inputs. No historical run is used as RQ1-B current-source evidence.

### Offline verification of the original observations

The [offline procedure](README.md#verify-the-retained-archive-offline) verified compressed SHA-256 `3bf98f20f64d5f0205a30ac8ccee156b08c1a7a8049ef50042acb7a68bf1d7e9`, the acquisition commit and tree above, all 148 unique runs, 660 ROI records, and 643 directed comparisons. E01–E12 are represented. E11 records software WebGL2, unsupported GPU timer queries and unverified native WebGPU. The F03/F04 controls and E08 sweep and HDR stage ratios agree with the results above.

Of the 468 fixture repeat rows, 52 compare a run to itself, 104 compare different draws in the reference session, and 312 compare draws across sessions. Of eight Ground Glass repeat rows, two are self-references and six are between-session confirmations. The largest absolute luminance and mean RGB differences in these repeats were zero.

The committed package verifies all 85 run-specific PNG references and contains no PNG bytes. In a separate strict check of the original local HTML report, 85 of 85 attachments passed digest, dimension and PNG decoding checks. The report deduplicates them into 36 distinct PNG files. None were missing or mismatched. A checkout without that report can reproduce the numerical and reference results only. These are checks of the existing acquisition. No historical measurement was relabelled.
