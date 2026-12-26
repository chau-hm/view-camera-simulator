export type A2CandidateEvidenceInput = Readonly<{
  repositoryRoot: string;
  candidateSha: string;
  candidateTree: string;
  evidenceRoot: string;
  sourceEra?: Readonly<{ id: "a2-architecture-foreground-r188-raster/v1" }>;
}>;

export type A2CandidateEvidenceResult = Readonly<{
  schema: "a2-current-candidate-evidence/v1";
  accepted: boolean;
  issues: readonly string[];
  executionTrust: "local-diagnostic";
  candidate: Readonly<Record<string, unknown>> | null;
  assessment: Readonly<Record<string, unknown>>;
  runtime: Readonly<Record<string, unknown>>;
  reset: Readonly<Record<string, unknown>> | null;
  tilted: Readonly<Record<string, unknown>> | null;
  evidence: Readonly<Record<string, unknown>>;
}>;

/** Recompute raw A2 evidence with this module's sibling assessors against the exact clean candidate checkout. */
export function assessA2CandidateEvidence(input: A2CandidateEvidenceInput): Promise<A2CandidateEvidenceResult>;
