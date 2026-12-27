/** The overhead swing: the hoe into the ground, the axe into a tree or scrub, the pick into rock. */

export type SwingTool = "hoe" | "axe" | "pick";

export const SWING_FRAMES_BEFORE_STRIKE = 3;

export const SWING_STRIKE_MS = 240;

export function swingToolFor(tag: string, landKind?: "tree" | "boulder" | "scrub"): SwingTool | null {
  const kind = tag.split(":")[0];
  if (kind === "tree") return "axe";
  if (kind === "stone") return "pick";
  if (kind === "land") {
    if (landKind === undefined) return null;
    return landKind === "boulder" ? "pick" : "axe";
  }
  return null;
}
