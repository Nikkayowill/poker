import { describe, expect, it } from "vitest";
import { STACKACRES_CATALOGUE, STACKACRES_MARKET_ANIMALS } from "./catalogue";
import { servingBonus, servingBonusWeight } from "./feeding";
import { siloFeedOrder } from "./feed-silo";
import { yieldValue } from "./items";
import {
  barnWeightLine,
  feederOffers,
  grownWeight,
  maxMarketWeight,
  shippedLine,
} from "./sale-barn";
import { tapActionFor } from "./tap-action";
import type { StackAcresUnitSnapshot } from "./units";

const row = (stock: "hog" | "steer" | "hen", feedBonus = 0, state = "ready") => ({
  id: `${stock}-${feedBonus}-${state}`,
  stock,
  yieldQuantity: stock === "hog" ? 6 : stock === "steer" ? 13 : 4,
  feedBonus,
  state,
});

describe("what the sale barn pays", () => {
  it("adds what feed put on, and never more than four", () => {
    expect(shippedLine(row("hog", 3))).toMatchObject({ weight: 9, gold: 900 });
    expect(shippedLine(row("hog", 9))).toMatchObject({ weight: 10, gold: 1_000 });
    expect(maxMarketWeight("hog")).toBe(10);
    expect(maxMarketWeight("steer")).toBe(17);
  });

  it("makes a feeder worth buying: even an unfed one sells for more than it cost", () => {
    for (const offer of feederOffers()) {
      expect(yieldValue(offer.stock)).toBeGreaterThan(offer.price);
      expect(offer.price).toBe(STACKACRES_CATALOGUE[offer.stock].seedCost);
    }
    expect(feederOffers().map((offer) => [offer.label, offer.price])).toEqual([
      ["Feeder Pig", 250],
      ["Calf", 1_000],
    ]);
  });
});

describe("what the Bigger Barn does to animals raised for sale", () => {
  const hour = 3_600_000;
  // Feeds it the moment it is hungry until it is grown, as the server does.
  const fedUntilGrown = (stock: "hog" | "steer", comfort: number) => {
    const { durationMs, hungerMs } = STACKACRES_CATALOGUE[stock];
    let meals = 0;
    for (let hungryAt = hungerMs! * comfort; hungryAt <= durationMs; hungryAt += hungerMs! * comfort) meals += 1;
    return meals;
  };

  it("says the weight a grown one can really reach, with and without it", () => {
    for (const stock of ["hog", "steer"] as const) {
      for (const hasBarn of [false, true]) {
        const meals = Math.min(4, fedUntilGrown(stock, hasBarn ? 1.5 : 1));
        expect(grownWeight(stock, hasBarn)).toBe(STACKACRES_MARKET_ANIMALS[stock].baseWeight + meals);
      }
    }
    expect(STACKACRES_CATALOGUE.hog.durationMs).toBe(2 * hour);
  });

  it("warns before it is built, and on the feeder cards after", () => {
    expect(barnWeightLine()).toBe("Hogs and steers grow up lighter, worth up to 800 and 3,000 Gold, not 1,000 and 3,400. Keep one longer and it catches up.");
    expect(feederOffers(false)[0].blurb).toBe("Ready to sell in 2 real hours. Worth 600 Gold, up to 1,000 if you feed it corn or cattle feed.");
    expect(feederOffers(true)[0].blurb).toContain("up to 800 if you feed it corn or cattle feed. In your Barn it eats less often, so keep it longer for up to 1,000.");
  });
});

describe("fattening", () => {
  it("puts one weight on per fattening serving, none for the Feed Sack, and stops at the cap", () => {
    expect(servingBonusWeight("hog", "corn")).toBe(1);
    expect(servingBonusWeight("steer", "corn")).toBe(0);
    expect(servingBonusWeight("steer", "cattle_feed")).toBe(1);
    expect(servingBonus("hog", "feed", 0)).toBe(0);
    expect(servingBonus("hog", "corn", 3)).toBe(1);
    expect(servingBonus("hog", "corn", 4)).toBe(0);
    expect(servingBonus("hen", "spinach", 0)).toBe(1);
  });

  it("leaves the weight as a reward for feeding by hand: the Silo skips corn and feed", () => {
    expect(siloFeedOrder("hog")).toEqual([]);
    expect(siloFeedOrder("steer")).toEqual([]);
  });
});

describe("tapping a ready hog", () => {
  it("sends nothing and says where it sells", () => {
    const unit = {
      ...row("hog"),
      state: "ready",
      stake: 250,
      startedAt: "2026-10-02T00:00:00.000Z",
      readyAt: "2026-10-02T02:00:00.000Z",
      progress: 1,
      hungryAt: null,
      thirstyAt: null,
      isWatered: true,
      seed: false,
      soilSlot: null,
      muckFee: null,
      permanent: false,
      housedIn: null,
    } satisfies StackAcresUnitSnapshot;
    expect(tapActionFor(unit, { feed: 0, gold: 0, nowMs: 0 })).toEqual({
      kind: "refused",
      reason: "Ready to sell. Take it to the sale barn in town.",
      why: "waiting",
    });
  });
});
