import { describe, expect, it, vi } from "vitest";
import { FRESH_REVIVAL } from "../revival";
import { mulberry32 } from "@/lib/seeded-random";
import { Conversation } from "./conversation";
import { afterTalk, FRESH_MEMORY, recall, remember } from "./memory";
import { PEOPLE } from "./people";
import type { Line, TalkContext, Topic } from "./types";

const ctx = (over: Partial<TalkContext> = {}): TalkContext => ({
  hour: 10,
  day: 5,
  rainy: false,
  revival: FRESH_REVIVAL,
  fitness: 0,
  community: { shelter: 0, grocery: 0 },
  holding: {},
  points: 0,
  giftedToday: false,
  wanted: 0,
  talks: 0,
  lastDay: null,
  ...over,
});
const convo = (name: string, over: Partial<TalkContext> = {}, seen: string[] = [], seed = 1) =>
  new Conversation(PEOPLE[name], ctx(over), seen, mulberry32(seed));
const text = (line: Line) => (typeof line === "string" ? line : line.say);

describe("what people say about the repairs", () => {
  const NEEDS_DOING = {
    shelter: /shelter can start|enough meals came in|deliveries are in/i,
    grocery: /not there yet|repairs are open|get the market fixed|once the market's repaired|just needs fixing up|the market fixes up/i,
    gym: /old gym|gym is waiting|when it opens/i,
  } as const;
  const said = (over: Partial<TalkContext>) =>
    Object.values(PEOPLE).flatMap((who) =>
      [...who.general, ...who.needs, ...who.story]
        .filter((line) => typeof line === "string" || !line.when || line.when(ctx(over)))
        .map(text),
    );

  it("stops asking for a repair once it is done", () => {
    const community = { shelter: 999, grocery: 999 };
    for (const id of ["shelter", "grocery", "gym"] as const) {
      const done = { ...FRESH_REVIVAL, shelter: 1, [id]: 1 };
      expect(said({ revival: done, community }).filter((line) => NEEDS_DOING[id].test(line)), id).toEqual([]);
    }
  });

  it("never says both that more is needed and that enough has come in", () => {
    const [short, stocked] = [0, 999].map((n) => said({ community: { shelter: n, grocery: n } }));
    expect(short.filter((line) => /not there yet/.test(line))).toHaveLength(1);
    expect(short.filter((line) => /repairs are open|enough meals came in|deliveries are in/i.test(line))).toEqual([]);
    expect(stocked.filter((line) => /not there yet/.test(line))).toEqual([]);
    expect(stocked.filter((line) => /repairs are open|enough meals came in|deliveries are in/i.test(line))).toHaveLength(3);
  });

  it("always has something to say", () => {
    for (const [name, who] of Object.entries(PEOPLE)) {
      expect(who.needs.some((line) => typeof line === "string"), name).toBe(true);
    }
  });
});

