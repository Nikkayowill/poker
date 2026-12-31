import { EMPIRE_MAP } from "@/lib/stackacres/empire-buildings";
import type { FishingGear } from "@/lib/stackacres/toolbelt";
import { shoreInDirection, shoreReach } from "./shore-casting";
import { bankReach, type FishingBank } from "./city-fishing";
import { HOMESTEAD_DOCK } from "./field";
import { BITE_DIP_PX, BOBBER_BOB_PX, CAST_MAX_REACH, CAST_MIN_REACH, CAST_SIDES, bobberSpot, castReach, castSideFor, clearOfBoats, type CastSide } from "./fishing-cast";
import { tileKey, type Point } from "./movement";

// Count area, not width, so narrow creeks qualify. A 4x4 pond is enough.
// The smallest shipped stretch between bridges has 35 open tiles.
const MIN_WATER_TILES = 16;
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

// Flood-fill once at area load. The City cuts planks out of its pond already.
// Homestead paints a dock over water and Far Field marks its two bridges
// and pier as both pond and walkable. Keep the ambient mask intact.
export function fishingWater(area: string, tile: number, pond: readonly (readonly number[])[]) {
  const remaining = new Set<string>();
  const dock = HOMESTEAD_DOCK;
  for (const [tx, ty] of pond) {
    if (area === "homestead" && tx * tile < dock.x + dock.width && (tx + 1) * tile > dock.x
      && ty * tile < dock.y + dock.height && (ty + 1) * tile > dock.y) continue;
    const key = tileKey(tx, ty);
    if (area === "empire" && !EMPIRE_MAP.blocked.has(key)) continue;
    remaining.add(key);
  }
  const tiles = new Set<string>();
  for (const [tx, ty] of pond) {
    if (!remaining.delete(tileKey(tx, ty))) continue;
    const body = [[tx, ty]];
    for (const [x, y] of body) {
      for (const [dx, dy] of NEIGHBOURS) {
        if (remaining.delete(tileKey(x + dx, y + dy))) body.push([x + dx, y + dy]);
      }
    }
    if (body.length >= MIN_WATER_TILES) {
      for (const [x, y] of body) tiles.add(tileKey(x, y));
    }
  }
  return { area, tile, tiles };
}

type Water = ReturnType<typeof fishingWater>;

// 37×23 open net and 5×8 float with a low anchor. Include rounding and
// the upward bob and bite dip so the rim stays off planks through the bite.
export function clearLanding(water: Water, spot: Point, gear: FishingGear): boolean {
  const w = gear === "net" ? 19 : 3;
  const top = (gear === "net" ? 12 : 6) + Math.ceil(BOBBER_BOB_PX);
  const bottom = (gear === "net" ? 12 : 3) + BITE_DIP_PX;
  const { tile, tiles, area } = water;
  if (!clearOfBoats(area, spot, w, top, bottom)) return false;
  for (let y = Math.floor((spot.y - top) / tile); y <= Math.floor((spot.y + bottom) / tile); y++) {
    for (let x = Math.floor((spot.x - w) / tile); x <= Math.floor((spot.x + w) / tile); x++) {
      if (!tiles.has(tileKey(x, y))) return false;
    }
  }
  return true;
}

export interface Landing { spot: Point; reach: number }

/** Resolve once per stance and tool. Search across the throw to skirt moorings
 * and jagged banks. Never extend past the far shore to satisfy a minimum cast. */
export function castLane(water: Water, from: Point, side: CastSide, gear: FishingGear, limit = CAST_MAX_REACH): Landing[] {
  const horizontal = side === "left" || side === "right";
  const lane: Landing[] = [];
  const dock = onDock(water, from);
  const north = dock && side === "up";
  const far = north ? Math.floor(from.y) : Math.min(limit, CAST_MAX_REACH);
  for (let reach = 12; reach <= far; reach += 2) {
    const centre = bobberSpot(from, side, reach);
    const spot = { ...centre };
    const spread = north ? 0 : Math.min(40, reach);
    // Straight ahead first, then alternate sides in two-pixel steps.
    for (let i = 0; i <= spread; i++) {
      const offset = i % 2 ? i + 1 : -i;
      if (horizontal) spot.y = centre.y + offset;
      else spot.x = centre.x + offset;
      if (clearLanding(water, spot, gear)) {
        lane.push({ spot, reach });
        break;
      }
    }
  }
  return lane;
}

