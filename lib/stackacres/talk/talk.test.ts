import { describe, expect, it, vi } from "vitest";
import { FRESH_REVIVAL } from "../revival";
import { seededRandom } from "../../stackacres-td/npc-routine";
import { Conversation } from "./conversation";
import { TOWN_NEWS } from "./town";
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
  new Conversation(PEOPLE[name], ctx(over), seen, seededRandom(seed));
const text = (line: Line) => (typeof line === "string" ? line : line.say);

describe("the written people", () => {
  const names = Object.keys(PEOPLE);
  it("gives every townsperson their own lines, with every bucket filled", () => {
    expect(names).toHaveLength(29);
    for (const name of names) {
      const p = PEOPLE[name];
      for (const kind of ["first", "regular", "again", "away"] as const) expect(p.hello[kind].length, `${name} hello ${kind}`).toBeGreaterThan(0);
      for (const bucket of ["general", "needs", "story", "gift", "bye"] as const) expect(p[bucket].length, `${name} ${bucket}`).toBeGreaterThan(1);
      // Something they can always say, whatever the moment.
      expect(p.general.some((l) => typeof l === "string"), name).toBe(true);
      expect(p.needs.some((l) => typeof l === "string"), name).toBe(true);
      expect(p.story.some((l) => typeof l === "string"), name).toBe(true);
    }
  });

  it("has no em dashes and no beer, and no one shares a line with anyone else", () => {
    const seen = new Map<string, string>();
    for (const name of names) {
      const p = PEOPLE[name];
      const all = [...p.hello.first, ...p.hello.regular, ...p.hello.again, ...p.hello.away, ...p.general, ...p.needs, ...p.story, ...p.gift, ...p.bye].map(text);
      for (const line of all) {
        expect(line, `${name}: ${line}`).not.toMatch(/—|–|\bbeer\b|six-pack|a good pipe|barkeep|\bpub\b|\bale\b/i);
        const owner = seen.get(line);
        if (owner && owner !== name) throw new Error(`"${line}" is said by both ${owner} and ${name}`);
        seen.set(line, name);
      }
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

  it("reacts to how far the town has come, not to what has not happened", () => {
    const needs = (c: Partial<TalkContext>) => PEOPLE.quinn.needs.filter((l) => typeof l === "string" || !l.when || l.when(ctx(c))).map(text);
    expect(needs({})).not.toContain(expect.stringMatching(/hit twenty/));
    expect(needs({ community: { shelter: 0, grocery: 20 } }).some((l) => l.includes("hit twenty deliveries"))).toBe(true);
    expect(needs({ revival: { ...FRESH_REVIVAL, grocery: 1 } }).some((l) => l.includes("Shelves look great"))).toBe(true);
    expect(needs({}).some((l) => l.includes("Shelves look great"))).toBe(false);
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

  it("uses a line he has not heard lately before one he has", () => {
    const all = PEOPLE.dev.general.map(text);
    const seen = all.slice(0, all.length - 1);
    const fresh = all[all.length - 1];
    for (let seed = 1; seed <= 10; seed++) {
      const c = convo("dev", { talks: 2 }, seen, seed);
      c.open();
      expect(c.ask("general").line).toBe(fresh);
    }
  });

  it("uses a person's own wording for what the farmer says", () => {
    expect(convo("ada").label("general")).toBe("You alright?");
    expect(convo("rhea").label("needs")).toBe("Need anything?");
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

  it("says the Supply Truck is due only while it is due or here", () => {
    const news = (hour: number, day: number) =>
      TOWN_NEWS.filter((l) => typeof l !== "string" && l.when?.(ctx({ hour, day }))).map(text).some((l) => l.includes("Supply Truck's due today"));
    expect(news(9, 3)).toBe(true);
    expect(news(20, 3)).toBe(false);
    expect(news(9, 4)).toBe(false);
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

describe("Kito as the gym's trainer", () => {
  const trainerLines = (over: Partial<TalkContext>) =>
    PEOPLE.kiko.general.flatMap((line) => (typeof line === "string" || !line.when || line.when(ctx(over)) ? (typeof line === "string" ? [] : [line.say]) : []));

  it("says nothing about the bag while the gym is still boarded up", () => {
    expect(trainerLines({})).toEqual([]);
  });

  it("sends a new farmer to the bag once the gym is open", () => {
    expect(trainerLines({ revival: { ...FRESH_REVIVAL, gym: 1 } }).join(" ")).toMatch(/bag/);
  });

  it("points a farmer who has outgrown the bag at the next repair, then at the treadmill", () => {
    expect(trainerLines({ revival: { ...FRESH_REVIVAL, gym: 1 }, fitness: 3 }).join(" ")).toMatch(/next repair/);
    expect(trainerLines({ revival: { ...FRESH_REVIVAL, gym: 2 }, fitness: 3 }).join(" ")).toMatch(/treadmill is running/);
  });

  it("only says training has paid off once the farmer's energy cost really has dropped", () => {
    expect(trainerLines({ fitness: 2 }).join(" ")).not.toMatch(/pays you back/);
    expect(trainerLines({ fitness: 3 }).join(" ")).toMatch(/Casting a line/);
    expect(trainerLines({ fitness: 6 }).join(" ")).toMatch(/does not tire you/);
  });
});
