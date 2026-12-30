import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import { PEOPLE } from "@/lib/stackacres/talk/people";
import { NPC_ROUTINES } from "./npc-schedules";
import { PAIR_STEP_DAYS, PAIR_STORIES, pairExchanges, pairStory } from "./town-pairs";
import { TownTalk, type Moment } from "./town-talk";

const moment = (over: Partial<Moment> = {}): Moment => ({ hour: 10, day: 3, nearby: [], farmerNear: false, metToday: 0, ...over });
const none = () => 0;

describe("friendships between townspeople", () => {
  it("are between people who live here, in lines short enough for a speech bubble", () => {
    expect(PAIR_STORIES).toHaveLength(10);
    for (const story of PAIR_STORIES) {
      for (const name of [story.a, story.b]) {
        expect(NPC_ROUTINES[name], name).toBeDefined();
        expect(PEOPLE[name], name).toBeDefined();
      }
      expect(pairStory(story.b, story.a)).toBe(story);
      for (const exchange of [...story.run, ...(story.later ?? []).map((later) => later.say)]) {
        expect(exchange.length).toBeGreaterThanOrEqual(2);
        for (const [, text] of exchange) expect(text.length, text).toBeLessThanOrEqual(64);
      }
    }
  });

  it("move on a step each real day, and stay at the last", () => {
    const story = pairStory("maya", "elsie")!;
    const first = (day: number) => pairExchanges(story, day, none)[0][0].text;
    expect(first(0)).toBe("Elsie! Taste this. Be cruel.");
    expect(first(PAIR_STEP_DAYS - 1)).toBe(first(0));
    expect(first(PAIR_STEP_DAYS)).toBe("Your oven runs hot on the left.");
    expect(first(PAIR_STEP_DAYS * 40)).toBe("Biscuit sat on your flour sack.");
  });

  it("add what a settled story changed, and nothing before", () => {
    const story = pairStory("elsie", "maya")!;
    const said = (elsie: number) => pairExchanges(story, 0, (name) => (name === "elsie" ? elsie : 0)).flat().map((line) => line.text).join(" | ");
    expect(said(2)).not.toMatch(/locked up|crooked/);
    expect(said(3)).toMatch(/locked up at four/);
    expect(said(4)).toMatch(/Your card is crooked/);
  });

  it("are overheard as written, between those two only", () => {
    const heard = (a: string, b: string) => {
      const talk = new TownTalk(mulberry32(5));
      return Array.from({ length: 60 }, () => talk.chat(a, b, moment())?.lines.map((line) => `${line.who}: ${line.text}`).join(" | ") ?? "").join(" || ");
    };
    expect(heard("elsie", "maya")).toContain("maya: Elsie! Taste this. Be cruel. | elsie: It needs four more minutes. | maya: FOUR! She's right. She's always right.");
    expect(heard("elsie", "mabel")).not.toContain("Be cruel");
  });
});
