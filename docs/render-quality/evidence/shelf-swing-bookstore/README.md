# Shelf Swing Gallery Bookstore refinement

This review compares the bookstore at `239d3e63` with the refined renderer at `8d592085`. The human-approved *Modern Art Bookshop Depth Study* is the locked target, with SHA-256 `049d4ad2fec8428eabd7c887c49f0352326c57e891a38bd92a1f601a151133a1`.

- [Observer framing and matched original pose](observer-comparison.jpg)
- [Shelf curation, publications and browsing furniture](curation-details.jpg)
- [Storefront and fixed-geometry lighting comparison](materials-and-lighting.jpg)
- [Raw, Upright, swing directions and guided completion](architecture-and-optics.jpg)
- [Six seeded curatorial profiles](seeded-compositions.jpg)
- [Capture provenance and seeded replay](capture-index.json)

## Observer and curation

The clean original-pose comparison used the same 1440 × 1000 desktop viewport, DPR 1, Standard Chromium WebGL, public guided entry settings, and old Observer position and target. The refined screenshot restores that pose through the evidence harness. The new default comes from the open end of the aisle and is included separately with clean and teaching overlays. The tablet-landscape sample used 1100 × 800. The view camera model and all three charts remain in the new frame.

Guided has an authored layout of dense and medium book runs, open teaching lanes, and selected sparse displays. Thick monographs, coordinated periodicals, oversize jackets, upright and stacked catalogues, archives, and pottery give each Free Mode profile a different arrangement. The composition streams layer onto the existing V1/V2 prop plans. Object checks use actual transformed geometry before merging for support, bookends, easels, lane clearance, and contact. The same registered subject serves Observer and Ground Glass with separately owned resources.

## Architectural materials and light

The storefront frame exposes a small geometric terrace, with a parapet, architectural silhouettes and shrubs beyond the window. Mineral grain and pale boards give the room and library different finishes. Both browsing tables use the shelf publications' original editorial and roughness atlases. Each atlas is 1024 × 512 RGBA8 with mipmaps. Two maps use approximately 4 MiB of base-level pixels per subject in place of the previous 0.75 MiB editorial atlas. The number of subject textures is unchanged.

The two daylight captures use identical geometry from `dadee51f`, the new Observer pose, Standard quality, the Guided entry state, and the same Ground Glass camera and orientation. The subsequent lighting commit moves the scene-local key toward the storefront, warms it, and lifts the material shadows with neutral fill. The aperture and Ground Glass projection keep their prior behavior. The Observer change is clearer than the modest film brightness change.

## Matched capacity

Both capacity runs use the **old Observer pose**, Guided entry state, 1440 × 1000 at DPR 1, 655 × 524 internal Ground Glass resolution, and Standard headless Chromium. Timing is a 60-sample p50 per capture.

| Metric | Reviewed bookstore | Refined bookstore |
| --- | ---: | ---: |
| Effective subject triangles | 50,428 | 65,186 |
| Renderable subject meshes | 293 | 277 |
| Unique subject geometries / materials / textures | 245 / 109 / 15 | 229 / 110 / 15 |
| Ground Glass draw calls per sampled frame | 397 | 384 |
| Ground Glass renderer geometries / textures | 246 / 23 | 230 / 23 |
| Headless frame cadence | 238.5 ms | 238.0 ms |
| Ground Glass CPU submit | 0.7 ms | 0.7 ms |

Table publication meshes were combined to offset the cost of denser shelves and the exterior. These timings describe the headless simulator. Native GPU performance and Observer-only timing were unmeasured.

## What to review

Start with the distinct Observer views and the six-seed sheet. The teaching overlay still tints the leftmost chart. The new view shows the bookstore in a stylized cutaway, with sharper shadows and simpler exterior forms than the approved target. Check that the richer shelf stock reads well around the focus zones at tablet size. Final visual acceptance remains with the user and reviewer.
