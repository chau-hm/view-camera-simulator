# RQ1-B baseline acquisition

RQ1-B measures the existing WebGL fixture and public-view pipelines. It qualifies a relative research baseline for scene-dependent GI experiments under controlled conditions. RQ1-A defines the experiment and measurement contracts. [RQ1-A experiment matrix](../rq1a/baseline-experiment-matrix.md)

## Reproduce

From a clean checkout with Chromium installed, run the research suite with one worker. A separate web server port prevents evidence from an already-running worktree.

```sh
PLAYWRIGHT_WEB_SERVER_PORT=4298 PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/rq1b \
  npm exec playwright test -- --config=playwright.rq3a.config.ts --project=chromium \
  --workers=1 --retries=0 --reporter=list,html --output=test-results/rq1b \
  src/tests/render-quality/e2e/rq1b-lighting.spec.ts
PLAYWRIGHT_WEB_SERVER_PORT=4299 npm run render-quality:rq1a:verify -- --output=test-results/rq1a
```

The report contains attempted-run manifests, canvas PNGs and five linked data sets in the per-test output directories. The canvas PNGs use the existing v2 manifest SHA-256 checks. Numeric records carry full ROI statistics for the RGBA32F fixture attachment and explicit pixel bounds, target storage, resource generation and accepted frame IDs for RGBA16F Ground Glass samples. In the v2 format, a numeric-only run marks visual evidence as `not-captured`. Its companion display observation has its own run ID and PNG digest. Raster PNGs are independently decoded in the browser and checked against direct RGBA8 readback of the same draw.

## Comparison protocol

- Use the published fixture, camera, light, material and presentation settings. Declare the changing control at the property level. The comparison checks source, device, renderer, dimensions, surface, physical controls, provenance and ROI bounds.
- Keep the domain and stage fixed. Use relative scene-linear stats for isolated fixture light-response measurements. Use browser PNG statistics only for display comparisons. Report saturation in the display input and the threshold fraction for float values as distinct quantities.
- Use the existing point probes for analytic checks near the specified patch. Use the area ROIs for distributions, highlights, and lit/occluded comparisons. A grid of first-hit witnesses checks geometric coverage at the four corners, edge centres and centre. The test also witnesses the F01 coupon point itself. Report opaque coverage, excluded samples and p05/p95. Treat neighbouring pixels as spatial coverage from one draw.
- Normalize pixel correspondence within one surface. The explicit 960 × 720 captures perturb raster sampling with the 1024² shadow map held fixed. Report these as separate sensitivity checks. The public Observer and Ground Glass use distinct, independently placed regions at a fixed seed and camera state.
- Guard ratios with an absolute denominator floor of 0.00031, approximately one 8-bit sRGB code step near black. Use additive effects when the ratio is unavailable. The within-backend repeatability limits are 0.00031 in display-linear RGB/luminance and 0.00001 in fixture float RGB/luminance. The latter allows small raster arithmetic error while still resolving every reported lighting intervention. The first Chromium launch establishes the reference. Launches two and three independently confirm it.
- Retain 30 CPU submission samples per timed fixture batch after a warm draw, before synchronous readback. Time readback separately. Intervals from requestAnimationFrame describe whole-page callback cadence. The F06 aperture-change timer starts in the control handler and ends at the first accepted completed WebGL2 blit, before PNG export. Renderer counters measure tracked objects and draw work.

The browser suite is deliberately separate from normal E2E selection. It can run without changing validation commands, route classification, release qualification, or production behaviour.

[Qualification results](results.md) · [Machine-readable observations](chromium-webgl2-records.json.gz) · [SHA-256](SHA256SUMS)
