# Known-input correspondence and negative controls

The known-input run draws four defined, opaque, uniform regions on the same focus plane inside the normal Standard chain. Bottom-left source order is (12,12,12), (40,40,40), (120,120,120) and (173,61,27), with each channel divided by 255 as a linear shader input. The quadrant arrangement is specified before execution and gives distinct responses for zero, one or two orientation flips. Samples stay away from the boundaries. The same setup runs at both apertures. A separate real GPU fault changes only the first input from (12,12,12) to (79,81,83).

The [independent reference](../../../src/tests/render-quality/lighting/e08Reference.ts) implements nearest-code bins, IEC sRGB encode/decode, pixel-centre transformations, the thin-lens gain and parallel film factors. It imports no production shaders or optic helpers. [Focused tests](../../../src/tests/unit/rq1b1Lighting.test.ts) cover these reference operations and frame joins. Prospective checks use these rules:

- Known source codes must be exact. A linear-light producer with an explicit sRGB encoding would give substantially larger codes (e.g. linear 0.25 maps to 137 instead of 64). The observed known levels constrain the target's transfer independently of its declaration.
- Use observed far/near codes and near alpha, with independent optics and spatial factors, to predict the numeric composite. Accept only the nearest-code bin, with 0.001 code for arithmetic error. Both gain and no-extra-transfer hypotheses are evaluated at known nonblack levels. The alternate sRGB model encodes the sampled normalized linear value before rounding.
- At each PNG witness use `u=(x+0.5)/W`, `v=1-(y+0.5)/H`. The final copy's normalized coordinates map to four internal centres via `uv × size − 0.5`. For each contributing composite centre, mirror both integer indices into the same-size gather and source targets. Compare the final bilinear result to the canvas within one code for filter precision. The Canvas2D-decoded PNG and actual canvas bytes must match exactly at the witnesses.
- Require the mounted physical plane ray hit and matched D24 sample within four D24 steps of the independently projected depth. Require opaque source/far/composite/display witnesses, unchanged far/source codes and zero near alpha. Validate renderer, frame, resource and request identities before including any measurement.

The production path and parent F06 controls remain intact. The known linear material is an armed test intervention that uses the real scene target and the normal gather, composite and blit. The wrong input is a GPU intervention. Wrong transfer, wrong axis or channel order and swapped-frame comparisons are evaluations against retained observations. They do not alter the production shader. The stale request guard is also exercised while a real current frame continues to complete.

## Observed control results

Both draws used actual WebGL2 on Chromium 149 SwiftShader. The 16 source texels per setting matched all authored channels. The 16 composite texels per setting passed the predicted nearest-code bin. The four canvas samples per setting matched the bilinear reference and their decoded PNG exactly. All 12 RGB channel witnesses per draw rejected the extra sRGB-encode model by more than the allowed one-code tolerance.

| PNG witness | Source RGB codes | f/11 composite and canvas | f/22 composite and canvas |
| --- | --- | --- | --- |
| Top left | (40,40,40) | (38,38,38) | (9,9,9) |
| Top right | (12,12,12) | (11,11,11) | (3,3,3) |
| Bottom left | (173,61,27) | (163,57,25) | (41,14,6) |
| Bottom right | (120,120,120) | (113,113,113) | (28,28,28) |

Incorrect no-flip, X-only and Y-only predictions each rejected 16 of 16 source texels per draw. Swapping red and blue rejected four of 16. The actual wrong-input draw was rejected at four of 16 by the unmodified reference. Both substituted completions failed the request/frame join. A separate armed stale request stayed unconsumed while a valid later current frame completed. The [retained report](standard-webgl2-playwright.json.gz) identifies the controls separately.
