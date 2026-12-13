# Single Pages release decision

Dormant review source in [release-single.yml.disabled](../../.github/workflows/release-single.yml.disabled). GitHub has no runnable entry point for this graph. The existing production controls remain in effect. Any change of writer needs separate review, isolated proof and owner authorization.

## Trust and scope

The December 2026 read-only snapshot at b058bb43 found no protection or rulesets on main or production. Default workflow permissions are read. The repository allows actions without requiring full SHA pins. The github-pages environment permits main alone and requires one reviewer (chau-hm). Self-review is allowed, admin bypass disabled. Immutable Releases are disabled. The route depends on trusted main authors, GitHub, action dependencies, environment reviewers and repository writers. It detects selection errors, missing evidence, stale approvals and byte changes within that model. It gives neither independent two-person approval nor protection against a malicious maintainer controlling policy and evidence together. Only the retention job requests contents write. Anyone able to change a workflow or write tags and Releases remains security-sensitive.

PR 1 proves exact selection. PR 2 uses the same preflight, producer, issuer and retained readers. PR 3 can prepare migration while the owner considers self-review, writer limits, prospective immutability, historical metadata lifetime and the new deployment status permission. No settings or source authority changes are implied.

## Admission and reuse

All requests pin a canonical first-parent application commit and expected previous verified github-pages deployment ID. Use decimal IDs, full lowercase hashes and a fresh manual run from current main. Leave unrelated inputs empty.

| Intent | Additional inputs | Evidence checked |
| --- | --- | --- |
| new | Main CI run, attempt and artifact | Source equals main. Current push attempt succeeded. Full preflight checks exact attempt, producer job, four original step logs, transport, inventory and payload. |
| qualified | Issuer run, attempt, artifact and SHA-256 of qualified.json | Successful issuer and exact nonexpired archive, original historical and browser evidence, current invalidations. |
| retained | Release ID and SHA-256 of release.json | Source tag, target, descriptor and archive assets, retention run and steps, source tree, receipt, payload and current invalidations. |
| rollback | Same as retained plus prior successful deployment run and attempt | Same path with explicit previous deployment of the exact tag and payload. |

The mandatory source gate stays in Main CI including historical routing, lint, typecheck, full tests, Chromium smoke, Preview and integrity/policy jobs. The exact artifact has its own producer evidence. The observed 14 families and 15 validator commands in CI and cumulative qualification had different comparison ranges. Matching commands establish neither equal applicability nor admissible execution proof. First issue still runs cumulative source-era validation and authenticates exact Mirror evidence or supplements missing lanes. Authenticated qualified and retained paths reuse the original proof. Current invalidation and identity checks still apply. CIQ impact, Local CI and advisory diagnostics grant no release authority. A1/A2 and QSP policy changes require separate review.

Only this run's verified, completed predecessor jobs may supply evidence during a live run. A later deployment failure does not invalidate proven retention. Historical workflow identities and successful step requirements remain in force. Unknown origin metadata blocks reuse. No fallback search or rebuild occurs.

## Publication and evidence

