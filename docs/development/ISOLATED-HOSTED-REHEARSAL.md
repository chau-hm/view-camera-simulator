# Isolated Pages rehearsal

**PARTIAL HOSTED.** The disposable target has completed SEED, A → B → retained A rollback, cancellation reuse and a genuine owner rejection. A later C publication has a cancelled parent but an authenticated completed association. The rejected job had no assigned runner or steps; its reader correction requires independent review and a separate hosted resume authorization. Recording failure, incident recovery, revocation replacement and retirement remain unexecuted. Keep both writers disabled. No rehearsal evidence qualifies an application release.

## R1 — Isolated target setup

Owner authorization for R1 permits target creation, configuration, inert workflow registration, fixture preparation and evidence collection. Check the requested name and path again at setup. Record the target numeric repository, owner, workflow and environment IDs, protections, Actions retention setting, selected source revision, fixture diff and test results. Leave the publication switch off. End R1 by presenting this package to an independent reviewer. An accepted setup and separate R2 authorization are needed to start the protected SEED sequence.

Use a new public project repository **chau-hm/vcs-release-rehearsal-c** and only **https://chau-hm.github.io/vcs-release-rehearsal-c/**. A second environment in the application repository would still share its [one project site](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). Public visibility supports [required reviewers and bypass controls](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) on standard plans. The path is separate but the account origin is shared. Serve only inert, reviewed HTML and CSS. No JavaScript, storage, cookies, service workers, custom domain, production data, private assets or secrets. Stop if a custom domain redirects this origin, if the path is already in use, or if sharing the origin is unacceptable.

1. The owner checks the name is free, creates a new empty public repository (no fork, mirror, templates or history import), and creates `main` with a README only. Keep a separate clone whose only remote is the new HTTPS URL. Block external contributions from running workflows. Use only GitHub-hosted Linux runners, default token read, no environment secrets, no inherited publishing credentials. Use owner UI access for setup and teardown. For pushes and dispatch use target-only Contents, Workflows and Actions write. Use read access for evidence. Never place operator credentials in jobs.
2. In Pages choose GitHub Actions. Configure `github-pages` with only the selected branch `main`, no tags, required reviewer `chau-hm`, self-review allowed as in production and admin bypass off. Capture the environment ID, protection rules and branch policy responses. Keep `ARTIFACT_DEPLOYMENT_ENABLED` false until the bootstrap is drained and disabled.
3. Register the fixture workflow paths on the default branch with inert manual definitions containing only an unconditional job-level false condition and no permissions. Read target identities before preparing the final adaptation. The owner and an independent reviewer compare the actual numeric IDs to the reviewed constants before enabling any execution. Use a clean shell and this fixed target for all subsequent reads.

```bash
set -eu
R=chau-hm/vcs-release-rehearsal-c
test "$(git remote get-url origin)" = "https://github.com/$R.git"
test "$(git remote get-url --push origin)" = "https://github.com/$R.git"
gh api "repos/$R" --jq '[.full_name,.id,.owner.id,.default_branch,.fork,.visibility]'
gh api "repos/$R/pages" --jq '[.html_url,.build_type,.cname]'
gh api "repos/$R/environments/github-pages"
gh api "repos/$R/environments/github-pages/deployment-branch-policies"
for file in pages historical-qualification pages-artifact-pilot mirror-shift-qualification qualified-artifact retained-release deploy-production release-single
do
  gh api "repos/$R/actions/workflows/$file.yml" --jq '[.id,.path,.state]'
done
```

## One reviewed fixture patch

Generate the patch **only in the new repository**, starting from the exact independently reviewed #437 commit. Record its SHA, an allowlisted file export, the adaptation diff and SHA-256 of the resulting files. Do not cherry-pick the adaptation back. No configurable target, production credential, positive-test flag, synthetic GitHub API response or approval shortcut is permitted. A changed patch requires review again.

