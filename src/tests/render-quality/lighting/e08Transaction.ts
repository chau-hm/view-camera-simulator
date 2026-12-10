// Exactly one active acquisition in the dedicated research page. Only copied
// numbers enter the provisional slot. A parent-accepted display is authoritative.
import { matchesCompletion } from "./e08Reference";

export type Variant = "f06" | "known" | "wrong-input";
export type Owner = {
  requestId: string; generationId: string; runtimeOwnerId: string; resourceGeneration: number;
  allocationId: string; subjectGeneration: number; subjectId: string; fixture: string; aperture: number;
};
export type Draw = Owner & { frameId: string };
export type Arm = Owner & { variant: Variant; token: string };
type Identity = Draw & Pick<Arm, "token" | "variant">;
type Display = Pick<Draw, "requestId" | "generationId" | "resourceGeneration" | "frameId" | "aperture" | "runtimeOwnerId">
  & { runtimeRequestId: string; runtimeGenerationId: string };
export const sameOwner = (a: Owner, b: Owner) =>
  a.fixture === "photographic-throughput" && a.fixture === b.fixture && a.subjectId === b.subjectId &&
  a.subjectGeneration === b.subjectGeneration && a.generationId === b.generationId && a.requestId === b.requestId &&
  a.resourceGeneration === b.resourceGeneration && a.allocationId === b.allocationId && a.runtimeOwnerId === b.runtimeOwnerId && a.aperture === b.aperture;

export function acceptedPair(stage: Identity, display: Display, arm: Arm) {
  return sameOwner(stage, arm) && stage.variant === arm.variant && matchesCompletion(stage, display, arm.token) &&
    stage.runtimeOwnerId === display.runtimeOwnerId && stage.requestId === display.runtimeRequestId &&
    stage.generationId === display.runtimeGenerationId;
}

export class E08Transaction<T extends Identity> {
  private active?: Arm;
  private drawn?: Draw;
  private pending?: T;
  discardedCandidates = 0;
  private used = new Set<string>();

  begin(arm: Arm, parentArm: () => boolean) {
    if (!arm.token || this.active || this.used.has(arm.token) || !parentArm()) return false;
    this.discardedCandidates = 0;
    this.used.add(arm.token);
    this.active = { ...arm };
    return true;
  }

  cancel() { this.active = this.drawn = this.pending = undefined; }

  // The caller supplies the actual source-draw owner, never DOM metadata.
  source(owner: Draw, draw: (variant?: Variant) => void) {
    this.pending = this.drawn = undefined;
    const arm = this.active;
    if (!arm || !sameOwner(owner, arm)) {
      this.cancel();
      return draw();
    }
    try {
      draw(arm.variant);
      this.drawn = { ...owner };
    } catch (error) {
      this.cancel();
      throw error;
    }
  }

  stage(owner: Draw, copy: (arm: Arm, draw: Draw) => T) {
    if (!this.active || !this.drawn) return;
    if (!sameOwner(this.drawn, owner) || this.drawn.frameId !== owner.frameId) {
      this.cancel();
      return;
    }
    try { this.pending = copy(this.active, this.drawn); }
    catch (error) { this.cancel(); throw error; }
  }

  complete(result: { status: string; frameId?: string }, display?: Display) {
    const pending = this.pending;
    this.pending = this.drawn = undefined;
    if (!this.active) return;
    if (result.status !== "completed") { this.cancel(); return; }
    if (!display) { if (pending) this.discardedCandidates++; return; } // Gate has no accepted PNG on this frame. Keep only the arm.
    const arm = this.active;
    this.cancel();
    if (!pending || result.frameId !== display.frameId || !acceptedPair(pending, display, arm)) {
      throw new Error("E08 stage does not own this accepted display frame");
    }
    return pending;
  }
}