The read-only stage opens the retained bytes, uploads the payload and checks the resulting ZIP, tar, manifest and normalized file inventory. The [v3 upload action](https://github.com/actions/upload-pages-artifact/blob/v3/action.yml) archives dotfiles with exclusions for .git and .github. Any missing payload entry fails comparison. Approval binds the run summary to the Release, both assets, tag object, descriptor, archive, source, record, manifest, content, Pages artifact ID/name and transport digest. The protected job reopens the Release and rechecks the package, approval, environment, current main and previous deployment. A shared non-cancelling publication group serializes writers without assuming FIFO.

[deploy-pages v4](https://github.com/actions/deploy-pages/tree/v4) selects by name. Inventory and ID/digest checks narrow the race. GitHub provides no atomic compare-and-deploy here. Submission, acceptance, sampled public verification and recording are separate outcomes. No workflow SHA is treated as the application source.

The protected job alone requests deployments write for one [deployment status](https://docs.github.com/en/rest/deployments/statuses#create-a-deployment-status). After public index and referenced asset sampling, bind the job URL on the actual environment deployment to a compact description containing verified, Release ID, descriptor SHA-256, Pages operation and approver ID, in that order. The descriptor binds payload and source. Read the status back by ID and require the final GitHub job conclusion separately. The intermediate status remains in progress until GitHub finishes the environment job. Treat missing or ambiguous logs, operation state, approval, status, partial writes and verification failures as unresolved. Stop and reconcile before any new selection. Never retry an uncertain write or roll back automatically.

Hosted proof is outstanding for job and step visibility, token access, approval timing, Pages operation log format and availability, status length and persistence, cancellation, rejection, publication and retained rollback. In particular the completed deploy step log must be readable while its job is live. A failure here can leave public bytes changed without a recorded binding. Do not activate without proving the association under the intended permissions.

## Reconciliation and rollback

A normal request, including rollback, stops at an unresolved publication. For a retained request or rollback only, attach a `recovery` JSON object using the existing `validateRecoveryRequest` schema. Set `previous` to the incident deployment ID and pin the selected Release ID and `release.json` SHA-256. Pin the incident status, run, attempt, job, Pages operation and terminal state. Supply a reason and either the verified currently public Release identity or the three-file observed public sample. An observed sample does not identify a Release. All evidence reads are repository-scoped. The immutable dispatch input binds explicit intent to this run.

Admission and staging sample the actual public site and read the failed job, deploy step log and terminal operation. The approval summary identifies the incident, its status and the evidence digest. Inside the protected job the same checks run again against the reviewed digest, and the selected Release is reopened. A changed status, Release, observation, operation or persisted binding invalidates the request. Start a fresh selection and approval. Reconciliation never retries an old write. Following submission, the recorder checks its own deployment again without comparing the old public bytes to the newly deployed ones.

| Previous outcome | Action |
|---|---|
| Authenticated job shows the deploy step skipped | Ignore only that pre-publication failure. Resolve the latest actual deployment. |
| Failed or interrupted submit with one identifiable terminal operation | Verify operation and public state before fresh approval. Unknown, nonterminal or unavailable evidence blocks. |
| Pages succeeded and sampling failed or was interrupted | Classify public verification as incomplete. Re-sample actual public bytes. |
| Pages and sampling succeeded, recording failed or was interrupted | Read status history. Require no binding or exactly one fully authenticated, matching binding. Preserve the failed final outcome in both cases. |
| Status POST timed out | Inspect by deployment ID, run and job. Never repost or manufacture success. Conflicting or incomplete evidence blocks. |

After cancellation, completed admission and the required successful writer and steps with ordered timestamps can prove a previously issued qualification or complete retention. Missing admission, incomplete upload, draft/tag collision, unfinished retention, absent timestamps, invalidated evidence or a live foreign run fails closed. An interrupted publication grants no publication success; treat possible Pages side effects as a separate incident.

A completed attempt-one single-workflow publication can be authenticated even when GitHub records its parent run as cancelled. This narrow retained-archive route requires the complete six-job inventory: admission, preparation, publication and result succeeded; qualification and retention were skipped. Required preparation, protected recheck, deployment, public verification, recording and result steps must be unique, successful and causally ordered. The exact status, bot binding, approval, operation log and retained archive must still authenticate. The parent remains cancelled, and failed, incomplete, legacy or ambiguous executions do not qualify. This observation establishes historical identity; selection still requires current eligibility.

## Read a completed association

For a single-workflow rollback also supply `prior_deployment`, the exact environment deployment ID for the successful publication run and attempt. Legacy rollback retains its original run/attempt and evidence requirements. The standalone `verifyDeploymentAssociation` reader starts from an exact deployment. Normal single-workflow admission and the protected deployment recheck confirm the previous writer, and require the new binding when that writer used this graph. Historical legacy writers never produced it.

The reader correlates the final environment status with the canonical completed publication job, successful deploy, sample and recording steps, the intermediate bot-authored status, original operation identity in the deploy log, environment approval and authenticated retained descriptor. An inactive historical deployment may have an earlier successful final job. A later failure, ambiguous timestamps, duplicate status, missing approval or changed descriptor blocks. Reuse the selected verified Release during a single check if its tag and identity agree. Read mutable state again across approval. Read-only admission and staging retain Pages read for explicit incident recovery via the [operation lookup](https://docs.github.com/en/rest/pages/pages#get-the-status-of-a-github-pages-deployment).

GitHub [creates deployment statuses as a job progresses](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments#how-environments-relate-to-deployments). Its [status retention policy](https://docs.github.com/en/rest/deployments/statuses#about-deployment-statuses) removes previous statuses after 90 days. The latest generic success alone cannot recover the custom association. Loss of a required status, run, workflow, job, log, operation, approval or Release asset blocks the relevant lookup. There is no metadata-independent rollback or override. Exercise these visibility and ordering assumptions in the [isolated rehearsal](ISOLATED-HOSTED-REHEARSAL.md) before cutover.

## Canonical qualification and previous deployment identity

On the single workflow, admission validates the exact CI run with the profile-independent run identity check. First issuance verifies the canonical invocation and the Release B contract before importing candidate preflight, Mirror and historical source-profile evaluation. The gate checks the four reviewed Release B blobs and the tracked, clean orchestration bytes against authoritative main. The single issuer also requires its exact script and active workflow path on main. The dormant definition can be exercised in a controlled fixture. Enrolling its active workflow path requires a reviewed cutover.

The previous Pages deployment and the selected Release answer different questions. A verified completed association can identify a previously deployed Release even after its qualification record is revoked. That observation still requires its original retention provenance, archive integrity, descriptor, source, operation and completed binding. The selected Release must pass the current invalidation policy when admitted and when the protected job prepares publication. This permits an eligible replacement for a revoked predecessor. A policy commit that advances main during approval requires a new request on current main.

For a long-idle site, a surviving public payload and retained descriptor alone cannot establish which operation published those bytes. The protected writer stops if a required historical binding, operation, approval or execution record is unavailable. The existing incident procedure requires an identifiable outcome. An owner decision about a bounded replacement procedure for genuinely lost proof remains a cutover prerequisite. The isolated rehearsal includes independent tests of replacement after revocation and unavailable historical metadata.

The protected writer checks live Pages success before writing and reading back its binding. After replacement the same operation can report `purging_cdn` or an empty status. Authenticate completed success from the trusted recording job, original log and binding without polling Pages again. Neither response authorizes live recording or resolves an incident. Review any writer change against this invariant before activation.
