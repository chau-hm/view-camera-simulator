# View Camera Simulator — AI Agent Workflow

## 1. Purpose

This document explains how ChatGPT, Codex, project-local skills, and custom agents should plan, implement, publish, and review work for View Camera Simulator.

It is a human-readable workflow reference.

Executable repository instructions remain in:

```text
AGENTS.md
.agents/skills/**
.codex/agents/*.toml
.codex/config.toml
```

If this document conflicts with those executable instructions, the executable repository configuration wins.

The workflow has six goals:

1. use the smallest safe execution harness;
2. keep task complexity separate from PR delivery;
3. use subagents for bounded context, independent reasoning, or useful parallelism;
4. make PR publication a routine, deterministic completion step;
5. make worktree-local state safe under concurrent work;
6. keep `main` continuously releasable to production.

---

## 2. Core architecture

The normal project flow is:

```text
Planner / primary agent
        │
        ├─ may implement directly
        │
        └─ may delegate bounded work
               │
               ├─ optics worker
               ├─ renderer worker
               ├─ UI/task worker
               └─ test worker
        │
        ▼
integration + proportional validation
        │
        ▼
commit
        │
        ▼
safe feature-branch publication
        │
        ▼
PR with durable implementation handoff
        │
        ▼
independent reviewer
        │
        ▼
fixes / merge decision
```

The planner, workers, and reviewer are roles, not capability tiers.

---

## 3. Requirement authority versus repository evidence

Do not treat current tests as higher authority than a current request to change behaviour.

Use two separate concepts.

### Instruction authority

1. explicit current task / acceptance criteria;
2. `AGENTS.md`;
3. invoked `SKILL.md`;
4. current work packet;
5. this workflow.

### Implementation evidence

1. current branch/diff/runtime;
2. current tests and CI;
3. PR implementation handoff;
4. local worktree notes;
5. historical material.

Code and tests show what the repository currently does. They do not veto an explicitly requested change.

---

## 4. Complexity is not delivery

Use four complexity levels.

### Level 0 — Micro

One explicit, locally obvious, reversible concern with no shared-contract change.

```text
inspect locally
→ edit minimally
→ nearest focused proof
```

### Level 1 — Focused

One domain contract matters, root cause is understood, and a bounded set of files/tests can prove the result.

```text
focused implementation
→ focused validation
```

### Level 2 — Coordinated

Several related concerns must integrate, or context isolation/ownership/dependencies make bounded delegation useful.

The primary agent may still implement directly if decomposition adds no value.

### Level 3 — High-risk simulation

Use for materially changed optics/projection/canonical state, renderer/GPU lifecycle, or defects crossing several simulation layers.

### Delivery modes

Any complexity level may use:

- Local-only delivery; or
- PR delivery.

PR delivery is the normal implementation mode unless the user explicitly asks for local-only work.

A Micro PR remains a Micro change and should not receive High-risk ceremony merely because a PR will be created.

---

## 5. Subagents as bounded-context workers

The main reason to delegate is no longer simply model cost.

Use a subagent when at least one is materially useful:

### Context isolation

The worker can start from a much smaller, task-specific context.

Example:

```text
Primary agent knows:
- entire PR objective
- integration decisions
- review history
- branch topology

Optics worker receives:
- one optical objective
- coordinate/sign assumptions
- affected optics files
- focused tests
```

### Independent reasoning

A fresh context helps avoid implementation anchoring.

This is especially useful for test design or a second domain analysis.

### Parallelism

Independent packets may run concurrently when:

- shared contracts are already resolved;
- file ownership does not overlap;
- dependencies are explicit.

Do not parallelize implementation that still requires a shared-contract decision.

### When not to delegate

Keep work in the primary agent when:

- most of the same context must be copied to the worker;
- integration overhead exceeds the value of isolation;
- one coherent implementation is simpler and safer.

Runtime context-management features may reduce the cost of a long worker session, but they do not replace bounded delegation, independent roles, or durable PR handoff.

---

## 6. Project-local roles

### `$vcs-orchestrate-pr`

Use when coordination itself adds value:

