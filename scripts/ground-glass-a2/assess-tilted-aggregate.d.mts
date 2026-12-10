export type A2TiltedAggregateResult = Readonly<{
  schema: "a2-tilted-optical-aggregate/v1";
  accepted: boolean;
  issues: readonly string[];
  application: Readonly<Record<string, unknown>>;
  controlledResponse: Readonly<Record<string, unknown>>;
  inputs?: Readonly<{
    applicationCaptureDirectory: string;
    fixtureObservationPath: string;
    fixtureObservationSha256: string | null;
    evaluatedObservationSha256: string | null;
    cachedDecisionIgnored: boolean;
  }>;
}>;
export type A2TiltedCandidateContext = Readonly<{repositoryRoot:string;candidateSha:string;candidateTree?:string}>;

export function deriveA2TiltedAggregate(application: unknown, fixture: unknown, candidateContext?: A2TiltedCandidateContext): A2TiltedAggregateResult;
export function evaluateA2TiltedAggregate(
  applicationCaptureDirectory: string,
  fixtureObservationPath: string,
  candidateContext?: A2TiltedCandidateContext,
): A2TiltedAggregateResult;
