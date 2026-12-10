# A2 authority bootstrap

## Architecture decision

Use a repository-controlled versioned authority registry. Each entry binds a reviewed canonical source to its authority dependency closure and an issuance window. The canonical dispatch source must match the enrolled closure. The trusted job executes the enrolled source. Record the profile, enrollment source, dispatch revision and execution revision separately from the candidate identity. Retirement preserves previously issued valid evidence. Revocation rejects the version. This bootstrap adds a manual workflow and preserves existing mandatory gates until positive hosted evidence exists.

The raw capture job runs reviewed candidate application code with read-only repository permissions. Its child process receives a restricted environment, but the runner filesystem is shared. Candidate code can affect capture output. A separate clean job uses trusted tooling to verify the retained observations. Maintainers should dispatch reviewed candidates only.

Ordinary PR CI selects the current synthetic merge SHA. Refresh evidence after the PR base or source changes. A final squash is a distinct candidate. Require independent proof for the final source before release. The original receipt always identifies the source actually observed.

## Selecting a candidate

Use an authenticated maintainer checkout of the canonical repository. For an open PR, fetch current main, feature and synthetic merge objects before resolving the candidate. Substitute the actual PR number and original CI run ID.

```sh
git fetch origin main refs/pull/429/head refs/pull/429/merge
node scripts/ground-glass-a2/qualification-source.mjs pr 429
```

Compare the returned source to the original failing CI event's selected commit. Push validation selects the exact pushed feature SHA. PR validation selects the synthetic commit whose ordered parents match the current base and feature. After a normal squash fetch main and run the selector again.

```sh
git fetch origin main
node scripts/ground-glass-a2/qualification-source.mjs main
node scripts/ground-glass-a2/qualification-source.mjs exact "$selected_source"
gh workflow run a2-qualification.yml --repo chau-hm/view-camera-simulator --ref main -f source_sha="$selected_source"
```

Watch the dispatch for that exact source, verify the completed receipt with the enrolled verifier, then rerun the failed jobs for the original CI event. If GitHub has replaced the PR merge candidate, qualify the new source and rerun its CI instead. A final squash becomes eligible for its own dispatch as soon as its canonical commit exists. A main push may wait at the evidence gate until this run completes. The release verifier requires proof for the selected release source, including when selecting an earlier main commit. Qualifying an existing commit needs no additional application change or deployment.

```sh
gh run watch "$qualification_run" --exit-status --repo chau-hm/view-camera-simulator
gh run rerun "$original_ci_run" --failed --repo chau-hm/view-camera-simulator
```
