# Matched F06 aperture evidence

The clean producer was `44faa7dabaa8fba8fdd32666e8d4f222f7f96c69`. Accepted requests `_r_0_:f11` and `_r_0_:f22` completed as frames 6 and 17 in one renderer generation. Subject and resource generations are both 1. The color framebuffer identities are stable. The 150 mm lens, camera and projection matrices, 127 × 101.6 mm film window, 8,890 mm Lambert plane, bellows and inherited lighting are matched. Clip is 0.01–9.891 m. The browser viewport is 1100 × 850 at device DPR 1, with a 500 × 400 logical fixture, 750 × 600 backing and 638 × 510 source/CoC/gather/composite.

Color targets and default attachment reported 8-bit normalized components and GL `LINEAR` attachment encoding. Color target textures declare `NoColorSpace`, while the browser drawing buffer reports color space `srgb`. These declarations describe different boundaries. CoC reported RGBA16F with nearest filters. The source depth attachment reported 24 bits.

| Boundary | f/11 | f/22 | Ratio and interpretation |
| --- | --- | --- | --- |
| Scene and far RGB | (40,40,39) | (40,40,39) | Observed code ratio 1 (0 stops), each over 36 matched texels. Weighted code half-bin ratio sensitivity [0.9753, 1.0254]. |
| Depth and CoC | D24 plane samples. Signed CoC 0. Max footprint axis 0.00000203 mm. | Same D24 plane samples. Signed CoC 0. Max axis 0.00000101 mm. | Depth matches the projected plane within 9.60 × 10⁻⁹ in normalized depth. CoC has no color ratio. |
| Near gather | (0,0,0), alpha 0 | (0,0,0), alpha 0 | No near contribution at the witnesses. Ratio undefined. |
| Aperture/bellows gain | 0.966538913 | 0.241634728 | 0.25 (−2 stops), independently predicted. Float uniform. |
| Spatial factors | Falloff 0.999379–0.999998, coverage 1 | Same | Ratio 1 at matched coordinates. Reference uses bound parallel geometry and film window. |
| Composite/final RT | (39,39,38) | (10,10,9) | Weighted **numeric-code** ratio 0.255031 (−1.9713 stops), half-bin interval [0.23912, 0.27136] containing 0.25. Both predicted RGB triplets satisfy the measured nearest-code bins. |
| Backing WebGL and decoded PNG bytes | (39,39,38) | (10,10,9) | Same numeric-code ratio at all nine display witnesses. Exact canvas/PNG code agreement. |
| Display-linear PNG statistics | 0.020223137 | 0.003013355 | 0.149005 (−2.7466 stops), sRGB-decoded half-code interval [0.13835, 0.16017]. The v2 centre ROI contains 1,620 opaque pixels at each aperture, all eligible and unsaturated. |

Ratios compare like quantities within a stage. Half-code intervals describe sensitivity to 8-bit rounding, with no claim of noise or absolute radiometry.

The new stage ROI is a nine-witness grid at PNG X = 363/375/386 and Y = 291/300/309, inside the unchanged v2 `target-centre` ROI. PNG (375,300) samples final bottom-origin texels (318,254), (319,254), (318,255), (319,255) with weights 0.069067, 0.855933, 0.005600 and 0.069400. The two Raw flips map these to source (319,255), (318,255), (319,254), (318,254). The mapped source texels furnish D24, CoC, far and near observations. All 36 rays hit the intended Lambert plane. This establishes correspondence at the sampled locations.

## Retention

[Standard WebGL2 Playwright report](standard-webgl2-playwright.json.gz), SHA-256 `3b21df0b9dfdbc1e2347a4671c8dc15c9b99b8935221e1d46a49a5bd58c70499`. It contains two original successful Playwright attempts. Local server configuration and its environment were omitted. Five PNGs match five supplementary stage records, including two linked v2 display manifests. Stage records retain original byte codes, CoC half words and depth float bits as integers, frame and texture identities, camera, mapped coordinates, target formats and controls.

Browser validation reloaded the serialized records and v2 manifests. Offline verification independently checked clean source, request/completion joins, attempt-local SHA-256, PNG CRC and dimensions, selected PNG RGB samples, and F06 ROI count and decoded mean. All run IDs are new. [Earlier RQ1-B.0 evidence](../rq1b0/04-ground-glass-throughput-acquisition-plan.md) is preserved.

Replay with Node 24 and locked dependencies at the producer commit:

```sh
PLAYWRIGHT_JSON_OUTPUT_FILE=/tmp/rq1b1-playwright.json \
  npm exec -- playwright test --config=playwright.rq1b1.config.ts \
  --project=chromium --workers=1 --retries=0 --reporter=list,json
```