| Surface | Exact adaptation and parity check |
|---|---|
| Identity | Replace literal repository, checkout regex and origin, API and job URLs, Pages base and public probe paths throughout the exported dependency closure. Set package and lockfile name to `vcs-release-rehearsal-c`. Replace repository ID `1283640696` in eligibility, retrieval, qualified and package readers, and Main ID `304398257` in eligibility and `currentCI`. Bind every permitted workflow to its registered ID and path. Reject the pilot route. Leave unused pilot and Mirror paths inert. Validate the owner and repository ID at entry. Retain exact SHA, first-parent, workflow-ref, attempt, actor, status and environment checks. |
| Synthetic Main | Install a locked tiny Vite + TypeScript + Playwright fixture. A committed marker file selects `SEED`, `A` or `B`. Render it in the index title, body and CSS with two separately hashed, referenced CSS assets. Keep `404.html` identical to index and include an empty `.nojekyll`. Use `pages-artifact.mjs prepare-after-typecheck` with the fixture base. Reuse the integrated producer from `pages.yml`, including the workflow title, push/main guards, external pin, browser check on the built directory, validation file, hidden-file upload, exact-ID fresh retrieval, four step logs and byte verification. Omit all production-push jobs. |
| Qualification | In this target only, replace simulator-specific test operands with named, executable fixture checks. Run lint, typecheck, unit tests, Chromium visual marker and CSS checks, a cumulative replay of the committed marker history and a negative corrupted-asset test. Pin the expected fixture job/step list in `release-candidate-eligibility.mjs`, retain the two routing jobs, historical decision and CI producer job. Archive the real test transcripts including run, attempt, source, tree and hashes. Use the fixture replay and two actual browser assertions as the source validation and browser inputs of the issuer. Use explicit fixture labels in issuer and verifier for these assertions, never claim simulator Mirror, M7 or A1/A2 success. Require matching evidence and reject missing lanes. |
| Policy | Compute exact reviewed blobs with `git rev-parse HEAD:<path>` after committing fixture inputs. Bind retrieval Pages workflow, integrated source, retrieval helper, workflow map, Release B pins and fixture manifest, router and browser profile to that set. Review the immutable input commits before committing the separate pin consumers. No runtime pin generation from the requested source. Keep marker data outside pinned tooling. An unreviewed tool change must fail. |
| Publication | Rename only the target copy of `release-single.yml.disabled` to `release-single.yml`. Keep needs, permission separation, approval, serialization, result, original archive and package checks, deployed actions, association writer/reader and incident logic identical apart from literal identities. Run actionlint, fixture tests and production-reader negative controls against cross-repository IDs and substituted packages. Compare the two job graphs and token scopes before dispatch. Reject any production operand left in executable fixture code. |

Include the QSP source policy in the R1 comparison. Record fixture-specific reviewed source-era operands for the historical manifest, ordinary CI ownership and browser evidence. Compare the complete protected path inventory with the reconciled branch, including the fixture copy of `rq1a-source-profile.mjs`, the single issuer entry point and its invoked orchestration paths. For the fixed Release B inventory, verify the preflight, transport-only archive helper, extraction helper and Pages artifact helper by reviewed blob, canonical fixture main and working bytes. Preserve the target-bound origin check and matching remote-main/ref checks. A changing target application marker must leave tool pins stable.

Run the real module-loading regression against the exported fixture. Record a passing canonical issue, rejection before profile evaluation for a substituted profile or stale canonical main, and successful retained reading with the first-issue policy modules unavailable. Verify the fixture archive transport digest. List every fixture-only historical label and check that no simulator qualification label is granted by fixture data. The independently reviewed patch must include each changed guard, import, operand and evidence label.

The manual adaptation is a setup deliverable after authorization. The numeric identities, approved patch, negative controls and bootstrap evidence must exist before the first single-workflow run. This exercises GitHub semantics and the exact publication boundary. The canonical simulator CI and historical profile still need independent validation.

In the local fixture check, A and B each had `index.html`, an identical `404.html`, `.nojekyll` and two CSS files named with the first eight hex characters of their SHA-256. Each stylesheet rendered its own marker with a CSS content rule. The repository inventory produced different normalized digests. The original public verifier accepted all three sampled responses for each matching version and rejected B served against A’s manifest. HTTP responses were injected from local files. Host access, approvals and status persistence remain untested.

## R2 — Protected publication rehearsal

The owner authorizes R2 against the accepted setup commit and target IDs. Verify them again before the first dispatch. Record the approval for the bounded faults and final cleanup alongside the resource budget. Begin with the protected SEED predecessor below.

Start with the single writer disabled. Produce SEED through the fixture Main push. Manually run the adapted legacy `qualified-artifact.yml` for that exact tuple, then `retained-release.yml` with operation `retain` and the exact qualification pin. Constrain these copies to issue and retain only. Save original workflow IDs, steps, archives, tag object, both assets and hashes.

Use a one-time protected fixture bootstrap at `deploy-production.yml` with **no inputs**. Commit the exact SEED pin in this fixture job. Require the reviewed repository ID, first main attempt, empty environment history before entering the protected job, and only its own current deployment afterward. If history is ambiguous or a preceding deployment exists, stop. Use the original legacy staging, package and environment checks, `Publish <tag> / <digest>` job name, deploy and public verification steps under fresh approval. This creates the first genuine legacy success on an empty site. No fake status, placeholder previous ID or modification to the single reader. Verify the successful job, public SEED and environment status URL by ID. Drain the run, disable this workflow, confirm it cannot dispatch, then enable the single graph. Never overlap writers. Record the verified environment deployment ID as `PREVIOUS`.

