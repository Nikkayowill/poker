import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import { FRESH_REVIVAL, NEVER_REPAIRED } from "../revival";
import { Conversation } from "./conversation";
import { UNKNOWN_FARM } from "./farm-known";
import { afterTalk, FRESH_MEMORY, joinTalkRecords, lineKey, parseTalkRecord, type TalkMemory } from "./memory";
import { PEOPLE } from "./people";
import type { TalkContext } from "./types";

const yesterday = afterTalk(FRESH_MEMORY, [], 4);
// Keep the rotation size fixed as new conditional dialogue is written.
const lines = PEOPLE.quinn.general.filter((line): line is string => typeof line === "string").slice(0, 6);
const quinn = { ...PEOPLE.quinn, general: lines };

function talk(memory: TalkMemory, changes: Partial<TalkContext> = {}, draw = 0) {
  const context: TalkContext = {
    hour: 10, day: 5, rainy: false, revival: FRESH_REVIVAL, repaired: NEVER_REPAIRED, landlord: false,
    farm: UNKNOWN_FARM, sold: null, homes: 0, friends: 0, visiting: false, fitness: 0,
    community: { shelter: 0, grocery: 0 }, holding: {}, owns: { market: false, restaurant: false, bakery: false },
    points: 0, giftedToday: false, wanted: 0, loved: null, firstGift: null, chapter: null, stories: {},
    talks: memory.talks, lastDay: memory.lastDay, matter: memory.matter, matters: {}, ...changes,
  };
  return new Conversation(quinn, context, memory.seen, () => draw);
}

describe("returning to Quinn", () => {
  it.each([false, true])("moves beyond the two return greetings without counting extra days (at farm %s)", (visiting) => {
    let memory = yesterday;
    const openings = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const conversation = talk(memory, { visiting });
      conversation.open();
      openings.add(conversation.said[0]);
      memory = afterTalk(memory, conversation.said, 5);
    }
    expect(openings.size).toBe(6);
    expect(memory.talks).toBe(2);
  });

  it("leaves a standing request for the player to ask about and notices newly carried eggs", () => {
    const first = talk(yesterday);
    first.open();
    expect(first.said).toHaveLength(2);
    const saved = afterTalk(yesterday, first.said, 5);
    const again = talk(saved);
    again.open();
    expect(again.said).toHaveLength(1);
    const loaded = talk(saved, { holding: { eggs: 1 } });
    loaded.open();
    expect(loaded.said[1]).toMatch(/eggs/i);
  });

  it("rotates the single question beside a gift across visits", () => {
    let memory = yesterday;
    const topics = [];
    for (let i = 0; i < 4; i++) {
      const conversation = talk(memory, { wanted: 1 });
      const [topic, gift, bye] = conversation.open().replies;
      expect([gift, bye]).toEqual(["gift", "bye"]);
      topics.push(topic);
      conversation.ask(topic);
      memory = afterTalk(memory, conversation.said, 5);
    }
    expect(new Set(topics)).toEqual(new Set(["needs", "general", "story", "town"]));
  });

  it("uses every fresh answer before varying the order of older ones", () => {
    let memory = yesterday;
    for (const line of lines) {
      const conversation = talk(memory);
      expect(conversation.ask("general").line).toBe(line);
      memory = afterTalk(memory, conversation.said, 5);
    }
    expect(talk(memory).ask("general").line).toBe(lines[0]);
    expect(talk(memory, {}, 0.99).ask("general").line).toBe(lines[1]);
  });

  it("keeps recent answers out of rotation across a hundred daily reloads", () => {
    const draw = mulberry32(17);
    let memory = yesterday;
    const recent: string[] = [];
    for (let day = 5; day < 105; day++) {
      const conversation = talk(memory, { day }, draw());
      conversation.open();
      const answer = conversation.ask("general").line;
      expect(recent.slice(-4)).not.toContain(answer);
      recent.push(answer);
      conversation.ask("bye");
      memory = parseTalkRecord({ quinn: afterTalk(memory, conversation.said, day) })!.quinn;
    }
    expect(memory.talks).toBe(101);
  });

  it("keeps the latest occurrence when migrating, recording and merging mixed words and keys", () => {
    const a = "Morning.", b = "See you.";
    const seen = [a, b, lineKey(a)];
    const expected = [lineKey(b), lineKey(a)];
    expect(parseTalkRecord({ quinn: { ...yesterday, seen } })?.quinn.seen).toEqual(expected);
    expect(afterTalk(yesterday, seen, 5).seen).toEqual(expected);
    expect(joinTalkRecords({ quinn: { ...yesterday, seen: [a, b] } }, {
      quinn: afterTalk(yesterday, [a], 5),
    }).quinn.seen).toEqual(expected);
  });
});
