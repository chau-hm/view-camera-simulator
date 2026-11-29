import { describe, expect, it } from "vitest";
import { assessMirrorShiftRun } from "../../../scripts/mirror-shift-run-evidence.mjs";

const source = "7a19cd887ca1cb5308d3e908ffdf7f749c8a9bee";
const blob = "28afdd9eed1d88749cf3956233ffdb04f30090a9";
const route = "Select current-head browser contracts";
const setup = "Install dependencies and Chromium";
const reflection = "Run Mirror Shift WebGL reflection qualification";
const gather = "Run ordinary Ground Glass gather qualification";
const steps = [route, setup, reflection, gather].map((name, i) => ({
  name, number: i + 1, status: "completed", conclusion: i === 0 ? "success" : "skipped",
}));
const log = (r: boolean, g: boolean) => `2026-11-29T11:52:50.3857589Z Inspected 10 changed paths. Mirror Shift reflection: ${r}. Shared gather: ${g}.\n`;
function fixture() {
  const run = { id: 42, run_attempt: 1, path: ".github/workflows/mirror-shift-qualification.yml", event: "push", head_branch: "main", head_sha: source,
    repository: { full_name: "chau-hm/view-camera-simulator" }, head_repository: { full_name: "chau-hm/view-camera-simulator" }, status: "completed", conclusion: "success" };
  const job = { id: 55, name: "reflection", run_id: 42, run_attempt: 1, head_sha: source, status: "completed", conclusion: "success", steps: structuredClone(steps) };
  return { source, workflowBlob: blob, run, attempt: 1, jobs: { total_count: 1, jobs: [job] }, routeLog: log(false, false) };
}
describe("source-bound Mirror Shift push evidence", () => {
  it("distinguishes a proven skipped push from cumulative qualification", () => {
    expect(assessMirrorShiftRun(fixture())).toMatchObject({ reflection: "NOT_APPLICABLE_TO_PUSH", sharedGather: "NOT_APPLICABLE_TO_PUSH", cumulativeQualification: "NOT_ESTABLISHED" });
  });
  it("accepts successful required browser steps", () => {
    const x = fixture(); x.routeLog = log(true, true);
    for (const step of x.jobs.jobs[0].steps) step.conclusion = "success";
    expect(assessMirrorShiftRun(x)).toMatchObject({ reflection: "EXECUTED", sharedGather: "EXECUTED" });
  });
  it.each(["failure", "skipped"])("rejects a required reflection step with %s conclusion", (conclusion) => {
    const x = fixture(); x.routeLog = log(true, false); x.jobs.jobs[0].steps[1].conclusion = "success"; x.jobs.jobs[0].steps[2].conclusion = conclusion;
    expect(() => assessMirrorShiftRun(x)).toThrow();
  });
  it("rejects the wrong source, unreviewed workflow, and missing routing evidence", () => {
    for (const mutate of [
      (x: ReturnType<typeof fixture>) => { x.run.head_sha = "0".repeat(40); },
      (x: ReturnType<typeof fixture>) => { x.workflowBlob = "0".repeat(40); },
      (x: ReturnType<typeof fixture>) => { x.routeLog = ""; },
      (x: ReturnType<typeof fixture>) => { x.jobs.total_count = 2; },
      (x: ReturnType<typeof fixture>) => { x.routeLog += x.routeLog; },
      (x: ReturnType<typeof fixture>) => { x.jobs.jobs[0].id = 0; },
      (x: ReturnType<typeof fixture>) => { x.jobs.jobs[0].steps[1].number = x.jobs.jobs[0].steps[0].number; },
      (x: ReturnType<typeof fixture>) => { x.jobs.jobs.push(structuredClone(x.jobs.jobs[0])); x.jobs.total_count = 2; },
    ]) { const x = fixture(); mutate(x); expect(() => assessMirrorShiftRun(x)).toThrow(); }
  });
  it("rejects inconsistent routing and skipped required gather", () => {
    const x = fixture(); x.routeLog = log(false, true); expect(() => assessMirrorShiftRun(x)).toThrow();
    x.routeLog = log(true, true); x.jobs.jobs[0].steps[1].conclusion = "success"; x.jobs.jobs[0].steps[2].conclusion = "success";
    expect(() => assessMirrorShiftRun(x)).toThrow();
  });
});
