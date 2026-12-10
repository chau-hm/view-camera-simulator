# E.1 scene preservation

**`E1_SCENE_CONTRACT_PRESERVATION_PASS`**

The integration tree `fe587dc57bd0135973e9d5e208d756e6efcaf7f0` differs from reviewed E.1 only in three release scripts and two release tests. The isolated Track A addition also leaves the application, capture harness, scene assets and dependency lock unchanged. The mounted V3, V1/V2 signatures, preview route and capture-readiness regressions ran with the existing locks.

| V3 seed | Preserved plan SHA-256 |
| --- | --- |
| 0 | `a8e0fb7942890bada40fccf4db2fc97088bf613e07f75110f9e75e675f24630d` |
| 284719 | `7851c70413181d5e88107c1941c6f50fee077a7c3f94cd72e483751f57d72170` |
| 4294967295 | `6da7106f8427d32ffe4e6281dd7f5e0aa54a39d70b7f22e41233386b3dc42b92` |

The browser replay preserved all eight V1/V2 Observer images and two Ground Glass images for seeds 0, 1, 284719 and 4294967295. All ten matched D.3 bytes. Actual lesson controls followed Observe with Top Geometry, +33 mm Rise, rejected −3.6° Swing, reached +3.6° Swing, focused to 38140 mm, showed Focus Distribution, completed at f/11 and restarted. This F.0 replay matched all seven D.3 captures. The prior E.1 run remains recorded as five of seven exact, with 21 title pixels and one 2D diagram pixel differing and no affected film pixels.

Both official captures passed with their wrong-variant controls. The canonical case used Lesson Observe. The numbered case mounted seed 2, schema V3. Both clean and teaching Observer PNGs from each case matched E.1.

Both production builds matched each other and E.1 byte for byte across 60 files and 24,496,410 bytes. That preserves E.1's preview-artwork and construction-payload exclusion. Flagged Production Preview mounted historical canonical, V1, V2, legacy seed-only V1 and default V2, reported V3 as unsupported, and showed zero preview-owned lights across both consumers.

[Comparison hashes and production observations](validation-index.json) · [Retained E.1 review](../phase-e1/README.md)
