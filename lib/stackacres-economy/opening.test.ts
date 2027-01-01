import { expect, it } from "vitest";
import { STACKACRES_CATALOGUE } from "@/lib/stackacres/catalogue";
import { CONTRACT_RUNGS } from "@/lib/stackacres/contracts";
import { EMPIRE_BUILDINGS } from "@/lib/stackacres/empire-buildings";
import { ENERGY_START, FISHING_CAST_ENERGY, FOOD_ENERGY } from "@/lib/stackacres/energy";
import { STACKACRES_EQUIPMENT_DEFS } from "@/lib/stackacres/hoes";
import { STACKACRES_YIELDS } from "@/lib/stackacres/items";
import { machineItemSellPrice } from "@/lib/stackacres/machine-items";
import { MACHINE_CATALOGUE } from "@/lib/stackacres/machines";
import { RECIPE_CATALOGUE } from "@/lib/stackacres/recipes";
import { STARTER_SEED_COUNT } from "@/lib/stackacres/starter-seeds";
import { BAKERY_BREAD_PRICE } from "@/lib/stackacres/town-trade";
import { handWaterExtra } from "@/lib/stackacres/water-can";
import { authoritativePrices } from "./prices";
import { fishingPerCast } from "./professions";

it("needs an earned sale before the first loaf, within reach of a small garden", () => {
  const cost = EMPIRE_BUILDINGS.woodshed.gold + MACHINE_CATALOGUE.mill.placeCost + MACHINE_CATALOGUE.oven.placeCost;
  expect(STACKACRES_EQUIPMENT_DEFS.lunch_bag.gold).toBe(2_000);
  const start = 2_000 - STACKACRES_CATALOGUE.wheat.seedCost;
  expect(start).toBeLessThan(cost);
  // Mild days, full hand watering, no lucky harvests and no other income.
  const gross = (crop: "carrot" | "radish") =>
    (STACKACRES_YIELDS[crop].quantity + handWaterExtra(crop, STACKACRES_CATALOGUE[crop].growDays!)) * machineItemSellPrice(crop);
  const first = STARTER_SEED_COUNT * gross("radish");
  const garden = 4 * (gross("carrot") - STACKACRES_CATALOGUE.carrot.seedCost);
  expect([first, garden, start + first + garden - cost]).toEqual([12, 96, 5]);
});

it("pays a premium on a posted bread order but buying and reselling always loses Gold", () => {
  const loaves = RECIPE_CATALOGUE.bread.output.quantity;
  expect(loaves * FOOD_ENERGY.bread).toBe(40);
  const booth = machineItemSellPrice("bread");
  expect(loaves * booth).toBeGreaterThan(machineItemSellPrice("flour"));
  const orders = CONTRACT_RUNGS.filter((order) => order.item === "bread");
  expect(orders.map((order) => order.goldReward)).toEqual([30, 60, 120]);
  for (const { quantity, goldReward } of orders) {
    expect(goldReward).toBeGreaterThan(quantity * booth);
    expect(goldReward).toBeLessThan(quantity * BAKERY_BREAD_PRICE);
  }
});

it("supports fishing from an empty wallet with a better return for longer casts", () => {
  const prices = authoritativePrices();
  const casts = Math.floor(ENERGY_START / FISHING_CAST_ENERGY);
  const income = (["beginner", "average", "experienced", "expert"] as const)
    .map((skill) => Math.round(casts * fishingPerCast(skill, prices, 1)));
  expect(income).toEqual([69, 113, 163, 265]);
});
