import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findPath, tileKey, type Point } from "@/lib/stackacres-td/movement";
import { areaMapOf, type AreaSpecForRoutines } from "@/lib/stackacres-td/npc-routine";
import { cropFieldObstaclePlacements } from "./crop-field-obstacles";
import {
  FIRST_DAYS_ITEMS,
  HOMESTEAD_PORCH,
  RAY_LETTER_AT,
  firstDaysComplete,
  firstDaysMark,
  firstDaysNext,
  firstDaysStart,
  firstDaysTaskFor,
  initialFirstDays,
  parseFirstDays,
  rayGreeting,
  type FirstDaysState,
} from "./first-days";
import { INTRO_ASSETS, introOwed, openingStep } from "./intro";
import { RAY_MOODS, rayPortrait } from "./ray-portrait";

const spec = JSON.parse(readFileSync("public/stackacres-td/areas/homestead/area.json", "utf8")) as AreaSpecForRoutines;
const grid = areaMapOf(spec).grid;
// A new farm: the wild land still all overgrown.
for (const obstacle of cropFieldObstaclePlacements()) grid.blocked.add(tileKey(obstacle.tx, obstacle.ty));
const openAt = (p: Point) => !grid.blocked.has(tileKey(Math.floor(p.x / 16), Math.floor(p.y / 16)));

describe("where a new farm starts", () => {
  it("puts the farmer on open ground on the porch, with the letter a short walk away", () => {
    expect(openAt(HOMESTEAD_PORCH)).toBe(true);
    expect(openAt(RAY_LETTER_AT)).toBe(true);
    const path = findPath(grid, HOMESTEAD_PORCH, RAY_LETTER_AT);
    const last = path[path.length - 1];
    expect(Math.hypot(last.x - RAY_LETTER_AT.x, last.y - RAY_LETTER_AT.y)).toBeLessThanOrEqual(1);
  });

  it("keeps the letter clear of the front door, so tapping it never walks him inside", () => {
    const door = (spec as unknown as { exits: { x: number; y: number; w: number; h: number; to: string }[] }).exits.find((exit) => exit.to === "farmhouse")!;
    const inside = RAY_LETTER_AT.x >= door.x && RAY_LETTER_AT.x <= door.x + door.w && RAY_LETTER_AT.y >= door.y && RAY_LETTER_AT.y <= door.y + door.h;
    expect(inside).toBe(false);
  });
});

describe("the first-days list", () => {
  it("is out for a new farm and away for one that was already going", () => {
    expect(firstDaysStart(true)).toEqual({ done: [], hidden: false });
    expect(firstDaysStart(false)).toEqual({ done: ["letter"], hidden: true });
  });

  it("ignores a deleted farm's ticks and hidden flag when the replacement has an unclaimed pouch", () => {
    const saved = { done: ["letter", "dig"], hidden: true } as const;
    expect(initialFirstDays(false, saved)).toEqual({ done: [], hidden: false });
    expect(initialFirstDays(true, saved)).toEqual(saved);
    expect(initialFirstDays(true, null)).toEqual(firstDaysStart(false));
  });

  it("ticks off in any order and only once", () => {
    let state = firstDaysStart(true);
    state = firstDaysMark(state, "sell");
    state = firstDaysMark(state, "sell");
    expect(state.done).toEqual(["sell"]);
    for (const item of FIRST_DAYS_ITEMS) state = firstDaysMark(state, item.id);
    expect(firstDaysComplete(state)).toBe(true);
    expect(firstDaysNext(state)).toBeNull();
  });

  it("is ticked by the actions the server confirms", () => {
    expect(firstDaysTaskFor("work-land")).toBe("clear");
    expect(firstDaysTaskFor("place-soil-tile")).toBe("dig");
    expect(firstDaysTaskFor("stock")).toBe("plant");
    expect(firstDaysTaskFor("water")).toBe("water");
    expect(firstDaysTaskFor("collect")).toBe("pick");
    expect(firstDaysTaskFor("replant")).toBe("pick");
    expect(firstDaysTaskFor("sell")).toBe("sell");
    expect(firstDaysTaskFor("chop-tree")).toBeNull();
  });

  it("reads back what was saved and drops what it doesn't know", () => {
    expect(parseFirstDays(JSON.stringify({ done: ["dig", "dig", "nonsense"], hidden: true }))).toEqual({ done: ["dig"], hidden: true });
    expect(parseFirstDays("not json")).toBeNull();
    expect(parseFirstDays(JSON.stringify({ done: "dig", hidden: false }))).toBeNull();
    expect(parseFirstDays(null)).toBeNull();
  });
});

describe("Ray when tapped", () => {
  it("points at the letter first, then the next job, then just passes the time of day", () => {
    expect(rayGreeting(firstDaysStart(true), 8).text).toContain("letter");
    const read = firstDaysMark(firstDaysStart(true), "letter");
    expect(rayGreeting(read, 8).text).toContain("Pull the weeds");
    expect(rayGreeting({ ...read, hidden: true }, 22)).toEqual({ text: expect.any(String), mood: "tired" });
    expect(rayGreeting({ ...read, hidden: true }, 8).mood).toBe("happy");
  });
});

describe("Ray's portraits", () => {
  it("has a file for every mood", () => {
    for (const mood of RAY_MOODS) expect(existsSync(`public${rayPortrait(mood)}`), mood).toBe(true);
  });
});

describe("the opening movie", () => {
  it("creates a farmer before the film even when another slot already has a look", () => {
    const fresh = { newSlot: true, chosen: true, settled: true, creatorClosed: false, requestCreator: false, off: false, moviePending: true };
    expect(openingStep({ ...fresh, settled: false })).toBe("loading");
    expect(openingStep(fresh)).toBe("creator");
    expect(openingStep({ ...fresh, creatorClosed: true })).toBe("movie");
    expect(openingStep({ ...fresh, creatorClosed: true, moviePending: false })).toBe("farm");
    expect(openingStep({ ...fresh, newSlot: false, moviePending: false })).toBe("farm");
    expect(openingStep({ ...fresh, newSlot: false })).toBe("movie");
  });

  it("ships the movie with the game", () => {
    for (const asset of Object.values(INTRO_ASSETS)) expect(existsSync(`public${asset}`), asset).toBe(true);
  });

  it("plays for fresh farms or an explicit replay", () => {
    expect(introOwed({ newFarm: true, replay: false, off: false })).toBe(true);
    expect(introOwed({ newFarm: false, replay: false, off: false })).toBe(false);
    expect(introOwed({ newFarm: true, replay: false, off: true })).toBe(false);
    expect(introOwed({ newFarm: false, replay: true, off: true })).toBe(true);
  });
});

describe("a rainy first day", () => {
  const atWater: FirstDaysState = { done: ["letter", "clear", "dig", "plant"], hidden: false };

  it("Ray skips the watering while it rains", () => {
    expect(rayGreeting(atWater, 9).text).toContain("Water it");
    expect(rayGreeting(atWater, 9, true).text).toContain("Pick a crop");
  });

  it("he does not ask for watering on a wet morning", () => {
    const finished: FirstDaysState = { done: FIRST_DAYS_ITEMS.map((item) => item.id), hidden: false };
    expect(rayGreeting(finished, 8, true).text).not.toContain("watering");
  });

  it("a picked crop ticks the watering off too", () => {
    expect(firstDaysMark(atWater, "pick").done).toEqual([...atWater.done, "water", "pick"]);
  });
});
