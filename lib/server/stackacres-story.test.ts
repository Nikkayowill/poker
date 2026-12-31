import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { adjustStackAcresInventory } from "./stackacres-store";
import { giveStackAcresGift, hearStackAcresStory, readStackAcres, runStackAcresAction } from "./stackacres-service";
import { ensureProfile, listFarmSaves, selectFarmSave } from "./profile-store";
import { advanceStackAcresRevival } from "./stackacres-revival-store";
import { stackAcresFriendshipFromBatchRows } from "./stackacres-tables/friendship";
import { withStackAcresSaveSlot } from "./stackacres-save-slot-context";
import { heldMemory } from "./stackacres-memory";
import { freshFriendship, type StoredFriendship } from "@/lib/stackacres/friendship";
import { chapterReady, chaptersSettled } from "@/lib/stackacres/story-chapters";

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
  it("records the first gift after legacy greetings but never invents an earlier gift", async () => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    const rows = heldMemory("Friendship", () => new Map<string, StoredFriendship>());
    const greeted = { ...freshFriendship(), points: 1, lastGreetedDay: "2026-12-01" };
    rows.set(`${id}:vince`, greeted);
    rows.set(`${id}:elsie`, { ...greeted, points: 2, lastGiftedDay: "2026-12-01" });
    await adjustStackAcresInventory(id, "wood", 2);
    await giveStackAcresGift(token, "vince", "wood", day(2));
    const { friendship } = await giveStackAcresGift(token, "elsie", "wood", day(2));
    expect(friendship.vince).toMatchObject({ points: 3, firstGift: { item: "wood", daysAgo: 0 } });
    expect(friendship.elsie).toMatchObject({ points: 3, firstGift: null });
  });

  it("does not spend again when a request from just before UTC midnight lands after today's gift", async () => {
    const token = await friendOfElsie();
    const late = await giveStackAcresGift(token, "elsie", "cake", new Date("2026-12-03T23:59:59Z"));
    expect(late.gift?.outcome).toBe("already-gifted-today");
    expect(late.friendship.elsie.giftedToday).toBe(true);
    const retry = await giveStackAcresGift(token, "elsie", "cake", day(4));
    expect(retry.gift?.outcome).toBe("already-gifted-today");
    expect(retry.inventory.cake).toBe(1);
    expect(retry.friendship.elsie.points).toBe(11);
  });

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
  it("replays a lost gift reply with the latest chapter and reopens the right farm", async () => {
    const token = randomUUID();
    const [home, second] = await listFarmSaves(token);
    const farm = await selectFarmSave(token, second.slot, second.generation, "Maple");
    if (!farm) throw new Error("Failed to start the second farm");
    await adjustStackAcresInventory(farm, "cake", 5);
    const give = (now: Date, key = randomUUID()) => withStackAcresSaveSlot(second, () =>
      runStackAcresAction(token, key, "give-gift", () => giveStackAcresGift(token, "elsie", "cake", now), now));
    await give(day(1));
    const before = await give(day(2));
    expect(chapterReady("elsie", before.friendship.elsie)).toBeNull();

    const evening = new Date("2026-12-03T23:59:00Z");
    const key = randomUUID();
    const unlocked = await give(evening, key);
    expect(chapterReady("elsie", unlocked.friendship.elsie)).toBe(1);
    const heard = await withStackAcresSaveSlot(second, () =>
      runStackAcresAction(token, randomUUID(), "hear-story", () => hearStackAcresStory(token, "elsie", 1, evening), evening));
    expect(heard.friendship.elsie).toMatchObject({ storyChapter: 1, storyToday: true });

    // A stale tab retries after midnight. A new gift would now be allowed, but this key already spent a cake.
    const replay = await give(new Date("2026-12-04T00:00:01Z"), key);
    expect(replay.gift).toEqual(unlocked.gift);
    expect(replay.revision).toBe(heard.revision);
    expect(replay.friendship.elsie).toMatchObject({ points: 9, storyChapter: 1, storyToday: false, giftedToday: false });
    expect(replay.inventory.cake).toBe(2);

    const original = await withStackAcresSaveSlot(home, () => readStackAcres(token, day(4)));
    expect(original.friendship.elsie).toMatchObject({ points: 0, storyChapter: 0, firstGift: null });
    expect(original.inventory.cake).toBeUndefined();
    expect(await selectFarmSave(token, second.slot, second.generation)).toBe(farm);
    const reopened = await withStackAcresSaveSlot(second, () => readStackAcres(token, day(4)));
    expect(reopened.inventory.cake).toBe(2);
    expect(reopened.friendship.elsie).toMatchObject({
      points: 9, firstGift: { item: "cake", daysAgo: 3 }, lovedGift: { item: "cake", daysAgo: 1 },
    });
    expect(chaptersSettled(reopened.friendship.elsie)).toBe(1);
  });

  it("won't backdate a second chapter or settle today's chapter in a stale view", async () => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    await adjustStackAcresInventory(id, "cake", 8);
    for (let n = 1; n <= 8; n++) await giveStackAcresGift(token, "elsie", "cake", day(n));
    await hearStackAcresStory(token, "elsie", 1, day(9));
    const late = await hearStackAcresStory(token, "elsie", 2, day(8));
    expect(late.friendship.elsie).toMatchObject({ storyChapter: 1, storyToday: true });
    expect(chaptersSettled(late.friendship.elsie)).toBe(0);
    expect(chapterReady("elsie", await elsie(token, 10))).toBe(2);
  });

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
