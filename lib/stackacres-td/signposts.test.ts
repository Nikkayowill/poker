import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canLetter } from "./signpost-art";
import { SIGNPOSTS, signpostsIn, signpostTile } from "./signposts";

interface AreaJson {
  width: number;
  height: number;
  tile: number;
  blocked: [number, number][];
  props: { blocks: [number, number][] }[];
  exits: { to: string; x: number; y: number; w: number; h: number; spawn: { x: number; y: number } }[];
  spawn: { x: number; y: number };
}

function load(area: string): AreaJson {
  return JSON.parse(readFileSync(`public/stackacres-td/areas/${area}/area.json`, "utf8")) as AreaJson;
}

describe("signposts", () => {
  it("have unique ids and letters the face can draw", () => {
    expect(new Set(SIGNPOSTS.map((s) => s.id)).size).toBe(SIGNPOSTS.length);
    for (const sign of SIGNPOSTS) for (const board of sign.boards) expect(canLetter(board.text)).toBe(true);
  });

  it("cover the cave trail, the supply truck and the inn door", () => {
    expect(signpostsIn("homestead").map((s) => s.id).sort()).toEqual(["truck", "woods"]);
    expect(signpostsIn("city").map((s) => s.id)).toEqual(["inn"]);
    expect(signpostsIn("thicket")).toEqual([]);
  });

  for (const sign of SIGNPOSTS) {
    it(`${sign.id}: stands on open ground, off the gates and where the farmer arrives`, () => {
      const area = load(sign.area);
      const [tx, ty] = signpostTile(sign, area.tile);
      expect(tx).toBeGreaterThanOrEqual(0);
      expect(ty).toBeGreaterThanOrEqual(0);
      expect(tx).toBeLessThan(area.width);
      expect(ty).toBeLessThan(area.height);
      const taken = new Set<string>(area.blocked.map(([x, y]) => `${x},${y}`));
      for (const prop of area.props) for (const [x, y] of prop.blocks) taken.add(`${x},${y}`);
      expect(taken.has(`${tx},${ty}`)).toBe(false);
      for (const exit of area.exits) {
        const inside = sign.x >= exit.x && sign.x <= exit.x + exit.w && sign.y >= exit.y && sign.y <= exit.y + exit.h;
        expect(inside).toBe(false);
      }
      // Nobody should arrive on top of it: keep clear of every spot a gate lands the farmer in this area.
      const arrivals = [area.spawn];
      for (const other of ["homestead", "city", "thicket"]) {
        for (const exit of load(other).exits) if (exit.to === sign.area) arrivals.push(exit.spawn);
      }
      for (const spot of arrivals) expect(Math.hypot(sign.x - spot.x, sign.y - spot.y)).toBeGreaterThan(20);
    });
  }
});
