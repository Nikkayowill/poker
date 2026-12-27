/**
 * Placeable soil: the player-driven replacement for the one hardcoded,
 * district-sized dirt box the Crop Fields used to be.
 *
 * WHAT CHANGED AND WHY IT IS SHAPED THIS WAY. `paintAreaGround(area, "soil",
 * true)` painted one masked diamond over the whole of `growAreaBounds
 * ("meadow")` and every crop was scattered somewhere inside it by a hash of
 * its own row id. That gave a field with no rows, no edges the player chose,
 * and nothing to buy. This module replaces the box with a lattice of
 * individually placed tiles, and the scatter with a slot inside whichever
 * tile a crop landed on.
 *
 * ANIMALS ARE NOT AFFECTED, deliberately. A wandering animal never came
 * through `cropSpot` in the first place -- it spawns and walks inside
 * `growAreaInterior` (./world.ts) -- so
 * the "keep animals scattered, put crops on a grid" split is a split that
 * already existed at the call site and is preserved by not touching it. The
 * one place the two meet is a MUCKED unit, livestock or crop, which parks at
 * a fixed spot: see `cropSpot`'s own fallback in ./world.ts.
 *
 * NO PHASER, NO components/ IMPORT, and no VALUE import from ./world.ts.
 * The first two are the rule every lib/stackacres module follows so vitest
 * can reach the arithmetic. The third is what keeps this module a runtime
 * leaf: ./world.ts and ./zones.ts both import THIS file for values, so a
 * value import back the other way would be read before those files finished
 * evaluating and throw -- the same cycle ./zones.ts already
 * documents. Types come back across that line freely; they are erased.
 *
 * That leaf position is why nothing here hashes an id. Ranking a crop needs
 * `seedFromId`, which lives in ./world.ts, so the RANK arrives as a plain
 * number and the slot arithmetic is all this module does with it. There is
 * deliberately no second copy of that hash here -- this codebase has been
 * bitten by hand-copied constants before (STAKES_TIERS, the wager ladders).
 */

// A VALUE import, and safe: ./soil-tiers.ts imports nothing at all, so it is
// a strictly deeper leaf than this file and cannot close a cycle back.
import { toSoilTier, type SoilTier } from "./soil-tiers";
// TYPE-ONLY, and it has to stay that way. ./world.ts value-imports THIS
// file, so a value import back the other way is a runtime cycle: world.ts's
// bindings are still in their temporal dead zone while this module's body
// runs, and a top-level `STACKACRES_TILE * 4` here does not throw -- it
// quietly evaluates to NaN and every tile on the farm lands at NaN. The two
// constants that would otherwise come across this line are restated below
// and held to their sources by soil.test.ts.
import type { WorldPoint, WorldRect } from "./world";

/* ------------------------------------------------------------------ */
/* The lattice                                                         */
/* ------------------------------------------------------------------ */

/**
 * One soil tile's side, in world units: one of ./world.ts's art units --
 * the same lattice ./sprinklers.ts already snaps to.
 *
 * ONE TILE, ONE PLANT, deliberately -- this USED TO be 4 art units holding a
 * dozen planting squares under one furrowed bed (`addSoilSlot`, since
 * deleted), bought and grown one square at a time. That indirection made
 * dragging soil down feel like buying real estate rather than planting: a
 * player wanted to drop a seed on the tile their thumb was over, not fill a
 * bed's twelfth square. Matching the base lattice means a drag across N tiles
 * plants N tiles, one placement per grid cell, the same way `place-pipe`
 * already works one tile at a time.
 *
 * WRITTEN AS A LITERAL, not as `STACKACRES_TILE`, for the cycle reason on
 * the import above. soil.test.ts holds the two equal, so this cannot drift.
 */
export const SOIL_TILE = 16;

/** A tile's place on the lattice. Integer coordinates, NOT world units. */
export interface SoilTileCoord {
  tx: number;
  ty: number;
}

