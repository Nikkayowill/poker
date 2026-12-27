import { describe, expect, it } from "vitest";
import { seededRandom } from "../stackacres/random";
import { TownTalk, type Moment } from "./town-talk";

const moment = (over: Partial<Moment> = {}): Moment => ({ hour: 10, day: 3, nearby: [], farmerNear: false, metToday: 0, ...over });
const talk = (seed = 1) => new TownTalk(seededRandom(seed));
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

describe("answering the farmer", () => {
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
});

