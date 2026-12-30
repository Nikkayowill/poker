import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { adjustStackAcresInventory } from "./stackacres-store";
import { giveStackAcresGift, hearStackAcresStory, readStackAcres } from "./stackacres-service";
import { ensureProfile } from "./profile-store";
import { advanceStackAcresRevival } from "./stackacres-revival-store";
import { stackAcresFriendshipFromBatchRows } from "./stackacres-tables/friendship";

const day = (n: number) => new Date(Date.UTC(2026, 11, n, 12));

async function friendOfElsie() {
  const token = randomUUID();
  const { id } = await ensureProfile(token);
  await adjustStackAcresInventory(id, "milk", 1);
  await adjustStackAcresInventory(id, "cake", 4);
  await giveStackAcresGift(token, "elsie", "milk", day(1));
  for (const n of [2, 3, 4]) await giveStackAcresGift(token, "elsie", "cake", day(n));
  return token;
}
const elsie = async (token: string, n: number) => (await readStackAcres(token, day(n))).friendship.elsie;

describe("what a townsperson remembers", () => {
  it("keeps the first gift and the latest loved one", async () => {
    const token = await friendOfElsie();
    expect(await elsie(token, 9)).toMatchObject({ points: 11, firstGift: { item: "milk", daysAgo: 8 }, lovedGift: { item: "cake", daysAgo: 5 } });
  });

  it("does not remember a gift it refused", async () => {
    const token = randomUUID();
    await giveStackAcresGift(token, "elsie", "cake", day(1));
    expect(await elsie(token, 2)).toMatchObject({ points: 0, firstGift: null, lovedGift: null });
  });
});

describe("hearing a story", () => {
  it("moves on once, in order, a day at a time, and earns nothing", async () => {
    const token = await friendOfElsie();
    const before = await readStackAcres(token, day(5));
    await hearStackAcresStory(token, "elsie", 2, day(5));
    expect((await elsie(token, 5)).storyChapter).toBe(0);
    await hearStackAcresStory(token, "elsie", 1, day(5));
    await hearStackAcresStory(token, "elsie", 1, day(5));
    const after = await readStackAcres(token, day(5));
    expect(after.friendship.elsie).toMatchObject({ storyChapter: 1, storyToday: true, points: before.friendship.elsie.points });
    expect([after.profile.goldBalance, after.inventory]).toEqual([before.profile.goldBalance, before.inventory]);
    // Chapter 2 needs 24 points, whatever the request says.
    await hearStackAcresStory(token, "elsie", 2, day(6));
    expect((await elsie(token, 6)).storyChapter).toBe(1);
  });

  it("refuses a story nobody wrote", async () => {
    await expect(hearStackAcresStory(randomUUID(), "mabel", 1, day(1))).rejects.toThrow("no story");
    await expect(hearStackAcresStory(randomUUID(), "elsie", 5, day(1))).rejects.toThrow("no story");
  });

  it("offers no story while the database can't record one", () => {
    const old = { npc: "elsie", points: 80, last_gifted_day: null, last_greeted_day: null, claimed_rungs: [] };
    expect(stackAcresFriendshipFromBatchRows([old], "elsie")).toMatchObject({ points: 80, storyChapter: null, firstGift: null });
  });
});

describe("when a repair was paid for", () => {
  it("is null until it is, then counts whole days", async () => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    expect((await readStackAcres(token)).repairedDaysAgo).toEqual({ shelter: null, grocery: null, gym: null, safety: null });
    await advanceStackAcresRevival(id, "shelter", 0);
    expect((await readStackAcres(token)).repairedDaysAgo.shelter).toBe(0);
    expect((await readStackAcres(token, new Date(Date.now() + 3.5 * 86_400_000))).repairedDaysAgo).toMatchObject({ shelter: 3, grocery: null });
  });
});
