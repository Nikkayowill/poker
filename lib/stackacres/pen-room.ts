/** What a player can do about a full pen. The server decides whether an animal fits; this only says how to make it. */
import { BARN_CAPACITY_BONUS, animalRoom } from "./barn";
import { STACKACRES_MAX_EXTRA_CAP, stackacresCapacityMaterials, stackacresCapacityPrice, type StackAcresLivestock } from "./catalogue";
import type { StackAcresUnitSnapshot } from "./units";

export interface RoomToBuy {
  cost: number;
  timber: { need: number; have: number };
}

/** One more place in the pen, or null when every place that can be bought has been. */
export function roomToBuy(stock: StackAcresLivestock, extraSlots: number, wood: number): RoomToBuy | null {
  if (extraSlots >= STACKACRES_MAX_EXTRA_CAP) return null;
  return {
    cost: stackacresCapacityPrice(stock),
    timber: { need: stackacresCapacityMaterials(stock).reduce((total, material) => total + material.quantity, 0), have: wood },
  };
}

export interface FullPen {
  buy: RoomToBuy | null;
  /** The other ways to free a place, one sentence each. */
  others: string[];
}

/** Null while there is a free place for one more of its kind. */
export function fullPen({ stock, units, extraSlots, hasBarn, wood, restingNames }: {
  stock: StackAcresLivestock;
  units: readonly Pick<StackAcresUnitSnapshot, "stock" | "permanent">[];
  extraSlots: number;
  hasBarn: boolean;
  wood: number;
  /** Those of its kind that have finished their working life, by name. */
  restingNames: readonly string[];
}): FullPen | null {
  const penned = units.filter((unit) => unit.stock === stock);
  if (penned.length < animalRoom(extraSlots, hasBarn)) return null;
  const others: string[] = [];
  if (penned.some((unit) => !unit.permanent)) others.push("A rented one leaves its place when its batch is collected.");
  if (restingNames.length > 0) others.push(`${restingNames[0]} has earned a rest and could go to the high meadow.`);
  if (!hasBarn) others.push(`A Bigger Barn from the workshop has room for ${BARN_CAPACITY_BONUS} more of each animal.`);
  return { buy: roomToBuy(stock, extraSlots, wood), others };
}
