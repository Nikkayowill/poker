import { STACKACRES_HOUR_MS } from "./clock";
import { z } from "zod";
import { dailyFishingSchema, mergeDaily } from "./daily-fishing";
import { FISH, FISH_DEPTH, FISHING_DEPTHS, FISHING_WATERS, FISH_SPECIES, fishInWater, fishSizeShare, type Bite, type FishingDepth, type FishingWater } from "./fishing";
import type { FishLog } from "./fish-log";
import { WATER_TOOLS, type FishingGear } from "./toolbelt";
import { calendar } from "./regional";

export const BANKS = {
  dock: "Homestead dock", shore: "Shore", east: "East pier", west: "West pier",
} as const;
export type FishingBank = keyof typeof BANKS;

export const SIGNS = {
  surface: "Rising fish", midwater: "Diving gulls", bottom: "Stirred silt",
} as const;

export interface FeedingSpot {
  depth: FishingDepth;
  power: number;
  radius: number;
}

/** One observable feeding spell per bank for three farm hours. Dawn, dusk and
 * showers bring fish up. Midday and the colder months push them deeper. */
export function feedingSpot(bank: FishingBank, day: number, hour: number, rain: boolean): FeedingSpot {
  const period = Math.floor(hour / 3);
  const shift = { dock: 0, shore: 1, east: 2, west: 3 }[bank];
  const season = calendar(day).season;
  const step = Math.abs(day * 7 + period * 5 + shift * 3 + season);
  const rising = rain || period === 2 || period === 6;
  const deep = season === 3 || period === 4;
  const depth = step % 4 === 0 ? "midwater" : rising ? "surface" : deep ? "bottom" : FISHING_DEPTHS[step % 3];
  return { depth, power: 0.27 + (step % 8) * 0.065, radius: 0.095 };
}

export function onFeedingSpot(spot: FeedingSpot, depth: FishingDepth, power: number): boolean {
  return depth === spot.depth && Math.abs(power - spot.power) <= spot.radius + 1e-9;
}

export const LEGENDS = {
  lake: {
    name: "Old Ironback", species: "sturgeon", depth: "bottom",
    story: "Ray first saw the ridges of her back in ’71. Every spring she returns to the gravel where the creek meets the lake.",
    tell: "She dives hard halfway through. Follow her down.",
  },
  harbour: {
    name: "Blue Lantern", species: "marlin", depth: "surface",
    story: "A blue fin once led Jonah home through the fog. The boat crews still look for it beyond the last buoy.",
    tell: "Watch for a sudden run to the surface halfway in.",
  },
} as const;

export function waterCount(log: FishLog, water: FishingWater): number {
  return fishInWater(water).filter((s) => log[s]).length;
}

export const LEGEND_UNLOCK = 3;
export const HEIRLOOM_UNLOCK = 5;

export function legendSpot(water: FishingWater): FeedingSpot {
  return { depth: LEGENDS[water].depth, power: 0.89, radius: 0.07 };
}

const count = z.number().int().nonnegative();
const memory = z.object({
  day: z.number().int(), hour: z.number().min(0).max(24), bank: z.enum(["dock", "shore", "east", "west"]),
  rain: z.boolean(), gear: z.enum(WATER_TOOLS), depth: z.enum(FISHING_DEPTHS),
  length: count, bait: z.boolean(), precision: z.boolean(),
});
export type CatchMemory = z.infer<typeof memory>;

const DERBIES = [
  { name: "Mixed bag", tip: "+150 per different species" },
  { name: "Sharp eye", tip: "+200 for each feeding spot hit" },
  { name: "Clean sweep", tip: "+200 for each fight at 90% accuracy" },
] as const;

export function derbyOf(day: number) {
  return DERBIES[((day % DERBIES.length) + DERBIES.length) % DERBIES.length];
}

const derby = z.object({
  day: z.number().int(),
  rounds: z.array(z.object({ species: z.enum(FISH_SPECIES).nullable(), points: count })).max(3),
});
export type Derby = z.infer<typeof derby>;
export function derbyTotal(trip: Derby): number {
  return trip.rounds.reduce((sum, round) => sum + round.points, 0);
}

