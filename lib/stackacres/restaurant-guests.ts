import { STACKACRES_DAY_MS } from "./clock";
import type { MachineItemId } from "./machine-items";
import { settleRestaurant, type RestaurantState } from "./restaurant";
import { SHIFT_IDS, dishInputs, type Fridge } from "./restaurant-menu";
import type { Shift } from "./restaurant-shift";

/** Why guests left without eating, for the owner. Null when none did, or the till is older than the count. */
export function whyGuestsLeft({ hungry }: Pick<Shift, "hungry">): string | null {
  if (!hungry) return null;
  const { food, slow, menu = 0, cook = 0 } = hungry;
  const reasons = [
    { guests: food, alone: food === 1 ? "The fridge had nothing left to cook." : "The fridge had nothing left to cook for them.", among: `the fridge had nothing for ${food}` },
    { guests: menu, alone: "Nothing was on the menu.", among: `${menu} found nothing on the menu` },
    { guests: cook, alone: "Nobody was there to cook.", among: `${cook} came with no cook in` },
    { guests: slow, alone: "The wait was too long.", among: `${slow} waited too long` },
  ].filter(({ guests }) => guests > 0);
  if (reasons.length === 0) return null;
  if (reasons.length === 1) return reasons[0].alone;
  const told = reasons.map(({ among }) => among);
  const all = `${told.slice(0, -1).join(", ")}, and ${told[told.length - 1]}.`;
  return all[0].toUpperCase() + all.slice(1);
}

export interface AwayForecast {
  readonly guests: number;
  /** Guests the fridge would have nothing for. */
  readonly food: number;
}

/**
 * What the next farm day brings if the owner walks out now. The guests of a day are fixed, so this plays the same
 * hours the staff will, and the doors shut when the till is full just as they do then.
 */
export function awayForecast(state: RestaurantState, now: number): AwayForecast {
  const { shift } = leftAlone(state, now);
  return { guests: shift.served + shift.lost, food: shift.hungry?.food ?? 0 };
}

function leftAlone(state: RestaurantState, now: number): RestaurantState {
  const shift = { ...state.shift, presentUntil: Math.min(state.shift.presentUntil, now), served: 0, lost: 0, hungry: { food: 0, slow: 0 } };
  return settleRestaurant({ ...state, shift }, now + STACKACRES_DAY_MS);
}

/** More of everything than a day can use. */
const PLENTY = 10_000;

/**
 * What the fridge must hold for the staff to get through the next farm day, by ingredient. One plate of every dish on
 * the menu is kept on top of what is cooked, so no dish drops off and sends its guests to another.
 */
export function fridgeForADay(state: RestaurantState, now: number): ReadonlyMap<MachineItemId, number> {
  const need = new Map<MachineItemId, number>();
  for (const { item, quantity } of SHIFT_IDS.flatMap((shift) => state.menu[shift].flatMap(dishInputs))) need.set(item, (need.get(item) ?? 0) + quantity);
  const fridge: Fridge = Object.fromEntries([...need.keys()].map((item) => [item, PLENTY]));
  const after = leftAlone({ ...state, fridge }, now).fridge;
  for (const [item, spare] of need) need.set(item, spare + PLENTY - (after[item] ?? 0));
  return need;
}

/** Said before the owner leaves, while the fridge can still be filled. */
export function fridgeWarning({ guests, food }: AwayForecast): string | null {
  if (food === 0) return null;
  return `The fridge won't last if you leave it. ${food} of the next ${guests} guests would find nothing to eat.`;
}
