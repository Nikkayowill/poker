/**
 * How a crop grows: in growing days, like Stardew, not in minutes.
 *
 * A growing day runs 6 AM to 6 AM (`growDayAt` in ./clock.ts). A crop gains one
 * day of growth at each turnover, and only if its soil was watered during the
 * day that just ended. Most beds dry each morning. Cool root and brassica
 * beds may store a second day of moisture. A crop that needs no water (wheat) or sits under
 * a sprinkler grows every day on its own. Sleeping crosses a turnover, which is
 * what moves crops along; so does simply being up at 6 AM.
 *
 * Nothing ticks in the background. A row stores how many days it has grown as
 * of `settledDay`, and the day it was last watered; everything after that is a
 * pure function of today's growing day, so a read writes nothing and a refetch
 * cannot change the answer. A write settles the row to today first (`settleCrop`),
 * then applies itself.
 *
 * Time away only counts as far as stored moisture or irrigation allows.
 *
 * Pure and renderer-free. `day` always arrives as a parameter.
 */

import { retainsWater } from "./weather";
import { outdoorDays } from "./regional";
import { isStackAcresCrop, STACKACRES_CATALOGUE, isLivestock, type StackAcresStock } from "./catalogue";

/** The stored half of a crop's growth. */
export interface CropDays {
  bedCrop?: StackAcresStock;
  /** Days of growth needed, snapshotted at sowing. */
  growDays: number;
  /** Days grown as of `settledDay`. */
  daysGrown: number;
  /** The growing day `daysGrown` was last brought up to. */
  settledDay: number;
  /** The growing day this crop was last watered, or null if never. */
  wateredDay: number | null;
}

/** As much of a unit row as the crop clock reads. Absent means "sown today". */
export interface CropDayFields {
  stock: StackAcresStock;
  growDays?: number | null;
  daysGrown?: number | null;
  settledDay?: number | null;
  wateredDay?: number | null;
}

/** Whether a stock is grown by the growing-day clock. */
export function growsByDays(stock: StackAcresStock): boolean {
  return !isLivestock(stock);
}

/** Whether this crop's soil has to be watered to grow. */
export function needsWater(stock: StackAcresStock): boolean {
  return STACKACRES_CATALOGUE[stock].needsWater;
}

/**
 * The days a crop takes once its bed's soil and the Greenhouse have had their
 * say. `multiplier` is the product of those, 1 for ordinary ground; whatever it
 * comes to, a crop takes at least one day.
 */
export function effectiveGrowDays(stock: StackAcresStock, multiplier = 1): number {
  const base = STACKACRES_CATALOGUE[stock].growDays;
  if (base === null) throw new Error(`${stock} is not grown by days`);
  return Math.max(1, Math.round(base * multiplier));
}

/** A crop just sown on growing day `day`, not yet watered. */
export function sownCrop(growDays: number, day: number): CropDays {
  return { growDays, daysGrown: 0, settledDay: day, wateredDay: null };
}

/** The crop clock off a row. A row with no day fields reads as sown on `day`. */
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

/**
 * Days grown as of growing day `day`. A crop that grows by itself gains every
 * day since settlement. A thirsty one grows until the last watering runs out.
 */
export function daysGrownAt(crop: CropDays, day: number, selfWatering: boolean): number {
  if (day <= crop.settledDay) return Math.min(crop.growDays, crop.daysGrown);
  const turned = day - crop.settledDay;
  const until = crop.wateredDay === null ? crop.settledDay
    : crop.wateredDay + (retainsWater(crop.bedCrop, crop.wateredDay) ? 2 : 1);
  const gained = selfWatering ? turned : Math.max(0, Math.min(day, until) - crop.settledDay);
  return Math.min(crop.growDays, crop.daysGrown + gained);
}

/** Whether the crop has finished growing. A ripe crop stays ripe, wet or dry. */
export function isCropRipe(crop: CropDays, day: number, selfWatering: boolean): boolean {
  return daysGrownAt(crop, day, selfWatering) >= crop.growDays;
}

/** Whether the soil is dry and the crop still wants water today. */
export function isCropDry(crop: CropDays, day: number, selfWatering: boolean): boolean {
  if (selfWatering) return false;
  if (isCropRipe(crop, day, selfWatering)) return false;
  return crop.wateredDay !== day && !(crop.wateredDay === day - 1 && retainsWater(crop.bedCrop, day - 1));
}

/** 0..1 of the way grown. */
export function cropProgress(crop: CropDays, day: number, selfWatering: boolean): number {
  return Math.min(1, daysGrownAt(crop, day, selfWatering) / crop.growDays);
}

/** The row to write for `day`: days grown brought up to date, nothing else changed. */
export function settleCrop(crop: CropDays, day: number, selfWatering: boolean): CropDays {
  if (day <= crop.settledDay) return crop;
  return { ...crop, daysGrown: daysGrownAt(crop, day, selfWatering), settledDay: day };
}

/** The row to write when the crop is watered on `day`. */
export function waterCrop(crop: CropDays, day: number, selfWatering: boolean): CropDays {
  const settled = settleCrop(crop, day, selfWatering);
  return { ...settled, wateredDay: day };
}

export function plantingDays(stock: StackAcresStock, day: number, multiplier: number, sheltered: boolean) {
  const base = effectiveGrowDays(stock, multiplier);
  return !sheltered && isStackAcresCrop(stock) ? outdoorDays(stock, day, base) : base;
}
