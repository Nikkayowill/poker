/**
 * Hiring at the city grocery. The server charges the hiring fee; wages come off the takings, never from the
 * wallet.
 */

import { hashString, mulberry32 } from "@/lib/seeded-random";
import type { Job } from "@/lib/stackacres-td/work-board";
import { TRAITS, type Trait, type WorkerProfile } from "@/lib/stackacres-td/work-crew";
import { STORE_PEOPLE, type StorePerson } from "@/lib/stackacres-td/store-cast";

export const JOB_LABELS: Readonly<Record<Job, { one: string; many: string; does: string }>> = {
  cashier: { one: "Cashier", many: "Cashiers", does: "Rings up shoppers at a till." },
  produce: { one: "Produce clerk", many: "Produce clerks", does: "Serves fruit and veg over the produce counter." },
  stocker: { one: "Stocker", many: "Stockers", does: "Carries crates out and fills the shelves." },
};

const BASE_WAGE: Readonly<Record<Job, number>> = { cashier: 12, produce: 14, stocker: 10 };

const TRAIT_WAGE: Readonly<Record<Trait, number>> = { overworker: 3, brisk: 2, steady: 1, dawdler: -3 };

const LEANS: Readonly<Record<Job, { hands: number; walk: number }>> = {
  cashier: { hands: 1, walk: 0.1 },
  produce: { hands: 0.6, walk: 0.4 },
  stocker: { hands: 0.4, walk: 0.6 },
};

const REST_MS = 20_000;
const ORDINARY_ENDURANCE = 120_000;

export function workRate(person: Pick<StorePerson, "job" | "profile">): number {
  const { profile, job } = person;
  const lean = LEANS[job];
  const has = (trait: Trait) => profile.traits.includes(trait);
  const hands = profile.hands * (has("brisk") ? 0.9 : 1);
  const walk = profile.walk * (has("dawdler") ? 1.2 : 1);
  const pace = 1 / (Math.pow(hands, lean.hands) * Math.pow(walk, lean.walk));
  const on = (endurance: number) => endurance / (endurance + REST_MS);
  const lasts = has("overworker") ? 0.95 : on(profile.endurance / (has("steady") ? 0.7 : 1));
  return pace * (lasts / on(ORDINARY_ENDURANCE));
}

export function hourlyWage(person: Pick<StorePerson, "job" | "profile">): number {
  const base = BASE_WAGE[person.job];
  const skill = Math.round(base * (workRate(person) - 1) * 1.5);
  const traits = person.profile.traits.reduce((sum, trait) => sum + TRAIT_WAGE[trait], 0);
  return Math.max(6, base + skill + traits);
}

export function hiringFee(person: Pick<StorePerson, "job" | "profile">): number {
  return hourlyWage(person) * 20;
}

export interface Rating {
  label: string;
  stars: number;
}

const stars = (value: number, from: number, to: number) => Math.max(1, Math.min(5, Math.round(1 + ((value - from) / (to - from)) * 4)));

export function ratings(profile: WorkerProfile): Rating[] {
  const has = (trait: Trait) => profile.traits.includes(trait);
  const hands = profile.hands * (has("brisk") ? 0.9 : 1);
  const walk = profile.walk * (has("dawdler") ? 1.2 : 1);
  const endurance = has("overworker") ? 240_000 : profile.endurance / (has("steady") ? 0.7 : 1);
  return [
    { label: "Quick hands", stars: stars(1 / hands, 1 / 1.2, 1 / 0.8) },
    { label: "On their feet", stars: stars(1 / walk, 1 / 1.3, 1 / 0.85) },
    { label: "Stamina", stars: stars(endurance, 90_000, 220_000) },
  ];
}

export interface TraitNote {
  trait: Trait;
  label: string;
  blurb: string;
  good: boolean;
}

export function traitNotes(profile: WorkerProfile): TraitNote[] {
  return profile.traits.map((trait) => ({ trait, ...TRAITS[trait], good: trait !== "dawdler" }));
}

export const BOARD_SIZE = 4;

export function applicantsFor(profileId: string, utcDay: string, staff: readonly string[]): StorePerson[] {
  const onStaff = new Set(staff);
  const random = mulberry32(hashString(`grocery-board:${profileId}:${utcDay}`));
  const lineUp = [...STORE_PEOPLE];
  for (let i = lineUp.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [lineUp[i], lineUp[j]] = [lineUp[j], lineUp[i]];
  }
  return lineUp.filter((person) => !onStaff.has(person.name)).slice(0, BOARD_SIZE);
}
