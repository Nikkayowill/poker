import { describe, expect, it } from "vitest";
import { findPath, footClear, tileKey } from "../stackacres-td/movement";
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS } from "./clock";
import { WOODS_HABITATS, woodsEncounterIsCurrent, woodsPeriod, woodsQuarry } from "./deep-woods";
import { isBigGame } from "./hunting";
import woods from "../../public/stackacres-td/areas/thicket/area.json";
import farm from "../../public/stackacres-td/areas/homestead/area.json";

const blocked = new Set([...woods.blocked, ...woods.props.flatMap((prop) => prop.blocks)].map(([x, y]) => tileKey(x, y)));
const grid = { ...woods, blocked };

function reaches(from: { x: number; y: number }, to: { x: number; y: number }) {
  expect(footClear(grid, to)).toBe(true);
  expect(findPath(grid, from, to).at(-1)).toEqual(to);
}

describe("Deep Woods", () => {
  it("joins the Homestead gate, the tracks, feeding grounds and refuges on the shipped collision grid", () => {
    expect(farm.exits.find((exit) => exit.to === "thicket")?.spawn).toEqual(woods.spawn);
    const exit = woods.exits[0];
    reaches(woods.spawn, { x: exit.x + exit.w / 2, y: exit.y + exit.h / 2 });
    for (const { sign, feed, refuge } of Object.values(WOODS_HABITATS)) {
      reaches(woods.spawn, sign);
      reaches(sign, feed);
      reaches(feed, refuge);
    }
    expect(woods.zones).toEqual([]);
    expect(woods.ambient.pond.length).toBeGreaterThan(0);
    for (const [x, y] of woods.ambient.pond) expect(blocked.has(tileKey(x, y))).toBe(true);
  });

  it("keeps small game available around the warren and lets the previous band carry briefly across shifts", () => {
    const start = STACKACRES_DAY_MS * 10;
    const change = start + STACKACRES_DAY_MS / 4;
    const encounter = { habitat: "warren", period: woodsPeriod(start) } as const;
    expect(woodsEncounterIsCurrent(encounter, change)).toBe(true);
    expect(woodsEncounterIsCurrent(encounter, change + STACKACRES_HOUR_MS)).toBe(false);
    expect(woodsEncounterIsCurrent({ ...encounter, period: encounter.period + 1 }, start)).toBe(false);
    for (let period = encounter.period; period < encounter.period + 28; period++) {
      expect(isBigGame(woodsQuarry({ ...encounter, period }).species)).toBe(false);
    }
  });
});
