import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { tileKey } from "@/lib/stackacres-td/movement";
import { areaMapOf, type AreaSpecForRoutines } from "@/lib/stackacres-td/npc-routine";
import { cropFieldObstaclePlacements } from "./crop-field-obstacles";
import {
  FIRST_DAYS_ITEMS,
  firstDaysChecklist,
  firstDaysComplete,
  firstDaysMark,
  firstDaysNext,
  firstDaysStart,
  firstDaysTip,
  initialFirstDays,
  parseFirstDays,
} from "./first-days";
import { openingStep } from "./intro";

const spec = JSON.parse(readFileSync("public/stackacres-td/areas/homestead/area.json", "utf8")) as AreaSpecForRoutines;
const grid = areaMapOf(spec).grid;
for (const obstacle of cropFieldObstaclePlacements()) grid.blocked.add(tileKey(obstacle.tx, obstacle.ty));

describe("the first-days list", () => {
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

  it("shows automatic watering without saving a tick until harvest", () => {
    const planted = firstDaysMark(firstDaysStart(true), "plant");
    const wet = { stock: "radish", state: "working", isWatered: true } as const;
    expect(firstDaysChecklist(planted, [wet]).done).toContain("water");
    expect(firstDaysChecklist(planted, [{ ...wet, stock: "hen" }])).toBe(planted);
    expect(firstDaysChecklist(planted, [{ ...wet, state: "dry", isWatered: false }])).toBe(planted);
    expect(planted.done).toEqual(["plant"]);
    expect(firstDaysMark(planted, "pick").done).toEqual(["plant", "water", "pick"]);
  });

  it("reads back what was saved and drops what it doesn't know", () => {
    expect(parseFirstDays(JSON.stringify({ done: ["dig", "dig", "nonsense"], hidden: true }))).toEqual({ done: ["dig"], hidden: true });
    expect(parseFirstDays("not json")).toBeNull();
    expect(parseFirstDays(JSON.stringify({ done: "dig", hidden: false }))).toBeNull();
    expect(parseFirstDays(null)).toBeNull();
  });
});

describe("Ray's tip on a new farm", () => {
  it("names the next step until the first seed is in, then leaves it to his usual tips", () => {
    let state = firstDaysStart(true);
    expect(firstDaysTip(state)).toContain("Read Ray's letter");
    for (const task of ["letter", "clear", "dig"] as const) state = firstDaysMark(state, task);
    expect(firstDaysTip(state)).toContain("Plant some seed");
    expect(firstDaysTip(firstDaysMark(state, "plant"))).toBeNull();
    expect(firstDaysTip({ ...state, hidden: true })).toBeNull();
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
});

