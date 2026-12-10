# Interior Corner · Phase F.0

**Overall** `F0_QUALIFICATION_POLICY_BLOCKED`. PR #418 remains draft. It contains the normal main merge and the scene preservation evidence. Track A's infrastructure fix is a separate draft pending external review. Track C needs an agreed split between immutable historical replay and current-candidate A2 qualification.

| Gate | Result |
| --- | --- |
| Current main integration | `LATEST_MAIN_INTEGRATION_PASS` |
| Historical routing | `HISTORICAL_DREAM_LOOP_ROUTING_PASS` on the isolated combined diagnostic tree |
| Release test history | `RELEASE_TEST_SOURCE_AVAILABILITY_PASS` in a fresh depth-50 checkout of the real merge |
| A2 | `A2_QUALIFICATION_POLICY_BLOCKED` |
| Scene preservation | `E1_SCENE_CONTRACT_PRESERVATION_PASS` |

## Baseline and topology

Reviewed E.1 `fe31ee52f39b3880941ca960d09260a0384b89b4` contained the selected appearance `65ec977a2b03701b73292f6df3ffc3b0c4a25db9` and qualified runtime `9ea4217727c5c5ddd338ffc700c0ec465939cbc8`. The real feature merged current main `e582eb023498b9bdc4b9cf396d1a2f572cdd2774` at `fe587dc57bd0135973e9d5e208d756e6efcaf7f0`, with both commits as parents. Current main added PR #424's five release-tooling and regression paths. Runtime and capture source stayed byte-identical through the merge.

The original hosted feature run failed 2 of 5,271 tests. A2's exact current-tree assertion failed, and the depth-50 checkout lacked the selected release history. The PR historical lane returned `UNVERIFIED` after all its validators ran because four paths had unresolved ownership. The original Mirror Shift workflow passed its route selection and skipped the browser steps. The clean-main comparison passed 130 focused tests. The merged feature passed 129 of those 130, with only A2 failing. [Origin main CI](https://github.com/chau-hm/view-camera-simulator/actions/runs/48347253795) · [E.1 feature CI](https://github.com/chau-hm/view-camera-simulator/actions/runs/48357316955) · [E.1 historical job](https://github.com/chau-hm/view-camera-simulator/actions/runs/48357349637/job/148494206595)

## Prerequisites and qualification

- [Draft PR #428](https://github.com/chau-hm/view-camera-simulator/pull/428) owns historical Dream Loop routing. Internal review verified its exact audit and predecessor checks. External review and main integration remain pending. Its isolated combined candidate with the scene, `0798baf2f756bddb186ce71454d9c6fbc8cd68fa` / tree `872e86c0cc42dcabfc386e87caa6aad2788a741b`, returned `QUALIFIED` with 16 validators and 24 source checks. [Full routing inventory and design](historical-routing-recovery.md)
- The normal main merge supplied sufficient depth-50 release history. The fresh integrated checkout ran the existing real-history release test suite and passed 25/25. [Release source acquisition](release-source-acquisition.md)
- The existing A2 sources authenticate and their archived observations replay at the reviewed historical integration identity. Canonical main and #418 reject those producers' ancestry during replay. The clean current candidate also completed both A2 browser producers, and the retained assessors rejected its new source and digest as expected. Independent policy review is required before changing the current gate. [A2 qualification decision](a2-qualification-decision.md)
- The merged feature's affected run passed CSS, lint, and typecheck. Full Vitest passed 5,280 tests and failed the existing A2 assertion. The isolated combined candidate passed 212 focused tests with the same single failure. M7R evidence integrity and M7V policy integrity passed. The isolated Mirror Shift run passed 166 unit tests and seven Chromium tests. The dedicated scene-switching test also passed on the isolated combined source.

[Failure reproduction matrix](failure-reproduction-matrix.md) · [Scene preservation](scene-preservation.md) · [Exact commands, capture hashes and results](validation-index.json) · [Current hosted checks on draft PR #418](https://github.com/chau-hm/view-camera-simulator/pull/418/checks)
