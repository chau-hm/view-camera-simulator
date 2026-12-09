# Interior Corner · Phase E

## Review status

- Overall Phase E `SEEDED_MODERNIST_MIGRATION_READY_FOR_HUMAN_REVIEW`
- Identity and compatibility `V3_IDENTITY_AND_COMPATIBILITY_PASS`
- Capture integrity `DREAM_LOOP_CAPTURV3_IDENTITY_AND_COMPATIBILITY_PASS_PASS`
- Planning and placement `MODERNIST_V3_PLAN_PASS`
- Curatorial appearance `CURATORIAL_DIFFERENTIATION_READY_FOR_HUMAN_REVIEW`
- D.0 `HISTORICAL_SOURCE_COMPATIBILITY_BLOCKED`

The reviewed Phase D.3 composition remains the authored teaching arrangement. The approved 1448 × 1086 image, *Warm Modernist Gallery Living Room.png*, authenticated at SHA‑256 `00dc6d77b99ac1e47411e8e365890f7a675d77b71c1f7487fb6857f1445e4069`. This phase develops reproducible curatorial variations inside that room for human review.

| Evidence source | Revision |
| --- | --- |
| Reviewed draft at start | `0bdcff92210f6ab8d93d5fe2e355cf03a0ba27e9` |
| Accepted D.3 appearance | `191db70512583d9515bc31b1d6946b50e5b11a72` |
| Integrated main | `99f17a7e267a35be0d044086c5618606855f449a` |
| Corrected structural test | `b90bda9a` |
| Official capture identity qualification | `99effa8c98065cc5ea73f512097d2ac16bea09d7` |
| Selected mounted appearance | `185643e58aacabc38d79943050a4defc46df409b` |

