# Local CI Architecture

## Purpose and trust boundary

Local CI is the primary development feedback loop. Its JSON report identifies the exact commit and tracked/untracked worktree state that the local tools checked. The report is local evidence; it is not a GitHub Required Check and cannot replace the independently executed PR merge gate.

The compatibility reference is the repository's Node 24 GitHub setup in `.github/workflows/pages.yml`. The runner requires Node 24.x and checks npm, the installed Vitest dependency, and requested Playwright/browser prerequisites. It does not run `npm install`, download browsers, or alter system packages. Set up dependencies and browser binaries through the developer's normal setup process, then rerun validation.

## Commands

| Command | Runs | Scope statement |
|---|---|---|
| `npm run ci:local` | CSS structure, ESLint, TypeScript, configured full Vitest suite, production build | Full local application CI. Does not imply E2E, production-preview, visual, or native GPU qualification. |
| `npm run ci:local:e2e` | The same full local sequence, then each top-level development Playwright spec and registered Mirror Shift reflection spec serially with one worker | Production-preview `*-production.spec.ts` files remain excluded by `scripts/e2e-spec-policy.mjs`. Mirror Shift WebGL has its own config identity and report status. |
| `npm run ci:local:focused -- --tests <path>` | Explicit Vitest files | Fast selected feedback. It cannot claim full repository validation. |
| `npm run ci:local:focused -- --owner <id>` | The selected owner group's Vitest tests | Owner IDs and tests are in `scripts/local-ci/owners.json`. Add `--with-e2e` to execute that owner's mapped browser specs. |
| `npm run ci:local:affected -- --base origin/main` | Tests mapped to changed source contracts | Uses the explicit owner map and includes changed files from the base-to-HEAD diff and the current worktree. Add `--with-e2e` to run owner-required browser checks; explicit `--e2e-spec` targets are additive and cannot replace them. |
| `npm run ci:local:core` | The candidate Vitest files in `coreRegressionOwnerIds` | Non-authoritative Core Regression pilot. It does not replace full Vitest locally or on GitHub. |

Additional tests are additive in affected mode:

```bash
npm run ci:local:affected -- --base origin/main --tests src/tests/unit/extraContract.test.ts
npm run ci:local:affected -- --base origin/main --with-e2e
npm run ci:local:focused -- --e2e-spec src/tests/e2e/smoke.spec.ts
```

Specialized browser routes are explicit:

```bash
npm run ci:local:focused -- --e2e-spec src/tests/e2e/architecture-rise-webgpu-production.spec.ts --production-preview
npm run ci:local:focused -- --e2e-spec src/tests/e2e/architecture-rise-webgpu-validation.spec.ts --native-webgpu
```

The production-preview route uses `playwright.production.config.ts` and its existing build/preview server. Native WebGPU uses the headed system Chrome project and test-specific required-backend flags. The test must assert the native backend; skipped native cases result in `INCOMPLETE`. Each qualification is derived only from its matching Playwright step, requested spec, configuration, project, and valid runner report. Vitest, ordinary Chromium, or another browser mode cannot prove Production Preview or Native WebGPU. A passing local browser report does not identify a physical GPU model unless the test reports one.

## Full and E2E compatibility

The full sequence in `ci:local` remains CSS structure → lint → typecheck → full Vitest → production build. The JSON reporter is added to the existing test invocation; test selection is not reduced. `ci:local:e2e` retains the prior development-spec policy and serial per-spec execution. Production-preview specs are still an explicit qualification and are never added to ordinary E2E discovery.

Playwright work is not included in `ci:local` by default. GPU-heavy tests should not be launched in parallel with full Vitest or other renderer-sensitive checks. Use one explicit browser qualification at a time when the environment requires it.

## Affected-test ownership

The maintained source-to-owner map is `scripts/local-ci/owners.json`. It records source path patterns, the owning Vitest files, browser requirements, and the reason for each mapping. It is based on the contract owners in `TEST_AUDIT_LEDGER.md`; it is deliberately conservative for shared paths. Owners default to complete source coverage. An owner marked `coverage: "provisional"` adds useful tests but cannot establish complete Affected ownership by itself.

