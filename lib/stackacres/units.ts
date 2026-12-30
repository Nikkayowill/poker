/** Pure derivation from stored unit rows to what StackAcres renders. */

import { STACKACRES_CATALOGUE, isLivestock, isMarketLivestock, type StackAcresStock } from "./catalogue";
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

export interface StackAcresUnitRow {
  id: string;
  status: "working" | "mucked";
  stock: StackAcresStock;
  stake: number;
  yieldQuantity: number;
  startedAt: string;
  readyAt: string;
  lastFedAt: string | null;
  lastWateredAt: string | null;
  /**
   * `growDays` is snapshotted at sowing, `daysGrown` is as of `settledDay`, and `wateredDay` is the growing day
   * the soil was last watered.
   */
  growDays?: number | null;
  daysGrown?: number | null;
  settledDay?: number | null;
  wateredDay?: number | null;
  muckFee: number | null;
  soilSlot: number | null;
  permanent: boolean;
  version: number;
  /** Snapshotted at stocking and never rewritten. */
  housedIn: "greenhouse" | null;
  mapTx?: number | null;
  mapTy?: number | null;
  movedOn?: string | null;
  movedLost?: boolean;
  caredOn?: string | null;
  careStreak?: number;
  careBonus?: number;
  away?: HerdAway | null;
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
  /** The mother of one still growing up, so it can keep by her. */
  mother?: string;
}

/** What one batch comes to, all told. Old age never takes the last of it. */
export function batchFor(unit: Pick<StackAcresUnitRow, "yieldQuantity" | "feedBonus" | "careBonus" | "life">): number {
  const made = unit.yieldQuantity + (unit.feedBonus ?? 0) + (unit.careBonus ?? 0);
  return Math.max(Math.min(1, made), made + (unit.life?.bonus ?? 0));
}

/**
 * All three are client-side distinctions; the row stays `working` until a write settles it, so a phone clock
 * cannot fake a payout.
 */
export type StackAcresUnitState = "working" | "hungry" | "dry" | "ready" | "mucked";

export interface StackAcresUnitSnapshot {
  id: string;
  state: StackAcresUnitState;
  stock: StackAcresStock;
  stake: number;
  yieldQuantity: number;
  startedAt: string;
  readyAt: string;
  progress: number | null;
  hungryAt: string | null;
  thirstyAt: string | null;
  growDays?: number | null;
  daysGrown?: number | null;
  settledDay?: number | null;
  wateredDay?: number | null;
  selfWatering?: boolean;
  isWatered: boolean;
  seed: boolean;
  soilSlot: number | null;
  muckFee: number | null;
  permanent: boolean;
  housedIn: "greenhouse" | null;
  mapTx?: number | null;
  mapTy?: number | null;
  movedOn?: string | null;
  movedLost?: boolean;
  caredOn?: string | null;
  careStreak?: number;
  careBonus?: number;
  away?: HerdAway | null;
  feedBonus?: number;
  /** See `StackAcresUnitRow.life`. */
  life?: UnitLife;
}

export function dayCount(days: number): string {
  return `${days} ${days === 1 ? "day" : "days"}`;
}

/** Watered days a growing crop still needs, never less than one. */
export function cropDaysLeft(unit: Pick<StackAcresUnitSnapshot, "growDays" | "daysGrown">): number {
  return Math.max(1, (unit.growDays ?? 1) - (unit.daysGrown ?? 0));
}

function progressOf(startedAt: string, readyAt: string, atMs: number): number {
  const started = Date.parse(startedAt);
  const ready = Date.parse(readyAt);
  if (!Number.isFinite(started) || !Number.isFinite(ready) || ready <= started) return 1;
  return Math.min(1, Math.max(0, (atMs - started) / (ready - started)));
}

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

export function hungerWindowMs(catalogueHungerMs: number, comfort: number): number {
  if (!Number.isFinite(comfort) || comfort <= 1) return catalogueHungerMs;
  return Math.round(catalogueHungerMs * comfort);
}

export function isUnwateredSeedRow(row: Pick<StackAcresUnitRow, "stock" | "lastWateredAt">): boolean {
  return STACKACRES_CATALOGUE[row.stock].needsWater && row.lastWateredAt === null;
}

