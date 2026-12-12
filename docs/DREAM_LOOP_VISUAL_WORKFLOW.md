# Dream Loop Visual Workflow

## Purpose and authority

Dream Loop is the bounded visual iteration workflow for registered VCS scene assets. Each [pilot manifest](../scripts/dream-loop/pilots/) identifies the canonical scene, asset key, public route, capture settings, permitted paths and regression views. Start a visual cycle with user authorization for the selected pilot and path. The shared presentation-lighting architecture is a prerequisite.

```bash
npm run dream-loop:capture -- --pilot <pilot-id>
npm run dream-loop:guard -- --pilot <pilot-id> --base <worker-baseline-sha>
```

The teaching intent and protected simulation contracts have authority over the visual target. A scene's historical spatial concept and visual implementation may change within the authorized scope. Keep canonical camera state, lens/film geometry, focus and composition targets, movement semantics, calibration, task behavior, scene identity, image-circle physics, Ground Glass mapping and shared renderer contracts protected. Establish explicit authorization through the normal project workflow before changing any of those contracts. [Project authority](../AGENTS.md) · [Visual ownership boundary](VISUAL_PIPELINE_READINESS.md#ownership-boundary-for-visual-changes)

Use the [VCS visual skill](../.agents/skills/vcs-dream-loop-visual-quality/SKILL.md) with the separately installed Dream Loop workflow. The skill routes the work and supplies repository safeguards.

## Design Intent & Concept Assessment Gate

Before generating a target, identify the teaching intent and protected contracts, classify historical choices and visual requirements, and assess whether the spatial concept supports the intended subject. A material adjustment may need only a short note. A substantial reset should explain the arrangement, protected anchors and human decisions. Ask whether the environment would still make sense without the teaching elements, when realism is appropriate. Preserve abstraction when it serves the lesson.

Choose **Incremental Refinement** when a sound concept needs better appearance or local composition. Use a screenshot-grounded appearance target. Choose **Design Reset** when the concept itself limits the result. Use real-world references and human feedback to develop a concept target, map the protected anchors, and obtain approval of the new direction before detailed implementation. Use a blockout to verify teaching geometry and camera sightlines. If critique exposes a concept problem, return to this gate and obtain authorization before starting a new bounded cycle. [Four-layer model, planning checklist and Shelf Swing case study](../.agents/skills/vcs-dream-loop-visual-quality/references/intent-preserving-scene-redesign.md)

```mermaid
flowchart TD
    Scene[Existing scene] --> Intent[Teaching intent and protected contracts]
    Intent --> Concept{Does the spatial concept support the lesson?}
    Concept -->|Yes| Refine[Incremental Refinement]
    Concept -->|No| Reset[Design Reset]
    Refine --> Appearance[Screenshot-grounded appearance target]
    Reset --> Approval[Concept target and human approval]
    Approval --> Blockout[Blockout and verify protected anchors]
    Appearance --> Build[Scoped construction]
    Blockout --> Build
    Build --> Loop[Bounded runtime refinement and independent critique]
    Loop --> Proof[Independent validation of protected behavior]
    Proof --> Review[Human visual acceptance where required]
```

For new objects with meaningful physical interfaces, use [Anatomy-driven Geometry Construction](../.agents/skills/vcs-dream-loop-visual-quality/references/anatomy-driven-construction.md). For seeded scenes whose variations need distinct regional or overall character, use [Hierarchical Curatorial Composition](../.agents/skills/vcs-dream-loop-visual-quality/references/hierarchical-curatorial-composition.md).

## Pilot manifest and write scope

`scripts/dream-loop/pilots/<pilot-id>.json` is the machine-readable source for pilot identity, optimization surface, permitted paths, protected paths, verification views, and capture settings.

Work only in the selected manifest's exact allowlist. For Interior Corner it is only `src/render/InteriorCornerSubjectFactory.tsx`; the manifest protects canonical scene data, renderer/RTT, lighting, material foundations, registries, and UI. `.dream-loop/**` holds ignored working artifacts. Every other changed path is outside scope and fails closed, including untracked non-ignored files. The guard reports violations and never reverts them.

An allowlisted scene factory may still contain geometry tied to teaching references. Protect those references even inside an allowed file. Reuse the existing scene-specific geometry, focus, image-circle, projection, task, registered-subject and lifecycle tests. Keep canonical geometry constants in their source modules.

