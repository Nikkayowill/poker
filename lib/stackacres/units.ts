/**
 * Pure derivation from stored unit rows to what StackAcres renders. Lives in
 * lib/ rather than beside the component for the usual reason: vitest only
 * reaches lib/ and app/, and the state derivation is exactly the logic that
 * wants tests (the sidebar and scene are render-only and own no rules).
 *
 * There is no clock here. Every function takes `now` explicitly; the client
 * calls this with its own clock for display, and the server's collect guard
 * is the only authority on readiness (a fast-forwarded phone clock renders a
 * gold rim it cannot cash).
 *
 * The one piece of state that is NOT derived is muck. Every other state here
 * falls out of timestamps, which is why StackAcres needs no background jobs;
 * a 20% dice roll cannot work that way, because it would land differently on
 * every refetch and let a player reroll it by pulling to refresh. It is
 * rolled once by the server inside the guarded settlement write and stored on
 * the row.
 *
 * Successor to ./plots.ts: a unit has no plot underneath it, so there is no
 * `locked`/`empty`/`purchasable`/`unlockPrice` here at all -- a unit only
 * exists once bought, and buying one is a straight `stock`/`buy-stock`
 * request, not "unlock a tile, then plant it".
 */

import { STACKACRES_CATALOGUE, isLivestock, type StackAcresStock } from "./catalogue";
import { baseYieldQuantity } from "./items";
import {
  cropDaysOf,
  growsByDays,
  cropProgress,
  plantingDays,
  isCropDry,
  isCropRipe,
  settleCrop,
  sownCrop,
  waterCrop,
} from "./crop-days";
import { STACKACRES_DAY_MS } from "./clock";
import { GREENHOUSE_GROWTH_MULTIPLIER } from "./greenhouse";
import { enrichedGrowthMultiplier } from "./soil-enrich";
import { applyCare, CARE_BONUS_CAP, freshAnimalCare } from "./barn";
import type { Coat } from "./bloodlines";
import type { HerdAway } from "./herd-risk";

/** One owned unit as a store row. See lib/server/stackacres-store.ts. */
export interface StackAcresUnitRow {
  id: string;
  status: "working" | "mucked";
  stock: StackAcresStock;
  /** Seed cost in Bushels, snapshotted at stocking. */
  stake: number;
  /** Units of produce this will yield, snapshotted at stocking. */
  yieldQuantity: number;
  startedAt: string;
  /** Excludes time spent hungry: feeding pushes this forward. */
  readyAt: string;
  /** Livestock only. Null for crops, which do not eat. */
  lastFedAt: string | null;
  /**
   * Crops only. Null for livestock, which drink from their own trough.
   *
   * Null on a CROP means seed nobody has watered: sown onto a bed no water
   * source reaches, and not watered since. Its growing clock has not
   * started yet (see `seedClockOnFirstWater`).
   */
  lastWateredAt: string | null;
  /**
   * Crops only: how a crop grows, in growing days (./crop-days.ts). `growDays` is snapshotted at
   * sowing, `daysGrown` is as of `settledDay`, and `wateredDay` is the growing day the soil was
   * last watered. Null or absent on livestock, which runs on `readyAt`. For a crop `readyAt` is
   * only a nominal estimate (sown time plus `growDays` real days) and never decides readiness.
   */
  growDays?: number | null;
  daysGrown?: number | null;
  settledDay?: number | null;
  wateredDay?: number | null;
  /** What clearing this unit costs while it is mucked. Null unless mucked. */
  muckFee: number | null;
  /**
   * Crops only: the bed this crop stands on, named by that bed's own `order`
   * (see `soilSlotTile` in ./soil.ts). This is the ONLY thing that puts a
   * crop on a tile -- the renderer and the irrigation recompute both stand a
   * crop dead centre of the bed this slot names and nowhere else.
   *
   * A BED'S ORDER, NOT ITS PLACE IN THE BED LIST. It was an index into
   * `orderedSoilTiles` until 2026-09-14, and that list is dense: removing one
   * bed slid every crop after it onto its neighbour's bed, so lifting a bed
   * in one corner of the farm rearranged crops in another.
   *
   * Null means this crop has no bed: livestock always, and a crop sown
   * before `assignSoilSlot` started refusing a sow with no free bed
   * (2026-09-09) whose farm was already full when it went in. Either way it
   * scatters off the lattice (`cropSpot`'s own fallback) rather than landing
   * on a tile another crop already owns -- the rank-hash repacking that used
   * to stand it on one anyway is gone; see `CropPlacement.slot` in
   * ./world.ts.
   */
  soilSlot: number | null;
  /**
   * True when this unit was bought outright with Gold. A permanent unit
   * restarts its own cycle at collection instead of being removed, and never
   * mucks -- see `collectStackAcres` in stackacres-service.ts. False for
   * anything sown with Bushels, which is consumed by its own harvest exactly
   * as before.
   */
  permanent: boolean;
  version: number;
  /**
   * Set to `"greenhouse"` for a crop stocked into the Greenhouse
   * (./greenhouse.ts); null for everything else. Snapshotted at stocking --
   * `stockStackAcres` is the only writer, and this never changes for the
   * life of the row, the same "written once, read forever" contract every
   * other snapshotted field on this row already follows.
   */
  housedIn: "greenhouse" | null;
  /**
   * Sheep and cattle only: the Homestead map square the animal stands on
   * (./herd.ts). Null or absent means it has not been placed yet, which is how
   * every animal bought before placement existed loads. Hens and crops never
   * use it.
   */
  mapTx?: number | null;
  mapTy?: number | null;
  /**
   * The barn routine (./barn.ts) and the crop-care reward. Livestock uses the
   * daily tend fields; crops use careBonus for manual watering earned on the
   * current cycle. Both are optional for the same backfill reason.
   *
   * Optional, and absent is how every animal bought before the Barn shipped
   * loads -- the same posture `mapTx`/`mapTy` above already take. `?? null`
   * / `?? 0` at every read is the whole backfill, which is why the migration
   * that adds these columns defaults them rather than rewriting history.
   */
  caredOn?: string | null;
  careStreak?: number;
  /** Extra produce earned by tending this current cycle, capped at two. */
  careBonus?: number;
  /** Set while a placed sheep or cow is away for the night (./herd-risk.ts). It
   *  cannot be collected from, and it shows as working so nothing offers to. */
  away?: HerdAway | null;
  /** What feeding has added to this batch: extra eggs on a hen, extra weight
   *  on a hog or steer. Optional for the same reason `caredOn` is. */
  feedBonus?: number;
  /** What the herd book says of it (./bloodlines.ts), laid over the row by the service. Never a column of its own. */
  life?: UnitLife;
}

