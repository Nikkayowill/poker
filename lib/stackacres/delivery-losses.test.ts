import { describe, expect, it } from "vitest";
import { DISH_IDS, STARTING_MENU, deliveredCost, deliveryLossLine, dishLabel, dishPrice } from "./restaurant-menu";

describe("what the Fridge says about delivered food", () => {
  it("names each plate that would lose, with both figures, and no other", () => {
    const line = deliveryLossLine(DISH_IDS) ?? "";
    for (const dish of DISH_IDS) {
      const cost = deliveredCost(dish);
      const said = `${dishLabel(dish)} costs ${cost?.toLocaleString()} and sells for ${dishPrice(dish).toLocaleString()}`;
      expect(line.includes(said)).toBe(cost !== null && cost > dishPrice(dish));
    }
  });

  it("says a dish once when it is on both menus", () => {
    const line = deliveryLossLine([...STARTING_MENU.lunch, ...STARTING_MENU.dinner])!;
    expect(line.split(dishLabel("bread"))).toHaveLength(2);
  });

  it("is silent when nothing on the menu can be delivered", () => {
    expect(deliveryLossLine(DISH_IDS.filter((dish) => deliveredCost(dish) === null))).toBeNull();
    expect(deliveryLossLine([])).toBeNull();
  });
});
