/** What the farmer last sold in town, and who might bring it up. It is good for the farm day it was sold on and the next. */

import { machineItemNoun, type MachineItemId } from "../machine-items";
import type { When } from "./types";

export interface Sold {
  item: MachineItemId;
  /** The farm day it was sold on. */
  day: number;
}

export type SoldKind = "garden" | "larder" | "cooked" | "fish" | "cloth" | "grain";

const KINDS: Readonly<Record<SoldKind, readonly MachineItemId[]>> = {
  garden: ["lettuce", "spinach", "radish", "onion", "carrot", "potato", "cabbage", "broccoli", "pepper", "bell_pepper", "celery", "green_bean", "tomato", "eggplant"],
  larder: ["eggs", "milk", "cheese"],
  cooked: ["cake", "bread", "stew", "salad", "biscuits", "pot_pie", "coleslaw", "meat_pie", "venison_stew", "fish_fry", "fish_chowder", "catfish_stew"],
  fish: ["bluegill", "perch", "trout", "bass", "carp", "walleye", "catfish", "pike", "eel", "herring", "mackerel", "flounder", "striped_bass", "snapper", "tuna"],
  cloth: ["wool", "cloth", "wool_blanket"],
  grain: ["wheat", "corn", "flour"],
};

/** Still news: sold today or yesterday, by the farm's clock. */
export function freshlySold(sold: Sold | null, day: number): Sold | null {
  const ago = sold ? Math.floor(day) - sold.day : -1;
  return ago === 0 || ago === 1 ? sold : null;
}

export const sold =
  (...kinds: SoldKind[]): When =>
  (c) => {
    const last = freshlySold(c.sold, c.day);
    return last !== null && kinds.some((kind) => KINDS[kind].includes(last.item));
  };

/** What to call it in the middle of a sentence. */
export function soldWord(last: Sold | null, day: number): string | undefined {
  const fresh = freshlySold(last, day);
  return fresh ? machineItemNoun(fresh.item, 2).toLowerCase() : undefined;
}
