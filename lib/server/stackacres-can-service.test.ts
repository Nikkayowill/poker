import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { STACKACRES_EQUIPMENT_DEFS } from "@/lib/stackacres/hoes";
import { WATER_CAPACITY } from "@/lib/stackacres/water-can";
import { adjustGold, ensureProfile } from "./profile-store";
import { __resetStackAcresEquipmentForTest } from "./stackacres-equipment-store";
import { __resetStackAcresIntentsForTest } from "./stackacres-intent-store";
import { StackAcresRequestError, buyStackAcresEquipment, drawStackAcresWater, readStackAcres } from "./stackacres-service";
import { __resetStackAcresForTest } from "./stackacres-store";

const T0 = new Date("2026-12-13T12:00:00.000Z");
const COPPER = STACKACRES_EQUIPMENT_DEFS.copper_can;
const STEEL = STACKACRES_EQUIPMENT_DEFS.steel_can;

async function farm(gold: number) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  const delta = gold - profile.goldBalance;
  if (delta !== 0) await adjustGold(profile.id, delta);
  return token;
}

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresEquipmentForTest();
  __resetStackAcresIntentsForTest();
});

describe("buying the better watering cans", () => {
  it("takes the Gold once and the can holds more from then on", async () => {
    const token = await farm(20_000);
    expect((await readStackAcres(token, T0)).water).toBe(WATER_CAPACITY);

    const bought = await buyStackAcresEquipment(token, "copper_can", T0);
    expect(bought.profile.goldBalance).toBe(20_000 - COPPER.gold);
    expect(bought.equipment).toEqual(["copper_can"]);

    const filled = await drawStackAcresWater(token, T0);
    expect(filled.water).toBe(COPPER.capacity);
  });

  it("asks for the Copper Can before the Steel Can and keeps the Gold when it refuses", async () => {
    const token = await farm(50_000);
    const error = await buyStackAcresEquipment(token, "steel_can", T0).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(StackAcresRequestError);
    expect((await readStackAcres(token, T0)).profile.goldBalance).toBe(50_000);
  });

  it("holds 120 once both are bought, and a hoe changes nothing about the can", async () => {
    const token = await farm(50_000);
    await buyStackAcresEquipment(token, "steel_hoe", T0);
    expect((await drawStackAcresWater(token, T0)).water).toBe(WATER_CAPACITY);
    await buyStackAcresEquipment(token, "copper_can", T0);
    await buyStackAcresEquipment(token, "steel_can", T0);
    expect((await drawStackAcresWater(token, T0)).water).toBe(STEEL.capacity);
  });
});
