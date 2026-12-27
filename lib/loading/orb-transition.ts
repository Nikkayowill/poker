export const COVER_MS = 260;
export const ENTER_MS = 440;
export const MIN_HOLD_MS = 480;
export const EXIT_MS = 420;
/** A navigation that never lands (cancelled, offline) lets go after this. */
export const STUCK_MS = 6_000;

export const COIN_COUNT = 8;

const STAGGER = 0.45;

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutBack = (t: number) => {
  const s = 1.4;
  return 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
};

export function coverAlpha(elapsedMs: number): number {
  return easeInOutCubic(clamp01(elapsedMs / COVER_MS));
}

export function exitVeilAlpha(elapsedMs: number, fromAlpha: number): number {
  return fromAlpha * (1 - easeInOutCubic(clamp01((elapsedMs - EXIT_MS * 0.25) / (EXIT_MS * 0.75))));
}

function staggered(elapsedMs: number, index: number, spanMs: number): number {
  const start = (index / COIN_COUNT) * STAGGER * spanMs;
  return clamp01((elapsedMs - start) / (spanMs * (1 - STAGGER)));
}

export function coinEnterProgress(elapsedMs: number, index: number): number {
  return easeOutBack(staggered(elapsedMs, index, ENTER_MS));
}

export function coinExitProgress(elapsedMs: number, index: number): number {
  return easeInOutCubic(staggered(elapsedMs, index, EXIT_MS));
}

export type OrbCommand = "start" | "release";
type OrbListener = (command: OrbCommand) => void;

let listener: OrbListener | null = null;

export function attachOrbLayer(next: OrbListener): () => void {
  listener = next;
  return () => {
    if (listener === next) listener = null;
  };
}

export function startOrb(): void {
  listener?.("start");
}

export function releaseOrb(): void {
  listener?.("release");
}

export function navigateWithOrb(go: () => void): void {
  startOrb();
  go();
}
