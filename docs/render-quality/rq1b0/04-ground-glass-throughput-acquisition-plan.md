# F06 and E08 throughput acquisition

The inherited F06 fixture uses the neutral in-focus Lambert plane, Architecture Rise camera and its inherited world and teaching lighting. The pilot changes aperture through its existing select. Standard quality, Raw orientation, fixed camera and no Raw Debug apply. The PNG is serialized from the backing buffer immediately after an accepted completion, each time with a distinct request and frame ID. The relative gain remains a scalar runtime diagnostic for the selected aperture.

| Boundary | Available evidence | Remaining E08 acquisition work |
| --- | --- | --- |
| Represented-world light and teaching rig | Fixture and inherited profile identity, fixed for the pair. | Verify same rendered source samples with matched state before assigning a downstream cause. |
| Scene pass and source target | The RTT renders offscreen scene color and depth. A gated borrowed `scene` target exists. | Verify default-target attachment type, range, transfer, channel order and matching projected witness with known inputs. |
| CoC and near/far gather | Borrowed CoC and gather targets in existing gated probe. CoC encodes footprint and classification. | Check pixel/depth identity and matched source, far and near RGB when investigating redistribution. CoC is not an RGB measurement. |
| Composite | Source, far and near blend before multiplicative aperture gain, spatial natural illumination and coverage. Gated composite target provides an observation after combined operations. | Isolate a known constant patch and account for masks and coverage. Direct per-term RGB measurements are unavailable in this pilot. |
| Relative gain | The existing heuristic gives a unitless reported scene-presentation factor. | Compare the same matched pixel before and after the combined effects. |
| Output transform and display encoding | Standard copy shader samples finalRT. DEV HDR explicitly applies exposure, Reinhard and sRGB. Browser PNG decodes into Canvas2D sRGB for this measurement. | Measure known linear controls and code correspondence separately for the default byte path. Any DEV half-float observation needs its own acquisition proof. |
| Final canvas | A completed WebGL2 backing-buffer PNG with manifest ROI and exact hash. | Preserve completion and coordinate identities when joining to an internal probe. Compare actual RGB codes and decoded values, including quantization intervals. |

[RTT draws and completion](../../../src/render/GroundGlassRTT.tsx) · [Illuminance heuristic](../../../src/core/optics/groundGlassIlluminance.ts) · [F06 harness](../../../src/tests/render-quality/lighting/harness.tsx)

The accepted RQ1-A CSS-scale capture had 720 identical pixels per central ROI, RGB byte codes (39,39,38) at f/11 and (10,10,9) at f/22. Those codes are compatible with a quarter-scale byte response plus rounding, and their sRGB-decoded luminance ratio is about 0.149005. The older observations bind source `2a56ef0537613dff4e0a6ee0e72b46d715ea4730` and run IDs `bf3faab5-ab01-4484-9245-f4cc77021c83` / `4233df5e-873b-4e04-916a-cbd6c0b9b4cd`. This is a hypothesis about stage correspondence and a falsifiable reason to compare code-domain controls. No internal transfer or optical cause follows from the byte observations.

## Pilot observation

| Setting | Completed frame | Backing and RTT size | Opaque centre RGB codes | Display-linear luminance | Relative illuminance gain |
| --- | --- | --- | --- | ---: | ---: |
| f/11 | `_r_0_:frame:9` | 750 × 600 / 638 × 510 | (39,39,38) × 1,620 | 0.020223137 | 0.966538913 |
| f/22 | `_r_0_:frame:21` | 750 × 600 / 638 × 510 | (10,10,9) × 1,620 | 0.003013355 | 0.241634728 |

Same renderer and resource generation 1. The distinct request IDs are recorded with the PNGs. The display ratio is **0.149005**, or **−2.7466 stops**. The internal relative multiplier ratio and ideal fixed-condition reference are both **0.25**. Half-code perturbations of the actual RGB values under the sRGB decode give a display ratio sensitivity interval of approximately [0.13835, 0.16017]. This interval accounts for output-code quantization under a nearest-code model only. It does not estimate an internal signal or decompose the stage effects. The new backing-size observation reproduces the parent CSS-scale centre codes. [Attempt-local evidence](chromium-webgl2-playwright.json.gz).

**Smallest useful acquisition slice:** a separate, test-owned F06 pair at f/11 and f/22, plus a known linear level and orientation witness. Record source/near/far/composite/default canvas against accepted request, resource and completion IDs with independently mapped pixel centres. Require simple negative controls for wrong-frame and wrong-transfer reports, as well as exact artifact and format identities. Reuse gated, synchronous borrowed target access where its path matches the candidate. The HDR-only probe alone cannot qualify the standard byte path. A bounded default-path seam would require separate authorization. Preserve renderer behaviour, aperture math, DOF and output transforms throughout.