/** How an animal's age and blood bear on its work. */
export interface UnitLife {
  /** The name its player gave it, or null. */
  name: string | null;
  /** Growing up, or has earned its rest: it makes nothing and wants no feed. */
  idle: "young" | "resting" | null;
  /** How much of its full size it has reached, 0 to 1. */
  grown: number;
  /** Added to every batch. Below zero for an old one. */
  bonus: number;
  coat: Coat;
}

/** What one batch comes to, all told. Old age never takes the last of it. */
export function batchFor(unit: Pick<StackAcresUnitRow, "yieldQuantity" | "feedBonus" | "careBonus" | "life">): number {
  const made = unit.yieldQuantity + (unit.feedBonus ?? 0) + (unit.careBonus ?? 0);
  return Math.max(Math.min(1, made), made + (unit.life?.bonus ?? 0));
}

/**
 * What one unit renders as.
 *
 * `ready` is `working` whose timer has run out, `hungry` is `working` past
 * its feed window, and `dry` is the crop track's mirror of `hungry` --
 * `working` past its watering window. All three are client-side
 * distinctions: the row itself stays `working` until a write settles it, so
 * none of them can be faked by a phone clock into paying anything.
 *
 * `hungry` and `dry` are mutually exclusive by construction rather than by a
 * tie-break: hunger is livestock-only and thirst is crop-only, and nothing
 * is both.
 */
export type StackAcresUnitState = "working" | "hungry" | "dry" | "ready" | "mucked";

