import { describe, expect, it } from "vitest";
import homestead from "@/public/stackacres-td/areas/homestead/area.json";
import { findPath, tileKey } from "../stackacres-td/movement";
import { FARM_BOARD_POOL } from "./farm-board";
import { HOMESTEAD_WALKABLE_ROWS } from "./homestead-ground";
import {
  HITS_TO_BREAK,
  REGROW_MS,
  STONE_NODE_IDS,
  STONE_PER_SWING,
  freshStoneNodeState,
  stoneNodeSnapshot,
  swingAtStoneNode,
} from "./stone-nodes";

const NOW = new Date("2026-09-18T12:00:00.000Z");
const grid = {
  ...homestead,
  blocked: new Set(HOMESTEAD_WALKABLE_ROWS.flatMap((row, y) => [...row].flatMap((open, x) => (open === "0" ? [tileKey(x, y)] : [])))),
};
const broken = { hitsRemaining: 0, clearedAt: NOW.toISOString() };

describe("a yard boulder", () => {
  it("stands on the Homestead, every one of them once", () => {
    const tags = (homestead.props as { tag?: string }[]).map((prop) => prop.tag).filter((tag) => tag?.startsWith("stone:"));
    expect(tags.sort()).toEqual([...STONE_NODE_IDS]);
  });

  it("can be walked up to, on ground that was already closed to building and planting", () => {
    for (const prop of (homestead.props as { tag?: string; blocks: number[][] }[]).filter(({ tag }) => tag?.startsWith("stone:"))) {
      const beside = prop.blocks.flatMap(([x, y]) => [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]);
      expect(prop.blocks.every(([x, y]) => HOMESTEAD_WALKABLE_ROWS[y][x] === "0"), prop.tag).toBe(true);
      expect(beside.some(([x, y]) => findPath(grid, homestead.spawn, { x: x * 16 + 8, y: y * 16 + 8 }).length > 0), prop.tag).toBe(true);
    }
  });

  it("takes exactly HITS_TO_BREAK swings to break", () => {
    let state = freshStoneNodeState();
    for (let i = 1; i <= HITS_TO_BREAK; i += 1) {
      const swing = swingAtStoneNode(state, NOW)!;
      expect(swing).toMatchObject({ item: "stone", quantity: STONE_PER_SWING, cleared: i === HITS_TO_BREAK });
      state = swing.nextState;
    }
    expect(state).toEqual(broken);
  });

  it("pays nothing until it has grown back, then stands fresh", () => {
    const almost = new Date(NOW.getTime() + REGROW_MS - 1);
    expect(swingAtStoneNode(broken, almost)).toBeNull();
    expect(stoneNodeSnapshot("stone:mine-1", broken, almost).ready).toBe(false);

    const later = new Date(NOW.getTime() + REGROW_MS);
    expect(stoneNodeSnapshot("stone:mine-1", broken, later)).toMatchObject({ ready: true, hitsRemaining: HITS_TO_BREAK });
    expect(swingAtStoneNode(broken, later)?.nextState).toEqual({ hitsRemaining: HITS_TO_BREAK - 1, clearedAt: null });
  });

  it("gives enough in two rounds of the yard for the biggest mining job", () => {
    const most = Math.max(...FARM_BOARD_POOL.map(({ objective }) => (objective.kind === "mine" ? objective.target : 0)));
    const perRound = STONE_NODE_IDS.length * HITS_TO_BREAK * STONE_PER_SWING;
    expect(perRound * 2).toBeGreaterThanOrEqual(most);
  });
});
