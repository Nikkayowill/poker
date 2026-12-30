import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import { FRESH_REVIVAL } from "@/lib/stackacres/revival";
import { TownTalk, type Moment } from "./town-talk";

const moment = (over: Partial<Moment> = {}): Moment => ({ hour: 10, day: 3, nearby: [], farmerNear: false, metToday: 0, ...over });
const talk = (seed = 1) => new TownTalk(mulberry32(seed));
const words = (chat: { lines: { text: string }[] } | null) => (chat ? chat.lines.map((l) => l.text).join(" | ") : "");

describe("town talk", () => {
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

  it("calls the farmer new only until the town has had something from them, and credits only repairs that happened", () => {
    const heard = (over: Partial<Moment>) => {
      const t = talk(8);
      return Array.from({ length: 300 }, () => words(t.chat("mabel", "hugo", moment({ farmerNear: true, day: 2, ...over })))).join(" ");
    };
    expect(heard({ revival: FRESH_REVIVAL, delivered: 0 })).toMatch(/new farmer/);
    expect(heard({ revival: FRESH_REVIVAL, delivered: 0 })).not.toMatch(/our farmer|Supply Board|shelter/);
    const known = heard({ revival: { ...FRESH_REVIVAL, shelter: 1 }, delivered: 6 });
    expect(known).not.toMatch(/new farmer|fresh blood/);
    expect(known).toMatch(/our farmer/);
    expect(known).toMatch(/shelter fixed up/);
    expect(known).not.toMatch(/Gym's open|station running|patched with tape/);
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
});

describe("what people say about the day", () => {
  it("only grumbles about the heat in summer, and never says it's morning in the evening", () => {
    const heard = (day: number, hour: number) => {
      const t = talk(3);
      return Array.from({ length: 400 }, () => words(t.chat("cora", "gus", moment({ day, hour, place: "stalls" })))).join(" ");
    };
    expect(heard(45, 12)).not.toMatch(/hot to think|shade|mind the sun/i);
    expect(heard(17, 12)).toMatch(/hot to think|shade/i);
    expect(heard(45, 18)).not.toMatch(/morning/i);
  });

  it("greets people at a gathering as arriving, not as heading home", () => {
    const hellos = (day: number) => {
      const t = talk(3);
      return Array.from({ length: 80 }, () => t.greeting("mabel", "hugo", moment({ day, hour: 19 }))[0]?.text ?? "").join(" | ");
    };
    expect(hellos(41)).toMatch(/You made it|There you are|Good to see you|Budge up/);
    expect(hellos(41)).not.toMatch(/Heading home|Nearly done|Market day/);
    expect(hellos(40)).toMatch(/Heading home|Nearly done|Evening/);
  });
});
