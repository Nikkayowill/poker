import { expect, it } from "vitest";
import { STACKACRES_CATALOGUE, STACKACRES_CROPS } from "./catalogue";
import { calendar, outdoorDays, plantingWindow } from "./regional";
import { forecast, cropStress, retainsWater } from "./weather";
import { plantingDays, cropDaysOf, daysGrownAt, isCropDry, settleCrop } from "./crop-days";
import { marketQuote, npcLine, npcStock, offer } from "./regional-supply";
import { groceryView } from "./grocery";
import { itemSellPrice, STACKACRES_YIELDS } from "./items";
import { drawContract } from "./contracts";

it("carries a planting through autumn without resetting or killing it", () => {
  expect(calendar(-1)).toEqual({ season: 3, date: 14, name: "Winter" });
  expect(outdoorDays("tomato", 14)).toBe(6);
  expect(outdoorDays("tomato", 26)).toBe(8);
  expect(outdoorDays("tomato", 42)).toBe(9);
  expect(plantingDays("tomato", 42, 1, true)).toBe(6);
  expect(outdoorDays("wheat", 43)).toBe(4);
  for (const crop of STACKACRES_CROPS) expect(plantingWindow(crop)).toBeTruthy();
});


it("replays fronts, stress and recovery across refreshes", () => {
  const days = Array.from({ length: 560 }, (_, day) => day);
  expect(new Set(days.map(d => forecast("a", d).condition)).size).toBe(5);
  const start = days.find(d => cropStress("a", "tomato", d, 6) >= 4)!;
  expect(cropStress("a", "tomato", start, 6)).toBeGreaterThanOrEqual(4);
  expect(cropStress("a", "tomato", start, 56 + 20 - start % 56)).toBeLessThan(4);
  const day = days.find(d => retainsWater("potato", d))!;
  const crop = cropDaysOf({ stock: "potato", settledDay: day, wateredDay: day }, day)!;
  expect(isCropDry(crop, day + 1, false)).toBe(false);
  expect(daysGrownAt(settleCrop(crop, day + 1, false), day + 9, false)).toBe(2);
  expect(isCropDry(crop, day + 2, false)).toBe(true);
});

it("reconstructs finite NPC lots across reloads, including storm delays", () => {
  let delays = 0, shortages = 0;
  for (let d = 0; d < 112; d++) {
    const line = npcLine("farm", "tomato", d);
    expect(line.next.arrival).toBeGreaterThan(d);
    expect(line.next.arrival).toBeLessThanOrEqual(d + 4);
    if (!line.stock) shortages++;
    if (offer("farm", "tomato", "coast", d).arrival === d + 2) delays++;
    expect(line.stock).toBeGreaterThanOrEqual(0);
  }
  expect(delays).toBeGreaterThan(0);
  expect(shortages).toBeGreaterThan(0);
  expect(groceryView(null, "farm", new Date(), [], 11).stock).toEqual(npcStock("farm", 11));
});


it("bounds spot prices, leaves seed costs recoverable and weights shortages", () => {
  const prices = new Set<number>();
  for (const crop of STACKACRES_CROPS) for (let day = 0; day < 56; day++) {
    const quote = marketQuote("a", crop, day);
    expect(Math.abs(quote.price / itemSellPrice(crop) - 1)).toBeLessThanOrEqual(0.121);
    expect(quote.price * STACKACRES_YIELDS[crop].quantity).toBeGreaterThanOrEqual(STACKACRES_CATALOGUE[crop].seedCost);
    if (crop !== "tomato") continue;
    prices.add(quote.price);
    const order = drawContract(["tomato", "trout"], () => 0, { profile: "a", day });
    expect(order?.item).toBe(quote.shortage ? "tomato" : "trout");
  }
  expect(prices.size).toBeGreaterThan(1);
});
