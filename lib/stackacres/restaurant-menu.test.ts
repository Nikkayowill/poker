import { describe, expect, it } from "vitest";
import { DISH_IDS, dishInputs, platesFromFarm } from "./restaurant-menu";

describe("what the farm could add to a dish", () => {
  it("counts plates beyond the fridge, mixing what is in both", () => {
    // 2 potatoes, 2 carrots and an onion a plate.
    expect(platesFromFarm({ potato: 2, carrot: 2, onion: 1 }, { potato: 4, carrot: 4, onion: 2 }, "stew")).toEqual({ more: 2, missing: [] });
    expect(platesFromFarm({ potato: 2 }, { carrot: 2, onion: 1 }, "stew")).toEqual({ more: 1, missing: [] });
    expect(platesFromFarm({ potato: 2, carrot: 2, onion: 1 }, {}, "stew")).toEqual({ more: 0, missing: [] });
  });

  it("names only what neither place has enough of", () => {
    expect(platesFromFarm({ potato: 1 }, { carrot: 9 }, "stew")).toEqual({
      more: 0,
      missing: [{ item: "potato", quantity: 1 }, { item: "onion", quantity: 1 }],
    });
  });

  it("asks for the whole recipe from an empty farm, for every dish", () => {
    for (const dish of DISH_IDS) expect(platesFromFarm({}, {}, dish), dish).toEqual({ more: 0, missing: dishInputs(dish).map(({ item, quantity }) => ({ item, quantity })) });
  });
});
