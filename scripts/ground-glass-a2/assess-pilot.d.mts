export type A2PilotPart = {accepted:boolean; issues:string[]};
export type A2PilotCandidateContext = Readonly<{repositoryRoot:string;candidateSha:string;candidateTree?:string}>;
export function evaluatePilotApplicationEvidence(root:string, profile?:'historical'|'current-dc9f4983'|'candidate', candidateContext?:A2PilotCandidateContext): A2PilotPart & {witnesses:Record<string,unknown>};
export type A2PilotFixtureInput = Readonly<{
  clipFixtureObservation?: unknown;
  clearEdgeObservation?: unknown;
}>;
export type A2PilotFixtureDecision = Readonly<{
  accepted:boolean;
  issues:string[];
  clip:Readonly<{accepted:boolean;issues:string[];decision:unknown}>;
  clearEdge:Readonly<{accepted:boolean;issues:string[];decision:unknown}>;
}>;
export function evaluatePilotAggregate(root:string|null,fixtureInput:unknown,profile?:'historical'|'current-dc9f4983'|'candidate',candidateContext?:A2PilotCandidateContext): Promise<{
  decision:'BLOCKED'|'QUALIFIED';
  accepted:boolean;
  issues:string[];
  application:A2PilotPart & {witnesses:Record<string,unknown>};
  strongerForeground:unknown;
  fixture:A2PilotFixtureDecision;
}>;
/** Exact reviewed five-blob capture change, or no change at all. */
export function isAuditedCaptureSourceDiff(source:string,rawDiff:string): boolean;
