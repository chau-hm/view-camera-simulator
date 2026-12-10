import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { verifyInventory } from "../render-quality/lighting/archiveInventory";
import type { RunManifest } from "../render-quality/lighting/manifest";

const retained = gunzipSync(readFileSync("docs/render-quality/rq1b/chromium-webgl2-records.json.gz")).toString("utf8");
function fixture() {
  const runs = new Map<string, RunManifest>();
  const archive = JSON.parse(retained, (_key, value) => {
    if (value?.schemaVersion === 2 && value.runId) runs.set(value.runId, value);
    return value;
  });
  return { archive, runs };
}

describe("retained RQ1-B experiment inventory", () => {
  it("verifies the actual control pairs and separates self, same-launch and separate-launch repeats", () => {
    const { archive, runs } = fixture();
    const result = verifyInventory(archive, runs);
    expect(result.experiments).toHaveLength(12);
    expect(result.fixtureRepeats).toEqual({ total: 468, self: 52, withinSession: 104, betweenSessions: 312, maxAbsDelta: 0, maxAbsRgbDelta: 0 });
    expect(result.groundGlassRepeats).toEqual({ total: 8, self: 2, withinSession: 0, betweenSessions: 6, maxAbsDelta: 0, maxAbsRgbDelta: 0 });
    expect(result.backend.nativeWebGPU).toBe("NOT_VERIFIED");
    expect(result.backend.gpuTimerQuery).toBe("UNSUPPORTED");
  });
  it("detects a missing angular experiment group", () => {
    const { archive, runs } = fixture();
    archive.datasets.controlled.comparisons.angle60 = [];
    expect(() => verifyInventory(archive, runs)).toThrow(/angle60 count/);
  });
  it("rejects a valid comparison relabelled as an independent confirmation", () => {
    const { archive, runs } = fixture();
    archive.datasets.controlled.repeatability[0].session = 2;
    expect(() => verifyInventory(archive, runs)).toThrow(/session or tolerance/);
  });
  it("requires an independently observed intervention for each between-session confirmation", () => {
    const { archive, runs } = fixture();
    const confirmation = archive.datasets.throughput.confirmations.at(-1);
    confirmation.interventionRunId = confirmation.baselineRunId;
    expect(() => verifyInventory(archive, runs)).toThrow(/run association/);
  });
  it("rejects contradictory timer capability and stored HDR stage ratios", () => {
    const { archive, runs } = fixture();
    const flags = archive.datasets.controlled.repeat["1/cornell-box"][0].capabilities;
    flags.timerQueryExtension = true;
    expect(() => verifyInventory(archive, runs)).toThrow(/E11/);
    flags.timerQueryExtension = false;
    archive.datasets.hdr.stageRatios[2].stoppedRatio = 1;
    expect(() => verifyInventory(archive, runs)).toThrow(/HDR stage ratio/);
  });
  it("checks the percentile summary against retained individual change latencies", () => {
    const { archive, runs } = fixture();
    archive.datasets.throughput.changeLatency.p50++;
    expect(() => verifyInventory(archive, runs)).toThrow(/latency summary/);
  });
});
