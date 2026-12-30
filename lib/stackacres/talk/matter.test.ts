import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import { FRIENDSHIP_NPCS } from "../friendship";
import { FRESH_REVIVAL, NEVER_REPAIRED } from "../revival";
import { Conversation } from "./conversation";
import { UNKNOWN_FARM } from "./farm-known";
import { MATTER_STEPS } from "./matter";
import { afterTalk, FRESH_MEMORY, type TalkMemory } from "./memory";
import { PEOPLE } from "./people";
import type { Line, TalkContext } from "./types";

const TELLERS = Object.keys(PEOPLE).filter((name) => PEOPLE[name].matter);
const text = (line: Line) => (typeof line === "string" ? line : line.say);

const context = (memory: TalkMemory, day: number, matters: TalkContext["matters"] = {}): TalkContext => ({
    hour: 10, day, rainy: false, revival: FRESH_REVIVAL, repaired: NEVER_REPAIRED, landlord: false, farm: UNKNOWN_FARM, sold: null,
    homes: 0, friends: 0, visiting: false, fitness: 0, community: { shelter: 0, grocery: 0 }, holding: {},
    owns: { market: false, restaurant: false, bakery: false }, points: 0, giftedToday: false, wanted: 0, loved: null, firstGift: null,
    chapter: null, stories: {}, talks: memory.talks, lastDay: memory.lastDay, matter: memory.matter, matters,
});

const talk = (name: string, memory: TalkMemory, day: number, seed = day) => {
  return new Conversation(PEOPLE[name], context(memory, day), memory.seen, mulberry32(seed));
};

/** Drops by once a day, giving `advice` when asked for some, and writes down every line that opened a visit. */
const dropBy = (name: string, advice: 0 | 1, days: number) => {
  let memory = FRESH_MEMORY;
  const opened: string[] = [];
  for (let day = 100; day < 100 + days; day++) {
    const c = talk(name, memory, day);
    const turn = c.open();
    opened.push(turn.line);
    if (turn.replies.includes("advise")) opened.push(c.ask(advice === 0 ? "advise" : "advise-second").line);
    memory = afterTalk(memory, c.said, day, c.matter);
  }
  return { opened, memory };
};

