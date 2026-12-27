/**
 * StackAcres as a place rather than a grid: which district a stock kind
 * belongs to, and where its units stand.
 *
 * Everything here is pure world-unit data and arithmetic, so it can be tested
 * without a renderer. The map the player walks is drawn by lib/stackacres-td.
 *
 * There is no plot grid: a unit you own (./units.ts) has no position of its
 * own. `stockZone` says which district a kind belongs to and `growAreaBounds`
 * says where in that district its units stand.
 */

import { STACKACRES_STOCK, type StackAcresStock } from "./catalogue";
import { type ZoneId } from "./zones";
// ./soil.ts takes only types back from here, so there is no import cycle.
import { soilSlotSpot, type SoilMap } from "./soil";
// Another strict leaf (it imports nothing at all), so this is a plain value
// import with no cycle to worry about. Holds the Farmstead yard's offset --
// see ./yard.ts on why sixty literals are wrapped rather than rewritten.
import { CROP_FIELD, yardRect } from "./yard";

/** One art unit, in device pixels of the baked vector art at zoom 1. */
export const STACKACRES_TILE = 16;

/**
 * A baking dimension only, not a world-geometry one any more. The isometric
 * pass already replaced the flat plot-cell ground painters (`mown`/`soil`/
 * `straw`/`muckbed`/`wild` in stackacres-art.ts) with diamond Graphics fills
 * drawn straight from their RAMPS colours -- those five painters have not
 * been drawn onto anything since, only baked -- and this migration removes
 * the plot cell those painters were ever sized to. Kept as a plain constant
 * so stackacres-art.ts's `CELL` still resolves; touching those five painters
 * is a separate, pre-existing cleanup, not part of this change.
 */
export const STACKACRES_CELL_TILES = 5;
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

/* ------------------------------------------------------------------ */
/* Where a kind lives, and where its units stand                       */
/* ------------------------------------------------------------------ */

/**
 * Which district a stock kind belongs to.
 *
 *   hen                        -- Hen Haven (the cheap starter tier)
 *   all 16 crops               -- the Farmstead, in the Crop Fields
 *                                  (`CROP_FIELD`/`CROP_FIELD_BEDS` below).
 *                                  The 22 CraftPix crops that used to stand
 *                                  here are gone (2026-09-12); the 16
 *                                  Gr8FarmPack crops replace them outright at
 *                                  this same zone.
 *   pig                        -- the Fold (labelled Sheep Pens)
 *   cattle                     -- Cattle Pasture
 *
 * THE HENS LEFT HOME in the 2026-09-07 map re-lay; THE CROP FIELDS CAME BACK
 * in the 2026-09-08 restructure's district merge (see ./zones.ts's own
 * header). Between those two passes `farmstead` appeared nowhere in this
 * record at all -- it kept the house, the barn, the pond, Ray and the
 * greenhouse, and no stock. It is back now because the Crop Fields are
 * not a district of their own any more; `stocksInZone("farmstead")` is no
 * longer the empty list `paintDistrictBoundary` (stackacres-scene.ts) grew a
 * guard for -- that guard is now dead for `farmstead` specifically, though
 * still live for the wild districts, which hold no stock either.
 */
const STOCK_ZONE: Readonly<Record<StackAcresStock, ZoneId>> = {
  hen: "henhaven",
  // All 16 crops: the Farmstead's own Crop Fields -- the only ground with
  // soil beds.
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
  // Market animals stand in the yard like the herd; their districts only
  // say which pen list they show up in.
  hog: "wallow",
  steer: "oxfields",
};

export function stockZone(stock: StackAcresStock): ZoneId {
  return STOCK_ZONE[stock];
}

/** Every stock kind sold/kept in this district -- the complement of
 *  `stockZone`, and the whole answer to "what does the sidebar's buy section
 *  show here". Replaces market.ts's old, since-drifted `STACKACRES_STALLS`
 *  (it predated the pen-zoning pass and had cattle at the Long Meadow and
 *  crops at Ox Fields -- the opposite of where the pens actually stand);
 *  `stockZone` is the one true mapping now, and this is just its reverse. */
