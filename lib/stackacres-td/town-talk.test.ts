import { describe, expect, it } from "vitest";
import { NPC_ROUTINES, NPC_STATIONS } from "./npc-schedules";
import { seededRandom } from "./npc-routine";
import { TownTalk, periodOf, type Moment } from "./town-talk";

const TOWN = ["cora", "hank", "iris", "gus", "mabel", "priya", "lena", "tomas", "sam", "felix", "ned", "olive", "hugo", "winnie", "tilly"];

const moment = (over: Partial<Moment> = {}): Moment => ({ hour: 10, day: 3, nearby: [], farmerNear: false, metToday: 0, ...over });
const talk = (seed = 1) => new TownTalk(seededRandom(seed));
const words = (chat: { lines: { text: string }[] } | null) => (chat ? chat.lines.map((l) => l.text).join(" | ") : "");

describe("town talk", () => {
  it("is silent at night", () => {
    const t = talk();
    expect(t.chat("mabel", "lena", moment({ hour: 2 }))).toBeNull();
    expect(t.greeting("mabel", "lena", moment({ hour: 23 }))).toEqual([]);
    expect(t.toFarmer("cora", moment({ hour: 3 }))).toBeNull();
  });

  it("splits the day into periods", () => {
    expect([5, 8, 12, 15, 19, 23].map(periodOf)).toEqual(["dawn", "morning", "midday", "afternoon", "evening", "night"]);
  });

  it("plays out the same from the same seed", () => {
    const run = (seed: number) => {
      const t = talk(seed);
      return Array.from({ length: 6 }, () => words(t.chat("mabel", "lena", moment({ place: "stalls" }))));
    };
    expect(run(4)).toEqual(run(4));
    expect(run(4)).not.toEqual(run(5));
  });

  it("makes every chat two to five lines from the two people, in order", () => {
    const t = talk(9);
    for (let i = 0; i < 300; i++) {
      const a = TOWN[i % TOWN.length];
      const b = TOWN[(i * 7 + 3) % TOWN.length];
      if (a === b) continue;
      const chat = t.chat(a, b, moment({ hour: 5 + (i % 17), place: ["stalls", "bakery", "bench", "quay", "inn", undefined][i % 6], farmerNear: i % 4 === 0, nearby: i % 3 === 0 ? [{ name: "ned", doing: "walk" }] : [] }));
      if (!chat) continue;
      expect(chat.lines.length).toBeGreaterThanOrEqual(2);
      expect(chat.lines.length).toBeLessThanOrEqual(5);
      for (const line of chat.lines) expect([a, b]).toContain(line.who);
      expect(chat.lines.map((l) => l.at)).toEqual([...chat.lines.map((l) => l.at)].sort((x, y) => x - y));
      expect(chat.duration).toBeGreaterThan(chat.lines[chat.lines.length - 1].at);
    }
  });

  it("keeps every line short, plain and clean", () => {
    const t = talk(2);
    for (let i = 0; i < 600; i++) {
      const a = TOWN[i % TOWN.length];
      const b = TOWN[(i + 1 + (i % 13)) % TOWN.length];
      if (a === b) continue;
      const m = moment({ hour: 5 + (i % 17), day: i % 14, place: ["stalls", "cross", "well", "mill", "quay", "church", "tailor", undefined][i % 8], farmerNear: i % 5 === 0, nearby: [{ name: TOWN[(i + 5) % TOWN.length], doing: ["walk", "water", "idle", "harvest"][i % 4], place: "bakery" }] });
      const texts = [...(t.chat(a, b, m)?.lines.map((l) => l.text) ?? []), ...t.greeting(a, b, m).map((l) => l.text), t.toFarmer(a, m) ?? ""];
      for (const text of texts.filter(Boolean)) {
        expect(text.length, text).toBeLessThanOrEqual(90);
        expect(text, text).not.toMatch(/\{|\}|undefined|—|–/);
        expect(text, text).toMatch(/[.!?…]$/);
      }
    }
  });

  it("does not repeat itself: a busy day of chats between the same two keeps turning up fresh lines", () => {
    const t = talk(6);
    const seen = new Set<string>();
    let total = 0;
    // A pair who keep meeting at the same stall might talk twenty times in a game day.
    for (let i = 0; i < 20; i++) {
      const chat = t.chat("mabel", "lena", moment({ hour: 9 + (i % 8), place: "stalls", day: 1 }));
      for (const line of chat?.lines ?? []) {
        seen.add(line.text);
        total++;
      }
    }
    expect(seen.size).toBeGreaterThan(total * 0.7);
  });

  it("never has one person say the same line twice in a row", () => {
    const t = talk(11);
    const last = new Map<string, string>();
    for (let i = 0; i < 300; i++) {
      const chat = t.chat("sam", "hank", moment({ hour: 12, place: "inn" }));
      for (const line of chat?.lines ?? []) {
        expect(line.text).not.toBe(last.get(line.who));
        last.set(line.who, line.text);
      }
    }
  });

  it("talks about where they are standing", () => {
    const sets = new Map<string, Set<string>>();
    for (const place of ["bakery", "quay", "church"]) {
      const t = talk(3);
      sets.set(place, new Set(Array.from({ length: 80 }, () => words(t.chat("lena", "olive", moment({ place })))).join(" ").split(/[ |]+/)));
    }
    expect(sets.get("bakery")!.has("ovens") || sets.get("bakery")!.has("crust") || sets.get("bakery")!.has("loaf")).toBe(true);
    expect(sets.get("quay")!.has("river's") || sets.get("quay")!.has("gulls") || sets.get("quay")!.has("quay")).toBe(true);
    expect(sets.get("church")!.has("tower") || sets.get("church")!.has("bells") || sets.get("church")!.has("Peaceful")).toBe(true);
  });

  it("brings up the farmer only when the farmer is near, and market day only on market day", () => {
    const farmer = (near: boolean) => {
      const t = talk(8);
      return Array.from({ length: 150 }, () => words(t.chat("mabel", "hugo", moment({ farmerNear: near, day: 2 })))).join(" ");
    };
    expect(farmer(true)).toMatch(/farmer/);
    expect(farmer(false)).not.toMatch(/new farmer|Homestead/);
    const day = (d: number) => {
      const t = talk(8);
      return Array.from({ length: 150 }, () => words(t.chat("mabel", "hugo", moment({ day: d })))).join(" ");
    };
    expect(day(6)).toMatch(/[Mm]arket day/);
    expect(day(3)).not.toMatch(/[Mm]arket day/);
  });

  it("keeps a person's name capitalised however the line is dressed", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const t = talk(seed);
      for (let i = 0; i < 80; i++) {
        const chat = t.chat("lena", "olive", moment({ nearby: [{ name: "hank", doing: "walk" }, { name: "ned", doing: "water" }] }));
        for (const line of chat?.lines ?? []) expect(line.text, line.text).not.toMatch(/\b(hank|ned)\b/);
      }
    }
  });

  it("gossips about someone nearby by name", () => {
    const t = talk(5);
    const all = Array.from({ length: 120 }, () => words(t.chat("lena", "olive", moment({ nearby: [{ name: "ned", doing: "walk" }] })))).join(" ");
    expect(all).toMatch(/Ned/);
  });

  it("greets differently the second time two people meet in a day", () => {
    const t = talk(7);
    const first = Array.from({ length: 40 }, () => t.greeting("lena", "olive", moment({ metToday: 0 })).map((l) => l.text).join(" ")).join(" ");
    const again = Array.from({ length: 40 }, () => t.greeting("lena", "olive", moment({ metToday: 1 })).map((l) => l.text).join(" ")).join(" ");
    expect(first).not.toMatch(/Back again|twice in one day|keep running/);
    expect(again).toMatch(/Back again|Twice in one day|keep running/);
  });

  it("counts who has met whom, and starts over on a new day", () => {
    const t = talk();
    t.setDay(1);
    t.noteMet("a", "b");
    t.noteMet("b", "a");
    expect(t.metTimes("a", "b")).toBe(2);
    t.setDay(2);
    expect(t.metTimes("a", "b")).toBe(0);
  });

  it("gives each person their own way of saying things", () => {
    const sample = (name: string) => {
      const t = talk(12);
      return Array.from({ length: 80 }, () => t.toFarmer(name, moment()) ?? "").join(" ");
    };
    // A seed seller offers seed, a cattle buyer buys stock, and a passer-by only says hello.
    expect(sample("cora")).toMatch(/seed|[Ww]heat/);
    expect(sample("hank")).toMatch(/stock|pigs|steers|Pigs/);
    expect(sample("mabel")).not.toMatch(/seed|stock/);
  });

  it("covers every resident, so nobody falls back to a stranger's voice", () => {
    const t = talk(1);
    for (const name of TOWN) {
      expect(NPC_ROUTINES[name], name).toBeDefined();
      expect(t.toFarmer(name, moment()), name).not.toBeNull();
    }
  });

  it("has something to say about the places the residents' days actually take them", () => {
    // Stations whose tail isn't a place worth remarking on: people at home, at lunch, at a counter or porch.
    const quiet = new Set(["home", "lunch", "rest", "counter", "porch", "berries", "hens", "greenhouse", "stall"]);
    const t = talk(1);
    const tails = new Set(Object.keys(NPC_STATIONS).map((key) => key.split("-").slice(1).join("-")));
    for (const tail of tails) {
      if (quiet.has(tail)) continue;
      const sawWords = Array.from({ length: 60 }, () => words(t.chat("mabel", "lena", moment({ place: tail })))).join(" ");
      // A place with its own talk shows up as a different vocabulary from the plain-period fallback.
      const plain = Array.from({ length: 60 }, () => words(t.chat("mabel", "lena", moment({ place: undefined })))).join(" ");
      expect(sawWords, tail).not.toBe(plain);
    }
  });
});

