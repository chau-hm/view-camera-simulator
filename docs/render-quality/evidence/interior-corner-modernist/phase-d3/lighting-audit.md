# D.3 lighting audit

The approved reference is *Warm Modernist Gallery Living Room.png*, 1448 × 1086, SHA-256 `00dc6d77b99ac1e47411e8e365890f7a675d77b71c1f7487fb6857f1445e4069`. It was inspected alongside the mounted D.2 Observer and Ground Glass. D.3 is an incremental refinement under the existing spatial concept and teaching geometry.

The standard Dream Loop command passed mechanically but mounted 77 historical meshes because the free route selected a numbered variation. The same harness in an isolated checkout added the existing `sv=0` review query and mounted 206 meshes and 43,516 triangles. Its clean and teaching screenshots share the manifest’s viewport, 1440 × 1000 at DPR 1, Standard, reset camera state and Observer pose. Supplemental matched captures use the real mounted route with Chromium WebGL2 and SwiftShader.

## Mounted D.2 source inventory

Positions and targets below are world metres.

| Stable source | Role and owner | Type and recipe | Position or target | Shadows and ownership |
| --- | --- | --- | --- | --- |
| `interior-corner-local-light` | Represented artificial source. Observer `WorldIllumination` and RTT world rig resolve the same canonical source. | Point, #fff1d6, intensity 5, distance 7.5, decay 2 | (0.42, −0.09, 8.30) | No shadow. The Observer mount and RTT rig own their own instance and cleanup. |
| `teaching-lighting-fill` | Presentation assist owned by the Observer and RTT presentation rigs | Hemisphere, white sky and #64748b ground, intensity 0.55 | Up axis | No shadow. Scene-host presentation lifetime. |
| `teaching-lighting-key` | Presentation assist owned by each presentation rig | Directional white, intensity 1.15 | (−0.108, 5.35, 5.50) toward (2.392, 1.85, 8.00) | Sole active shadow caster. 1024 × 1024 PCF under the existing shared policy. Each rig owns its target and light. |
| `interior-corner-window-daylight` | Represented preview light inside the registered subject independently mounted by Observer and Ground Glass | Directional #f5f7ff, intensity 0.72 | (−5.10, 3.75, 7.55) toward (0.20, 0.65, 9.20) | No shadow. Instance and target are children of the registered subject. |
| Paper lantern | Preview paper and rib meshes | Matte, non-emitting paper in D.2 | X −2.14, Z 8.63 | The canonical point source sits approximately 2.6 m away from the lantern in plan. |

The real Observer scene inventory confirms all four lights. Both consumers use the same world-source spec and teaching profile. The independent preview groups and RTT lifecycle qualify the selected path. Native WebGPU remains unqualified.

## Controlled source isolation

The isolated browser harness sets one light intensity to zero in a transient development module response, verifies that the named mounted light actually changed, and captures Observer and Upright Ground Glass. Geometry, materials, camera, aperture and renderer remain matched. These images diagnose the existing sources. The committed candidate retains the canonical point and presentation settings.

| Expanded film ROI | All D.2 sources | World point muted | Teaching key muted |
| --- | ---: | ---: | ---: |
| Teaching-wall patch, median luma code | 249.95 | 192.20 | 215.43 |
| Floor band, median luma code | 144.68 | 101.93 | 95.21 |
| Table vase, median luma code | 217.19 | 215.86 | 103.36 |

Muting the point visibly reduces the warm wall and floor pools. Muting the teaching key removes the long diagonal bars and the strong vase and lantern highlights, while also removing the floor contact shadows. The key and point combine around the floor, so changing only the window fill cannot eliminate those pools. Light ratios and surface response are the authorized levers.

A separate CPU ray probe used the built window geometry and the actual teaching-key direction to trace from the rear display to the window. At 35 mm spacing, window-only intersections over the rear print selected the head on 322 rays and the middle upper transom on 114. The broader rear-wall sample also intersects the lower rails and other transoms. The ray hits identify likely casters. The matched mounted frames show the long bars and the effect of changing the two caster classifications.

The D.2 white/yellow wall, floor and vase peaks prompted a shallow, neutral window light plus targeted plaster, flooring and glaze response. Aperture and physical film exposure remain the same source path, so the loss of brightness with f/11 and f/22 remains expected. The narrow far-art footprint remains a projection constraint.
