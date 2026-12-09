# Controlled lighting fixtures

Run from the repository root with:

```sh
npm run render-quality:rq1a:verify
```

The [catalog](../../../src/tests/render-quality/lighting/fixtures.ts) is the replay source. [The builder](../../../src/tests/render-quality/lighting/scene.ts) records positions, dimensions, orthographic eye/target/span and patch locations in Three.js world units, where one unit is one metre. All isolated renders use a 480 × 360 framebuffer, DPR 1, sRGB output, disabled tone mapping, fixed background, PCF shadows where specified, no antialiasing and no animation. Standard materials are neutral, matte dielectrics unless overridden; F01 uses Lambert material. World-space patch centres are projected through the fixture camera into stable normalized top-left ROIs. These boxes remain specific to the declared camera and 4:3 frame.

| Fixture ID | Setup and presets | ROIs and interpretation |
| --- | --- | --- |
| `direct-illumination-calibration` | Neutral 1.4 m coupon facing a white, inverse-square point light with no distance cutoff. Baseline distance 1 m, optional 2 m and 3 m, half intensity and 60° incidence presets. | Centre coupon approximates constant incidence and distance. Finite size and 8-bit quantization bound analytic comparison. |
| `occlusion-contact-shadows` | Matte 4 m floor, a grounded block and sphere with 6 cm clearance. Explicit directional key with shadow-on and shadow-off presets. | Lit ground, block shadow, and front contact edge. Shadow-map bias and resolution affect edge evidence. |
| `cornell-box` | 4 × 4 × 2.5 m neutral room, red/green walls, two neutral blocks, point light under ceiling and open viewing face. | Direct floor, strongly occluded floor, contact and paired near-wall neutral samples. The light ray to the occluded ROI crosses the tall block below its top. A zero or nearly zero signal is expected there with direct-only lighting. No visible emitter, calibrated reference match or bounce measurement. |
| `window-lit-interior` | Neutral 4 × 4 × 2.5 m room with open viewing face and a framed rear window. Directional source travels forward and down through the opening. | Window projection on the floor, adjacent floor outside the window projection, and floor under the sill shadow. The latter two are future bounce candidates. |
| `material-response` | Three identical 0.45 m radius spheres under a frontal directional light. Only the middle sphere changes across base-colour, roughness and metal presets. | Middle test patch plus two matched control patches. Environment-dependent metal reflections require a future environment comparison. |
| `photographic-throughput` | A 5000 mm neutral Lambert plane at the canonical Architecture Rise focus depth, viewed through actual WebGL Ground Glass using the neutral 150 mm camera preset. The built-in teaching and world lights stay fixed. Apertures come from shipped camera constants. | Central 6% × 6% in a 5:4 processed Raw-orientation canvas, away from edges. Uses a centre measurement to limit depth, coverage and falloff confounders. Raw Debug is disabled. |

F01–F05 require Chromium WebGL2 through the internal fixture surface. F06 requires the development-only Ground Glass subject override and exercises the existing scene render, physical presentation and blit. It inherits the Architecture Rise lighting and does not establish a controlled Observer-to-Ground-Glass radiometric correspondence. The screenshot clips to the actual canvas and excludes surrounding controls. Retained baseline and intervention renders produce run-specific PNG and v2 JSON Playwright attachments. The JSON embeds complete ROI records. The browser test validates repeated teardown of owned resources in one document and quarantines diagnostic readback from the normal application path.

## Validation and retention

Run the dedicated command after changing fixture code, acquisition, manifest validation or the smoke spec. Affected validation recognizes those paths and requires the dedicated spec. Use `npm run ci:local:affected -- --base origin/main --with-e2e` to run and verify the research spec alongside the selected CPU tests. Documentation-only and synthetic-test-only changes select the focused unit contract. This research config is separate from ordinary application E2E discovery.

For a self-contained report with Playwright attachment bodies and a separate directory for failure traces, invoke:

```sh
PLAYWRIGHT_JSON_OUTPUT_FILE=/tmp/rq1a-report.json npm run render-quality:rq1a:verify --   --reporter=list,json --output=/tmp/rq1a-playwright
```

The smoke retains five raster baselines, four raster interventions and two aperture captures. It uses transient repeat renders and readiness polls to assert behaviour; those samples are not retained as independent acquisitions.