/** No stake and no payout. A miss uses one of the three casts. A failed save never does. */
export function derbyCast(trip: Derby, catchInfo: { fish: Bite; precision: boolean; accuracy: number } | null): Derby {
  if (trip.rounds.length === 3) return trip;
  const species = catchInfo?.fish.species ?? null;
  let points = 0;
  if (catchInfo) {
    const { fish, precision, accuracy } = catchInfo;
    points = 100 + Math.round(100 * fishSizeShare(fish.species, fish.length) + 100 * accuracy);
    const event = derbyOf(trip.day);
    if (event === DERBIES[0] && !trip.rounds.some((r) => r.species === species)) points += 150;
    if (event === DERBIES[1] && precision) points += 200;
    if (event === DERBIES[2] && accuracy >= 0.9) points += 200;
  }
  return { ...trip, rounds: [...trip.rounds, { species, points }] };
}

export const POT_SITES = {
  flats: { name: "Eelgrass flats", catch: "Rock crab", x: 88, y: 40 },
  reef: { name: "Granite reef", catch: "Lobster", x: 239, y: 91 },
} as const;
export type PotSite = keyof typeof POT_SITES;
const pot = z.object({ setAt: count, tagged: count });
const tagRecord = z.object({
  firstDay: z.number().int(),
  count,
  rod: count.max(100).nullable(),
  net: count.max(100).nullable(),
});
const bookSchema = z.object({
  memories: z.partialRecord(z.enum(FISH_SPECIES), memory),
  pinned: z.enum(FISH_SPECIES).nullable(),
  releases: z.partialRecord(z.enum(FISHING_WATERS), tagRecord),
  daily: dailyFishingSchema.optional().catch(undefined),
  derby: derby.nullable(),
  derbyBest: count,
  chowders: count,
  pots: z.object({ flats: pot, reef: pot }),
});
export type FishingBook = z.infer<typeof bookSchema>;
export function newBook(): FishingBook {
  return {
    memories: {}, pinned: null, releases: {}, derby: null, derbyBest: 0, chowders: 0,
    pots: { flats: { setAt: 0, tagged: 0 }, reef: { setAt: 0, tagged: 0 } },
  };
}

export function recordTag(book: FishingBook, water: FishingWater, day: number, gear: FishingGear, accuracy: number): FishingBook {
  const history = book.releases[water] ?? { firstDay: day, count: 0, rod: null, net: null };
  const best = Math.max(history[gear] ?? 0, Math.round(accuracy * 100));
  const tagged = { ...history, count: history.count + 1, [gear]: best };
  return { ...book, releases: { ...book.releases, [water]: tagged } };
}

export function tagLine(book: FishingBook, water: FishingWater): string {
  const record = book.releases[water];
  if (!record) return "No tags yet";
  const date = calendar(record.firstDay);
  const best = (gear: FishingGear) => record[gear] == null ? "—" : `${record[gear]}%`;
  return `First tag · ${date.name} ${date.date} · Rod ${best("rod")} · Net ${best("net")}`;
}

/** A book from anywhere it could have been tampered with or cut short: the account's copy, or a request. */
export function parseBook(value: unknown): FishingBook | null {
  const result = bookSchema.safeParse(value);
  return result.success ? result.data : null;
}

const most = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.max(a, b));

/**
 * One book out of two copies of the same farm's, as when a phone and a computer have both been fishing. Nothing
 * either copy earned is lost: the longer fish is the one remembered, and every count and best is the higher of
 * the two. The pinned fish is `mine` if there is one. A derby under way is `mine` alone: it is three casts on one
 * device, and a finished one brought back from the other copy would be shown again after every catch. Its best
 * score is what travels.
 */
