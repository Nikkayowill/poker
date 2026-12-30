/**
 * What the farm says when its window is taller than it is wide. A phone is turned, a tablet is turned, and a
 * computer's window is widened: telling someone at a desk to turn their phone sends them nowhere.
 */

export interface RotatePrompt {
  readonly title: string;
  readonly line: string;
  /** What the button that turns the farm says, where there is something to turn. */
  readonly turn: string | null;
}

export function rotatePrompt(device: { mouse: boolean; wide: boolean }): RotatePrompt {
  if (device.mouse) {
    return { title: "Make this window wider", line: "The farm needs a window that is wider than it is tall.", turn: null };
  }
  const thing = device.wide ? "tablet" : "phone";
  return {
    turn: "Turn it for me",
    title: `Turn your ${thing} sideways`,
    line: `The farm opens in landscape. Nothing happening? Turn off your ${thing}'s rotation lock.`,
  };
}