An explicitly authorized reset can justify a reviewed update to exact scene-local appearance paths before the guarded worker pass. Resolve conflicting path protection in the approved scope before work. Keep broad protections for scene, renderer and core paths. Handle changes requiring shared contracts or shared protected files through the normal separately scoped project workflow. A concept target cannot authorize a guard exception.

Do not bypass the selected asset key → `sceneAssetRegistry` → registered subject factory → Observer/RTT consumers. The registered asset remains instance-owned; any geometry, material, or texture must follow its paired creation/disposal lifecycle. Do not add a Dream Loop-only loader, renderer, or viewport asset.

The explicit protected patterns document the most sensitive paths. The allowlist is broader protection: any file not explicitly permitted fails regardless of whether it is named in `protectedPaths`.

## Deterministic capture

Capture through the public route and the real app:

```bash
npm run dream-loop:capture -- --pilot <pilot-id>
```

The harness starts its own Vite server on a dedicated port and uses the viewport, DPR, render-quality setting, route, and selectors declared by the selected manifest. It resolves the canonical `SceneDefinition` from `sceneId`, uses the public movement-reset and 3D-view-reset controls, compares available movement controls and aperture to that scene's definition, and verifies focus against the current scene reset contract and rendered control range. A fresh Playwright page supplies isolated browser state. With `?sceneCapacityProfiling=1`, the harness waits for the existing `scene-capacity-snapshot` and accepts capture only when its `viewportSubject` metrics report non-empty, renderable mesh content. Those metrics come from `TeachingShadowParticipation` collecting the mounted registered-subject root; cameras, lighting, and overlays are outside that root. Renderable metrics respect hidden ancestors, hidden/zero-opacity materials, geometry draw ranges, and instancing. Sampled screenshot pixel diversity is only a secondary blank/flat-canvas sanity check. There is no arbitrary sleep readiness check.

One run creates two Observer screenshots from the same reset scene state:

1. `observer-teaching.png` is captured first with the normal teaching overlays active. It is a regression and human-review view.
2. The harness uses the existing overlay controls in the public UI to turn off every active scene overlay, including focus plane, DOF region, optical geometry/finite coverage, legends, and Scheimpflug construction when available. It verifies that no overlay choice remains active and that movement, focus, aperture, camera/orbit, render quality, and mounted-subject capacity are unchanged. It then saves `observer-clean.png`, the live Observer view used for visual comparison against the active target.

The harness opens the existing `View overlays` menu when the responsive collapsed controls are in use. It does not set app state directly or hide WebGL geometry with CSS. Each screenshot is taken from the observer canvas locator itself, so surrounding DOM controls and diagnostics are not part of the image. Each ignored sidecar records its view role, active overlay choices, deterministic state, mounted-subject evidence, and canvas sanity metrics.

Both outputs, sidecars, and Playwright output remain under the selected manifest's ignored `.dream-loop/<pilot-id>/` directory. The canvas screenshots exclude navigation, controls, tasks, feedback, Ground Glass, and 2D Geometry. Ground Glass Processed, Raw, and Upright remain separate regression views; they are not optimization targets.

Interior Corner uses the public Lesson Observe route for authored canonical captures. A fresh lesson starts at the authored camera settings and locks the photographic controls during Observe. The harness verifies those values and resets the Observer view with the public control.

Set the development preview flag to capture the Modernist authored room or an explicit V3 variant.

```bash
VITE_INTERIOR_CORNER_BLOCKOUT=true npm run dream-loop:capture -- --pilot interior-corner
VITE_INTERIOR_CORNER_BLOCKOUT=true npm run dream-loop:capture -- --pilot interior-corner --seed 0 --schema 3
```

Use both numbered arguments to capture V1 or V2. Numbered captures are stored under the pilot's ignored `seeded/v<schema>-<seed>/` directory. The sidecars record the requested route and identity, resolved browser route, preview activation, and the registered subject's mounted appearance. Capture requires the expected route status, matching subject identity, renderable content inside the registered root, and the expected preview daylight. Unrelated pilot commands keep their existing route behavior.

## Baseline and target

