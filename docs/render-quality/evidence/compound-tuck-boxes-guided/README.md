# Compound Macro Still Life guided lesson

Open **Scenes → Compound Macro Still Life → Guided Lesson**. These are full application screenshots from the [guided flow](../../../../src/tests/e2e/helpers/compoundGuidedLesson.ts), now a step in the [public browser test](../../../../src/tests/e2e/macro-compound-movements.spec.ts). Captures used `fc7bf3fbfcf56b756a119def6dd2a726fc18bff3` (src tree `e37e688b841d726fa5362ee6beb53e042ed97c64`). Chrome on macOS, headless with ANGLE Metal, Standard quality, 1440 × 960 CSS pixels, desktop DPR 1. Each screenshot followed the current completed Ground Glass request. WebP delivery copies use cwebp quality 92 with sharp YUV. The drawer scroll position varies with the control under inspection.

## Shape before sharpness

Compare the left and right gold edges on the navy box first, then the top and bottom. The near box stays larger. Correcting the rear standard brings the film parallel to the box fronts while the viewpoint stays fixed. The three details remain soft at 500 mm.

| [Observe](observe.webp) | [Rear Tilt](rear-tilt.webp) | [Rear Swing](rear-swing.webp) |
| --- | --- | --- |
| ![Neutral with Grid](observe.webp) | ![Side edges corrected](rear-tilt.webp) | ![All rectangles corrected](rear-swing.webp) |
| Sides 0.932°, horizontal 1.479° | Sides 0.008°, horizontal 1.474° | Both 0.000°, 24 corners covered |

## Orientation before placement

[Front Tilt in Side view](front-tilt.webp) reduces the vertical section error from 11.39° to 0.095°. Adding Front Swing leaves 0.27° and 0.61° of section error at 500 mm. All three print patches are still soft. See [zh-HK task](front-swing-zh.webp) and [zh-HK feedback](feedback-zh.webp) after switching from Top to Scheimpflug Section. Refine Focus places the plane at 490 mm.

| Front Swing | Refine Focus |
| --- | --- |
| ![Orientation met with soft details](feedback-zh.webp) | ![Wide-open patch check](refine.webp) |

## Same 4× loupe, same pose

Look at the rays spreading out from the sunrise. Stopping down widens the sharp region while dimming the glass. The score covers just three small patches. Finish at f/11 with the same pose still passing at f/5.6.

| [f/5.6](wide.webp) | [f/8](f8.webp) |
| --- | --- |
| ![Wide open](wide.webp) | ![Intermediate stop](f8.webp) |
| [f/11](f11.webp) | [f/16](f16.webp) |
| ![Completed](f11.webp) | ![Light loss](f16.webp) |

## Reachability and recovery

At f/5.6, with neutral front movements and 500 mm focus, the first gate accepts +4.7° through +8.8° of Rear Tilt at zero swing. It applies the existing 0.4° side convergence and 0.7% top/bottom spacing limits. The next gate uses all existing rectangle and framing tests. Of 40,401 public rear pairs, 968 pass both. All 967 with nonzero convergence have a strictly improving one-step suggestion that preserves shape and framing. The remaining pair is +6.9° / −7.4°. This gives a descending path on the finite grid without forcing a tighter completion criterion.

The scan uses four Newton iterations on signed Side and Top section differences at each public focus distance. It rounds to public steps and tests the local 3 × 3 front neighborhood. At 500 mm every accepted rear pair has a reachable tilt-only step (worst Side error 0.561° rounded up) and compound orientation (worst component 0.178° rounded up). A 1° gate accommodates the change in slope when moving one focus step from the reference solution. Only Refine and Aperture require sharpness.

The local neighborhoods yield 145 passing poses over 104 rear pairs. This is a lower bound. The other 864 may have solutions outside the neighborhoods. At the edge of the shape tolerance, rear +5.7° / −6.5°, front +2.7° / +3.8° and 490 mm passes, including f/11. The [regression tests](../../../../src/tests/unit/macroCompoundGuidedLesson.test.ts) also follow hints from rear +8.5° / −6.0° back to a solvable pose. A learner who stalls at Refine can use Previous three times, trim the rear readings towards zero and refine the retained front settings. The live hint checks at most six neighboring settings, using projected convergence, section errors or the Euclidean norm of the three physical patch blur diameters.

