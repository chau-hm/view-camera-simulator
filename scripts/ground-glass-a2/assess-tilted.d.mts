export const A2_TILTED_CAPTURE_SOURCE_PINS: Readonly<{
  historicalClean: string;
  finalIntegrationRecapture: string;
  postMainRecapture: string;
}>;

export function isSupportedTiltedCaptureSource(source: unknown): source is string;
export function isAuditedTiltedActivationDiff(source: unknown, rawDiff: unknown): boolean;
export type A2TiltedCandidateContext = Readonly<{repositoryRoot:string;candidateSha:string;candidateTree?:string}>;

export function evaluateA2TiltedVisibilityRecovery(legacy: unknown, extended: unknown, state: string): Readonly<{
  accepted: boolean;
  issues: readonly string[];
  ledger: Readonly<{
    sampleCount: number;
    preservedByKind: Readonly<Record<string, number>>;
    openSamples: number;
    newlyVisibleByKind: Readonly<Record<string, number>>;
    stillClipped: number;
    unexpectedFirstHitChanges: number;
    transitions: Readonly<Record<string, number>>;
  }>;
}>;

export function evaluateTiltedQualification(root: string, candidateContext?: A2TiltedCandidateContext): Readonly<{
  schema: string;
  accepted: boolean;
  issues: readonly string[];
  captureSource: string | null;
  captureSourceProfile: string | null;
  sourceEvidence: Readonly<Record<string, unknown>>;
  visibility: Readonly<Record<string, unknown>>;
  selection: unknown;
  witnessResults: Readonly<Record<string, unknown>>;
  signWitnesses: readonly string[];
  orientationQualifiedWitnesses: readonly string[];
  limitations: readonly string[];
}>;
