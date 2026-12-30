/**
 * The hired hand. The wage is charged by the chores pass once per game day while the farm is open; days away are
 * never billed.
 */

import { STACKACRES_CATALOGUE, isStackAcresCrop, type StackAcresCrop } from "./catalogue";
import { isStackAcresUnitDry, isStackAcresUnitReady, type StackAcresUnitRow } from "./units";

export const HIRED_HAND_NAME = "Earl";

export const HIRED_HAND_DAILY_WAGE = 45;

export const HIRED_HAND_BEDS_TO_HIRE = 6;

export const HIRED_HAND_CHORES_EVERY_MS = 20_000;

export const HIRED_HAND_BEDS_PER_PASS = 4;

export const HIRED_HAND_ALREADY = `${HIRED_HAND_NAME} already works for you.`;
export const HIRED_HAND_NOT_ENOUGH_BEDS = `${HIRED_HAND_NAME} wants ${HIRED_HAND_BEDS_TO_HIRE} beds to work before he signs on.`;
export const HIRED_HAND_CANT_PAY = `${HIRED_HAND_NAME} wants his first day's ${HIRED_HAND_DAILY_WAGE} Gold up front.`;
export const HIRED_HAND_QUIT = `${HIRED_HAND_NAME} quit. You couldn't pay his ${HIRED_HAND_DAILY_WAGE} Gold wage.`;

export interface HiredHandView {
  name: string;
  wage: number;
  paidThroughDay: number;
}

export interface HiredHandChores {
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
