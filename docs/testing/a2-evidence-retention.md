# A2 evidence retention and recovery

## Immutable baseline

The canonical file is `a2-retained-evidence-v1.zip`, 123,539,687 bytes with SHA-256 `fb5a82c01abd6d7115165211732d2a9eeaf020d0325537bdeba49c179f2b1758`. Its 197 members comprise 194 authenticated inputs and the three original SHA256SUMS files. The controlled tilted fixture has its own reviewed digest. The archive uses stored ZIP members and fixed metadata. Its digest covers paths, file order, metadata and all bytes. The existing C1 profile separately authenticates individual inputs and historical source. [Historical replay profile](a2-historical-profile.md)

The approved local historical evidence directory contains the four original input directories. A complete second copy belongs in a named release asset in the canonical repository after independent bootstrap review. The asset ID is a locator. The digest compiled into the reviewed authority fixes the bytes across transport replacements.

### Assemble and verify

Use Node 24, Python 3, and a canonical checkout with access to the original A2 Git objects. Choose a new output filename. The packer refuses to overwrite any existing archive.

```sh
node scripts/ground-glass-a2/retained-archive.mjs pack "$RETAINED_A2_ROOT" "$OUTPUT_DIR/a2-retained-evidence-v1.zip"
node scripts/ground-glass-a2/retained-archive.mjs verify "$OUTPUT_DIR/a2-retained-evidence-v1.zip"
python3 scripts/extract-pages-artifact.py "$OUTPUT_DIR/a2-retained-evidence-v1.zip" "$OUTPUT_DIR/fresh-restore"
node scripts/ground-glass-a2/historical-profile.mjs --acquire --evidence-root "$OUTPUT_DIR/fresh-restore"
```

### Enroll and restore

After independent review and bootstrap integration, use an approved evidence release in `chau-hm/view-camera-simulator` with a verified release tag. Upload the verified file once, inspect the returned asset ID, state, size and digest, and enroll only the matching ID. Avoid modifying production release tags or overwriting existing assets.

```sh
repo=chau-hm/view-camera-simulator
gh release upload "$EVIDENCE_RELEASE_TAG" "$OUTPUT_DIR/a2-retained-evidence-v1.zip" --repo "$repo"
gh release view "$EVIDENCE_RELEASE_TAG" --repo "$repo" --json assets --jq '.assets[]|select(.name=="a2-retained-evidence-v1.zip")|{apiUrl,name,size,digest,state}'
gh api "repos/$repo/releases/assets/$ASSET_ID" --jq '{id,name,size,digest,state}'
A2_HISTORICAL_RELEASE_ASSET_ID="$ASSET_ID" node scripts/ground-glass-a2/retained-archive.mjs restore "$OUTPUT_DIR/enrollment-check.zip"
gh variable set A2_HISTORICAL_RELEASE_ASSET_ID --body "$ASSET_ID" --repo "$repo"
```

Use `GH_TOKEN` with contents read for the hosted restore. A maintainer needs release asset write and Actions variable write only for enrollment. Restore retrieves the actual canonical asset bytes and verifies their exact size and digest before writing a new file. To recover a deleted release asset, rebuild and verify the ZIP from retained bytes, upload and verify a replacement under the approved evidence release, then update the locator. If the original input bytes are unavailable locally, use the independently enrolled release copy. If neither source exists, historical admission fails until the authentic bytes are recovered.

The optional repository variable `A2_HISTORICAL_EVIDENCE_ARTIFACT_ID` selects a GitHub Actions cache named `a2-retained-evidence-v1` containing just the canonical ZIP as a file. It can be omitted. A missing or expired cache falls back to the canonical release asset. A transport digest mismatch, malformed inventory or altered inner ZIP fails admission. Expiring caches carry no authority to update the immutable baseline.

## Candidate evidence

Raw observations, independent assessment and final receipt share the issuing run and attempt. The workflow requests 90 days of artifact retention. GitHub’s reported expiry determines availability. The release verifier requires live, unexpired evidence for its exact source and an eligible authority. Retirement preserves earlier eligible receipts within their window. Revocation rejects the affected profile. A copied or locally cached candidate report cannot renew its authority.

Requalify an expired candidate using canonical main and a currently enrolled compatible authority. Dispatch the exact release-selected commit or current PR merge source, observe the run complete, then verify admission and rerun the blocked checks. Requalification produces a new run, new artifacts and a separate receipt. If the execution profile cannot qualify that source, release remains blocked pending an independently reviewed compatible authority.

```sh
gh workflow run a2-qualification.yml --repo chau-hm/view-camera-simulator --ref main -f source_sha="$SOURCE_SHA"
gh run list --repo chau-hm/view-camera-simulator --workflow a2-qualification.yml --event workflow_dispatch --json databaseId,displayTitle,headSha,status,conclusion
gh run watch "$QUALIFICATION_RUN_ID" --repo chau-hm/view-camera-simulator --exit-status
```

## Recovery evidence

Two local builds from the approved archive input directory produced identical ZIPs at the pinned digest above. The restored copy passed both original assessors on detached `7d781fc9592dc976c7c6185ca4228167abfda0f4`, with 194 inputs and three manifests. The focused tests additionally exercise expired-cache fallback, exact inner and outer transport bytes, wrong cache members, corrupted release content, missing storage and wrong locator. Canonical release enrollment and hosted admission require separate operational evidence.