- ambiguous ownership;
- multi-domain contracts;
- non-trivial integration order;
- safe parallel work;
- high-risk decomposition.

Do not invoke it solely because a task is Level 2 or because several files change.

### `$vcs-optics-geometry`

Use for:

- Scheimpflug/focus/DOF geometry;
- sign conventions;
- canonical physical planes;
- physically derived calibration;
- cross-view optical disagreement.

### `$vcs-threejs-rtt`

Use for:

- Ground Glass RTT;
- shaders/post-processing;
- renderer lifecycle;
- GPU ownership/disposal;
- projection plumbing;
- SPA lifecycle evidence.

### `$vcs-ui-tasks`

Use for:

- responsive simulator UI;
- accessibility;
- scene catalog/routes;
- guided-task identity;
- public control reachability;
- cross-component UI/task state.

### `$vcs-dream-loop-visual-quality`

Use for authorized scene appearance work. Start with the [design assessment in the Dream Loop workflow](DREAM_LOOP_VISUAL_WORKFLOW.md#design-intent--concept-assessment-gate) to choose between Incremental Refinement and Design Reset. The [project-local visual skill](../.agents/skills/vcs-dream-loop-visual-quality/SKILL.md) governs scope and evidence.

### `vcs_test_worker`

Use for an independent bounded testing role when fresh context adds value.

### `$vcs-verify-pr`

This is an optional internal verifier, not the normal final review path.

The normal merge-gate review occurs externally after the implementation PR is published.

---

## 7. Work packets

Use work packets only when decomposition helps.

Recommended format:

```text
WORK PACKET

ID:
Objective:
Owner:
Branch / intended PR base:
Known evidence:
Allowed files / ownership:
Do not modify:
Required behaviour:
Required validation:
Dependencies:
Output:
```

Guidelines:

- one concern per packet;
- prefer two to four packets;
- explicit ownership;
- compact context;
- no full project history;
- no full diff paste;
- no publication by internal workers.

More than four packets usually means the feature should be reconsidered or split.

---

## 8. Worktree-safe current state

The old tracked singleton:

```text
.agents/status/CURRENT.md
```

is not safe when several worktrees operate concurrently.

The new model is:

```text
worktree A/.agents/status/CURRENT.md   ignored
worktree B/.agents/status/CURRENT.md   ignored
worktree C/.agents/status/CURRENT.md   ignored
```

Each worktree may maintain its own current-work notes.

For Coordinated, High-risk, and review-fix work, maintaining a compact local `CURRENT.md` is recommended.

The file is:

- local;
- ignored by Git;
- non-authoritative;
- disposable after the PR lifecycle.

The tracked `.agents/status/README.md` contains the template and rules.

---

## 9. Durable review handoff lives in the PR

Before PR creation or update, convert the useful local worktree state into a PR-body section.

Recommended format:

```text
## Implementation handoff

Objective:
...

Base / head:
...

Implemented:
- ...

Validation:
- ...

Not run:
- ...

Known gaps:
- ...

Reviewer focus:
- ...
```

For review-fix rounds:

```text
### Since previous review

- P1 → ...
- P2 → ...
```

The PR handoff is durable reviewer navigation, not independent evidence.

The reviewer must inspect the actual branch/diff/tests/CI.

### Admitting, changing or closing an evidence obligation

When research introduces a lasting claim, or changes what an existing claim needs, put a short explanation in its design or handoff. Describe each **assertion and consumer** separately. A study may close while a current test still depends on its data. Permanent retention alone does not require fresh replay on every PR.

- **Claim and boundary.** What observable fact must survive? Name the consumer and when it checks that fact. Distinguish active regression, historical research, human visual observation, source-era compatibility, candidate-specific release qualification and artifact provenance. One artifact can serve several of these purposes.
- **Retention and recovery.** Identify the source commit/tree and required paths, artifact IDs or digests, tools, environment and known gaps. Name the subsystem or maintainer responsible for recovering each input. If recovery fails, record what is unavailable and which claim remains unverified.
- **Freshness.** Say what requires new execution, what requires fresh metadata verification and what can be read from the original record. For example, a [source-era reader](../scripts/historical-source-execution.mjs) checks the actual source and trusted policy operands under a reviewed compatibility rule. The [qualified artifact verifier](../scripts/qualified-artifact-verify.mjs) checks the issuer, run/attempt, artifact availability, bytes and invalidations for that candidate. Retaining yesterday’s receipt cannot authorize deployment.
- **Existing protection and closure.** Link any test or retained result that already protects the assertion. Identify a negative control that would fail if protection were lost. Reopen review when a consumer, oracle, input, environment or authority changes. Before relaxing or superseding an obligation, have an independent reviewer verify the successor against the original defect and negative control at each affected boundary, including older readers. Preserve original evidence and unresolved limitations. If equivalence or ownership is unknown, keep the existing requirements.

#### Worked examples

These consumer relationships were checked at `88d05dfc41df8f037b3799f2c8ce2fdd8b81316b`. This revision identifies the inspected repository, not the source of every original observation.

| Assertion and consumer | Retention and recovery owner | What runs today and what reopens review |
| --- | --- | --- |
| The [M5U quadrature test](../src/tests/unit/groundGlassM5uQuadrature.test.ts) reads the historical M5S pixel IDs recorded by M5T, the frozen M5Q revision and the Q1–Q7 statuses. | The Ground Glass regression owner needs the [M5T report](architecture/GROUND_GLASS_M5T_QUADRATURE_SPATIAL_VALIDATION_REPORT.json), [M5Q thresholds](architecture/GROUND_GLASS_M5Q_FROZEN_THRESHOLDS.json) and [review-fix report](architecture/GROUND_GLASS_M5Q_REVIEW_FIX_2_REPORT.json) at their reviewed source. | Ordinary full Vitest executes N22/N23. Changing a retained pixel ID or Q3 status would fail its assertions. A fixture or oracle replacement must preserve those checks. This test makes no fresh native-rendering claim. |
| [M7V policy](../scripts/evaluateM7vE2eQualification.mjs) compares the 75 skipped identities in [M7R’s report](architecture/GROUND_GLASS_M7R_BROAD_E2E_QUALIFICATION_RECOVERY_REPORT.json) to its reviewed matrix. [M7W replay](../scripts/run-m7w-evidence.mjs) consumes the M7V governance report and inventory. | Historical qualification and skip-governance owners recover the registered sources, reports, matrix and inventory. Preserve the hashes and source revision M7W verifies. | [Ordinary CI](../.github/workflows/pages.yml) runs M7R integrity and M7V policy. M7W runs under the [existing historical selection and cumulative release rules](testing/HISTORICAL_EVIDENCE_QUALIFICATION.md). Losing a historical identity or changing the governance report digest breaks the corresponding comparison. A change in test discovery or source-era policy reopens review. Checking the skip list does not execute the skipped tests. |
| The [Room at Dawn architecture notes](../experiments/room-at-dawn/ARCHITECTURE_AND_LESSONS_LEARNED.md) cite the v9 human observation that a tilt adjustment redistributed sharpness. | The scene research owner keeps the [written observations](../experiments/room-at-dawn/evidence/human-acceptance-v9/README.md) and [manifest](../experiments/room-at-dawn/evidence/human-acceptance-v9/manifest.json), including the missing original screenshots and unknown capture revision. | No ordinary CI reader of this record was identified. External consumers remain unknown. Preserve the report. A claim about today’s renderer requires a new matched comparison on an identified source. Without a matched control view the new claim remains unverified. |

---

## 10. PR publication is normal completion

For PR-delivery work:

```text
implementation
→ validation
→ commit
→ safe feature push
→ verify remote feature ref
→ create/update PR with explicit base
→ reviewer handoff
```

Do not stop after commit waiting for routine approval to publish the intended feature branch.

Publication safety comes from deterministic Git operations, not from relying on implicit upstream state.

Always use an explicit feature refspec:

```bash
git push -u origin "HEAD:refs/heads/<feature-branch>"
```

Never use:

- bare `git push`;
- direct feature publication to `main`, `production`, or an integration-base branch;
- force push.

PR head and base must be explicit.

If the intended base moves concurrently, refetch and ensure the PR still targets the correct base. Unrelated base movement is not itself proof that the explicit feature push was unsafe.

---

## 11. Main must always be releasable

An ordinary release requires the whole current `origin/main` revision.

Therefore:

> Every merge to `main` must leave `main` safe to deploy.

This is the central release invariant.

### Releasable vertical slices

A large feature may land in small PRs when each merged slice is production-safe.

Typical pattern for a new scene:

```text
PR A — internal geometry/component, not public
PR B — controls/optics, still not public
PR C — guided task, still not public
PR D — integration, still not public
PR E — public activation/catalog entry
```

Every intermediate `main` remains releasable.

### Non-releasable intermediate states

When child PRs cannot independently be safe on `main`, use:

```text
integration/<feature>
```

Child PRs target that branch.

After the integrated feature is production-safe:

```text
integration/<feature>
        ↓
final integration PR
        ↓
main
```

The final PR is reviewed as the complete change against `main`.

Do not solve the problem by selectively cherry-picking finished feature commits into `production`.

---

### Local scientific review

1. Before first execution **or push**, independently inspect the complete change
   including workflows, evaluator, graph, integrity, install scripts, shims and
   resolved binaries. Reject unknown inputs. Use a clean isolated full clone,
   reviewed dependencies, Node 24, the matching Playwright Chromium cache
   (`PLAYWRIGHT_BROWSERS_PATH`), fresh Vite cache and no credentials or overrides.
2. On the committed head run `node scripts/local-qualification.mjs run OUT` once
   into a **new external private** directory. Keep raw A2, assessment, all Mirror
   lanes and controls, build, pin and prebuilt results. Preserve failures and stop.
   Reference the originals and index SHA-256 in the handoff. Keep v7/v8 receipts,
   frozen replay and failure history separate. Never dispatch them for new work.
3. A non-implementer checks the source, runtime, controls and originals and runs
   `node scripts/local-qualification.mjs verify OUT SHA256 [MERGE BASE]`
   on the original measured checkout. Check the actual GitHub refs, parent order,
   original events, attempts and CI separately for head, preview and landing.
   Reuse only for the identical complete tree and reviewed inputs in the measured
   environment. Requalify changed content. A local result covers only its actual
   backend. Hashes detect changes but cannot establish who ran the browser or
   protect against a hostile application. Reject unavailable, stale or untrusted
   evidence. No PR text, check or self-authored report authorizes publication.
4. After normal merge verify the trusted main producer and retrieved archive
   against its external pin. Compare every manifest file and content digest with
   the tested local payload. For differences, stop, review the cause and test the
   actual prebuilt payload, reopening scientific review for relevant changes.
   Record the exact main, CI, original index, payload and independent verdict
   together before requesting a release. Hosted CI checks event and content,
   product and build. The owner accepts the private review at merge and again at
   dispatch. PC6 checks the owner identity and binds the supplied review digest
   to the selected artifact. It cannot read or attest private originals.

## 12. Exact Pages release

A merge never authorizes publication. The sole supported operation is one owner-authorized
[Exact Pages release](../.github/workflows/release-single.yml) (PC6) manual dispatch
on canonical `main`, attempt 1. Keep `production` unchanged. This revision refuses
the old writer and its Pages job. `npm run promote:preflight` remains a history
diagnostic that fetches and prunes local tracking refs and can test a merge in
a disposable worktree. It never publishes.

### Before dispatch

1. Identify one operator and one bounded UTC window through final reconciliation.
   Inspect actual permissions, clients, automation, workflow registrations, rerunnable
   history, queued, waiting and active jobs, tags, drafts and deployments. Exclude
   competing dispatches, reruns, merges, pushes, API writers and routine registry
   changes. The `single-release` group cannot exclude other writers. Abort if
   exclusive operation cannot be established.
2. At review on 2026-12-27 UTC, neither `main` nor `production` had branch protection
   or applicable rules. Older copies still contain publishers. Keep
   `deploy-production.yml`, `retained-release.yml` and `qualified-artifact.yml`
   disabled. Confirm `ARTIFACT_DEPLOYMENT_ENABLED=true`, main-only `github-pages`,
   required reviewer and disabled administrator bypass. Self-review was allowed.
   Recheck live settings each time. Where operator exclusion cannot suffice,
   separately authorize a rule locking the legacy ref against changes and deletion
   without bypass, and restrict other dispatch and write access to the operator.
   A branch rule alone cannot exclude tag, Release or Pages clients.
3. Independently inspect the reviewed controller and current main SHA, live
   `A2_AUTHORITY_REGISTRY` and full history with owner access, invalidations,
   original issuer and receipt evidence, retained bytes and last reconciled
   deployment or incident. For ordinary publication verify the exact current main
   push run and current successful attempt, matching producer jobs, steps, logs,
   build and payload. Require the independent local review above for current content. Verify original hosted evidence for historical rollback.
   Never authorize an unknown post-merge SHA.
4. Obtain explicit owner permission for **this request and all its effects**.
   Record `mode`, full `source` and `previous` (expected deployment or blocking
   incident ID). Supply only the applicable additional inputs below.

| Mode | Additional inputs |
| --- | --- |
| `new` | Exact main CI `run`, `attempt`, candidate `artifact` ID and `proof` (SHA-256 of independently reviewed local `index.json`) |
| `qualified` | Issuer `run`, `attempt`, qualified `artifact` ID and `proof` (SHA-256 of `qualified.json`) |
| `retained` | Published `release` ID and `proof` (SHA-256 of `release.json`) |
| `rollback` | Retained inputs plus prior successful PC6 `run`, `attempt` and `prior_deployment` ID for that exact earlier source and payload |

Rollback requires verified original authority, issuance and previous successful
deployment of the retained bytes. It does not require a new measurement or the
latest main CI for that source. Only `retained` and `rollback` support separately
reviewed `recovery` JSON bound to the blocking incident and selected content.

### First write, approval and reconciliation

Dispatch **Actions → Exact Pages release** on `main` once, with the approved
inputs. Dispatch authorizes preparation and Actions uploads. For `new` and
`qualified` it must also authorize retention **before Pages approval**. PC6
checks the selection, issuer, archive, record, invalidations and existing state.
It rechecks the selected evidence before each retention command. The two assets
share one upload command and can be partially written.
It can create an annotated tag object and visible `vcs-<source>` ref, create a
draft, upload `qualified-pages.zip` and `release.json`, verify the draft, publish
the Release and read it back. There is no operator pause before these writes.
If those effects cannot be authorized up front, do not dispatch.
`retained` and `rollback` reuse a verified Release.

Before approving `github-pages`, repeat the owner reads. Compare the live registry
SHA-256 to the admission summary. Check the exact run,
source, previous outcome, incident if any, tag, asset IDs, record, descriptor,
manifest, payload and Pages package digests against the run summary and remote
evidence. Approval gates the deploy job only. After all writer jobs terminate,
reconcile actual tag and Release contents, approval, job and step log, Pages
operation, deployment statuses and public samples against the manifest.

The workflow sees a registry snapshot. External changes can escape it and owner
reads are non-atomic. On drift, timeout or a competing writer, stop approvals and
seek separately authorized cancellation, drain and reconciliation. **Revoke
immediately when required**, even during a write. Cancellation cannot undo
effects. Preserve the evidence and prohibit automatic retries or reopening.

### Recovery

For an orphan tag, partial draft, lost response, rejected job or uncertain deploy,
preserve actual refs, drafts, assets, logs and public bytes. Inspect remote state
before classifying the outcome. Never overwrite, delete or recreate blindly.
A failed run can have published. Missing receipt, log or operation proof blocks
reliance on that history. Keep the operation stopped until independently reconciled.

If the controller fails, start from a clean, independently authenticated known-good
controller and prove the prior payload and operation using original evidence.
Never run the suspect code to approve its repair. Carry forward all subsequent
revocations, invalidations, incidents and writer retirement. Use a separately
authorized eligible rollback or a reviewed forward repair PR with fresh validation.
Never restore the entire old tree or rewrite history.

### Historical qualification and deployment state

The legacy `production` ref cannot identify the deployed payload. The following
historical checks remain relevant to replay. A legacy production push cannot
deploy through this revision.

Historical qualification has two policies. Pull requests and ordinary pushes
qualify the changed paths and their registered evidence dependency closure. A
production push proves the canonical merge from its event `before` and `after`
objects, verifies the promoted second parent as a main revision, checks exact
source and destination tree identity, and qualifies the cumulative range from
the fixed historical policy baseline to that source. A successful incremental
main workflow is not reused as proof that every cumulative archive was
qualified. All currently registered historical validators run for production
releases, and ordinary application CI, browser smoke, production preview,
evidence integrity, and build checks still gate deployment.

All event modes use the same evidence ownership classifier. A changed path can
belong to a registered historical validator, an explicitly registered
ordinary-CI owner, qualification infrastructure, legitimate non-evidence
documentation, or an unresolved evidence dependency. `NOT_APPLICABLE` for an
ordinary-CI-owned path means only that the historical archive lane does not
run that owner twice; the corresponding ordinary check remains mandatory.
Nested legacy evidence roots are fail-closed detection scopes, not archival
exemptions, and unknown additions under them must be resolved during
development qualification rather than first appearing in a production gate.

The fixed baseline records exact pre-policy Git blob identities and explicit
ownership/disposition metadata. Unchanged archival material without a current
equivalent validator may be accepted only as a distinct
`QUALIFIED_WITH_LEGACY_ARCHIVAL` production decision; that decision does not
claim a validator passed or establish optical, renderer, or runtime
correctness. Modifying, deleting, or renaming baseline content invalidates
that disposition and returns the changed path to normal qualification. New
unknown evidence stays fail-closed. A newly registered validator supersedes
its family's archival-only disposition.

Because production qualification always starts at the fixed baseline rather
than the immediately preceding production commit, a failed cumulative release
cannot disappear when a later production event has a small Git diff. The
baseline is not a last-deployed marker, and this policy does not infer
deployment success from production history. Do not bypass either qualification
or the ordinary CI/deployment gates to recover a skipped release.

---

## 13. Validation strategy

Validation follows complexity and changed contracts, not PR existence. See [CI commands](testing/CI_COMMANDS.md) for the operational interface.

- **Micro:** nearest meaningful proof and diff/status checks; avoid full CI and implementation-mirroring tests for trivial reversible changes.
- **Focused:** prefer focused Local CI during implementation, adding relevant static checks when needed.
- **Coordinated:** start with Affected against the intended base, inspect ownership and evidence completeness, and escalate only for actual gaps or integration risk. Provisional or unmapped owners retain the conservative fallback and incomplete status.
- **High-risk:** add full Local CI when justified and targeted browser, Production Preview, or native proof for the actual contract. Extended Local E2E is an explicit broad-regression escalation, not an automatic consequence of a merge, renderer change, or individual workflow.

Reuse evidence only for the same verified source state and rerun when changes, incomplete evidence, or independent qualification require it. Stop broadening once the required evidence passes. Local results are implementation feedback; independent authoritative GitHub CI remains required, including full Vitest and applicable browser and historical checks.

---

## 14. Test integrity

A test is useful only if it could detect the original defect.

Invalid proof patterns include:

- full reload used to prove SPA cleanup;
- unreachable control values injected directly;
- prop-mirroring attributes used to prove internal lifecycle;
- screenshot size as the only render proof;
- broad warning suppression;
- task-threshold reduction instead of fixing reachability/physics.

---

## 15. Model routing philosophy

Custom-agent model assignments are executable in:

```text
.codex/agents/*.toml
```

`MODEL_ROUTING.md` documents those assignments and their rationale.

Worker agents are bounded-context roles, not weak-model roles.

The current model experiment may change worker models or reasoning effort without changing:

- delegation semantics;
- PR delivery;
- release topology;
- worktree handoff;
- domain skill contracts.

Experimental context-management configuration should be treated separately from the durable harness until explicitly enabled.

---

## 16. Maintenance

Update this workflow when:

- skill/agent roles materially change;
- publication or release topology changes;
- a repeated failure reveals a missing invariant;
- model-routing rationale changes enough to affect the human explanation.

When changing executable agent policy, update the actual owning file first and keep this document synchronized as explanatory documentation.
