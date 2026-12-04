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

The final blockout's focused 13-test planner sweep covered 512 seeds plus boundary values with zero fallbacks. Mounted optical and key-path checks passed on the blockouts, but the new workstation support suite and a selected-candidate Ground Glass/lifecycle qualification were not completed because the visual gate failed. Those experimental tests do not establish the production scene's new spatial composition, which was not shipped. Historical Phase D.4/D.5 performance remains the applicable comparison; a new geometry-cost claim cannot be drawn for a reverted blockout.

**Classification:** `SPATIAL_BLOCKOUT_LIMITED`, `PROFILE_DISTINCTIVENESS_LIMITED`, `SEMANTIC_COMPOSITION_NEEDS_REVIEW`, `CANONICAL_COMPOSITION_PASS` (previous narrow assessment retained), `MOUNTED_SUPPORT_PASS` and `OPTICAL_CONTRACT_PASS` for the unchanged previously verified source, `MATCHED_PERFORMANCE_NEEDS_REVIEW` for this round (no new matched run yet), `PHASE_D_NEEDS_REVIEW`, `AWAITING_HUMAN_REVIEW`.

A human can accept the existing variation quality, authorize relaxing a specific presentation constraint such as the fixed Observer composition or central foreground silhouette, or defer further visual work. The present evidence does not establish which relaxation, if any, would succeed.