/** Where a tile came from. `"starter"` no longer occurs -- free starter beds
 *  were removed, see the file's "starter kit" section -- but the value stays
 *  in the union rather than being narrowed away: a legacy in-memory tile
 *  built before that removal, or a future free grant, should still type-check
 *  as a `SoilTile`. Nothing renders differently by origin today either way. */
export type SoilTileOrigin = "starter" | "purchased";

export interface SoilTile extends SoilTileCoord {
  /**
   * Placement sequence, and THE BED'S SLOT -- the number a crop's `soilSlot`
   * holds to name this bed (see `soilSlotTile`). Monotonic per farm and
   * never reused (`nextSoilOrder`), so a bed keeps it for life: adding beds
   * cannot renumber the ones already standing, and removing one cannot
   * either.
   */
  order: number;
  origin: SoilTileOrigin;
  /**
   * What the bed is made of (./soil-tiers.ts). OPTIONAL, and read through
   * `soilTileTier` rather than directly: a starter tile had no stored tier at
   * all (starter tiles were never persisted, and are gone now -- see the
   * file's "starter kit" section), and every row written before the tier
   * column existed has none either. Both
   * cases mean `SOIL_DEFAULT_TIER`, which is what those beds have always
   * been. Left optional rather than defaulted at every construction site so
   * that the dozens of existing `{ tx, ty, order, origin }` literals -- most
   * of them in tests about geometry, which the tier does not touch -- stay
   * valid and keep meaning "a plain bed".
   */
  tier?: SoilTier;
  /** Set by a bean harvest, spent by the next sow (./soil-enrich.ts). Optional like `tier`. */
  enriched?: boolean;
}

/** The tier of a bed, with the absent case resolved. Always use this rather
 *  than reading `.tier`, so a starter tile and a legacy row cannot read as
 *  `undefined` at a call site doing arithmetic with the multiplier. */
export function soilTileTier(tile: Pick<SoilTile, "tier">): SoilTier {
  return toSoilTier(tile.tier);
}

/**
 * Every placed tile, keyed `"tx,ty"`.
 *
 * A Map rather than an array because every hot path here is a coordinate
 * lookup, which an array would turn into a scan.
 */
export type SoilMap = Map<string, SoilTile>;

export function soilTileKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

/**
 * Which tile a world point falls on. Floor-divided, not truncated, for the
 * reason `meadowTileAt` states in ./zones.ts: truncation collapses the tile
 * at -0.5 and the one at 0.5 into a single cell, and this lattice runs
 * through negative world space (the Fold sits at x -320).
 */
export function soilTileAt(x: number, y: number): SoilTileCoord {
  return { tx: Math.floor(x / SOIL_TILE), ty: Math.floor(y / SOIL_TILE) };
}

/** The world square a tile covers. */
export function soilTileRect(tx: number, ty: number): WorldRect {
  return { x: tx * SOIL_TILE, y: ty * SOIL_TILE, width: SOIL_TILE, height: SOIL_TILE };
}

export function soilTileCentre(tx: number, ty: number): WorldPoint {
  return { x: (tx + 0.5) * SOIL_TILE, y: (ty + 0.5) * SOIL_TILE };
}

/* ------------------------------------------------------------------ */
/* The map                                                             */
/* ------------------------------------------------------------------ */

export function createSoilMap(tiles: readonly SoilTile[] = []): SoilMap {
  const map: SoilMap = new Map();
  for (const tile of tiles) map.set(soilTileKey(tile.tx, tile.ty), tile);
  return map;
}

export function hasSoilTile(soil: SoilMap, tx: number, ty: number): boolean {
  return soil.has(soilTileKey(tx, ty));
}

/**
 * Stardew's `HoeDirt` derives its dirt frame from a four-bit cardinal
 * neighbour mask. Keep that rule in the domain layer so the renderer is not
 * the authority for how beds connect. Diagonal beds do not connect.
 */
