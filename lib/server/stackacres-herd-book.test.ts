import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { LIVES, lifeBatches, pairingPrice } from "@/lib/stackacres/bloodlines";
import { STACKACRES_DAY_MS, growDayAt } from "@/lib/stackacres/clock";
import { __setTrowelCritChanceForTest } from "@/lib/stackacres/equipment";
import { roomToBuy } from "@/lib/stackacres/pen-room";
import { calendar } from "@/lib/stackacres/regional";
import { FAIR_ENTRY_FEE, conditionOf, fairPlace, fairScore, studById, studPrice, studProblem, visitingStud } from "@/lib/stackacres/stud-and-fair";
import { adjustGold, ensureProfile } from "./profile-store";
import { __ageStackAcresHerdForTest, __giveStackAcresBatchesForTest, __resetStackAcresHerdsForTest, readStackAcresHerd } from "./stackacres-herd-book-store";
import {
  careForStackAcresAnimal, feedStackAcres, runStackAcresAction, harvestStackAcres, nameStackAcresAnimalFor, pairStackAcresAnimalsFor, readStackAcres, retireStackAcresStock,
  welcomeStackAcresYoungFor, visitStackAcresStudFor, enterStackAcresFairFor, expandStackAcresCapacity,
} from "./stackacres-service";
import { adjustStackAcresInventory, createStackAcresUnit, listStackAcresUnits, recordStackAcresSectorCleared, setStackAcresUnitPosition } from "./stackacres-store";
import { SECTOR_LADDER } from "@/lib/stackacres/sectors";

// A harvest is now and then lucky and gives extra, which would change the counts below.
__setTrowelCritChanceForTest(0);

/** The first morning of an autumn, when sheep pair up. */
const AUTUMN = (() => {
  let at = Date.UTC(2026, 11, 27, 0, 0, 0);
  while (calendar(growDayAt(at, 0)).season !== 2 || calendar(growDayAt(at, 0)).date !== 1) at += STACKACRES_DAY_MS;
  return new Date(at);
})();
const later = (from: Date, farmDays: number) => new Date(from.getTime() + farmDays * STACKACRES_DAY_MS);

async function farm(gold = 500_000) {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  await adjustGold(profile.id, gold - profile.goldBalance);
  for (const sector of SECTOR_LADDER) await recordStackAcresSectorCleared(profile.id, sector, AUTUMN);
  await adjustStackAcresInventory(profile.id, "straw", 1000);
  return { token, id: profile.id, gold: async () => (await ensureProfile(token)).goldBalance };
}
/** Sheep straight onto the farm: buying is tested where it lives. */
async function sheep(id: string, count: number, stock: "pig" | "hen" | "hog" = "pig") {
  const made = [];
  for (let i = 0; i < count; i += 1) {
    made.push(await createStackAcresUnit(id, {
      stock, stake: 170, yieldQuantity: 4, startedAt: AUTUMN, readyAt: new Date(AUTUMN.getTime() + 60_000), lastFedAt: AUTUMN, lastWateredAt: null, permanent: stock !== "hog",
    }));
  }
  return made;
}
/** A farm with a flock whose book is open, and both of the first two seen to today. */
async function flock(count = 2) {
  const f = await farm();
  const units = await sheep(f.id, count);
  await nameStackAcresAnimalFor(f.token, { unitId: units[0].id, name: "Ada" }, AUTUMN);
  for (const unit of units) await careForStackAcresAnimal(f.token, unit.id, AUTUMN);
  return { ...f, units };
}

beforeEach(() => __resetStackAcresHerdsForTest());

describe("the herd book", () => {
  it("takes in animals already here as young adults, and changes nothing they give", async () => {
    const { token, id } = await farm();
    const [unit] = await sheep(id, 1);
    const view = await readStackAcres(token, AUTUMN);
    expect(view.herd?.animals).toHaveLength(1);
    const [record] = view.herd!.animals;
    expect(view.herd!.days - record.bornOn).toBe(LIVES.pig.growDays);
    expect(view.units.find((u) => u.id === unit.id)?.life).toEqual({ name: null, idle: null, grown: 1, bonus: 0, coat: "plain" });
    // Looking is not a day spent here, so nothing was written.
    expect((await readStackAcresHerd(id))?.lastDay).toBeNull();
  });

  it("only grows older on days the player was there for", async () => {
    const { token, id, units } = await flock(1);
    const age = async () => { const herd = (await readStackAcresHerd(id))!; return herd.days - herd.animals[0].bornOn; };
    const before = await age();
    await nameStackAcresAnimalFor(token, { unitId: units[0].id, name: "Bo" }, AUTUMN);
    expect(await age()).toBe(before);
    await nameStackAcresAnimalFor(token, { unitId: units[0].id, name: "Bo" }, later(AUTUMN, 1));
    expect(await age()).toBe(before + 1);
    // A month away is one day older, not a life.
    await nameStackAcresAnimalFor(token, { unitId: units[0].id, name: "Bo" }, later(AUTUMN, 30 * 96));
    expect(await age()).toBe(before + 2);
  });
});

