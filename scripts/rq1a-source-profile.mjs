// Candidate from PR #422 at 2a56ef0537613dff4e0a6ee0e72b46d715ea4730.
// Update only through source-profile review. These are one audited combination.
export const RQ1A_VALIDATION_BLOBS = Object.freeze({
  "package.json": "77fa4ffdc163dd2c66020b42350af128b1d90a61",
  "scripts/local-ci/owners.json": "08ef650b35b5fa63501a6151e10e8904cc50a889",
  "scripts/ci-local.mjs": "ce202075568c5ad01596810d5a2f5d0c6d52b5b4",
  "scripts/local-ci/reporting.mjs": "17f8e55ffab2ae1da58d9cae3cf3c3174c396936",
});

// A1 uses SHA-256 for byte identities. The historical producer retains its
// own independent package digest.
export const RQ1A_PACKAGE_SHA256 = "01b6bc12791f1d84cdc0d6cdabc7e03bbaa9fd4c3700c3c857bbed1b71c32369";

export function matchesAuditedRQ1APackageDelta(actual, reviewedDiff) {
  const packageEntry = `:100644 100644 67632e46d4929703cfea38ebb7635f2f3bed58e0 ${RQ1A_VALIDATION_BLOBS["package.json"]} M\0package.json\0`;
  return actual === reviewedDiff || actual === packageEntry + reviewedDiff;
}
