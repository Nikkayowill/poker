import { describe, expect, it } from "vitest";
import { CATCH_UP, Mind, pickChat, type Frame, type Look, type Temperament } from "./npc-mind";
import { type Pose } from "./npc-routine";
import { seededRandom } from "../stackacres/random";

const TEMPER: Temperament = { react: [300, 300], attention: [3000, 3000], fidget: [4000, 4000], chatty: 1, tempo: 1 };
const FRAME_MS = 16;

type Day = (t: number) => Pose;

const standing = (x: number, y: number, facing: Pose["facing"] = "down", doing: Pose["doing"] = "water"): Day => () => ({ area: "yard", x, y, facing, doing, speed: 0 });

const leavesAt =
  (leaveAt: number): Day =>
  (t) =>
    t < leaveAt
      ? { area: "yard", x: 100, y: 100, facing: "down", doing: "water", speed: 0 }
      : { area: "yard", x: 100 + ((t - leaveAt) / 1000) * 40, y: 100, facing: "right", doing: "walk", speed: 40 };

interface Sim {
  mind: Mind;
  now: number;
  look: Look | null;
  run(ms: number, frame?: Partial<Omit<Frame, "now" | "dt" | "scheduled">>): Look[];
}

function sim(day: Day, temper: Temperament = TEMPER, seed = 1): Sim {
  const mind = new Mind(temper, seededRandom(seed));
  const state: Sim = {
    mind,
    now: 0,
    look: null,
    run(ms, frame = {}) {
      const looks: Look[] = [];
      for (let t = 0; t < ms; t += FRAME_MS) {
        state.now += FRAME_MS;
        const now = state.now;
        state.look = mind.step({
          now,
          dt: FRAME_MS,
          night: false,
          scheduled: (lag) => day(now - lag),
          farmer: null,
          talking: false,
          others: [],
          open: () => true,
          ...frame,
        });
        looks.push(state.look);
      }
      return looks;
    },
  };
  return state;
}

describe("walking", () => {
  it("stops to let the farmer by when he is stood in the way, then carries on", () => {
    const s = sim(leavesAt(0));
    s.run(1500);
    const x = s.look!.x;
    const farmer = { x: x + 18, y: 100, walking: false };
    const stopped = s.run(600, { farmer });
    expect(stopped.at(-1)).toMatchObject({ anim: "idle", facing: "right" });
    const on = s.run(6000, { farmer });
    expect(on.at(-1)!.x).toBeGreaterThan(farmer.x + 20);
  });
});

describe("talking", () => {
  it("stops them while the farmer talks, then they hurry back to their day", () => {
    const s = sim(leavesAt(0));
    s.run(1000);
    const farmer = { x: s.look!.x + 30, y: 100, walking: false };
    const talking = s.run(4000, { farmer, talking: true });
    const held = talking.slice(40);
    expect(Math.max(...held.map((look) => look.x)) - Math.min(...held.map((look) => look.x))).toBeLessThan(1);
    expect(held.at(-1)).toMatchObject({ anim: "idle", facing: "right" });
    expect(s.mind.behind()).toBeGreaterThan(3000);
    expect(Math.max(...s.run(2000).map((look) => look.walkSpeed))).toBeCloseTo(40 * CATCH_UP, 0);
    s.run(16_000);
    expect(s.mind.behind()).toBe(0);
  });

  it("never holds them forever", () => {
    const s = sim(leavesAt(0));
    s.run(120_000, { farmer: { x: 100, y: 130, walking: false }, talking: true });
    expect(s.mind.behind()).toBeLessThanOrEqual(46_000);
    s.run(120_000);
    expect(s.mind.behind()).toBe(0);
  });
});

describe("personal space", () => {
  it("only ever steps onto open ground", () => {
    const s = sim(standing(100, 100));
    s.run(1500, { farmer: { x: 104, y: 100, walking: false }, open: (p) => p.x >= 99 && p.x <= 101 && p.y >= 99 && p.y <= 101 });
    expect(Math.abs(s.look!.x - 100)).toBeLessThanOrEqual(1);
  });
});

describe("pickChat", () => {
  const free = () => {
    const s = sim(standing(100, 100, "down", "idle"));
    s.run(2000);
    return s;
  };

  it("pairs two people who are free and a few steps apart, then not again for a while", () => {
    const a = free();
    const b = free();
    const people = [
      { name: "ray", x: 100, y: 100, mind: a.mind },
      { name: "ivy", x: 130, y: 100, mind: b.mind },
    ];
    const last = new Map<string, number>();
    const chat = pickChat(people, 5000, last, () => 0);
    expect(chat).toMatchObject({ a: "ray", b: "ivy" });
    expect(pickChat(people, 6000, last, () => 0)).toBeNull();
  });

  it("does not pair people whose walk to each other is blocked", () => {
    const people = [
      { name: "ray", x: 100, y: 100, mind: free().mind },
      { name: "ivy", x: 160, y: 100, mind: free().mind },
    ];
    expect(pickChat(people, 5000, new Map(), () => 0, (p) => p.x < 110 || p.x > 130)).toBeNull();
  });
});

describe("walking to a chat", () => {
  it("gives the chat up and walks home when the way is blocked", () => {
    const s = sim(standing(100, 100, "down", "idle"));
    s.run(2000);
    s.mind.startChat("ivy", 3000, s.now, { x: 119, y: 100 });
    s.run(6000, { others: [{ name: "ivy", x: 160, y: 100 }], open: (p) => p.x < 105 });
    expect(s.mind.talking()).toBe(false);
    expect(s.look!.x).toBeCloseTo(100, 0);
  });

  it("holds their day while they are away from their spot, then catches up", () => {
    const s = sim(leavesAt(3000));
    s.run(2000);
    s.mind.startChat("ivy", 4000, s.now, { x: 119, y: 100 });
    s.run(3500, { others: [{ name: "ivy", x: 160, y: 100 }] });
    expect(s.mind.behind()).toBeGreaterThan(0);
    s.run(20_000, { others: [{ name: "ivy", x: 400, y: 100 }] });
    expect(s.mind.behind()).toBe(0);
  });
});
