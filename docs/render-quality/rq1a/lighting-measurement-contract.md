# Lighting measurement contract

[Measurement types and helpers](../../../src/tests/render-quality/lighting/measurement.ts) and the [versioned run contract](../../../src/tests/render-quality/lighting/manifest.ts) live with internal research code.

| Contribution | Meaning |
| --- | --- |
| Direct | Represented-world source to surface, including its direct shadow. |
| Environment | Illumination or specular response from an environment representation. |
| Indirect | Geometry-dependent reflected or scattered illumination. AO describes occlusion. |
| Teaching | Visibility assistance identified by an authored teaching/presentation contract. |
| Optical throughput | Brightness adjustment associated with the photographic path. |
| Display transform | Renderer exposure, tone mapping, output encoding, and display processing. |
| Material response | Surface parameters and view-dependent response under the incident light. |

Contribution labels can coexist and carry explicit isolated, composite, uncertain or unavailable separation. Increases in teaching fill or ambient intensity supply no evidence of bounce.

## Domains and acquisition

Display-referred measurements carry encoded sRGB or display-linear sRGB values and relative-display units. The latter may result from decoding a processed image. Scene-linear relative measurements require a verified signal before presentation, linear-sRGB encoding, and relative-scene units. The calibrated domain reserves a physical unit and a calibration reference. RQ1-A leaves calibrated acquisition unsupported and the statistic helper only accepts the two relative domains. Each measured result records surface, image orientation, stage, acquisition, transforms and limitations.

ROIs use normalized top-left image coordinates, with left and top included and right and bottom excluded. Pixel centres determine inclusion. Bounds outside the image and geometrically empty or pixel-empty rectangles fail. The resolved effective bounds remain in top-origin coordinates even when the supplied buffer begins at the bottom. Raw and Upright designate presentation orientation. Reversing stored rows only normalizes origin. A surface, orientation or subject mismatch fails. A normalized box across two different image stages requires an independently justified correspondence, even if the boxes use identical numbers.

## Statistics and reference models

RGB and luminance statistics use linear sRGB after decoding where required. Encoded values at or below 0.04045 divide by 12.92; the remaining use the standard power of 2.4. Relative luminance weights are 0.2126, 0.7152 and 0.0722. Results include opaque valid count, excluded count, per-channel means, arithmetic mean luminance, range, median and p05/p95 via linear interpolation of sorted samples at index `(n − 1)p`. Non-finite, negative, nonopaque and out-of-range display pixels are excluded. An empty valid set is unavailable. Display-channel saturation counts valid pixels with any input channel at 1. A custom threshold counts input channels at or above it, one vote per pixel. Neither definition establishes HDR target clipping. Scene-linear components may exceed one.

Lit-to-shadow arithmetic requires already matched luminance inputs. Invalid, negative, non-finite or denominator-at-or-below-floor inputs yield null. The default floor is 1e-9 relative units and is a numerical guard. RQ1-B must separately establish the meaningful instrument floor. Preserve matching subject/ROI correspondence, stage, domain, encoding, transforms and settings, except for the named experimental variable. Report opaque counts and thresholds with comparison results.

- Ideal inverse square uses `(referenceDistance / distance)²` for positive distances in the same unit and a suitable point source at a fixed incidence. Relative values at ×1, ×2 and ×3 distance are 1, 1/4 and 1/9.
- Ideal diffuse incidence uses `max(0, cos(theta))` with theta in degrees between surface normal and vector toward the source, in [0, 180]. Use centre samples or account for varying geometry across the ROI.
- Ideal aperture throughput uses `(referenceFNumber / fNumber)²`. An exact factor of √2 in f-number gives half the throughput. Compute rounded labels from the actual values. These references hold under fixed transmission, magnification and bellows extension. The production illuminance heuristic, natural falloff, blur and display conversion may change the observed ratio.

## Run evidence v2

The v2 manifest embeds the complete statistics and provenance for each measured ROI. The payload is small, and embedding it gives readers one record per exact source, fixture, preset, camera, renderer and acquisition. The older v1 smoke manifests exported scalar results and remain historical evidence. The v2 reader rejects v1 rather than interpreting its old results as complete. There are no in-tree persisted v1 consumers.

Within a run, the uniqueness key is the pair of ROI ID and metric ID, with an absent ROI for capability results. Each declared region requires one `roi-statistics` record. `SUPPORTED` includes coverage and all statistics and can report zero. `UNAVAILABLE` records the resolved region and zero valid samples. `REJECTED` records an acquisition error with a reason, including cases where bounds cannot resolve. `UNSUPPORTED` and `NOT_VERIFIED` are separate capability statuses. Each acquired ROI has independent provenance. RGB means use the same linear-sRGB space identified by `luminanceSpace`; `provenance.encoding` describes input channels, which also define the threshold comparison.

`validateRun` checks the typed contract. `parseRun` reloads JSON and checks that contract's evidence invariants. It is a reader for tool-produced v2 evidence. `validateRunArtifacts` separately checks the supplied attachment set, including the declared MIME type, PNG signature and digest. For a report, find the Playwright result attempt containing `rq1a-<runId>-manifest` and resolve the exact `artifacts[].attachment` name in that same attempt. Decode inline report attachment bodies from base64. If a report uses attachment paths, supply the bytes read from those paths. Run IDs distinguish captures even if fixture/preset identity repeats. The SHA-256 of each captured canvas verifies the exact bytes and detects swaps. Future comparisons must still justify aligned stages, ROIs, encodings and controlled conditions.