export function stocksInZone(zone: ZoneId): StackAcresStock[] {
  return STACKACRES_STOCK.filter((stock) => STOCK_ZONE[stock] === zone);
}

/**
 * Top-left corner of each district's grow area, in world units -- where its
 * units stand and wander. Hand-placed to clear what is already standing in
 * each district (the barn, the pond, the roads, the districts' own scenery);
 * these are the exact boxes the pen-zoning pass placed its four 2x2 plot
 * blocks in, kept as literals rather than re-derived, since re-fitting them
 * against everything else already screenshotted correctly there.
 */
const GROW_AREA: Readonly<Record<ZoneId, WorldRect>> = {
  // The Farmstead keeps its old Hen Coop block as a rect, moved with the yard,
  // even though the hens now live at Hen Haven. Two reasons, and the second is
  // the load-bearing one: `farmsteadClutter` in ./props.ts excludes this box so
  // the yard's litter never piles up in the middle of it, and every consumer of
  // `growAreaBounds` is typed on a TOTAL record -- making it partial would
  // ripple into wildlife.ts's fence walk, the defense store and the scene for
  // no gain. UNCHANGED by the 2026-09-08 district merge that folded the Crop
  // Fields into this same district: this box is still just the yard's own
  // clutter exclusion, and stays that way on purpose rather than growing to
  // also cover the Crop Fields -- see `CROP_FIELD_BEDS` below, which is that
  // box now, kept separate so a stray hay bale can never spawn among the beds.
  // `stocksInZone("farmstead")` is no longer empty since that merge (the 22
  // crops moved here too), but nothing SPAWNS in this particular rect.
  farmstead: yardRect(170, 200, 160, 160),
  // THE PACKED GRID (2026-09-09, Kayo's Grid Bench layout). Every pen below
  // sits on a 32-unit cell lattice anchored on the Crop Fields' own beds
  // (`CROP_FIELD_BEDS`, x -192..192, y -192..192, the bench's 12x12 block),
  // and each one's edge IS the edge of a 32-wide road: the
  // north road runs y -288..-256, the south road y 256..288, the middle road
  // x -288..-256 and the east road x 256..288. No district has open ground
  // between its pen and the road any more; ./zones.ts's `bounds` are each
  // pen plus 16, so neighbours meet on a road's centreline.
  //
  // Hen Haven, on the north road over the beds' west third. Same 128 pen.
  henhaven: { x: -192, y: -416, width: 128, height: 128 },
  // Cattle Pasture, on the south road under the beds' east half. Same 192.
  oxfields: { x: 0, y: 288, width: 192, height: 192 },
  // The Fold, on the east road level with the beds' top. Same 128. Wild as of
  // 2026-09-28 (see ./sectors.ts's `SectorState`) -- like Cattle Pasture
  // above, this box stays reserved rather than removed, since the record has
  // to stay total and the district is still a real, Gold-priced sector.
  wallow: { x: 288, y: -256, width: 128, height: 128 },
};

/**
 * THE ONE BOX SIZED IN WHOLE SOIL BEDS, and it has to stay that way. A bed is
 * `SOIL_TILE` (16) square and only placeable where it fits ENTIRELY inside
 * this rect, so both `CROP_FIELD`'s corner and its 512 extent have to stay
 * multiples of 16 for the field to tile exactly with no bed overhanging the
 * fence. soil.test.ts holds the divisibility so this cannot regress.
 *
 * Used to be `GROW_AREA.meadow` -- the Crop Fields' own grow area, back when
 * they were their own district. The 2026-09-08 merge folded that district
 * into the Farmstead, but `GROW_AREA` (above) stays keyed one rect per
 * `ZoneId` and the Farmstead's own entry there is still just the yard's Hen
 * Coop remnant (see its own comment) -- so the bed lattice needed a home of
 * its own, decoupled from the zone system entirely, the same way
 * `WHEAT_FIELD` below already is. Every caller that used to read
 * `growAreaBounds("meadow")` -- the starter-tile anchor, the soil-placement
 * boundary check, the scene's own touches-the-field test -- reads this
 * directly now.
 *
 * SAME RECT AS `CROP_FIELD` (./yard.ts) now, edge to edge. This used to be a
 * 64-unit inset, leaving a bare grass collar around the beds; Kayo wanted
 * that collar plantable too (2026-09-11), and nothing else was actually
 * drawing a fence or scattering clutter along it (`paintDistrictBoundary`
 * paints no boundary for the Crop Fields, and `farmsteadClutter` scatters a
 * different box entirely -- the yard's Hen Coop remnant, not this one), so
 * the inset was purely decorative headroom nobody asked for. Widening this
 * to the full field is a one-line change precisely because it was the only
 * thing gating placement: `placeStackAcresSoilTile` (server) reads this rect
 * directly, and `soilTileInCropFieldBeds` below -- the `inBounds` every
 * `planSoilGroupRelocation` call passes in, client and server alike -- is
 * just this same rect's own "does this tile fit entirely inside" check.
 */
