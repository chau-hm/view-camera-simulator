import { describe, expect, it, vi } from "vitest";
import { E08Transaction, type Arm, type Draw } from "../render-quality/lighting/e08Transaction";

const owner = { generationId: "renderer-A", requestId: "restore-f11", runtimeOwnerId: "owner-A",
  resourceGeneration: 1, subjectGeneration: 1, subjectId: "plane-A", allocationId: "source-A", fixture: "photographic-throughput", aperture: 11 };
const arm: Arm = { ...owner, token: "experiment", variant: "known" };
const frame = (n: number): Draw => ({ ...owner, frameId: "renderer-A:frame:" + n });
const display = (n: number) => ({ ...frame(n), runtimeRequestId: owner.requestId, runtimeGenerationId: owner.generationId });
const completed = (n: number) => ({ status: "completed", frameId: frame(n).frameId });
const copied = (n: number) => ({ ...arm, ...frame(n) });
function armed() {
  const tx = new E08Transaction<ReturnType<typeof copied>>();
  expect(tx.begin(arm, () => true)).toBe(true);
  return tx;
}

describe("E08 source intervention and accepted display", () => {
  it("discards an unaccepted provisional sample and consumes the authorized token only once", () => {
    const tx = armed();
    for (const n of [1,2]) {
      const draw = vi.fn();
      tx.source(frame(n), draw);
      expect(draw).toHaveBeenCalledWith("known");
      tx.stage(frame(n), () => copied(n));
      expect(tx.complete(completed(n), n === 2 ? display(n) : undefined)).toEqual(n === 2 ? copied(n) : undefined);
    }
    expect(tx.discardedCandidates).toBe(1);
    expect(tx.begin(arm, () => true)).toBe(false);
    expect(tx.complete(completed(2), display(2))).toBeUndefined();
  });

  it("rejects an adjacent accepted frame with identical request and allocation", () => {
    const tx = armed();
    tx.source(frame(1), () => {});
    tx.stage(frame(1), () => copied(1));
    expect(() => tx.complete(completed(2), display(2))).toThrow("accepted display frame");
  });

  it.each([{ requestId: "earlier-f11" }, { generationId: "renderer-B" }, { resourceGeneration: 2 },
    { runtimeOwnerId: "owner-B" }, { subjectId: "different-plane" }, { fixture: "other" }])(
    "prevents material substitution and capture on a different owner %o", mismatch => {
      const tx = armed(), draw = vi.fn(), read = vi.fn();
      tx.source({ ...frame(1), ...mismatch }, draw);
      expect(draw).toHaveBeenCalledWith(); // stock draw, no experimental variant
      tx.stage(frame(1), read);
      expect(read).not.toHaveBeenCalled();
      expect(tx.complete(completed(1), display(1))).toBeUndefined();
    });

  it("cancels on failure, source exceptions and explicit request cleanup", () => {
    for (const stop of ["failed", "exception", "cleanup"]) {
      const tx = armed();
      if (stop === "failed") tx.complete({ status: "failed" });
      if (stop === "exception") expect(() => tx.source(frame(1), () => { throw Error("draw failed"); })).toThrow();
      if (stop === "cleanup") tx.cancel();
      const draw = vi.fn();
      tx.source(frame(2), draw);
      expect(draw).toHaveBeenCalledWith();
    }
    const tx = new E08Transaction<ReturnType<typeof copied>>();
    expect(tx.begin(arm, () => false)).toBe(false);
    expect(tx.complete(completed(1), display(1))).toBeUndefined();
  });
});