describe("names", () => {
  it("keeps a cleaned name everywhere the animal is mentioned, and gives the old one back", async () => {
    const { token, id } = await farm();
    const [unit] = await sheep(id, 1);
    const named = await nameStackAcresAnimalFor(token, { unitId: unit.id, name: "  Lady\u202e   Baa " }, AUTUMN);
    expect(named.named).toEqual({ unitId: unit.id, name: "Lady Baa" });
    expect(named.units.find((u) => u.id === unit.id)?.life?.name).toBe("Lady Baa");
    expect((await careForStackAcresAnimal(token, unit.id, AUTUMN)).cared?.name).toBe("Lady Baa");
    await expect(careForStackAcresAnimal(token, unit.id, AUTUMN)).rejects.toThrow("Lady Baa has already had your time today.");
    const blank = await nameStackAcresAnimalFor(token, { unitId: unit.id, name: " " }, AUTUMN);
    expect(blank.units.find((u) => u.id === unit.id)?.life?.name).toBeNull();
    expect(blank.named?.name).not.toBe("");
  });

  it("names a hog too, though it does not live a life", async () => {
    const { token, id } = await farm();
    const [hog] = await sheep(id, 1, "hog");
    const view = await nameStackAcresAnimalFor(token, { unitId: hog.id, name: "Dinner" }, AUTUMN);
    expect(view.units.find((u) => u.id === hog.id)?.life).toMatchObject({ name: "Dinner", idle: null, bonus: 0 });
  });

  it("refuses a name nobody could read, and somebody else's animal", async () => {
    const { token, id } = await farm();
    const [unit] = await sheep(id, 1);
    await expect(nameStackAcresAnimalFor(token, { unitId: unit.id, name: "x".repeat(17) }, AUTUMN)).rejects.toThrow(/16/);
    await expect(nameStackAcresAnimalFor(token, { unitId: unit.id, name: "??" }, AUTUMN)).rejects.toThrow(/letter/);
    const other = await farm();
    await expect(nameStackAcresAnimalFor(other.token, { unitId: unit.id, name: "Mine" }, AUTUMN)).rejects.toThrow(/nobody here/);
  });
});

