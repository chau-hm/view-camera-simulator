# Phase C: materials, daylight and Observer composition

The approved **Architectural Drafting Studio in Detail** concept is `TARGET_STYLE_ONLY`, SHA-256 `476bca64b64bf15511becbc49176847a49ab46f3c35b87451b319d04f04988b9`. It is a generated style reference, not a runtime image or dimensional authority. All images below are actual Chromium/WebGL2 simulator captures. The baseline is merged Phase B.3 at `eb9c122bb7a9223de5b2bbf01dd44d471ca66ccc`; material-only is `a92ecc02`; fixed-geometry lighting is `f4e51638`; the selected visual source is `81ee654e00d0ef6a5ac2f92088f7aeb7a9f1565a`. Subsequent evidence-only commits do not change runtime source. Original Phase A/B evidence remains alongside this folder.

Images are arranged left to right, top to bottom:

- [Material-only: baseline / material](01-material.jpg), with original lighting and Observer pose.
- [Lighting: old / new, front and rear](02-lighting.jpg), with identical material geometry and old pose. The rear support is more legible; window shadows are still fairly hard. The key points through the west opening, but the covered court makes this an approximation for presentation, not calibrated daylight or diffuse GI.
- [Composition: old / selected pose, clean and teaching](03-composition.jpg). The old pose is also the matched final-appearance view. The new scene-specific Observer position is `(3.273, 2.316, -0.134)` m, target `(0, -0.08, 4.55)` m; it reveals the board inclination and support while preserving the plan and overlay context. The old pose gives finer board detail. Three candidates were explored; this was the best balance, not a photographic camera change.
- [Inspection: left, right, elevated, lower, rear, wide](04-inspection.jpg); [expanded Observer](08-expanded.png); [compact teaching capture](09-compact.png). The compact canvas was only 115 × 91 pixels: overlays cover part of the scene and fine detail needs a larger view. This existing responsive constraint remains for human review. The prior nine-pose room-ray checks were retained and the new default and expanded pose added. Navigation is unconstrained, so a finite enclosure cannot cover every possible view.
- [Ground Glass: baseline / final neutral, tilt, compound](05-glass.jpg). [Matched compound f/11 / f/22 and baseline / final loupe](06-aperture-loupe.jpg). [Final raw / processed / upright](07-modes.jpg). Aperture remains physically darker at f/22; the existing throughput model gives one quarter the linear illumination of f/11 at equal extension. The loupe aids inspection of small detail; seven focus graphics and three markers retain their separate roles.

The comparison pairs use standard quality, DPR 1, 1440 × 1000 viewport, 514 × 411–412 capture and WebGL2 unless otherwise recorded. Detailed runtime metadata, actual camera poses, material and light checkpoint snapshots, render quality, renderer resource and timing data are in [capture-index.json](capture-index.json). Optical runtime states were neutral, tilt `+3.6°` at 3530 mm f/11, compound `+7.1°/+2.1°` at 2500 mm f/11, and guided f/22. Scene photographic bounds remain approximately 0.01–14.935 m for the verified states; canonical bounds and teaching geometry remain unchanged.

## Capacity and assessment

| Mounted subject | Baseline | Selected |
| --- | ---: | ---: |
| Objects / meshes | 184 / 126 | 190 / 132 |
| Unique geometries / materials / textures | 120 / 56 / 7 | 126 / 58 / 22 |
| Effective triangles | 7,806 | 8,140 |
| RTT renderer geometries / textures | 121 / 16 | 127 / 31 |
| Frame cadence p50, local headless | 177.9 ms | 183.7 ms |
| Ground Glass CPU submit p50 | 0.6 ms | 0.6 ms |

Texture growth is primarily procedural material maps: 128 × 128 maps and one 512 × 512 RGBA oak map (about 1.33 MiB with a complete mip chain for that map alone). These are estimates, not measured GPU allocation. Draw-call and GPU timings were unavailable; headless CPU-fallback cadence is descriptive, not a performance threshold. Same-document navigation evidence checks scene replacement and resource recovery.

An independent native-size visual critic preferred the revised grain, material separation, readable brace and directional shadows. The scene remains simpler and warmer/olive compared with the concept; shadows remain hard, all-overlay views tint fine drawing detail, and fine features benefit from expanded view or loupe. Compact inspection remains limited. Human aesthetic approval is pending. No claim is made for photorealism, calibrated daylight, native WebGPU, or independent GPU depth/CoC readback.
