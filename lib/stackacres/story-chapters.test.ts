import { describe, expect, it } from "vitest";
import { FRIENDSHIP_NPCS, freshFriendship, friendshipView, isNpcId } from "./friendship";
import { chapterReady, chaptersSettled, STORY_CHAPTERS } from "./story-chapters";
import { SCENES } from "./talk/scenes";

const at = (points: number, storyChapter: number | null, storyToday = false) => ({ points, storyChapter, storyToday });

describe("whose story comes next", () => {
  it("waits for the friendship, then tells the chapters in order, one a day", () => {
    expect(chapterReady("elsie", at(8, 0))).toBeNull();
    expect(chapterReady("elsie", at(9, 0))).toBe(1);
    expect(chapterReady("elsie", at(75, 0))).toBe(1);
    expect(chapterReady("elsie", at(75, 1, true))).toBeNull();
    expect(chapterReady("elsie", at(75, 1))).toBe(2);
    expect(chapterReady("elsie", at(23, 1))).toBeNull();
    expect(chapterReady("elsie", at(999, 4))).toBeNull();
  });

  it("offers nothing to a save that could not record it", () => {
    expect(chapterReady("elsie", at(75, null))).toBeNull();
    expect(chaptersSettled(at(75, null))).toBe(0);
  });

  it.each(["elsie", "vince"] as const)("offers %s's chapter again after a refusal but not after a successful retry", (npc) => {
    const before = at(75, 2);
    expect(chapterReady(npc, before)).toBe(3);
    expect(chapterReady(npc, before, true)).toBeNull();
    expect(chapterReady(npc, before, false)).toBe(3);
    const saved = at(75, 3, true);
    expect(chapterReady(npc, saved, false)).toBeNull();
    expect(chaptersSettled(saved)).toBe(2);
    expect(chapterReady(npc, at(75, 3))).toBe(4);
  });

  it("changes the town the day after", () => {
    expect(chaptersSettled(at(75, 4, true))).toBe(3);
    expect(chaptersSettled(at(75, 4))).toBe(4);
  });

  it("has one scene written for every chapter, each with an end", () => {
    expect(Object.keys(SCENES).sort()).toEqual(Object.keys(STORY_CHAPTERS).sort());
    for (const npc of FRIENDSHIP_NPCS) {
      const scenes = SCENES[npc] ?? [];
      expect(scenes.length, npc).toBe(STORY_CHAPTERS[npc]?.length ?? 0);
      for (const { ask, beats } of scenes) {
        expect(beats.map((beat) => beat.replies === undefined), ask).toEqual(beats.map((_, i) => i === beats.length - 1));
        // The buttons are narrow on a phone.
        for (const label of [ask, ...beats.flatMap((beat) => (beat.replies ?? []).map((reply) => reply.label))]) expect(label.length, label).toBeLessThanOrEqual(24);
      }
    }
  });
});

describe("what fits on a phone", () => {
  // Four lines of the talk card at 812 by 375. A reply's answer is said in one breath with the beat after it.
  const CARD = 220;

  it("keeps every line of every story inside the talk card", () => {
    for (const [npc, scenes] of Object.entries(SCENES)) {
      for (const scene of scenes ?? []) {
        expect(scene.opens.length, `${npc}: ${scene.opens}`).toBeLessThanOrEqual(CARD);
        scene.beats.forEach((beat, i) => {
          const answers = i > 0 ? (scene.beats[i - 1].replies ?? []).map((reply) => reply.answer ?? "") : [""];
          for (const answer of answers) expect(`${answer} ${beat.say}`.trim().length, `${npc}: ${answer} ${beat.say}`).toBeLessThanOrEqual(CARD);
        });
      }
    }
  });
});

describe("remembered gifts", () => {
  const now = new Date("2026-12-30T01:00:00Z");
  it("counts whole UTC days", () => {
    const view = friendshipView("vince", { ...freshFriendship(), points: 5, firstGift: { item: "wood", day: "2026-12-20" }, lovedGift: { item: "milk", day: "2026-12-29" } }, now);
    expect([view.firstGift, view.lovedGift]).toEqual([{ item: "wood", daysAgo: 10 }, { item: "milk", daysAgo: 1 }]);
  });
  it("forgets an item the game no longer has", () => {
    expect(isNpcId("vince")).toBe(true);
    expect(friendshipView("vince", { ...freshFriendship(), lovedGift: { item: "moon_cheese", day: "2026-12-29" } }, now).lovedGift).toBeNull();
  });
});