export const SOIL_NEIGHBOR_N = 1;
export const SOIL_NEIGHBOR_E = 2;
export const SOIL_NEIGHBOR_S = 4;
export const SOIL_NEIGHBOR_W = 8;

export function soilNeighborMask(soil: SoilMap, tx: number, ty: number): number {
  let mask = 0;
  if (hasSoilTile(soil, tx, ty - 1)) mask |= SOIL_NEIGHBOR_N;
  if (hasSoilTile(soil, tx + 1, ty)) mask |= SOIL_NEIGHBOR_E;
  if (hasSoilTile(soil, tx, ty + 1)) mask |= SOIL_NEIGHBOR_S;
  if (hasSoilTile(soil, tx - 1, ty)) mask |= SOIL_NEIGHBOR_W;
  return mask;
}

/**
 * The next free `order`, which is the next free SLOT (see `soilSlotTile`).
 *
 * Max-plus-one rather than `soil.size`, so removing a tile from the middle
 * cannot hand out an order that is already standing.
 *
 * `claimed` is every slot a crop currently holds, and it is in here because
 * max-plus-one over the standing beds alone is not enough once a slot IS a
 * bed's order: lift the newest bed and its order goes back on the shelf, so
 * the next bed bought takes it -- and any crop still holding that slot (the
 * removal's abandon lost its race, say) silently turns up standing on the
 * new bed, somewhere else on the farm. Counting the crops' own slots too is
 * what makes "never reused" true rather than nearly true. Pass it whenever
 * the units are to hand; the default is the empty case (a test fixture, a
 * farm with nothing sown).
 */
export function nextSoilOrder(soil: SoilMap, claimed: Iterable<number> = []): number {
  let max = -1;
  for (const tile of soil.values()) max = Math.max(max, tile.order);
  for (const slot of claimed) max = Math.max(max, slot);
  return max + 1;
}

/** What `plantSoilTile` actually did, so the caller can tell a fresh bed
 *  from the one refusal a single tile can give now that a bed holds exactly
 *  one plant -- there is nothing left to grow or fill. */
export type PlantSoilTileResult =
  | { kind: "created"; tile: SoilTile }
  /** A bed already stands here -- created or starter, tier-blind. */
  | { kind: "occupied" };

/**
 * Breaks one bed: a free one-tile plot at `coord`, refused outright if a bed
 * already stands there.
 *
 * USED TO grow an existing bed by one more of its dozen planting squares
 * (`addSoilSlot`, since deleted, when `SOIL_TILE` was 4 art units wide) --
 * that whole "which square, which tier does this square already have to
 * match" question does not exist once a bed IS one plant: the only two
 * outcomes left are "bare ground, plant it" and "something is already
 * standing here."
 */
export function plantSoilTile(
  soil: SoilMap,
  coord: SoilTileCoord,
  tier: SoilTier,
  claimed: Iterable<number> = [],
): PlantSoilTileResult {
  const key = soilTileKey(coord.tx, coord.ty);
  if (soil.has(key)) return { kind: "occupied" };
  const tile: SoilTile = {
    tx: coord.tx,
    ty: coord.ty,
    order: nextSoilOrder(soil, claimed),
    origin: "purchased",
    tier,
  };
  soil.set(key, tile);
  return { kind: "created", tile };
}

/**
 * Placed tiles in slot order. Sorted by `order`, with the coordinate as a
 * tie-break so a hand-built map in a test (every tile at order 0) still has
 * ONE defined ordering rather than whatever the Map happened to iterate.
 */
export function orderedSoilTiles(soil: SoilMap): SoilTile[] {
  return [...soil.values()].sort(
    (a, b) => a.order - b.order || a.ty - b.ty || a.tx - b.tx,
  );
}

/**
 * Whether two purchased-tile lists name the same tiles, order-independent.
 *
 * The client's own reason to have this: every action response carries the
 * FULL list (StackAcresView.soilTiles), not a diff, so a feed or a water tap
 * that never touched the soil still hands the shop-facing shell a fresh
 * array from JSON every time. Pushing that into the scene unconditionally
 * would repaint the beds, the grass collar and every crop's slot on an
 * unrelated action -- this is what lets the shell skip that push when
 * nothing about the layout actually moved.
 */
