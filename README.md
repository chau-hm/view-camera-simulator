# View Camera Simulator

View Camera Simulator is a web-based interactive learning tool for
understanding large-format view-camera movements, focusing, viewpoint,
framing, perspective geometry, and plane-of-sharp-focus control. Learners
compare changes through an interactive 3D scene, the Ground Glass, 2D
geometry, and learner readouts.

The simulator is an instructional visualization rather than a physically exact
camera model or a ray tracer. Its purpose is to make important photographic
relationships observable and comparable.

## What it teaches

The simulator separates four relationships that are often bundled together:

- **Viewpoint** — moving the whole camera changes the physical position from
  which the subject is observed. It may change perspective relationships,
  parallax, and which subject surfaces are visible.
- **Framing** — where the subject appears in the image or Ground Glass.
  Front or Rear standard translation can change framing without relocating
  the whole-camera viewpoint. Rise and Shift primarily demonstrate this
  framing control while the viewpoint remains fixed.
- **Perspective geometry** — the projected relationships visible in the
  image. Viewpoint changes and film-plane orientation can affect this geometry,
  while a framing change alone does not automatically mean that perspective
  changed.
- **Plane of sharp focus** — the plane rendered sharply by the simulator's
  instructional optics model. Front Tilt and Front Swing rotate lens-plane
  orientation to control this plane; it is not the same as depth of field.

The broader practice is **perspective control**, not a promise that every
movement performs a universal “perspective correction.” Whole-camera movement,
Front-standard movement, and Rear-standard movement are taught as different
physical actions. Front and Rear focusing are compared separately. Rear
angular movement changes the film-plane relationship and can alter projected
geometry as well as focus-plane relationships.

See [the canonical learning model](docs/LEARNING_MODEL.md) for the complete
pedagogical and terminology reference.

## Learning experience

The simulator has two scene-specific modes:

- **Free Practice** is exploratory. It provides scene-aware teaching guidance,
  live observations, and learner readouts without a scored task. The anatomy
  entry uses this route for its explanatory Lesson 0 walkthrough.
- **Guided Task** provides an explicit objective, requirements, allowed
  controls, live criterion feedback, and a completion summary. Guided Tasks
  are available only for the scenes listed below that support them. Some
  scenes group several Guided Tasks into a staged guided lesson.

The application currently supports English (`en`) and Hong Kong Traditional
Chinese (`zh-HK`). The Language Selector is available in both the normal site
header and the simulator header, and the locale preference persists while
navigating. Translated learner-facing content is presentation-only; routes,
scene IDs, task IDs, and evaluator facts remain locale-neutral. See the
[internationalization contract](docs/I18N.md) for details.

That contract uses `大片幅相機` for large-format camera, `相機移軸` for
camera movements, and `整部相機移動` for whole-camera movement. Generic
Front/Rear standard adjustment remains `調整前組／後組`, while Front/Rear
focusing remains `前組／後組對焦`.

## Teaching scenes

The public catalog currently presents these scenes in learning-domain groups.
Within each group, scenes follow the canonical catalog order:

| Group | Scene | Learning purpose | Available mode(s) |
| --- | --- | --- | --- |
| Foundations | **Lesson 0 — Meet the View Camera** | Identify the major physical parts of a conceptual view camera and connect the controls to those parts. | Free Practice (anatomy lesson) |
| Foundations | **Understanding Camera Movements** | Understand how whole-camera movement and Front/Rear standard movements affect viewpoint, framing, perspective geometry and the Ground Glass image. | Free Practice |
| Foundations | **Focus Fundamentals — Two Targets** | Understand how Front and Rear focusing differ when focusing across two depths of the same object. | Free Practice |
| Core Movements | **Architecture Rise** | Understand how Front Rise changes framing while a level camera keeps verticals parallel. | Free Practice + Guided Task (`rise-01`) |
| Core Movements | **Table Tilt** | Understand how Front Tilt changes the plane of sharp focus across subject depth. | Free Practice + Guided Task (`tilt-01`) |
| Core Movements | **Shelf Swing** | Understand how Front Swing changes the plane of sharp focus across subjects arranged diagonally in depth. | Free Practice + Guided Task (`swing-01`) |
| Core Movements | **Mirror Shift** | Understand how Front Shift can restore framing without restoring the original viewpoint or parallax. | Free Practice + Guided Task (`mirror-shift-01`) |
| Combined Movements | **Oblique Tabletop** | Understand why an inclined subject plane needs both Tilt and Swing components to align the plane of sharp focus. | Free Practice + Guided Task |
| Combined Movements | **Oblique Architecture** | Combine Front Rise and Front Swing to frame an oblique building while keeping verticals parallel and the receding façade sharp. | Free Practice + Guided Task |
| Combined Movements | **Architecture + Foreground** | Frame level architecture while using foreground depth to study focus-plane alignment and depth of field. | Free Practice + Guided Task |
| Combined Movements | **Interior Corner — Rise + Swing** | Use Front Rise for level composition, then Front Swing, Focus, and Aperture to study a receding wall. | Free Practice + Guided Task |

The catalog and its public order are defined in
[`src/app/publicScenes.ts`](src/app/publicScenes.ts). Scenes with a staged
guided lesson expose their current sequence through that catalog; this table
intentionally omits the detailed task registry.
The future Macro Photography group remains hidden until it has a published scene.

## Current scope

The current learner-facing scope includes:

- whole-camera viewpoint movement and its perspective/parallax consequences;
- a conceptual Front and Rear standard model, with public controls exposed by
  lesson: Front Rise, Front Shift, Front Tilt, and Front Swing where relevant;
- Front/Rear Tilt and Front/Rear Vertical Framing comparisons in Understanding
  Camera Movements, plus Front/Rear focusing in Focus Fundamentals;
