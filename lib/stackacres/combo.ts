/** Pick combo: a floating "x3" and a rising blip. Nothing is paid for it and the server never sees it. */

export const COMBO_WINDOW_MS = 2200;

export const COMBO_CAP = 12;

export interface ComboState {
  readonly count: number;
  readonly at: number;
}

export function nextCombo(prev: ComboState | null, nowMs: number): ComboState {
  if (prev && nowMs >= prev.at && nowMs - prev.at <= COMBO_WINDOW_MS) {
    return { count: Math.min(prev.count + 1, COMBO_CAP), at: nowMs };
  }
  return { count: 1, at: nowMs };
}

export function comboLabel(count: number): string | null {
  if (!Number.isFinite(count) || count < 2) return null;
  return `x${Math.min(Math.floor(count), COMBO_CAP)}`;
}

const STEPS = [0, 2, 4, 7, 9];

export function comboHz(count: number): number {
  const n = Math.max(1, Math.min(Math.floor(Number.isFinite(count) ? count : 1), COMBO_CAP)) - 1;
  const semitones = STEPS[n % STEPS.length] + 12 * Math.floor(n / STEPS.length);
  return 440 * 2 ** (semitones / 12);
}
