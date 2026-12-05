export function browserProfile(blob: string): 'legacy' | 'seeded' | null;
export function verifySeededGatherEvidence(gatherLog: string, controlsLog: string): void;
export function assessMirrorShiftRun(input: unknown): {
  status: string; source: string; runId: string; attempt: number; jobId: string;
  routeStep: number; changedPathCount: number; reflection: string;
  sharedGather: string; cumulativeQualification: string;
};
export function findExecutedMirrorShiftRun(input: { source: string; tree: string; workflowBlob: string }, options?: Record<string, unknown>): null | {
  status: string; source: string; tree: string; reflection: string; sharedGather: string; runId: string; attempt: number; jobId: string;
  details: { source: string; tree: string; routeLog: string; reflectionLog: string; gatherLog: string };
};
