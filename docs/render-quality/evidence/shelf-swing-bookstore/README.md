# Shelf Swing Gallery Bookstore

Review evidence for [PR #393](https://github.com/chau-hm/view-camera-simulator/pull/393). The approved concept is the image titled *Modern Art Bookshop Depth Study*, with SHA-256 `049d4ad2fec8428eabd7c887c49f0352326c57e891a38bd92a1f601a151133a1`. The comparison sheet labels the approved concept separately from live captures. Its viewpoint is a design reference.

- [Original, rejected, approved, and final Observer views](observer-comparison.jpg)
- [Oblique room, book details, and Ground Glass](architecture-and-optics.jpg)
- [Six deterministic Free Mode compositions](seeded-compositions.jpg)

## Camera and source

The matched Observer pair uses the Guided Shelf Swing route, the existing camera and orbit target, 1440 × 1000 at DPR 1, and Standard-quality Chromium WebGL2. The original pre-refinement renderer was `5015b7d2`. The rejected PR renderer was `3e2e50cc`. The new render uses `c060101e`. The apparatus settings and optical geometry match across the three renderers. The later scene-local daylight pass changes the illumination of the new room, with the fixed-light view retained on the second sheet. Expanded architectural and shelf close-ups use the public Observer orbit and zoom controls.

## What to inspect

The seven-bay library is one powder-coated steel and pale-board assembly. The chart fronts retain the canonical plane and the near, middle and far probes. A gallery wall, mullioned storefront, gallery track and two low tables define the surrounding room. The wall belongs to the same registered subject in Observer and Ground Glass. All titles and cover graphics are original procedural art, packed into one shared atlas per subject instance.

The traditional V1/V2 prop plans still occupy their original shelf regions. The appearance layer uses an independent namespaced layout stream to vary counts, stacks, face-out covers, pottery, archive boxes and shelf density. The six cases share the same camera conditions.

The oblique image is the clearest view of the bookstore layout, windows and aisle. The default face-on view prioritizes the three focus targets. Frosted glazing, sharper shadows, and regularly spaced stock help distinguish this interactive simulation from the richer concept. Visual acceptance remains with the user and reviewer.

## Capacity

| Matched clean Observer | Original | Rejected cabinet revision | Gallery bookstore |
| --- | ---: | ---: | ---: |
| Renderable meshes | 192 | 201 | 293 |
| Effective triangles | 1,746 | 13,092 | 50,428 |

| Guided photographic solution, high quality, headless Chromium | Rejected cabinet revision | Gallery bookstore |
| --- | ---: | ---: |
| Unique subject geometries / materials / textures | 195 / 98 / 7 | 245 / 109 / 15 |
| Ground Glass renderer geometries / textures | 196 / 18 | 246 / 23 |
| Ground Glass draw calls per sampled frame | 262 | 396 |
| Frame cadence median, 60 samples | 400.6 ms | 518.8 ms |
| Ground Glass CPU-submit median | 0.6 ms | 0.8 ms |

The richer showroom takes longer in this headless run. CPU-submit observations and frame cadence are separate from hardware GPU timings. The frame cadence is for the running simulator. Observer-only and native hardware GPU timings were unavailable.

V1 seed 0 produced a pixel-identical Observer replay after the five intervening captures. In a single browser document, navigating Shelf Swing → Interior Corner → Shelf Swing restored the measured Shelf Swing RTT subject and renderer inventory to 246 geometries and 23 textures.