export interface StackAcresUnitSnapshot {
  id: string;
  state: StackAcresUnitState;
  stock: StackAcresStock;
  /** Seed cost in Bushels. */
  stake: number;
  /** Units of produce this will yield. */
  yieldQuantity: number;
  startedAt: string;
  readyAt: string;
  /** 0..1 while working; 1 once ready; null while mucked. */
  progress: number | null;
  /** When this animal next needs feeding. Null for crops. */
  hungryAt: string | null;
  /** Always null now: soil dries at the morning turnover, which the browser works out from
   *  `wateredDay` and its own clock. Kept so older readers still type-check. */
  thirstyAt: string | null;
  /** Crop clock, copied off the row so the browser can age the crop on its own clock
   *  (`withLocalClockUnit`). Absent on livestock. */
  growDays?: number | null;
  daysGrown?: number | null;
  settledDay?: number | null;
  wateredDay?: number | null;
  /** True when this crop grows without being watered today: wheat, or a piped bed. */
  selfWatering?: boolean;
  /**
   * Whether this crop's soil is wet enough for it to be growing right now.
   * True for every unit that cannot go dry at all (livestock, and anything
   * mucked), so a caller reading this alone never has to special-case a kind
   * that has no soil.
   */
  isWatered: boolean;
  /** Sown seed still waiting for its first water: drawn as a seed mound, and
   *  its first water starts the growing clock. Set by the server from the
   *  row's own `lastWateredAt` (`isUnwateredSeedRow`), never inferred. */
  seed: boolean;
  /** The crop's fixed planting slot, or null when it has none. Passed
   *  straight through to the scene -- see `CropPlacement.slot`. */
  soilSlot: number | null;
  /** What clearing this unit costs. Null unless mucked. */
  muckFee: number | null;
  /** True when this unit was bought outright and re-sows itself. */
  permanent: boolean;
  /** See `StackAcresUnitRow.housedIn`. */
  housedIn: "greenhouse" | null;
  /** See `StackAcresUnitRow.mapTx`. */
  mapTx?: number | null;
  mapTy?: number | null;
  /** See `StackAcresUnitRow.caredOn`. Optional for the same reason `mapTx`
   *  above is: a snapshot built before the barn routine shipped (and every
   *  fixture that predates it) simply has no such key, and `?? null` / `?? 0`
   *  at the read sites is the whole backfill. The server always sends all
   *  three. */
  caredOn?: string | null;
  careStreak?: number;
  /** Extra produce earned by tending this current cycle, capped at two. */
  careBonus?: number;
  /** Set while a placed sheep or cow is away for the night (./herd-risk.ts). It
   *  cannot be collected from, and it never shows as ready, so nothing offers to. */
  away?: HerdAway | null;
  /** See `StackAcresUnitRow.feedBonus`. A hog or steer's weight is its
   *  `yieldQuantity` plus this. */
  feedBonus?: number;
  /** See `StackAcresUnitRow.life`. */
  life?: UnitLife;
}

/**
 * How far through its cycle a unit is, as a fraction.
 *
 * `atMs` is the moment the clock is read at, which is NOT always "now": a dry
 * crop's clock stopped when its soil did, so the caller passes the moment it
 * went dry instead. Without that, a frozen crop's bar would keep creeping to
 * full and sit there looking finished while `isStackAcresUnitReady` refuses
 * it -- the exact "looks done, cannot be collected" state the growth-stage
 * comment in ./world.ts says to avoid.
 *
 * Known and deliberate: the fraction nudges UP across a tend, because
 * `startedAt` stays put while `readyAt` moves out by the neglected time, so
 * the denominator grows. What is actually preserved is the time REMAINING --
 * measured live, a crop with 7 minutes left before its soil dried has 7
 * minutes left after it is watered. Feeding has behaved this way since the
 * first migration and is not changed here; moving `startedAt` instead would
 * shift the growth-stage thresholds under every unit already in the ground.
 */
function progressOf(startedAt: string, readyAt: string, atMs: number): number {
  const started = Date.parse(startedAt);
  const ready = Date.parse(readyAt);
  if (!Number.isFinite(started) || !Number.isFinite(ready) || ready <= started) return 1;
  return Math.min(1, Math.max(0, (atMs - started) / (ready - started)));
}

/**
 * When this row's animal goes hungry, or null if it never does.
 *
 * `comfort` widens the catalogue's own hunger window: 1 is every farm
 * without a Barn, and `BARN_COMFORT_MULTIPLIER` (lib/stackacres/barn.ts) is
 * every farm with one. It defaults to 1 so the hundred call sites that
 * predate the Barn keep asking exactly the question they always asked, and
 * only a caller that has actually read the farm's machines passes anything
 * else. Comfort is the ONLY thing the Barn touches on this track -- it never
 * reaches `durationMs` or `yieldQuantity`, so a Barn makes an animal easier
 * to keep and never more productive.
 */
export function hungryAtFor(
  row: Pick<StackAcresUnitRow, "stock" | "lastFedAt">,
  comfort = 1,
): string | null {
  const def = STACKACRES_CATALOGUE[row.stock];
  if (def.hungerMs === null || !row.lastFedAt) return null;
  const fed = Date.parse(row.lastFedAt);
  if (!Number.isFinite(fed)) return null;
  return new Date(fed + hungerWindowMs(def.hungerMs, comfort)).toISOString();
}

/** The catalogue's hunger window as this farm actually experiences it.
 *  Rounded so a window is always a whole millisecond, and floored at the
 *  catalogue's own number so a malformed multiplier can never make an
 *  animal hungrier than the game says it gets. */
export function hungerWindowMs(catalogueHungerMs: number, comfort: number): number {
  if (!Number.isFinite(comfort) || comfort <= 1) return catalogueHungerMs;
  return Math.round(catalogueHungerMs * comfort);
}

