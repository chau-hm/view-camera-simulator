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

The gather uses primary visibility depth to separate the aperture from the foreground. Reflected-source visibility comes from the real capture depth. As with the existing single-view gather, fully hidden background samples cannot be reconstructed.

Observer reuses its capture while its viewpoint, projection, renderer configuration, physical roots, canonical optics and buffer size stay fixed. Ground Glass reuses its capture when the physical subject, canonical camera model, pose, projection and dimensions are unchanged. Pose, Front Shift, rig translation and inspection invalidate through the configured view. Its reflection owner participates in the existing Ground Glass teardown coordinator.

The supported path is standard WebGL perspective and depth. The scene keeps the existing backend authorization policy. An unsupported Observer renderer retains the opaque aperture material. The integration assumes the current static room, materials and lights. Future animated geometry, materials or lighting need an explicit capture invalidation signal.

## Evidence

The dedicated Chromium configuration exercises the production render path with and without the public UI. The public suite opens the actual Mirror Shift routes, compares neutral and oblique Observer output, completes the A/B/C lesson, changes Ground Glass presentation and inspection, and follows texture ownership across resize and SPA navigation. The GPU fixture reads the actual scene and reflection render targets. It compares two reflected props against independent physical ray hits and apparent-position CoC references, and checks a direct frame surface and a reflected physical camera part. A bright fixture object behind the mirror would occlude the marker if clipping were disabled. Temporarily bypassing clipping exposed that surface in the sample. Temporarily using mirror-surface depth made the CoC assertion fail. The unit tests retain PR A's projection and parity cases and verify capture state and ownership restoration.

```bash
npm run test:e2e -- --config=playwright.mirror-shift-reflection.config.ts --project=chromium --workers=1
npm run test:e2e -- --project=chromium --workers=1 src/tests/e2e/mirror-shift-guided-lesson.spec.ts src/tests/e2e/mirror-shift-rig-lateral.spec.ts src/tests/e2e/mirror-shift-teaching-geometry.spec.ts
```

Each invalidated surface adds one camera capture into one RGBA8 color target with a standard depth attachment in the default WebGL configuration. That target is reused and sized to the surface's raster. The existing Ground Glass CoC and gather passes keep their original pass count. Renderers may also regenerate their existing physical shadow maps. Timing in the PR handoff describes the tested environment and does not qualify other hardware.

## PR C geometry handoff

The physical room and props come from [MirrorShiftSubjectFactory.tsx](../../src/render/MirrorShiftSubjectFactory.tsx). Add reflection-visible objects to that registered root and keep instructional guides outside it or explicitly tag them as teaching overlays. Use the existing physical lighting and shadow configuration. Keep the frame as ordinary geometry around the receiver. The shared mirror plane, bounds and position are defined in [mirrorShiftGeometry.ts](../../src/scenes/mirrorShiftGeometry.ts). Both renderers mount the same canonical physical assembly through [ConceptualViewCamera.tsx](../../src/render/ConceptualViewCamera.tsx). Its direct Ground Glass visibility remains disabled.

The simplified room uses a finite floor and wall assembly. Rays that miss geometry see the capture background, and missing reflected depth carries neutral CoC. Additional room coverage and finer furniture, frame and material detail belong in PR C. Preserve the calibrated mirror plane and aperture, movements, virtual teaching geometry and A/B/C lesson. Reuse the neutral and oblique Observer views, A/B/C Ground Glass, Raw and Upright, and Focus Loupe captures for visual comparisons.