export function soilTilesEqual(a: readonly SoilTile[], b: readonly SoilTile[]): boolean {
  if (a.length !== b.length) return false;
  const key = (t: SoilTile) => `${t.tx},${t.ty},${t.order},${t.origin},${soilTileTier(t)},${t.enriched === true}`;
  const as = a.map(key).sort();
  const bs = b.map(key).sort();
  return as.every((k, i) => k === bs[i]);
}

/* ------------------------------------------------------------------ */
/* Relocating placed beds                                              */
/* ------------------------------------------------------------------ */

/**
 * Every tile reachable from `(tx, ty)` by a chain of 4-neighbour placed
 * tiles -- what a hold-tap on one bed picks up as a single block, so
 * relocating a row of touching beds moves the whole row rather than one
 * tile at a time. Empty when nothing is placed at the seed coordinate.
 */
export function soilTileGroup(soil: SoilMap, tx: number, ty: number): SoilTileCoord[] {
  if (!hasSoilTile(soil, tx, ty)) return [];
  const startKey = soilTileKey(tx, ty);
  const seen = new Set<string>([startKey]);
  const queue: SoilTileCoord[] = [{ tx, ty }];
  const group: SoilTileCoord[] = [];
  const steps: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (queue.length > 0) {
    const current = queue.shift()!;
    group.push(current);
    for (const [dx, dy] of steps) {
      const ntx = current.tx + dx;
      const nty = current.ty + dy;
      const key = soilTileKey(ntx, nty);
      if (seen.has(key) || !hasSoilTile(soil, ntx, nty)) continue;
      seen.add(key);
      queue.push({ tx: ntx, ty: nty });
    }
  }
  return group;
}

/** One tile's move, as part of a group relocating together. */
export interface SoilGroupMove {
  from: SoilTileCoord;
  to: SoilTileCoord;
}

export type SoilGroupRelocationPlan =
  | { kind: "ok"; moves: SoilGroupMove[] }
  /** No bed stands at the seed coordinate -- nothing to pick up. */
  | { kind: "empty" }
  /** The destination is the same tile the group already occupies. */
  | { kind: "no-op" }
  /** A destination tile lands outside `inBounds`. */
  | { kind: "out-of-bounds"; at: SoilTileCoord }
  /** A destination tile already holds a bed that ISN'T also moving. */
  | { kind: "blocked"; at: SoilTileCoord };

/**
 * Plans sliding the contiguous group at `(tx, ty)` so that tile lands on
 * `(toTx, toTy)`, every other tile in the group carried by the same offset.
 *
 * A destination tile is only a collision when it holds a bed OUTSIDE the
 * moving group -- the group is translating as one rigid block, so one
 * member's destination coinciding with another member's current position is
 * an internal shuffle, not a conflict. `moveSoilTileGroup` below is what
 * actually has to execute that shuffle without a transient duplicate; this
 * function only decides whether the final layout is legal.
 *
 * `inBounds` is injected rather than read from `./world.ts`'s
 * `CROP_FIELD_BEDS` directly -- this file's header explains why it cannot
 * value-import world.ts. Both stackacres-service.ts and
 * optimistic-actions.ts already import world.ts and pass its own bounds
 * check in, so server and client agree on where a bed may stand without a
 * second copy of that rectangle living here.
 */
