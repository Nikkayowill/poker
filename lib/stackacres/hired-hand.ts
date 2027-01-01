/**
 * The hired hand. The wage is charged by the chores pass once per game day while the farm is open; days away are
 * never billed.
 */

import { STACKACRES_CATALOGUE, isStackAcresCrop, type StackAcresCrop } from "./catalogue";
import { STACKACRES_DAY_MS } from "./clock";
import { itemSellPrice, yieldItemOf } from "./items";
import { isStackAcresUnitDry, isStackAcresUnitReady, type StackAcresUnitRow, type StackAcresUnitSnapshot } from "./units";

export const HIRED_HAND_NAME = "Earl";

export const HIRED_HAND_DAILY_WAGE = 45;

export const HIRED_HAND_BEDS_TO_HIRE = 6;

export const HIRED_HAND_CHORES_EVERY_MS = 20_000;

export const HIRED_HAND_BEDS_PER_PASS = 4;

export const HIRED_HAND_ALREADY = `${HIRED_HAND_NAME} already works for you.`;
export const HIRED_HAND_NOT_ENOUGH_BEDS = `${HIRED_HAND_NAME} wants ${HIRED_HAND_BEDS_TO_HIRE} beds to work before he signs on.`;
export const HIRED_HAND_CANT_PAY = `${HIRED_HAND_NAME} wants ${HIRED_HAND_DAILY_WAGE} Gold up front for his first farm day.`;
export const HIRED_HAND_QUIT = `${HIRED_HAND_NAME} quit. You couldn't pay his ${HIRED_HAND_DAILY_WAGE} Gold wage.`;

/** He is paid by the farm day, so no label may say just "a day". */
export const HIRED_HAND_WAGE_LABEL = `${HIRED_HAND_DAILY_WAGE} Gold a farm day`;

type BedRow = Pick<StackAcresUnitSnapshot, "stock" | "yieldQuantity" | "growDays" | "permanent">;

/**
 * Gold a farm day from the crops in the ground, sold raw, less the seed for the next ones. No hand-watering bonus is
 * counted, because a bed he waters earns none (lib/server/stackacres/hired-hand.ts).
 */
export function bedsEarnPerFarmDay(units: readonly BedRow[]): number {
  let total = 0;
  for (const { stock, yieldQuantity, growDays, permanent } of units) {
    if (!isStackAcresCrop(stock)) continue;
    const def = STACKACRES_CATALOGUE[stock];
    const days = Math.max(1, growDays ?? def.growDays ?? 1);
    total += (yieldQuantity * itemSellPrice(yieldItemOf(stock)!) - (permanent ? 0 : def.seedCost)) / days;
  }
  return Math.round(total);
}

/** What he does and all he costs, said before he is hired and while he works. */
export function hiredHandTerms(units: readonly BedRow[]): string[] {
  const earn = bedsEarnPerFarmDay(units);
  const yours = !units.some((unit) => isStackAcresCrop(unit.stock))
    ? "Nothing is growing in your beds right now."
    : `The crops in your beds earn about ${earn.toLocaleString("en-US")} a farm day, sold as they are${earn < HIRED_HAND_DAILY_WAGE ? ". That is less than he costs." : "."}`;
  return [
    `${HIRED_HAND_NAME} waters, picks and replants your beds while your farm is open, using your seeds.`,
    `He costs ${HIRED_HAND_WAGE_LABEL}, about ${Math.round(STACKACRES_DAY_MS / 60_000)} real minutes. ${yours}`,
    "Beds he waters miss the extra crops you get for watering by hand.",
  ];
}

export interface HiredHandView {
  name: string;
  wage: number;
  paidThroughDay: number;
}

export interface HiredHandChores {
  /** The unit may already have been harvested and replaced when the response arrives. */
  slots?: Record<string, number>;
  blocked?: boolean;
  watered: string[];
  harvested: string[];
  wagePaid: number;
  quit: boolean;
  /** Crops he picked and had no seed to sow again, so their beds lie bare. */
  outOfSeed: StackAcresCrop[];
}

export const NO_HAND_CHORES: HiredHandChores = { watered: [], harvested: [], wagePaid: 0, quit: false, outOfSeed: [] };

/** Said after a pass that left a bed bare, or null. */
export function outOfSeedLine(crops: readonly StackAcresCrop[]): string | null {
  if (crops.length === 0) return null;
  const names = crops.map((crop) => STACKACRES_CATALOGUE[crop].label.toLowerCase());
  return `${HIRED_HAND_NAME} has no ${names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names[0]} seed left to sow.`;
}

export function hiredHandWageDue(paidThroughDay: number, today: number): boolean {
  return today > paidThroughDay;
}

export function hiredHandChoresDue(choresAtMs: number, nowMs: number): boolean {
  return nowMs - choresAtMs >= HIRED_HAND_CHORES_EVERY_MS;
}

type ChoreRow = Pick<
  StackAcresUnitRow,
  | "id"
  | "status"
  | "stock"
  | "startedAt"
  | "readyAt"
  | "lastFedAt"
  | "lastWateredAt"
  | "growDays"
  | "daysGrown"
  | "settledDay"
  | "wateredDay"
>;

export function pickHiredHandChores(
  rows: readonly ChoreRow[],
  day: number,
  irrigated: ReadonlySet<string>,
  limit = HIRED_HAND_BEDS_PER_PASS,
): { water: string[]; harvest: string[] } {
  const crops = rows.filter((row) => row.status === "working" && isStackAcresCrop(row.stock));
  const dry = crops
    .filter((row) => isStackAcresUnitDry(row, day, irrigated.has(row.id)))
    .sort((a, b) => Date.parse(a.lastWateredAt ?? a.startedAt) - Date.parse(b.lastWateredAt ?? b.startedAt));
  const water = dry.slice(0, limit).map((row) => row.id);
  const ripe = crops
    .filter((row) => isStackAcresUnitReady(row, new Date(0), day, irrigated.has(row.id)))
    .sort((a, b) => Date.parse(a.readyAt) - Date.parse(b.readyAt));
  const harvest = ripe.slice(0, Math.max(0, limit - water.length)).map((row) => row.id);
  return { water, harvest };
}
