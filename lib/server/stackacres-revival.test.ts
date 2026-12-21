import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { adjustGold, ensureProfile } from "./profile-store";
import { readStackAcresRevival } from "./stackacres-revival-store";
import { fulfillStackAcresTownContract, repairStackAcresInstitution, StackAcresRequestError } from "./stackacres-service";
import { adjustStackAcresInventory, createStackAcresContract, readStackAcresInventory } from "./stackacres-store";

const T0 = new Date("2026-12-20T15:00:00Z");

async function farm(gold: number, materials: Record<string, number> = { wood: 200, stone: 200 }) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  await adjustGold(profile.id, gold - profile.goldBalance);
  for (const [item, quantity] of Object.entries(materials)) await adjustStackAcresInventory(profile.id, item as "wood", quantity);
  return { token, id: profile.id };
}

/** Fills one supply order of `quantity` of `item`, the way the board would. */
async function deliver(token: string, id: string, item: "stew" | "flour", quantity: number) {
  await createStackAcresContract(id, { item, quantity, goldReward: 1, influenceReward: 0 });
  await adjustStackAcresInventory(id, item, quantity);
  await fulfillStackAcresTownContract(token, T0);
}

const gold = async (token: string) => (await ensureProfile(token)).goldBalance;
const held = async (id: string, item: "wood" | "stone") => (await readStackAcresInventory(id))[item] ?? 0;

describe("repairing a Town Revival institution", () => {
  it("refuses before the shelter has had its deliveries, and spends nothing", async () => {
    const { token, id } = await farm(50_000);
    await expect(repairStackAcresInstitution(token, "shelter", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await gold(token)).toBe(50_000);
    expect(await held(id, "wood")).toBe(200);
    expect((await readStackAcresRevival(id)).shelter).toBe(0);
  });

  it("repairs stage 1 once eight meals have gone to the shelter, taking the Gold and materials", async () => {
    const { token, id } = await farm(50_000);
    await deliver(token, id, "stew", 8);
    const before = await gold(token);
    const view = await repairStackAcresInstitution(token, "shelter", T0);
    expect(view.revival.shelter).toBe(1);
    expect(await gold(token)).toBe(before - 3_000);
    expect(await held(id, "wood")).toBe(170);
    expect(await held(id, "stone")).toBe(185);
  });

  it("gives the materials back when the Gold runs short", async () => {
    const { token, id } = await farm(500);
    await deliver(token, id, "stew", 8);
    const before = await gold(token);
    await expect(repairStackAcresInstitution(token, "shelter", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await gold(token)).toBe(before);
    expect(await held(id, "wood")).toBe(200);
    expect(await held(id, "stone")).toBe(200);
  });

  it("refuses short of materials without touching Gold", async () => {
    const { token, id } = await farm(50_000, { wood: 5, stone: 200 });
    await deliver(token, id, "stew", 8);
    const before = await gold(token);
    await expect(repairStackAcresInstitution(token, "shelter", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect(await gold(token)).toBe(before);
    expect(await held(id, "wood")).toBe(5);
  });

  it("charges once when two taps race for the same stage", async () => {
    const { token, id } = await farm(50_000);
    await deliver(token, id, "stew", 8);
    const before = await gold(token);
    const results = await Promise.allSettled([repairStackAcresInstitution(token, "shelter", T0), repairStackAcresInstitution(token, "shelter", T0)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect((await readStackAcresRevival(id)).shelter).toBe(1);
    expect(await gold(token)).toBe(before - 3_000);
    expect(await held(id, "wood")).toBe(170);
  });

  it("opens the gym only once the shelter has its first stage", async () => {
    const { token, id } = await farm(50_000);
    await expect(repairStackAcresInstitution(token, "gym", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    await deliver(token, id, "stew", 8);
    await repairStackAcresInstitution(token, "shelter", T0);
    const view = await repairStackAcresInstitution(token, "gym", T0);
    expect(view.revival.gym).toBe(1);
  });

  it("counts flour orders toward the grocery", async () => {
    const { token, id } = await farm(50_000);
    await deliver(token, id, "flour", 20);
    const view = await repairStackAcresInstitution(token, "grocery", T0);
    expect(view.revival.grocery).toBe(1);
    expect(view.community.grocery).toBe(20);
  });
});
