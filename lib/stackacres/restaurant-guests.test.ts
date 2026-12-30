import { describe, expect, it } from "vitest";
import { STACKACRES_DAY_MS } from "./clock";
import { newRestaurant, settleRestaurant, type RestaurantState } from "./restaurant";
import { awayForecast, fridgeForADay, fridgeWarning, whyGuestsLeft } from "./restaurant-guests";

function staffed(change: Partial<RestaurantState> = {}): RestaurantState {
  return {
    ...newRestaurant("guests", 0),
    version: 1,
    staff: [{ name: "omar", role: "cook" }, { name: "nell", role: "server" }, { name: "wren", role: "host" }],
    menu: { lunch: ["bread"], dinner: ["bread"] },
    ...change,
  };
}

describe("why guests left", () => {
  it("counts an empty fridge apart from a slow kitchen, and both add up to the guests lost", () => {
    const bare = settleRestaurant(staffed({ fridge: { flour: 3 } }), STACKACRES_DAY_MS).shift;
    expect(bare.served).toBe(3);
    expect(bare.hungry!.food).toBeGreaterThan(0);
    expect(bare.hungry!.food + bare.hungry!.slow).toBe(bare.lost);
    const alone = settleRestaurant(staffed({ staff: [], fridge: { flour: 90 } }), STACKACRES_DAY_MS).shift;
    expect(alone.hungry).toEqual({ food: 0, slow: 0, cook: alone.lost });
  });

  it("does not blame a full fridge for an empty menu", () => {
    const lunchOnly = staffed({ menu: { lunch: ["bread"], dinner: [] }, fridge: { flour: 290 } });
    const { hungry, lost } = settleRestaurant(lunchOnly, STACKACRES_DAY_MS).shift;
    expect(hungry!.food).toBe(0);
    expect(hungry!.menu).toBeGreaterThan(0);
    expect(hungry!.menu! + hungry!.slow).toBe(lost);
    expect(fridgeWarning(awayForecast(lunchOnly, 0))).toBeNull();
  });

  it("does not guess at losses from before it kept count", () => {
    const old = staffed({ fridge: {} });
    old.shift.lost = 4;
    const { hungry, lost } = settleRestaurant(old, STACKACRES_DAY_MS).shift;
    expect(lost).toBeGreaterThan(4);
    expect(hungry).toBeUndefined();
    expect(whyGuestsLeft({ hungry })).toBeNull();
  });

  it("words one reason or both", () => {
    expect(whyGuestsLeft({ hungry: { food: 0, slow: 0 } })).toBeNull();
    expect(whyGuestsLeft({ hungry: { food: 4, slow: 0 } })).toBe("The fridge had nothing left to cook for them.");
    expect(whyGuestsLeft({ hungry: { food: 0, slow: 2 } })).toBe("The wait was too long.");
    expect(whyGuestsLeft({ hungry: { food: 4, slow: 2 } })).toBe("The fridge had nothing for 4, and 2 waited too long.");
    expect(whyGuestsLeft({ hungry: { food: 0, slow: 0, cook: 5 } })).toBe("Nobody was there to cook.");
    expect(whyGuestsLeft({ hungry: { food: 0, slow: 2, menu: 3, cook: 5 } })).toBe("3 found nothing on the menu, 5 came with no cook in, and 2 waited too long.");
  });
});

describe("leaving the staff to it", () => {
  it("forecasts what then happens, and changes nothing by asking", () => {
    const state = staffed({ fridge: { flour: 3 } });
    const before = structuredClone(state);
    const ahead = awayForecast(state, 0);
    expect(state).toEqual(before);
    const { served, lost, hungry } = settleRestaurant(state, STACKACRES_DAY_MS).shift;
    expect(ahead).toEqual({ guests: served + lost, food: hungry!.food });
    expect(fridgeWarning(ahead)).toBe(`The fridge won't last if you leave it. ${ahead.food} of the next ${ahead.guests} guests would find nothing to eat.`);
  });

  it("knows what the fridge needs to feed them all", () => {
    for (const seed of ["one", "two", "three"]) {
      const state: RestaurantState = { ...staffed({ menu: { lunch: ["salad", "coleslaw", "bread"], dinner: ["stew", "pot_pie", "bread"] } }), seed: newRestaurant(seed, 0).seed };
      const need = fridgeForADay(state, 0);
      const stocked = { ...state, fridge: Object.fromEntries(need) };
      expect(awayForecast(stocked, 0).food).toBe(0);
      expect(settleRestaurant(stocked, STACKACRES_DAY_MS).shift.served).toBe(settleRestaurant({ ...state, fridge: Object.fromEntries([...need].map(([item]) => [item, 900])) }, STACKACRES_DAY_MS).shift.served);
    }
  });

  it("says nothing about a fridge that will last", () => {
    expect(fridgeWarning(awayForecast(staffed({ fridge: { flour: 90 } }), 0))).toBeNull();
  });
});
