import { describe, expect, it } from "vitest";
import {
  ACRES,
  ACRE_NOT_YOURS,
  ACRE_UPKEEP_GOLD,
  LOOSE_WILD_TILES,
  acreAtMapTile,
  acreGate,
  acreGateMessage,
  acrePrice,
  acresView,
} from "./acres";
import { LAND_OBSTACLES, LAND_OBSTACLE_DEFS } from "./land-clearing";
import { MACHINE_CATALOGUE } from "./machines";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "./homestead-ground";
import { isWildMapTile } from "./hoeable";

function wildTiles(): { tx: number; ty: number }[] {
  const out: { tx: number; ty: number }[] = [];
  for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty += 1) {
    for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx += 1) if (isWildMapTile(tx, ty)) out.push({ tx, ty });
  }
  return out;
}

describe("the acre list", () => {
  it("never overlaps and stays on the map", () => {
    const seen = new Set<string>();
    for (const acre of ACRES) {
      expect(acre.tx).toBeGreaterThanOrEqual(0);
      expect(acre.ty).toBeGreaterThanOrEqual(0);
      expect(acre.tx + acre.width).toBeLessThanOrEqual(HOMESTEAD_MAP_WIDTH);
      expect(acre.ty + acre.height).toBeLessThanOrEqual(HOMESTEAD_MAP_HEIGHT);
      for (let ty = acre.ty; ty < acre.ty + acre.height; ty += 1) {
        for (let tx = acre.tx; tx < acre.tx + acre.width; tx += 1) {
          const key = `${tx},${ty}`;
          expect(seen.has(key), `${acre.id} overlaps at ${key}`).toBe(false);
          seen.add(key);
        }
      }
    }
  });

  it("covers every wild tile except the loose ones", () => {
    const loose = new Set(LOOSE_WILD_TILES.map((tile) => `${tile.tx},${tile.ty}`));
    const uncovered = wildTiles().filter((tile) => !acreAtMapTile(tile.tx, tile.ty) && !loose.has(`${tile.tx},${tile.ty}`));
    expect(uncovered).toEqual([]);
    for (const tile of LOOSE_WILD_TILES) {
      expect(isWildMapTile(tile.tx, tile.ty)).toBe(true);
      expect(acreAtMapTile(tile.tx, tile.ty)).toBeNull();
    }
  });
});

describe("who may build where", () => {
  const west = ACRES[0];
  const wildInWest = wildTiles().find((tile) => acreAtMapTile(tile.tx, tile.ty)?.id === west.id);

  it("asks for the deed on wild ground that is not owned", () => {
    const gate = acreGate(wildInWest!.tx, wildInWest!.ty, new Set());
    expect(gate).toMatchObject({ ok: false, reason: "not_owned" });
    if (!gate.ok) expect(acreGateMessage(gate)).toBe(ACRE_NOT_YOURS);
  });

  it("lets a farm build on an acre it owns, and only that acre", () => {
    expect(acreGate(wildInWest!.tx, wildInWest!.ty, new Set([west.id]))).toEqual({ ok: true });
    const other = wildTiles().find((tile) => acreAtMapTile(tile.tx, tile.ty)?.id === ACRES[1].id)!;
    expect(acreGate(other.tx, other.ty, new Set([west.id]))).toMatchObject({ ok: false, reason: "not_owned" });
  });
});

describe("price and upkeep", () => {
  it("starts cheap and climbs on every axis", () => {
    const first = acrePrice(0);
    expect(first).toEqual({ gold: 300, wood: 15, stone: 5 });
    let previous = first;
    for (let owned = 1; owned < ACRES.length; owned += 1) {
      const next = acrePrice(owned);
      expect(next.gold).toBeGreaterThan(previous.gold);
      expect(next.wood).toBeGreaterThan(previous.wood);
      expect(next.stone).toBeGreaterThanOrEqual(previous.stone);
      previous = next;
    }
  });

  it("asks for less Stone over every acre than the wild land holds, with room for the machines", () => {
    let total = 0;
    for (let owned = 0; owned < ACRES.length; owned += 1) total += acrePrice(owned).stone;
    const boulder = LAND_OBSTACLE_DEFS.boulder;
    const held = LAND_OBSTACLES.cropfields.filter((o) => o.kind === "boulder").length * (boulder.perHit * boulder.hits + boulder.clearBonus);
    const machineStone = (["feed_silo", "cellar", "smelter"] as const).reduce(
      (sum, kind) => sum + (MACHINE_CATALOGUE[kind].materials ?? []).filter((m) => m.item === "stone").reduce((n, m) => n + m.quantity, 0),
      0,
    );
    expect(held).toBeGreaterThan(0);
    expect(machineStone).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(held - machineStone);
    expect(acrePrice(ACRES.length - 1).stone).toBeGreaterThan(acrePrice(0).stone);
  });

  it("prices the next acre off everything owned, grandfathered too, and runs out", () => {
    const view = acresView([
      { id: ACRES[1].id, source: "grandfathered" },
      { id: ACRES[0].id, source: "bought" },
    ]);
    expect(view.owned).toEqual([ACRES[0].id, ACRES[1].id]);
    expect(view.price).toEqual(acrePrice(2));
    expect(view.upkeepEach).toBe(ACRE_UPKEEP_GOLD);
    expect(acresView(ACRES.map((acre) => ({ id: acre.id, source: "bought" as const }))).price).toBeNull();
  });
});
