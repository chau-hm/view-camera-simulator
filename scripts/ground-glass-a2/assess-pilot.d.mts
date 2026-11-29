export type A2PilotPart = {accepted:boolean; issues:string[]};
export function evaluatePilotApplicationEvidence(root:string): A2PilotPart & {witnesses:Record<string,unknown>};
export function evaluatePilotAggregate(root:string|null,fixtureObservation:unknown): Promise<{decision:'BLOCKED'|'QUALIFIED';accepted:boolean;issues:string[];strongerForeground:unknown}>;
/** Exact reviewed five-blob capture change, or no change at all. */
export function isAuditedCaptureSourceDiff(source:string,rawDiff:string): boolean;