- A change under `src/core/optics/**` selects fixed-reference optics and downstream projection/coordinate tests, and recommends the mapped public-browser checks.
- Ground Glass orientation, film projection, footprint, physical-grid, and plane-orientation paths have a direct coordinate owner with asymmetric Raw/Upright tests and the Ground Glass browser contract. The broad `src/render/**` supplemental owner also adds coordinate Unit tests to renderer selections, but a path that matches only this provisional owner selects full Vitest and remains `INCOMPLETE`.
- Table Tilt furnishing, mounted-geometry, and asset-factory inputs (including `TableTiltSubjectFactory.tsx`) select `tableTiltMountedVisibility.test.ts` plus the relevant geometry, optics, focus, and task consumers. Their public E2E owner is `table-tilt.spec.ts`. This source owner remains provisional: a controlled vertical camera-mount defect is detected, but a sideboard horizontal-anchor change survived the current independent geometric assertions. The runner therefore uses full Vitest and keeps these changes `INCOMPLETE` until that layout has an independent reference. Changes in `src/scenes/**` also retain the existing `scene-implementation-incomplete` reason because the scene tree's full geometry/material/task dependency closure is not mapped.
- Ground Glass frame request and execution paths select their direct fingerprint/request and state-restoration tests, `GroundGlassRTT` resource/lifecycle coverage, and SPA scene-switching browser proof.
- Scene subject and asset registries select registration/publication, resource disposal, mounted Table Tilt construction, and route/browser checks. This establishes the registry contracts only; a registry match does not claim that every scene's geometry and material behavior has been verified.
- WebGPU ownership is narrower than the directory tree. `groundGlassB1Reference.ts` selects its direct CPU-reference tests, including the M7E evaluator consumer; this Local CI owner does not require native GPU qualification. The file is also an M7E replay source in the B2 manifest, so Evidence-sensitive changes still trigger that separate automatic historical qualification. `groundGlassWebGpuRuntime.ts` and `groundGlassWebGpuDiagnostics.ts` have precise Unit owners for their pure classification and diagnostic-attribution contracts. These tests do not prove browser/device execution.
- `GroundGlassWebGPUAdapter.tsx` and `groundGlassWebGpuTestSeam.ts` remain provisional. They select their useful Unit checks and the native failure-host browser target, preserve `requiresE2E` and `nativeGpuRequired`, and keep Affected coverage `INCOMPLETE` until the adapter/control dependency map is stronger and matching native evidence is actually verified. Ordinary Chromium does not satisfy native WebGPU qualification.
- The broad `src/render/webgpu/**` supplement is provisional and adds no unrelated GPU requirement. A file with no precise owner (for example, a new reference or reconstruction helper) selects full Vitest and remains `INCOMPLETE`; a passing full suite does not convert unknown ownership into complete coverage.
- Scene route/config, controls, and task paths select their registry, integration, and public-control owners. Any `src/scenes/**` implementation change is explicitly `INCOMPLETE` in affected mode because scene-specific geometry, materials, tasks, and renderer dependencies are not exhaustively mapped; use full local CI for broader Unit/build validation, while retaining any required browser or GPU proof separately.
- A change under `src/tests/**` selects full Vitest. A direct E2E spec is recorded as its own browser target; an E2E helper/fixture change recommends all development E2E specs.
- `historical-active-unit-contracts` is a broad provisional supplement: it continues selecting the maintained active M7 Unit set, but a new `M7*`/`evaluateM7*`/`normalizeM7*` family-prefix match cannot establish complete source ownership. Without another reviewed complete owner, Affected mode selects full Vitest and remains `INCOMPLETE` for new M7 WebGPU, render/testing, evaluator, and normalizer paths.
- Direct historical Unit ownership is limited to the reviewed paths in `scripts/local-ci/owners.json`: M7E gather/B1 evaluator, M7M scene-readiness source and CLI, M7N lifecycle evaluator and trace buffer, historical evidence routing, and the existing exact M7K source-fetch owner. Each selects its direct active Unit test additively with the broad M7 Unit set. The M7N normalizer has only narrow failure-path coverage, so its exact owner remains provisional and triggers full Vitest plus `INCOMPLETE`.
- Active M7 Unit contracts, frozen B2 archive replay, exact source-SHA/tree provenance, and current browser/GPU qualification are separate evidence types. Full Vitest does not substitute for the applicable B2 historical workflow, and B2 replay does not establish that active evaluator Unit tests ran. M7R integrity and M7V current policy checks remain ordinary mandatory CI owners.
- Known Local CI implementation paths select their report/selection contracts. Generic script, package, runner-configuration, and workflow matches remain provisional and use full local CI without claiming that the broad match identified every affected contract.
- A rename contributes both old and new paths.
- `--tests` paths are retained in addition to mapped owners.

Owner selection is additive: all matching owners contribute their tests, E2E contracts, and reasons; a more specific owner never suppresses another direct owner. A changed path is directly mapped only when at least one non-provisional owner matches and no owner-specific incomplete reason applies. A provisional-only path selects full Vitest, records the path and provisional owner in the report, and remains `INCOMPLETE`; passing the fallback suite does not turn uncertain ownership into a complete claim. Unknown and stale paths retain the same fail-closed fallback. This is especially important for broad renderer and shared script patterns.

