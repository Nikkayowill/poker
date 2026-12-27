import { skilledAxeDamage, type AxeLevel } from "./axe";
import { HITS_TO_BREAK, STONE_PER_SWING } from "./stone-nodes";
import { treeThickness } from "./tree-nodes";
import { WOOD_HITS_TO_FELL, swingAtWoodNode, type WoodNodeSnapshot } from "./wood";

/** What one swing will do, worked out as the finger lands so the feedback doesn't wait on the server. */
export interface SwingPreview {
  readonly item: "wood" | "stone";
  readonly quantity: number;
  readonly left: number;
  readonly total: number;
  readonly swingsLeft: number;
  readonly done: boolean;
}

export function previewTreeSwing(
  node: Pick<WoodNodeSnapshot, "ready" | "hitsRemaining"> | undefined,
  nodeId: string,
  axe: AxeLevel,
  forestry: number,
  now: Date,
): SwingPreview | null {
  if (!node?.ready) return null;
  const damage = skilledAxeDamage(WOOD_HITS_TO_FELL, axe, forestry);
  const hitsRemaining = node.hitsRemaining > 0 ? node.hitsRemaining : WOOD_HITS_TO_FELL;
  const swing = swingAtWoodNode({ hitsRemaining, felledAt: null }, now, damage, treeThickness(nodeId));
  if (!swing) return null;
  const left = swing.nextState.hitsRemaining;
  return { item: "wood", quantity: swing.woodGained, left, total: WOOD_HITS_TO_FELL, swingsLeft: Math.ceil(left / damage), done: swing.felled };
}

export function previewStoneSwing(node: Pick<WoodNodeSnapshot, "ready" | "hitsRemaining"> | undefined): SwingPreview | null {
  if (!node?.ready) return null;
  const hits = node.hitsRemaining > 0 ? node.hitsRemaining : HITS_TO_BREAK;
  const left = hits - 1;
  return { item: "stone", quantity: STONE_PER_SWING, left, total: HITS_TO_BREAK, swingsLeft: left, done: left <= 0 };
}

export function swingFloatText(swing: SwingPreview): string {
  const name = swing.item === "wood" ? "Wood" : "Stone";
  const tail = swing.done ? (swing.item === "wood" ? "Timber!" : "Broke!") : `${swing.swingsLeft} ${swing.swingsLeft === 1 ? "swing" : "swings"} left`;
  return swing.quantity > 0 ? `+${swing.quantity} ${name} · ${tail}` : tail;
}
