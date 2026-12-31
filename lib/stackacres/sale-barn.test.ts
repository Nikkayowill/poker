import { describe, expect, it } from "vitest";
import { STACKACRES_CATALOGUE, STACKACRES_MARKET_ANIMALS } from "./catalogue";
import { barnComfort } from "./barn";
import { mealsToGrow, servingBonus, servingBonusWeight } from "./feeding";
import { siloFeedOrder } from "./feed-silo";
import { yieldValue } from "./items";
import {
  feederOffers,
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
    expect(feederOffers()[0]!.eats, "a hungry pig stops growing, so say it before anyone pays").toBe("Eats 1 feed every 30 real minutes, and stops while it's hungry.");
  });
});

describe("a hog or a steer in the Bigger Barn", () => {
  it("still eats enough before it is grown to reach its full weight", () => {
    for (const stock of ["hog", "steer"] as const) {
      const { baseWeight } = STACKACRES_MARKET_ANIMALS[stock];
      for (const hasBarn of [false, true]) {
        expect(baseWeight + mealsToGrow(stock, barnComfort(hasBarn)), stock).toBeGreaterThanOrEqual(maxMarketWeight(stock));
      }
    }
    expect(feederOffers()[0].blurb).toBe("Ready to sell in 2 real hours. Worth 600 Gold, up to 1,000 if fed corn or cattle feed.");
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
