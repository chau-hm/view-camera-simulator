# Phase D.6 spatial blockout: gate not passed

The reviewed PR source was `5ddc362a4ed3fb034e528dbf21e138b261aac328`; its visual/runtime source was `689c0a4def8294540a3296b6b40a98d83f14035a`. The approved Architectural Drafting Studio target remains `TARGET_STYLE_ONLY`, SHA-256 `476bca64b64bf15511becbc49176847a49ab46f3c35b87451b319d04f04988b9`. Earlier Phase C and D evidence, including the eight reviewed seeds, is retained in the [previous review-fix](../review-fix/README.md).

## Diagnosis and blockout

At the fixed default Observer, the board and table occupy most of the frame. The east-wall furniture is largely outside it. The visible opportunities are the upper rear wall and window-side bench; lower rear areas are obscured by the board. A projection-based estimate put the existing window-bench centres around x=396–474 px and rear panels around x=207–261 px in the 514 × 411 capture; projection alone does not establish visibility or clearance. The physical camera and west-directed key-light paths, the central station, room shell and public navigation remained protected.

Three bounded blockout attempts explored a low Contemporary model display, a tall Traditional plan archive, an open Workshop stock rack and a broad School critique wall. The final attempt also replaced the common window arrangement with two School desks and a real circulation gap, a separate Workshop cart and a third Traditional flat-file pedestal. Guided had an authored blockout, but its simplified rear furniture did not demonstrate preservation of the previously accepted Guided richness. This was a design diagnostic, not a production-ready redesign.

The blockouts used a temporary build-time `VITE_D6_NEUTRAL_BLOCKOUT=1` flag to apply a common Guided material palette to major scene surfaces; some existing small props and drawings retained their original materials. The flag was not a public control and is not present in the selected source. The four Free captures used seeds 0 (School), 1 (Workshop), 2 (Contemporary) and 9 (Traditional); the target board and room were unchanged. [Capture index](capture-index.json) records actual source, camera poses, Standard quality, RTT DPR 1.5, 655 × 524 internal/gather resolution and capacity. The elevated images look predominantly down at the table; they do not establish a comprehensive elevated room inspection. Guided used the public aperture-task route; its compound optical settings were not independently recorded by this blockout capture script.

| Profile / seed | Initial neutral | Revised neutral | Final neutral | Final alternate | Final expanded | Final teaching | Ground Glass |
| --- | --- | --- | --- | --- | --- | --- | --- |
| School / 0 | [initial](initial-0-default.jpg) | [revised](revised-0-default.jpg) | [final](final-0-default.jpg) | [alternate](final-0-alternate.jpg) | [expanded](final-0-expanded.jpg) | [teaching](final-0-teaching.jpg) | [compound](final-0-glass.jpg) |
| Workshop / 1 | [initial](initial-1-default.jpg) | [revised](revised-1-default.jpg) | [final](final-1-default.jpg) | [alternate](final-1-alternate.jpg) | [expanded](final-1-expanded.jpg) | [teaching](final-1-teaching.jpg) | [compound](final-1-glass.jpg) |
| Contemporary / 2 | [initial](initial-2-default.jpg) | [revised](revised-2-default.jpg) | [final](final-2-default.jpg) | [alternate](final-2-alternate.jpg) | [expanded](final-2-expanded.jpg) | [teaching](final-2-teaching.jpg) | [compound](final-2-glass.jpg) |
| Traditional / 9 | [initial](initial-9-default.jpg) | [revised](revised-9-default.jpg) | [final](final-9-default.jpg) | [alternate](final-9-alternate.jpg) | [expanded](final-9-expanded.jpg) | [teaching](final-9-teaching.jpg) | [compound](final-9-glass.jpg) |

Guided blockout: [default](final-guided-default.jpg), [alternate](final-guided-alternate.jpg), [expanded](final-guided-expanded.jpg), [teaching](final-guided-teaching.jpg), [elevated](final-guided-elevated.jpg) and [Ground Glass](final-guided-glass.jpg).

## Independent blockout gate

Two independent critics rated the first common-neutral set **LIMITED**: School and Workshop both resembled open frames, the Contemporary feature was weak, and the fixed foreground concealed much of the peripheral furniture. The second blockout made the School board broader and the Contemporary masses taller. A further blind critic still rated it **LIMITED**, since window-side furniture and circulation were much the same.