<details>
<summary>Reproduce the offline scan from the repository root with dependencies installed</summary>

```sh
node_modules/.bin/esbuild --bundle --platform=node --loader=ts --log-level=error <<'SCAN' | node
import { deriveOpticsState } from "./src/core/optics/deriveOpticsState";
import { macroCompoundMovementsScene as scene } from "./src/scenes/definitions/macro-compound-movements";
import { DEFAULT_CAMERA_STATE } from "./src/utils/constants";
import { evaluateCompoundStage as ev } from "./src/scenes/macroCompoundGuidedLesson";
import { evaluateTuckBoxProjection as projection } from "./src/scenes/macroCompoundProjection";
import { macroCompoundMovementsCanonicalPlane } from "./src/scenes/macroCompoundMovementsGeometry";
import { dot } from "./src/core/math/vec";
const base = {
  ...DEFAULT_CAMERA_STATE,
  ...scene.cameraPreset,
  activeSceneId: scene.id,
};
let sidePass = [],
  accepted = 0,
  solutions = 0,
  solvedPairs = 0,
  tiltMax = 0,
  bothMax = 0,
  improve = 0;
for (let i = -100; i <= 100; i++)
  for (let j = -100; j <= 100; j++) {
    const camera = { ...base, rearTiltDeg: i / 10, rearSwingDeg: j / 10 };
    const at = (c) => deriveOpticsState(c, scene);
    const o = at(camera),
      p = projection(o);
    if (!j && ev("rearTilt", camera, o)?.passed) sidePass.push(i / 10);
    if (!p.corrected || !p.framed) continue;
    const check = ev("rearSwing", camera, o);
    if (!check?.passed || !ev("rearTilt", camera, o)?.passed)
      throw Error("rear mismatch");
    if (check.direction) improve++;
    else if (check.reading.shapeError > 1e-5) throw Error("stalled");
    accepted++;
    let count = 0;
    for (let f = 450; f <= 540; f += 10) {
      const front = (frontTiltDeg, frontSwingDeg) => ({
        ...camera,
        frontTiltDeg,
        frontSwingDeg,
        focusDistanceMm: f,
      });
      function residual(x, y) {
        const state = at(front(x, y)),
          r = state.rearStandardFrame;
        const slope = (n, k) => Math.atan(dot(n, k) / dot(n, r.normalWorld));
        return [r.upWorld, r.rightWorld].map(
          (k) =>
            slope(state.focusPlane.normal, k) -
            slope(macroCompoundMovementsCanonicalPlane.normal, k),
        );
      }
      let x = 0,
        y = 0;
      for (let n = 0; n < 4; n++) {
        const [a, b] = residual(x, y),
          [c, d] = residual(x + 0.1, y),
          [e, g] = residual(x, y + 0.1);
        const det = (c - a) * (g - b) - (d - b) * (e - a);
        x += (0.1 * (b * e - a * g)) / det;
        y += (0.1 * (d * a - c * b)) / det;
      }
      const t = Math.round(x * 10),
        s = Math.round(y * 10);
      if (f === 500) {
        const one = front(t / 10, 0),
          two = front(t / 10, s / 10);
        const tilt = ev("frontTilt", one, at(one)),
          both = ev("frontSwing", two, at(two));
        if (!tilt?.passed || !both?.passed) throw Error("orientation");
        tiltMax = Math.max(tiltMax, tilt.reading.side);
        bothMax = Math.max(bothMax, both.reading.side, both.reading.top);
      }
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++) {
          const c = front((t + dx) / 10, (s + dy) / 10),
            optics = at(c);
          if (
            !optics.focusTargets.every((z) => z.physicalPatchStatus === "sharp")
          )
            continue;
          if (ev("refine", c, optics)?.passed) {
            const stop = { ...c, aperture: 11 };
            if (!ev("aperture", stop, at(stop))?.passed)
              throw Error("aperture");
            count++;
          }
        }
    }
    if (count) solutions++;
    solvedPairs += count;
  }
console.log({
  accepted,
  solutions,
  solvedPairs,
  tiltMax,
  bothMax,
  improve,
  sidePass,
});
SCAN
```

</details>