export function landingAt(lane: readonly Landing[], power: number): Landing | null {
  if (!lane.length) return null;
  // Use the whole power bar even when planks or a boat rule out short throws.
  const far = lane[lane.length - 1].reach;
  const near = Math.min(far, Math.max(CAST_MIN_REACH, lane[0].reach));
  const target = castReach(power, near, far);
  let best = lane[0];
  for (const candidate of lane) {
    if (Math.abs(candidate.reach - target) < Math.abs(best.reach - target)) best = candidate;
    if (candidate.reach >= target) break;
  }
  return best;
}

function onDock(water: Water, at: Point) {
  const d = HOMESTEAD_DOCK;
  return water.area === "homestead" && at.x >= d.x && at.x < d.x + d.width && at.y >= d.y && at.y < d.y + d.height;
}

export type CastOptions = Partial<Record<CastSide, Record<FishingGear, Landing[]>>>;

export function castOptions(water: Water, at: Point, facing: CastSide, bank: FishingBank | null): CastOptions {
  const options: CastOptions = {};
  const add = (side: CastSide, limit?: number) => {
    const rod = castLane(water, at, side, "rod", limit);
    const net = castLane(water, at, side, "net", limit);
    if (rod.length || net.length) options[side] = { rod, net };
  };
  if (onDock(water, at)) {
    add("up");
    const side = castSideFor(at.x, HOMESTEAD_DOCK.x + HOMESTEAD_DOCK.width / 2);
    add(side);
    add(side === "left" ? "right" : "left");
  } else if (bank) {
    add(bank.side, bankReach(bank, CAST_MAX_REACH));
  } else if (water.tiles.size) {
    const wet = (x: number, y: number) => water.tiles.has(tileKey(Math.floor(x / water.tile), Math.floor(y / water.tile)));
    for (const side of [facing, ...CAST_SIDES.filter((s) => s !== facing)]) {
      const shore = shoreInDirection(wet, at, side);
      if (shore) add(side, shoreReach(shore, CAST_MAX_REACH));
    }
  }
  return options;
}

export function directions(options: CastOptions, gear: FishingGear): CastSide[] {
  return (Object.keys(options) as CastSide[]).filter((side) => options[side]?.[gear].length);
}

/** A press on open water picks a bearing. Distance still comes from the
 * power meter and every landing must come from an existing clear lane. */
export function castToward(water: Water, from: Point, at: Point, available: readonly CastSide[]): CastSide | null {
  if (available.length < 2 || !water.tiles.has(tileKey(Math.floor(at.x / water.tile), Math.floor(at.y / water.tile)))) return null;
  const dx = at.x - from.x;
  const dy = at.y - from.y;
  const side = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
  return available.includes(side) ? side : null;
}

/** Frame the complete throw between the power meter and the measured tackle
 * panel. Zoom is in canvas pixels per world unit, insets in CSS pixels. */
export function castFrame(feet: number, lane: Landing[], height: number, cssHeight: number, panel: number, zoom: number) {
  const top = Math.min(68, cssHeight * .17);
  const bottom = Math.min(panel, cssHeight * .56);
  let low = feet - 38;
  let high = feet + 6;
  for (const { spot } of lane) {
    low = Math.min(low, spot.y - 23);
    high = Math.max(high, spot.y + 16);
  }
  const dpr = height / cssHeight;
  const fit = Math.min(zoom, (cssHeight - bottom - top) * dpr / (high - low));
  return { zoom: fit, y: (low + high) / 2 + (bottom - top) * dpr / (2 * fit) };
}
