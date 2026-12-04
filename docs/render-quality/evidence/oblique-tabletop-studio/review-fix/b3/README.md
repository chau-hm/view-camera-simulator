# Ground Glass render bounds · Phase B.3

The expanded studio was present in the registered photographic subject. The Ground Glass clip resolver used the scene’s canonical teaching bounds and clipped the rear wall. The Oblique Tabletop registration now supplies a scene-specific render extent derived from the room dimensions and unioned with the teaching extent. Both Ground Glass adapters use the existing profile resolver and forward-depth clip calculation.

[Matched Ground Glass views](ground-glass.jpg) show the previously reviewed head on the left and the correction on the right. Rows show neutral processed, Raw RTT bypass, Upright Assist, Tilt-only, compound, guided f/22 and the existing focus loupe. [Matched Observer views](observer.jpg) show the same left orbit, wide and rear views. The corresponding source PNGs for those Observer pairs are byte-identical.

The reference source was `749546adc7bea293a0b822fc5cfeb3f6751fc24c`. The implementation was captured from the worktree containing `e301205efa32debaec09360a11146ec47b653933`; the subsequent `e612fcc0` commit strengthens the regression without changing runtime code. Captures used Chromium WebGL2, Standard quality, 1440 × 1000 CSS pixels and DPR 1. The original room and focus-detail evidence remains in the parent directory.

| Extent in mm | Minimum x, y, z | Maximum x, y, z |
| --- | --- | --- |
| Canonical teaching | −4250, −2200, −150 | 4250, 1172.23, 9150 |
| Mounted subject | −13015.001, −2210.001, −4822.501 | 8915, 6830, 13915.001 |
| Effective photographic | −13035, −2230, −4835 | 8935, 6850, 13935 |

The measured mounted subject includes the court, walls, floor, ceiling, furniture and teaching geometry. The bounds include a 20 mm tolerance for architectural projections and float precision. A mounted regression verifies the extent contains the subject and exercises a real rear-wall hit. At the public neutral, tilt-only, compound and guided f/22 states, the configured lens is at the origin and camera forward is (0, 0, 1). The previous clip was 0.01–10.15 m. The new clip is 0.01–14.935 m. The mounted rear wall lies beyond the old far plane and inside the new one. The real mounted browser reports 0.01–14.935 m, an available depth texture and finite DOF uniforms.

The focus target projection test compares the x/y film mapping across the two clip ranges at neutral, Tilt-only and compound states. Existing tests cover orientation, render-state derivation, ownership, compound focus and the seven mounted target rays. The WebGL camera uses the same near and far when configuring the projection and inverse projection. Its depth texture uses `UnsignedIntType`, mapped to 24-bit depth in Three r187. The WebGPU adapter resolves the same profile bounds. Actual native WebGPU execution and a measured GPU depth/CoC comparison were not performed, so this evidence does not independently quantify changed depth precision or gather tolerances.

| Metric | Reviewed | Candidate |
| --- | ---: | ---: |
| Renderable meshes | 126 | 126 |
| Effective triangles | 7806 | 7806 |
| Unique geometry / material / texture | 120 / 56 / 7 | 120 / 56 / 7 |
| RTT renderer geometry / texture | 109 / 16 | 121 / 16 |
| CPU submit p50 / p95 | 0.6 / 0.6 ms | 0.6 / 0.7 ms |
| Frame cadence p50 / p95 | 193.5 / 217.8 ms | 183.5 / 226.7 ms |

The 39-sample snapshots use CPU-fallback timing at a 655 × 524 RTT. Draw calls and GPU timings were unavailable. The room remains dark under the existing lighting. Phase C can address daylight, glazing and material treatment.
