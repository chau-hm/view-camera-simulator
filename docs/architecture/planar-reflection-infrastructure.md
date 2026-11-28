# Planar reflection infrastructure

Mirror Shift teaches the difference between translating the camera rig and shifting the front standard. A future planar capture must follow both the lens viewpoint and the film framing. The contracts below support an ideal, one-sided planar mirror with a rectangular aperture. The active Observer shows the physical room and mirror. Ground Glass also mounts explicit virtual props, a camera proxy and a reflected floor, with the shadow map assigned to that virtual geometry.

```text
Canonical camera and scene state → deriveOpticsState → lens, film, focus and coverage
                                                  └→ configured Ground Glass camera
Observer controls → active Observer camera                      │
                              │                                 │
                              └────────→ derived reflected view ←┘
                                                  ↑
                                       mirror plane and aperture
                                                  │
                future reflected capture → physical source position Q
                                          → apparent position R(Q)
                                          → Ground Glass physical CoC
```

The Architecture Rise decision records three different scopes. PR M established the independent radiance and apparent-position interface, including synthetic CoC and unclamped radiance proofs. PR P retained a test-only WebGL fixture that uses a pane mask, captures real source positions, reflects them into apparent positions and compares GPU CoC with the physical CPU evaluator. Its pane reprojects into the capture using the reflected view-projection matrix. The earlier experimental renderer implementations were removed. PR U deferred production integration for Architecture Rise based on mapping, normal-scale image value, resource cost and backend evidence. The fixture stays independent of this API and remains a bounded reference. [Architecture Rise decision](../LOCAL_REFLECTION_TECHNIQUE_DECISION.md) · [PR P reference](../LOCAL_REFLECTION_TECHNIQUE_DECISION.md#pr-p--planar-focus-correct-reference)

## Geometry and projection

Canonical scene and optics positions are expressed in millimetres (+X lateral, +Y up, +Z toward the subject at neutral). Three.js uses metres, with camera-local +X right, +Y up and −Z forward. For a neutral Ground Glass camera looking along world +Z with +Y up, its camera-local right points along world −X. Ground Glass derives its source pose from the physical lens and film. `configureGroundGlassCamera` projects the film corners through the lens into an object-side window, then configures the off-axis matrix from that window. The physical film stays behind the lens. The Focus Loupe selects a sub-frustum of the same configured view. [Ground Glass coordinate contract](GROUND_GLASS_COORDINATE_CONTRACT.md)

| API | Contract |
| --- | --- |
| [`createPlanarReflection`](../../src/core/math/planarReflection.ts) | Accepts a plane point in mm and a finite non-zero normal. Returns a normalized plane, point and direction transforms, the affine translation in mm and orientation parity `−1`. Mirror Shift's existing point helper delegates here. |
| [`deriveReflectedProjectionView`](../../src/core/optics/reflectedProjection.ts) | Accepts a rigid direct view, a projection-plane origin and four labelled corners in world mm, and the reflection. Returns transformed geometry and the proper raster-basis correction. |
| [`derivePlanarReflectionCamera`](../../src/render/planarReflectionCamera.ts) | CPU reference adapter for a Three.js perspective camera with current rigid world and perspective matrices. Returns an independent, detached camera and the reflected geometry. The window in this adapter is the configured near plane in direct image order, including any off-axis shift or crop. |

With normalized normal `n` and plane point `p0`, define `H = I − 2nnᵀ`. Directions transform by `H`. Points transform by `R(p) = H p + 2n(n·p0)`. The linear transform is an orthogonal involution with determinant `−1`. Flipping the normal gives the same point and direction transforms. The reflected origin, basis and corners are derived data. Canonical lens, film, movements, finite-focus calibration and coverage continue to feed the direct view, teaching geometry and task evaluation.

For valid direct axes `right = forward × up`, reflecting all three reverses parity. The raster camera keeps the reflected forward and up and uses `−R(right)` to encode a proper rotation. Let `Sx = diag(−1, 1, 1, 1)` in homogeneous coordinates. The raster view of a physical point is `Sx` times its virtual counterpart's direct-view coordinates, and the adapter sets the raster projection to `Sx P Sx`, using the direct camera's configured projection `P`. This gives

```text
project(reflectedRasterCamera, Q) = (−x, y, z)
project(directCamera, R(Q))       = ( x, y, z)
```

For standard perspective extents the reflected raster's near-plane range is `[−right, −left]`, with the vertical extents and near/far clip unchanged. This preserves the shifted lens-to-film rays and inspection crop without reconstructing a camera from focal length or aspect. The raster has ordinary winding and positive projection scales. When addressing the reflected capture from direct source UV, apply `uRaster = 1 − uSource` once, leaving V unchanged. Projecting a mirror hit directly with the reflected camera already gives raster UV. After resolving the contribution into the direct source grid, apply the existing Raw or Upright display logic, including Raw's existing 180° sample transform.

The adapter accepts finite, conventional WebGL perspective matrices and a proper orthonormal world pose. Three.js uses column-vector transforms and stores matrices column-major. Near/far NDC Z are `−1` and `+1`. Orthographic and oblique projection, scaled or sheared camera poses, reversed depth and WebGPU clip conventions require separate adapters or validation. The adapter's configured matrix is authoritative. Calling `updateProjectionMatrix()` would regenerate it from camera properties.

## Aperture and source clipping

[`tracePlanarReflection`](../../src/core/math/planarReflection.ts) accepts the oriented reflection plane, a coplanar rectangle in world mm, a viewpoint `C` and a physical source point `Q`. The rectangle is specified by center, in-plane right direction and half-extents. Up is `n × right`. The normal points into the reflective half-space. Mirror Shift stores its legacy geometric plane with a +Z normal. A future producer serving the current room side must orient the plane toward −Z.

The viewpoint and source must both satisfy `n·(p − p0) > 1e−6 mm`. Trace the ray from `C` toward `R(Q)` and accept an intersection strictly between those points. Directions with `|n·rayDir| ≤ 1e−9` are treated as parallel. The rectangle includes edges and corners within `1e−6 mm`. Invalid aperture definitions throw and invalid paths return null. The result carries both `mirrorIntersectionMm` and `apparentPositionMm`.

The renderer source clip equation is `n·x − distance`, with `distance = n·p0`. For Three.js clipping, use `new Plane(normal, −distance * WORLD_SCALE)` to keep the positive half-space in renderer metres. A future renderer must handle near-plane bias and reject the mirror receiver in the capture as appropriate. The aperture test describes an ideal optical path. Primary-view visibility needs its own depth-tested mirror mask, and the reflected capture needs ordinary source occlusion. The clip equation leaves backend-specific implementation to the consumer.

## Apparent position and integration

Direct depth describes direct visibility, including the mirror surface when visible. Reflected depth belongs to the reflected capture. With standard WebGL depth in `[0, 1]`, compute reflected raster NDC Z as `2 × depth − 1`, then use the exact capture’s inverse projection and camera world matrix to reconstruct physical `Q` in metres. Alternatively capture `Q` directly as in PR P. For valid radiance, reflect `Q` into `R(Q)`, convert as needed for the destination and use that apparent position for focus. The primary mirror intersection and a raw reflected depth value serve different purposes from this apparent position.

Ground Glass can supply matching radiance and RGBA apparent metre positions to `GroundGlassRadianceContribution`. Use alpha ≥ 0.5 for valid positions and zero radiance for invalid samples. Its optional gather-visibility depth remains contribution-local. The retained `bindGroundGlassDofStateToApparentWorldPositionCocMaterial` uses the same physical focus semantics as `computePhysicalBlurFootprint`. At Mirror Shift's verified 120 mm, 6,000 mm focus, f/11 preset, the 4,200 mm mirror maps the physical marker at 2,400 mm to 6,000 mm and the stool at 3,100 mm to 5,300 mm. The marker is in focus and the stool has a distinct CoC. Evaluating either at 4,200 mm discards the reflected subject depth. [Contribution interface](../../src/render/groundGlassRadianceContribution.ts) · [Shader binding](../../src/render/groundGlassShaderBindings.ts) · [Physical blur evaluator](../../src/core/optics/computePhysicalBlurFootprint.ts)

- **PR B Observer** derives each reflected view from the active camera in `SceneRenderer`. Its renderer owns the reflected capture, physical scene layer selection, aperture masking, primary occlusion and appearance compositing. [Observer entry point](../../src/render/SceneRenderer.tsx)
- **PR B Ground Glass** derives from the final configured lens-centered camera in `GroundGlassRTT`, after selecting the clip range and inspection crop. Its renderer owns the source capture, apparent-position resolve, independent contribution focus and shared film/display composite. Observer and Ground Glass each own and dispose their own resources. [Ground Glass entry point](../../src/render/GroundGlassRTT.tsx)
- **PR B validation** covers supported runtime backends, clipping and winding, visible occluders, translated and shifted rays, Raw/Upright and crop behavior, focus, and fresh content across client-side scene navigation and resource disposal. Verify the existing A/B/C framing and camera-reflection clearance, physical focus, Image Circle and display behavior in their public workflows before replacing the legacy virtual props, floor or camera proxy. Mirror Shift currently uses WebGL. Observer WebGPU is scene-policy gated and Ground Glass WebGPU is restricted to authorized development paths. The CPU adapter provides projection evidence for the ordinary WebGL convention.
- **PR C** owns room and reflected background enclosure, camera appearance, frame and prop geometry, materials and lights. Keep the reflective plane and aperture separate from decorative mesh bounds, and ensure the refined physical scene contains the sources expected to appear in the mirror. Rough, curved, recursive and mixed transmissive reflections are outside this ideal-mirror contract.

The independent unit references exercise oblique and translated mirrors, affine parity, finite aperture and clipping, actual Three.js projection and unprojection, asymmetry under rig translation and Front Shift, inspection cropping, and virtual-position CoC against a mirror-surface-depth control. The public Mirror Shift browser regression exercises the existing legacy rendering and lesson.
