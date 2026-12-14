# Dream Loop historical routing recovery

Track A is proposed in [draft PR #428](https://github.com/chau-hm/view-camera-simulator/pull/428), reviewed locally at `f266e1080a870994a5f1b418d20efb0c39efcf14`. External review and a merge into main remain pending. Its hosted historical job returned `QUALIFIED` with 16 validators and 24 source checks on the GitHub PR merge tree `68e558f9bac4098627b140da44c42e2984bca0e1`. [Hosted qualification artifact](https://github.com/chau-hm/view-camera-simulator/actions/runs/48437760044/artifacts/16349523706)

The exact E.1 hosted result inspected 110 changed paths and named four unresolved dependencies. Its 16 validator runs and 24 pinned-source checks succeeded; the overall result was `UNVERIFIED`. [Hosted historical qualification](https://github.com/chau-hm/view-camera-simulator/actions/runs/48357349637/job/148494206595) · [Result artifact](https://github.com/chau-hm/view-camera-simulator/actions/runs/48357349637/artifacts/16310408197)

| Path | Starting classification | Current responsibility |
| --- | --- | --- |
| `scripts/dream-loop/capture.mjs` | Unresolved | Chooses the requested identity and launches the current browser capture |
| `src/tests/e2e/dream-loop-capture.spec.ts` | Unresolved | Verifies the actual mounted identity and writes current Observer images |
| `src/tests/helpers/dreamLoopCaptureReadiness.ts` | Unresolved | Reads resolved route and mounted subject measurements to reject a mismatched capture |
| `src/tests/unit/dreamLoopCaptureReadiness.test.ts` | Unresolved | Regresses current capture identity and content checks in Vitest |
| `scripts/dream-loop/pilots/interior-corner.json` | Non-evidence | Sets the current pilot identity, URL, viewport and output |
| `playwright.dream-loop.config.ts` | Outside E.1 diff | Supplies the capture test, browser and server configuration |

These six files control new Dream Loop captures. M7V checks the capture command target and test inventory. Pages runs lint, typecheck and Vitest. The dedicated Dream Loop browser run verifies the live capture separately. RQ1 invokes the runner for new Architecture Rise output. The retained M7 artifact validators and their source pins do not consume these current outputs. Application scene and profiling paths remain current application inputs. Interior Corner evidence documents and contact sheets remain review records. [Full changed-path classification](validation-index.json)

The proposal checks the six exact file digests together and records current ordinary-CI owners. Any changed, missing or unreadable audited input fails closed. The four previously unresolved paths are invalidated baseline entries in cumulative release routing when changed. They now qualify through the current audit. Older source runners keep their own validators and an exact predecessor identity. The historical manifest, baseline, source pins and retained artifacts are byte-identical.

The isolated candidate at `0798baf2f756bddb186ce71454d9c6fbc8cd68fa`, tree `872e86c0cc42dcabfc386e87caa6aad2788a741b`, classified all 110 scene paths with zero unresolved paths. The combined 115-path qualification returned `QUALIFIED` with 16 passing validators and 24 verified source checks. Cumulative production **planning** returned `QUALIFIED_WITH_LEGACY_ARCHIVAL` with zero unresolved paths. The legacy disposition still records unverified pre-policy archival content. Neither diagnostic result changes the draft PR's hosted decision.
