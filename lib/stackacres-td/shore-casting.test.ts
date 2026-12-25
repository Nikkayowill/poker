import { describe, expect, it } from "vitest";
import { HOMESTEAD_DOCK_END } from "./field";
import { findPath } from "./movement";
import { CAST_MAX_REACH, CAST_MIN_REACH } from "./fishing-cast";
import { nearestShoreSpot, shoreAt, shoreReach } from "./shore-casting";

const TILE = 16;
/** A lake across the west: water on tiles 0..5, dry ground from tile 6 east. */
const lake = (x: number): boolean => x >= 0 && x < 6 * TILE;
const water = (x: number): boolean => lake(x);

describe("shoreAt", () => {
  it("finds water a step to the left of dry ground", () => {
    const shore = shoreAt(water, { x: 6 * TILE + 8, y: 40 });
    expect(shore?.side).toBe("left");
    expect(shore?.near).toBeLessThanOrEqual(12);
  });

  it("finds nothing from well inland", () => {
    expect(shoreAt(water, { x: 12 * TILE, y: 40 })).toBeNull();
  });

  it("ignores a puddle too thin to land in", () => {
    expect(shoreAt((x) => x >= 90 && x < 96, { x: 100, y: 0 })).toBeNull();
  });

  it("takes the nearer side, and the preferred one on a tie", () => {
    const both = (x: number) => x < 40 || x >= 80;
    expect(shoreAt(both, { x: 44, y: 0 })?.side).toBe("left");
    expect(shoreAt(both, { x: 76, y: 0 })?.side).toBe("right");
    const tie = (x: number) => x < 45 || x >= 52;
    expect(shoreAt(tie, { x: 48, y: 0 }, "right")?.side).toBe("right");
    expect(shoreAt(tie, { x: 48, y: 0 }, "left")?.side).toBe("left");
  });
});

describe("shoreAt north and south", () => {
  /** A lake across the north: water above y 96, dry ground below it. */
  const north = (_x: number, y: number): boolean => y < 96;
  it("casts north from the south shore", () => {
    const shore = shoreAt(north, { x: 200, y: 104 });
    expect(shore?.side).toBe("up");
  });

  it("casts south from the north shore", () => {
    const south = (_x: number, y: number): boolean => y >= 120;
    expect(shoreAt(south, { x: 200, y: 112 })?.side).toBe("down");
  });

  it("keeps the float on the water going north", () => {
    const shore = shoreAt(north, { x: 200, y: 104 });
    if (!shore) throw new Error("no shore");
    for (const usual of [CAST_MIN_REACH, CAST_MAX_REACH]) {
      expect(north(200, 104 - shoreReach(shore, usual))).toBe(true);
    }
  });

  it("settles a tie for the way he is facing", () => {
    const corner = (x: number, y: number): boolean => x < 96 || y < 96;
    expect(shoreAt(corner, { x: 100, y: 102 }, "up")?.side).toBe("up");
    expect(shoreAt(corner, { x: 100, y: 102 }, "left")?.side).toBe("left");
  });
});

describe("shoreReach", () => {
  it("keeps the float in the water whatever the power", () => {
    const shore = shoreAt(water, { x: 6 * TILE + 8, y: 40 });
    if (!shore) throw new Error("no shore");
    for (const usual of [CAST_MIN_REACH, 50, CAST_MAX_REACH]) {
      const landed = 6 * TILE + 8 - shoreReach(shore, usual);
      expect(lake(landed)).toBe(true);
    }
  });

  it("stops short of the far bank on a narrow stream", () => {
    const stream = (x: number) => x >= 40 && x < 72;
    const shore = shoreAt(stream, { x: 76, y: 0 });
    if (!shore) throw new Error("no shore");
    expect(stream(76 - shoreReach(shore, CAST_MAX_REACH))).toBe(true);
  });
});

describe("nearestShoreSpot", () => {
  const open = (tx: number) => tx >= 6;
  it("walks inland ground up to the edge", () => {
    const spot = nearestShoreSpot({ x: 9 * TILE, y: 40 }, TILE, open, water);
    expect(spot).toEqual({ x: 6 * TILE + 8, y: 40 - (40 % TILE) + 8 });
  });

  it("is null when there is no water in range", () => {
    expect(nearestShoreSpot({ x: 30 * TILE, y: 40 }, TILE, open, water)).toBeNull();
  });
});

describe("the Homestead dock", async () => {
  const { readFileSync } = await import("node:fs");
  const area = JSON.parse(readFileSync("public/stackacres-td/areas/homestead/area.json", "utf8")) as {
    tile: number;
    blocked: [number, number][];
    ambient: { pond: [number, number][] };
    props: { tag?: string; flat?: boolean }[];
  };
  const blocked = new Set(area.blocked.map(([tx, ty]) => `${tx},${ty}`));
  const pond = new Set(area.ambient.pond.map(([tx, ty]) => `${tx},${ty}`));
  const inPond = (x: number, y: number) => pond.has(`${Math.floor(x / area.tile)},${Math.floor(y / area.tile)}`);

  it("can be walked from the land out to the cast spot", () => {
    for (const ty of [6, 7, 8, 9, 10, 11]) expect(blocked.has(`24,${ty}`), `tile 24,${ty}`).toBe(false);
  });

  it("is reachable on foot from the farmhouse door", () => {
    const grid = { width: 64, height: 52, tile: area.tile, blocked: new Set(area.blocked.map(([tx, ty]) => `${tx},${ty}`)) };
    const path = findPath(grid, { x: 472, y: 408 }, HOMESTEAD_DOCK_END);
    const last = path[path.length - 1];
    expect(last).toEqual(HOMESTEAD_DOCK_END);
  });

  it("is drawn under the farmer", () => {
    expect(area.props.find((p) => p.tag === "dock")?.flat).toBe(true);
  });

  it("has water to cast into from its far end", () => {
    expect(shoreAt(inPond, HOMESTEAD_DOCK_END)).not.toBeNull();
  });

  it("has a bank to cast from along the pond", () => {
    expect(nearestShoreSpot({ x: 12 * TILE, y: 9 * TILE }, TILE, (tx, ty) => !blocked.has(`${tx},${ty}`) && !pond.has(`${tx},${ty}`), inPond)).not.toBeNull();
  });
});