describe("having young", () => {
  it("takes the price once, and brings home a young one that takes after both", async () => {
    const { token, id, gold, units: [a, b] } = await flock();
    expect(await setStackAcresUnitPosition(id, a.id, { tx: 27, ty: 34 })).toBe("ok");
    const before = await gold();
    const paired = await pairStackAcresAnimalsFor(token, { unitId: a.id, withId: b.id }, AUTUMN);
    expect(paired.paired).toMatchObject({ unitId: a.id, withId: b.id, days: LIVES.pig.carryDays });
    expect(await gold()).toBe(before - pairingPrice("pig"));
    expect(paired.herd?.animals.find((r) => r.unitId === a.id)?.expecting?.withId).toBe(b.id);

    await expect(pairStackAcresAnimalsFor(token, { unitId: b.id, withId: a.id }, AUTUMN)).rejects.toThrow(/had young|expecting/);
    expect(await gold()).toBe(before - pairingPrice("pig"));
    await expect(welcomeStackAcresYoungFor(token, { unitId: a.id }, AUTUMN)).rejects.toThrow(/Not yet/);

    __ageStackAcresHerdForTest(id, LIVES.pig.carryDays);
    const born = await welcomeStackAcresYoungFor(token, { unitId: a.id }, AUTUMN);
    expect(await gold()).toBe(before - pairingPrice("pig"));
    const lamb = born.herd!.animals.find((r) => r.unitId === born.born!.unitId)!;
    expect(lamb).toMatchObject({ stock: "pig", parents: [a.id, b.id], generation: 2, bornOn: born.herd!.days });
    expect(born.units.find((u) => u.id === lamb.unitId)).toMatchObject({ state: "working", hungryAt: null, permanent: true, life: { idle: "young" } });
    // Beside its mother, on a square of its own.
    const at = (unitId: string) => { const u = born.units.find((unit) => unit.id === unitId)!; return { tx: u.mapTx!, ty: u.mapTy! }; };
    expect(Math.hypot(at(lamb.unitId).tx - at(a.id).tx, at(lamb.unitId).ty - at(a.id).ty)).toBeLessThan(3);
    expect(at(lamb.unitId)).not.toEqual(at(a.id));
    // One pairing, one young one.
    await expect(welcomeStackAcresYoungFor(token, { unitId: a.id }, AUTUMN)).rejects.toThrow(/no young one due/);
    expect(await listStackAcresUnits(id)).toHaveLength(3);
  });

  it("takes nothing when the pair can't be made, and says why", async () => {
    const { token, id, gold, units: [a, b] } = await flock();
    const before = await gold();
    await expect(pairStackAcresAnimalsFor(token, { unitId: a.id, withId: a.id }, AUTUMN)).rejects.toThrow(/same kind/);
    await expect(pairStackAcresAnimalsFor(token, { unitId: a.id, withId: b.id }, later(AUTUMN, 14))).rejects.toThrow(/pair up in autumn/);
    const [hen] = await sheep(id, 1, "hen");
    await expect(pairStackAcresAnimalsFor(token, { unitId: a.id, withId: hen.id }, AUTUMN)).rejects.toThrow(/same kind/);
    const [stranger] = await sheep(id, 1);
    await expect(pairStackAcresAnimalsFor(token, { unitId: a.id, withId: stranger.id }, AUTUMN)).rejects.toThrow(/Tend .+ today first/);
    expect(await gold()).toBe(before);
    await adjustGold(id, -before + 10);
    await expect(pairStackAcresAnimalsFor(token, { unitId: a.id, withId: b.id }, AUTUMN)).rejects.toThrow(/costs/);
    expect(await gold()).toBe(10);
  });

  it("charges once when the same pair is asked for twice at the same moment", async () => {
    const { token, gold, units: [a, b] } = await flock();
    const before = await gold();
    const both = await Promise.allSettled([
      pairStackAcresAnimalsFor(token, { unitId: a.id, withId: b.id }, AUTUMN),
      pairStackAcresAnimalsFor(token, { unitId: b.id, withId: a.id }, AUTUMN),
    ]);
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await gold()).toBe(before - pairingPrice("pig"));
  });

  it("comes in once one more place has been bought, and charges what the pen screen says", async () => {
    const { token, id, gold, units: [a, b] } = await flock(3);
    await pairStackAcresAnimalsFor(token, { unitId: a.id, withId: b.id }, AUTUMN);
    __ageStackAcresHerdForTest(id, 40);
    const shown = roomToBuy("pig", 0, 10);
    await adjustStackAcresInventory(id, "wood", shown?.timber.need ?? 0);
    const before = await gold();
    const { capacity, inventory } = await expandStackAcresCapacity(token, "pig", AUTUMN);
    expect(capacity.pig).toBe(1);
    expect(inventory.wood ?? 0).toBe(0);
    expect(await gold()).toBe(before - (shown?.cost ?? 0));
    expect((await welcomeStackAcresYoungFor(token, { unitId: a.id }, AUTUMN)).born?.parentId).toBe(a.id);
  });

  it("waits, and loses nothing, while the pen is full", async () => {
    const { token, id, units: [a, b, c] } = await flock(3);
    await pairStackAcresAnimalsFor(token, { unitId: a.id, withId: b.id }, AUTUMN);
    __ageStackAcresHerdForTest(id, 40);
    await expect(welcomeStackAcresYoungFor(token, { unitId: a.id }, AUTUMN)).rejects.toThrow(/no room for a lamb/);
    await retireStackAcresStock(token, c.id, AUTUMN);
    expect((await welcomeStackAcresYoungFor(token, { unitId: a.id }, AUTUMN)).born?.parentId).toBe(a.id);
  });
});

