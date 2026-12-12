# Interior Corner Phase B.1/C

[Architectural correction and envelopes](architecture.md) · [Asset anatomy and independent critique](anatomy.md) · [Shadow comparison](shadow-comparison.jpg) · [Anatomy comparison](anatomy-comparison.jpg) · [Construction details](asset-details.jpg) · [Ground Glass and lesson](ground-glass.jpg) · [Capture and validation index](capture-index.json)

Phase B.1 removes the dominant decorative ceiling shadows while retaining the beams and the contact shadows of the furniture. It widens the rear display and brings the lounge forward. Phase C builds the walnut cabinet, rear artwork frame, upholstered daybed, oval table and bound rug, tripod paper lantern, ceramics, books, loop sculpture and sparse stems within those envelopes.

Use `VITE_INTERIOR_CORNER_BLOCKOUT=true npm run dev` and open the existing Interior Corner Guided Lesson to inspect the assembly. The invalid-schema fallback `?sv=0` remains the temporary unlocked canonical inspection route and displays its existing notice. Resolve that dependency before final activation. The production build and numbered seed routes keep the historical subject.

The independently reviewed branch started at `6eb3fb4c1058cd43c43c3578661d442aeb862343`. The [prior hosted CI run](https://github.com/chau-hm/view-camera-simulator/actions/runs/47647320953) finished successfully. Matched captures use reviewed Phase B `acaaaddc48024859e9faa281fdd1471fe51fa7b6`, S1 `d6443d761014a524399ee8137171afbdcc419bae`, the selected B.1 `f0af817eb16d0b38be03444be713949c85df3d02` and the final rendered C source `717d111d9ce554291900f7abcd5057dfb84d8164`. A subsequent test-only commit hardened cleanup of the geometry test fixtures. The original [Phase A/B evidence](../README.md) stays available.

## Qualification

- The canonical optical and teaching contracts were preserved. The mounted lesson exercised Observe, +33 mm Rise, an opposite Swing, +3.6° Swing, 38140 mm Focus, f/11 completion and Reset. Raw and Upright retained their orientation. The actual teaching artwork and existing grazing frame ray hits matched the original scene from the Observer and tested lens states. An inserted blocker remains detectable.
- All ten captured seeded frames were byte-identical to the retained Phase B captures, including all four fixed Observer seeds in each schema and the two representative Ground Glass frames. Same-document seed regeneration advanced the subject generation while retaining the renderer. Back and Forward produced accepted frames for the corresponding identities.
- The separate refined-preview navigation test left the development lesson for Architecture Rise and returned in the same document. Both old canvases detached and the new Ground Glass owner accepted a new frame. Unit evidence verified equivalent independently owned subject resources and one disposal of each owned resource in each graph.
- The production build was made with the review flag explicitly set. It excluded the preview assembly and flag from emitted JavaScript. In mounted Production Preview, canonical Observe used 72 subject meshes in both views and schema-v2 seed 284719 used 76, matching the historical case. Both produced accepted Ground Glass frames.
- Affected Local CI selected CSS, ESLint, typecheck, full Vitest and a production build. All five steps passed, including **5,122 tests in 420 files**. Affected coverage stayed `INCOMPLETE` because of provisional renderer and guard ownership and unmapped evidence paths. Thirteen focused guard and geometry tests passed again after the test-only cleanup follow-up. The first affected attempt found the guard test still required the pre-anatomy allowlist. The test now pins the four exact added module paths, and the scene-local guards passed.
- Native WebGPU and the broad browser matrix were outside the run. Mounted evidence used Chromium WebGL2 with SwiftShader and existing diagnostics. The captures contain the known Three.js Clock and WebGL ReadPixels notices.

Standard comparison images use the public Observer and Ground Glass. The detailed sheet uses five inspection poses of the same mounted Observer camera. The capture index records those separate camera poses along with standard-view source, backend, aperture, state, pixel sizes and image hashes.

## Capacity and performance

Phase B and Phase C were profiled sequentially under matched Chromium WebGL2 software-rendered Reset settings, Standard quality, 1440 × 1000 at DPR 1 and 655 × 524 internal Ground Glass. Construction timing measures 15 warmed factory calls in the browser after three warmups. Page cadence measures 30 `requestAnimationFrame` intervals after a warmup. Ground Glass timing comes from the WebGL timer queries over the same software-rendered workload.

| Metric | Phase B | Phase C |
| --- | ---: | ---: |
| Observer / Ground Glass subject objects | 88 / 87 | 201 / 200 |
| Renderable meshes per subject | 80 | 177 |
| Effective triangles per subject | 1504 | 30232 |
| Unique geometries per subject | 80 | 171 |
| Materials / textures per subject | 13 / 9 | 18 / 15 |
| Observer renderer geometries / textures | 81 / 20 | 171 / 26 |
| Warm subject construction median / p95 | 3.8 / 4.9 ms | 11.7 / 13.9 ms |
| Page frame interval median / p95 | 184.8 / 214.1 ms | 204.5 / 228.5 ms |
| Ground Glass software timer median / samples | 162.2 ms / 42 | 167.7 ms / 40 |

Geometry and submission surface grew with the added anatomy. The warmed subject construction interval increased by about 7.9 ms at the median. Mesh counts indicate pressure on draw submission, while texture counts show additional resources without indicating bytes. CPU submission and texture memory in bytes were unavailable in the measurements. Treat cadence and Ground Glass timing as software comparisons on this run. They provide no hardware GPU or native WebGPU qualification.

## Human review and deferred work

Review the cabinet and upholstery proportions, the spacing of the lounge and the remaining wide cutaway. The cabinet hardware is static, the upholstery joins remain crisp and the branches read best in expanded inspection. The upper-left Reset crop and small far-artwork footprint are inherited.

Phase D covers final upholstery and surfaces, artwork, the lamp's practical light, glass feasibility and the open daylight context. Phase E covers compatibility and seeded support migration. Phase F covers final integration and qualification.
