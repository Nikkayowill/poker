/**
 * How a crop grows: in growing days, not minutes. Time away only counts as far as stored moisture or irrigation
 * allows.
 */

import { ENRICHED_GROWTH_MULTIPLIER } from "./soil-enrich";
import { retainsWater } from "./weather";
import { outdoorDays } from "./regional";
import { isStackAcresCrop, STACKACRES_CATALOGUE, isLivestock, type StackAcresStock } from "./catalogue";

export interface CropDays {
  bedCrop?: StackAcresStock;
  growDays: number;
  daysGrown: number;
  settledDay: number;
  wateredDay: number | null;
}

interface CropDayFields {
  stock: StackAcresStock;
  growDays?: number | null;
  daysGrown?: number | null;
  settledDay?: number | null;
  wateredDay?: number | null;
}

export function growsByDays(stock: StackAcresStock): boolean {
  return !isLivestock(stock);
}

export function effectiveGrowDays(stock: StackAcresStock, multiplier = 1): number {
  const base = STACKACRES_CATALOGUE[stock].growDays;
  if (base === null) throw new Error(`${stock} is not grown by days`);
  return Math.max(1, Math.round(base * multiplier));
}

/** Growth is counted in whole days, so glass saves a day or two on most crops and none on the quickest. */
export const GLASS_GROWTH_LINE = "Most crops ripen a farm day or two sooner under glass, safe from the weather. A one-day crop doesn't. You still water them.";

/**
 * Whether an enriched bed would bring this crop on any sooner. Growth is counted in whole days, so on a one or two
 * day crop it saves nothing, and the bed keeps what the beans put in it for one that can use it.
 */
export function enrichmentHelps(stock: StackAcresStock): boolean {
  return growsByDays(stock) && effectiveGrowDays(stock, ENRICHED_GROWTH_MULTIPLIER) < effectiveGrowDays(stock);
}

export function sownCrop(growDays: number, day: number): CropDays {
  return { growDays, daysGrown: 0, settledDay: day, wateredDay: null };
}

export function cropDaysOf(row: CropDayFields, day: number): CropDays | null {
  if (!growsByDays(row.stock)) return null;
  const growDays = row.growDays ?? STACKACRES_CATALOGUE[row.stock].growDays;
  if (growDays === null) return null;
  return {
    ...(retainsWater(row.stock, row.wateredDay ?? day) ? { bedCrop: row.stock } : {}),
    growDays,
    daysGrown: row.daysGrown ?? 0,
    settledDay: row.settledDay ?? day,
    wateredDay: row.wateredDay ?? null,
  };
}

export function daysGrownAt(crop: CropDays, day: number, selfWatering: boolean): number {
  if (day <= crop.settledDay) return Math.min(crop.growDays, crop.daysGrown);
  const turned = day - crop.settledDay;
  const until = crop.wateredDay === null ? crop.settledDay
    : crop.wateredDay + (retainsWater(crop.bedCrop, crop.wateredDay) ? 2 : 1);
  const gained = selfWatering ? turned : Math.max(0, Math.min(day, until) - crop.settledDay);
  return Math.min(crop.growDays, crop.daysGrown + gained);
}

export function isCropRipe(crop: CropDays, day: number, selfWatering: boolean): boolean {
  return daysGrownAt(crop, day, selfWatering) >= crop.growDays;
}

export function isCropDry(crop: CropDays, day: number, selfWatering: boolean): boolean {
  if (selfWatering) return false;
  if (isCropRipe(crop, day, selfWatering)) return false;
  return crop.wateredDay !== day && !(crop.wateredDay === day - 1 && retainsWater(crop.bedCrop, day - 1));
}

export function cropProgress(crop: CropDays, day: number, selfWatering: boolean): number {
  return Math.min(1, daysGrownAt(crop, day, selfWatering) / crop.growDays);
}

export function settleCrop(crop: CropDays, day: number, selfWatering: boolean): CropDays {
  if (day <= crop.settledDay) return crop;
  return { ...crop, daysGrown: daysGrownAt(crop, day, selfWatering), settledDay: day };
}

export function waterCrop(crop: CropDays, day: number, selfWatering: boolean): CropDays {
  const settled = settleCrop(crop, day, selfWatering);
  return { ...settled, wateredDay: day };
}

export function plantingDays(stock: StackAcresStock, day: number, multiplier: number, sheltered: boolean) {
  const base = effectiveGrowDays(stock, multiplier);
  return !sheltered && isStackAcresCrop(stock) ? outdoorDays(stock, day, base) : base;
}
