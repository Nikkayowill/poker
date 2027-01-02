import { describe, expect, it, vi } from "vitest";
import { FRESH_REVIVAL, NEVER_REPAIRED } from "../revival";
import { CITY_HOMES } from "../housing";
import { mulberry32 } from "@/lib/seeded-random";
import { Conversation } from "./conversation";
import { afterTalk, FRESH_MEMORY, lineKey, recall, remember } from "./memory";
import { CLOSE_FROM, FRIEND_FROM, LONG_AWAY_DAYS } from "../closeness";
import { FRIENDSHIP_NPCS, NPC_GIFT_CATALOGUE, type NpcId } from "../friendship";
import type { MachineItemId } from "../machine-items";
import { NPC_ROUTINES } from "@/lib/stackacres-td/npc-schedules";
import { alreadyGifted, pleasedToSee, thanksFor } from "./gifts";
import { farmFills, farmKnown, UNKNOWN_FARM } from "./farm-known";
import { animalNameFor } from "../barn";
import { giftWords } from "./gift-words";
import { NOTHING_YET } from "./matter";
import { PEOPLE } from "./people";
import { machineItemNoun } from "../machine-items";
import { SCENES } from "./scenes";
import { TOWN_NEWS } from "./town";
import { bookPages } from "./town-book";
import type { Line, TalkContext, Topic } from "./types";

const ctx = (over: Partial<TalkContext> = {}): TalkContext => ({
  hour: 10,
  day: 5,
  rainy: false,
  revival: FRESH_REVIVAL,
  repaired: NEVER_REPAIRED,
  landlord: false,
  farm: UNKNOWN_FARM,
  sold: null,
  homes: 0,
  friends: 0,
  visiting: false,
  fitness: 0,
  community: { shelter: 0, grocery: 0 },
  holding: {},
  owns: { market: false, restaurant: false, bakery: false },
  points: 0,
  giftedToday: false,
  wanted: 0,
  loved: null,
  firstGift: null,
  chapter: null,
  stories: {},
  talks: 0,
  lastDay: null,
  matter: NOTHING_YET,
  matters: {},
  ...over,
});
const convo = (name: string, over: Partial<TalkContext> = {}, seen: string[] = [], seed = 1) =>
  new Conversation(PEOPLE[name], ctx(over), seen, mulberry32(seed));
const text = (line: Line) => (typeof line === "string" ? line : line.say);

