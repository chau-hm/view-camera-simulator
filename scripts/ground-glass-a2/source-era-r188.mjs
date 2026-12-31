// Trusted entry selected only by the exact enrolled authority and candidate
// proof. The capture runner executes the byte-verified producer in the
// candidate checkout. Assessment imports its own enrolled code.
import { assessA2CandidateEvidence } from "./candidate-assessment.mjs";
import { R188_RASTER_PROFILE } from "./r188-raster-profile.mjs";

export function captureR188({ captureWithReset }) {
  return captureWithReset("scripts/ground-glass-a2/capture-reset-r188.mjs");
}

export function assessR188({ repositoryRoot, candidateSha, candidateTree, evidenceRoot }) {
  return assessA2CandidateEvidence({ repositoryRoot, candidateSha, candidateTree, evidenceRoot, sourceEra: R188_RASTER_PROFILE });
}