function isSelfWatering(stock: StackAcresStock, irrigated: boolean): boolean {
  return irrigated || !STACKACRES_CATALOGUE[stock].needsWater;
}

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
 * Fast-forwards through fully spoiled past cycles: a `spoils` unit still hungry at its own `readyAt` pays nothing
 * and a fresh cycle starts there. Every later spoil repeats on exactly `durationMs`, so the count is a division,
 * not a loop.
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

  const hungryAt = hungryAtFor({ stock: row.stock, lastFedAt: row.lastFedAt }, comfort);
  const hungryAtMs = hungryAt ? Date.parse(hungryAt) : NaN;
  if (!Number.isFinite(hungryAtMs) || hungryAtMs > readyAtMs || nowMs < readyAtMs) return unchanged;

  // Asked of the Barn-widened window, not the catalogue's: comfort can buy a farm out of repeat spoiling.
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
 * An animal that finished its batch before its next meal fell due has nothing left to starve, so it waits to be
 * collected. Hogs and steers still want that meal: it is the last of the weight they are sold by.
 */
export function finishedBeforeHungry(stock: StackAcresStock, readyAt: string, hungryAt: string): boolean {
  return !isMarketLivestock(stock) && Date.parse(hungryAt) >= Date.parse(readyAt);
}

/**
 * When the batch after a collection counts its last meal from. A meal that fell due while the last batch waited is
 * still owed, so it starts hungry, but not for longer than it has been running.
 */
export function restartedFedAt(stock: StackAcresStock, lastFedAt: string | null, now: Date, comfort = 1): string | null {
  const { hungerMs } = STACKACRES_CATALOGUE[stock];
  if (hungerMs === null || lastFedAt === null) return lastFedAt;
  const earliest = now.getTime() - hungerWindowMs(hungerMs, comfort);
  return Date.parse(lastFedAt) < earliest ? new Date(earliest).toISOString() : lastFedAt;
}

/** Checked before readiness: a hungry unit's clock is frozen, or a starving animal would quietly finish. */
export function isStackAcresUnitHungry(
  row: Pick<StackAcresUnitRow, "status" | "stock" | "lastFedAt" | "startedAt" | "readyAt" | "life">,
  now: Date,
  comfort = 1,
): boolean {
  if (row.status !== "working" || !isLivestock(row.stock) || row.life?.idle) return false;
  const effective = effectiveStackAcresCycle(row, now, comfort);
  const hungryAt = hungryAtFor({ stock: row.stock, lastFedAt: effective.lastFedAt }, comfort);
  if (!hungryAt || finishedBeforeHungry(row.stock, effective.readyAt, hungryAt)) return false;
  return Date.parse(hungryAt) <= now.getTime();
}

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
  if (isStackAcresUnitHungry(row, now, comfort)) return false;
  const effective = effectiveStackAcresCycle(row, now, comfort);
  const ready = Date.parse(effective.readyAt);
  return Number.isFinite(ready) && ready <= now.getTime();
}

const NO_IRRIGATED_UNITS: ReadonlySet<string> = new Set<string>();
const NO_AWAY_UNITS: ReadonlyMap<string, HerdAway> = new Map<string, HerdAway>();

