export const A2_CURRENT_DEPENDENCY_PROFILE: Readonly<{
  id: "a2-architecture-foreground-webgl2-v1";
  baselineSha: string;
  baselineTree: string;
  sceneId: "architecture-foreground";
  seed: 284719;
  schemaVersion: 1;
  backend: "webgl2";
}>;

export type A2DependencyClassification = {
  decision: "A2_EXISTING_QUALIFICATION_REUSABLE" | "A2_CURRENT_QUALIFICATION_REQUIRED" |
    "A2_DEPENDENCY_CLOSURE_UNRESOLVED";
  candidateSha: string | null;
  candidateTree: string | null;
  candidateParents: string[];
  profileId: string;
  baselineSha: string;
  baselineTree: string;
  dependencyDigest: string | null;
  changedPaths: string[];
  unknownPaths: string[];
  unrelatedPaths: string[];
  reason: string;
};

export function classifyA2Candidate(options?: {
  repositoryRoot?: string;
  candidateSha?: string;
}): A2DependencyClassification;