export function planSoilGroupRelocation(
  soil: SoilMap,
  tx: number,
  ty: number,
  toTx: number,
  toTy: number,
  inBounds: (tx: number, ty: number) => boolean,
): SoilGroupRelocationPlan {
  const group = soilTileGroup(soil, tx, ty);
  if (group.length === 0) return { kind: "empty" };
  const dx = toTx - tx;
  const dy = toTy - ty;
  if (dx === 0 && dy === 0) return { kind: "no-op" };
  const groupKeys = new Set(group.map((t) => soilTileKey(t.tx, t.ty)));
  const moves: SoilGroupMove[] = [];
  for (const tile of group) {
    const to: SoilTileCoord = { tx: tile.tx + dx, ty: tile.ty + dy };
    if (!inBounds(to.tx, to.ty)) return { kind: "out-of-bounds", at: to };
    const toKey = soilTileKey(to.tx, to.ty);
    if (!groupKeys.has(toKey) && hasSoilTile(soil, to.tx, to.ty)) {
      return { kind: "blocked", at: to };
    }
    moves.push({ from: { tx: tile.tx, ty: tile.ty }, to });
  }
  return { kind: "ok", moves };
}

/**
 * Executes a relocation plan's `moves` in place, mutating `soil`. Returns
 * false, changing nothing, if any `from` tile is no longer standing -- the
 * caller's plan was built against a snapshot that has since moved under it,
 * and a partial relocation would strand the rest of the group.
 *
 * Every `from` is deleted BEFORE any `to` is written, so a group shuffling
 * internally (one member's destination is another member's current
 * position) never collides with itself -- a `Map` has no uniqueness
 * constraint to trip, but writing-then-deleting in the wrong order would
 * still let a later delete remove a tile this same call just placed.
 *
 * Preserves each tile's `order`/`origin`/`tier` -- only `tx`/`ty` change.
 * That is what keeps every crop's `soilSlot` (a bed's `order`, not a
 * coordinate) resolving to the same bed after the move: see `soilSlotSpot`
 * for why an `order` change, not a coordinate change, is what would actually
 * reassign crops.
 */
export function moveSoilTileGroup(soil: SoilMap, moves: readonly SoilGroupMove[]): boolean {
  const relocated: SoilTile[] = [];
  for (const move of moves) {
    const tile = soil.get(soilTileKey(move.from.tx, move.from.ty));
    if (!tile) return false;
    relocated.push({ ...tile, tx: move.to.tx, ty: move.to.ty });
  }
  for (const move of moves) soil.delete(soilTileKey(move.from.tx, move.from.ty));
  for (const tile of relocated) soil.set(soilTileKey(tile.tx, tile.ty), tile);
  return true;
}

/* ------------------------------------------------------------------ */
/* No free beds                                                        */
/* ------------------------------------------------------------------ */

/*
 * A new farm opens on bare grass. Every bed is one the player dug, and
 * digging is free on any open grass (./hoeable.ts), so nothing is handed
 * out: the 24-bed grant went on 2026-09-09 and the six starter beds that
 * came back later went with the new Homestead.
 */

/* ------------------------------------------------------------------ */
/* The slot lattice -- one plant per bed                               */
/* ------------------------------------------------------------------ */

/**
 * A bed's world point: dead centre, with no jitter at all.
 *
 * USED TO take a `slot` argument and place up to a dozen plants across a
 * furrowed bed (`SOIL_COL_PITCH`/`SOIL_FURROW_ROWS`/`soilFurrowOffsets`,
 * since deleted) -- gone along with the rest of the furrow lattice now that
 * a bed IS one plant. The scatter this originally replaced rolled a random
 * point per crop, which is what made a field read as spilled rather than
 * planted; standing dead centre keeps that same "a row is exactly a row"
 * property with nothing left to lay out.
 */
export function soilSlotPoint(tile: SoilTileCoord): WorldPoint {
  return soilTileCentre(tile.tx, tile.ty);
}

