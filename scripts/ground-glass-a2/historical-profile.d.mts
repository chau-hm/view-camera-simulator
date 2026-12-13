import type { spawnSync } from "node:child_process";

type SourceIdentity = { source: string; tree: string };
type HistoricalOptions = { repositoryRoot?: string; acquire?: boolean };
export const A2_HISTORICAL_PROFILE: Readonly<SourceIdentity & {
  id: string;
  repository: string;
  scope: string;
  resetProducer: string;
  tiltedProducer: string;
  tiltedFixtureProducer: string;
  canonicalIntegration: string;
  browserPredecessor: string;
}>;
export type A2HistoricalAuthentication = typeof A2_HISTORICAL_PROFILE & {
  producerAncestryVerified: string[];
  sourceChecks: (SourceIdentity & { method: string; verified: string })[];
  rawDiffSha256: string;
  evaluatorBlobs: Readonly<Record<string, string>>;
  incorporation: {
    reviewedFeature: string;
    canonicalIntegration: string;
    canonicalParent: string;
    tree: string;
    browserPredecessor: string;
  };
};
export function authenticateA2HistoricalProfile(options?: HistoricalOptions & { run?: typeof spawnSync }): A2HistoricalAuthentication;
export function authenticateA2HistoricalEvidence(options: { evidenceRoot: string; snapshotRoot?: string }): { files: number; manifests: number };
export function replayA2HistoricalProfile(options: HistoricalOptions & { evidenceRoot: string }): {
  decision: "A2_IMMUTABLE_HISTORICAL_REPLAY_PASS";
  profile: A2HistoricalAuthentication;
  evidenceInventory: ReturnType<typeof authenticateA2HistoricalEvidence>;
  reset: { accepted: boolean; decision: string; issues: string[] };
  tilted: { accepted: boolean; schema: string; issues: string[] };
};