The final blind critic classified all four examples, but rated Contemporary low confidence and School low-to-moderate. Workshop's open rack and Traditional's drawer mass were stronger signals. Contemporary and Workshop still shared much of the same workbench role; School's board and split stations did not establish a clear collaborative room at normal size. The critic identified partial occlusion, crowded rear work areas and an unresolved-looking Contemporary blockout. It did **not** pass the spatial gate. Correct classification by elimination is not a perceptual acceptance pass.

## Selected source and remaining decision

The authorized cycle stops at the gate; no detailed construction was undertaken. The tentative spatial planner and neutral blockout renderer have been reverted through normal commits to restore the previously reviewed, production-safe code and tests exactly. Consequently **semantic plan consolidation was not delivered**; the original planner still omits some renderer-local composition decisions. No temporary diagnostic flag or placeholder furniture ships. The selected result retains the previous Guided arrangement, profile palettes, support fixes, seed semantics, registered resources and lighting/optical behavior. There is no new selected visual candidate to compare across all eight seeds; the previous eight-seed evidence remains the correct record.

The final blockout's focused 13-test planner sweep covered 512 seeds plus boundary values with zero fallbacks. Mounted optical and key-path checks passed on the blockouts, but the new workstation support suite and a selected-candidate Ground Glass/lifecycle qualification were not completed because the visual gate failed. Those experimental tests do not establish the production scene's new spatial composition, which was not shipped. A fresh matched Standard repeatability run compares the reviewed and restored runtime below; it does not measure the discarded blockout geometry.

**Classification:** `SPATIAL_BLOCKOUT_LIMITED`, `PROFILE_DISTINCTIVENESS_LIMITED`, `SEMANTIC_COMPOSITION_NEEDS_REVIEW`, `CANONICAL_COMPOSITION_PASS` (previous narrow assessment retained), `MOUNTED_SUPPORT_PASS` and `OPTICAL_CONTRACT_PASS` for the unchanged previously verified source, `MATCHED_PERFORMANCE_PASS` for the unchanged runtime under the conditions below, `PHASE_D_NEEDS_REVIEW`, `AWAITING_HUMAN_REVIEW`.

A human can accept the existing variation quality, authorize relaxing a specific presentation constraint such as the fixed Observer composition or central foreground silhouette, or defer further visual work. The present evidence does not establish which relaxation, if any, would succeed.

## Matched repeatability check

A = reviewed `5ddc362a4ed3fb034e528dbf21e138b261aac328`, C = restored `02b6b48dbb28d66068481dfa55a57d91ce91832f`; the only A-to-C tree differences are evidence documents and images. Twelve serial samples on Chromium 149.0.7827.55 / SwiftShader WebGL2 asserted the actual Standard quality, RTT DPR 1.5, internal/gather resolution 655 × 524, gather scale 1, 32 samples, 1440 × 1000 viewport, camera/optics, and renderer overlay state. Guided and Free were matched within their own pairs, not compared against each other. Each sample recorded a 60-frame rolling window. [Full per-sample diagnostics](matched-performance.json).

| State | A p50 / p95 ms | C p50 / p95 ms | A and C resources |
| --- | --- | --- | --- |
| Guided, repetitions 1 and 2 | 179.9 / 194.3; 193.9 / 204.9 | 188.2 / 197.0; 189.2 / 197.9 | 189 renderable meshes, 10,740 triangles, 82 materials, 22 textures |
| Free seed 0, repetitions 1 and 2 | 191.3 / 196.7; 184.6 / 191.6 | 191.6 / 211.3; 190.7 / 209.0 | 208 renderable meshes, 11,104 triangles, 85 materials, 22 textures |

Ground Glass CPU-submit p50/p95 ranged 0.6–0.8/0.8–0.9 ms; GPU timing and draw calls were unavailable. The highest-resource representative selected profile by renderable meshes was seed 1: 210 meshes and 10,670 triangles, measured twice at 183.0 ms p50 (p95 194.0/191.2 ms). The seed-0 p95 was higher in the restored runs despite identical application source; the samples do not establish its cause. There is no new geometry regression to attribute to a code change. These software-renderer measurements do not qualify native GPU performance, and steady-state submission is not a measurement of regeneration latency.
