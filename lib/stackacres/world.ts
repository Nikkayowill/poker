/** StackAcres as a place: which district a stock kind belongs to, and where its units stand. */

import { hashString, mulberry32 } from "@/lib/seeded-random";
import { STACKACRES_STOCK, type StackAcresStock } from "./catalogue";
import { type ZoneId } from "./zones";
import { soilSlotSpot, type SoilMap } from "./soil";
import { CROP_FIELD, yardRect } from "./yard";

export const STACKACRES_TILE = 16;

const STACKACRES_CELL_TILES = 5;
export const STACKACRES_CELL = STACKACRES_TILE * STACKACRES_CELL_TILES;

export interface WorldRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WorldPoint {
  x: number;
  y: number;
}

const STOCK_ZONE: Readonly<Record<StackAcresStock, ZoneId>> = {
  hen: "henhaven",
  lettuce: "farmstead",
  spinach: "farmstead",
  radish: "farmstead",
  onion: "farmstead",
  carrot: "farmstead",
  potato: "farmstead",
  cabbage: "farmstead",
  broccoli: "farmstead",
  pepper: "farmstead",
  bell_pepper: "farmstead",
  celery: "farmstead",
  green_bean: "farmstead",
  tomato: "farmstead",
  corn: "farmstead",
  eggplant: "farmstead",
  wheat: "farmstead",
  pig: "wallow",
  cattle: "oxfields",
  hog: "wallow",
  steer: "oxfields",
};

export function stockZone(stock: StackAcresStock): ZoneId {
  return STOCK_ZONE[stock];
}

export function stocksInZone(zone: ZoneId): StackAcresStock[] {
  return STACKACRES_STOCK.filter((stock) => STOCK_ZONE[stock] === zone);
}

const GROW_AREA: Readonly<Record<ZoneId, WorldRect>> = {
  farmstead: yardRect(170, 200, 160, 160),
  henhaven: { x: -192, y: -416, width: 128, height: 128 },
  oxfields: { x: 0, y: 288, width: 192, height: 192 },
  wallow: { x: 288, y: -256, width: 128, height: 128 },
};

export const CROP_FIELD_BEDS: WorldRect = {
  x: CROP_FIELD.x,
  y: CROP_FIELD.y,
  width: CROP_FIELD.width,
  height: CROP_FIELD.height,
};

export function penFeedSpot(zone: ZoneId): WorldPoint {
  const r = growAreaInterior(zone);
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

export function growAreaInterior(zone: ZoneId): WorldRect {
  const area = GROW_AREA[zone];
  return { x: area.x + 12, y: area.y + 30, width: area.width - 24, height: area.height - 42 };
}

function pointWithin(bounds: WorldRect, random: () => number): WorldPoint {
  return {
    x: bounds.x + random() * bounds.width,
    y: bounds.y + random() * bounds.height,
  };
}

export const MAX_FRAME_MS = 250;

export function clampFrameMs(dtMs: number): number {
  return Math.max(0, Math.min(dtMs, MAX_FRAME_MS));
}

interface CropPlacement {
  soil: SoilMap;
  slot: number | null;
}

/** A slot's crop stands dead centre of the one tile that slot owns. */
export function cropSpot(zone: ZoneId, unitId: string, placement?: CropPlacement): WorldPoint {
  if (placement && placement.slot !== null) {
    const at = soilSlotSpot(placement.soil, placement.slot);
    if (at) return at;
  }
  const random = mulberry32(hashString(unitId));
  if (zone === "farmstead") return pointWithin(CROP_FIELD_BEDS, random);
  return pointWithin(growAreaInterior(zone), random);
}

export const HUD_VIEW_EXPANSION = 1.1;

/** NaN-safe: a non-finite input returns 0. */
export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