export function toStackAcresUnitSnapshots(
  rows: readonly StackAcresUnitRow[],
  now: Date,
  day: number,
  irrigatedUnitIds: ReadonlySet<string> = NO_IRRIGATED_UNITS,
  comfort = 1,
  awayUnits: ReadonlyMap<string, HerdAway> = NO_AWAY_UNITS,
): StackAcresUnitSnapshot[] {
  return rows.map((row) => {
    const base = {
      id: row.id,
      stock: row.stock,
      stake: row.stake,
      yieldQuantity: row.yieldQuantity,
      permanent: row.permanent,
      housedIn: row.housedIn,
      soilSlot: row.soilSlot,
      mapTx: row.mapTx ?? null,
      mapTy: row.mapTy ?? null,
      movedOn: row.movedOn ?? null,
      movedLost: row.movedLost ?? false,
      thirstyAt: null,
    };
    if (row.status === "mucked") {
      return {
        ...base,
        state: "mucked",
        startedAt: row.startedAt,
        readyAt: row.readyAt,
        progress: null,
        hungryAt: null,
        isWatered: true,
        seed: false,
        muckFee: row.muckFee,
        caredOn: null,
        careStreak: 0,
        careBonus: 0,
      };
    }

    const irrigated = irrigatedUnitIds.has(row.id);
    const away = awayUnits.get(row.id) ?? null;
    const alive = {
      ...base,
      caredOn: row.caredOn ?? null,
      careStreak: row.careStreak ?? 0,
      careBonus: row.careBonus ?? 0,
      away,
      feedBonus: row.feedBonus ?? 0,
      muckFee: null,
    };
    const crop = isLivestock(row.stock) ? null : cropDaysOf(row, day);
    if (crop) {
      const selfWatering = isSelfWatering(row.stock, irrigated);
      const dry = isCropDry(crop, day, selfWatering);
      const ripe = isCropRipe(crop, day, selfWatering);
      const settled = settleCrop(crop, day, selfWatering);
      return {
        ...alive,
        state: ripe ? "ready" : dry ? "dry" : "working",
        startedAt: row.startedAt,
        readyAt: row.readyAt,
        progress: cropProgress(crop, day, selfWatering),
        hungryAt: null,
        growDays: settled.growDays,
        daysGrown: settled.daysGrown,
        settledDay: settled.settledDay,
        wateredDay: settled.wateredDay,
        selfWatering,
        isWatered: !dry,
        seed: dry && isUnwateredSeedRow(row),
      };
    }

    const hungry = isStackAcresUnitHungry(row, now, comfort);
    const ready = away === null && isStackAcresUnitReady(row, now, day, irrigated, comfort);
    const effective = effectiveStackAcresCycle(row, now, comfort);
    return {
      ...alive,
      state: ready ? "ready" : hungry ? "hungry" : "working",
      startedAt: effective.startedAt,
      readyAt: effective.readyAt,
      progress: progressOf(effective.startedAt, effective.readyAt, now.getTime()),
      hungryAt: row.life?.idle ? null : hungryAtFor({ stock: row.stock, lastFedAt: effective.lastFedAt }, comfort),
      isWatered: true,
      seed: false,
      // Eaten by a batch that spoiled, so it adds nothing to this one.
      ...(effective.startedAt === row.startedAt ? {} : { feedBonus: 0 }),
      ...(row.life ? { life: row.life } : {}),
    };
  });
}

function cropOfSnapshot(unit: StackAcresUnitSnapshot, growDays: number, day: number) {
  return {
    bedCrop: unit.stock,
    growDays,
    daysGrown: unit.daysGrown ?? 0,
    settledDay: unit.settledDay ?? day,
    wateredDay: unit.wateredDay ?? null,
  };
}

/**
 * A hen left hungry past its batch has lost it and begun another (`effectiveStackAcresCycle`). The server works that
 * out on every read, so a farm left open has to as well, or it asks for a meal the server says she doesn't want.
 */
function withSpoiledBatches(unit: StackAcresUnitSnapshot, nowMs: number, comfort: number): StackAcresUnitSnapshot {
  if (!STACKACRES_CATALOGUE[unit.stock].spoils || unit.hungryAt === null || nowMs < Date.parse(unit.readyAt)) return unit;
  const window = Date.parse(hungryAtFor({ stock: unit.stock, lastFedAt: new Date(0).toISOString() }, comfort) ?? "");
  const lastFedAt = new Date(Date.parse(unit.hungryAt) - window).toISOString();
  const { startedAt, readyAt, lastFedAt: fedAt } = effectiveStackAcresCycle({ ...unit, lastFedAt }, new Date(nowMs), comfort);
  if (startedAt === unit.startedAt) return unit;
  return { ...unit, startedAt, readyAt, hungryAt: hungryAtFor({ stock: unit.stock, lastFedAt: fedAt }, comfort), feedBonus: 0 };
}