Affected browser scope has separate required, requested, scheduled, executed, and verified sets. Required specs come from directly matched owners' browser contracts. A supplemental provisional owner does not impose an unrelated browser qualification. `--e2e-spec` records user-requested targets and extends execution when selected, while `--with-e2e` schedules the mapped owner requirements in addition to explicit targets. A scheduled target is not evidence that it ran. The emitted Playwright report must identify the selected spec and expected configuration/project and show a passing result with no skips or flaky cases before the target is verified. Affected validation is incomplete while any owner-required spec remains missing, even when an unrelated explicit smoke spec passes. The report lists each missing spec and its owner. Focused mode is intentionally narrower: it may pass after its explicitly requested tests pass and does not claim affected-owner completeness.

Running full Vitest does not prove required browser or native-GPU behavior. These are reported independently: required Playwright contracts need matching executed and verified browser evidence, and a native-WebGPU owner still requires explicit qualification with its backend assertion. If an affected path has no owner, only provisional ownership, or an owner references a missing test, the runner selects full Vitest and records `INCOMPLETE`; it does not turn unknown ownership into a complete PASS. If there are no changed files relative to the requested base, the result is `NOT_RUN`.

This is a path-to-contract map, not a complete dependency graph. In the WebGPU tree, the direct complete paths are limited to contracts with specific Unit owners; the adapter and test seam remain provisional, and other source files fall back through the broad provisional owner. A shared change outside its known paths uses the safe fallback. Reviewers should add or broaden an owner when an import/data-flow relationship shows that a mapped contract can be affected.

## Changed specialty Playwright specs

Affected keeps the usual Vitest fallback. Read `execution.e2eCoverage.specialty` for each required file, configuration, project and execution requirement. The same file can need several environments. The runner records requests and scheduling separately from matching execution and source-stable verification. An unverified lane keeps coverage incomplete even if another lane passes. Missing mappings and deleted paths also remain incomplete.

Use `npm run ci:local:affected -- --base origin/main --with-e2e` for the scene development lane. For one development spec, use `npm run ci:local:focused -- --e2e-spec src/tests/scene-variation-e2e/oblique-tabletop-variation.spec.ts`. Focused results do not transfer into another Affected report.

The following table lists the reviewed memberships under `src/tests/scene-variation-e2e/`. Append `.spec.ts` to each name. All four lanes use Chromium without a mandatory native WebGPU backend.

| Configuration and project | Specs | Execution |
| --- | --- | --- |
| `playwright.scene-variation.config.ts` · `chromium` | free-mode-seeded-materials-wave1, material-appearance-families-wave1, interior-corner-seeded-materials, interior-corner-modernist-preview, oblique-tabletop-variation | Development at `/`, supported locally |
| `playwright.scene-variation.production.config.ts` · `chromium-scene-variation-production` | free-mode-seeded-materials-wave1-base-production, architecture-rise-seeded-materials-production, interior-corner-seeded-materials-production, interior-corner-modernist-preview, interior-corner-guided-lesson-production, interior-corner-seeded-props-production, shelf-swing-seeded-props-production | Production build and Preview at `/` |
| `playwright.scene-variation.subpath-production.config.ts` · `chromium-scene-variation-subpath-production` | free-mode-seeded-materials-wave1-base-production, architecture-rise-seeded-materials-subpath-production, interior-corner-seeded-materials-subpath-production, interior-corner-seeded-props-subpath-production, shelf-swing-seeded-props-subpath-production | Production build and Preview at `/view-camera-simulator/` |
| `playwright.pages-artifact.config.ts` · `chromium-pages-artifact` | pages-artifact, architecture-rise-seeded-materials-subpath-production | Pinned prebuilt Pages candidate served under the deployment subpath. This config also covers `src/tests/e2e/architecture-rise-webgpu-production.spec.ts`. |

The Interior Corner production wrapper imports `src/tests/e2e/interior-corner-guided-lesson.spec.ts`. Changing that ordinary spec also requires the root production run through `interior-corner-guided-lesson-production.spec.ts`. A passing development run leaves the production requirement open.

For the two production Preview configs, use `npm run test:e2e -- --config=<config> --project=<project> --workers=1 <spec-path>`. The Pages lane requires the existing candidate workflow with source, tree and payload verification around the run. Affected neither creates candidates nor imports standalone evidence.

The [selector](../../scripts/local-ci/selection.mjs) also identifies the Still Life qualification builds, render-quality captures, opt-in diagnostics, hardware benchmarks and isolated experiments. These remain manual and unverified locally. Use their existing drivers and feature gates. Mirror Shift retains its dedicated WebGL route. When adding a specialty spec, check the applicable configurations with Playwright discovery and update the selector and its membership tests together.

