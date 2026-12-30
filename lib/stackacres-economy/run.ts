/** Builds the whole report object for a set of profiles, horizons and seeds. */
import { ASSUMPTIONS } from "./assumptions";
import { animalRows, cropRows, lifetimeRows } from "./farm";
import { housingPerDay, loanRows, loungeRows, marketDays, bestKitchen, HOME_COUNT } from "./businesses";
import { investmentRows } from "./investments";
import { machineRows, recipeRows } from "./making";
import { professionRows } from "./professions";
import { busRows, influenceRows, orderRows, repairRows } from "./town";
import { authoritativePrices, withOverrides, type Prices } from "./prices";
import { PROFILES } from "./profiles";
import { simulate, type Profile, type SimResult } from "./simulate";

export interface RunOptions {
  days: number[];
  seeds: number[];
  profiles: string[];
  /** Starting wallets to run; the dashboard filters on them. */
  startGold: number[];
  overrides: Record<string, number>;
}

export const DEFAULT_OPTIONS: RunOptions = { days: [7, 30, 60, 100, 365], seeds: [1, 2, 3], profiles: [], startGold: [1_000], overrides: {} };

export function selectProfiles(ids: readonly string[]): readonly Profile[] {
  if (ids.length === 0 || ids.includes("all")) return PROFILES;
  return ids.map((id) => {
    const found = PROFILES.find((p) => p.id === id);
    if (!found) throw new Error(`Unknown scenario "${id}". Choose from: ${PROFILES.map((p) => p.id).join(", ")}.`);
    return found;
  });
}

export interface SummaryRow {
  profile: string;
  startGold: number;
  farmDays: number;
  realDays: number;
  endGold: number;
  endGoldLow: number;
  endGoldHigh: number;
  wealth: number;
  passiveShare: number;
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);

export function summarise(results: readonly SimResult[]): SummaryRow[] {
  const groups = new Map<string, SimResult[]>();
  for (const r of results) {
    const key = `${r.profile}|${r.farmDays}|${r.startGold}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()].map((group) => {
    const golds = group.map((r) => r.endGold);
    const passive = mean(group.map((r) => r.passiveIncome));
    const total = passive + mean(group.map((r) => r.activeIncome));
    return {
      profile: group[0].profile,
      startGold: group[0].startGold,
      farmDays: group[0].farmDays,
      realDays: group[0].realDays,
      endGold: Math.round(mean(golds)),
      endGoldLow: Math.min(...golds),
      endGoldHigh: Math.max(...golds),
      wealth: Math.round(mean(group.map((r) => r.wealth))),
      passiveShare: total > 0 ? passive / total : 0,
    };
  });
}

export function buildReport(options: RunOptions = DEFAULT_OPTIONS) {
  const base = authoritativePrices();
  const prices: Prices = withOverrides(base, options.overrides);
  const profiles = selectProfiles(options.profiles);
  const results = profiles.flatMap((profile) =>
    options.startGold.flatMap((startGold) => options.days.flatMap((farmDays) =>
      options.seeds.map((seed) => simulate({ profile, farmDays, seed, startGold, prices })))));
  return {
    options,
    overridden: Object.entries(options.overrides).map(([name, value]) => ({ name, listed: base[name], value })),
    assumptions: ASSUMPTIONS,
    profiles: profiles.map((p) => ({ id: p.id, label: p.label, minutesPerDay: p.minutesPerDay, sessions: p.sessions, skill: p.skill })),
    crops: cropRows(prices),
    animals: animalRows(prices).map(({ cyclesPerRealDay, ...row }) => ({ ...row, perDayTwoSessions: row.profit * cyclesPerRealDay(2) })),
    lifetimes: lifetimeRows(prices),
    recipes: recipeRows(prices),
    machines: machineRows(prices),
    investments: investmentRows(prices),
    professions: professionRows(prices),
    market: marketDays(prices),
    loans: loanRows(prices),
    lounge: loungeRows(prices),
    kitchens: (["bakery", "restaurant"] as const).flatMap((venue) =>
      (["delivery", "farm"] as const).map((supply) => ({ supply, ...bestKitchen(venue, supply, prices) }))),
    housing: Array.from({ length: HOME_COUNT }, (_, i) => ({ homes: i + 1, perDay: housingPerDay(i + 1, prices) })),
    orders: orderRows(prices),
    repairs: repairRows(prices),
    influence: influenceRows(prices),
    trucks: busRows(),
    summary: summarise(results),
    results,
  };
}

export type EconomyReport = ReturnType<typeof buildReport>;
