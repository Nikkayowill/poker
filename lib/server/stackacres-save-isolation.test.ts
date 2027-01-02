import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { ensureProfile, listFarmSaves, selectFarmSave } from "./profile-store";
import { claimStackAcresStarterSeeds, issueStackAcresSellingLicense, buyStackAcresSeed, readStackAcres, runStackAcresAction } from "./stackacres-service";
import { withStackAcresSaveSlot } from "./stackacres-save-slot-context";

/** One account, two farms: each action reaches only the farm it names, and Gold is the account's. */
describe("separate farm saves", () => {
  it("keeps each farm's goods and repeat keys apart while sharing the Gold", async () => {
    const token = randomUUID();
    await ensureProfile(token);
    const slots = await listFarmSaves(token);
    await selectFarmSave(token, 2, slots[1].generation, "Second");
    const one = { slot: 1, generation: slots[0].generation };
    const two = { slot: 2, generation: slots[1].generation };
    const read = (save: typeof one) => withStackAcresSaveSlot(save, () => readStackAcres(token));
    const buy = (save: typeof one, key: string) =>
      withStackAcresSaveSlot(save, () =>
        runStackAcresAction(token, key, "buy-seed", () => buyStackAcresSeed(token, { crop: "carrot", quantity: 1 })));

    expect((await read(one)).profile.goldBalance).toBe(2_000);
    for (const save of [one, two, one]) {
      const farm = await withStackAcresSaveSlot(save, () => claimStackAcresStarterSeeds(token));
      expect(farm.seedStock.radish).toBe(3);
      expect(farm.inventory.carrot ?? 0).toBe(0);
      expect(farm.profile.goldBalance).toBe(2_000);
    }
    const [beforeOne, beforeTwo] = [await read(one), await read(two)];
    expect(beforeTwo.profile.id).not.toBe(beforeOne.profile.id);
    await withStackAcresSaveSlot(one, () => issueStackAcresSellingLicense(token));
    expect((await read(one)).marketProgress).toBe("licensed");
    expect((await read(two)).marketProgress).toBe("unlicensed");
    const key = randomUUID();
    await buy(two, key);
    const [midOne, midTwo] = [await read(one), await read(two)];
    expect(midOne.seedStock).toEqual(beforeOne.seedStock);
    expect(midTwo.seedStock.carrot ?? 0).toBeGreaterThan(beforeTwo.seedStock.carrot ?? 0);
    expect(midOne.profile.goldBalance).toBe(midTwo.profile.goldBalance);
    const price = beforeOne.profile.goldBalance - midOne.profile.goldBalance;
    expect(price).toBeGreaterThan(0);

    // The same key on the other farm is that farm's own purchase, not a replay of this one.
    await buy(one, key);
    const [afterOne, afterTwo] = [await read(one), await read(two)];
    expect(afterOne.seedStock.carrot ?? 0).toBeGreaterThan(beforeOne.seedStock.carrot ?? 0);
    expect(afterTwo.seedStock).toEqual(midTwo.seedStock);
    expect(afterTwo.profile.goldBalance).toBe(beforeOne.profile.goldBalance - price * 2);

    await expect(read({ slot: 2, generation: randomUUID() })).rejects.toMatchObject({ status: 409 });
  });
});
