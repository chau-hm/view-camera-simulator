# RQ1-B.0 baseline acquisition readiness

**Integration status.** Awaiting parent integration and independent review. The temporary deployment freeze has ended.

E01–E04 can proceed as controlled WebGL2 display baselines. E07 can proceed as a direct-only display material comparison with area and reference ROIs. E12 has a bounded same-host result. F06 has a display and gain witness for E08, whose causal interpretation requires acquisition qualification. The experiment IDs remain those of the [parent matrix](../rq1a/baseline-experiment-matrix.md).

| ID | State | Signal, controls and remaining work |
| --- | --- | --- |
| E01 | READY_FOR_DISPLAY_BASELINE | F01 baseline vs half-intensity, local coupon point and optional paired area. Lock distance/incidence, material, framing and output. Verify scene-linear acquisition before claiming proportional source response. |
| E02 | READY_FOR_DISPLAY_BASELINE | F01 at 1/2/3 m with fixed intensity/incidence and centre ROI. Finite area and distance to the face affect interpretation. Inverse-square is a scene-linear comparison, conditional on the same pre-display qualification. |
| E03 | READY_FOR_DISPLAY_BASELINE | F01 0°/60° with pivot, light and camera pinned, centre ROI and coverage. Cosine response requires verified linear samples with finite-patch error bounded. |
| E04 | READY_FOR_DISPLAY_BASELINE | F02 shadow enablement with identical view, geometry and light. Use separate lit floor, shadow core and contact ROIs. Keep 1024² shadow map, bias and filtering fixed. Report an absolute delta and shadow/lit if the lit denominator is resolved. A zero shadow denominator precludes a finite lit/shadow ratio. |
| E05 | NEEDS_CONTROLLED_INTERVENTION | F03 direct gradient and neutral shadow references are available. To test environment response, hold direct source and geometry fixed, bind environment identity/intensity and compare neutral and near-wall RGB with controls. Geometry-dependent bounce requires separately isolated evidence. |
| E06 | NEEDS_CONTROLLED_INTERVENTION | F04 window and outside-footprint ROIs support a display baseline. Hold window, view and direction fixed. A controlled environment intervention needs paired direct and occluded measurements and shadow-leakage controls. |
| E07 | READY_WITH_LIMITATIONS | F05 compare glossy/metal at fixed light/view/shape with two unchanged reference areas. Highlight quantiles describe their declared ROI and quantization. Environment-dependent response requires known IBL and an independently controlled comparison. |
| E08 | NEEDS_ACQUISITION_QUALIFICATION | F06 has matched display and scalar gain witnesses. Attribute the stage difference only after qualifying linear controls, formats, coordinate mapping and same-frame source/gather/composite/display joins. [Plan](04-ground-glass-throughput-acquisition-plan.md) |
| E09 | DEFERRED | Formal Table Tilt integration needs an approved public revision, public free route and exact variant seed, initial camera, overlays, quality, and separate Observer/RTT manifests. |
| E10 | DEFERRED | Formal Interior Corner integration needs an approved public revision independent of open #418, pinned seed and camera, and separate surface captures with local lighting provenance. |
| E11 | NEEDS_ACQUISITION_QUALIFICATION | Require actual backend identity, common stage/encoding, target and sampling correspondence, and matched configuration. Native execution remains optional. Independently qualify CPU/GPU timing for cost comparisons. |
| E12 | READY_WITH_LIMITATIONS | The null pilot uses repeated draws in three separate Chromium processes on one machine. Reuse its sample policy and plan an independent repeat set before setting cross-session tolerance. [Results](03-repeatability-pilot.md) |

**Recommended next research slice:** the F06 standard-stage correspondence check in the E08 plan. A single pair and known-input control address a measured discrepancy without requiring a general capture tool or a GI intervention. E01–E04 can meanwhile use the existing display path if their conclusions stay in that domain.

## Integration history

The original pilot branched from RQ1-A at `2a56ef0537613dff4e0a6ee0e72b46d715ea4730`. Its clean producer and retained archive stay pinned to their original identities. The local Affected run at `ffa38eeb` had 5,235 passing tests and 24 historical source-profile failures on the original stack. Those failures did not recur in the [hosted integration run](https://github.com/chau-hm/view-camera-simulator/actions/runs/48341684347) at synthetic merge `20109e5d8193a37caf9560e0b17e23c78efc8c21`, which passed all 5,268 tests.

The [review correction](06-f06-acquisition-provenance-review-fix.md) incorporates the open [RQ1-A parent](https://github.com/chau-hm/view-camera-simulator/pull/422) at `08111f742359f6b81a08df762929cd88151b950d`. The PR targets that branch. Parent acceptance and [QSP1](https://github.com/chau-hm/view-camera-simulator/pull/423) remain independent requirements. The pilot supplies laboratory observations only. See the [PR handoff](https://github.com/chau-hm/view-camera-simulator/pull/425) for current integration checks.
