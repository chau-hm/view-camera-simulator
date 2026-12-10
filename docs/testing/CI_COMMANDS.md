# CI command reference

This is the canonical interface for developers and agents. The current npm registrations and retained compatibility exceptions are listed below; historical invocations are preserved in their original reports. See [Local CI architecture](LOCAL_CI_ARCHITECTURE.md) for report semantics and [closeout](CI_SIMPLIFICATION_CLOSEOUT.md) for authority and outcomes.

## Tier 1: everyday development

```bash
npm run dev
npm run ci:local:focused -- --tests src/tests/unit/thinLensModel.test.ts
npm run ci:local:focused -- --owner canonical-optics
npm run ci:local:affected -- --base origin/main
npm run ci:local
```

Start the server with `dev`. During implementation choose a real test file or an owner ID from `scripts/local-ci/owners.json` for quick feedback. Fetch the actual intended integration base (use it instead of `origin/main` for an integration-branch PR) and use Affected when the changed scope is understood; it includes committed and worktree changes. Read its report: provisional or unmapped ownership, missing required browser checks, unstable source, or other limitations may make the result `INCOMPLETE`, not a full pass. Inspect changed paths, selected owners and tests, browser contracts and executed/verified evidence, fallback, incomplete reasons, and exact source identity. Provisional or unmapped ownership retains full Vitest fallback and `INCOMPLETE`; a passing fallback does not prove ownership or browser/native qualification. Use `--with-e2e` when mapped owner-required browser coverage is needed. Add explicit browser/native proof where the contract requires it. Run full local CI when appropriate for the change; it covers CSS, lint, typecheck, full Vitest and build, but not browser, historical, or native qualification. GitHub PR validation is independently authoritative. Do not run the full suite after every small iteration.

### Local qualification impact report

From a **trusted tooling checkout**, run this Node 24 command with immutable commit IDs. To inspect another local clone, invoke the trusted script by absolute path with that clone as the working directory. Do not run the target branch’s copy of the tool. The installation and its locally recorded `origin/main` are trust anchors. The policy must be on that main’s first-parent history. The report reads policy modules from that exact commit into a temporary directory and removes them afterwards. Candidate code, manifests and Git blobs are inspection data.

```sh
node scripts/local-ci/qualification-impact.mjs --base "$BASE_SHA" --head "$HEAD_SHA" --policy "$POLICY_SHA"
# Add --json for machine output. Optional --upstream SHA attributes a known stack.
# Optional --merge SHA inspects a locally available two-parent merge with this exact base and head.
```

The three-dot comparison includes deleted and renamed-from paths. The default attribution boundary is the merge-base. An inherited difference needs both unchanged bytes from the parent and a parent-side change witnessed against the fork or a unique parent/policy merge-base. An older canonical base alone does not establish a stack change. Git identity comparisons do not identify the commit that introduced an edit. The report distinguishes ordinary requirements, unknown ownership, named producer inputs, the Mirror source-byte check and exact historical source operands. Only selected registry groups and ordinary registered families are checked for local presence. Other current-suite prerequisites such as A1/A2 acquisition, remote retention, all executed browser evidence and release eligibility remain unassessed.

Exit 0 means the committed comparison ran. It can still report unresolved ownership, missing source or a profile mismatch. Exit 2 means the comparison could not be completed, for example because ancestry is shallow or ambiguous. Each invocation is an immutable snapshot. An optional merge object binds parent identities but does not authenticate a hosted workflow. Nothing is fetched, no refs or source files are written, and no validation is executed. Read the ordinary and applicable historical requirements regardless of the advisory result.

Run `node --test scripts/local-ci/qualification-impact.test.mjs` for synthetic controls. `node scripts/local-ci/qualification-impact-replay.mjs` additionally exercises frozen hosted comparisons when their historical object IDs are present. Neither route qualifies a candidate.

The three exact impact-tool scripts belong to ordinary unit CI. `src/tests/unit/localCiContracts.test.ts` executes the Node controls and checks the receipt comparator against a changed assertion and missing historical objects. Full replay of frozen PR receipts still requires the original local objects. Developers consume the CLI output. The historical runner, issuer and release readers do not consume it. The CLI reads their trusted inputs in the opposite direction. Changes to those inputs retain their existing historical routing, and A2 still applies its own current-candidate dependency profile.

### Vitest worker RPC troubleshooting

