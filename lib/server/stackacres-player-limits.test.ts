import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { cropSaleGold } from "@/lib/stackacres/crop-pay";
import { CITY_HOMES, HOME_LIMIT, HOME_PRICE } from "@/lib/stackacres/housing";
import { adjustGold, ensureProfile } from "./profile-store";
import { purchaseCityHome } from "./stackacres-housing-store";
import { playerLimitsOrNone } from "./stackacres-player-limits";
import { advanceStackAcresRevival } from "./stackacres-revival-store";
import { recordStackAcresSale } from "./stackacres-sale-store";
import { adjustStackAcresInventory } from "./stackacres-store";

const DAY = "2026-12-30";
const NOW = new Date(`${DAY}T12:00:00Z`);

/** A player with a second farm, as opening a second save sets up. */
async function twoFarms() {
  const owner = await ensureProfile(randomUUID());
  const second = randomUUID();
  globalThis.__riverStackAcresFarmProfileOwners!.set(second, owner.id);
  return { owner, first: owner.id, second };
}

const sell = async (farm: string, item: "eggplant" | "milk", quantity: number, day = DAY, key: string = randomUUID()) => {
  const price = item === "eggplant" ? 44 : 120;
  const sale = await recordStackAcresSale({ farmProfileId: farm, key, buyer: "general-store", item, quantity, price, day, fee: 0 });
  if (!("receipt" in sale)) throw new Error(sale.kind);
  return sale.receipt.gross;
};

it("counts crops from every farm a player has, one real day at a time, and leaves other goods alone", async () => {
  const { first, second } = await twoFarms();
  for (const farm of [first, second]) {
    await adjustStackAcresInventory(farm, "eggplant", 5_000);
    await adjustStackAcresInventory(farm, "milk", 100);
  }
  expect(await sell(first, "eggplant", 1_000)).toBe(44_000);
  expect((await playerLimitsOrNone(second, DAY)).cropSales).toEqual({ day: DAY, gold: 44_000 });
  expect(await sell(second, "eggplant", 1_000)).toBe(cropSaleGold(44, 1_000, 44_000));
  expect(await sell(second, "milk", 100)).toBe(12_000);
  expect(await sell(first, "eggplant", 100)).toBe(2_640);
  expect(await sell(first, "eggplant", 100, "2026-12-31")).toBe(4_400);
});

it("counts a retried sale once", async () => {
  const { first } = await twoFarms();
  await adjustStackAcresInventory(first, "eggplant", 100);
  await sell(first, "eggplant", 50, DAY, "same");
  await sell(first, "eggplant", 50, DAY, "same");
  expect((await playerLimitsOrNone(first, DAY)).cropSales.gold).toBe(2_200);
});

it("lets a player own 17 homes across their farms, and takes no Gold for one more", async () => {
  const { owner, first, second } = await twoFarms();
  await adjustGold(owner.id, (HOME_LIMIT + 1) * HOME_PRICE - owner.goldBalance);
  for (const farm of [first, second]) await advanceStackAcresRevival(farm, "shelter", 0);
  for (const home of CITY_HOMES.slice(0, 10)) expect(await purchaseCityHome(first, home, NOW)).toBe("bought");
  for (const home of CITY_HOMES.slice(0, 7)) expect(await purchaseCityHome(second, home, NOW)).toBe("bought");
  expect((await playerLimitsOrNone(second, DAY)).homesElsewhere).toBe(10);
  expect(await purchaseCityHome(second, CITY_HOMES[7], NOW)).toBe("limit");
  expect(await purchaseCityHome(first, CITY_HOMES[10], NOW)).toBe("limit");
  expect((await adjustGold(owner.id, 1)).goldBalance).toBe(HOME_PRICE + 1);
});
