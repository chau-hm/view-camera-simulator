# Authority lifecycle and candidate package compatibility

## What was operational

GitHub repository-variable readback on 11 December 2026 identified the following registrations. These values were corroborated against the actual canonical commits. Configuration examples in the repository are not operational records.

| Profile | Canonical enrollment | UTC issuance window | Status at inspection |
| --- | --- | --- | --- |
| a2-v1 | `51a72616fd02038e919beb5d4ee91b95781d0fe7` | From 2026-12-10T14:23:57.845Z up to, excluding, 2026-12-10T15:36:07.967Z | Retired |
| a2-v2 | `08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a` | From 2026-12-10T15:36:07.967Z inclusive | Active |

The registered [release asset](https://api.github.com/repos/chau-hm/view-camera-simulator/releases/assets/860838524) was uploaded, 123,539,687 bytes, SHA-256 `fb5a82c01abd6d7115165211732d2a9eeaf020d0325537bdeba49c179f2b1758`. Both [manual workflow](https://github.com/chau-hm/view-camera-simulator/actions/workflows/a2-qualification.yml) runs were complete. [v1 attempt 1](https://github.com/chau-hm/view-camera-simulator/actions/runs/48572653552/attempts/1) failed capture with no retained artifacts. [v2 attempt 1](https://github.com/chau-hm/view-camera-simulator/actions/runs/48582402521/attempts/1) passed C1, captured Reset, tilted and all three GPU fixtures, and failed independent assessment. Only [raw artifact 16424017216](https://github.com/chau-hm/view-camera-simulator/actions/runs/48582402521/artifacts/16424017216) was retained, 21,845,103 bytes, SHA-256 `4977f46b21aa1ae4f2cfc09def163b7bebed4d2584aae90e0a9bd2fdae0bf511`. The [#429 handoff](https://github.com/chau-hm/view-camera-simulator/pull/429) reports 376 valid calibrated samples and 38 depth disagreements across 5,120 survey cells. Zero are allowed. There was no successful assessment artifact, receipt or in-flight dispatch.

[Bootstrap](../a2-bootstrap-runbook.md) is canonical and the authority is enrolled. Mandatory hosted current-candidate enforcement is still proposed in draft #429. Existing ordinary CI, historical and release gates continue to apply. The open-PR inventory also contained #418 and #420. No parallel authority-scope redesign was found. [#431](https://github.com/chau-hm/view-camera-simulator/pull/431) installed the bootstrap, [#434](https://github.com/chau-hm/view-camera-simulator/pull/434) corrected capture wait, [#433](https://github.com/chau-hm/view-camera-simulator/pull/433) reports local impact and [#432](https://github.com/chau-hm/view-camera-simulator/pull/432) documents handoff policy. They do not implement the proposed source-bound comparator.

## Package bytes and the bootstrap cycle

We compared `git diff ffa46525 ac764535 -- package.json package-lock.json`, parsed both manifests, and retrieved the four reviewed blobs from both the original and current #422. Only the scripts field changes. The one addition is `render-quality:rq1a:verify`, an opt-in command selecting the RQ1-A Playwright spec. No dependency, devDependency, override, workspace, module type, resolution declaration, package-manager/engine declaration, lifecycle hook, existing build, browser or dev command changed. The lockfile remains `c2c2b080d313809454c394ca3f4c2271443cc988`. A2's own commands do not invoke the added script.

| RQ1-A tuple member | Exact Git blob |
| --- | --- |
| `package.json` | `77fa4ffdc163dd2c66020b42350af128b1d90a61` |
| `scripts/local-ci/owners.json` | `08ef650b35b5fa63501a6151e10e8904cc50a889` |
| `scripts/ci-local.mjs` | `ce202075568c5ad01596810d5a2f5d0c6d52b5b4` |
| `scripts/local-ci/reporting.mjs` | `17f8e55ffab2ae1da58d9cae3cf3c3174c396936` |

RQ1-A package SHA-256 is `01b6bc12791f1d84cdc0d6cdabc7e03bbaa9fd4c3700c3c857bbed1b71c32369`. QSP1's [source profile at its accepted HEAD](https://github.com/chau-hm/view-camera-simulator/blob/e1e197a7318ef82a2d521d9342414a83aa0ef128/docs/testing/QUALIFICATION_SOURCE_PROFILES.md) recognizes that exact validation tuple for its reviewed callers. B independently requires equality of the **whole package blob** to the enrolled authority. On the former clean QSP1 + RQ1-A candidate it actually stopped with `a2-capture-tooling-unreviewed:package.json`. Current #422 first stops at unresolved C2 archive inputs. A separate 27-input comparison still detects the package mismatch on the proposed QSP1 integration paths.

Today a separately approved merge under staged gates can precede enrollment of its reviewed canonical result. There can be an issuance gap. This is not a current-qualification pass. Under mandatory pre-merge evidence, waiting for the candidate to become canonical before installing compatible tooling is circular. B refuses capture and the missing receipt prevents that merge. Narrowing A alone does not affect this cycle.

An enforceable sequence would first qualify and install an independently reviewed authority-only change on a B-compatible candidate, then enroll it from the verified canonical commit. Its trusted tooling would have to authenticate precisely the reviewed old-to-new complete package transition, unchanged lock, the other tuple members and remaining pins, with no candidate-selected exceptions. Only then could the authority attempt the actual new-package PR candidate. Unresolved archive inputs, optical acceptance, the exact synthetic candidate and final squash still have to pass their own gates. The post-package canonical A closure still changes. If a qualifying predecessor or a separately secure tool environment cannot be established, hold the candidate. No version selector by itself implements this package bridge. Never enroll a feature head or infer compatibility by ignoring package fields.

## Historical comparison

Current v1, v2 and main have identical resolver blob `4eec7ba86fc8ebe54dc8717655fcb389429edec0`. The admission process resolves the receipt's profile ID against the trusted registry, checks original dispatch and enrollment and uses the GitHub receipt-upload completion time. Its comparator and path set, however, come from the **importing verifier revision**. A global policy edit could broaden or narrow past eligibility, even with unchanged receipt bytes. #423's optional helper correctly distinguishes historical absence from successor presence on the examined sources. This does not supply a general version-to-comparator binding.

Preserve the original workflow, enrollment, dispatch and execution identity, original dependency semantics, C2 profile/digest, candidate commit/tree/ordered parents, scope and exact three artifact IDs/digests. Continue to enforce expiry, current revocation and the original half-open window. Retirement permits only in-window historical verification. A future version must never select a comparator for an earlier receipt. A change to C2 or receipt schema would require its own reviewed compatibility design.

### Local historical controls

A disposable fixture started with the existing hosted-candidate test's API, job and artifact simulation, supplied the real v1/v2 Git identities and registered windows, and used the production authority resolver. Fourteen controls exercised the full synthetic hosted verifier, one the actual retired issuing gate and three an inert source/profile lookup. All 18 matched expectation.

| Inputs | Expected and observed |
| --- | --- |
| v1 in-window and 1 ms before end, v2 at start | All three synthetic receipts verified locally. |
| v1 exactly at end, v2 immediately before start | Both outside window. |
| In-window v1 subsequently revoked, retired v1 requesting new issuance | Both ineligible. |
| v1 profile with v2 dispatch, unknown future ID, v2 receipt with v1 source | Rejected on closure, eligibility and receipt binding respectively. |
| Changed receipt scope, changed assessment scope, changed receipt candidate digest | Rejected at the corresponding identity or assessment check. |
| Simulated future active profile at the actual canonical baseline, v2 then retired | Both the synthetic future fixture and the valid earlier in-window v2 fixture verified using today's single table. |
| Inert proposed selector with a candidate narrower declaration, mismatched pair, unregistered future pair | Candidate declaration had no influence. Neither unknown pair selected a policy. |

To repeat, use the offline request fixture in `src/tests/unit/a2HostedCandidate.test.ts`, real `resolveA2Authority`, canonical Git objects and the windows above. Change the authenticated job's receipt-step completion time for the time controls. Change only the named field for the mismatch controls. For the selector exercise use an immutable two-entry lookup keyed by the trusted pair. This last exercise verifies lookup semantics only. No live registry, remote API request, real artifact, enrollment or positive operational receipt was produced by these controls.
