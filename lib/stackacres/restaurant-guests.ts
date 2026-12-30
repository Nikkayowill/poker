import { STACKACRES_DAY_MS } from "./clock";
import { settleRestaurant, type RestaurantState } from "./restaurant";
import type { Shift } from "./restaurant-shift";

/** Why guests left without eating, for the owner. Null when none did, or the till is older than the count. */
export function whyGuestsLeft({ hungry }: Pick<Shift, "hungry">): string | null {
  if (!hungry) return null;
  const { food, slow } = hungry;
  if (food > 0 && slow > 0) return `The fridge had nothing for ${food}, and ${slow} waited too long.`;
  if (food > 0) return food === 1 ? "The fridge had nothing left to cook." : "The fridge had nothing left to cook for them.";
  if (slow > 0) return "The wait was too long.";
  return null;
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
  const shift = { ...state.shift, presentUntil: Math.min(state.shift.presentUntil, now), served: 0, lost: 0, hungry: { food: 0, slow: 0 } };
  const after = settleRestaurant({ ...state, shift }, now + STACKACRES_DAY_MS).shift;
  return { guests: after.served + after.lost, food: after.hungry?.food ?? 0 };
}

/** Said before the owner leaves, while the fridge can still be filled. */
export function fridgeWarning({ guests, food }: AwayForecast): string | null {
  if (food === 0) return null;
  return `The fridge won't last if you leave it. ${food} of the next ${guests} guests would find nothing to eat.`;
}
