/** What an hour of each kind of play brings in. Fishing and hunting are sampled from the game's own odds. */
import { mulberry32, hashString } from "@/lib/seeded-random";
import { pickCaughtFish, type CastTier } from "@/lib/stackacres/fishing";
import { HUNTING_TAGS_PER_WEEK } from "@/lib/stackacres/hunting-tags";
import { FISHING_CAST_ENERGY, HUNTING_STALK_ENERGY, ENERGY_MAX } from "@/lib/stackacres/energy";
import { harvestYield, QUARRY_CATALOGUE, rollTrail, WEAPON_PRICES, type HuntingWeapon } from "@/lib/stackacres/hunting";
import { MAX_PAID_ORDERS, ORDER_WAGE, QUALITY_TIP } from "@/lib/stackacres/restaurant-shift";
import { farmBoardEntry } from "@/lib/stackacres/farm-board";
import { ASSUMPTIONS } from "./assumptions";
import type { Prices } from "./prices";

export type Skill = "beginner" | "average" | "experienced" | "expert";
export const SKILLS: readonly Skill[] = ["beginner", "average", "experienced", "expert"];

const CAST_BY_SKILL: Readonly<Record<Skill, { cast: CastTier; bait: boolean; miss: number }>> = {
  beginner: { cast: "short", bait: false, miss: 0.3 },
  average: { cast: "mid", bait: false, miss: 0.2 },
  experienced: { cast: "long", bait: false, miss: 0.1 },
  expert: { cast: "perfect", bait: true, miss: 0.05 },
};

/** Mean Gold of one cast, across both waters and day and night. */
export function fishingPerCast(skill: Skill, prices: Prices, seed: number, samples = 20_000): number {
  const random = mulberry32(hashString(`fishing:${skill}:${seed}`));
  const { cast, bait, miss } = CAST_BY_SKILL[skill];
  let gold = 0;
  for (let i = 0; i < samples; i++) {
    if (random() < miss) {
      if (bait) gold -= prices["sell.radish"];
      continue;
    }
    const species = pickCaughtFish(random, { water: i % 2 ? "lake" : "harbour", night: i % 4 < 2, bait, cast });
    gold += prices[`sell.${species}`] - (bait ? prices["sell.radish"] : 0);
  }
  return gold / samples;
}

const HUNT_BY_SKILL: Readonly<Record<Skill, { weapon: HuntingWeapon; tag: boolean; miss: number; prime: number }>> = {
  beginner: { weapon: "bow", tag: false, miss: 0.5, prime: 0 },
  average: { weapon: "bow", tag: true, miss: 0.35, prime: 0.1 },
  experienced: { weapon: "rifle", tag: true, miss: 0.2, prime: 0.25 },
  expert: { weapon: "rifle", tag: true, miss: 0.1, prime: 0.5 },
};

/** Stalks in a game week for somebody who spends all of every day's energy in the woods. */
const STALKS_PER_WEEK = 7 * Math.floor(ENERGY_MAX / HUNTING_STALK_ENERGY);

/** Mean Gold of one stalk. Taking big game uses up a tag, and the Store sells only so many a game week. */
export function huntingPerStalk(skill: Skill, prices: Prices, seed: number, samples = 20_000): number {
  const random = mulberry32(hashString(`hunting:${skill}:${seed}`));
  const { weapon, tag, miss, prime } = HUNT_BY_SKILL[skill];
  let gold = 0;
  let tags = 0;
  for (let i = 0; i < samples; i++) {
    if (tag && i % STALKS_PER_WEEK === 0) tags = HUNTING_TAGS_PER_WEEK;
    const species = rollTrail({ weapon, tag: tags > 0, hour: 6 + Math.floor(random() * 14) }, random);
    if (random() < miss) continue;
    if (QUARRY_CATALOGUE[species].bigGame) {
      tags -= 1;
      gold -= prices["price.huntingTag"];
    }
    const got = harvestYield(species, random() < prime ? "prime" : "clean");
    gold += got.quantity * prices[`sell.${got.item}`] + got.pelts * prices["sell.pelt"];
  }
  return gold / samples;
}

export const weaponPrice = (skill: Skill) => WEAPON_PRICES[HUNT_BY_SKILL[skill].weapon];

const QUALITY_BY_SKILL: Readonly<Record<Skill, number>> = { beginner: 0.35, average: 0.6, experienced: 0.8, expert: 0.95 };

export function shiftOrderPay(skill: Skill): number {
  return ORDER_WAGE + Math.round(QUALITY_TIP * QUALITY_BY_SKILL[skill]);
}

export interface ProfessionRow {
  profession: string;
  skill: Skill;
  goldPerAction: number;
  actionSeconds: number;
  goldPerActiveMinute: number;
  /** Most actions one farm day allows: energy for fishing and hunting, paid orders for shifts. */
  actionsPerFarmDay: number;
  goldPerFarmDay: number;
  upfront: number;
}

export function professionRows(prices: Prices, seed = 1): ProfessionRow[] {
  const rows: ProfessionRow[] = [];
  const add = (profession: string, skill: Skill, per: number, seconds: number, cap: number, upfront = 0) =>
    rows.push({
      profession, skill, goldPerAction: per, actionSeconds: seconds,
      goldPerActiveMinute: (per * 60) / seconds,
      actionsPerFarmDay: cap,
      goldPerFarmDay: per * Math.min(cap, (ASSUMPTIONS.minutesPerFarmDay * 60) / seconds),
      upfront,
    });
  for (const skill of SKILLS) {
    add("Fishing", skill, fishingPerCast(skill, prices, seed), ASSUMPTIONS.seconds.cast, ENERGY_MAX / FISHING_CAST_ENERGY);
    add("Hunting", skill, huntingPerStalk(skill, prices, seed), ASSUMPTIONS.seconds.stalk, ENERGY_MAX / HUNTING_STALK_ENERGY, weaponPrice(skill));
    add("Kitchen paid shift", skill, shiftOrderPay(skill), ASSUMPTIONS.seconds.paidOrder, MAX_PAID_ORDERS);
  }
  return rows;
}

/** The daily and weekly Farm Board Gold, if every job is finished and claimed. */
export function farmBoardPerDay(): number {
  const value = (code: string) => farmBoardEntry(code)?.goldReward ?? 0;
  return value("easy") + value("steady") + value("long") / 7;
}
