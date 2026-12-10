# Versioned A2 qualification authority

Repository maintainers enroll reviewed sources through the Actions repository variable `A2_AUTHORITY_REGISTRY`. The source must be an exact commit on fetched canonical main. Keep an independently approved record of each registry update. Preserve the association of a profile ID with its original source. The source identifies immutable Git objects for the workflow, the evidence contract, and all required authority inputs.

## Enroll and rotate

For initial enrollment, save the following structure to a local JSON file, replacing the example ID, source and UTC start time with the reviewed values.

```json
{
  "activeSource": "<full canonical bootstrap commit SHA>",
  "profiles": [
    {
      "profileId": "a2-v1",
      "source": "<same full canonical bootstrap commit SHA>",
      "startsAt": "<UTC ISO 8601 issuance start>",
      "status": "active"
    }
  ]
}
```

After independent review and canonical integration, an authorized maintainer installs the registry.

```sh
gh variable set A2_AUTHORITY_REGISTRY --repo chau-hm/view-camera-simulator < reviewed-registry.json
```

The protected main workflow checks out the active enrollment by commit and compares its authority inputs with the actual dispatch commit. It records the profile ID, enrollment source, dispatch SHA, execution SHA, and workflow blob. Candidate commit, tree, parents and dependency digest are separate receipt fields. New main commits with identical authority inputs can issue through the same enrollment. The active version must match at both the capture and the assessment job. A rotation while a run is in progress can require a new dispatch.

Rotation enrolls a new source and distinct profile ID, points `activeSource` at that source, and marks the previous profile `retired` with an exclusive UTC `endsAt`. Preserve previous registry entries to support verification. A receipt from a retired version must fall within its issuance window and satisfy its original source, scope, evidence and retention rules. Marking a version `revoked` blocks all its evidence. A compromised active version should be revoked immediately, including when no replacement is ready. An empty or invalid registry blocks qualification until an active version is available.

## Authority inputs

`scripts/ground-glass-a2/authority-profile.mjs` compares Git object names, file modes, paths and tree entries. It covers the A1/A2 capture, replay, classifier, assessment and admission modules, source-fetch and Mirror Shift dependencies, extraction, optical specifications, test fixtures, render-quality helpers, frame/orientation checks, package manifest and lock, and browser/build configuration. The closure also checks optional local config, package resolution boundaries and alternative config files when present. The workflow pins GitHub Actions to commit SHAs and selects Node 24.3.0 and Ubuntu 24.04. GitHub runner images and browser/GPU execution remain external runtime inputs, observed by the capture.

Candidate application and shader bytes are measured inputs to C2/C3. The independent assessment job reads candidate source data from its separate checkout and executes the enrolled tooling. The capture runner executes the selected candidate and cannot establish isolation from malicious application code sharing its filesystem. The canonical workflow and independent admission check are both necessary. The reusable verifier obtains enrollment only from a repository-controlled registry and checks dispatch ancestry and exact authority object equality, including for previously issued receipts.

An authority-affecting change requires a separately reviewed enrollment. No enrollment change is necessary for unrelated application work that leaves these inputs identical. Release and PR gates should select the exact candidate and rerun admission after a receipt is produced. See the bootstrap runbook for the integration order.