## Execute and retain evidence

Use fresh manual requests from `main` only, with inputs from [the exact selection contract](SINGLE_RELEASE.md). Obtain the full tuple from the just-completed Main run and upload output, never global discovery. Example for a new candidate, after setting the recorded values and confirming the target above:

```bash
test "$(git ls-remote origin refs/heads/main | cut -f1)" = "$SOURCE"
gh api "repos/$R/actions/runs/$RUN/attempts/$ATTEMPT"
gh api "repos/$R/actions/artifacts/$ARTIFACT"
gh workflow run release-single.yml --repo "$R" --ref main \
  -f mode=new -f source="$SOURCE" -f previous="$PREVIOUS" \
  -f run="$RUN" -f attempt="$ATTEMPT" -f artifact="$ARTIFACT"
```

Capture the release run ID from Actions. For every case save timestamped sanitized JSON, step evidence, source/tree, package name/ID/digest, release pin, public sample hashes and reviewer decision. Keep separate values for CI run, publication run and prior deployment. Review the summary before approving. After job completion read the following exact records again from a clean session.

```bash
for path in "actions/runs/$PUBLICATION/attempts/1" "actions/jobs/$JOB" \
  "actions/runs/$PUBLICATION/approvals" "deployments/$DEPLOYMENT" \
  "deployments/$DEPLOYMENT/statuses?per_page=100" "pages/deployments/$OPERATION" \
  "releases/$RELEASE"
do
  gh api "repos/$R/$path"
done
```