export function withLocalClockUnit(stored: StackAcresUnitSnapshot, nowMs: number, day: number, comfort = 1): StackAcresUnitSnapshot {
  // One growing up or at rest has no clock of its own running.
  if (stored.state === "mucked" || stored.life?.idle) return stored;
  const unit = withSpoiledBatches(stored, nowMs, comfort);
  if (unit.growDays != null) {
    const crop = cropOfSnapshot(unit, unit.growDays, day);
    const selfWatering = unit.selfWatering === true;
    // Settled to today, the same step a server write takes, so the days read right and a later pass from this
    // snapshot cannot count a turnover twice.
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

  const hungry = unit.hungryAt !== null && Date.parse(unit.hungryAt) <= nowMs && !finishedBeforeHungry(unit.stock, unit.readyAt, unit.hungryAt);
  if (hungry) return { ...unit, state: "hungry" };
  if (!Number.isFinite(ready) || !Number.isFinite(started)) return unit;
  if (ready <= nowMs && !unit.away) return { ...unit, state: "ready", progress: 1, isWatered: true };
  return { ...unit, state: "working", progress: progressAt(nowMs), isWatered: true };
}

export function optimisticallyFedUnit(
  stored: StackAcresUnitSnapshot,
  nowMs: number,
  comfort = 1,
): StackAcresUnitSnapshot {
  const unit = withSpoiledBatches(stored, nowMs, comfort);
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

export function optimisticallyWateredUnit(
  unit: StackAcresUnitSnapshot,
  day: number,
): StackAcresUnitSnapshot {
  const careBonus = Math.min(CARE_BONUS_CAP, (unit.careBonus ?? 0) + 1);
  if (unit.growDays == null) return { ...unit, state: "working", careBonus };
  const watered = waterCrop(cropOfSnapshot(unit, unit.growDays, day), day, unit.selfWatering === true);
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
  /** Under a sprinkler. */
  irrigated?: boolean;
  rainy?: boolean;
  comfort?: number;
}): StackAcresUnitSnapshot {
  const def = STACKACRES_CATALOGUE[input.stock];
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
  const selfWatering = crop !== null && isSelfWatering(input.stock, input.irrigated === true);
  const rainedOn = def.needsWater && !selfWatering && input.rainy === true && !input.inGreenhouse;
  return {
    id: input.id,
    stock: input.stock,
    stake: def.seedCost,
    yieldQuantity: baseYieldQuantity(input.stock),
    startedAt: new Date(input.nowMs).toISOString(),
    readyAt: new Date(input.nowMs + durationMs).toISOString(),
    progress: 0,
    hungryAt: hungryAtFor({ stock: input.stock, lastFedAt: new Date(input.nowMs).toISOString() }, input.comfort),
    thirstyAt: null,
    ...(crop
      ? {
          growDays: crop.growDays,
          daysGrown: 0,
          settledDay: crop.settledDay,
          wateredDay: rainedOn ? input.day : null,
          selfWatering,
        }
      : {}),
    ...(def.needsWater && !selfWatering && !rainedOn
      ? { state: "dry" as const, isWatered: false, seed: true }
      : { state: "working" as const, isWatered: true, seed: false }),
    muckFee: null,
    permanent: input.permanent,
    housedIn: input.inGreenhouse ? "greenhouse" : null,
    soilSlot: input.soilSlot ?? null,
    ...freshAnimalCare(),
  };
}

export function withoutStackAcresUnit(
  units: readonly StackAcresUnitSnapshot[],
  unitId: string,
): StackAcresUnitSnapshot[] {
  return units.filter((unit) => unit.id !== unitId);
}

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
    careBonus: 0,
    feedBonus: 0,
  };
  if (!crop) {
    // As `restartedFedAt` has it on the server.
    const owed = unit.hungryAt !== null && Date.parse(unit.hungryAt) <= nowMs;
    return owed ? { ...base, state: "hungry", hungryAt: base.startedAt } : { ...base, state: "working" };
  }
  const restarted = { ...base, daysGrown: 0, settledDay: day, wateredDay: null };
  return unit.selfWatering === true
    ? { ...restarted, state: "working", isWatered: true, seed: false }
    : { ...restarted, state: "dry", isWatered: false, seed: true };
}
