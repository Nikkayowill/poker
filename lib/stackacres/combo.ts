/** Pick combo: a floating "x3" and a rising pop. Nothing is paid for it and the server never sees it. */

export const COMBO_WINDOW_MS = 2200;

const COMBO_CAP = 12;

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

const STEPS = [0, 2, 4, 7, 9, 12];

/** How much higher each pick of a run sounds. It climbs one octave and stays there. */
export function comboRate(count: number): number {
  const n = Number.isFinite(count) ? Math.floor(count) : 1;
  return 2 ** (STEPS[Math.min(Math.max(n, 1), STEPS.length) - 1] / 12);
}
