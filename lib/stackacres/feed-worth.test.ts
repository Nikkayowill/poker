import { describe, expect, it } from "vitest";
import { STACKACRES_FEED, STACKACRES_MARKET_ANIMALS, marketAnimalPrice, marketAnimalWeight } from "./catalogue";
import { groundFeedLines, groundServingGold } from "./feed-worth";
import { servingBonusWeight, servingOrder } from "./feeding";

describe("ground feed on the Feed shelf", () => {
  it("is cheaper than every sack sold", () => {
    for (const { cost, servings } of Object.values(STACKACRES_FEED)) expect(groundServingGold()).toBeLessThan(cost / servings);
  });

  it("is what cows, hogs and steers eat before a sack", () => {
    for (const stock of ["cattle", "hog", "steer"] as const) {
      const order = servingOrder(stock);
      expect(order.indexOf("cattle_feed")).toBeGreaterThanOrEqual(0);
      expect(order.indexOf("cattle_feed")).toBeLessThan(order.indexOf("feed"));
    }
  });

  it("adds the Gold it says, up to the meals it says, and a sack adds none", () => {
    const text = groundFeedLines()[1];
    for (const stock of ["hog", "steer"] as const) {
      const meals = STACKACRES_MARKET_ANIMALS[stock].maxFeedWeight;
      const price = (fed: number) => marketAnimalPrice(stock, marketAnimalWeight(stock, 10, fed * servingBonusWeight(stock, "cattle_feed")));
      expect(text).toContain(`${price(1) - price(0)} Gold to a ${stock}'s price, for up to ${meals} meals`);
      expect(price(meals + 1)).toBe(price(meals));
      expect(servingBonusWeight(stock, "feed")).toBe(0);
    }
  });

  it("reads plainly", () => {
    expect(groundFeedLines()).toEqual([
      "Cows, hogs and steers eat Cattle Feed too. 1 Corn grinds into 4, about 8 Gold a serving.",
      "Each meal of it adds 100 Gold to a hog's price, for up to 4 meals, and 200 Gold to a steer's price, for up to 4 meals. A sack adds nothing.",
    ]);
  });
});