Check the job token can read [review history](https://docs.github.com/en/rest/actions/workflow-runs#get-the-review-history-for-a-workflow-run), [Pages operation status](https://docs.github.com/en/rest/pages/pages#get-the-status-of-a-github-pages-deployment), current deploy step logs and both status reads. Confirm actions, contents, deployments and Pages read access where used. Only retention writes contents. Only protected deployment has [Pages and OIDC write](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) and deployments write for one verified status. Probe via the actual jobs. An operator GET cannot prove job access. Stop on permission errors.

Compare immediate binding read-back with completed and later status lists, including after another deployment. Authenticate the intermediate binding and separate final result using the real reader. Record ordering, collisions, any later inactive status and whether the Pages operation can be correlated uniquely across repeated deployments from the same main SHA. [GitHub deployment statuses](https://docs.github.com/en/rest/deployments/statuses) limit descriptions to 140 characters and expire previous statuses after 90 days. Never infer indefinite retention from a short rehearsal. A missing binding, expired log, unknown operation or ambiguous timestamp blocks proof.

## Scenario order

Each row inherits the evidence capture above. Stop on unexpected writes, unresolved outcomes, target drift or contradictory evidence. Keep the last confirmed predecessor until an exact successful deployment supersedes it. For controlled faults use a separate, reviewed fixture commit per case with a single fixed interruption, never a dispatch switch. Restore the clean fixture by forward commit, verify parity and recapture Main after each case. Do not restore until the affected evidence has been collected.

| Case and execution | Required observation and evidence | Cleanup or stop |
|---|---|---|
| A, new | Push A, select the exact upload, approve. Confirm qualification, two retained assets, exact package and public A with the completed association. | Save A and advance previous. |
| Retained | Submit A by Release ID and descriptor digest, approve again. Confirm identical bytes and skipped qualification and retention, no install or build. | Save this deployment separately. |
| Reuse | Push B, cancel during staging after confirmed retention. Use `qualified` with the B issuer tuple and record hash. Inspect reuse of identical retention, reject at approval. | Confirm no publication, keep B and A pins. |
| B and rollback | Publish retained B. Verify distinct public B and binding. Submit rollback to A with A's successful deployment ID, run and attempt plus B as previous. Approve and verify public A, exact A descriptor and new binding. | Save A → B → A status chains. Stop if hashes match or earlier proof disappeared. |
| Rejection and expiry | Reject another retained request. For a fresh one wait beyond actual package expiry, then approve. | Require no submit step, no replacement and unchanged public A. Drain both runs. |
| Intervening success | Queue two requests with the same predecessor. Approve the first. Confirm stale second request is rejected when admitted, or rerun it fresh with the stale ID if GitHub discarded it. | Save both decisions. No FIFO assumption. |
| Retention conflict | Push a dedicated test source and reserve its source tag with a deliberately different target before requesting new. | Require conflict, unchanged tag, no overwrite or deployment. Quarantine tag until teardown. |
| Cancellation | On distinct fixture commits cancel before admission, during upload, after qualification, during asset upload, at approval and in deployment. Inspect exact job steps and attempt reuse of each surviving receipt. | Only completed authenticated evidence may survive. Quarantine drafts. Reconcile possible submission before continuing. |
| Public check failure | Fail the sample step after real Pages success. Test ordinary rollback refusal, then use the bound recovery request and fresh approval with current public evidence. | Require incident and new outcome separately. Never mark the failed run successful. |
| Recording failure | Interrupt before POST, then separately discard the response after the single POST. Inspect statuses read-only. Attempt stale recovery, then reconcile with exact evidence and renewed approval. | Require zero or one authenticated binding as observed. No repeat POST. Freeze on conflicts. |
| Pages failure | In a reviewed fault case interrupt after submission, inspect the actual operation until terminal. Separately submit a fixture-only invalid package through an isolated fault job under the same protection if approved. | Only a real terminal failure proves that branch. A pre-submit rejection or timeout alone does not. Unknown remains blocked even on rollback. Run this last among writer tests. |

Execute the revocation row immediately after rejection and expiry while A is still public, before the intervening-success and fault cases. Continue those cases with B. Reserve the metadata-loss experiment until after the historical workflow checks and all other write cases.

| Additional lifecycle case | Execution and required evidence | Stop or cleanup |
|---|---|---|
| Revoked previous A | From a verified public A, commit an invalidation for A's exact record in fixture main. Select independently eligible retained B by its original pins. Capture the authenticated A association and revoked observation, B's admission and protected revalidation, fresh approval, exact B publication and public B. Submit rollback to A with A's genuine prior deployment. | Require rejection before submission and unchanged B. Leave A revoked. Use B for remaining evidence. |
| Unavailable historical metadata | After the retirement checks, first use a verified B publication from the clean workflow as a read-only control. Export proof. Remove only logs of an unrelated disposable diagnostic run, then audit B and verify it still succeeds. If specifically approved under R2, delete logs of this exact B fixture publication run and retry its original step-log GET and association audit with the same observer permissions. Save the API status, surviving deployment/status and Release IDs, and the reader failure. | Do this only in the named disposable repository after writer shutdown and evidence export. A missing required log must block association. If the service still returns the log, record that observation. Do not infer age-based expiry from explicit log deletion. Leave the fixture frozen for teardown. |

The three-day window can test late reads and explicit loss. It cannot establish a multi-month service lifetime. GitHub's configured Actions retention also covers workflow runs. Release assets may outlive the runs that authenticate retention. After a long idle interval, missing required deployment proof blocks ordinary replacement and rollback under today's contract. Resolving that case is a separate pre-cutover owner decision. [Actions retention policy](https://github.blog/changelog/2026-10-01-actions-retention-now-covers-checks-runs-and-statuses/) · [Deployment status retention](https://docs.github.com/en/rest/deployments/statuses#data-retention).

## Historical workflow disposition

Drain and disable the single writer. With the SEED issuer, retention and publication IDs saved, repeat the probes below at baseline and after **each** change, one original workflow at a time. Use [workflow disable and lookup by numeric ID](https://docs.github.com/en/rest/actions/workflows#disable-a-workflow). Do not reissue evidence.

1. Disable in Actions at its original path. Confirm `disabled_manually`.
2. Replace entry points at the same path with a valid `workflow_call`-only definition, no permissions, no callers, unconditional false job and no executable writer. Keep it disabled. Verify state again after committing.
3. Rename that inert file in one commit. Inspect both the original ID and new path.
4. Delete the inert file in another commit. Never delete runs or artifacts during these checks.

At each checkpoint read `actions/workflows/<original-id>`, `actions/runs/<run>/attempts/<attempt>`, its jobs, each original job and required step logs, the exact issuer artifact and both retained assets. Compare original paths, IDs, conclusions and digests. Execute `verifyQualifiedArtifact`, `verifyRetainedRelease` and `verifyPriorDeployment` against the original SEED pins. Record a missing workflow separately from expired artifacts, policy drift or rejected provenance. A failed checkpoint disqualifies that disposition. Stop dependent checks if the original chain cannot be authenticated. A rename or deletion test that cannot be isolated remains NOT_RUN.

Provisionally keep original identities disabled at original paths, remove write entry points only after proving that checkpoint. Keep historical references outside claimed savings. If lookup breaks, preserve the last proven state and block retirement.

## Teardown

Freeze dispatch, resolve outstanding incidents, export redacted evidence and hash it off-site under owner control. Confirm the numeric target ID again. Disable workflows, unpublish the fixture site and verify the path no longer serves the sample. Remove test credentials and delete only the authorized disposable repository after evidence acceptance. Record residual resources, costs and any blocked cleanup. No production change follows automatically.