## Reports and result meanings

Each invocation writes to an ignored, worktree-local directory:

```text
.agents/output/ci-local/<timestamp>-<pid>-<run-id>/report.json
```

The directory is unique per invocation and worktree, so parallel worktrees do not overwrite each other's reports. Runner JSON and Playwright output are stored alongside it. Generated reports are not committed by default.

Each step's stdout and stderr are captured in a mode-0600 local `.log` artifact and included in the report by relative path and SHA-256 digest. Normal output prints a concise step result; add `--verbose` to stream the child output. A failed or incomplete step names its log path. Full logs are never embedded in the JSON report.

The report includes schema version, repository identifier, commit SHA, branch, mode, requested/resolved base, staged/unstaged/untracked paths, source fingerprint, Node/npm/Vitest/Playwright/ESLint/TypeScript/Vite versions, OS/architecture, configured worker setting, exact command arguments, timestamps/durations, runner-derived discovery/execution counts, exit codes, artifact digests, and qualification status. Step results preserve runner identity, execution mode, qualification, expected/actual Playwright configuration and project, selected/discovered identity checks, and parsed runner evidence. It omits the local worktree root and normalizes test file paths to repository-relative paths.

The source fingerprint is SHA-256 over the Git binary diff from `HEAD`, sorted Git status entries, and sorted untracked file names/content (with symlink targets recorded). Untracked files above the 100 MiB fingerprint limit block a complete result. A second snapshot runs after validation. A changed commit, content fingerprint, or staged-state fingerprint makes the overall result `INCOMPLETE`.

Vitest counts come from its JSON reporter: `testResults.length` is the discovered file count; `numTotalTests`, `numPassedTests`, `numFailedTests`, `numPendingTests`, and `numTodoTests` provide case counts; Vitest's suite count is recorded separately. The case totals must reconcile, and explicitly selected files must exactly match the runner's discovered paths. Playwright reports must include flaky counts, configuration identity, actual project identity, and discovered spec paths. When Playwright reports only a spec basename, the runner resolves it against the report's `config.rootDir` and compares the resulting repository-relative path with the exact selected command target. Missing/malformed reporter data or a selection/configuration/project mismatch is `INCOMPLETE`, never estimated from source text. A nonzero failure count remains `FAIL`; skipped, todo, or flaky cases cannot produce a complete PASS.

Qualification aggregation uses only completed Playwright steps with valid evidence. Production Preview requires `playwright.production.config.ts`, the `chromium-production-preview` project, the requested production-preview spec, and a verified pass. Native WebGPU requires the `chrome-native-webgpu` project, the selected native qualification spec's required-backend assertion control, and a verified pass. Ordinary Chromium requires its own Playwright execution and valid report. A requested qualification that did not execute or has incomplete evidence is `INCOMPLETE`; an unrequested qualification is `NOT_RUN`. An earlier passing Vitest or browser step cannot turn an unexecuted qualification into `PASS`.

| Status | Meaning | Exit code |
|---|---|---:|
| `PASS` | Every step in the requested scope executed and passed with no failed, skipped, or flaky runner cases. Focused/core modes still report `repositoryCoverage: partial`. | 0 |
| `FAIL` | A validation command failed. | 1 |
| `INCOMPLETE` | Environment unavailable, source changed during execution, owner-required browser/GPU proof missing, requested qualification not executed, runner evidence malformed, or a selected runner reported skipped/flaky cases. | 2 |
| `NOT_RUN` | No validation was requested or an invalid/empty selection prevented a meaningful scope from being established. A requested browser qualification that cannot execute is `INCOMPLETE`. | 2 |

An incomplete focused report is not a full CI failure; it means the report cannot support a complete claim for the requested contract set. A dirty worktree may pass if its exact content and index state remain stable during the run, but that is a dirty-source result and does not prove the commit alone.

## Compare with GitHub CI

Use the local report to see the exact source and commands exercised, then inspect the PR's actual Required Checks. The authoritative GitHub `ci` job continues to run lint, typecheck, full `npm run test`, ordinary Chromium smoke, production-preview WebGL isolation, M7R evidence integrity, and M7V policy/skip governance. B1 feature-push routing and B2 historical qualification remain unchanged by this PR.

Historical qualification remains automatic for Evidence-sensitive changes and manual full replay remains available through `.github/workflows/historical-qualification.yml`. Historical report replay is separate from current browser/renderer behavior. A local PASS does not satisfy either the Required Check or an applicable historical qualification result.
