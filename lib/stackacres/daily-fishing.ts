import { z } from "zod";
import { FISH, FISH_SPECIES, type Bite, type FishSpecies } from "./fishing";

const TARGETS = ["bluegill", "herring", "perch", "mackerel"] as const;

export function utcFishingDay(nowMs: number): number {
  return Math.floor(nowMs / 86_400_000);
}

export function dailyTarget(day: number): FishSpecies {
  return TARGETS[((day % TARGETS.length) + TARGETS.length) % TARGETS.length];
}

export const dailyFishingSchema = z.object({
  // UTC days from the epoch through the last representable JS date.
  day: z.number().int().nonnegative().max(100_000_000),
  species: z.enum(FISH_SPECIES),
  bestMm: z.number().int(),
}).refine(({ day, species, bestMm }) => {
  const [min, max] = FISH[species].length;
  return species === dailyTarget(day) && bestMm >= min && bestMm <= max;
});

export type DailyFishing = z.infer<typeof dailyFishingSchema>;

function valid(progress: DailyFishing | undefined): DailyFishing | undefined {
  return progress && dailyFishingSchema.safeParse(progress).success ? progress : undefined;
}

/** One entry per book. A delayed delivery can improve the same day but never replace a newer one. */
export function mergeDaily(a: DailyFishing | undefined, b: DailyFishing | undefined): DailyFishing | undefined {
  const left = valid(a);
  const right = valid(b);
  if (!left) return right;
  if (!right) return left;
  if (left.day !== right.day) return left.day > right.day ? left : right;
  return left.bestMm >= right.bestMm ? left : right;
}

export function recordDaily(previous: DailyFishing | undefined, day: number, fish: Bite): DailyFishing | undefined {
  return mergeDaily(previous, { day, species: fish.species, bestMm: fish.length });
}

export function dailyBest(progress: DailyFishing | undefined, day: number): number {
  return progress?.day === day && valid(progress) ? progress.bestMm : 0;
}
