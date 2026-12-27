export type FadePhase = "hidden" | "visible" | "hiding";

export function remainingHoldMs(elapsedMs: number, minMs: number): number {
  return Math.max(0, minMs - elapsedMs);
}

export function phaseOnDeactivate(elapsedMs: number, minMs: number, reducedMotion: boolean): FadePhase {
  if (elapsedMs < minMs) return "visible";
  return reducedMotion ? "hidden" : "hiding";
}
