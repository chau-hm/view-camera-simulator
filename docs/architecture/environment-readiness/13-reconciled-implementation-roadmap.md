# Reconciled environment implementation roadmap

**Reconciliation status:** `ARP0_REVIEW_READY` applies when ordinary CI passes for the PR revision carrying this record. The draft PR handoff records the gate result.

Audit baseline `99f17a7e267a35be0d044086c5618606855f449a`. [Evidence and decisions](12-architecture-roadmap-reconciliation.md) · [Historical roadmap](09-implementation-roadmap.md).

## Decision

**No immediate architecture implementation.** Keep the local construction paths and reuse the existing diagnostic capabilities. Retire the scheduled shared finalizer. A reproduced local ownership problem, two practical consumers with the same construction requirement, or a blocked required Oblique façade capture would justify reopening the relevant slice. These are optional triggers. Every future action requires separate authorization.

| ID | Disposition | Remaining action or trigger |
| --- | --- | --- |
| A0 | COMPLETE | Preserve the historical audit and measurements. [A0 evidence](00-executive-summary.md). |
| A0.1 | COMPLETE | Keep seeded fixture comparisons and independent subject ownership. [A0.1 evidence](12-architecture-roadmap-reconciliation.md#baseline-closure). |
| A1 | COMPLETE | Reuse diagnostic contracts with matched current-source evidence when needed. [A1 evidence](12-architecture-roadmap-reconciliation.md#a1-qualification-envelope). |
| A2 | COMPLETE | Preserve extended and legacy policies within the recorded qualification envelope. [A2 evidence](12-architecture-roadmap-reconciliation.md#a2-policy-witnesses-and-retention). |
| A3 | RETIRE | Keep local batches. Optional local fault evidence only after a reproduced ownership problem. [A3 evidence](12-architecture-roadmap-reconciliation.md#a3-construction-and-ownership). |
| A3-studio | SATISFIED_INDIRECTLY | Keep the established studio helper within its callers' contract. [A3-studio evidence](12-architecture-roadmap-reconciliation.md#a3-construction-and-ownership). |
| A4 | DEFER | No proven common maintenance need across the construction candidates. [A4 evidence](12-architecture-roadmap-reconciliation.md#a4-construction-candidates). |
| A4-aperture | DEFER | Revisit a pure interval operation when two callers need the same semantics. [A4-aperture evidence](12-architecture-roadmap-reconciliation.md#a4-construction-candidates). |
| A4-ground-uv | DEFER | Revisit pure endpoints only when reuse justifies preserving each surface and UV contract. [A4-ground-uv evidence](12-architecture-roadmap-reconciliation.md#a4-construction-candidates). |
| A4-specialized | DEFER | Keep arches, roofs, glazing, plants and authored furniture local. [A4-specialized evidence](12-architecture-roadmap-reconciliation.md#a4-construction-candidates). |
| A5 | DEFER | Adopt only one actual qualified mechanism per scene if a benefit appears. [A5 evidence](12-architecture-roadmap-reconciliation.md#a5-candidate-scenes). |
| A6 | DEFER | Use existing tools. Revisit one blocked required capture if it recurs. [A6 evidence](12-architecture-roadmap-reconciliation.md#a6-diagnostic-capability-audit). |

## Dependency and activation rules

Solid edges are mandatory historical prerequisites. Dotted edges are conditional adoption or evidence gates. A4 does not require A3. A6 is independent of A3–A5. A5 needs the qualified mechanism actually consumed, including an already existing one if independently qualified for that use. Only the matching adoption condition applies.

```mermaid
flowchart LR
  A0_1["A0.1"]
  A0["A0"]
  A1["A1"]
  A2["A2"]
  A3_LOCAL["A3-LOCAL"]
  A3_FAULT["A3-FAULT"]
  A4_SLICE["A4-SLICE"]
  A4_EVIDENCE["A4-EVIDENCE"]
  A5_SLICE["A5-SLICE"]
  A3_studio["A3-studio"]
  A6_SLICE["A6-SLICE"]
  A6_CAPTURE["A6-CAPTURE"]
  A0 --> A0_1
  A0_1 --> A1
  A1 --> A2
  A3_FAULT -. evidence .-> A3_LOCAL
  A4_EVIDENCE -. evidence .-> A4_SLICE
  A4_SLICE -. conditional .-> A5_SLICE
  A3_studio -. conditional .-> A5_SLICE
  A6_CAPTURE -. evidence .-> A6_SLICE
```

| Action | Requires | Relationship | Condition |
| --- | --- | --- | --- |
| A0.1 | A0 | mandatory | Historical prerequisite |
| A1 | A0.1 | mandatory | Historical prerequisite |
| A2 | A1 | mandatory | Historical prerequisite |
| A3-LOCAL | A3-FAULT | evidence | Fault evidence justifies the local rollback repair |
| A4-SLICE | A4-EVIDENCE | evidence | Approve evidence for the actual aperture or ground candidate |
| A5-SLICE | A4-SLICE | conditional | Only when adopting the qualified A4 mechanism |
| A5-SLICE | A3-studio | conditional | Only when adopting this already qualified contract for the new caller |
| A6-SLICE | A6-CAPTURE | evidence | Confirm the one needed capture and unresolved descriptor gap |

## Optional future slices

| Action | Kind | Entry trigger | Scope and exit |
| --- | --- | --- | --- |
| A3-FAULT | evidence | A later-bucket ownership problem is reproducible | Account for earlier outputs, failed and pending inputs, and exact-once disposal. |
| A3-LOCAL | implementation | Fault evidence justifies a local rollback repair | Repair one factory's rollback with failure accounting and normal-render equivalence. |
| A4-EVIDENCE | evidence | Two practical consumers need matching construction semantics | Demonstrate a common input contract and measurable maintenance benefit. |
| A4-SLICE | implementation | Candidate evidence justifies one pure operation | Preserve dimensions, first hits, seams, UVs, names and ownership in one caller. |
| A5-SLICE | implementation | A scene has a specific adopter and demonstrated benefit | Adopt one qualified mechanism in one scene with independent rollback. |
| A6-CAPTURE | evidence | A required Oblique opposite west facade capture is blocked again | Record actual pose, frustum, blocker and matched optical state with existing tools. |
| A6-SLICE | implementation | The required capture cannot be maintained by existing descriptors | Adapt one test-owned pose with matched draw and blocker evidence. |

- **Ownership:** Scene-render factories own A3-FAULT/A3-LOCAL. A3-FAULT is a focused later-bucket experiment, with earlier attached, failed and pending inputs each accounted for. A3-LOCAL is a focused one-factory fix (Level 1, or Level 2 if lifecycle boundaries cross). Require exact-once failure cleanup and successful Observer/RTT equivalence. Revert the one factory change as a unit.
- **Primitives and adoption:** Scene owners own A4-EVIDENCE, A4-SLICE and A5-SLICE. Establish actual adoption value and compare representative seed plus canonical paths, ordered geometry and signatures, mounted first hits and sibling ownership. Require matched runtime evidence where the physical output changes. Level 2 per bounded integration, Level 3 for protected optical or ownership changes. Roll back one mechanism and caller together. Keep specialized construction local.
- **Diagnostics:** Capture owners own A6-CAPTURE/A6-SLICE. Reuse the existing old and alternate Oblique poses if the façade is blocked. Pin variant, seed, viewport, backend and physical state. Compare actual mounted camera, frustum and ray first hit, and verify public reset or same-document return only if the slice claims either. Level 1 for a fixture-only change, Level 2 for shared capture plumbing. Revert the test-owned descriptor independently. Public camera changes require separate scope.

The production release, source availability and permanent retention, Native WebGPU, scene redesign, lighting/GI and performance tracks remain independent. Historical captures keep their original provenance. This record supplies planning metadata.