export function mergeBooks(mine: FishingBook, theirs: FishingBook): FishingBook {
  const memories = { ...theirs.memories };
  for (const species of FISH_SPECIES) {
    const [a, b] = [mine.memories[species], theirs.memories[species]];
    if (a && (!b || a.length >= b.length)) memories[species] = a;
  }
  const releases = { ...theirs.releases };
  for (const water of FISHING_WATERS) {
    const [a, b] = [mine.releases[water], theirs.releases[water]];
    if (a) {
      releases[water] = b
        ? { firstDay: Math.min(a.firstDay, b.firstDay), count: Math.max(a.count, b.count), rod: most(a.rod, b.rod), net: most(a.net, b.net) }
        : a;
    }
  }
  // A pot that has been hauled more is the newer one; hauling it is what cleared `setAt`.
  const pot = (site: PotSite) => {
    const [a, b] = [mine.pots[site], theirs.pots[site]];
    if (a.tagged !== b.tagged) return a.tagged > b.tagged ? a : b;
    return a.setAt >= b.setAt ? a : b;
  };
  return {
    memories,
    pinned: mine.pinned ?? theirs.pinned,
    releases,
    daily: mergeDaily(mine.daily, theirs.daily),
    derby: mine.derby,
    derbyBest: Math.max(mine.derbyBest, theirs.derbyBest),
    chowders: Math.max(mine.chowders, theirs.chowders),
    pots: { flats: pot("flats"), reef: pot("reef") },
  };
}

/** Whether two books say the same thing, whatever order their entries were written in. */
export function sameBook(a: FishingBook, b: FishingBook): boolean {
  const flat = (value: unknown): unknown =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([x], [y]) => x.localeCompare(y)).map(([key, inner]) => [key, flat(inner)]))
      : Array.isArray(value) ? value.map(flat) : value;
  return JSON.stringify(flat(a)) === JSON.stringify(flat(b));
}

export function readBook(raw: string | null): FishingBook {
  if (!raw) return newBook();
  try {
    const result = bookSchema.safeParse(JSON.parse(raw));
    if (result.success) return result.data;
  } catch {
    // The farm and its server fish log are independent of this device's notebook.
  }
  return newBook();
}

export function recordOuting(book: FishingBook, landed: { fish: Bite; moment: CatchMemory; accuracy: number } | null): FishingBook {
  const trip = book.derby && book.derby.rounds.length < 3
    ? derbyCast(book.derby, landed && { ...landed, precision: landed.moment.precision })
    : null;
  const best = trip?.rounds.length === 3 ? Math.max(book.derbyBest, derbyTotal(trip)) : book.derbyBest;
  const next = { ...book, derby: trip, derbyBest: best };
  if (!landed) return next;
  const { fish, moment } = landed;
  const current = book.memories[fish.species];
  if (current && current.length >= fish.length) return next;
  return {
    ...next, pinned: book.pinned ?? fish.species,
    memories: { ...book.memories, [fish.species]: moment },
  };
}

export function memoryOf(book: FishingBook, log: FishLog, species: keyof FishLog): CatchMemory | null {
  const entry = book.memories[species];
  return entry && entry.length === log[species]?.best ? entry : null;
}

export function derbyLine(trip: Derby): string {
  const last = trip.rounds.at(-1);
  if (trip.rounds.length === 3) return `${derbyOf(trip.day).name} · ${derbyTotal(trip)} pts · Finished`;
  return `Cast ${trip.rounds.length + 1}/3 · ${derbyTotal(trip)} pts${last && !last.species ? " · Miss" : ""}`;
}

export function speciesHint(water: FishingWater, depth: FishingDepth, night: boolean): string {
  return fishInWater(water).filter((s) => FISH_DEPTH[s] === depth && FISH[s].when !== (night ? "day" : "night"))
    .map((s) => FISH[s].label).join(", ");
}

export interface Angler {
  log: FishLog;
  book: FishingBook;
  update: (change: (before: FishingBook) => FishingBook) => void;
}

export function soakRemaining(setAt: number, now: number) {
  return setAt ? Math.max(0, setAt + STACKACRES_HOUR_MS - now) : 0;
}

export function tendPot(book: FishingBook, site: PotSite, now: number, action: "set" | "tag"): FishingBook {
  const pot = book.pots[site];
  if (action === "set" ? pot.setAt : !pot.setAt || soakRemaining(pot.setAt, now)) return book;
  const next = action === "set" ? { ...pot, setAt: now } : { setAt: 0, tagged: pot.tagged + 1 };
  return { ...book, pots: { ...book.pots, [site]: next } };
}

/** Each pull brings another section of line in. Miss and slack costs one section. */
export function haulTarget(site: PotSite, pulls: number) {
  const reef = site === "reef";
  return { needed: reef ? 3 : 2, power: [0.68, 0.32, 0.76][pulls], radius: reef ? 0.13 : 0.19 };
}
