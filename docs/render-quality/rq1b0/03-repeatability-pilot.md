# E12 null-intervention repeatability

The predeclared null set uses fixed F01 and F02 baseline presets, each rendered three times per session in three isolated headless Chromium processes. Each fixture is constructed and torn down around an explicit draw, with one unretained warm-up before its three draws in that session. Each retained entry uses a fresh draw ordinal and an independent run ID. Readiness polls and repeated reads of the same frame are excluded. The complementary controls, higher-resolution observations and F06 pair are outside the null set.

Chromium 149.0.7827.55, ANGLE Vulkan SwiftShader WebGL2, Three r187, Darwin arm64 host. The raster sessions use 1100 × 850 viewport, 480 × 360 fixture raster, DPR 1, fixed orthographic camera/light/preset, default quality, PCF settings and sRGB output without tone mapping. The browser user-agent's platform token differs from the host because Chromium reported a Windows UA and `navigator.platform` reported MacIntel. The hardware string describes the actual software GL driver on this host.

| Baseline ROI | Session 1, three means | Session 2, three means | Session 3, three means |
| --- | --- | --- | --- |
| F01 coupon point | 0.155926467 ×3 | 0.155926467 ×3 | 0.155926467 ×3 |
| F01 coupon area | 0.154843021 ×3 | 0.154843021 ×3 | 0.154843021 ×3 |
| F02 lit point and lit area | 0.141263295 ×3 each | 0.141263295 ×3 each | 0.141263295 ×3 each |
| F02 shadow point, contact point, shadow area, contact core | 0 ×3 each | 0 ×3 each | 0 ×3 each |
| F02 lateral edge | 0.071312931 ×3 | 0.071312931 ×3 | 0.071312931 ×3 |

For each row the central tendency equals the displayed value. Within- and between-session ranges were zero at the recorded quantization, for all 18 draws. Each preset had a single observed PNG digest across its nine separately rendered observations. No recorded acquire was rejected or excluded in the final run. Earlier scouting rejected cross-surface bounds and was kept out of the null set. There was also a scouting TypeScript narrowing error, corrected before the accepted captures. One prior acquisition helped distinguish the dark contact core from the edge. A prior F06 frame-number reset at aperture change was traced to an unstable fixture-supplied renderer identity object. The final run holds that object stable and requires increasing frame ordinals. These were design observations, not retries within the retained run.

## Practical limits

- A one-code neutral increment from zero in this 8-bit display encoding corresponds to about 0.000303527 after sRGB decoding. Individual-channel luminance contributions depend on the channel weights. The theoretical nearest-code half-bin for measured neutral black is [0, 0.000151763]. It describes possible values at the assumed display quantizer and cannot distinguish weak scene illumination from transform or quantization effects.
- The F01 centre code 110 corresponds to a provisional half-code interval for mean luminance of [0.154422057, 0.157439385]. F02 lit code 105 gives [0.139843272, 0.142691686]. These are sensitivity bands under an assumed nearest-code quantizer, rather than statistical confidence intervals. They preserve per-pixel/channel codes before decoding and aggregation.
- The observed F02 shadow/lit ratio is zero in displayed values with a resolved lit denominator. Its half-code sensitivity upper bound is roughly 0.00109. The inverse lit/shadow ratio is withheld because the denominator interval includes zero. The existing `1e-9` denominator guard remains numerical protection only.
- Measured zero is a supported opaque result. Below-resolution means a change could occupy the same code. Below a meaningful instrument floor means the signal cannot support the intended comparison at this acquisition and noise scale. Missing valid samples are unavailable, invalid or misattributed samples are rejected, an absent capability is unsupported, and a present capability lacking proof is unverified. None of these labels implies a scene-linear value.

The provisional instrument-noise observation is **no variation at the retained display code resolution on this stack**. No general acceptance tolerance follows. A subsequent tolerance needs a separately identified repeat set, a specified effect size and matching acquisition/domain. CPU/GPU timings and formal cross-device conclusions are outside this result.

## Evidence and replay

[Compressed Playwright pilot report](chromium-webgl2-playwright.json.gz) contains the two pilot specs' original attempt and attachment bodies. The export restricts config to Playwright version/workers/metadata and omits the parent spec, local server configuration and environment variables. The 27 v2 manifest JSON attachments and 27 corresponding PNGs are unchanged. The browser reloaded and validated the serialized manifests using the existing parser and attachment resolver. Offline checks independently verified unique run IDs, exact clean source, PNG signature and digest, dimensions, all 123 ROI counts, saturation counts and decoded luminance means.

Capture source `b14fd2d70711c8e5d6e5d9d008103a3eeb6a3709`, with `sourceDirty: false` for every run. Archive SHA-256 `94e07a78983ad9ed82c770568de6f971538ba4591bbf581ee9d1995a9d99803b`. Re-run at the capture source using Node 24 and the locked dependencies:

```sh
PLAYWRIGHT_WEB_SERVER_PORT=4289 PLAYWRIGHT_JSON_OUTPUT_FILE=/tmp/rq1b0-playwright.json \
  npm exec -- playwright test --config=playwright.rq3a.config.ts --project=chromium \
  --workers=1 --retries=0 rq1b0-lighting.spec.ts --reporter=list,json
```

Resolve `rq1a-<runId>-manifest` and the named `artifacts[].attachment` only within the same Playwright result. The prefix is inherited from v2. The manifest declares the stage, coverage, and SHA-256 of the inline PNG.