describe("a conversation", () => {
  it("meets for the first time, then regularly, then again the same day, then after a while away", () => {
    const first = convo("quinn", { talks: 0 }).open().line;
    expect(PEOPLE.quinn.hello.first.map(text).some((l) => first.startsWith(l))).toBe(true);
    const regular = convo("quinn", { talks: 3, lastDay: 4 }).open().line;
    expect(PEOPLE.quinn.hello.regular.map(text).some((l) => regular.startsWith(l))).toBe(true);
    const again = convo("quinn", { talks: 3, lastDay: 5, day: 5 }).open().line;
    expect(PEOPLE.quinn.hello.again.map(text).some((l) => again.startsWith(l))).toBe(true);
    const away = convo("quinn", { talks: 3, lastDay: 1, day: 5 }).open().line;
    expect(PEOPLE.quinn.hello.away.map(text).some((l) => away.startsWith(l))).toBe(true);
  });

  it("brings up what he is carrying, and only when he is carrying it", () => {
    const empty = Array.from({ length: 12 }, (_, s) => convo("jonah", { talks: 2 }, [], s + 1).open().line).join(" ");
    expect(empty).not.toMatch(/corn|fish fry/i);
    const loaded = Array.from({ length: 12 }, (_, s) => convo("jonah", { talks: 2, holding: { corn: 3, fish_fry: 2 } }, [], s + 1).open().line).join(" ");
    expect(loaded).toMatch(/corn|fish fry/i);
  });

  it("holds back deeper story until the farmer has come by enough times", () => {
    const story = (talks: number) => PEOPLE.ada.story.filter((l) => typeof l === "string" || (l.minTalks ?? 0) <= talks).length;
    expect(story(0)).toBeLessThan(story(9));
    const deep = PEOPLE.ada.story.filter((l): l is Exclude<Line, string> => typeof l !== "string").map((l) => l.say);
    for (let seed = 1; seed <= 20; seed++) {
      const c = convo("ada", { talks: 0 }, [], seed);
      c.open();
      expect(deep).not.toContain(c.ask("story").line);
    }
  });

  it("never offers more than two topics plus goodbye, and a gift only when he carries something they like", () => {
    const withGift = convo("elsie", { talks: 2, wanted: 2 });
    const turn = withGift.open();
    expect(turn.replies.length).toBeLessThanOrEqual(3);
    expect(turn.replies).toContain("gift");
    expect(turn.replies[turn.replies.length - 1]).toBe("bye");
    expect(convo("elsie", { talks: 2, wanted: 0 }).open().replies).not.toContain("gift");
    expect(convo("elsie", { talks: 2, wanted: 2, giftedToday: true }).open().replies).not.toContain("gift");
  });

  it("answers each topic from its own bucket, never repeats itself, and ends on their own goodbye", () => {
    const c = convo("vince", { talks: 3 }, [], 7);
    c.open();
    const said = new Set<string>();
    for (const topic of ["general", "needs", "story", "town"] as Topic[]) {
      const turn = c.ask(topic);
      expect(turn.line.length, topic).toBeGreaterThan(3);
      expect(said.has(turn.line), turn.line).toBe(false);
      said.add(turn.line);
    }
    const end = c.ask("bye");
    expect(end.done).toBe(true);
    expect(PEOPLE.vince.bye.map(text)).toContain(end.line);
  });
});

describe("edge cases", () => {
  it("wraps up with their own goodbye instead of a blank card when there is nothing left to say", () => {
    const c = convo("quinn", { talks: 5 });
    c.open();
    let turn = c.ask("general");
    for (let i = 0; i < 80 && !turn.done; i++) turn = c.ask("general");
    expect(turn.done).toBe(true);
    expect(turn.line.length).toBeGreaterThan(3);
  });
});

describe("what they remember", () => {
  it("keeps memory separate by save", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
    });
    try {
      remember("1:first", "Ray", { talks: 3, lastDay: 4, seen: ["old line"] });
      expect(recall("2:second", "Ray", 5)).toEqual(FRESH_MEMORY);
      remember("2:second", "Ray", afterTalk(FRESH_MEMORY, ["new line"], 1));
      expect(recall("1:first", "Ray", 5).seen).toEqual(["old line"]);
      expect(recall("2:second", "Ray", 1).seen).toEqual(["new line"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("counts a day once however many times they talk", () => {
    let memory = afterTalk(FRESH_MEMORY, ["a"], 5);
    for (let i = 0; i < 8; i++) memory = afterTalk(memory, [`b${i}`], 5);
    expect(memory.talks).toBe(1);
    expect(afterTalk(memory, ["c"], 6).talks).toBe(2);
  });

  it("counts the visit, notes the day and keeps what was said, newest last, without growing forever", () => {
    let memory = FRESH_MEMORY;
    for (let day = 1; day <= 30; day++) memory = afterTalk(memory, [`a${day}`, `b${day}`, `c${day}`], day);
    expect(memory.talks).toBe(30);
    expect(memory.lastDay).toBe(30);
    expect(memory.seen.length).toBeLessThanOrEqual(40);
    expect(memory.seen[memory.seen.length - 1]).toBe("c30");
  });
});

