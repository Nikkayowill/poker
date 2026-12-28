/** Small number helpers the farm shares, so each file stops carrying its own copy. */

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Between 0 and 1. A value that is not a number comes back as 0. */
export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Eases in and out over 0 to 1. The input is not clamped. */
export function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/** A count or a Gold amount as text: rounded, with thousands separated. */
export function wholeNumber(value: number): string {
  return Math.round(value).toLocaleString();
}
