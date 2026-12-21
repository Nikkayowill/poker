import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TRUCK_DRIVE_HOURS, TRUCK_ROUTES, alongPath, truckFootprint, truckPoseAt, type TruckFacing } from "./supply-truck";

interface Area {
  width: number;
  height: number;
  tile: number;
  spawn: { x: number; y: number };
  blocked: [number, number][];
  props: { blocks: [number, number][] }[];
}

function load(name: string): { area: Area; shut: Set<string> } {
  const area = JSON.parse(readFileSync(`public/stackacres-td/areas/${name}/area.json`, "utf8")) as Area;
  const shut = new Set([...area.blocked, ...area.props.flatMap((p) => p.blocks)].map(([x, y]) => `${x},${y}`));
  return { area, shut };
}

function reachable(area: Area, shut: Set<string>): Set<string> {
  const start = `${Math.floor(area.spawn.x / area.tile)},${Math.floor(area.spawn.y / area.tile)}`;
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const [x, y] = queue.shift()!.split(",").map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (nx < 0 || ny < 0 || nx >= area.width || ny >= area.height || shut.has(key) || seen.has(key)) continue;
      seen.add(key);
      queue.push(key);
    }
  }
  return seen;
}

/** The map tiles under the truck's wheels at a point, facing a way. */
function under(area: Area, at: { x: number; y: number }, facing: TruckFacing): string[] {
  const foot = truckFootprint(facing);
  const t = area.tile;
  const out: string[] = [];
  for (let tx = Math.floor((at.x - foot.halfW) / t); tx <= Math.floor((at.x + foot.halfW - 1) / t); tx++) {
    for (let ty = Math.floor((at.y - foot.up) / t); ty <= Math.floor((at.y + foot.down - 1) / t); ty++) {
      if (tx >= 0 && ty >= 0 && tx < area.width && ty < area.height) out.push(`${tx},${ty}`);
    }
  }
  return out;
}

describe("the Supply Truck's routes", () => {
  for (const name of ["homestead", "city"] as const) {
    const route = TRUCK_ROUTES[name];
    const { area, shut } = load(name);

    it(`starts off the ${name} map, so it drives into view rather than appearing`, () => {
      expect(under(area, route.path[0], alongPath(route.path, 0).facing)).toEqual([]);
    });

    it(`drives the ${name} on clear road, over nothing that stands there`, () => {
      const hits = new Set<string>();
      for (let share = 0; share <= 1; share += 0.002) {
        const { at, facing } = alongPath(route.path, share);
        // A turn swings the body round a corner for a moment; the legs between are what must be clear.
        const nearCorner = route.path.slice(1, -1).some((p) => Math.hypot(p.x - at.x, p.y - at.y) < 56);
        if (nearCorner) continue;
        for (const key of under(area, at, facing)) {
          const [x, y] = key.split(",").map(Number);
          // The map's own edge is a wall to walk into, not something on the road; the truck drives out through it.
          const edge = x === 0 || y === 0 || x === area.width - 1 || y === area.height - 1;
          if (shut.has(key) && !edge) hits.add(key);
        }
      }
      expect([...hits]).toEqual([]);
    });

    it(`leaves a spot to load it from on the ${name} that the farmer can walk to`, () => {
      const parked = new Set(under(area, route.path[route.path.length - 1], alongPath(route.path, 1).facing));
      const stand = `${Math.floor(route.stand.x / area.tile)},${Math.floor(route.stand.y / area.tile)}`;
      for (const key of parked) shut.add(key);
      expect(parked.has(stand)).toBe(false);
      expect(reachable(area, shut).has(stand)).toBe(true);
    });
  }
});

describe("the Supply Truck's day", () => {
  const route = TRUCK_ROUTES.city;

  it("is gone before it arrives and after it leaves", () => {
    expect(truckPoseAt(route, 6.9, 7, 18)).toBeNull();
    expect(truckPoseAt(route, 18, 7, 18)).toBeNull();
  });

  it("comes in from the start of its route, parks, and goes back out the way it came", () => {
    expect(truckPoseAt(route, 7, 7, 18)).toEqual({ at: route.path[0], facing: "left", parked: false });
    expect(truckPoseAt(route, 7 + TRUCK_DRIVE_HOURS, 7, 18)).toMatchObject({ at: route.path[3], facing: "left", parked: true });
    expect(truckPoseAt(route, 12, 7, 18)?.parked).toBe(true);
    const leaving = truckPoseAt(route, 18 - TRUCK_DRIVE_HOURS / 2, 7, 18);
    expect(leaving?.parked).toBe(false);
    // a thousandth of an hour from the end it is the same fraction of the road short of the start
    const pathLength = route.path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - route.path[i].x, p.y - route.path[i].y), 0);
    const nearlyGone = truckPoseAt(route, 18 - 0.001, 7, 18)!;
    expect(nearlyGone.facing).toBe("right");
    expect(Math.hypot(nearlyGone.at.x - route.path[0].x, nearlyGone.at.y - route.path[0].y)).toBeLessThan(pathLength * 0.005);
  });

  it("turns to face each leg of the road", () => {
    // the middle of the road's second leg, the one that runs down the east street
    const legs = route.path.slice(1).map((p, i) => Math.hypot(p.x - route.path[i].x, p.y - route.path[i].y));
    const total = legs.reduce((a, b) => a + b, 0);
    const midSecond = (legs[0] + legs[1] / 2) / total;
    expect(alongPath(route.path, midSecond).facing).toBe("down");
    expect(alongPath([...route.path].reverse(), 1 - midSecond).facing).toBe("up");
  });
});