describe("a whole life", () => {
  it("asks nothing of a young one and gives nothing for it, then puts it to work", async () => {
    const { token, id, units: [a, b] } = await flock();
    await pairStackAcresAnimalsFor(token, { unitId: a.id, withId: b.id }, AUTUMN);
    __ageStackAcresHerdForTest(id, LIVES.pig.carryDays);
    const { born } = await welcomeStackAcresYoungFor(token, { unitId: a.id }, AUTUMN);
    const soon = later(AUTUMN, 100);
    await expect(harvestStackAcres(token, { unitIds: [born!.unitId] }, soon)).rejects.toThrow(/still growing up/);
    await expect(feedStackAcres(token, born!.unitId, soon)).rejects.toThrow(/growing up/);
    __ageStackAcresHerdForTest(id, LIVES.pig.growDays);
    const grown = (await readStackAcres(token, soon)).units.find((u) => u.id === born!.unitId);
    expect(grown).toMatchObject({ state: "hungry", life: { idle: null } });
  });

  it("gives one less when it is old, then rests, and is remembered by name", async () => {
    const { token, id, units: [a] } = await flock(1);
    __giveStackAcresBatchesForTest(id, a.id, Math.round(lifeBatches("pig", 0) * 0.9));
    const view = await readStackAcres(token, AUTUMN);
    expect(view.units[0].life).toMatchObject({ idle: null, bonus: -1 });
    const wool = await harvestStackAcres(token, {}, new Date(AUTUMN.getTime() + 120_000));
    // A lucky harvest adds to the tally, so take it off: the test is about what an old animal gives.
    const [given] = wool.harvest.tally;
    const lucky = wool.harvest.critBonus.find((line) => line.item === given.item)?.quantity ?? 0;
    expect(given.quantity - lucky).toBe(3);

    __giveStackAcresBatchesForTest(id, a.id, lifeBatches("pig", 5));
    expect((await readStackAcres(token, later(AUTUMN, 200))).units[0]).toMatchObject({ state: "working", hungryAt: null, life: { idle: "resting" } });
    await expect(harvestStackAcres(token, { unitIds: [a.id] }, later(AUTUMN, 200))).rejects.toThrow("Ada has earned a rest.");

    await retireStackAcresStock(token, a.id, AUTUMN);
    const other = await sheep(id, 1);
    const after = await nameStackAcresAnimalFor(token, { unitId: other[0].id, name: "Next" }, AUTUMN);
    expect(after.herd?.remembered).toEqual([expect.objectContaining({ name: "Ada", stock: "pig" })]);
    expect(after.herd?.animals.map((r) => r.unitId)).toEqual([other[0].id]);
  });
});

it("writes in everyone who has turned up on the back of any action", async () => {
  const { token, id } = await farm();
  const units = await sheep(id, 2);
  await runStackAcresAction(token, null, "care", () => careForStackAcresAnimal(token, units[0].id, AUTUMN), AUTUMN);
  const herd = await readStackAcresHerd(id);
  expect(herd?.lastDay).toBe(growDayAt(AUTUMN.getTime(), 0));
  expect(herd?.animals.map((animal) => animal.unitId)).toEqual(units.map((unit) => unit.id));
});

describe("rented animals", () => {
  const rented = (id: string) =>
    createStackAcresUnit(id, {
      stock: "pig", stake: 170, yieldQuantity: 4, startedAt: AUTUMN, readyAt: new Date(AUTUMN.getTime() + 60_000), lastFedAt: AUTUMN, lastWateredAt: null, permanent: false,
    });

  it("can't have young, so a rental never turns into a bought animal", async () => {
    const { token, id, gold } = await farm();
    const [a, b] = [await rented(id), await rented(id)];
    for (const unit of [a, b]) {
      await nameStackAcresAnimalFor(token, { unitId: unit.id, name: "Loan" }, AUTUMN);
      await careForStackAcresAnimal(token, unit.id, AUTUMN);
    }
    const before = await gold();
    await expect(pairStackAcresAnimalsFor(token, { unitId: a.id, withId: b.id }, AUTUMN)).rejects.toThrow(/rented/);
    expect(await gold()).toBe(before);
    const [owned] = await sheep(id, 1);
    await careForStackAcresAnimal(token, owned.id, AUTUMN);
    await expect(pairStackAcresAnimalsFor(token, { unitId: owned.id, withId: a.id }, AUTUMN)).rejects.toThrow(/rented/);
  });

  it("keeps its name but never grows old, which would leave it in the pen for good", async () => {
    const { token, id } = await farm();
    const unit = await rented(id);
    await nameStackAcresAnimalFor(token, { unitId: unit.id, name: "Loan" }, AUTUMN);
    __giveStackAcresBatchesForTest(id, unit.id, lifeBatches("pig", 5));
    const view = await readStackAcres(token, AUTUMN);
    expect(view.units.find((u) => u.id === unit.id)?.life).toEqual({ name: "Loan", idle: null, grown: 1, bonus: 0, coat: "plain" });
  });
});

