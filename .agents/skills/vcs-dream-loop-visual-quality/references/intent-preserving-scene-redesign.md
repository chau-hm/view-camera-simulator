# Intent-Preserving Scene Redesign Pattern

Preserve the teaching intent. Give historical design and implementation choices their own change authority.

## Four-layer scene model

| Layer | Meaning | Default authority |
| --- | --- | --- |
| L1 — Design Intent | The photographic or educational concept the scene teaches | Preserve |
| L2 — Simulation Contracts | Optical geometry, calibration, canonical state, task behavior and interaction contracts | Protect unless explicitly authorized to change |
| L3 — Spatial Concept | Architectural layout, furniture arrangement, subject organization and photographic situation | May be redesigned within the authorized scope |
| L4 — Visual Implementation | Meshes, materials, textures, decorative props, presentation framing and appearance composition | May be refined or replaced within the authorized scope |

Classify features as **required teaching intent**, **protected simulation contracts**, **historical implementation choices**, **appearance-only constraints**, or **user-approved visual requirements**. Record which geometry carries a semantic or physical reference and which is presentation geometry. A single component can contain both.

Treat optics, calibrated anchors, physical camera and projection, movement, public tasks, image-circle behavior, renderer architecture and other shared contracts as protected. If a concept requires changing one, identify the proposed change, its consequences and the validation it needs. Establish explicit authorization through the normal workflow before implementation. Neither a concept approval nor a pilot path grants that authority. [Project authority and invariants](../../../../AGENTS.md)

## Design Intent & Concept Assessment Gate

Before generating a target, answer these questions at a level proportional to the change:

1. What photographic relationship or instructional outcome must the scene teach?
2. Which features produce that outcome, and which only reflect past implementation choices?
3. Is the current spatial concept coherent for its intended context? Would incremental changes address the actual deficiency, or would the concept still be weak?
4. Which simulation contracts, appearance limits and already-approved visual requirements constrain the change?
5. Which path, target type, human decision and runtime evidence follow from this assessment?

For a material-only pass, a few sentences can cover the gate. For a proposed reset, describe the spatial arrangement and show where protected anchors sit in it before requesting direction approval.

Ask whether the scene would make sense as a photographic subject or environment if the teaching elements were removed. Consider function, circulation, physical scale, relationships between objects and architectural coherence. Judge plausibility against the intended context. A simplified optical demonstration, calibration fixture or technical workbench can teach better through abstraction. [Table Tilt studio and mounted visibility](../../../../docs/architecture/environment-readiness/04-procedural-consolidation.md#existing-construction)

## Choose the path

| | Incremental Refinement | Design Reset |
| --- | --- | --- |
| Select when | The concept is sound and changes to appearance or local composition can address the problem. | The spatial concept is weak, implausible for its purpose or constrained by historical implementation. |
| Establish the target | Capture the current runtime. Derive or establish a screenshot-grounded appearance target. | Capture the current runtime for regression. Use real-world references and human feedback to develop the new concept. Map protected optical anchors into it and obtain human approval of the direction and target. |
| Build | Refine the existing scene within its authorized appearance scope. Examples include materials, bevels and detail, decorative geometry and separately authorized presentation adjustments. | Block out the new arrangement first. Verify teaching geometry and sightlines in the Observer and simulated camera before detailed construction. Replace historical appearance as far as the approved scope allows. |
| Complete | Capture actual rendering, conduct bounded independent critique, validate protected contracts and obtain human visual acceptance where required. | Capture actual rendering, conduct bounded independent critique, validate protected contracts and obtain final human aesthetic acceptance. |

If an incremental round exposes a concept problem, stop investing in the rejected layout and return to the gate. Obtain authorization before beginning another design cycle, with an explicit objective, scope and iteration limit. [Dream Loop visual workflow](../../../../docs/DREAM_LOOP_VISUAL_WORKFLOW.md)

## Target authority and comparison

A **screenshot-grounded appearance target** suits an accepted spatial concept when localized changes and a largely stable composition make matched views meaningful. A **concept-driven design target** establishes spatial organization, furniture language, material direction, hierarchy, object diversity and artistic character. Its viewpoint may differ from the runtime. Judge which design qualities transfer while preserving metric optical and teaching geometry.

Record the active target’s origin, location and approval, plus source revision and capture settings where relevant. Record a hash for a locked image. Keep earlier rejected targets identifiable as historical material. Replace an approved target only after an explicit human design decision and record the prior target, new target and reason. Keep the comparison baseline through a target replacement.

Use matched runtime captures for before/after evidence. Record camera and interaction state, seed, viewport, renderer/backend, quality, lighting and source. When Observer framing changes, provide the old-pose comparison as well as the new presentation. To isolate a separately authorized lighting change, hold geometry and camera fixed. For an intentional difference, label the changed condition and the claim the comparison can support.

## Planning checklist

- **Preflight:** Identify intent, protected contracts, historical choices, appearance limits and approved visual requirements. Assess the concept and context. Choose the path, target authority and any required human approval. Set write scope, pick construction or variation guidance where relevant, and plan evidence.
- **Completion:** Show mounted runtime improvement, verify protected behavior, placement, deterministic replay and ownership as applicable, and assess resource changes proportionally. Link reviewer-accessible evidence, state limits and record human acceptance separately. Keep the checklist in the existing work record rather than creating a document per item.

## Shelf Swing case study

Shelf Swing began with three abstract stations. An incremental pass rendered them as separate cabinets. Human review rejected a residential direction that put a room around those same cabinets. The retained comparison shows the original stations, the rejected cabinet refinement, the approved bookstore concept and the later runtime. [Observer comparison](../../../../docs/render-quality/evidence/shelf-swing-bookstore/observer-comparison.jpg)

The lesson demonstrates front-standard swing aligning the focus plane with an oblique vertical subject plane, with near, middle and far subjects revealing differences in sharpness. The canonical plane, probes and samples, chart geometry and optical function, calibration, physical camera/lens behavior, and Guided solution and thresholds were protected. Separate cabinets, cabinet styling, the isolated ground plane and the original Observer pose were historical choices.

The human-approved Gallery Bookstore concept integrated all three chart zones into one continuous shelving system. The refinement added physically assembled stock and authored Guided curation, six Free Mode profiles, and a separately scoped oblique Observer presentation. The retained evidence includes matched old-pose views, the new default, separate lighting comparisons, and optical and placement proof. The user explicitly accepted the final refinement at reviewed head `c4dd4b8c9f7a6b02ca9ccfb08723935e7ac763ef`. GitHub separately records PR #393 as merged at `029587338921988bbb76539befb845e0b18c4582`. [PR implementation handoff](https://github.com/chau-hm/view-camera-simulator/pull/393) · [Retained review evidence](../../../../docs/render-quality/evidence/shelf-swing-bookstore/README.md)

Table Tilt illustrates a sound concept suited to incremental work. The long teaching table belongs naturally in its studio. Refining the window, furniture and finishes strengthened the setting while retaining the calibrated table and camera. Its independent review kept the stronger runtime pass when another target-guided iteration showed no gain. [Table Tilt refinement](https://github.com/chau-hm/view-camera-simulator/pull/364)
