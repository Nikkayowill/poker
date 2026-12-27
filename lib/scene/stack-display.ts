export const STACK_DISPLAY_STORAGE_KEY = "stackchips:stack-in-big-blinds";

/** On only if the stored value is exactly "true" -- the opposite convention
 *  from `parseEnabledFlag`, because this preference defaults off, not on. */
export function parseStackInBigBlinds(raw: string | null): boolean {
  return raw === "true";
}

export function formatStack(stack: number, bigBlind: number, showInBigBlinds: boolean): string {
  if (showInBigBlinds && bigBlind > 0) {
    const rounded = Math.round((stack / bigBlind) * 10) / 10;
    const label = Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(1);
    return `${label} BB`;
  }
  return stack.toLocaleString();
}
