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
