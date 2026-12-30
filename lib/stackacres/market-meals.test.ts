import { describe, expect, it } from "vitest";
import { barnComfort } from "./barn";
import { STACKACRES_CATALOGUE, STACKACRES_MARKET_ANIMALS, STACKACRES_MARKET_LIVESTOCK } from "./catalogue";
import { isStackAcresUnitHungry, isStackAcresUnitReady, type StackAcresUnitRow } from "./units";
import { barnFatteningLine, feederOffers, maxMarketWeight } from "./sale-barn";

type Row = Pick<StackAcresUnitRow, "status" | "stock" | "readyAt" | "startedAt" | "lastFedAt" | "growDays" | "daysGrown" | "settledDay" | "wateredDay">;

/** Fed the minute it is hungry, until it is ready to sell. */
function mealsBeforeSale(stock: (typeof STACKACRES_MARKET_LIVESTOCK)[number], hasBarn: boolean): number {
  const start = Date.UTC(2026, 0, 1);
  const { durationMs } = STACKACRES_CATALOGUE[stock];
  const row = {
    status: "working", stock, growDays: null, daysGrown: null, settledDay: null, wateredDay: null,
    startedAt: new Date(start).toISOString(), lastFedAt: new Date(start).toISOString(), readyAt: new Date(start + durationMs).toISOString(),
  } as unknown as Row;
  let meals = 0;
  for (let at = start; at <= start + durationMs; at += 60_000) {
    const now = new Date(at);
    if (isStackAcresUnitHungry(row, now, barnComfort(hasBarn))) {
      meals += 1;
      row.lastFedAt = now.toISOString();
    }
    if (isStackAcresUnitReady(row, now, 1, false, barnComfort(hasBarn))) return meals;
  }
  return -1;
}

describe("fattening a hog or a steer", () => {
  it.each(STACKACRES_MARKET_LIVESTOCK.flatMap((stock) => [[stock, false], [stock, true]] as const))(
    "gives a %s (Bigger Barn: %s) the meals to reach the weight it is said to",
    (stock, hasBarn) => {
      expect(mealsBeforeSale(stock, hasBarn)).toBe(maxMarketWeight(stock, hasBarn) - STACKACRES_MARKET_ANIMALS[stock].baseWeight);
    },
  );

  it("quotes the price a farm can really get, and says what the Bigger Barn does to it", () => {
    expect(feederOffers(false).map((offer) => offer.blurb.match(/up to ([\d,]+)/)?.[1])).toEqual(["1,000", "3,400"]);
    expect(feederOffers(true).map((offer) => offer.blurb.match(/up to ([\d,]+)/)?.[1])).toEqual(["800", "3,000"]);
    expect(barnFatteningLine()).toBe("Fewer meals fatten hogs and steers less: a hog sells for up to 800 Gold, not 1,000, and a steer sells for up to 3,000 Gold, not 3,400.");
  });
});