/**
 * Whether a crop row is sown seed that has never been watered. It draws as a
 * seed mound until its first water.
 */
export function isUnwateredSeedRow(row: Pick<StackAcresUnitRow, "stock" | "lastWateredAt">): boolean {
  return STACKACRES_CATALOGUE[row.stock].needsWater && row.lastWateredAt === null;
}

/** Whether a crop grows without being watered today: wheat, or a bed a sprinkler reaches. */
export function isSelfWatering(stock: StackAcresStock, irrigated: boolean): boolean {
  return irrigated || !STACKACRES_CATALOGUE[stock].needsWater;
}

/**
 * Whether a working crop's soil is dry on growing day `day`: it wants water, has not had any since
 * the morning, and is not already ripe. Soil dries every morning (./crop-days.ts), so a bed watered
 * yesterday reads dry today. A crop that finished growing is never dry: the produce is made, and
 * the soil it stands in no longer matters.
 */
export function isStackAcresUnitDry(
  row: Pick<StackAcresUnitRow, "status" | "stock" | "growDays" | "daysGrown" | "settledDay" | "wateredDay">,
  day: number,
  irrigated = false,
): boolean {
  if (row.status !== "working" || isLivestock(row.stock)) return false;
  const crop = cropDaysOf(row, day);
  if (!crop) return false;
  return isCropDry(crop, day, isSelfWatering(row.stock, irrigated));
}

/**
 * A row's effective cycle -- `startedAt`/`readyAt`/`lastFedAt` -- after
 * fast-forwarding through any fully-spoiled past cycles. Pure: a function of
 * nothing but the row's own stored timestamps and `now`. See `spoils` in
 * ./catalogue.ts for what spoiling means and why only the Hen Coop has it.
 *
 * A `spoils` unit voids a cycle the instant it is STILL hungry at its own
 * `readyAt`: that cycle pays nothing, and a fresh one starts right there, as
 * if the unit had just been fed at that exact moment (`lastFedAt` becomes the
 * spoil moment too, so the new cycle's own hunger window starts clean). A
 * voided cycle is, by definition, one nobody touched, so every cycle after
 * the first spoil repeats on exactly `durationMs` -- spoils land at
 * `readyAt`, `readyAt + durationMs`, `readyAt + 2*durationMs`, and so on --
 * which makes however many of them `now` has passed a closed-form division
 * rather than a loop over however many cycles actually elapsed.
 *
 * A non-`spoils` unit -- every crop, the Sheep Pen, the Cattle Pen -- returns
 * the row's own `startedAt`/`readyAt`/`lastFedAt` completely unchanged: this
 * function changes nothing about the existing "frozen until fed/watered,
 * yield always eventually paid" behavior for anything but a hen.
 */
export function effectiveStackAcresCycle(
  row: Pick<StackAcresUnitRow, "stock" | "startedAt" | "readyAt" | "lastFedAt">,
  now: Date,
  comfort = 1,
): { startedAt: string; readyAt: string; lastFedAt: string | null } {
  const unchanged = { startedAt: row.startedAt, readyAt: row.readyAt, lastFedAt: row.lastFedAt };
  const def = STACKACRES_CATALOGUE[row.stock];
  if (!def.spoils || def.hungerMs === null) return unchanged;

  const readyAtMs = Date.parse(row.readyAt);
  const nowMs = now.getTime();
  if (!Number.isFinite(readyAtMs) || def.durationMs <= 0) return unchanged;

  // Would this cycle still be hungry at its own readyAt, and has `now`
  // actually reached that readyAt? If not, nothing has spoiled -- the row
  // stands exactly as stored, same as any other working animal.
  const hungryAt = hungryAtFor({ stock: row.stock, lastFedAt: row.lastFedAt }, comfort);
  const hungryAtMs = hungryAt ? Date.parse(hungryAt) : NaN;
  if (!Number.isFinite(hungryAtMs) || hungryAtMs > readyAtMs || nowMs < readyAtMs) return unchanged;

  // The first spoil landed exactly at readyAtMs. A voided cycle is never
  // touched, so from here every subsequent cycle is "fed" at its own start by
  // definition -- it spoils again on the same schedule only if this
  // catalogue entry's hungerMs still fits inside its own durationMs (true for
  // the hen; guarded here in case a future spoils entry ever does not). If it
  // does not fit, one spoil is all there is: the fresh cycle just runs (and
  // may already be sitting ready) like any other animal.
  //
  // A Barn widens that window, so this is asked of the COMFORTED window, not
  // the catalogue's: a farm whose Barn pushes hen hunger past the Coop's own
  // cycle has bought its way out of spoiling repeatedly, which is exactly
  // what comfort is supposed to buy.
  if (hungerWindowMs(def.hungerMs, comfort) > def.durationMs) {
    return {
      startedAt: row.readyAt,
      readyAt: new Date(readyAtMs + def.durationMs).toISOString(),
      lastFedAt: row.readyAt,
    };
  }

  const spoiledCycles = Math.floor((nowMs - readyAtMs) / def.durationMs);
  const effectiveStartMs = readyAtMs + spoiledCycles * def.durationMs;
  const effectiveStart = new Date(effectiveStartMs).toISOString();
  return {
    startedAt: effectiveStart,
    readyAt: new Date(effectiveStartMs + def.durationMs).toISOString(),
    lastFedAt: effectiveStart,
  };
}