describe("answering the farmer", () => {
  it("says nothing at night", () => {
    expect(talk().answer("mabel", "chat", moment({ hour: 2 }))).toBeNull();
    expect(talk().answer("mabel", "news", moment({ hour: 23 }))).toBeNull();
  });

  it("goes a little deeper each time he chats, then says goodbye", () => {
    const t = talk(3);
    const first = t.answer("mabel", "chat", moment({ place: "stalls" }));
    const second = t.answer("mabel", "chat", moment());
    const third = t.answer("mabel", "chat", moment());
    const fourth = t.answer("mabel", "chat", moment());
    expect([first?.done, second?.done, third?.done, fourth?.done]).toEqual([false, false, true, true]);
    expect(third?.text).toContain("stalls");
    expect(new Set([first?.text, second?.text, third?.text, fourth?.text]).size).toBe(4);
  });

  it("never uses the old stock filler for anyone", () => {
    for (const name of TOWN) {
      const t = talk(9);
      const said = Array.from({ length: 4 }, () => t.answer(name, "chat", moment())?.text ?? "").join(" ");
      expect(said, name).not.toMatch(/Mustn't grumble|Never a dull moment|Can't complain, can I/);
    }
  });

  it("starts the count again each day", () => {
    const t = talk(3);
    for (let i = 0; i < 3; i++) t.answer("lena", "chat", moment());
    t.setDay(4);
    expect(t.answer("lena", "chat", moment())?.done).toBe(false);
  });

  it("tells him who is about and what they are doing", () => {
    const t = talk(5);
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      t.setDay(i);
      const line = t.answer("sam", "news", moment({ nearby: [{ name: "ned", doing: "walk" }] }));
      if (line) seen.add(line.text);
    }
    expect([...seen].some((text) => text.includes("Ned"))).toBe(true);
  });

  it("has something to say even with nobody about", () => {
    const t = talk(2);
    for (const name of TOWN) expect(t.answer(name, "news", moment())?.text.length).toBeGreaterThan(3);
  });
});

describe("when the supply bus left short", () => {
  it("has the town grumbling about it when asked for news", () => {
    const talk = new TownTalk(() => 0.5);
    const moment = { hour: 12, day: 3, nearby: [], farmerNear: true, metToday: 0, shelvesBare: true };
    const text = talk.answer("gus", "news", moment)?.text ?? "";
    expect(text).toMatch(/bus|shelves/i);
  });
});
