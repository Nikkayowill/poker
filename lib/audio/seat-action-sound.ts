import type { SoundEffect } from "./manifest";

export function soundForSeatAction(lastAction: string | null): SoundEffect | null {
  if (!lastAction) return null;

  const action = lastAction.startsWith("Timed out")
    ? lastAction.split("·").pop()?.trim() ?? lastAction
    : lastAction;

  if (action.startsWith("Fold")) return "fold";
  if (action.startsWith("Check")) return "check";
  if (action.startsWith("Call")) return "call";
  if (action.startsWith("Raise") || action.startsWith("Bet")) return "raise";
  if (action.startsWith("All-in") || action.startsWith("All in")) return "all-in";

  return null;
}