describe("the visiting sire", () => {
  it("gives one animal young with no relation here, for what buying one costs, once", async () => {
    const f = await flock(1);
    const [ewe] = f.units;
    const price = studPrice("pig");
    const before = await f.gold();
    const sent = await visitStackAcresStudFor(f.token, { unitId: ewe.id }, AUTUMN);
    const stud = visitingStud("pig", growDayAt(AUTUMN.getTime(), 0));
    expect(await f.gold()).toBe(before - price);
    expect(sent.paired).toMatchObject({ withId: stud.unitId, names: ["Ada", stud.name] });
    await expect(visitStackAcresStudFor(f.token, { unitId: ewe.id }, AUTUMN)).rejects.toThrow("already expecting");
    expect(await f.gold()).toBe(before - price);

    __ageStackAcresHerdForTest(f.id, LIVES.pig.carryDays);
    const born = await welcomeStackAcresYoungFor(f.token, { unitId: ewe.id }, later(AUTUMN, 1));
    const lamb = born.herd!.animals.find((animal) => animal.unitId === born.born!.unitId)!;
    expect(lamb.parents).toEqual([ewe.id, stud.unitId]);
    expect(lamb.generation).toBe(2);
    expect(studById(stud.unitId)).toEqual(stud);
    // His daughter is his family: he can't be had for her.
    expect(studProblem({ ...lamb, bornOn: -100 }, { days: 0, growDay: growDayAt(AUTUMN.getTime(), 0), tended: () => true, rented: () => false, nameOf: () => "Bo" })).toContain("own family");
  });

  it("takes no Gold when the season is wrong", async () => {
    const f = await farm();
    const [hen] = await sheep(f.id, 1, "hen");
    await careForStackAcresAnimal(f.token, hen.id, AUTUMN);
    const before = await f.gold();
    await expect(visitStackAcresStudFor(f.token, { unitId: hen.id }, AUTUMN)).rejects.toThrow("pair up in spring");
    expect(await f.gold()).toBe(before);
  });
});

describe("the farm fair", () => {
  it("judges one of each kind a season, takes the fee once and pays nothing", async () => {
    const f = await flock(2);
    const [ada, other] = f.units;
    const before = await f.gold();
    const shown = await enterStackAcresFairFor(f.token, { unitId: ada.id }, AUTUMN);
    expect(shown.shown).toMatchObject({ name: "Ada", stock: "pig" });
    expect(await f.gold()).toBe(before - FAIR_ENTRY_FEE);
    expect(shown.herd!.ribbons).toEqual([expect.objectContaining({ unitId: ada.id, place: shown.shown!.place })]);
    await expect(enterStackAcresFairFor(f.token, { unitId: other.id }, AUTUMN)).rejects.toThrow("already stood");
    expect(await f.gold()).toBe(before - FAIR_ENTRY_FEE);
    // The next season takes another.
    await enterStackAcresFairFor(f.token, { unitId: other.id }, later(AUTUMN, 14));
    expect(await f.gold()).toBe(before - 2 * FAIR_ENTRY_FEE);
  });

  it("places better for care and blood", () => {
    const record = { unitId: "a", stock: "pig", name: null, bornOn: -20, traits: { giving: 0, hardy: 0, gentle: 0 }, coat: "pp", parents: null, generation: 1, expecting: null, bredYear: null, young: 0, batches: 0 };
    expect(fairPlace(fairScore(record, 0, 0))).toBe(4);
    expect(fairPlace(fairScore(record, 0, 14))).toBe(3);
    expect(fairPlace(fairScore({ ...record, traits: { giving: 3, hardy: 3, gentle: 3 } }, 0, 14))).toBe(1);
    expect([conditionOf(0), conditionOf(3), conditionOf(7), conditionOf(14)]).toEqual(["plain", "good", "fine", "prize"]);
  });
});
