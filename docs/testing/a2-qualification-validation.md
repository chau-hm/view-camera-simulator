# A2 qualification validation

See [architecture and rollout](A2_QUALIFICATION_ARCHITECTURE.md), the [historical source profile](a2-historical-profile.md), and the [dependency profile](a2-current-dependency-profile.md).

## Failure and source attribution

The old `groundGlassA2ReviewFix` assertion passed all 10 tests on canonical main and failed 1 of 10 on the real #418 head. Exact historical producer identity was being compared against the current application checkout. The historical replay still requires exact source identity, raw diffs, ancestry, evaluator blobs, retained manifests, and optical controls. The current dependency and raw assessment steps have independent source requirements.

The #396 reviewed feature tip `1240d3e04f970961c28243e067ac48b35fe195aa` and its canonical squash `4f3419bdc0a94854ec133a0446ee7128ad07ff8d` share tree `1d0905dd0f19f85401478cd6874b76f8ea18060a`. The feature tip descends from the original A2 producer. The immutable replay checks source `7d781fc9592dc976c7c6185ca4228167abfda0f4` and tree `32cb5792d0a51bb7da439b0bf42f5d7c2caba165`. Both original aggregate assessments accepted the 194 retained files across three manifests in a detached historical checkout, including after source acquisition from a depth-one canonical checkout. Altered source topology, wrong producer/integration objects, changed evaluator blobs, raw source diff mutations, an altered retained pixel, and an altered retained report digest were rejected.

## Current applicability and observations

| Exact source | Tree | Observed result |
| --- | --- | --- |
| Canonical main `e582eb023498b9bdc4b9cf396d1a2f572cdd2774` | `8b67cf7ddbd68c214001f86c598a8cffe58ff5b5` | 38 protected paths changed. Fresh local raw assessment passed. |
| Real #418 head `fdeb56784999f09d5ec9924cd1bc6f07d1927c78` | Resolved by the dependency classifier | 77 protected paths changed. Fresh proof is required for the actual feature source. |
| Main-backed infrastructure runtime `d5fdf9499689823726f2565b38dba95c7c445299` | `267715e55e786949e04cf8ce27f49907db2b63e2` | Fresh local raw assessment passed. |
| Isolated #418, #428 and A2 runtime `7bb0de91cb278b02010765691e87b2467d7ff4c2` | `1ee2613873c90153c06f093564c06610aa593ece` | Fresh local raw assessment passed. The second parent is the main-backed infrastructure runtime above. The first parent `bd898e9e287bfe3527f2608b36d4b9f566144fae` includes #418 and the exact #428 head `f266e1080a870994a5f1b418d20efb0c39efcf14`. |

A reviewed landing-only passive asset fixture exercised reuse. Renderer, capture tooling, verifier and configuration changes required fresh proof. Missing objects, grafts and unresolved paths failed closed.

All three fresh raw assessments used Chromium 149.0.7827.55, WebGL2 on Apple M4 Pro Metal, the Architecture + Foreground scene and seed 284719. Each observed 10 Reset and 8 tilted frames and three controlled GPU fixtures. The application data and fixture observations were recomputed by the assessor. The main-backed infrastructure and isolated combined packages each contained 192 files. Their respective raw inventory SHA-256 values are `1012b6131850a06701a0717f2fc032ea705a743604d1440e1baf38a5fb247b30` and `2c123a0d5797dccd76c9f16930fcafdfff70e512d63ca214f3977554c1009406`. The local main reassessment inventory included test-runner output and contained 196 files, with digest `c68fbf5ce399f22c81c139ef0356ed3788033e5567d0af93c45a6e60dcd6bbe0`.

On independent copies of the combined raw package, the assessor rejected a wrong scene, wrong seed, renderer digest mismatch, stale request, invalid clip policy, missing observation, missing control and one changed raw-bypass byte. Focused tests additionally rejected mismatched candidate commit/tree, a dirty checkout, cross-candidate fixture data, a self-declared accepted outcome, and incompatible workflow, run, step and artifact metadata.

## Integration and preservation

Focused infrastructure checks passed 300 tests in 14 files at `b9e5faf5b9b9111b19cdc951b7a2910de8e1f9ad`. This revision changes only test typing relative to the main-backed runtime candidate. On the combined source, historical qualification returned `QUALIFIED` with 16 validators in 14 families and no missing artifacts. M7R integrity and M7V policy validation passed. The separate ordinary scene, route and registered-subject selection passed 231 tests in 19 files, covering V3 signatures and the canonical lesson alongside historical behavior.

The isolated candidate has no diff from the real #418 head in the application, renderer, scene, asset or production build inputs. Both production flag builds matched each other and the reviewed Phase E.1 bundle byte for byte, 60 files and 24,496,410 bytes. The four Phase E.1 official PNGs and prior Dream Loop observations retain their original evidence identities. No new Dream Loop capture was needed for this qualification-only scope.

## Admission and scope

Local raw capture and assessment do not carry hosted admission. The required gate awaits enrollment of the independently reviewed canonical authority and immutable archive. The historical qualification workflow checks the selected exact source. Cumulative release preparation also requires that identity and supplements Mirror Shift lanes on that source if the ordinary push skipped them. The current extended request default and explicit legacy override are preserved. The capture pairs force the policies explicitly. Broad browser, native WebGPU, and complete production activation qualification were outside the executed scope.

The review should check the pinned history and dependency profiles, the candidate-to-authority trust boundary, and the first rollout of the mandatory gate against an independently enrolled archive and issuer.
