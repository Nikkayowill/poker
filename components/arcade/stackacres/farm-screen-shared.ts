/** Small constants and helpers the farm screen and its hooks share. */

import { soilToMapTile } from "@/lib/stackacres/hoeable";
import { fenceKey } from "@/lib/stackacres/fences";
import { acreGate } from "@/lib/stackacres/acres";
import type { SentAction } from "@/lib/stackacres/sent-actions";
import type { Action } from "@/lib/stackacres/farm-actions";
import type { BeltTool } from "@/lib/stackacres/toolbelt";
import type { GiftOutcome, KeepsakeId, NpcId } from "@/lib/stackacres/friendship";
import type { MachineItemId } from "@/lib/stackacres/machine-items";

export function settleable(): { promise: Promise<void>; settle: () => void } {
  let settle = () => {};
  const promise = new Promise<void>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

export function soilSquareFenceKey(tile: { tx: number; ty: number }): string {
  const { mx, my } = soilToMapTile(tile.tx, tile.ty);
  return fenceKey(mx, my);
}

export function acreGateAtSoilTile(tile: { tx: number; ty: number }, owned: ReadonlySet<string>) {
  const { mx, my } = soilToMapTile(tile.tx, tile.ty);
  return acreGate(mx, my, owned);
}

export const DEFAULT_RETRY_AFTER_SECONDS = 5;

/** How many extra windows a batch waits for its intent to clear before sending anyway, so a stuck request never holds
 *  taps forever. */
export const BATCH_FLUSH_ATTEMPTS = 3;

/** How long past the bite a slow answer about the fish is still waited for. */
export const BITE_PATIENCE_MS = 1_500;

/** The same refusal is not said again this soon: a drag can earn one from every square. */
export const REFUSAL_REPEAT_MS = 2_500;

/** Sends an action whose answer never came again, as the same intent under the same key. */
export interface Replay {
  intent: string;
  sent: SentAction<Action>;
}

export function locksClicks(tool: BeltTool): boolean {
  return tool !== "hand" && tool !== "seeds";
}

/** What a townsperson's gift card is showing: the greeting, or how a gift went. */
export type GiftDialogueState =
  | { phase: "greeting"; npc: NpcId; line: string }
  | {
      phase: "result";
      npc: NpcId;
      item: MachineItemId;
      outcome: GiftOutcome | "insufficient-item";
      grantedKeepsake: KeepsakeId | null;
    };
