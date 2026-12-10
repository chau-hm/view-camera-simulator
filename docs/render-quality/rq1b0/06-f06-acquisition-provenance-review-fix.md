# F06 acquisition provenance review correction

The original two completed F06 draws had distinct frame identities. Review found two limits on using that harness in a longer experiment. Browser DPR alone did not describe the backing buffer or RTT allocation. Also, returning to the same aperture could reuse a request ID, and unmounting the child renderer could leave its containing component's generation ID unchanged. There is no evidence of substitution in the original pair.

## Resolution

Each new v2 manifest retains the browser DPR in `resolution.dpr`. A separate observation keyed by run ID records the mounted canvas rectangle, backing dimensions, measured scale on each axis, renderer configuration, actual renderer pixel ratio, and the allocated color target sampled by the scoped runtime callback. The [validator](../../../src/tests/render-quality/lighting/f06Resolution.ts) compares the observations with the decoded PNG, manifest and standard quality sizing rules. Older v2 manifests require no new fields.

All four observations had browser DPR 1, configured and observed renderer DPR 1.5, logical canvas 500 × 400 CSS pixels, and 750 × 600 backing and decoded PNG pixels. Both measured backing scales were 1.5. The allocated RTT was 638 × 510 at Ground Glass scale 0.85. The standard RTT calculation rounded 637.5 to 638 and did not reach either size cap.

## Request and frame ownership

The preset describes the aperture. Each accepted selection or explicit repeat receives a transaction ordinal. A mounted research renderer supplies its own generation UUID and must receive the actual WebGL2 mount callback. The [capture gate](../../../src/tests/render-quality/lighting/f06Identity.ts) checks the accepted request, scene, channel and renderer generation. Each arm names the request and generation. The renderer's resource generation and runtime owner identify the allocation. The renderer's completion ordinal identifies a frame within that generation. A separate UUID identifies each retained run.

With `rttDiagnostics=1`, the standard renderer publishes fresh request-scoped renderer statistics after the canvas blit on sampled frames, followed synchronously by the completion callback. The gate discards copied timestamps and requires a fresh observation for the completion it accepts. The armed allocation, target, renderer DPR, owner and gain must still match. The harness serializes the canvas in that callback and consumes the arm once. Cleanup clears the pending request, arm and capture. The research fixture uses existing production callbacks.

## Observed restoration and remount

Clean producer `b2db773732174686b729686497b9ba0ba5aacac6`. The [supplement](f06-review-fix.json.gz) contains the four v2 manifests, their PNGs, four runtime observations, one lifecycle record, and the names of passing synthetic controls. Its SHA-256 is `3cdc567c197d1c0f35f60b4083247257777bb04ef4c249e81d7885e677fdcd96`. Run the [offline verifier](../../../src/tests/render-quality/lighting/verifyF06Archive.ts) from the repository root with Node 24 and the locked dependencies.

```sh
node_modules/.bin/vite-node --config vitest.config.ts \
  src/tests/render-quality/lighting/verifyF06Archive.ts b2db773732174686b729686497b9ba0ba5aacac6
```

| Step | Renderer | Request ordinal | Completed frame ordinal | Resource generation | Gain | Centre mean display-linear luminance |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Initial f/11 | A | 2 | 10 | 1 | 0.966538913 | 0.020223137 |
| Stopped f/22 | A | 3 | 30 | 1 | 0.241634728 | 0.003013355 |
| Restored f/11 | A | 4 | 50 | 1 | 0.966538913 | 0.020223137 |
| Remounted f/11 | B | 6 | 14 | 1 | 0.966538913 | 0.020223137 |

Renderer A was `8ddcd857-61dc-4a55-bf71-f942faeb4c99`. Renderer B was `467dfb78-a4df-4c26-9df9-66345aed4143`. All three f/11 PNGs were byte-identical. Each ROI contained 1,620 opaque pixels. The stopped-to-initial gain ratio was 0.25 and the display-linear luminance ratio was 0.149005. The comparison held the fixture, lighting, camera geometry, quality, viewport, backend and Raw orientation fixed.

The browser armed a fifth transaction at f/11 and synchronously requested unmount before the next animation frame. The adapter reported confirmed disposal for A, both subject resources emitted disposal, and the original canvas disconnected. The document witness survived remount. B had a new runtime owner and canvas, and had completed a frame without fulfilling the abandoned arm. Its separately armed capture succeeded. This demonstrates the lifecycle boundary for this fixture on Chromium WebGL2/ANGLE SwiftShader on one host.

The [identity controls](../../../src/tests/unit/rq1b0F06Identity.test.ts) exercise the actual gate with synthetic earlier f/11 and earlier-generation completions, wrong observations and resources, failed and duplicate completions, expired arms and stale timestamps. The [resolution controls](../../../src/tests/unit/rq1b0Resolution.test.ts) reject contradictory DPR, backing scale, target, decoded PNG size and sizing policy. These injected cases test rejection behavior. The four observations above are actual rendered frames.

The [original archive](chromium-webgl2-playwright.json.gz) is byte-identical to the accepted pilot, SHA-256 `94e07a78983ad9ed82c770568de6f971538ba4591bbf581ee9d1995a9d99803b`, clean producer `b14fd2d70711c8e5d6e5d9d008103a3eeb6a3709`. E01–E12 readiness classifications are unchanged. This correction supplies the display-side request and allocation evidence needed for the [E08 stage correspondence plan](04-ground-glass-throughput-acquisition-plan.md). It does not determine the cause of the display-domain difference. Descendant [PR #426](https://github.com/chau-hm/view-camera-simulator/pull/426) uses the previous dataset arm. Integrating this correction there requires adapting its arm and matching its stage sample to the exact accepted completion.
