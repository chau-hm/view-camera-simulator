# Reconciled environment implementation roadmap

This is a planning record against `4f3419bdc0a94854ec133a0446ee7128ad07ff8d`, not authorization to implement. [Reconciliation and evidence](12-architecture-roadmap-reconciliation.md) · [Historical roadmap](09-implementation-roadmap.md). Each implementation slice requires separate authorization and independently releasable review.

```mermaid
flowchart LR
  A0[A0 audit: complete] --> A01[A0.1 integrity: complete]
  A01 --> A1[A1 bounded diagnostic baseline: complete]
  A1 --> A2[A2 courtyard: complete within envelope]
  A1 --> E3[A3 ownership and equivalence evidence]
  E3 -->|only if justified| P3[Optional narrow A3 implementation]
  A1 --> E4[A4 candidate-specific evidence]
  E4 -->|only if justified| P4[Optional one primitive]
  P3 -->|only where consumed| M[Optional one-scene migration]
  P4 -->|only where consumed| M
  A1 --> A6[A6 one diagnostic pose, independent]
```

A3 is not a prerequisite for investigating or implementing an independently justified A4 primitive. A2 is not a prerequisite for A3–A6. A5 exists only for a real consumer of a qualified mechanism; it is not a required rollout. Independent release, WebGPU, scene redesign, GI and performance tracks have no implied edge to these slices.

| ID | Disposition | Gap and dependency | Next action / exclusion |
| --- | --- | --- | --- |
| A0 | COMPLETE | Original audit is historical. | Preserve it; use reconciliation for current planning. |
| A0.1 | COMPLETE | Fixture and routing protections remain relevant. | Maintain them; no reopening without a concrete gap. |
| A1 | COMPLETE | Qualified recorded fixtures do not cover every source/backend/state. | Use its contracts for separately matched evidence; retain variance assertions pending independent review. |
| A2 | COMPLETE | Qualified bounded WebGL2 observations are not Native WebGPU or Broad E2E. | Keep default/legacy and owner checks; no new optical investigation absent a concrete roadmap-blocking defect. |
| A3 | NEEDS_EVIDENCE | Rise and Foreground share a small operation but not cleanup, identity or bounds behavior. Studio batching solves a different problem. | Compare ownership and actual duplication first. No universal builder. |
| A3 studio batching | SATISFIED_INDIRECTLY | Existing studio caller reuse is distinct from Rise finalization. | Reuse implementation only in its established contract. |
| A4 aperture | NEEDS_EVIDENCE | A pair of equivalent interval semantics and practical callers is not established. | Compare one pair before a primitive is proposed. |
| A4 ground / UV | DEFER | Different UV representations and physical surfaces. | Revisit on a concrete second matching caller. |
| A4 specialized shapes | DEFER | No equivalent bounded reuse established. | Preserve local authored shapes and materials. |
| A5 | DEFER | Depends on a proven mechanism and a real consumer. | One scene and one mechanism per independent PR; no aesthetic redesign. |
| A6 | NARROW | Existing captures and readback do not establish a reusable, fully qualified scene-local pose contract. | One test-owned scene/pose, independent of A3–A5; no public navigation change. |

## Future slices and acceptance

1. **Recommended next action: A3 evidence packet (read-only).** Entry: baseline and both real candidate callers are available. Compare compatible indexed/non-indexed attributes, groups, normals, UVs, transforms, singleton behavior, bounds, material/texture identity and ordering; trace error paths including a failure after earlier buckets mount and exact ownership of every input/output. Record concrete duplicated lines and any cost of parameters, tests and rollback. Exit: choose existing mechanism, a precise leaf contract with two real consumers, a local defect fix, or no action. This is investigation, not an implementation PR; no runtime change to roll back. Confidence and unknown failure-path behavior must be explicit.
2. **Optional A3 leaf PR, Level 2**, only after the evidence supports it and separate authorization. Scene-render owner; initially one Rise caller. Entry: accepted input/output/ownership contract, expected net simplification and fixed baseline. Exit: attributes, indices, transforms, material/texture identity, local/mounted bounds and both Observer and Ground Glass equivalence across representative seeds; incompatible-input and partial-failure exact-once cleanup; two SPA exits and current-source relevant browser evidence. Keep GPU/backend claims scoped. Roll back helper and caller together if equivalence or readability fails.
3. **Optional A4 primitive PR, Level 2**, only for one demonstrated equivalent operation and two practical uses; escalate to Level 3 if a protected optical surface changes. Scene owners retain dimensions, coordinate basis, glazing, UVs and materials. Entry: comparison and bounded first migration. Exit: intersections, normals, UVs, seams, resource ownership and a faulty opening/overlap negative control. Revert that helper and caller together. Specialized arches, roof/glazing and vegetation remain local until separately justified.
4. **Optional A5 migration PR, Level 2 or Level 3 for optical/resource changes.** Entry: an already proven mechanism, one scene and a demonstrated benefit. Owner is the scene maintainer. Preserve authored geometry and visual characteristics, canonical focus/rays, seed fixtures and registered/mounted ownership. Exit: source dimensions, subject signatures, visibility and depth targets, matched render poses, seed equivalence and relevant lifecycle/browser evidence. Revert that scene migration independently; stop on unexplained changes. In particular, do not compete with unmerged #418.
5. **Optional A6 diagnostic pose PR, Level 1 for test-owned configuration, Level 2 for shared tooling.** Entry: identify a reproducibly obscured legacy capture and an intended target. Capture owner records scene/variant, purpose, pose ID, actual mounted position/orientation, FOV/viewport, seed/backend and matched state. Exit: frustum coverage and actual first-hit/occlusion evidence for old and new pose, matched images, public orbit/zoom/reset and same-document return using actual controls, with physical camera state unchanged. Revert the descriptor if it masks an obstruction. A public reset, collision or wall-hiding change is separately scoped.

## Research and release boundaries

No future slice inherits historical capture qualification automatically. Native WebGPU and production approval retain their independent gates; a documentation-only historical-router `NOT_APPLICABLE` is not runtime qualification. Do not change production activation here. GI, exposure, transmission and backend migration are deferred independent research; optimize only against measured costs and controlled comparisons. Existing scene-local construction is an acceptable stable outcome.