1. Record the worker’s clean baseline commit. Use the selected pilot and public route to confirm scene identity and actual reset state. Keep both Observer screenshots, their sidecars, hashes and mounted-subject evidence.
2. Establish the target selected at the design gate. Derive the Incremental Refinement appearance target from the clean baseline, or reuse an approved screenshot-grounded target. For a Design Reset, use the human-approved concept and keep the actual clean baseline as regression evidence.
3. Lock the active target and provenance under the pilot’s ignored directory. Keep the target visual and the runtime baseline free of teaching overlays. Record the source, relevant capture settings, approval and image hash. Preserve rejected targets separately. Replacing a target requires a recorded human design decision.
4. Compare matched runtime views for implementation evidence. Hold camera, geometry, lighting, seed, viewport, renderer and quality constant when isolating a change, and record intentional differences. Judge a concept with a different viewpoint by its composition and visual qualities. Keep that comparison separate from matched before/after screenshots.

## Worker and critic loop

For each of at most three worker/critic rounds:

1. Give the worker only the current clean Observer capture, locked target, permitted implementation paths, mapped spatial concept when relevant, shared material API when relevant, latest critic notes, manifest write scope, and immutable constraints.
2. Allow edits only to the selected manifest's permitted paths and ignored `.dream-loop/**` artifacts.
3. Run the write-scope guard immediately after the worker pass against the clean iteration baseline.

   ```bash
   npm run dream-loop:guard -- --pilot <pilot-id> --base <worker-baseline-sha>
   ```

4. Stop and report any guard failure. Leave the edits available for inspection. After a pass, run focused semantic and registered-asset regression tests.
5. Capture the live Observer pair again with the deterministic harness.
6. Have the critic compare the clean Observer capture to the target. Review the teaching capture for regressions only.
7. Translate critic notes into visual-only changes. Reject any recommendation that moves a protected semantic feature.

Stop for human review after at most three rounds, or sooner if the task sets a tighter limit. An authorized return to the design gate must have its own explicit objective and bounded scope.

Use the clean Observer as the runtime visual comparison surface. Ground Glass Raw and Ground Glass Upright are regression views only; preserve their physical orientation and film mapping. Use existing Ground Glass tests to check both modes after an asset change. Both consumers continue using the same registered asset factory.

For the Interior Corner pilot, constrain production edits to material recipes and material assignment in `InteriorCornerSubjectFactory.tsx`. Do not add, remove, move, resize, or regroup subject objects. Keep the resolved `interior-corner-local-light` source and `teaching-default` presentation lighting unchanged; do not edit the world-illumination resolver. Reuse `createProceduralSurfaceMaterial` only with a materially appropriate shared pattern; extend the shared API before a worker round only when a locked target demonstrates a real missing pattern. Never copy the procedural generator into a scene factory. When the worker model is specified by the pilot task, use that exact model; do not silently substitute another model.

## Lighting and performance boundaries

The represented-scene world-source list is resolved separately from the shared `teaching-default` presentation-assist rig. Keep current lighting and renderer conditions fixed for ordinary comparisons. Separately authorized scene-local lighting changes require a fixed-geometry comparison with matched camera, exposure, seed and renderer settings. Shared lighting architecture, shadow and exposure policy and optical illumination physics stay protected. Do not reshape geometry to compensate for lighting.

Observer framing is presentation. The simulated photographic camera, lens/film geometry and projection remain protected. For a separately authorized Observer change, verify teaching visibility in the new pose and retain matched old-pose before/after evidence.

Later visual-enrichment work should compare before/after with the existing `npm run benchmark:scene-capacity` and, where useful, `npm run benchmark:scene-capacity:hardware` infrastructure. Treat mesh/object/geometry/material/texture/triangle counts, effective instanced triangles, available renderer resource counts, Ground Glass RTT timing, and frame cadence as decision evidence. Do not invent FPS or capacity pass/fail thresholds, and do not run the full scene-capacity matrix for every ordinary visual iteration.

## Human review and next boundary

Retain the clean/teaching Observer pair, Ground Glass regression evidence, guard output, semantic tests and relevant capacity measurements. Keep raw iteration screenshots and the locked target in ignored working artifacts. Link reviewer-accessible evidence from the PR handoff. Record visual critique, technical validation, and the human aesthetic decision separately, including after a technically successful merge.