/**
 * Whether a working row is past its feed window. A hungry unit's clock is
 * frozen -- readyAt is only pushed forward when it is actually fed -- so this
 * has to be checked before readiness, or a starving animal would quietly
 * finish its cycle anyway.
 *
 * Routed through `effectiveStackAcresCycle` so a `spoils` unit (the Hen Coop)
 * that has fast-forwarded past a voided cycle reads as freshly working
 * rather than eternally hungry; a no-op for every other row.
 */
export function isStackAcresUnitHungry(
  row: Pick<StackAcresUnitRow, "status" | "stock" | "lastFedAt" | "startedAt" | "readyAt" | "life">,
  now: Date,
  comfort = 1,
): boolean {
  if (row.status !== "working" || !isLivestock(row.stock) || row.life?.idle) return false;
  const effective = effectiveStackAcresCycle(row, now, comfort);
  const hungryAt = hungryAtFor({ stock: row.stock, lastFedAt: effective.lastFedAt }, comfort);
  if (!hungryAt) return false;
  return Date.parse(hungryAt) <= now.getTime();
}

/**
 * Whether a unit can be collected now. A crop is ripe once it has grown its days (`day` is the
 * growing day, see ./clock.ts `growDayAt`), whether or not its soil is wet today. An animal is
 * ready once its timer has run out and it is not hungry.
 */
export function isStackAcresUnitReady(
  row: Pick<
    StackAcresUnitRow,
    | "status"
    | "stock"
    | "readyAt"
    | "startedAt"
    | "lastFedAt"
    | "growDays"
    | "daysGrown"
    | "settledDay"
    | "wateredDay"
    | "life"
  >,
  now: Date,
  day: number,
  irrigated = false,
  comfort = 1,
): boolean {
  if (row.status !== "working" || row.life?.idle) return false;
  if (!isLivestock(row.stock)) {
    const crop = cropDaysOf(row, day);
    return crop !== null && isCropRipe(crop, day, isSelfWatering(row.stock, irrigated));
  }
  // A hungry animal is frozen: it cannot become ready while it is waiting to be fed, however long
  // its own timestamp says it has been working.
  if (isStackAcresUnitHungry(row, now, comfort)) return false;
  // Effective, not raw: a spoils unit that fast-forwarded past a voided cycle is judged against ITS
  // fresh readyAt, never the stale one it spoiled through.
  const effective = effectiveStackAcresCycle(row, now, comfort);
  const ready = Date.parse(effective.readyAt);
  return Number.isFinite(ready) && ready <= now.getTime();
}

const NO_IRRIGATED_UNITS: ReadonlySet<string> = new Set<string>();
const NO_AWAY_UNITS: ReadonlyMap<string, HerdAway> = new Map<string, HerdAway>();

