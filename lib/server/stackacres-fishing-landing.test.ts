import { randomUUID } from "crypto";
import { describe, expect, it, vi } from "vitest";
import { FISHING_CAST_ENERGY, ENERGY_MAX, energyAt } from "@/lib/stackacres/energy";
import { ensureProfile } from "./profile-store";
import { adjustStackAcresInventory, readStackAcresEnergy, readStackAcresInventory } from "./stackacres-store";
import { biteStackAcresFish, catchStackAcresFish } from "./stackacres-service";

/** Fails the next read-back of the farm, after the fish is already in the bag. */
const farm = vi.hoisted(() => ({ unreadable: false }));
vi.mock("./stackacres-house-store", async (original) => {
  const store = await original<typeof import("./stackacres-house-store")>();
  return {
    ...store,
    readStackAcresHouse: (profileId: string) => {
      if (!farm.unreadable) return store.readStackAcresHouse(profileId);
      farm.unreadable = false;
      return Promise.reject(new Error("read failed"));
    },
  };
});

const NOW = new Date("2026-12-12T12:00:00.000Z");
const CAST = { water: "lake", bait: true, cast: 0.5 } as const;

async function fisher() {
  const token = randomUUID();
  const { id } = await ensureProfile(token);
  await adjustStackAcresInventory(id, "radish", 3);
  return { token, id };
}

const energyOf = async (id: string) => energyAt(await readStackAcresEnergy(id), NOW);
const fishIn = async (id: string) =>
  Object.entries(await readStackAcresInventory(id)).reduce((sum, [item, held]) => sum + (item === "radish" ? 0 : (held ?? 0)), 0);

describe("a landing whose farm cannot be read back", () => {
  it("cannot be landed a second time on the same cast", async () => {
    const { token, id } = await fisher();
    const castId = randomUUID();
    await biteStackAcresFish(token, { ...CAST, castId }, NOW);

    farm.unreadable = true;
    await expect(catchStackAcresFish(token, { ...CAST, castId }, NOW)).rejects.toThrow("read failed");
    await expect(catchStackAcresFish(token, { ...CAST, castId }, NOW)).rejects.toThrow("already in the bag");

    expect(await fishIn(id)).toBe(1);
    expect((await readStackAcresInventory(id)).radish).toBe(2);
  });

  it("keeps the energy spent on a fish that was landed without a bite", async () => {
    const { token, id } = await fisher();

    farm.unreadable = true;
    await expect(catchStackAcresFish(token, CAST, NOW)).rejects.toThrow("read failed");

    expect(await fishIn(id)).toBe(1);
    expect(await energyOf(id)).toBe(ENERGY_MAX - FISHING_CAST_ENERGY);
  });
});