Vitest 3.2.7 runs test files in isolated fork workers by default. Its internal
`onTaskUpdate` RPC has a 60-second timeout independent of an individual test's
timeout. A long synchronous operation can prevent a worker from processing an
already-received reply; the test may pass while Vitest correctly exits nonzero
for the unhandled RPC error. The M7M shallow-checkout fixture uses asynchronous
file and child-process operations so the worker can process RPC replies while
it waits. Its evidence checks and 120-second test deadline remain unchanged.
See [Vitest issue #8164](https://github.com/vitest-dev/vitest/issues/8164).

If this error recurs, retain the complete failing log, compare slow individual
cases and worker-blocking synchronous work, and check whether an RPC timed out;
do not interpret passing assertions as a successful suite or raise the ordinary
test timeout as a substitute. Host load or another blocked process can also
produce similar symptoms and should be investigated independently. Focused,
affected and hosted full-suite commands use the same worker configuration.

## Tier 2: specialized validation

`npm run test` is the full Vitest runner; it accepts Vitest arguments. `npm run lint`, `npm run typecheck`, `npm run check:css`, and `npm run build` are individual checks (`build` includes typechecking). `npm run test:e2e` is the low-level Playwright entry point and can run a broad browser suite. `npm run ci:local:e2e` orchestrates full local CI plus the extended serial development E2E suite and may be expensive. Use a specific browser target for the changed contract. Reserve the extended matrix for an explicit packet or reviewed qualification requirement, broad risk that targeted suites cannot reasonably contain, or unbounded browser ownership. `npm run ci:local:core` is a non-authoritative pilot, not a replacement for full Vitest. These commands differ in scope and none substitutes for the authoritative GitHub PR job.

```bash
npm run ci:local:focused -- --e2e-spec src/tests/e2e/smoke.spec.ts
npm run test:e2e -- --config=playwright.mirror-shift-reflection.config.ts --project=chromium --workers=1 --retries=0
npm run ci:local:focused -- --e2e-spec src/tests/e2e/architecture-rise-webgpu-production.spec.ts --production-preview
npm run ci:local:focused -- --e2e-spec src/tests/e2e/architecture-rise-webgpu-validation.spec.ts --native-webgpu
```

Production Preview uses the dedicated production config and checked build by default. The native example sets its mapped `OBSERVER_NATIVE_WEBGPU_REQUIRED=1` assertion control. Native selection uses headed system Chrome, an available native WebGPU environment, and the selected spec's required-backend assertion; skipped or unproven cases are incomplete. Research-specific gates and feature flags may additionally be required: `--native-webgpu` alone does not satisfy them. See [Local CI architecture](LOCAL_CI_ARCHITECTURE.md) and the relevant research report; [C5](TEST_CONSOLIDATION_C5.md) records a blocked native M7G preflight.

The Mirror Shift owner runs the dedicated WebGL reflection config and the existing public lesson cases. Its production-path GPU fixtures require Chromium WebGL2 and float color-buffer readback. Missing capabilities or incomplete Playwright evidence fail qualification. GitHub runs the same owner on relevant PR-head and main changes. Shared aperture-gather changes also select ordinary Ground Glass stability checks. The dedicated browser cases stay outside the pinned M7V inventory.

## Tier 3: research, evidence and maintenance

| Family | Purpose, prerequisites, automation and effects |
| --- | --- |
| `evidence`, retained M7 aliases | Historical replay, checks, captures and normalization; pinned source trees, stored evidence and sometimes browser/native prerequisites apply. Some validators run automatically through [historical qualification](HISTORICAL_EVIDENCE_QUALIFICATION.md) or ordinary CI. Capture/normalization and migration can write artifacts; read the named scripts and family reports before running. No deployment. |
| `render-quality:*` | Research capture, verify and image measurements; needs relevant browser, fixtures and GPU setup. Captures/measurements can write artifacts under render-quality locations. See `docs/render-quality/`; not ordinary CI or deployment. |
| `benchmark:*` | Observer/scene capacity measurements, with appropriate local hardware/browser prerequisites; may produce measurement outputs. See `docs/` and script help. Not ordinary CI or deployment. |
| `dream-loop:*` | Visual capture and guard tooling; needs the scene/server and configured output paths; can write images/reports. See `docs/` and script help. Not ordinary CI or deployment. |
| `*still-life-studio*` | Scene-specific build and browser qualification; requires relevant browser and scene setup, can write build/test output. Not ordinary CI or deployment. |
| `promote:*` | [Release promotion](../../README.md#cicd-and-deployment): preflight checks remote refs; production promotion changes the production branch and can trigger deployment. Requires the release prerequisites and authorization. |
| `preview`, `test:watch` | Interactive local server or Vitest watch mode; no deployment. |

Native renderer research also uses selected `test:e2e` or focused routes with the specific report's environment gates; it is not an unconditional CI claim. Builds and tests may write local outputs. The `build:production-preview:after-typecheck` internal command is consumed by the CI preview config only after its successful typecheck; do not use it as a standalone checked build.

### Evidence interface

```bash
npm run evidence -- list
npm run evidence -- check m7p
npm run evidence -- replay m7f
npm run evidence -- normalize m7o-matrix
npm run evidence -- qualify --all
```

Use `help` for available actions. Arguments after the family are passed in order to the existing operation. `qualify` delegates to the existing historical runner. Some historical records use removed aliases; consult the [migration and compatibility table](EVIDENCE_COMMAND_CONSOLIDATION.md) rather than changing recorded invocations. Captures and normalization may write artifacts; verify their prerequisites and output paths first.

## Complete registered inventory

Each entry below is the literal `package.json` implementation. See the [consolidation report](EVIDENCE_COMMAND_CONSOLIDATION.md) for historical consumers, provenance, and retired alias mappings. CI uses M7R and M7V through their retained exact registrations.

| Command | Implementation |
| --- | --- |
| `dev` | `vite` |
| `build` | `tsc -b && vite build` |
| `build:production-preview:after-typecheck` | `vite build` |
| `build:still-life-studio-qualification` | `tsc -b && vite build --mode still-life-studio-qualification` |
| `evidence:replay:m7e` | `node ./scripts/run-m7e-offline-replay.mjs` |
| `evidence:normalize:m7p` | `node ./scripts/normalizeM7pAssertionSchedulingCapture.mjs` |
| `evidence:normalize:m7q` | `node ./scripts/normalizeM7qLightPeerTraceAb.mjs` |
| `evidence:normalize:m7r` | `node ./scripts/normalizeM7rBroadE2eCapture.mjs` |
| `evidence:check:m7r` | `node ./scripts/run-m7r-evidence.mjs` |
| `evidence:check:m7v` | `node ./scripts/run-m7v-qualification.mjs validate-policy` |
| `evidence:require-approved:m7v` | `node ./scripts/run-m7v-qualification.mjs require-approved` |
| `evidence:require-qualified:m7v` | `node ./scripts/run-m7v-qualification.mjs require-qualified` |
| `benchmark:observer-backends` | `node ./scripts/run-observer-backend-benchmark.mjs` |
| `benchmark:scene-capacity` | `node ./scripts/run-scene-capacity-benchmark.mjs` |
| `benchmark:scene-capacity:hardware` | `node ./scripts/run-scene-capacity-hardware-benchmark.mjs` |
| `dream-loop:capture` | `node ./scripts/dream-loop/capture.mjs` |
| `dream-loop:guard` | `node ./scripts/dream-loop/guard.mjs` |
| `render-quality:rq1:capture` | `node ./scripts/render-quality/rq1-capture.mjs` |
| `render-quality:rq1:check` | `node ./scripts/render-quality/rq1-check.mjs` |
| `render-quality:rq3d:measure` | `node ./scripts/render-quality/rq3d-macro-image-metrics.mjs` |
| `render-quality:rq3a:capture` | `GROUND_GLASS_WEBGPU_FAILURE_INTEGRATION=1 playwright test --config=playwright.rq3a.config.ts --project=chromium --workers=1 --retries=0 --output=docs/render-quality/.rq3a-runs/current src/tests/render-quality/e2e/render-quality-rq3a-capture.spec.ts` |
| `render-quality:rq3e:capture` | `GROUND_GLASS_WEBGPU_FAILURE_INTEGRATION=1 playwright test --config=playwright.rq3a.config.ts --project=chromium --workers=1 --retries=0 --output=docs/render-quality/.rq3e-runs/current src/tests/render-quality/e2e/rq3e-macro-oblique-capture.spec.ts` |
| `render-quality:rq3e:measure` | `node ./scripts/render-quality/rq3e-macro-image-metrics.mjs` |
| `render-quality:rq3f:capture` | `GROUND_GLASS_WEBGPU_FAILURE_INTEGRATION=1 playwright test --config=playwright.rq3a.config.ts --project=chromium --workers=1 --retries=0 --output=docs/render-quality/.rq3f-runs/current src/tests/render-quality/e2e/rq3f-macro-compound-capture.spec.ts` |
| `render-quality:rq3f:measure` | `node ./scripts/render-quality/rq3f-macro-image-metrics.mjs` |
| `render-quality:rq3g:capture` | `GROUND_GLASS_WEBGPU_FAILURE_INTEGRATION=1 playwright test --config=playwright.rq3a.config.ts --project=chromium --workers=1 --retries=0 --output=docs/render-quality/.rq3g-runs/current src/tests/render-quality/e2e/rq3g-macro-bellows-capture.spec.ts` |
| `render-quality:rq3g:measure` | `node ./scripts/render-quality/rq3g-macro-image-metrics.mjs` |
| `render-quality:rq3d:capture-support` | `GROUND_GLASS_WEBGPU_FAILURE_INTEGRATION=1 playwright test --config=playwright.rq3a.config.ts --project=chromium --workers=1 --retries=0 --output=docs/render-quality/.rq3a-runs/support-current src/tests/render-quality/e2e/rq3d-macro-capture-support.spec.ts` |
| `render-quality:rq3a:verify` | `GROUND_GLASS_WEBGPU_FAILURE_INTEGRATION=1 playwright test --config=playwright.rq3a.config.ts --project=chromium --workers=1 --retries=0 src/tests/render-quality/e2e/ground-glass-dof-edge.spec.ts` |
| `render-quality:rq3b:capture` | `GROUND_GLASS_WEBGPU_FAILURE_INTEGRATION=1 playwright test --config=playwright.rq3a.config.ts --project=chromium --workers=1 --retries=0 --output=docs/render-quality/.rq3b-runs/current src/tests/render-quality/e2e/rq3b-nonparallel-illumination-capture.spec.ts` |
| `render-quality:rq3b:gpu-verify` | `GROUND_GLASS_WEBGPU_FAILURE_INTEGRATION=1 playwright test --config=playwright.rq3a.config.ts --project=chromium --workers=1 --retries=0 --output=docs/render-quality/.rq3b-runs/current src/tests/render-quality/e2e/ground-glass-natural-illumination-gpu.spec.ts` |
| `render-quality:rq2:capture` | `node ./scripts/render-quality/rq1-capture.mjs --profile rq2` |
| `render-quality:rq2:check` | `node ./scripts/render-quality/rq1-check.mjs --profile rq2` |
| `test` | `node ./scripts/test.mjs` |
| `test:watch` | `vitest` |
| `test:e2e` | `playwright test` |
| `test:e2e:still-life-studio` | `playwright test --config=playwright.still-life-studio.config.ts` |
| `test:e2e:m7j-renderer` | `playwright test --project=chromium-renderer-serial --no-deps --workers=1 --retries=0 --reporter=list,json` |
| `lint` | `eslint . --max-warnings=0` |
| `typecheck` | `tsc -b` |
| `check:css` | `node ./scripts/check-css-structure.mjs` |
| `ci:local` | `node ./scripts/ci-local.mjs` |
| `ci:local:e2e` | `node ./scripts/ci-local.mjs --with-e2e` |
| `ci:local:focused` | `node ./scripts/ci-local.mjs --mode=focused` |
| `ci:local:affected` | `node ./scripts/ci-local.mjs --mode=affected` |
| `ci:local:core` | `node ./scripts/ci-local.mjs --mode=core` |
| `promote:preflight` | `node ./scripts/promote-production.mjs -- --check` |
| `promote:production` | `node ./scripts/promote-production.mjs` |
| `preview` | `vite preview` |
| `evidence` | `node ./scripts/evidence.mjs` |

Release candidate inspection and qualification use `node scripts/release-candidate.mjs
list`, `qualify --latest`, or `qualify --source <full-sha>` (with the same
script path). They do not build or deploy. The direct six-identifier
`scripts/release-artifact-qualify.mjs` interface remains available.

### A2 historical test sources

Hosted `npm test` verifies and prepares the reviewed A2 Git objects before
starting Vitest. In a fresh local checkout, run
`node scripts/fetch-a2-test-sources.mjs` from the canonical repository before
running the full suite or the A2 source-difference and Mirror Shift profile
tests. Local test runs remain offline.

Preparation fetches missing objects by exact commit SHA, verifies their trees
and required blobs, and leaves the checkout and named refs untouched. It can
be repeated after Git prunes unreachable objects. If the remote stops serving
a pinned object, the preflight fails and identifies the affected revision.
A2 retained-capture assessment still applies its original source-ancestry and
exact-diff rules in the appropriate capture history.