/** Every owned unit, as the client renders it. */
export function toStackAcresUnitSnapshots(
  rows: readonly StackAcresUnitRow[],
  now: Date,
  day: number,
  irrigatedUnitIds: ReadonlySet<string> = NO_IRRIGATED_UNITS,
  comfort = 1,
  awayUnits: ReadonlyMap<string, HerdAway> = NO_AWAY_UNITS,
): StackAcresUnitSnapshot[] {
  return rows.map((row) => {
    if (row.status === "mucked") {
      return {
        id: row.id,
        state: "mucked",
        stock: row.stock,
        stake: row.stake,
        yieldQuantity: row.yieldQuantity,
        startedAt: row.startedAt,
        readyAt: row.readyAt,
        progress: null,
        hungryAt: null,
        thirstyAt: null,
        isWatered: true,
        seed: false,
        muckFee: row.muckFee,
        permanent: row.permanent,
        housedIn: row.housedIn,
        soilSlot: row.soilSlot,
        mapTx: row.mapTx ?? null,
        mapTy: row.mapTy ?? null,
        // A mucked plot has nobody living on it, so it carries the blank
        // care row rather than whatever the animal that died there had.
        caredOn: null,
        careStreak: 0,
        careBonus: 0,
      };
    }

    const irrigated = irrigatedUnitIds.has(row.id);
    const away = awayUnits.get(row.id) ?? null;
    const crop = isLivestock(row.stock) ? null : cropDaysOf(row, day);
    if (crop) {
      const selfWatering = isSelfWatering(row.stock, irrigated);
      const dry = isCropDry(crop, day, selfWatering);
      const ripe = isCropRipe(crop, day, selfWatering);
      // Sent settled to today, the same step a write takes, so the browser starts from current days.
      const settled = settleCrop(crop, day, selfWatering);
      return {
        id: row.id,
        state: ripe ? "ready" : dry ? "dry" : "working",
        stock: row.stock,
        stake: row.stake,
        yieldQuantity: row.yieldQuantity,
        startedAt: row.startedAt,
        readyAt: row.readyAt,
        progress: cropProgress(crop, day, selfWatering),
        hungryAt: null,
        thirstyAt: null,
        growDays: settled.growDays,
        daysGrown: settled.daysGrown,
        settledDay: settled.settledDay,
        wateredDay: settled.wateredDay,
        selfWatering,
        isWatered: !dry,
        seed: dry && isUnwateredSeedRow(row),
        muckFee: null,
        permanent: row.permanent,
        housedIn: row.housedIn,
        soilSlot: row.soilSlot,
        mapTx: row.mapTx ?? null,
        mapTy: row.mapTy ?? null,
        caredOn: row.caredOn ?? null,
        careStreak: row.careStreak ?? 0,
        careBonus: row.careBonus ?? 0,
        away,
        feedBonus: row.feedBonus ?? 0,
      };
    }

    const hungry = isStackAcresUnitHungry(row, now, comfort);
    const ready = away === null && isStackAcresUnitReady(row, now, day, irrigated, comfort);
    // Effective, not raw: a spoils unit (the Hen Coop) that fast-forwarded
    // past a voided cycle displays that fresh cycle's own clock, not the
    // stale one it spoiled through -- a no-op for every other row.
    const effective = effectiveStackAcresCycle(row, now, comfort);
    return {
      id: row.id,
      state: ready ? "ready" : hungry ? "hungry" : "working",
      stock: row.stock,
      stake: row.stake,
      yieldQuantity: row.yieldQuantity,
      startedAt: effective.startedAt,
      readyAt: effective.readyAt,
      progress: progressOf(effective.startedAt, effective.readyAt, now.getTime()),
      hungryAt: row.life?.idle ? null : hungryAtFor({ stock: row.stock, lastFedAt: effective.lastFedAt }, comfort),
      thirstyAt: null,
      isWatered: true,
      seed: false,
      muckFee: null,
      permanent: row.permanent,
      housedIn: row.housedIn,
      soilSlot: row.soilSlot,
      mapTx: row.mapTx ?? null,
      mapTy: row.mapTy ?? null,
      // Straight through from the row. The barn panel derives the streak it
      // SHOWS from these (`liveCareStreak`), rather than this doing it --
      // the same split every other field here keeps, where the snapshot
      // carries the facts and the renderer decides how to say them.
      caredOn: row.caredOn ?? null,
      careStreak: row.careStreak ?? 0,
      careBonus: row.careBonus ?? 0,
      away,
      feedBonus: row.feedBonus ?? 0,
      ...(row.life ? { life: row.life } : {}),
    };
  });
}

/**
 * A snapshot aged to the browser's own clock, so a crop can turn dry at the morning turnover and a
 * hen can go hungry without a refetch. `day` is the farm's growing day (`growDayAt`). Display only:
 * the server decides what can actually be collected.
 */
export function withLocalClockUnit(unit: StackAcresUnitSnapshot, nowMs: number, day: number): StackAcresUnitSnapshot {
  // One growing up or at rest has no clock of its own running.
  if (unit.state === "mucked" || unit.life?.idle) return unit;
  if (unit.growDays != null) {
    const crop = {
      bedCrop: unit.stock,
      growDays: unit.growDays,
      daysGrown: unit.daysGrown ?? 0,
      settledDay: unit.settledDay ?? day,
      wateredDay: unit.wateredDay ?? null,
    };
    const selfWatering = unit.selfWatering === true;
    // Settled to today, the same step a server write takes, so the days read right and a later pass
    // from this snapshot cannot count a turnover twice.
    const settled = settleCrop(crop, day, selfWatering);
    const aged = { ...unit, daysGrown: settled.daysGrown, settledDay: settled.settledDay };
    const ripe = isCropRipe(settled, day, selfWatering);
    const progress = cropProgress(settled, day, selfWatering);
    if (ripe && !unit.away) return { ...aged, state: "ready", progress: 1, isWatered: true };
    if (isCropDry(settled, day, selfWatering)) return { ...aged, state: "dry", isWatered: false, progress };
    return { ...aged, state: "working", progress, isWatered: true };
  }
  const ready = Date.parse(unit.readyAt);
  const started = Date.parse(unit.startedAt);
  const progressAt = (atMs: number) =>
    ready > started ? Math.min(1, Math.max(0, (atMs - started) / (ready - started))) : 1;

  const hungry = unit.hungryAt !== null && Date.parse(unit.hungryAt) <= nowMs;
  if (hungry) return { ...unit, state: "hungry" };
  if (!Number.isFinite(ready) || !Number.isFinite(started)) return unit;
  if (ready <= nowMs && !unit.away) return { ...unit, state: "ready", progress: 1, isWatered: true };
  return { ...unit, state: "working", progress: progressAt(nowMs), isWatered: true };
}