At publication, remote main advanced to `e582eb023498b9bdc4b9cf396d1a2f572cdd2774`. Its release-script and release-test changes are disjoint from Phase E. A clean merge-tree check passed, and all 85 historical checks passed on the exact new base. [Release-evidence retry fix #424](https://github.com/chau-hm/view-camera-simulator/pull/424)

## Opportunity map and selected profiles

The 514 px ordinary Observer view gives the table and lounge the clearest silhouettes. Rear props read chiefly as a vertical focal point, a group, or clear space, with more material detail in Ground Glass and inspection views. The table and credenza are high opportunities for shape, grouping and density. The daybed and rug are bounded opportunities for textile accents, open seating and a coherent palette. The room envelope, light, four prints, camera, window, garden and furniture positions form the fixed teaching and context geometry. Small garden objects and cosmetic frame details contribute too few pixels to justify variation.

| Profile and first reachable seed | Rear display | Table and lounge |
| --- | --- | --- |
| Ceramic Collector · 0 | A cluster of vessels with contrasting shoulders and an open end | Broad shallow basin on a clear tabletop |
| Art & Design Bibliophile · 1 | Three staggered book stacks | Two reading stacks and one wool cushion |
| Eclectic Collector · 4 | Low, separated groups with an open middle | Branching spray in a vessel with two low companions and a cushion |
| Modernist Collector · 6 | A balanced mix of ceramic, books and bowl | Compact vessel and books, with open seating |
| Nordic Modernism · 11 | Two restrained widely spaced ceramics | Empty table, olive textile family and two cushions |
| Sculpture Collector · 38 | One pierced bronze form on a plinth surrounded by space | A small low dish and a darker open daybed |

The selected profiles retain the D.3 light, caster classifications, room finishes at both teaching and rear walls, artwork UVs, and opaque table construction. The generated palettes affect the cabinet, tabletop, upholstery, rug and collection objects. The D.2 artwork streams retain their four original digests. [Ordinary Observer](observer-profiles.jpg) · [Raw Ground Glass](ground-glass-profiles.jpg) · [Regional inspection](regional-details.jpg)

## Structural gate and Dream Loop

The neutral blockouts ran through the actual registered Observer and Ground Glass at 1440 × 1000, DPR 1, Standard, with the same pose and controls. The independent critic recognized five arrangements by silhouette and occupancy. The original Eclectic arrangement repeated the Modernist tabletop and Sculpture rear loop. One structural correction replaced that loop with a low rear group and made an airy branching tabletop silhouette. The revised physical layout cleared support checks and the critic retained it after looking at two seeds. [Initial neutral structures](structural-observer.jpg) · [Corrected Eclectic](structural-eclectic.jpg)

One guarded appearance round detailed all six. The integration baseline was `9ae2638c83c44e8382e9c5b3c6196ad72abbfa98`. The guard passed for the factory, scene-local accents and the exactly allowlisted collection implementation. The round introduced vessel rims and interiors, covers and page blocks, wool bodies and piping, a pierced sculpture on a plinth, and a branch spray. The critic used a fresh context at the structural gate and inherited session settings. The model and effort identifiers were unavailable.

The blind mounted review found visible differences in dominant object family, occupancy, hierarchy and negative space. The paired seed review saw the strongest secondary changes in Ceramic. Bibliophile changes its books and low group distribution. Eclectic holds its branching silhouette and varies its smaller details. The critic selected this round for human review. At ordinary size the compact-vessel and Eclectic rugs sit close to the walnut value, the branches are small, and fine book details remain below useful panel resolution. The near print keeps the D.3 crop at Reset. [Within-profile comparison](within-profile.jpg)

## Identity, planning and safety

The existing `(sceneId, seed, schemaVersion)` identity now recognizes V3. Interior Corner advertises it only when the development review flag is active. Explicit V3 creates the Modernist semantic plan. Explicit V1/V2 and legacy seed-only links keep their historical meanings. Free Practice still starts on V2. The existing Lesson Observe path selects the authored arrangement. A production V3 request visibly reports an unsupported schema and exposes neither an active seed nor a replay action.

The renderer-neutral planner selects a profile through the existing deterministic substreams, then resolves region occupancy and each object's support, dimensions, orientation, finish and stack. Each consumer constructs its own resources from the same plan. Support dimensions come from the same credenza, quilt and oval table geometry used by rendering. The usable oval stays inside the planar lathe face. Anchor fallback is bounded and deterministic.

Across 4,098 seeds, every placement signature was distinct within its profile. The test checked 19,734 placements, with 328 safe fallbacks (1.66%) and zero invalid plans. A further 200,000 full-range seed samples also produced zero invalid placements. Three plan serialization SHA-256 locks cover seed 0, 284719 and 4294967295. The independently resolved registered subjects match transforms, mesh attributes, maps and materials. Owned geometry, texture and material objects are independent and dispose once. Transformed vertices and downward rays confirm actual support heights, and the mounted V3 subjects retain first hits on the teaching artwork in both consumers across Reset, Rise and both Swing signs. An inserted blocker becomes the first hit.

## Capture identity

The official capture harness distinguishes the requested identity, route resolution, preview flag and the appearance actually mounted in the registered subject. It verifies rendered content inside the tagged root and the applicable daylight and profile witnesses. Canonical capture enters the public Lesson Observe route. Seeded capture requires a complete explicit identity. On `99effa8c`, canonical, V3 seed 0 and historical V1 seed 1 each passed the main capture and a real deliberately wrong V2 negative control. The authored clean and teaching Observer PNGs matched the selected D.3 evidence byte for byte. The official case on `808ab6e8` captured the detailed Ceramic seed 0 in both consumers and rejected the deliberately wrong mounted V2 identity within the same case. [Capture provenance](capture-index.json)

```sh
VITE_INTERIOR_CORNER_BLOCKOUT=true npm run dream-loop:capture -- --pilot interior-corner
VITE_INTERIOR_CORNER_BLOCKOUT=true npm run dream-loop:capture -- --pilot interior-corner --seed 0 --schema 3
```

## Mounted validation

Every retained historical PNG matched its D.3 counterpart with the preview flag on and off. All seven comparable D.3 lesson PNGs match byte for byte, including the correct and opposite Swing, Focus Distribution, f/11 completion and restart. Additional public checks exercised both Ground Glass orientations, 5800 and 10400 mm focus, and the 4× Focus Loupe. [Lesson captures](canonical-lesson.jpg) · [Image hashes](capture-index.json)

Two targeted Playwright cases passed. They exercise V3 seed 0 and the maximum unsigned seed, copy and replay, reload, V1 → V3 → V2, Back and Forward, all nine focus/aperture states, ten regenerations, and a genuine catalog scene exit and return. The restored sparse scene returned to the same mesh and renderer resource counts. Movement, focus, aperture, orbit, overlays, Upright and renderer resource identity persisted. The existing all-scenes SPA test passed. A fresh tab replayed the copied deployment-subpath URL with its hash and repeated query values intact.

The review used an ordinary 1440 × 1000 Standard viewport at DPR 1. The profile sheets use the default Observer pose and native panel pixels, with overlays off. The Ground Glass comparison uses accepted Raw frames with the physical aperture at f/5.6. Regional inspection uses mounted Observer camera poses recorded in the capture index. The sheets only arrange and, for inspection views, scale screenshots.

## Software timing and capacity

At Standard, all measured cases used a 1440 × 1000 viewport at DPR 1, a 655 × 524 internal and gather resolution, RTT DPR 1.5, Raw, f/5.6 and 8000 mm focus. Observer overlays matched. The presentation key owns the only observed 1024 × 1024 shadow map. Every measured subject owns one non-shadow-casting preview daylight.

| Identity | Meshes | Triangles | Materials | Textures | Est. MiB | Warm build ms | Page cadence ms | Film query ms | First frame s | Plan µs | Regenerate s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| D.3 authored | 206 | 43,516 | 42 | 36 | 14.22 | 17.8 | 213.7 | 166.3 | 11.35 | — | — |
| sculpture · 38 | 164 | 36,332 | 35 | 32 | 13.96 | 15.2 | 218.9 | 174.3 | 8.20 | 8.8 | 3.31 |
| bibliophile · 1 | 239 | 42,648 | 39 | 32 | 13.63 | 17.4 | 221.9 | 169.2 | 8.14 | 23.4 | 3.30 |
| eclectic · 5 | 193 | 45,484 | 42 | 33 | 13.97 | 17.1 | 224.4 | 178.5 | 8.16 | 24.1 | 3.14 |
| ceramic · 0 | 166 | 42,356 | 34 | 32 | 13.96 | 15.6 | 226.7 | 175.2 | 7.85 | 18.0 | 3.28 |

Sculpture is the sparsest measured profile. Bibliophile has the largest visible mesh count in the comparison and Eclectic seed 5 the highest triangle count and texture count among the measured V3 cases. The timings reflect this local workload and include timing noise and cold-start variability.

The timings describe Chromium WebGL2 with SwiftShader. First acceptance includes navigation and renderer startup. Warm construction has 15 samples and frame cadence has 30 samples per measured identity. Resource estimates cover texture payloads and mipmaps. [Runtime and validation records](runtime-validation.json)

## Production and D.0

Both exact-source production builds produced byte-identical file manifests. Neither contains the preview artwork byte streams or V3 planner. Both mounted the historical canonical, V1, explicit V2, legacy seed-only and V2 default cases with zero subject-owned preview lights. Both reported an unsupported schema for explicit V3.

The four historical producer objects authenticated. Exact main passed 85/85 across the six focused historical suites. The draft passed 84/85, with the existing A2 exact-current-tree assertion at `groundGlassA2ReviewFix.test.ts:38`. Mirror Shift's pinned source checks passed. [Historical source diagnosis](../phase-d1/preflight.md)

## Checks and reproduction

The final stable affected run at `141be832` passed CSS, ESLint and TypeScript. Its conservative full Vitest fallback passed 5,262 tests and failed the known A2 check. The resulting affected status is **FAIL**. The two browser files selected by ownership were exercised directly through the official capture and SPA scene-switching commands. The M7V policy integrity check passed, with 280 standard discoveries and all 75 historical skip identities. The later browser test-only re-entry change passed ESLint, typecheck and the final targeted browser command.

```sh
npm run ci:local:affected -- --base origin/main --workers 4
VITE_INTERIOR_CORNER_BLOCKOUT=true npm run test:e2e -- --config=playwright.scene-variation.config.ts --workers=1 interior-corner-modernist-preview.spec.ts
npm run evidence:check:m7v
npm run build
VITE_INTERIOR_CORNER_BLOCKOUT=true npm run build
```

Native WebGPU, native GPU timing, release qualification, and the full extended browser matrix remain outside this development review. The existing PR remains the review surface.