describe("what people say about a sale", () => {
  const ask = (name: string, sold: TalkContext["sold"], day: number) => {
    const heard = new Set<string>();
    for (let seed = 1; seed < 30; seed++) {
      const talk = convo(name, { sold, day, talks: 3, lastDay: day - 1 }, [], seed);
      talk.open();
      heard.add(talk.ask("general").line);
    }
    return [...heard].join(" | ");
  };

  it("names what was sold, that day and the next, and only things they would have an interest in", () => {
    const line = "Your carrots went up on the shelf and came straight back down.";
    expect(ask("iris", { item: "carrot", day: 5 }, 5.4)).toContain(line);
    expect(ask("iris", { item: "carrot", day: 5 }, 6.9)).toContain(line);
    expect(ask("iris", { item: "carrot", day: 5 }, 7)).not.toContain("came straight back down");
    expect(ask("iris", { item: "wood", day: 5 }, 5)).not.toContain("came straight back down");
    expect(ask("iris", null, 5)).not.toContain("came straight back down");
    expect(ask("gus", { item: "wheat", day: 5 }, 5)).toContain("Tested your wheat.");
  });

  it("reads as a sentence whatever was sold", () => {
    for (const item of ["spinach", "tomato", "eggs", "biscuits", "bread", "wool"] as const) {
      const said = Object.keys(PEOPLE).map((name) => ask(name, { item, day: 5 }, 5)).join(" | ");
      expect(said, item).toContain(machineItemNoun(item, 2).toLowerCase());
      expect(said).not.toMatch(/[{}]/);
    }
  });
});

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

  it("has someone notice every stage of every repair, the last as much as the first", () => {
    const heardAt = (revival: TalkContext["revival"]) => new Set([...said({ revival }), ...TOWN_NEWS.filter((line) => typeof line === "string" || !line.when || line.when(ctx({ revival }))).map(text)]);
    for (const id of ["shelter", "grocery", "gym", "safety"] as const) {
      for (const stage of [1, 2, 3]) {
        const before = heardAt({ ...FRESH_REVIVAL, [id]: stage - 1 });
        const fresh = [...heardAt({ ...FRESH_REVIVAL, [id]: stage })].filter((line) => !before.has(line));
        expect(fresh.length, `${id} stage ${stage}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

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

describe("friendship", () => {
  const opens = (name: string, over: Partial<TalkContext>) => Array.from({ length: 30 }, (_, s) => convo(name, over, [], s + 1).open().line);
  const startsWithOneOf = (line: string, bucket: readonly Line[]) => bucket.map(text).some((said) => line.startsWith(said));

  it("never introduces them to someone who has already had gifts from the farmer, even on a new phone", () => {
    for (const npc of FRIENDSHIP_NPCS) {
      const first = PEOPLE[npc].hello.first;
      for (const points of [1, 9, 80]) {
        expect(opens(npc, { talks: 0, lastDay: null, points }).filter((line) => startsWithOneOf(line, first)), npc).toEqual([]);
      }
      expect(opens(npc, { talks: 0, points: 0 }).every((line) => startsWithOneOf(line, first)), npc).toBe(true);
    }
  });

  it("greets a friend as one, and nobody else", () => {
    for (const npc of FRIENDSHIP_NPCS) {
      const { friend } = PEOPLE[npc];
      const met = { talks: 3, lastDay: 4 };
      expect(opens(npc, { ...met, points: 8 }).some((line) => startsWithOneOf(line, [...friend!.hello, ...friend!.close])), npc).toBe(false);
      expect(opens(npc, { ...met, points: 9 }).some((line) => startsWithOneOf(line, friend!.hello)), npc).toBe(true);
      expect(opens(npc, { ...met, points: 9 }).some((line) => startsWithOneOf(line, friend!.close)), npc).toBe(false);
      expect(opens(npc, { ...met, points: 24 }).some((line) => startsWithOneOf(line, friend!.close)), npc).toBe(true);
      expect(opens(npc, { talks: 3, lastDay: 1, day: 200, points: 9 }).every((line) => startsWithOneOf(line, friend!.home)), npc).toBe(true);
    }
  });

  it("recognises friends after a few days away, before the long absence welcome", () => {
    for (const npc of FRIENDSHIP_NPCS) {
      const friend = PEOPLE[npc].friend!;
      for (const away of [4, LONG_AWAY_DAYS - 1]) {
        const met = { talks: 8, lastDay: 1, day: 1 + away };
        const friends = opens(npc, { ...met, points: FRIEND_FROM });
        expect(friends.every((line) => startsWithOneOf(line, friend.hello)), npc).toBe(true);
        const close = opens(npc, { ...met, points: CLOSE_FROM });
        expect(close.every((line) => startsWithOneOf(line, [...friend.hello, ...friend.close])), npc).toBe(true);
        expect(close.some((line) => startsWithOneOf(line, friend.close)), npc).toBe(true);
      }
    }
  });

  it("does not repeat a greeting two days running", () => {
    for (const [name, who] of Object.entries(PEOPLE)) {
      let memory = FRESH_MEMORY;
      let before = "";
      const count = who.hello.regular.length;
      expect(count, name).toBeGreaterThan(2);
      for (let day = 1; day <= 12; day++) {
        const c = new Conversation(who, ctx({ day, points: 30, talks: memory.talks, lastDay: memory.lastDay }), memory.seen, mulberry32(day));
        const said = c.open().line;
        expect(said, `${name} on day ${day}`).not.toBe(before);
        before = said;
        memory = afterTalk(memory, c.said, day);
      }
    }
  });

  it("answers a gift in the giver's hearing: by how much they like it, never the same twice running", () => {
    for (const npc of FRIENDSHIP_NPCS) {
      const likes = NPC_GIFT_CATALOGUE[npc].preferences;
      const loved = (Object.keys(likes) as MachineItemId[]).filter((item) => likes[item] === "loved");
      expect(thanksFor(npc, loved[0], 3), npc).not.toBe(thanksFor(npc, loved[0], 6));
      const said = [thanksFor(npc, loved[0], 3), thanksFor(npc, "straw", 1), alreadyGifted(npc), pleasedToSee(npc, 0.99)];
      expect(said.every((line) => line.length > 5), npc).toBe(true);
      expect(new Set(said).size, npc).toBe(4);
    }
  });

  it("drops a true hint about a favourite when a gift misses", () => {
    const root = (item: MachineItemId) => item.split("_").pop()!.replace(/s$/, "");
    for (const npc of FRIENDSHIP_NPCS) {
      const likes = NPC_GIFT_CATALOGUE[npc].preferences;
      const loved = (Object.keys(likes) as MachineItemId[]).filter((item) => likes[item] === "loved");
      const line = PEOPLE[npc].thanks!.neutral[0].toLowerCase();
      expect(loved.some((item) => line.includes(root(item))), `${npc}: ${line}`).toBe(true);
    }
  });
});

describe("only what really happened", () => {
  const everything = (over: Partial<TalkContext>) =>
    Object.values(PEOPLE)
      .flatMap((who) => [...Object.values(who.hello).flat(), ...who.general, ...who.needs, ...who.story])
      .filter((line) => typeof line === "string" || !line.when || line.when(ctx({ talks: 99, ...over })))
      .map(text)
      .join(" | ");
  const DONE = /you did that|you're the reason|you keep this town fed|thanks to you|that's you, my friend|make my job easier|new shelter supports|keep the station running/i;

  it("thanks the farmer for nothing on a new farm", () => {
    expect(everything({})).not.toMatch(DONE);
    expect(everything({})).not.toMatch(/watered yours|kept your beds/i);
  });

  it("notices each repair, and each business, only once it is real", () => {
    const LINES = {
      shelter: /soup on\. That's how a town/, grocery: /whole row for local vegetables/, gym: /smells like feet/, safety: /slept sound since the station/i,
    } as const;
    for (const id of ["shelter", "grocery", "gym", "safety"] as const) {
      expect(everything({}), id).not.toMatch(LINES[id]);
      expect(everything({ revival: { ...FRESH_REVIVAL, [id]: 1 } }), id).toMatch(LINES[id]);
    }
    const none = { market: false, restaurant: false, bakery: false };
    expect(everything({ owns: none })).toMatch(/I bought this bakery/);
    expect(everything({ owns: none })).not.toMatch(/you're the boss|ovens are yours|have a restaurant now/);
    const all = everything({ owns: { market: true, restaurant: true, bakery: true } });
    expect(all).not.toMatch(/I bought this bakery/);
    for (const line of [/you're the boss/, /ovens are yours/, /have a restaurant now/]) expect(all).toMatch(line);
  });

  it("never says good evening before noon or good morning at night", () => {
    const hellos = (hour: number) =>
      Object.values(PEOPLE).flatMap((who) => who.hello.regular).filter((line) => typeof line === "string" || !line.when || line.when(ctx({ hour, rainy: true }))).map(text).join(" | ");
    expect(hellos(9)).not.toMatch(/\b(evening|afternoon|late one)\b/i);
    expect(hellos(14)).not.toMatch(/\b(evening|morning)\b/i);
    expect(hellos(23)).not.toMatch(/\b(mornin|afternoon|evening)/i);
  });
});

describe("directions", () => {
  it("never places anything by a building the player can move", () => {
    const all = [...TOWN_NEWS, ...Object.values(PEOPLE).flatMap((who) => [...who.general, ...who.needs, ...who.story])].map(text).join(" | ");
    expect(all).not.toMatch(/\b(by|beside|behind|between|near|next to) your (house and your )?(barn|workshop|coop)|ray's shop/i);
  });
});

describe("remembering a gift", () => {
  const loved = { item: "meat_pie", daysAgo: 1 } as const;

  it("brings it up on a later day, once, and again only for a new one", () => {
    const opened = (over: Partial<TalkContext>, seen: string[] = []) => convo("vince", { points: 3, talks: 2, lastDay: 4, ...over }, seen).open().line;
    const line = opened({ loved });
    expect(line).toBe("Still thinking about the hearty meat pie, kid. Best shift I ever worked.");
    expect(opened({ loved: { ...loved, daysAgo: 0 } })).not.toContain("meat pie, kid");
    expect(opened({ loved: { ...loved, daysAgo: 8 } })).not.toContain("meat pie, kid");
    expect(opened({ loved }, [line])).not.toBe(line);
    expect(opened({ loved: { item: "milk", daysAgo: 1 } }, [line])).toContain("the milk");
  });

  it("waits a week to look back on the first one", () => {
    const opened = (daysAgo: number) => convo("ray", { points: 3, talks: 2, lastDay: 4, firstGift: { item: "eggs", daysAgo } }).open().line;
    expect(opened(6)).not.toContain("First thing you ever brought me");
    expect(opened(7)).toContain("First thing you ever brought me");
    expect(opened(22)).not.toContain("First thing you ever brought me");
  });

  it("reads as a sentence for every gift anyone might love", () => {
    for (const npc of FRIENDSHIP_NPCS) {
      const { recalls } = PEOPLE[npc];
      expect(recalls?.loved, npc).toContain("{gift}");
      expect(recalls?.first, npc).toContain("{gift}");
      for (const item of Object.keys(NPC_GIFT_CATALOGUE[npc].preferences) as MachineItemId[]) expect(giftWords(item)).toMatch(/^the [a-z -]+$/);
    }
  });
});

describe("a chapter of someone's own story", () => {
  const scene = SCENES.elsie![0];
  const start = () => new Conversation(PEOPLE.elsie, ctx({ points: 9, talks: 3, chapter: 1 }), [], mulberry32(1), scene);

  it("opens with it and tells it to the end, answering what was picked", () => {
    const talk = start();
    const open = talk.open();
    expect([open.line, talk.label(open.replies[0])]).toEqual([scene.opens, "What's in the tin?"]);
    const first = talk.ask("scene");
    expect(first.replies.map((reply) => talk.label(reply))).toEqual(["It's perfect", "A little dry?"]);
    const second = talk.ask("scene-second");
    expect(second.line).toMatch(/^Good\. That is a useful thing to say\. I think/);
    expect(second.told).toBeUndefined();
    const last = talk.ask("scene");
    expect(last.told).toBe(true);
    expect(last.replies).toContain("bye");
    expect(last.replies).not.toContain("scene");
  });

  it("is not told if the farmer leaves halfway", () => {
    const talk = start();
    talk.open();
    expect(talk.ask("scene").told).toBeUndefined();
  });

  it("Ray only promises a weekly farm visit once he retires", () => {
    const lines = (rayRetired: boolean) => PEOPLE.ray.general
      .filter(line => typeof line === "string" || !line.when || line.when(ctx({ rayRetired, stories: { ray: 4 } })))
      .map(text).join(" ");
    expect(lines(false)).toContain("Six o'clock");
    expect(lines(false)).not.toContain("Wednesday evenings");
    expect(lines(true)).toContain("Wednesday evenings");
    expect(lines(true)).not.toContain("Six o'clock");
  });

  it("changes what the town says only once it has settled", () => {
    const says = (who: string, stories: TalkContext["stories"]) =>
      [...PEOPLE[who].general, ...PEOPLE[who].story].filter((line) => typeof line === "string" || !line.when || line.when(ctx({ stories }))).map(text).join(" | ");
    expect(says("maya", {})).not.toMatch(/key now|own card/);
    expect(says("maya", { elsie: 4 })).toMatch(/own card/);
    expect(says("elsie", { elsie: 3 })).not.toMatch(/someday/);
    expect(says("ray", { vince: 2 })).not.toMatch(/carrying/);
    expect(says("ray", { vince: 3 })).toMatch(/carrying/);
  });
});

describe("thanks for a repair", () => {
  const paid = (stage: number, days: number | null, seen: string[] = []) =>
    convo("vince", { talks: 2, lastDay: 4, revival: { ...FRESH_REVIVAL, safety: stage }, repaired: { ...NEVER_REPAIRED, safety: days } }, seen).open().line;

  it("is said once in the week after, and again for the next round", () => {
    const first = paid(1, 0);
    expect(first).toBe("You paid for the first repairs at the station, kid. I don't say thanks much. Thanks.");
    expect(paid(1, 0, [first])).not.toContain("You paid for");
    expect(paid(1, 8)).not.toContain("You paid for");
    expect(paid(0, null)).not.toContain("You paid for");
    expect(paid(3, 2, [first])).toContain("the last of the repairs at the station");
  });

  it("waits until they have met", () => {
    expect(convo("vince", { revival: { ...FRESH_REVIVAL, safety: 1 }, repaired: { ...NEVER_REPAIRED, safety: 0 } }).open().line).not.toContain("You paid for");
  });
});

describe("a friend visiting the farm", () => {
  it("talks about the farm out there, and as usual in town", () => {
    const out = convo("luis", { points: 12, talks: 3, lastDay: 4, visiting: true }).open().line;
    expect(out).toBe("Ah. Good soil. Dark. You've been feeding it. You can't hide that from me.");
    expect(convo("luis", { points: 12, talks: 3, lastDay: 4 }).open().line).not.toBe(out);
    const seen = [out];
    expect(convo("luis", { points: 12, talks: 3, lastDay: 4, visiting: true, holding: { tomato: 2 } }, seen).open().line).toContain("Those tomatoes are yours?");
  });
});

describe("the town's book", () => {
  const read = (over: Partial<TalkContext>, seen: string[] = []) => {
    const talk = convo("uma", { talks: 3, lastDay: 4, ...over }, seen);
    const pages: string[] = [];
    let turn = talk.open();
    while (turn.replies.includes("book") && pages.length < 20) {
      turn = talk.ask("book");
      pages.push(turn.line);
    }
    return pages;
  };

  it("has only a blank page for a farmer with nothing behind them", () => {
    expect(read({})).toEqual(["The newest page is blank. I am keeping it for you."]);
  });

  it("reads what the save shows, in order, a page at a time, and then stops", () => {
    const pages = read({
      revival: { ...FRESH_REVIVAL, shelter: 2, grocery: 3 },
      repaired: { ...NEVER_REPAIRED, shelter: 1, grocery: 12 },
      community: { shelter: 31, grocery: 1 },
      owns: { market: true, restaurant: false, bakery: false },
      homes: 2,
      friends: 5,
      stories: { elsie: 4, vince: 3 },
    });
    expect(pages).toEqual([
      "The shelter at the chapel had its second round of repairs, paid for by the farmer from Ray's place. I wrote that down yesterday.",
      "The Market was fully restored, paid for by the farmer from Ray's place. I wrote that down 12 days ago.",
      "Sent to the shelter through the Supply Board, from one farm: 31 goods. I count them. Somebody should.",
      "Sent to the Market's shelves from the same farm: 1 delivery.",
      "The Market changed hands. Mr. Marlowe sold it, and the farmer bought it.",
      "2 homes in town now belong to the farmer, and the people in them have stayed in them.",
      "By my count the farmer has 5 friends in this town. I count carefully.",
      "1 person has told the farmer their whole story. I do not write down what was said. Only that they chose to.",
      "That is where the book stops, for now. The next page is yours.",
    ]);
  });

  it("picks up where the farmer last got to", () => {
    const state = { revival: { ...FRESH_REVIVAL, shelter: 1 }, friends: 2 };
    const talk = convo("uma", { talks: 3, lastDay: 4, ...state });
    expect(talk.label("book")).toBe("Read me the book");
    talk.ask("book");
    expect(talk.label("book")).toBe("Read on");
    const [first, second] = read(state);
    expect(read(state, [first])[0]).toBe(second);
  });

  it("steps back once every page has been heard, and comes forward again for a new one", () => {
    const state = { revival: { ...FRESH_REVIVAL, shelter: 1 }, friends: 2 };
    const heard = read(state);
    expect(convo("uma", { talks: 3, lastDay: 4, ...state }, heard).open().replies[0]).not.toBe("book");
    expect(convo("uma", { talks: 3, lastDay: 4, ...state, friends: 3 }, heard).open().replies[0]).toBe("book");
  });

  it("does not come forward again just because a day has passed", () => {
    const state = (days: number) => ({ revival: { ...FRESH_REVIVAL, shelter: 1 }, repaired: { ...NEVER_REPAIRED, shelter: days } });
    const heard = read(state(1));
    expect(heard[0]).toContain("I wrote that down yesterday.");
    expect(convo("uma", { talks: 3, lastDay: 4, ...state(2) }, heard).open().replies[0]).not.toBe("book");
    expect(convo("uma", { talks: 3, lastDay: 4, ...state(2), revival: { ...FRESH_REVIVAL, shelter: 2 } }, heard).open().replies[0]).toBe("book");
  });

  it("is Umar's alone", () => {
    expect(convo("luis", { talks: 3, lastDay: 4, friends: 5 }).open().replies).not.toContain("book");
  });
});

describe("the town's gatherings", () => {
  it("are what people talk about while they are at one, once", () => {
    const at = (over: Partial<TalkContext>, seen: string[] = []) => convo("hugo", { talks: 3, lastDay: 40, ...over }, seen).open().line;
    const line = at({ day: 41, hour: 18 });
    expect(line).toBe("Best seat's the one by the pie. I've held it since noon.");
    expect(at({ day: 41, hour: 18 }, [line])).not.toBe(line);
    expect(at({ day: 41, hour: 12 })).not.toBe(line);
    expect(at({ day: 41, hour: 18, rainy: true })).not.toBe(line);
    expect(at({ day: 27, hour: 12 })).toBe("I've a chair, a hat and the river. Ask me for nothing till it cools.");
    expect(at({ day: 55, hour: 19 })).toContain("Eighty winters");
    expect(at({ day: 13, hour: 19 })).toContain("Sixty planting suppers");
  });

  it("are in the news the day before and on the day, and rain is in the news instead", () => {
    const news = (over: Partial<TalkContext>) => TOWN_NEWS.filter((entry) => typeof entry !== "string" && entry.when?.(ctx(over))).map(text).join(" | ");
    expect(news({ day: 40 })).toContain("Harvest supper in the square tomorrow evening");
    expect(news({ day: 41, hour: 9 })).toContain("tonight, from five");
    expect(news({ day: 41, hour: 18 })).not.toContain("tonight, from five");
    expect(news({ day: 41, hour: 9, rainy: true })).toContain("put off the harvest supper");
    expect(news({ day: 26 })).toContain("River day tomorrow");
    expect(news({ day: 55, hour: 9 })).toContain("It's the Long Night");
    expect(news({ day: 30 })).not.toMatch(/supper|river day|Long Night/i);
  });
});

describe("what the town knows of the farm", () => {
  const herd = {
    days: 30,
    animals: [
      { unitId: "a", stock: "cattle", name: "Buttercup", bornOn: -1, traits: {}, coat: ["a", "a"], parents: null, generation: 1 },
      { unitId: "b", stock: "hen", name: null, bornOn: -1, traits: {}, coat: ["a", "a"], parents: null, generation: 1 },
      { unitId: "c", stock: "pig", name: "Dot", bornOn: 12, traits: {}, coat: ["a", "a"], parents: ["x", "y"], generation: 2 },
    ],
    remembered: [{ unitId: "z", stock: "hen", name: "Pepper", years: 3, young: 2, generation: 1, parents: null }],
    ribbons: [{ season: 2, stock: "cattle", unitId: "a", name: "Buttercup", place: 1 }],
    coats: null,
  } as unknown as Parameters<typeof farmKnown>[0]["herd"];
  const farm = farmKnown({
    stock: ["cattle", "hen", "hen", "hen", "pig", "wheat"],
    herd,
    fishLog: { trout: { caught: 4, best: 412 }, carp: { caught: 1, best: 655 } },
    skills: { farming: 0, forestry: 0, fishing: 0, husbandry: 0, hunting: 0, fitness: 0 },
    cat: true,
    dogs: 1,
  });

  it("is read from the save: kinds, names given, one born here, one lost, ribbons and the longest fish", () => {
    expect(farm).toMatchObject({
      animals: { hen: 3, sheep: 1, cow: 1 },
      bornHere: { name: "Dot", kind: "sheep", chosen: true },
      lost: { name: "Pepper", kind: "hen", chosen: true },
      ribbons: 1,
      ribbonFor: "Buttercup",
      cat: true,
      dogs: 1,
      fishKinds: 2,
      longestFish: { fish: "carp", cm: 66 },
    });
    // The hen was never renamed, so she goes by the name she came with.
    expect(farm.named.map((animal) => [animal.name, animal.chosen])).toEqual([["Buttercup", true], [animalNameFor("b", "hen"), false], ["Dot", true]]);
  });

  it("asks after an animal by the name the farmer gave it", () => {
    const heard = new Set<string>();
    for (let seed = 1; seed < 40; seed++) {
      const talk = convo("hank", { talks: 3, lastDay: 4, farm }, [], seed);
      talk.open();
      for (let i = 0; i < 6; i++) heard.add(talk.ask("general").line);
    }
    const all = [...heard].join(" | ");
    expect(all).toMatch(/You called one (Buttercup|Dot)\?/);
    expect(all).toMatch(/How's \w+ keeping\? Say Hank was asking\./);
    expect(all).toContain("One cow out at your place now");
    expect(all).toContain("A ribbon at the fair for Buttercup!");
    expect(all).toContain("I heard Pepper went up to Ray's high meadow.");
    expect(all).not.toContain("{");
  });

  it("never asks after what the farm doesn't have", () => {
    const braces = Object.entries(PEOPLE).flatMap(([name, who]) =>
      [...who.hello.first, ...who.hello.regular, ...who.hello.again, ...who.hello.away, ...who.general, ...who.needs, ...who.story, ...(who.friend ? Object.values(who.friend).flat() : []), ...(who.visit?.hello ?? [])]
        .filter((line) => text(line).includes("{"))
        .map((line) => ({ name, line })),
    );
    expect(braces.length).toBeGreaterThan(10);
    for (const { name, line } of braces) {
      const fits = (over: Partial<TalkContext>) => typeof line === "string" || !line.when || line.when(ctx(over));
      expect(fits({}) ? farmFills(text(line), UNKNOWN_FARM, 3) : null, `${name}: ${text(line)}`).toBeNull();
      const filled = farmFills(text(line), farm, 3, "carrots");
      expect(filled, `${name}: ${text(line)}`).not.toBeNull();
      expect(filled).not.toMatch(/[{}]/);
    }
    for (let seed = 1; seed < 12; seed++) {
      const talk = convo("hank", { talks: 3, lastDay: 4 }, [], seed);
      expect([talk.open().line, talk.ask("general").line, talk.ask("general").line].join(" ")).not.toMatch(/[{}]|ribbon|I heard about/);
    }
  });

  it("never calls a commended entry a ribbon, mourns an animal that only retired, or puts a harbour fish in the river", () => {
    const commended = { days: 30, animals: [], remembered: [], ribbons: [{ season: 3, stock: "cattle", unitId: "a", name: "Dot", place: 4 }], coats: null } as unknown as Parameters<typeof farmKnown>[0]["herd"];
    const known = farmKnown({ stock: ["cattle"], herd: commended, fishLog: { eel: { caught: 1, best: 900 } }, skills: { farming: 0, forestry: 0, fishing: 0, husbandry: 0, hunting: 0, fitness: 0 }, cat: false, dogs: 0 });
    expect([known.ribbons, known.ribbonFor]).toEqual([0, null]);
    expect(farmFills("Heard ya landed {afish}.", known, 0)).toBe("Heard ya landed an eel.");
    expect(farmFills("{cows} on the strength. And {cows} more.", known, 0)).toBe("One cow on the strength. And one cow more.");
    const said = Object.values(PEOPLE).flatMap((who) => [...who.general, ...who.hello.regular, ...(who.visit?.hello ?? [])]).map(text);
    for (const line of said.filter((line) => line.includes("{lost}"))) expect(line).toMatch(/meadow/);
    for (const line of said.filter((line) => /\{a?fish\}/.test(line))) expect(line).not.toMatch(/river/i);
  });

  it("goes in the town's book", () => {
    const pages = bookPages(ctx({ farm }));
    expect(pages).toContain(`The farm keeps 5 animals. Among them: Buttercup, ${animalNameFor("b", "hen")} and Dot.`);
    expect(pages).toContain("1 ribbon from the farm fair, the newest for Buttercup.");
    expect(pages).toContain("From our waters the farmer has landed 2 kinds of fish. The longest was a carp of 66 centimetres.");
    expect(bookPages(ctx({ farm: { ...UNKNOWN_FARM, animals: { hen: 2, sheep: 0, cow: 0 } } }))[0]).toBe("The farm keeps 2 animals.");
  });
});

describe("a landlord", () => {
  const says = (who: string, landlord: boolean) => PEOPLE[who].general.filter((line) => typeof line === "string" || !line.when || line.when(ctx({ landlord }))).map(text).join(" | ");

  it("is known to everyone whose home can be bought, and only once it is", () => {
    for (const home of CITY_HOMES.filter((id) => PEOPLE[id])) {
      expect(says(home, true), home).toMatch(/landlord|You own my|You bought my/i);
      expect(says(home, false), home).not.toMatch(/landlord|You own my|You bought my/i);
    }
  });
});

describe("who can talk", () => {
  it("gives everyone with a day in town a voice, so no tap is met with silence", () => {
    expect(Object.keys(NPC_ROUTINES).filter((name) => !PEOPLE[name])).toEqual([]);
  });

  it("has gift lines for everyone who takes gifts, and for nobody else", () => {
    for (const [name, who] of Object.entries(PEOPLE)) {
      const takes = (FRIENDSHIP_NPCS as readonly string[]).includes(name as NpcId);
      expect([Boolean(who.gift), Boolean(who.thanks), Boolean(who.friend)], name).toEqual([takes, takes, takes]);
    }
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
  function stubTalkStorage() {
    const values = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      },
    });
  }

  it("keeps a returning friend's greeting separate from a new player's first meeting after reload", () => {
    stubTalkStorage();
    try {
      const who = PEOPLE.bruno;
      const greet = (save: string, points: number, day: number) => {
        const memory = recall(save, "bruno", day);
        const talk = new Conversation(who, ctx({ ...memory, points, day }), memory.seen, () => 0.75);
        talk.open();
        remember(save, "bruno", afterTalk(memory, talk.said, day));
        return talk.said.map(lineKey);
      };
      const keys = (lines: readonly Line[]) => lines.map((line) => lineKey(text(line)));
      remember("one:1", "bruno", { ...FRESH_MEMORY, talks: 8, lastDay: 1 });
      const [welcome, need] = greet("one:1", FRIEND_FROM, 5);
      expect(keys(who.friend!.hello)).toContain(welcome);
      expect(keys(who.needs)).toContain(need);
      expect(keys(who.hello.first)).toContain(greet("two:1", 0, 5)[0]);
      expect(keys(who.hello.again)).toContain(greet("one:1", FRIEND_FROM, 5)[0]);
      expect(keys(who.hello.away)).toContain(greet("two:1", 0, 9)[0]);
      const [next] = greet("one:1", FRIEND_FROM, 9);
      expect(keys(who.friend!.hello)).toContain(next);
      expect(next).not.toBe(welcome);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps memory separate by save", () => {
    stubTalkStorage();
    try {
      remember("1:first", "ray", { ...FRESH_MEMORY, talks: 3, lastDay: 4, seen: ["old line"] });
      expect(recall("2:second", "ray", 5)).toEqual(FRESH_MEMORY);
      remember("2:second", "ray", afterTalk(FRESH_MEMORY, ["new line"], 1));
      expect(recall("1:first", "ray", 5).seen).toEqual([lineKey("old line")]);
      expect(recall("2:second", "ray", 1).seen).toEqual([lineKey("new line")]);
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
    expect(memory.seen[memory.seen.length - 1]).toBe(lineKey("c30"));
  });
});


describe("three months of conversations", () => {
  it("keeps everyday conversations varied after the first ten visits", () => {
    for (const [name, who] of Object.entries(PEOPLE)) {
      const random = mulberry32(129);
      let memory = FRESH_MEMORY;
      const replies = new Set<string>();
      for (let day = 1; day <= 90; day++) {
        const { talks, lastDay, matter, seen } = memory;
        const talk = new Conversation(who, ctx({
          day, hour: 7 + day % 14, rainy: day % 5 === 0, talks, lastDay, matter,
        }), seen, random);
        let turn = talk.open();
        // Reach the everyday question through the visible choices, even when other topics come first.
        for (let step = 0; step < 4 && !turn.replies.includes("general"); step++) {
          const next = turn.replies.find((choice) => choice !== "bye" && choice !== "book");
          if (!next) break;
          turn = talk.ask(next);
        }
        if (turn.replies.includes("general")) {
          const answer = talk.ask("general");
          if (day > 10) replies.add(answer.line);
        }
        memory = afterTalk(memory, talk.said, day, talk.matter);
      }
      expect(replies.size, name).toBeGreaterThanOrEqual(10);
    }
  });
});