/**
 * The row this browser expects once a feed it just sent actually lands,
 * computed the same way `feedStackAcres` computes it server-side (see
 * lib/server/stackacres-service.ts): `readyAt` moves forward by however long
 * the animal was starving, and the feed window restarts from `nowMs`. The
 * caller applies this to its own unit list the instant the tap is sent, so a
 * fed hen goes back to work under the same finger that touched it rather than
 * a network round trip later -- withLocalClock-style local derivation then
 * reads `working` straight off these timestamps with no further help.
 *
 * Only ever called on a unit already `hungry` (`unitRowAction` never offers
 * `feed` otherwise), so `hungryAt` is guaranteed set; the `NaN` fallbacks
 * below only guard a malformed timestamp, not that case.
 *
 * A guess, not a promise: the real response, or a refusal's own `round`,
 * always overwrites whatever this predicted.
 */
export function optimisticallyFedUnit(
  unit: StackAcresUnitSnapshot,
  nowMs: number,
  comfort = 1,
): StackAcresUnitSnapshot {
  const hungrySince = unit.hungryAt ? Date.parse(unit.hungryAt) : NaN;
  const starvedMs = Number.isFinite(hungrySince) ? Math.max(0, nowMs - hungrySince) : 0;
  const readyAt = Date.parse(unit.readyAt);
  const pushed = (Number.isFinite(readyAt) ? readyAt : nowMs) + starvedMs;
  const hungerMs = STACKACRES_CATALOGUE[unit.stock].hungerMs;
  return {
    ...unit,
    readyAt: new Date(pushed).toISOString(),
    hungryAt:
      hungerMs === null
        ? null
        : new Date(nowMs + hungerWindowMs(hungerMs, comfort)).toISOString(),
  };
}

/**
 * The animal this browser expects the instant a `care` tap is sent, computed
 * the same way `careForStackAcresAnimal` computes it server-side. A guess,
 * like every other helper here: the response overwrites it, and a refusal's
 * own round rolls it back.
 *
 * Tending moves no clock at all -- not `readyAt`, not `hungryAt`. It is the
 * one tend in this game that is purely about the animal rather than about
 * its timer, which is exactly why it can be free.
 */
export function optimisticallyCaredUnit(
  unit: StackAcresUnitSnapshot,
  today: string,
): StackAcresUnitSnapshot {
  const care = applyCare(
    { caredOn: unit.caredOn ?? null, careStreak: unit.careStreak ?? 0, careBonus: unit.careBonus ?? 0 },
    today,
  );
  return { ...unit, caredOn: care.caredOn, careStreak: care.careStreak, careBonus: care.careBonus };
}

/**
 * The prediction for watering a crop: it stops reading dry and the soil darkens now, before the
 * write lands. The server settles the row to today first, so this does the same.
 */
export function optimisticallyWateredUnit(
  unit: StackAcresUnitSnapshot,
  nowMs: number,
  day: number,
): StackAcresUnitSnapshot {
  const careBonus = Math.min(CARE_BONUS_CAP, (unit.careBonus ?? 0) + 1);
  if (unit.growDays == null) return { ...unit, state: "working", careBonus };
  const watered = waterCrop(
    {
      bedCrop: unit.stock,
      growDays: unit.growDays,
      daysGrown: unit.daysGrown ?? 0,
      settledDay: unit.settledDay ?? day,
      wateredDay: unit.wateredDay ?? null,
    },
    day,
    unit.selfWatering === true,
  );
  return {
    ...unit,
    state: "working",
    daysGrown: watered.daysGrown,
    settledDay: watered.settledDay,
    wateredDay: watered.wateredDay,
    progress: cropProgress(watered, day, unit.selfWatering === true),
    isWatered: true,
    seed: false,
    careBonus,
  };
}