/**
 * The world point for a crop holding a FIXED slot, or null when no bed
 * carries that slot any more.
 *
 * THE ONLY WAY A CROP STANDS ON A BED. `soilSlotSpotForRank`, the rank-hash
 * fallback this used to share the lattice with, is gone (2026-09-10): it
 * packed a crop with no slot onto whichever tile its hash landed on, wrapping
 * past capacity rather than refusing -- which is exactly what let two, or
 * five, crops stand on the same three tiles. `assignSoilSlot` in
 * stackacres-service.ts already refuses to sow a crop with no free bed, so
 * every crop reaching here either carries a real slot or stands off the
 * lattice entirely (`cropSpot` in ./world.ts falls back to the open-field
 * scatter, the same one an unsoiled farm already uses) -- never a guess at
 * which tile it meant.
 *
 * A SLOT IS A BED'S `order`, NOT ITS POSITION IN THE LIST (2026-09-14). It
 * used to be an index into `orderedSoilTiles`, and that array is dense: pull
 * one bed out of the middle and every later bed slid down a place, so every
 * crop past the removed one resolved to its neighbour's bed and the whole row
 * appeared to shuffle itself. Removing a bed on one side of the farm moved
 * crops on the other side, which is the bug this shape exists to make
 * impossible. `order` is handed out max-plus-one and never reused
 * (`nextSoilOrder`), so a bed keeps its slot for life and losing one bed
 * disturbs nothing else.
 *
 * Null rather than a wrap when the bed is gone. The wrap that used to be here
 * was covering for the shuffle above: with a stable slot the only way to miss
 * is a bed that genuinely no longer exists, and `removeStackAcresSoilTile`
 * takes that bed's own crop with it, so a null here means a lost race and the
 * open-field scatter is the honest answer for it.
 */
export function soilSlotSpot(soil: SoilMap, slot: number): WorldPoint | null {
  const tile = soilSlotTile(soil, slot);
  return tile === null ? null : soilSlotPoint(tile);
}

/** Which bed carries `slot`, or null when none does. A linear scan, like
 *  `orderedSoilTiles` before it: the map is keyed by coordinate, and a farm
 *  holds beds in the hundreds at the very top end. */
export function soilSlotTile(soil: SoilMap, slot: number): SoilTile | null {
  for (const tile of soil.values()) {
    if (tile.order === slot) return tile;
  }
  return null;
}

/**
 * Whether the crop holding `slot` is standing on tile `(tx, ty)` right now --
 * the one predicate `removeStackAcresSoilTile` (should a bed's own crop go
 * with it?), the client's remove-bed confirm, and the optimistic guess for
 * `remove-soil-tile` all three ask. Kept here, on top of `soilSlotTile`,
 * rather than restated at each call site, so "where does a crop stand" has
 * one answer everywhere it is asked.
 */
export function soilSlotOnTile(soil: SoilMap, slot: number, tx: number, ty: number): boolean {
  const tile = soilSlotTile(soil, slot);
  return tile !== null && tile.tx === tx && tile.ty === ty;
}

/**
 * The slot a specific bed carries -- its `order`, the inverse of
 * `soilSlotTile`. Null when no bed stands at that coordinate.
 */
export function soilSlotForTile(soil: SoilMap, tx: number, ty: number): number | null {
  return soil.get(soilTileKey(tx, ty))?.order ?? null;
}

/**
 * The slot of the lowest-ordered bed nobody is standing on, or null when
 * every bed is occupied.
 *
 * LOWEST rather than random, so sowing fills the oldest bed before the
 * newest and a player watching their farm sees it pack in the order they
 * built it. Full is a real answer, not an error: the caller sows anyway and
 * leaves the slot null, which puts the crop in the open-field scatter rather
 * than refusing a purchase because the player is out of ground.
 *
 * `taken` is read as-is. It used to be normalised through the same modulo
 * the renderer wrapped by, which was only ever needed because a slot could
 * fall out of range when the bed list shrank; a slot is a bed's own `order`
 * now and cannot.
 */
export function nextFreeSoilSlot(soil: SoilMap, taken: Iterable<number>): number | null {
  const used = new Set<number>(taken);
  let best: number | null = null;
  for (const tile of soil.values()) {
    if (used.has(tile.order)) continue;
    if (best === null || tile.order < best) best = tile.order;
  }
  return best;
}