describe("the small matters in people's lives", () => {
  it("belong to everyone who has no friendship story, and to nobody else", () => {
    const friends = FRIENDSHIP_NPCS as readonly string[];
    expect([...TELLERS].sort()).toEqual(Object.keys(PEOPLE).filter((name) => !friends.includes(name)).sort());
    for (const name of Object.keys(PEOPLE)) expect(Boolean(PEOPLE[name].known), name).toBe(TELLERS.includes(name));
  });

  it("are told from start to finish, in order and once, whichever advice is given", () => {
    for (const name of TELLERS) {
      const { before, asks, advice } = PEOPLE[name].matter!;
      for (const which of [0, 1] as const) {
        const { opened, memory } = dropBy(name, which, 24);
        const whole = [...before, asks, advice[which].answer, ...advice[which].after];
        expect(opened.filter((line) => whole.includes(line)), name).toEqual(whole);
        expect(opened.some((line) => [...advice[1 - which].after, advice[1 - which].answer].includes(line)), name).toBe(false);
        expect(memory.matter, name).toEqual({ told: MATTER_STEPS, advice: which });
      }
    }
  });

  it("never come up at a first meeting, two days running, or twice in one day", () => {
    const { opened } = dropBy("gus", 0, 4);
    expect(PEOPLE.gus.hello.first.map(text)).toContain(opened[0]);
    expect(opened[2]).toBe(PEOPLE.gus.matter!.before[0]);
    expect(opened[3]).not.toBe(PEOPLE.gus.matter!.before[1]);
    const memory = { ...FRESH_MEMORY, talks: 4, lastDay: 100 };
    expect(PEOPLE.gus.hello.again.map(text)).toContain(talk("gus", memory, 100).open().line);
  });

  it("ask again another day when the farmer leaves without answering", () => {
    const memory = { ...FRESH_MEMORY, talks: 6, lastDay: 100, matter: { told: 2, advice: null } };
    const asked = talk("hank", memory, 101);
    expect(asked.open()).toMatchObject({ line: PEOPLE.hank.matter!.asks, replies: ["advise", "advise-second", "bye"] });
    expect(asked.label("advise-second")).toBe("Leave the gate open");
    asked.ask("bye");
    const later = afterTalk(afterTalk(memory, asked.said, 101, asked.matter), [], 102);
    expect(talk("hank", later, 103).open().line).toBe(PEOPLE.hank.matter!.asks);
  });

  it("stay in what they talk about afterwards, by the advice they took", () => {
    const says = (name: string, advice: 0 | 1) => {
      const memory = { ...FRESH_MEMORY, talks: 31, lastDay: 99, matter: { told: MATTER_STEPS, advice } };
      const c = talk(name, memory, 100);
      c.open();
      for (let turn = c.ask("general"); !turn.done; turn = c.ask("general"));
      return c.said;
    };
    for (const name of TELLERS) {
      const [first, second] = PEOPLE[name].matter!.advice;
      expect(says(name, 0), name).toContain(first.since);
      expect(says(name, 0), name).not.toContain(second.since);
      expect(says(name, 1), name).toContain(second.since);
    }
  });

  it("are not contradicted by what they say every day", () => {
    const greets = (name: string, told: number, advice: 0 | 1) =>
      Array.from({ length: 40 }, (_, seed) => talk(name, { ...FRESH_MEMORY, talks: 9, lastDay: 99, matter: { told, advice } }, 100, seed + 1).open().line).join(" | ");
    expect(greets("hugo", MATTER_STEPS, 1)).toMatch(/wobble/);
    expect(greets("hugo", MATTER_STEPS, 0)).not.toMatch(/wobble/);
    expect(greets("hank", MATTER_STEPS, 0)).not.toMatch(/pig loose/);
  });

  it("fit on the card and on its buttons", () => {
    for (const name of TELLERS) {
      const { before, asks, advice } = PEOPLE[name].matter!;
      for (const line of [...before, asks, ...advice.flatMap((a) => [a.answer, ...a.after, a.since])]) expect(line.length, line).toBeLessThanOrEqual(135);
      for (const { label } of advice) expect(label.length, label).toBeLessThanOrEqual(24);
    }
  });
});

describe("a regular", () => {
  it("is greeted as one after many visits, and missed after a real day away", () => {
    for (const name of TELLERS) {
      const known = PEOPLE[name].known!;
      const greets = (talks: number, lastDay: number) => Array.from({ length: 30 }, (_, seed) => talk(name, { ...FRESH_MEMORY, talks, lastDay }, 200, seed + 1).open().line);
      const asKnown = (line: string) => known.hello.some((said) => line.startsWith(text(said)));
      expect(greets(9, 199).some(asKnown), name).toBe(false);
      expect(greets(21, 199).some(asKnown), name).toBe(true);
      expect(greets(21, 199).every(asKnown), name).toBe(false);
      // On an even visit too, when news of their own was due.
      expect(new Set([...greets(21, 100), ...greets(20, 100)]), name).toEqual(new Set([known.home]));
    }
  });
});

describe("the town talking about it", () => {
  const said = (matters: TalkContext["matters"]) => {
    const c = context(FRESH_MEMORY, 100, matters);
    return new Set(Object.values(PEOPLE).flatMap((who) => who.general.filter((line) => typeof line === "string" || !line.when || line.when(c)).map(text)));
  };
  const everyday = said({});
  const gossip = (name: string, told: number, advice: 0 | 1 | null) =>
    [...said({ [name]: { matter: { told, advice } } })].filter((line) => !everyday.has(line));

  it("waits until the farmer has heard it from the person themselves", () => {
    for (const name of TELLERS) for (const told of [0, 1, 2, 3]) expect(gossip(name, told, told > 2 ? 0 : null), name).toEqual([]);
    expect(gossip("felix", 4, 0)).toEqual(["Felix led me all the way to the bridge. Don't tell him how hard I had to run."]);
  });

  it("follows the advice that was taken", () => {
    for (const name of ["felix", "hugo", "hank", "cora", "winnie", "sam"]) {
      const [first, second] = [gossip(name, MATTER_STEPS, 0), gossip(name, MATTER_STEPS, 1)];
      expect([first.length, second.length], name).toEqual([1, 1]);
      expect(first, name).not.toEqual(second);
    }
  });
});
