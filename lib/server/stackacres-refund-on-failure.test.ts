import { randomUUID } from "crypto";
import { beforeEach, expect, it, vi } from "vitest";

import { RECIPE_CATALOGUE } from "@/lib/stackacres/recipes";
import * as profiles from "./profile-store";
import { expandStackAcresCapacity, placeStackAcresMachine, processRecipe } from "./stackacres-service";
import * as store from "./stackacres-store";

vi.mock("./profile-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("./profile-store")>();
  return { ...real, spendGoldByProfileLedgered: vi.fn(real.spendGoldByProfileLedgered) };
});
vi.mock("./stackacres-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("./stackacres-store")>();
  return {
    ...real,
    adjustStackAcresCapacity: vi.fn(real.adjustStackAcresCapacity),
    startStackAcresMachine: vi.fn(real.startStackAcresMachine),
  };
});

const T0 = new Date("2026-10-05T12:00:00.000Z");
const down = new Error("db down");

async function farm() {
  const token = randomUUID();
  const { id } = await profiles.ensureProfile(token);
  await profiles.adjustGold(id, 500_000);
  for (const item of ["wood", "stone", "wheat"] as const) await store.adjustStackAcresInventory(id, item, 500);
  const holdings = async () => ({
    gold: (await profiles.ensureProfile(token)).goldBalance,
    items: await store.readStackAcresInventory(id),
  });
  return { token, id, holdings, before: await holdings() };
}

beforeEach(() => store.__resetStackAcresForTest());

it("gives the materials back when the Gold charge for a machine throws", async () => {
  const { token, holdings, before } = await farm();
  vi.mocked(profiles.spendGoldByProfileLedgered).mockRejectedValueOnce(down);
  await expect(placeStackAcresMachine(token, "mill", T0)).rejects.toThrow("db down");
  expect(await holdings()).toEqual(before);
});

it("gives the Gold and the timber back when a capacity write throws", async () => {
  const { token, holdings, before } = await farm();
  vi.mocked(store.adjustStackAcresCapacity).mockRejectedValueOnce(down);
  await expect(expandStackAcresCapacity(token, "hen", T0)).rejects.toThrow("db down");
  expect(await holdings()).toEqual(before);
});

it("gives a recipe's inputs back when the machine can't be started", async () => {
  const { token, id, holdings } = await farm();
  await placeStackAcresMachine(token, "mill", T0);
  const before = await holdings();
  expect(RECIPE_CATALOGUE.flour.inputs[0].item).toBe("wheat");
  vi.mocked(store.startStackAcresMachine).mockRejectedValueOnce(down);
  await expect(processRecipe(id, "flour", T0)).rejects.toThrow("db down");
  expect(await holdings()).toEqual(before);
});
