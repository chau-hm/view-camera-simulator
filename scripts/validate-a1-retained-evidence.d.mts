export const A1_RETAINED_SOURCE_COMMIT: string;
export function verifyA1HistoricalSources(pins: Record<string, string>, options?: { revision?: string; cwd?: string }): Record<string, Uint8Array>;
export function verifyA1CurrentEvaluators(pins: Record<string, string>, options?: { cwd?: string }): void;
export function validateA1RetainedEvidence(root: string, suppliedRecord?: unknown): {
  integrity: "PASS";
  qualification: "PARTIAL";
  evidenceType: "retained-offline";
};
export function validateA1IntegratedEvidence(root: string, suppliedRecord?: unknown): Promise<{
  integrity: "PASS";
  qualification: "PARTIAL" | "QUALIFIED";
  evidenceType: "retained-offline";
  contracts: Record<"D1" | "D2" | "D3" | "D4" | "D5" | "D6", "QUALIFIED" | "PARTIAL">;
}>;