- Mirror Shift's comparison of whole-camera lateral position and Front Shift;
- focus and aperture controls where a scene exposes them, including the fixed
  f/32 comparison in Focus Fundamentals;
- plane-of-sharp-focus and depth-of-field visualization using instructional
  optical calculations and circle-of-confusion-based sharpness/blur feedback;
- Ground Glass raw/upright inspection, zoom/pan interaction, and aperture-
  dependent relative illuminance in the render-to-texture scenes;
- teaching lighting, shadows, and focus-friendly surface detail that keep
  movement and focus differences observable in the 3D scenes;
- synchronized 3D scene, Ground Glass, 2D geometry, and learner-readout views;
- finite simulator lens coverage shown as an Image Circle on a parallel film
  plane or as a Coverage Footprint on a tilted film plane; Rise/Shift and Macro
  extension demonstrate how framing uses that coverage;
- exploratory Free Practice and scene-specific Guided Tasks.

Coverage is a lens property separate from focal length. The published 90, 105,
120, and 150 mm simulator teaching profiles share an approximately 217.963 mm
infinity reference Image Circle by design; those angles are not manufacturer
data, and unknown focal lengths still use an unbounded compatibility fallback.
Natural-illumination falloff is separate from finite coverage. See
[the learning model](docs/LEARNING_MODEL.md)
and [the current optics architecture](docs/SDD.md#91-lens-specification-and-coverage-contract)
for the full teaching and implementation contracts.

The underlying camera model contains more state than any one public lesson
exposes. The public catalog is therefore not a claim that every mechanical
movement of every real view-camera design is available in every scene.

The simulator does not attempt to reproduce every mechanical movement of every
real view-camera design. It also does not model a specific camera brand,
provide photorealistic or physically exact ray-traced optics, or provide user
accounts, cloud persistence, or multiplayer features.

## How the simulator works

- React and TypeScript provide the application and learning surfaces.
- Three.js and React Three Fiber provide the interactive 3D visualization.
- A shared camera and scene state drives the 3D scene, Ground Glass, 2D
  geometry, learner readouts, and Guided Task evaluation.
- The Ground Glass reflects the current camera and scene state through the
  simulator's render-to-texture pipeline, including the current focus and
  aperture-dependent presentation.
- 2D geometry diagrams expose the relationships being taught.
- Zustand holds simulator state, while the task and evaluation layer powers
  Guided Tasks.
- i18next and react-i18next provide the English and `zh-HK` presentation
  layer.

## Tech stack

- TypeScript
- React
- Vite
- Three.js and React Three Fiber
- Zustand
- i18next and react-i18next
- Vitest
- Playwright

## Documentation map

### Current references

- [README.md](README.md) — current project orientation and capabilities.
- [docs/LEARNING_MODEL.md](docs/LEARNING_MODEL.md) — canonical current
  pedagogical model and terminology.
- [docs/I18N.md](docs/I18N.md) — current localization architecture and
  `zh-HK` terminology contract.
- [AGENTS.md](AGENTS.md) — repository-level coding-agent and workflow rules.
- [docs/AI_AGENT_WORKFLOW.md](docs/AI_AGENT_WORKFLOW.md) — proportional
  coding-agent workflow and review handoff guidance.
- [src/app/publicScenes.ts](src/app/publicScenes.ts) — current public scene
  catalog, order, modes, and Guided Task IDs.

### Historical MVP planning

- [docs/PRD.md](docs/PRD.md)
- [docs/SDD.md](docs/SDD.md)
- [docs/Spec.md](docs/Spec.md)
- [docs/TASK_INVENTORY.md](docs/TASK_INVENTORY.md)
- [docs/ATOMIC_TASK_INVENTORY.md](docs/ATOMIC_TASK_INVENTORY.md)

These documents preserve the original MVP v0.1 baseline. They are historical
records, not current product specifications; use the README and current
references above for present-day orientation.

### Specialized references

- [docs/SHELF_SWING.md](docs/SHELF_SWING.md) — specialized Shelf Swing scene,
  calibration, route, and rendering note.
- [docs/UNDERSTANDING_CAMERA_MOVEMENTS_PROVISIONAL_CALIBRATION.md](docs/UNDERSTANDING_CAMERA_MOVEMENTS_PROVISIONAL_CALIBRATION.md)
  — provisional instructional calibration record for the camera-movement
  comparison scene.

## Development

Install dependencies and start the development server:

```bash
npm install
npm run dev
```

For quick feedback while implementing a change, run a focused test:

```bash
npm run ci:local:focused -- --tests src/tests/unit/<test-file>.test.ts
```

Use `npm run ci:local:affected -- --base origin/main` for mapped changes and inspect the report for incomplete ownership or required browser proof. Run `npm run ci:local` for full local CSS, lint, typecheck, Vitest and build validation when appropriate. GitHub PR CI independently runs the authoritative application checks. See the [command guide](docs/testing/CI_COMMANDS.md) for owner selection, browser qualification and specialized commands.

## CI/CD and deployment

The [Pages workflow](.github/workflows/pages.yml) runs CI for pull requests
and pushes to branches. Its CI job runs lint, type-check, and unit/integration
tests. `main` is the development and integration branch.

Only [Exact Pages release](.github/workflows/release-single.yml) on canonical
`main` is supported for publication. Follow the [owner procedure](docs/AI_AGENT_WORKFLOW.md#12-exact-pages-release)
for the exact request, writer exclusion and recovery. Merge and release require
separate decisions. Authorize tag, Release and asset writes before dispatch.
The later `github-pages` approval gates deployment only.

This revision refuses production-branch deployment and `npm run promote:production`.
Older copies can still write. Keep the legacy ref unchanged. `npm run promote:preflight`
only diagnoses merge compatibility.

The Pages build uses the repository-name base path and copies `dist/index.html`
to `dist/404.html` for SPA deep-link fallback.

### Pages artifact pilot

The separate manual `Pages artifact pilot (non-publishing)` workflow builds a
candidate from its selected workflow revision. It has read-only repository
permissions and cannot deploy or update production. A candidate from a feature
branch is not a main release, and a successful pilot is neither ordinary CI nor
cumulative release qualification. Main integration does not deploy.

With Node 24, installed dependencies, a clean committed tree, and no `VITE_*`
or conflicting `NODE_ENV` overrides, prepare and verify a candidate locally:

```bash
node scripts/pages-artifact.mjs prepare /tmp/pages-candidate
node scripts/pages-artifact.mjs pin /tmp/pages-candidate /tmp/pages-identity.json "$(git rev-parse HEAD)" "$(git rev-parse HEAD^{tree})"
VCS_PAGES_ARTIFACT=/tmp/pages-candidate/payload npm run test:e2e -- --config=playwright.pages-artifact.config.ts --project=chromium-pages-artifact --workers=1
node scripts/pages-artifact.mjs verify-pinned /tmp/pages-candidate /tmp/pages-identity.json "$(git rev-parse HEAD)" "$(git rev-parse HEAD^{tree})"
```

The destination must not already exist. Preparation runs the checked build
(`tsc -b` and one Vite production bundle) with the repository-name base, then
copies `index.html` to `404.html`. Preview serves the existing payload and does
not build. Its server serves the fallback body for deep links; a dedicated browser test
requests the HTTP 404 response Pages uses. Existing root-based renderer tests
are redirected to the subpath and use a successful SPA fallback response. Existing root
Preview coverage remains independent. This server is a focused test harness,
not a complete GitHub Pages hosting emulator. Before Preview, the pilot pins
the complete manifest SHA-256, source and tree, schema, base, payload digest,
file count and size in a separate file outside the candidate. After Preview it
recomputes and compares all identities before upload. This detects accidental
mutation, including a coordinated manifest and payload replacement; it does
not defend against a compromised runner controlling the pin itself. Its JSON
result records content integrity, not release authorization.

The version 1 manifest is outside the public payload. It records source commit
and tree, build configuration, Node and lockfile identity, optional run
identity, and sorted regular-file paths, sizes and SHA-256 hashes. The content
digest is SHA-256 of the UTF-8 JSON serialization of that file array. It does
not hash itself or transport archive metadata. The verifier rejects content,
source, schema, and unsupported filesystem-entry mismatches. The manifest is a
producer claim: a future deployment gate must independently check the trusted
repository, exact source/tree, producing run and attempt, successful relevant
jobs and cumulative qualification, and compare the verified content after
safe extraction. Reject traversal, links, unexpected entries, missing or expired
artifacts, and any digest mismatch before deployment; never rely on an artifact
name or an upload/download warning as authorization.

The pilot uploads only the candidate directory with hidden files included,
so `.nojekyll` and files inside `.well-known` are retained. Other hidden entries,
environment files, credential names, private-key extensions, links and other
unsupported types are rejected;
the candidate root allows only the payload, manifest and validation metadata.
After upload the pilot downloads that artifact ID into a fresh directory and
compares its manifest and complete contents with the original pin. The focused
integrity and workflow-contract tests also run in ordinary `npm run test`.

GitHub Actions retains `pages-candidate-<run-id>-<attempt>` for 30 days.
Retention is finite and does not provide rollback storage. After this workflow is
merged to the default branch, dispatch **Pages artifact pilot (non-publishing)**
from Actions on `main` (or run `gh workflow run pages-artifact-pilot.yml --ref main`),
then inspect its source/tree, pin, Preview, upload and fresh-download verification,
result, and lack of deployment. The pilot is a diagnostic, not a release
authorization. Main CI prepares its own candidate; neither path reduces the
existing production CI or establishes a deployable release.

The exact-source historical qualification command and its non-publishing
boundary are described in the [historical qualification guide](docs/testing/HISTORICAL_EVIDENCE_QUALIFICATION.md#exact-source-release-qualification).
It requires the reviewed Release B preflight and rejects code missing from fetched main, untracked at HEAD, or locally modified. Neither preflight nor historical qualification authorizes
production deployment.

### Trusted artifact preflight

Release B provides a **non-publishing** preflight for an explicitly selected
source, successful main CI run and attempt, successful artifact-pilot run and
attempt, and retained artifact ID. It neither deploys nor performs cumulative
production release qualification. With Node 24, Python 3, authenticated `gh`
with read access to repository contents and Actions, and a freshly fetched
`origin/main`, run:

```bash
git fetch origin
node scripts/release-artifact-preflight.mjs \
  <source-commit-sha> <ci-run-id> <ci-attempt> \
  <producer-run-id> <producer-attempt> <artifact-id>
```

Standard output is a JSON result; standard error provides the operator summary
or a failure reason. A successful result is `RELEASE_PREFLIGHT_VERIFIED`,
`RELEASE_QUALIFICATION_PENDING`, `NOT_DEPLOYED`. An unsuccessful preflight
returns nonzero. No application build or production ref change takes place.

The policy checks the canonical repository, authoritative main ancestry, exact
source tree and pinned reviewed workflow definitions, exact run IDs, attempts,
events, branches, required job and step conclusions. Workflow IDs and Git blob
identities are intentionally narrow; an independently reviewed policy update is
required when those workflows change. Successful jobs and main source history
are trusted; this is not protection against a compromised GitHub service,
runner or authorized modification of source and supporting scripts.

The selected artifact must be unexpired and associated with the producer run.
The producer's successful job must bind its artifact ID to both the original
pre-Preview identity and retained identity. Preflight obtains the four evidence
logs by exact job and step number through GitHub's step-log API, after verifying
the run attempt and successful named steps. Missing or ambiguous step numbers
or unavailable logs fail closed; whole-job output without step attribution is
not accepted. The downloaded archive must match
GitHub's exact size and SHA-256; a bounded temporary extraction rejects unsafe
paths, duplicate paths, links and unsupported entries. The Release A verifier
then compares the entire retrieved candidate with the **original logged pin**,
including source, tree, manifest and payload digests; it checks validation
metadata, producing run/attempt and the source lockfile. Staging is removed on
completion. Missing logs, expired artifacts, inaccessible runs, changed workflow
policy, main movement during verification, and any identity mismatch fail closed.
Actions artifact retention is
finite; this preflight is not rollback storage, cross-run deployment or release
approval.

Archive names are preserved exactly, but before creating the extraction
directory the extractor compares every file and directory prefix using Unicode
NFD, case folding, and NFD again. It rejects aliases rather than renaming them,
including file/directory collisions and differing case or Unicode spellings of
the same directory. As a conservative Windows-compatible subset it also rejects
reserved device names, colon and other forbidden punctuation, and trailing dots
or spaces. This policy covers those portability hazards; it does not claim to
model every filesystem's naming rules. Archives remain bounded to 10,000 entries,
512 MiB expanded, and 128 MiB transport, with regular files only.

Each required job must belong to the selected run, attempt and source, and all
required steps must have succeeded within that attempt. A partial rerun without
complete attempt-specific evidence is rejected rather than reconstructed from
other attempts. [Producer policy](scripts/release-candidate-eligibility.mjs) pins matching
workflow and build profiles, including the original A2 producer and its
successor with legacy deployment removed. Both require the reviewed historical
workflow, A2 caller and successful gate. New versions need independent review.

### Main CI release candidate selection

For an integrated Main push, the exact preflight selector is the full source
SHA, Main run ID, attempt and artifact ID. Supply that run and attempt for
both CI and producer in the existing six-argument preflight. The trusted
repository and workflow, profile, artifact name, ZIP digest and original
payload pin come from policy and authenticated reads. A matching site digest
cannot substitute for the source or for the four producer logs.

The separate qualified reader takes the issuer run, attempt and qualified
artifact ID. It authenticates the issued evidence and checks invalidation.
The caller still has to bind the returned source and record to its request,
check current eligibility and seek protected approval. Neither direct check
publishes. PC6 requires exact inputs even when discovery reports a candidate.


A successful canonical main push produces a Pages candidate after ordinary CI,
using the same checked source and typecheck. Root Production Preview remains a
separate bundle. The Pages bundle uses the after-typecheck profile, is tested
as a prebuilt subpath payload, pinned, uploaded for 30 days and verified after
a fresh download. Main CI does not deploy. The standalone pilot remains a checked
diagnostic producer; older reviewed two-run candidates are still supported.

```bash
git fetch origin
node scripts/release-candidate.mjs list
node scripts/release-candidate.mjs qualify --latest
node scripts/release-candidate.mjs qualify --source <full-source-sha>
node scripts/release-candidate.mjs qualify --latest --json --report /tmp/release-qualification.json
node scripts/release-artifact-qualify.mjs <source-sha> <ci-run> <ci-attempt> <producer-run> <producer-attempt> <artifact-id>
```

Interactive terminals receive a concise summary; redirected output remains JSON.
Use `--summary` or `--json` to choose explicitly. `--report` writes the complete
JSON result to a new file and refuses to overwrite an existing path. These output
options do not authorize deployment.

Selection and trusted preflight share one metadata eligibility contract. A
demonstrably ineligible revision can be skipped; missing, incomplete or
ambiguous required evidence is `UNVERIFIED` and stops selection. The selected
source, run attempts, artifact and transport identity are pinned before
preflight; any subsequent mismatch stops without fallback.
Explicit selection acquires detailed evidence only for the requested source.
Latest selection evaluates first-parent sources in order, stopping on relevant
unverified evidence or on the first eligible source; unrelated older details
are not fetched. Initial run and artifact inventories must have consistent counts
and unique valid IDs. These checks detect pagination inconsistencies but do not
make a concurrently changing GitHub inventory an atomic snapshot.

Selection follows first-parent main history, reports an older selection and
uses reviewed workflow and source build-profile blobs. Profile changes require
independent policy review; unknown profiles fail closed. It prefers a same-run producer for a given
source, then newer run and attempt IDs. The selected artifact is pinned before
trusted verification; verification failure stops rather than silently choosing
another. Unknown, expired, incomplete or mismatched evidence fails closed.
The trusted orchestration requires the reviewed tooling on fetched main, so
the proposed new policy cannot authorize a candidate before this PR merges.
Neither qualification nor artifact retention authorizes publication; short-lived
Actions retention is not a rollback strategy.

After merge, dispatch no pilot for acceptance: inspect the actual main push CI,
its run and attempt, typecheck, candidate build, original pin, browser validation,
upload ID and fresh-download verification; run the selector and historical
qualification against that retained artifact, and verify production is unchanged.
D1 adds a manually dispatched, canonical-main-only preparation workflow. It
checks the exact selected candidate again, executes historical qualification,
packages only its pinned public payload using `actions/upload-pages-artifact@v3`,
then downloads the resulting artifact by ID and verifies its archive and file
identity. The workflow uses read-only repository permissions, does not attach
the production environment, and cannot publish. Its report and Pages artifact
are temporary Actions artifacts, not durable releases or deployment authority.

After this workflow is merged, qualify an exact candidate and generate the
dispatch command without transcribing identifiers:

```bash
git fetch origin
node scripts/release-candidate.mjs qualify --source <full-source-sha> --json --report /tmp/release-candidate.json
node scripts/release-preparation-request.mjs /tmp/release-candidate.json
```

For the already accepted integrated candidate, the first post-merge acceptance
can instead dispatch its exact identifiers without repeating local qualification:

```bash
gh workflow run release-preparation.yml --repo chau-hm/view-camera-simulator --ref main \
  -f source_sha=5015b7d239cb0be8d2767e187d03718209c59ab4 \
  -f ci_run=46158070844 -f ci_attempt=1 -f producer_run=46158070844 \
  -f producer_attempt=1 -f artifact_id=15268254453
```

This request is not qualification or deployment authorization. The workflow
independently verifies all evidence. Its checkout accepts only the canonical
HTTPS origin and normalizes it to the reviewed `.git` form before verification.

Run the printed command to dispatch `release-preparation.yml` from main. The
report is only a request; hosted preparation independently verifies its six
identifiers and does not trust the caller’s qualification. Check the workflow
summary and `release-preparation-<run>-<attempt>` report, the actual Pages
artifact ID, original and packaged content digests, historical validator and
source-pin results, and `NOT_GRANTED` / `NOT_DEPLOYED`. Verify the production
ref remains unchanged. Hosted acceptance is post-merge; local package checks do
not establish action-produced archive acceptance.

<details>
<summary>Historical migration notes only — superseded issuer, cutover and recovery commands</summary>

**Do not execute these instructions.** The standalone qualification, retention
and Deploy Production workflows were disabled at the transition review.
The [current procedure](docs/AI_AGENT_WORKFLOW.md#12-exact-pages-release)
supersedes all commands and settings below.

### Qualified artifact contract (non-publishing)

A Main CI candidate is validated, but is not yet historically qualified. The
manual `qualified-artifact.yml` issuer independently verifies the selected
candidate and ordinary CI, then runs the existing full exact-source historical
qualification. When a reviewed exact-source main run executed browser lanes, it records and
reuses those lanes and their step logs; it executes any missing Mirror Shift or
ordinary Ground Glass lane against a detached checkout of that exact source. Individual push routing and a skipped browser
step do not prove cumulative browser coverage. Source-era archival limitations
remain explicit. Current issuer policy supports the reviewed Mirror Shift era;
older candidates remain on the D1 path.

After this workflow is merged, use `node scripts/release-candidate.mjs request
--latest` or `request --source <full-source-sha>` to resolve a candidate and
print the exact dispatch command. The request is not qualification; the hosted
issuer independently verifies its identifiers. A successful
run retains `qualified-pages-<run>-<attempt>` for 30 days, including the
original candidate and complete qualification report. Then, in a clean, fresh
canonical main checkout, verify the exact issuer run and retained artifact:

```bash
git fetch origin
node scripts/qualified-artifact-verify.mjs <issuer-run> <attempt> <qualified-artifact-id>
node scripts/qualified-artifact-verify.mjs list
node scripts/qualified-artifact-verify.mjs --latest
node scripts/qualified-artifact-verify.mjs --source <full-source-sha>
```

Verification authenticates GitHub's canonical repository, the issuer workflow
identity, the exact successful run, attempt, required job and steps, and the
retained artifact association. The issuer commit must be on canonical main's
first-parent history. Authorized main writers and GitHub's authenticated run
metadata are trusted; this is not an attestation against a compromised runner
or administrator. The supported record schema is version 1; unknown versions
fail closed. Historical policy files are not pinned by the verifier, so ordinary
policy changes do not invalidate existing records. Explicit reviewed invalidation
remains effective.

Qualified discovery opens each unexpired retained archive to identify its source
and detect revocation; the current single-archive format requires those downloads.
It verifies only the selected payload for `--source` and `--latest`, then checks
that its record identity still matches the discovery result. A known revoked
record is reported by `list` and excluded from selection. An unreadable record
whose source cannot be established stops discovery; a selected verification
failure never causes fallback. Expired records are reported separately. API
pagination count and uniqueness checks cannot provide an atomic snapshot.

Verification does not rerun historical validators, fetch their pins, create a
source worktree, install dependencies, rebuild, or compare an old candidate
against later historical policy. Actions retention is finite, and this is not
durable production storage. Pending candidates remain visible through
`release-candidate.mjs list`. A record cannot authorize deployment. Successful
PR CI does not establish hosted issuance: after merge, dispatch the canonical
issuer for a real validated candidate, inspect its evidence, repeat exact
read-only verification and qualified-only selection, and confirm no rebuild,
requalification, deployment authorization, or production change.

### Retained release preparation (non-publishing until cutover)

After this workflow is merged, select a qualified candidate to retain by opening
**Retain or rehearse a qualified Pages release**, choosing `retain`, and
optionally providing its full source SHA (blank selects the latest qualified
source). The workflow verifies the qualified Actions artifact, preserves its ZIP
unchanged, and creates a draft then published GitHub Release with
an annotated `vcs-<source-sha>` tag pointing to that source and
`qualified-pages.zip` and `release.json`. The tag binds the descriptor, archive,
record and retention-run identities. A draft,
failed retention or conflicting existing release is not accepted. The original
qualified Actions artifact must still be available when retention starts.

Before publishing the draft, retention downloads both uploaded assets and checks
their exact bytes, digests, inventory, tag binding and invalidation policy. It
then reads back the published release and checks the same identities again.
Publication alone is not completed retention: the originating workflow must also
finish successfully. A duplicate completed release is verified and never
overwritten.

If retention is interrupted, inspect the failed workflow run, exact annotated
tag and binding, release draft state and uploaded asset identities, and check
whether that release was ever successfully retained or deployed. An orphan tag,
incomplete or unpublished draft, or uncertain published release requires manual
investigation. Do not automatically adopt, overwrite or delete it. Any deletion
of a draft, tag or release requires separate operator review and authorization;
a failed run alone does not authorize deleting a published release.
For example, use `gh run view <run-id> --repo chau-hm/view-camera-simulator`,
`gh api repos/chau-hm/view-camera-simulator/git/ref/tags/<tag>` followed by
`gh api repos/chau-hm/view-camera-simulator/git/tags/<tag-object-sha>`, and
`gh api repos/chau-hm/view-camera-simulator/releases/tags/<tag>` to inspect
the binding and assets. Inspect the repository's deployment history before
deciding whether a release was used. An unavailable API response is not proof
that a tag or release is absent.

To rehearse an existing release, dispatch the same workflow with `operation`
`rehearse` and its exact `release_tag`. For a prospective rollback, select
`intent: redeploy` and supply the run ID and exact attempt of a previous
successful deployment of that exact release and payload. The workflow authenticates the canonical
retention run and GitHub Release metadata, checks current invalidations,
verifies the retained ZIP and content, and checks the actual Pages upload after
retrieval. It does not rerun qualification or rebuild. Rehearsal grants no
deployment authority. Preparing a package is not a successful deployment.

The release verifier no longer needs the original Actions artifact or original
issuer logs after retention, but does require the retention run and job metadata
to remain available. GitHub Releases are mutable unless separately protected:
authorized release writers and canonical workflow changes are trusted, and
asset digests and an annotated tag do not make mutable releases or tags immutable.
GitHub immutable releases could strengthen protection if separately enabled;
this change neither verifies that account setting nor enables it. Deletion of
retention metadata, a release, or an asset fails closed. GH Actions provides finite staging
retention; GitHub Releases are the selected durable storage, subject to those
administrative limits.

**Publication is disabled until the activation variable is separately set.** Before a later
cutover, separately configure and review `github-pages` approval and branch
rules, reconcile concurrency and authority with the legacy `production`
workflow, and authorize the exact release, source and payload digest shown in
the workflow summary. At review time the environment allowed only the
`production` branch and had no required reviewer; this main-only workflow cannot be enabled without a
separately authorized branch-policy and approval change. A future enabled
deployment rechecks release and invalidation after
approval, verifies the exact same-run Pages package, deploys it, and checks the
public index; failed or unresolved outcomes require investigation before another
publication. Previous successful deployments are checked using GitHub run and
job evidence. The legacy production payload has no known retained exact archive,
so exact rollback to it is not established. Do not retire the legacy path until
actual retention, hosted rehearsal, publication and redeployment are accepted.
Rehearsal stays non-publishing. Cutover must reconcile uncertain deployments
from earlier attempts before enabling deployment.

Canonical hosted acceptance after merge: first dispatch `retained-release.yml`
with `operation=retain` and the selected qualified source while the original
artifact is available. Verify the completed run and GitHub Release assets. Then
dispatch the same workflow with `operation=rehearse`, `intent=deploy` and the
exact resulting release tag, and verify the retrieved Pages package digest,
`NOT_GRANTED` and `NOT_DEPLOYED`. No production publication or settings change
is part of this acceptance. A later first publication and a subsequent verified
redeployment each require separate authorization. For the already verified
candidate, while it remains available, the explicit post-merge commands are:
First verify exact-source selection still resolves to qualified artifact
`15387829800` and its accepted record and archive digests. If another
qualification would be selected for that source, stop and resolve the intended
identity before dispatch.

```bash
gh workflow run retained-release.yml --repo chau-hm/view-camera-simulator --ref main \
  -f operation=retain -f intent=deploy -f source_sha=b378977a5eb60702e60c49b649b7c02f6b083801
gh workflow run retained-release.yml --repo chau-hm/view-camera-simulator --ref main \
  -f operation=rehearse -f intent=deploy -f release_tag=vcs-b378977a5eb60702e60c49b649b7c02f6b083801
```

Run the second command only after the retention workflow has completed
successfully and its release and asset identities have been inspected.

A local
non-publishing content check is available with `node scripts/release-pages-rehearsal.mjs
<candidate-directory> <independent-pin.json>`; it packages and rechecks a tar
from an already verified retained candidate. This check does not independently
verify provenance, test the GitHub Pages upload action, provide durable retention,
or authorize deployment. The original producer identity must be established
independently by trusted preflight.

### Artifact publication cutover (separate authorization required)

#### Ordinary release: Deploy Production

Open **Actions → Deploy Production**, choose `deploy` and the version, then run
the workflow. `latest` means the exact canonical main source at dispatch, not
the latest older successful build: if that source lacks a validated candidate,
the request stops. Choose `source` with a full SHA or `release` with an exact
retained tag for an older version. `plan` is non-publishing and does not dispatch
child workflows. Read the Job Summary for the exact retained release and Pages
package. On the same Deploy Production run, select **Review deployments**,
select `github-pages`, then approve and deploy. Confirm `DEPLOYMENT_VERIFIED`
after public byte verification. The run waits for approval and completes
successfully only after verified publication.

Existing retained releases are verified and reused without rebuilding or
qualification; an existing qualified archive is retained without requalification.
First-time qualification can take substantially longer. Rehearsal is optional.
The existing Qualified Artifact and Retained Release workflows remain available
for advanced operations, including redeployment and incident recovery. Parent
concurrency limits overlapping requests but cannot cancel or lock separately
dispatched qualification and retention runs. Inspect those runs before a
fresh request if a dispatch response is uncertain. Completed evidence can
be reused. If publication has started, inspect the publication job and
reconcile any uncertain outcome before retrying.

If qualified-artifact page counts disagree, the parent discards the inventory
and reads it again within a fixed budget. This includes a single unchanged
row repeated at an adjacent page boundary when the next total increases by one.
Other duplicate IDs stop discovery immediately. If it cannot establish completeness,
it stops before selecting a candidate or dispatching qualification. A child
identity error identifies the missing, malformed or conflicting field. Inspect
the exact child run linked by the parent before making another request. The
child can finish independently even when the parent cannot authenticate it.

The orchestration concurrency group remains occupied while deployment waits
for approval. Plans also use this group. GitHub can replace a pending request
with a newer one, so pending requests do not form a FIFO queue. Both the
standalone and native publication jobs use the same publication concurrency
group and recheck main and previous deployment state after approval.

The `retained-release.yml` manual workflow defaults to `rehearse`. Select
`deploy` and an exact retained tag only after cutover has been authorized.
The deploy job additionally requires repository variable
`ARTIFACT_DEPLOYMENT_ENABLED=true`, a canonical `main` dispatch and protected
`github-pages` environment approval. Preparation identifies the exact source,
tree, release, record, archive and same-run Pages package in its summary before
approval. It requires a recorded environment approval for this run; rerun
attempts cannot publish because the approval history is not attempt-scoped, so
start a fresh dispatch instead. After approval it rejects main movement, changed assets, invalidation
and package replacement. Expired staging or Pages artifacts require a fresh run.

At inspection, Settings → Environments → `github-pages` allowed only
`production`, had no required reviewer, and allowed administrator bypass. During
an independently authorized cutover, first pause production promotions and
verify there are no legacy deployment jobs in progress; a policy change cannot
stop a job that has already passed its environment gate. Add a temporary
nonmatching branch policy and verify it exists, then
remove the `production` branch environment policy, leaving publication
unavailable. Configure required reviewer(s), self-review prevention
where appropriate, and disable administrator bypass. Add `main`, remove the
nonmatching policy, and verify the final allowlist contains only `main`. Verify
the protection rules and legacy production workflow cannot publish before setting the activation
variable in Settings → Secrets and variables → Actions → Variables. The deploy
job verifies the branch and reviewer protections again before publication. Do
not treat manual dispatch alone as environment approval. Existing mutable releases
and tags remain subject to authorized release-writer trust; immutable releases
can protect future releases if separately enabled, but do not assume retroactive
protection of existing releases.

Choose the exact product release before dispatch. The accepted
`vcs-b378977a5eb60702e60c49b649b7c02f6b083801` is an infrastructure fixture and
may be older than the desired application version. A newer release must first be
independently qualified and retained. After authorization, the operator may run:

```bash
gh workflow run retained-release.yml --repo chau-hm/view-camera-simulator --ref main \\
  -f operation=deploy -f intent=deploy -f release_tag=<exact-retained-tag>
```

Inspect the run summary and approve the exact release/package in the
`github-pages` environment. Deployment success requires the Pages action and
public index and representative hashed asset verification. A failed or unknown
publication requires inspection of the exact deployment statuses, job and
attempt, and public site before a separately authorized retry; never modify
statuses to manufacture success. A failed preparation before any deployment has
no publication record. Missing or ambiguous deployment metadata fails closed.
For an earlier successfully deployed release, use the same command with
`-f intent=redeploy -f prior_deployment_run=<run-id> -f prior_deployment_attempt=<attempt>`.
Same-release redeployment does not prove cross-version rollback: that requires
successfully deploying a different retained release and restoring the earlier one.
The legacy production revision has no known byte-identical retained payload;
legacy source rebuild recovery remains available until cutover acceptance.

#### Exceptional recovery after a publication failure

A failed environment job whose Pages step was demonstrably skipped is ignored,
including an interrupted recovery preparation. It does not supersede the original
incident: use a fresh recovery dispatch and obtain a new protected environment
approval. An actual intervening publication or unavailable evidence still blocks
recovery. Other failures block ordinary publication. Recovery requires a fresh
attempt-1 `deploy` dispatch, normal activation and environment approval, and an
incident-bound JSON request. Never alter deployment statuses or interpret a
workflow failure alone as a terminal Pages result.

Inspect the newest blocking deployment and its exact job and attempt (replace
bracketed values; use the returned step number for the Pages action):

```bash
gh api 'repos/chau-hm/view-camera-simulator/deployments?environment=github-pages&per_page=100' --jq '.[] | {id,created_at,sha,statuses_url}'
gh api repos/chau-hm/view-camera-simulator/deployments/<deployment-id>/statuses --jq '.[] | {id,state,created_at,log_url}'
gh api repos/chau-hm/view-camera-simulator/actions/jobs/<job-id> --jq '{id,run_id,run_attempt,head_sha,status,conclusion,steps}'
gh api repos/chau-hm/view-camera-simulator/actions/runs/<run-id>/attempts/<attempt> --jq '{id,run_attempt,head_sha,status,conclusion,path}'
gh api --allow-escape-sequences -H 'X-GitHub-Api-Version: 2026-03-10' repos/chau-hm/view-camera-simulator/actions/jobs/<job-id>/steps/<pages-step-number>/logs | rg 'Created deployment for|Reported success|Deployment failed'
gh api repos/chau-hm/view-camera-simulator/pages/deployments/<pages-id>
```

The `Created deployment` line binds the Pages ID to that job and workflow SHA.
The supported terminal Pages failures are `deployment_failed`,
`deployment_perms_error` and `deployment_content_failed`; `succeed` is supported
only when the Pages action succeeded and the following public verification
failed. Queued, pending, cancelled, lost, unknown, unavailable or ambiguous
outcomes remain blocked. GitHub status logs are optional and previous deployment
statuses have finite retention; missing evidence cannot authorize recovery.

Identify a **known retained release matching the current public site** and the
exact new release to deploy. Obtain each release ID, tag object, archive,
record and payload digests from the authenticated retained-release verifier:

```bash
TAG=<exact-retained-tag> node --input-type=module -e 'import {verifyRetainedRelease} from "./scripts/retained-release.mjs";import {readFileSync} from "node:fs";const r=verifyRetainedRelease(process.env.TAG,{invalidations:JSON.parse(readFileSync("scripts/qualified-artifact-invalidations.json"))});console.log(JSON.stringify({tag:r.tag,releaseId:r.releaseId,tagObject:r.tagObjectId,archive:r.archiveSha256,record:r.descriptor.recordSha256,digest:r.descriptor.contentDigest},null,2));'
```

After investigating the current public state, fill `recovery.json` with the
exact observed identities (all IDs are strings). `selectedTag` and
`selectedDigest` are the intended **new** release; `current*` identifies the
known release currently visible. The reason must be a single line of at least
12 characters. Review the complete request before dispatch and again in the
workflow summary before approving the protected environment:

```json
{
  "schemaVersion": 1,
  "deploymentId": "<blocking-deployment-id>", "statusId": "<latest-status-id>",
  "environmentState": "failure", "runId": "<run-id>", "attempt": "<attempt>",
  "jobId": "<job-id>", "pagesId": "<pages-id>", "pagesStatus": "<terminal-pages-status>",
  "selectedTag": "<new-retained-tag>", "selectedDigest": "<new-payload-sha256>",
  "currentTag": "<known-current-retained-tag>", "currentReleaseId": "<release-id>",
  "currentTagObject": "<tag-object-sha>", "currentRecord": "<record-sha256>",
  "currentArchive": "<archive-sha256>", "currentDigest": "<current-payload-sha256>",
  "reason": "<single-line reviewed reason>"
}
```

```bash
gh workflow run retained-release.yml --repo chau-hm/view-camera-simulator --ref main \
  -f operation=deploy -f intent=deploy -f release_tag=<new-retained-tag> \
  -f recovery="$(cat recovery.json)"
```

The approved job independently verifies both retained releases and current
invalidation, rechecks the current public index and representative hashed assets,
then checks the newest deployment/status, exact run/attempt/job, step log and
terminal Pages status. Any intervening deployment, changed identity or unknown
public state stops it. This is representative public verification; complete
payload integrity is established from the retained archive. If the current site
cannot be identified as a retained release, an operator may instead approve a
one-time **observed public state**: the exact index and two hashed JS/CSS files
referenced by it. This is not a retained release identity, complete payload
verification or proof of byte-identical legacy rollback. It is suitable only
when terminal Pages evidence and the investigation make the incident safe to
recover; unknown or pending publication remains blocked.

For the observed-state alternative, record the current index and two referenced
assets without creating a legacy manifest. Review the resulting paths, hashes
and sizes independently before using them:

```bash
node --input-type=module <<'NODE' > observation.json
import { createHash } from 'node:crypto';
const base = 'https://chau-hm.github.io/view-camera-simulator/';
const get = async (path) => { const r = await fetch(new URL(path, base), { signal: AbortSignal.timeout(10000) }); if (!r.ok) throw Error(`HTTP ${r.status}`); const b = Buffer.from(await r.arrayBuffer()); if (!b.length || b.length > 20 * 1024 * 1024) throw Error('unexpected size'); return b; };
const index = await get('');
const paths = [...new Set([...index.toString('utf8').matchAll(/assets\/[A-Za-z0-9._-]+-[A-Za-z0-9_-]+\.(?:js|css)/g)].map((m) => m[0]))].sort().slice(0, 2);
if (paths.length !== 2) throw Error('two referenced hashed assets required');
const entry = (path, b) => ({ path, size: b.length, sha256: createHash('sha256').update(b).digest('hex') });
console.log(JSON.stringify({ files: [entry('index.html', index), ...await Promise.all(paths.map(async (path) => entry(path, await get(path))))] }, null, 2));
NODE
jq --slurpfile observation observation.json 'del(.currentTag,.currentReleaseId,.currentTagObject,.currentRecord,.currentArchive,.currentDigest) + {observation:$observation[0]}' recovery.json > recovery-observed.json
gh workflow run retained-release.yml --repo chau-hm/view-camera-simulator --ref main \
  -f operation=deploy -f intent=deploy -f release_tag=<new-retained-tag> \
  -f recovery="$(cat recovery-observed.json)"
```

The approved job fetches all three files again, confirms the assets are
referenced by the pinned index, and labels the result `OBSERVED_NOT_IDENTIFIED`.
Recovery public-state checks reject redirects. If the site changes, evidence is
unavailable, or the incident is no longer the newest, it stops. The list/status checks are not an atomic GitHub snapshot;
cutover must also disable legacy publication authority and exclude other
publication while recovery runs. After approval, confirm the new workflow's Pages
action and public verification succeed. The previous failed record remains
unchanged.

After real publication and recovery acceptance, separately review retirement of
legacy promotion orchestration, repeated publication qualification, the D1
preparation and artifact-pilot workflows, redundant packaging entry points and
obsolete aliases. Preserve initial historical qualification, the immutable
baseline, retained-release verification and legacy recovery until replacement
is actually accepted.

| Responsibility | Cutover disposition |
| --- | --- |
| Historical validators, source pins and immutable baseline | Keep for initial qualification. |
| Qualified-artifact issuer and retained archive verification | Keep for qualification and durable retention. |
| Existing Pages package inspection and upload helpers | Keep for the new deployment path. |
| Production promotion commands and production-branch workflow | Keep temporarily for legacy source-rebuild recovery; remove publication authority during cutover. |
| Standalone D1 preparation and artifact pilot | Review for retirement after actual publication and recovery acceptance. |
| Old candidate compatibility paths, redundant aliases and release documentation | Audit dependencies, then remove only migration-only parts in a separate cleanup. |

</details>