export const CROP_FIELD_BEDS: WorldRect = {
  x: CROP_FIELD.x,
  y: CROP_FIELD.y,
  width: CROP_FIELD.width,
  height: CROP_FIELD.height,
};

/** Where a pen's feed goes: the middle of its walkable ground. The scene
 *  draws the trough here and the feed drag drops onto it. */
export function penFeedSpot(zone: ZoneId): WorldPoint {
  const r = growAreaInterior(zone);
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

/** Where a district's units stand: the fenced boundary the scene draws once
 *  per district, and the box every one of that district's animals wanders
 *  inside (crops sit at a fixed spot within the same box). */
export function growAreaBounds(zone: ZoneId): WorldRect {
  return GROW_AREA[zone];
}

/** The walkable interior, inset from the fence/rail the scene draws around
 *  `growAreaBounds`. Narrower than a naive "inset the whole area" because the
 *  vector fence and trough take real room at the box's own edge. */
export function growAreaInterior(zone: ZoneId): WorldRect {
  const area = GROW_AREA[zone];
  return { x: area.x + 12, y: area.y + 30, width: area.width - 24, height: area.height - 42 };
}

/* ------------------------------------------------------------------ */
/* Animals                                                             */
/* ------------------------------------------------------------------ */

/** A source of numbers in [0, 1). Injected so a test can make it boring. */
export type Random = () => number;

function pointWithin(bounds: WorldRect, random: Random): WorldPoint {
  return {
    x: bounds.x + random() * bounds.width,
    y: bounds.y + random() * bounds.height,
  };
}

/**
 * The longest frame anything on this map will integrate in one step. A phone
 * coming back from a background tab hands the scene one enormous delta, and
 * nothing it drives -- an animal, the farmhand, the weather clock -- moved
 * for that whole time either. Shared here (rather than as a private copy per
 * file) since a retune of the safety margin should only ever touch one place;
 * see `clampFrameMs`.
 */
export const MAX_FRAME_MS = 250;

/** A raw frame delta, clamped to `MAX_FRAME_MS` and floored at zero. Still in
 *  milliseconds -- a caller stepping a value that integrates in seconds
 *  divides by 1000 itself (see farmhand-path.ts's `frameSeconds`); one that
 *  accumulates a held-ms clock, like `stepWeather`, uses it as-is. */
export function clampFrameMs(dtMs: number): number {
  return Math.max(0, Math.min(dtMs, MAX_FRAME_MS));
}

/**
 * A deterministic random source, so a unit's spot -- or a patch of open
 * world -- is the same every time it is drawn. Mulberry32: tiny, good enough
 * for placing bushes and standing crops, and the same function every other
 * seeded thing in this codebase reaches for.
 */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A stable hash of a unit's own id, for seeding its fixed spot (a crop) or
 * its initial wander state (an animal) --
 * the same unit renders in the same place every time it is drawn, without
 * the server needing to store a position at all.
 */
export function seedFromId(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** What `cropSpot` needs to put a crop on the player's own soil rather than
 *  scattering it: the placed tiles, and this crop's FIXED slot, when it has
 *  one. Optional at the call site -- see `cropSpot`. */
export interface CropPlacement {
  soil: SoilMap;
  /**
   * This crop's fixed planting slot (`homestead_units.soil_slot`), or null
   * when it has none.
   *
   * THE ONLY WAY A CROP STANDS ON A TILE (2026-09-10). This used to be
   * optional, with a rank-hash fallback (`soilSlotSpotForRank`, since
   * deleted) standing in for a crop with no slot -- packing it onto
   * whichever bed its hash landed on, wrapping past capacity rather than
   * refusing. That is exactly how two, or five, crops ended up standing on
   * the same three tiles: the fallback never asked whether the bed it
   * guessed was already somebody's. `assignSoilSlot` in
   * stackacres-service.ts now refuses to sow a crop with no free bed, so
   * every crop sown from here on carries a real slot; a null one here means
   * this crop genuinely has none (a row from before that gate shipped) and
   * `cropSpot` scatters it off the lattice instead of guessing a tile for
   * it.
   */
  slot: number | null;
}

/**
 * A crop's fixed spot -- it does not wander, so all it needs is one stable
 * point.
 *
 * TWO BEHAVIOURS, and which one you get is the whole point of this function.
 * Given a `placement` naming a real `slot`, a crop stands dead centre of the
 * one tile that slot owns (see ./soil.ts) -- never shared with another crop,
 * because a slot is never handed out twice (`assignSoilSlot`'s own guard).
 * Given nothing, a placement with no soil to stand on, or a placement whose
 * `slot` is null, it falls back to the old hash-scatter inside the
 * district's grow area.
 *
 * The fallback is not dead code and is not a deprecation path. It is what
 * still places a MUCKED unit, and a mucked unit may be LIVESTOCK: a hog that
 * has stopped wandering has to park somewhere, it has no soil tile of its
 * own, and scattering it inside the pen is exactly right for it. It is also
 * what every existing caller and test that has no soil map keeps getting,
 * which is why the parameter is optional rather than required, and what a
 * crop with no fixed slot at all now always gets -- see `CropPlacement.slot`.
 *
 * Note what this function is NOT doing: it is not deciding whether a unit is
 * an animal. A WANDERING animal never reaches here at all -- it spawns and
 * walks inside `growAreaInterior`.
 *
 * `zone` is `"farmstead"` for every crop, since the 2026-09-08 district
 * merge -- see `STOCK_ZONE`'s own header. That is exactly why the fallback
 * cannot simply be `growAreaInterior(zone)` any more: `GROW_AREA.farmstead`
 * is the yard's own Hen Coop remnant, not the Crop Fields, and scattering an
 * un-slotted crop there would park it at the barn door. `CROP_FIELD_BEDS` is
 * the box that actually is the Crop Fields' own ground, so a crop with no
 * placement falls back there specifically; every other zone still falls back
 * to its own `growAreaInterior`, unchanged.
 */
export function cropSpot(zone: ZoneId, unitId: string, placement?: CropPlacement): WorldPoint {
  if (placement && placement.slot !== null) {
    const at = soilSlotSpot(placement.soil, placement.slot);
    if (at) return at;
  }
  const random = seededRandom(seedFromId(unitId));
  if (zone === "farmstead") return pointWithin(CROP_FIELD_BEDS, random);
  return pointWithin(growAreaInterior(zone), random);
}

/**
 * How much further out the camera frames a district's arrival window once
 * the signpost has collapsed into the compass quick-nav (see
 * stackacres-destinations.tsx): the screen that rail used to cover is map
 * again, and the frame grows to fill it rather than leaving the same shot
 * with a margin of grass around it.
 */
export const HUD_VIEW_EXPANSION = 1.1;

/**
 * Clamped to 0..1, and NaN-safe: a non-finite input (a stray 0/0 upstream)
 * returns 0 rather than propagating NaN through everything that reads this,
 * which is the whole reason this lives here once now rather than as one of
 * four private near-duplicates across lib/stackacres/ -- this file's own
 * previous copy was the one that quietly let NaN through both comparisons.
 */
export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
