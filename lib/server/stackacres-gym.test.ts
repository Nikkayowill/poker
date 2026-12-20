import { randomUUID } from "crypto";
import { describe, expect, it, vi } from "vitest";
import { GYM_STATIONS } from "@/lib/stackacres/fitness";
import { levelForXp } from "@/lib/stackacres/skills";
import { adjustGold, ensureProfile } from "./profile-store";
import { readStackAcresSkillXp } from "./stackacres-skill-store";
import { chopStackAcresWoodTree, fulfillStackAcresTownContract, repairStackAcresInstitution, StackAcresRequestError, workOutAtGym } from "./stackacres-service";
import { addStackAcresSkillXp } from "./stackacres-skill-store";
import { WOOD_NODE_IDS } from "@/lib/stackacres/tree-nodes";
import { xpForLevel, MAX_SKILL_LEVEL } from "@/lib/stackacres/skills";
import { adjustStackAcresInventory, createStackAcresContract } from "./stackacres-store";

// Lets one test make the next XP write fail, to see a session give its energy back.
const xpWrites = vi.hoisted(() => ({ failNext: false }));
vi.mock("./stackacres-skill-store", async (importOriginal) => {
  const real = await importOriginal<typeof import("./stackacres-skill-store")>();
  return {
    ...real,
    addStackAcresSkillXp: async (...args: Parameters<typeof real.addStackAcresSkillXp>) => {
      if (xpWrites.failNext) {
        xpWrites.failNext = false;
        throw new Error("database down");
      }
      return real.addStackAcresSkillXp(...args);
    },
  };
});

const T0 = new Date("2026-12-20T15:00:00Z");

async function farm() {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  await adjustGold(profile.id, 100_000 - profile.goldBalance);
  await adjustStackAcresInventory(profile.id, "wood", 500);
  await adjustStackAcresInventory(profile.id, "stone", 500);
  return { token, id: profile.id };
}

/** Repairs the shelter to stage 1 and then the Gym to stage 1, the way a farmer would. */
async function openGym(token: string, id: string) {
  await createStackAcresContract(id, { item: "stew", quantity: 8, goldReward: 1, influenceReward: 0 });
  await adjustStackAcresInventory(id, "stew", 8);
  await fulfillStackAcresTownContract(token, T0);
  await repairStackAcresInstitution(token, "shelter", T0);
  await repairStackAcresInstitution(token, "gym", T0);
}

describe("working out at the Community Gym", () => {
  it("is shut while the Gym is a fixer-upper, and costs and pays nothing", async () => {
    const { token, id } = await farm();
    await expect(workOutAtGym(token, "bag", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect((await readStackAcresSkillXp(id)).fitness).toBe(0);
  });

  it("refuses a station that isn't there", async () => {
    const { token } = await farm();
    await expect(workOutAtGym(token, "sauna", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
  });

  it("pays Fitness XP for the energy once the Gym has its first repair", async () => {
    const { token, id } = await farm();
    await openGym(token, id);
    const view = await workOutAtGym(token, "bag", T0);
    expect(view.workedOut).toEqual({ station: "bag", xp: GYM_STATIONS.bag.xp, level: 0, leveledUp: false });
    expect((await readStackAcresSkillXp(id)).fitness).toBe(GYM_STATIONS.bag.xp);
  });

  it("keeps the treadmill shut until the second repair", async () => {
    const { token, id } = await farm();
    await openGym(token, id);
    await expect(workOutAtGym(token, "treadmill", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect((await readStackAcresSkillXp(id)).fitness).toBe(0);
  });

  it("stops when the farmer runs out of energy, without paying XP", async () => {
    const { token, id } = await farm();
    await openGym(token, id);
    let landed = 0;
    for (let i = 0; i < 40; i++) {
      try {
        await workOutAtGym(token, "bag", T0);
        landed += 1;
      } catch (error) {
        expect(error).toBeInstanceOf(StackAcresRequestError);
        break;
      }
    }
    // A full tank of 100 energy is 16 sessions of 6, then the next is refused.
    expect(landed).toBe(Math.floor(100 / GYM_STATIONS.bag.energy));
    expect((await readStackAcresSkillXp(id)).fitness).toBe(landed * GYM_STATIONS.bag.xp);
  });

  it("gives the energy back and says so when the XP can't be saved", async () => {
    const { token, id } = await farm();
    await openGym(token, id);
    xpWrites.failNext = true;
    await expect(workOutAtGym(token, "bag", T0)).rejects.toBeInstanceOf(StackAcresRequestError);
    expect((await readStackAcresSkillXp(id)).fitness).toBe(0);
    // The whole tank is still there: a full set of sessions follows.
    let landed = 0;
    while (landed < 40) {
      try {
        await workOutAtGym(token, "bag", T0);
        landed += 1;
      } catch {
        break;
      }
    }
    expect(landed).toBe(Math.floor(100 / GYM_STATIONS.bag.energy));
  });

  it("raises the level when the XP crosses it", async () => {
    const { token, id } = await farm();
    await openGym(token, id);
    let last = await workOutAtGym(token, "bag", T0);
    while (!last.workedOut?.leveledUp) last = await workOutAtGym(token, "bag", T0);
    expect(last.workedOut.level).toBe(levelForXp((await readStackAcresSkillXp(id)).fitness));
    expect(last.workedOut.level).toBe(1);
  });
});

describe("a fit farmer's swing", () => {
  const energyOf = async (id: string) => {
    const { energyAt } = await import("@/lib/stackacres/energy");
    const { readStackAcresEnergy } = await import("./stackacres-store");
    return energyAt(await readStackAcresEnergy(id), T0);
  };

  it("takes 2 energy at level 0 and 1 at the top", async () => {
    const tree = WOOD_NODE_IDS[0];
    const fresh = await farm();
    await chopStackAcresWoodTree(fresh.token, tree, T0);
    expect(100 - (await energyOf(fresh.id))).toBe(2);

    const fit = await farm();
    await addStackAcresSkillXp(fit.id, "fitness", xpForLevel(MAX_SKILL_LEVEL));
    await chopStackAcresWoodTree(fit.token, tree, T0);
    expect(100 - (await energyOf(fit.id))).toBe(1);
  });
});