export function optimisticallyStockedUnit(input: {
  id: string;
  stock: StackAcresStock;
  permanent: boolean;
  inGreenhouse: boolean;
  nowMs: number;
  day: number;
  soilSlot?: number | null;
  enriched?: boolean;
}): StackAcresUnitSnapshot {
  const def = STACKACRES_CATALOGUE[input.stock];
  // Deliberately does NOT apply a soil tier's growth multiplier. Which bed
  // this crop lands in is the server's own choice (`assignSoilSlot` picks the
  // lowest free slot, which depends on what every other crop is standing in),
  // so the client cannot know it without duplicating that search and reading
  // the whole soil layout. The prediction is therefore PESSIMISTIC on tiered
  // ground: it shows the un-bonused cycle for the fraction of a second before
  // the response lands and replaces the row with the real one. A crop
  // finishing sooner than predicted reads as a pleasant correction.
  const crop = growsByDays(input.stock)
    ? sownCrop(
        plantingDays(
          input.stock, input.day,
          (input.inGreenhouse ? GREENHOUSE_GROWTH_MULTIPLIER : 1) * enrichedGrowthMultiplier(input.enriched === true), input.inGreenhouse,
        ),
        input.day,
      )
    : null;
  const durationMs = crop ? crop.growDays * STACKACRES_DAY_MS : def.durationMs;
  return {
    id: input.id,
    stock: input.stock,
    // The catalogue's own one-cycle seed price, notionally -- what the ledger
    // records for a bought unit too (see `buyStackAcresStock`).
    stake: def.seedCost,
    yieldQuantity: baseYieldQuantity(input.stock),
    startedAt: new Date(input.nowMs).toISOString(),
    readyAt: new Date(input.nowMs + durationMs).toISOString(),
    progress: 0,
    hungryAt: def.hungerMs === null ? null : new Date(input.nowMs + def.hungerMs).toISOString(),
    thirstyAt: null,
    ...(crop
      ? {
          growDays: crop.growDays,
          daysGrown: 0,
          settledDay: crop.settledDay,
          wateredDay: null,
          selfWatering: !def.needsWater,
        }
      : {}),
    ...(def.needsWater
      ? { state: "dry" as const, isWatered: false, seed: true }
      : { state: "working" as const, isWatered: true, seed: false }),
    muckFee: null,
    permanent: input.permanent,
    housedIn: input.inGreenhouse ? "greenhouse" : null,
    soilSlot: input.soilSlot ?? null,
    ...freshAnimalCare(),
  };
}

/**
 * The unit list with one row gone -- what `clear` (paying a mucked unit's
 * fee) and `retire` (sending a bought unit away) both produce. Pure list
 * filter; the caller handles any Gold the action also moves.
 */
export function withoutStackAcresUnit(
  units: readonly StackAcresUnitSnapshot[],
  unitId: string,
): StackAcresUnitSnapshot[] {
  return units.filter((unit) => unit.id !== unitId);
}

/**
 * A permanent (bought-outright) unit's row the instant its own collect is
 * sent -- it never leaves like a one-cycle sowing does, it restarts. Mirrors
 * `collectStackAcresUnit`'s restart branch exactly (see
 * lib/server/stackacres-store.ts): the clock restarts at `readyAt =
 * durationMs` from now (the catalogue's own duration, not the Greenhouse's --
 * a permanent unit is never Greenhouse-housed, `stockStackAcres` only sets
 * `permanent` on the outdoor path); a crop comes back as seed, or watered on
 * a piped bed; `hungryAt`/`lastFedAt` does NOT --
 * an animal can be fed at any moment, so carrying its feed clock across a
 * restart costs nothing extra.
 */
export function optimisticallyRestartedUnit(
  unit: StackAcresUnitSnapshot,
  nowMs: number,
  day: number,
): StackAcresUnitSnapshot {
  const def = STACKACRES_CATALOGUE[unit.stock];
  const crop = unit.growDays != null;
  const base = {
    ...unit,
    startedAt: new Date(nowMs).toISOString(),
    readyAt: new Date(nowMs + (crop ? (unit.growDays ?? 1) * STACKACRES_DAY_MS : def.durationMs)).toISOString(),
    progress: 0,
    muckFee: null,
    // The care bonus belongs to the batch that was just collected, so a
    // restart starts it over. The STREAK is not touched: that is a fact
    // about the player's habit, not about this cycle's produce.
    careBonus: 0,
  };
  if (!crop) return { ...base, state: "working" };
  const restarted = { ...base, daysGrown: 0, settledDay: day, wateredDay: null };
  // A crop restarts as dry seed, the same as a fresh sowing. A piped one or wheat grows without water.
  return unit.selfWatering === true
    ? { ...restarted, state: "working", isWatered: true, seed: false }
    : { ...restarted, state: "dry", isWatered: false, seed: true };
}
