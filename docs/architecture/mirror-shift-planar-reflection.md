# Mirror Shift planar reflection

Mirror Shift uses its physical room, mirror aperture, props, lighting, and canonical View Camera for reflected radiance. The accepted reflection math derives a raster camera for each rendering surface from that surface's current projection and world pose. Mirror Shift's canonical lens, film, Image Circle, movements, teaching geometry, and task evaluation remain authoritative. [Planar reflection infrastructure](planar-reflection-infrastructure.md)

## Rendering and ownership

```text
Physical room and canonical camera assembly
 ├─ Observer R3F scene and active Orbit camera
 │   └─ Observer-owned WebGL color/depth capture → finite mirror receiver
 └─ Ground Glass offscreen scene and configured optical camera
     └─ Ground Glass-owned WebGL color/depth capture → finite mirror receiver
         └─ primary color + visibility depth → apparent-position CoC → gather → display
```

Observer and Ground Glass mount separate instances of the physical subject and camera assembly. Each capture shares the lights, materials and shadow casters of its own scene. It hides the receiving aperture and unrelated renderables while capturing. Teaching overlays outside the physical roots are excluded. The Image Circle inside the camera assembly has an explicit teaching tag and is also excluded. Ground Glass keeps its physical Conceptual View Camera hidden in the direct pass and shows it only for reflection. Its pose, front standard, rear standard, bellows and support use the same canonical assembly as Observer.

The rectangular receiver comes from the scene factory. It participates as an opaque physical surface in the primary depth test. Its actual geometry bounds the reflection, so the frame and other nearer geometry occlude it normally. The capture clips sources to the room side of the mirror using the normalized `−Z` plane. Backside views use the nonreflective receiver. The receiver is excluded from its own capture.

Each owner has its own detached camera, render target, depth attachment and receiver material. Target storage is reused until the capture dimensions change. The capture restores visibility, clipping, target and clear state even on failure. The WebGL production route uses the existing backend policy.

## Coordinate and focus contract

The reflection camera reuses the configured perspective projection, including Front Shift and any Ground Glass inspection crop. The raster camera has a proper rotation. Its asymmetric projection is `Sx P Sx`. The receiver projects its world position into the reflected raster and therefore samples that UV directly. Ground Glass CoC indexes the same reflection texture from the primary source grid with one horizontal inversion. Raw and Upright transforms still occur at the display boundary.

Ground Glass uses one resolved opaque radiance field. The primary scene's opaque receiver marks its visible pixels in scene-color alpha while the actual depth buffer still holds primary visibility. Only those marked pixels sample the reflected depth. The CoC shader reconstructs physical source position using the exact capture inverse projection and world matrices, applies the PR A affine world reflection, and evaluates the existing physical footprint function at the apparent virtual position. Empty capture depth contributes neutral CoC. The final blit makes the display opaque. Ordinary scenes keep their direct-depth CoC path.

### Aperture gather depth

The primary pass keeps the physical mirror, frame, and foreground depths in its hardware depth attachment. The CoC pass uses the apparent world position of each reflected sample and the existing physical footprint evaluator.

The reflected view-space point is `Sx V R(Q)` and the reflected projection is `Sx P Sx`. Their product is `Sx P V R(Q)`, so clip Z and W, and therefore standard WebGL window depth, equal the direct-camera values for the apparent virtual point. The gather can use the existing capture depth at `(1 − u, v)` with the original camera's clip range. This equivalence includes off-axis projection and the inspection crop. CoC still reconstructs the apparent world position for the physical evaluator.

| Center and tap | Depth selection and visibility |
| --- | --- |
| Direct and direct | Compare their primary depths with the ordinary near/far weighting rules. |
| Reflected and reflected | Compare their apparent window depths with the same near/far weighting rules, using the two-code far tolerance at the capture's 24-bit depth precision. |
| Mixed in either direction | Compare their primary depths. A tap behind the primary center is excluded. A closer tap can still contribute across the boundary if the existing CoC, footprint, and depth rules admit it. |

Mirror Shift resolves gather taps at source texel centers. The radiance, binary aperture alpha tag, primary depth, and CoC agree on that texel. The reflected depth texture uses nearest sampling. A clear reflected depth of one orders as distant background and carries neutral CoC. The display blit remains opaque and applies its existing per-axis orientation. The policy approximates one visible hit per ray and cannot recover fully hidden samples.

Observer reuses its capture while its viewpoint, projection, renderer configuration, physical roots, canonical optics and buffer size stay fixed. Ground Glass reuses its capture when the physical subject, canonical camera model, pose, projection and dimensions are unchanged. Pose, Front Shift, rig translation and inspection invalidate through the configured view. Its reflection owner participates in the existing Ground Glass teardown coordinator.

The supported path is standard WebGL perspective and depth. The scene keeps the existing backend authorization policy. An unsupported Observer renderer retains the opaque aperture material. The integration assumes the current static room, materials and lights. Future animated geometry, materials or lighting need an explicit capture invalidation signal.

## Evidence

The dedicated Chromium configuration exercises the production render path with and without the public UI. The public suite opens the actual Mirror Shift routes, compares neutral and oblique Observer output, completes the A/B/C lesson, changes Ground Glass presentation and inspection, and follows texture ownership across resize and SPA navigation. The GPU fixture reads the actual scene and reflection render targets. It compares two reflected props against independent physical ray hits and apparent-position CoC references, and checks a direct frame surface and a reflected physical camera part. A bright fixture object behind the mirror would occlude the marker if clipping were disabled. Temporarily bypassing clipping exposed that surface in the sample. Temporarily using mirror-surface depth made the CoC assertion fail. The unit tests retain PR A's projection and parity cases and verify capture state and ownership restoration.

