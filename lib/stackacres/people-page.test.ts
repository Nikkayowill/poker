import { describe, expect, it } from "vitest";
import { FRIENDSHIP_NPCS, freshFriendship, friendshipView, type NpcId, type StackAcresFriendshipView } from "./friendship";
import { neighboursPage, peoplePage } from "./people-page";
import { FRESH_MEMORY } from "./talk/memory";
import { PEOPLE } from "./talk/people";

const now = new Date("2026-12-30T12:00:00Z");
const everyone = (over: Partial<Record<NpcId, Partial<ReturnType<typeof freshFriendship>>>> = {}) =>
  Object.fromEntries(FRIENDSHIP_NPCS.map((npc) => [npc, friendshipView(npc, { ...freshFriendship(), ...over[npc] }, now)])) as Record<NpcId, StackAcresFriendshipView>;

describe("the People page", () => {
  it("lists everyone who takes gifts, closest first", () => {
    const rows = peoplePage(everyone({ luis: { points: 30 }, ada: { points: 9 } }));
    expect(rows).toHaveLength(FRIENDSHIP_NPCS.length);
    expect(rows.slice(0, 3).map((row) => [row.name, row.standing])).toEqual([["Luis", "Good friend"], ["Ada", "Friend"], ["Beara", "Getting to know you"]]);
  });

  it("says how far it is to the next step, and stops at family", () => {
    const [luis] = peoplePage(everyone({ luis: { points: 30 } }));
    expect(luis).toMatchObject({ toNext: 15, fill: 6 / 21 });
    expect(peoplePage(everyone()).find(row => row.id === "ray")?.about).toBe("Former bricklayer · the Homestead");
    expect(peoplePage(everyone(), true).find(row => row.id === "ray")?.about).toBe("Retired bricklayer · Town Square");
    const [ray] = peoplePage(everyone({ ray: { points: 200 } }));
    expect(ray).toMatchObject({ standing: "Family", toNext: null, fill: 1 });
    expect(peoplePage(everyone()).every((row) => row.toNext === 9 && row.fill === 0)).toBe(true);
  });

  it("shows how much of a story is told, and when the next part is waiting", () => {
    const story = (over: Partial<ReturnType<typeof freshFriendship>>) => peoplePage(everyone({ elsie: over })).find((row) => row.id === "elsie")!.story;
    expect(story({ points: 8 })).toEqual({ told: 0, of: 4, waiting: false });
    expect(story({ points: 9 })).toEqual({ told: 0, of: 4, waiting: true });
    expect(story({ points: 30, storyChapter: 1, storyDay: "2026-12-30" })).toEqual({ told: 1, of: 4, waiting: false });
    expect(story({ points: 30, storyChapter: 1, storyDay: "2026-12-29" })).toEqual({ told: 1, of: 4, waiting: true });
    expect(story({ points: 99, storyChapter: 4 })).toEqual({ told: 4, of: 4, waiting: false });
    // A save that can't record stories yet shows none.
    expect(story({ points: 99, storyChapter: null })).toBeNull();
  });

  it("remembers today's gift and the last one they loved", () => {
    const [vince] = peoplePage(everyone({ vince: { points: 5, lastGiftedDay: "2026-12-30", lovedGift: { item: "meat_pie", day: "2026-12-28" } } }));
    expect(vince).toMatchObject({ giftedToday: true, loved: "the hearty meat pie" });
  });
});

describe("the neighbours on the People page", () => {
  const known = (talks: number, lastDay: number, told = 0, advice: 0 | 1 | null = null) => ({ ...FRESH_MEMORY, talks, lastDay, matter: { told, advice } });

  it("are everyone who takes no gifts, and nobody is listed before they are met", () => {
    const { met, unmet } = neighboursPage({}, 50);
    expect(met).toEqual([]);
    expect(unmet).toHaveLength(Object.keys(PEOPLE).length - FRIENDSHIP_NPCS.length);
  });

  it("puts the best known first, with the advice they were given", () => {
    const { met, unmet } = neighboursPage({ gus: known(9, 49, 4, 1), winnie: known(12, 49), ray: known(30, 49) }, 50);
    expect(met.map((row) => [row.name, row.days, row.advice])).toEqual([["Winnie", 12, null], ["Gus", 9, "Keep it for yourself"]]);
    expect(unmet).not.toContain("Gus");
  });

  it("says who has news exactly when they would tell it", () => {
    const waits = (memory: ReturnType<typeof known>) => neighboursPage({ gus: memory }, 50).met[0].waiting;
    expect(waits(known(4, 49, 1))).toBe(true);
    expect(waits(known(5, 49, 1))).toBe(false);
    expect(waits(known(4, 50, 1))).toBe(false);
    expect(waits(known(30, 49, 5, 0))).toBe(false);
  });
});
