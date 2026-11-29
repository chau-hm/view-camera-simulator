---
name: vcs-dream-loop-visual-quality
description: Choose and run an authorized View Camera Simulator scene refinement or design reset through Dream Loop while protecting simulation contracts.
---

# VCS Dream Loop Visual Quality

Use this overlay with the separately installed Dream Loop workflow for an authorized VCS visual iteration. Apply [AGENTS.md](../../../AGENTS.md) and the [VCS visual workflow](../../../docs/DREAM_LOOP_VISUAL_WORKFLOW.md). The overlay governs VCS scope and evidence.

## Choose the design path before generating a target

1. Establish the teaching intent and protected simulation contracts. Separate them from historical spatial and appearance choices, then identify the current human-approved visual requirements.
2. Assess the concept in its intended context. Choose **Incremental Refinement** for a sound concept and use a screenshot-grounded appearance target. Propose a **Design Reset** when the concept itself limits the result. Map protected anchors into the new concept and obtain human approval of the direction and concept target before detailed implementation. Preserve purposeful abstraction when it serves the lesson.
3. Use the [Intent-Preserving Scene Redesign reference](references/intent-preserving-scene-redesign.md) for the assessment, scope decisions and target provenance when the change is substantial or the authority is unclear. For a small appearance change, a short assessment in the work record is enough.
4. Read [Anatomy-driven Geometry Construction](references/anatomy-driven-construction.md) when parts, interfaces or support materially affect the design. Read [Hierarchical Curatorial Composition](references/hierarchical-curatorial-composition.md) when seeded arrangements need coherent regional or scene-wide variation.

## Scope and evidence

- Work in the selected pilot’s exact manifest scope. A Design Reset may warrant a separately authorized narrow scene-local allowlist update before a worker pass. Path approval covers files. Contract changes require separate explicit authority. Keep canonical state, optical geometry and projection, calibrated focus and composition targets, movement semantics, task requirements, routes/catalog, image-circle behavior, Ground Glass mapping, and shared renderer and lighting architecture protected. Escalate any required contract change through the normal project workflow.
- Keep the registered asset and its ownership lifecycle shared by Observer and Ground Glass consumers. Treat lighting, renderer, exposure and shadow policy as fixed comparison conditions. Scene-local lighting and Observer presentation framing require explicit scope when changed. Keep presentation framing separate from the simulated photographic camera and capture controlled comparisons for intentional changes.
- Capture the matched clean/teaching Observer pair on the public route with `npm run dream-loop:capture -- --pilot <pilot-id>`. Require mounted renderable-subject evidence and identical non-overlay state. Compare the clean Observer to the locked target. Treat the teaching view and Ground Glass Processed, Raw and Upright as regression views. Lock the target with its provenance in ignored `.dream-loop/<pilot-id>/`.
- Run `npm run dream-loop:guard -- --pilot <pilot-id> --base <worker-baseline-sha>` immediately after each worker pass. A failure stops the pass and is reported. Leave the edits available for inspection. Recapture the actual runtime, obtain independent visual critique, and verify protected behavior with focused tests independently of appearance.
- Stop for human review after at most three implementation/critique rounds, or sooner if the task sets a tighter limit. Return to the design gate if the concept proves unsound. Start a new bounded cycle only with explicit human authorization. Report evidence and limitations separately from human aesthetic acceptance.