The review regression reads the actual far and near gather targets and the Raw-oriented composite. Its test-only 300 mm, f/1.4 scene places separate same-sign panels at independently known apparent depths. At a 1024 × 820 internal raster, changing only a neighboring panel's color produced zero change in the corrected gather and composite centers. Forcing mirror-depth comparisons produced changes of 0.0293 in the far gather and 0.4895 in the near gather, with corresponding composite differences. A separate opaque foreground panel retains its reconstructed primary depth, direct CoC, and color through the same passes. The original fixture also tests a real frame texel and its immediately adjacent aperture texel against their independent physical depths and CoC.

The mixed-boundary fixture places a direct tile 30 mm in front of the mirror. The reflected tap lies three texels right and seven up at the first near proposal. Both CoCs are negative, and the primary depth gap is inside the ordinary near gather tolerance. Recoloring only that reflected tile changed captured linear RGB by 0.979 with zero change in the protected foreground near gather and normalized composite. Bypassing only the mixed-depth guard changed those outputs by 0.489 and 0.475 respectively. The assertions allow 0.003 for readback and half-float rounding after composite gain normalization.

The public regression reads production output from completed requests at the reachable A/B/C controls. At the public Low raster of 293 × 234, state A matched 12 visible camera pixels to the mounted assembly. The clearance check projects conservative bounds for the 63 physical meshes, including 11 with translucent materials, and excludes teaching overlays. It compares the parity-matched bounds with the projected physical receiver clipped to the image. Near-plane crossings fail closed. The actual aperture mask is enclosed by the projected receiver within one texel. State A overlaps the receiver and the minimum State C clearance was 19.8 source texels.

The depth-tested aperture mask's horizontal centroid moves from 0.513 to 0.210 to 0.480 across A/B/C. Its right edge moves from 0.865 to 0.404 to 0.852. The test requires restoration by more than two source texels, while the mounted rig retains its translated 2 m position in B and C. The reflected Stool's centroid moves from 0.734 to 0.168 to 0.617. Raw and Upright preserve the reflected camera and map that asymmetric content by a 180-degree display transform. Focus Loupe output still corresponds to the selected crop of the retained Raw mask.

```bash
npm run test:e2e -- --config=playwright.mirror-shift-reflection.config.ts --project=chromium --workers=1 --retries=0
PLAYWRIGHT_SOFTWARE_RENDERER_STANDARD=1 npm run ci:local:focused -- \
  --e2e-spec src/tests/e2e/ground-glass-dof-stability.spec.ts
npm run test:e2e -- --project=chromium --workers=1 --retries=0 \
  src/tests/e2e/mirror-shift-guided-lesson.spec.ts \
  src/tests/e2e/mirror-shift-rig-lateral.spec.ts \
  src/tests/e2e/mirror-shift-teaching-geometry.spec.ts
```

The [current-head workflow](../../.github/workflows/mirror-shift-qualification.yml) runs the dedicated specs through the owner-based focused runner. Shared gather changes also select ordinary Ground Glass stability at Standard quality and a 1100 × 740 desktop viewport. This profile retains full-size gather and the existing image-variance assertion while bounding hosted software rendering. The ordinary Mirror Shift cases remain part of Affected validation and can also run together in a single Chromium invocation.

Each invalidated surface adds one camera capture into one RGBA8 color target with a standard depth attachment in the default WebGL configuration. That target is reused and sized to the surface's raster. The scene-specific gather variant binds the existing reflection depth to the existing material and adds no target, material, or pass. Renderers may also regenerate their existing physical shadow maps. The PR handoff records timing for the tested environment.

## Physical studio

The physical room and props come from [MirrorShiftSubjectFactory.tsx](../../src/render/MirrorShiftSubjectFactory.tsx). Add reflection-visible objects to that registered root and keep instructional guides outside it or explicitly tag them as teaching overlays. Use the existing physical lighting and shadow configuration. Keep the frame as ordinary geometry around the receiver. The shared mirror plane, bounds and position are defined in [mirrorShiftGeometry.ts](../../src/scenes/mirrorShiftGeometry.ts). Both renderers mount the same canonical physical assembly through [ConceptualViewCamera.tsx](../../src/render/ConceptualViewCamera.tsx). Its direct Ground Glass visibility remains disabled.

The refined studio extends the physical floor behind the rig and adds an interior-facing rear wall, side window and bookcase to the registered room. Observer and Ground Glass capture the same sources. Rays that miss physical geometry see the capture background, and missing reflected depth carries neutral CoC. The [studio design and rendered evidence](mirror-shift-studio-design.md) document construction, lighting and the measured performance cost.

### Photographic render bounds

Mirror Shift registers a scene-local Ground Glass extent through the existing subject `rttBounds` interface. The extent is the union of the physical studio envelope and its apparent envelope, computed by reflecting the eight physical bounding-box corners with the existing planar transform. The canonical lesson bounds and Observer framing remain separate from that extent. Ground Glass applies it before configuring the direct lens projection, including the inspection crop. The reflected camera inherits that matrix's depth encoding and applies the established horizontal raster parity.

The primitive bounds had limited both photographic far planes to 10.000 m, clipping rear-room rays with apparent depths near 11.5 m. At the corrected 12.500 m far plane, both cameras carry the same near/far convention and distinct inverse projections appropriate to their views. Direct/reflected depth correspondence, signed apparent-position CoC, foreground gather ordering and mixed-boundary visibility retain their existing contracts. The [studio background evidence](mirror-shift-studio-design.md#photographic-background-coverage) shows the measured ranges, mounted physical source identities, 24-bit depth reconstruction, old-range negative control, and the intentional opening above the wall.
