import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PULL_CATCH_MS, PULL_POP_MS } from "@/lib/stackacres-td/pull";

const played: { name: string; at: number; rate: number }[] = [];
vi.mock("./stackacres-ambience", () => ({
  playFarmSample: (name: string, _gain?: number, _spread?: number, rate = 1) => played.push({ name, at: Date.now(), rate }),
  playFarmAnimal: (name: string) => played.push({ name, at: Date.now(), rate: 1 }),
}));
const { collectSound } = await import("./stackacres-sfx");

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
  vi.stubGlobal("window", globalThis);
  played.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("sounds a harvest on each moment of the pull", () => {
  collectSound("carrot");
  vi.runAllTimers();
  expect(played.map(({ name, at }) => [name, at])).toEqual([
    ["tug", 0],
    ["harvest-pop", PULL_POP_MS],
    ["rustle", PULL_POP_MS],
    ["pick-note", PULL_CATCH_MS],
  ]);
});

it("climbs an octave over a run of picks and holds there", () => {
  for (let combo = 1; combo <= 12; combo += 1) collectSound("carrot", combo);
  vi.runAllTimers();
  const rates = played.filter(({ name }) => name === "pick-note").map(({ rate }) => rate);
  expect(rates[0]).toBe(1);
  expect(rates.slice(1, 6).every((rate, i) => rate > rates[i])).toBe(true);
  expect(rates.slice(5)).toEqual(Array(7).fill(2));
});

it("lets an animal answer before its goods are picked up", () => {
  collectSound("hen");
  vi.runAllTimers();
  expect(played.map(({ name }) => name)).toEqual(["hen", "item-collect"]);
});
