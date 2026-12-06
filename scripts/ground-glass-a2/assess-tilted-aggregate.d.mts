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

export function deriveA2TiltedAggregate(application: unknown, fixture: unknown): A2TiltedAggregateResult;
export function evaluateA2TiltedAggregate(
  applicationCaptureDirectory: string,
  fixtureObservationPath: string,
): A2TiltedAggregateResult;
