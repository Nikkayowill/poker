import "server-only";
import { heldMemory } from "./stackacres-memory";

import type { CoatHad, CoatPair, Traits } from "@/lib/stackacres/bloodlines";
import type { Ribbon } from "@/lib/stackacres/stud-and-fair";
import { createStackAcresUnit, getStackAcresUnit, listStackAcresUnits, type StoredStackAcresUnit } from "./stackacres-store";
import { adminClient } from "./supabase-admin";

/**
 * Persistence for the herd book (lib/stackacres/bloodlines.ts): the farm's
 * count of days its player was there, and one row per animal, kept after it
 * has gone (20261227173828_stackacres_herd_book.sql).
 *
 * THE BOOK CAN BE MISSING. Until that migration is applied every read answers
 * null, and the farm plays exactly as it did before there was one.
 */

export interface StoredHerdAnimal {
  unitId: string;
  stock: string;
  name: string | null;
  bornOn: number;
  traits: Traits;
  coat: CoatPair;
  parents: [string, string] | null;
  generation: number;
  expecting: { withId: string; dueOn: number } | null;
  bredYear: number | null;
  young: number;
  batches: number;
  leftOn: number | null;
}

export interface StoredHerd {
  days: number;
  /** The last farm day the herd's count moved on, or null for a herd nobody has kept yet. */
  lastDay: number | null;
  animals: StoredHerdAnimal[];
  gone: StoredHerdAnimal[];
  /** Farm fair results, newest first, or null while the stud and the fair are not open here. */
  ribbons: Ribbon[] | null;
  /** Every coat pair the farm has had, by kind, or null where the read does not answer them. */
  coats: CoatHad[] | null;
}

/** An animal the book has not met: how old it is, and what it is made of. */
export interface NewHerdAnimal {
  unitId: string;
  age: number;
  traits: Traits;
  coat: CoatPair;
}

interface MemoryHerd {
  days: number;
  lastDay: number | null;
  book: Map<string, StoredHerdAnimal>;
  ribbons?: Ribbon[];
  welcomes?: Promise<void>;
}

const memoryHerds = heldMemory("Herds", () => new Map<string, MemoryHerd>());

/** Test seam only. */
export function __resetStackAcresHerdsForTest(): void {
  memoryHerds.clear();
}

/** Test seam only: gives one animal this many batches more, as if they had been collected. */
export function __giveStackAcresBatchesForTest(profileId: string, unitId: string, batches: number): void {
  const animal = memoryHerds.get(profileId)?.book.get(unitId);
  if (animal) animal.batches += batches;
}

/** Test seam only: moves a farm's herd days on, as if the player had been there for them. */
export function __ageStackAcresHerdForTest(profileId: string, days: number): void {
  const herd = memoryHerds.get(profileId);
  if (herd) herd.days += days;
}

/**
 * PostgREST could not find the function or table: the migration is not applied here yet. The farm then runs with
 * no herd book. Logged, because on production the migration is applied and this would mean a function went missing.
 */
function isMissing(error: { code?: string; message?: string }): boolean {
  const missing = error.code === "PGRST202" || error.code === "PGRST205" || error.code === "42883" || error.code === "42P01";
  if (missing) console.error("stackacres.herd_book_missing", { code: error.code, message: error.message });
  return missing;
}

type Raw = Record<string, unknown>;

function animalFrom(row: Raw): StoredHerdAnimal {
  const int = (key: string) => (row[key] === null || row[key] === undefined ? null : Number(row[key]));
  const text = (key: string) => (row[key] === null || row[key] === undefined ? null : String(row[key]));
  const [a, b, withId, dueOn] = [text("parent_a"), text("parent_b"), text("expecting_with"), int("due_on")];
  return {
    unitId: String(row.unit_id),
    stock: String(row.stock),
    name: text("name"),
    bornOn: Number(row.born_on),
    traits: { giving: Number(row.giving), hardy: Number(row.hardy), gentle: Number(row.gentle) },
    coat: String(row.coat),
    parents: a !== null && b !== null ? [a, b] : null,
    generation: Number(row.generation),
    expecting: withId !== null && dueOn !== null ? { withId, dueOn } : null,
    bredYear: int("bred_year"),
    young: Number(row.young),
    // Absent until the migration that counts them is applied, and then no grown animal ages.
    batches: Number(row.batches ?? 0),
    leftOn: int("left_on"),
  };
}

function herdFrom(data: unknown): StoredHerd {
  const raw = data as { days: number; last_day: number | string | null; animals: Raw[]; gone: Raw[]; ribbons?: Raw[]; coats?: Raw[] };
  return {
    days: Number(raw.days),
    lastDay: raw.last_day === null ? null : Number(raw.last_day),
    animals: raw.animals.map(animalFrom),
    gone: raw.gone.map(animalFrom),
    ribbons: raw.ribbons?.map((row) => ({ season: Number(row.season), stock: String(row.stock), unitId: String(row.unit_id), name: String(row.name), place: Number(row.place) })) ?? null,
    coats: raw.coats?.map((row) => ({ stock: String(row.stock), coat: String(row.coat) })) ?? null,
  };
}

const GONE_SHOWN = 24;
const KEPT = new Set(["hen", "pig", "cattle"]);

function fromMemory(herd: MemoryHerd | undefined): StoredHerd {
  const all = [...(herd?.book.values() ?? [])].map((animal) => structuredClone(animal));
  const coats = new Map<string, CoatHad>();
  for (const { stock, coat } of all) {
    if (KEPT.has(stock)) coats.set(`${stock}:${coat}`, { stock, coat });
  }
  return {
    days: herd?.days ?? 0,
    lastDay: herd?.lastDay ?? null,
    animals: all.filter((animal) => animal.leftOn === null),
    gone: all.filter((animal) => animal.leftOn !== null && KEPT.has(animal.stock)).reverse().slice(0, GONE_SHOWN),
    ribbons: [...(herd?.ribbons ?? [])].sort((a, b) => b.season - a.season || a.stock.localeCompare(b.stock)).slice(0, GONE_SHOWN),
    coats: [...coats.values()].sort((a, b) => a.stock.localeCompare(b.stock) || a.coat.localeCompare(b.coat)),
  };
}

export async function readStackAcresHerd(profileId: string): Promise<StoredHerd | null> {
  const supabase = adminClient();
  if (!supabase) return fromMemory(memoryHerds.get(profileId));
  const { data, error } = await supabase.rpc("read_homestead_herd", { p_profile_id: profileId });
  if (error) {
    if (isMissing(error)) return null;
    throw new Error(`Could not read the herd book: ${error.message}`);
  }
  return herdFrom(data);
}

/** Brings the book up to date with the farm as it stands. Running it twice on one farm day changes nothing. */
export async function keepStackAcresHerd(profileId: string, day: number, arrivals: readonly NewHerdAnimal[]): Promise<StoredHerd | null> {
  const supabase = adminClient();
  if (!supabase) {
    const herd = memoryHerds.get(profileId) ?? { days: 0, lastDay: null, book: new Map<string, StoredHerdAnimal>() };
    memoryHerds.set(profileId, herd);
    if (herd.lastDay === null) herd.lastDay = day;
    else if (herd.lastDay < day) {
      herd.lastDay = day;
      herd.days += 1;
    }
    const units = new Map((await listStackAcresUnits(profileId)).map((unit) => [unit.id, unit]));
    for (const { unitId, age, traits, coat } of arrivals) {
      const unit = units.get(unitId);
      if (!unit || herd.book.has(unitId)) continue;
      herd.book.set(unitId, {
        unitId, stock: unit.stock, name: null, bornOn: herd.days - age, traits, coat, parents: null, generation: 1, expecting: null, bredYear: null, young: 0, batches: 0, leftOn: null,
      });
    }
    for (const animal of herd.book.values()) {
      if (animal.leftOn === null && !units.has(animal.unitId)) Object.assign(animal, { leftOn: herd.days, expecting: null });
    }
    return fromMemory(herd);
  }
  const { data, error } = await supabase.rpc("keep_homestead_herd", {
    p_profile_id: profileId,
    p_day: day,
    p_new: arrivals.map(({ unitId, age, traits, coat }) => ({ unit_id: unitId, age, ...traits, coat })),
  });
  if (error) {
    if (isMissing(error)) return null;
    throw new Error(`Could not keep the herd book: ${error.message}`);
  }
  return herdFrom(data);
}

/** One more batch for each of these. One the book has not met is passed over: it is written in with none given. */
export async function countStackAcresBatches(profileId: string, unitIds: readonly string[]): Promise<void> {
  const supabase = adminClient();
  if (!supabase) {
    for (const unitId of unitIds) {
      const animal = memoryHerds.get(profileId)?.book.get(unitId);
      if (animal && animal.leftOn === null) animal.batches += 1;
    }
    return;
  }
  const { error } = await supabase.rpc("count_homestead_batches", { p_profile_id: profileId, p_units: unitIds });
  if (error && !isMissing(error)) throw new Error(`Could not count the batches: ${error.message}`);
}

/** False when there is no such animal here. `name` is already cleaned, and null puts back the one it came with. */
export async function nameStackAcresAnimal(profileId: string, unitId: string, name: string | null): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const animal = memoryHerds.get(profileId)?.book.get(unitId);
    if (!animal || animal.leftOn !== null) return false;
    animal.name = name;
    return true;
  }
  const { data, error } = await supabase.rpc("name_homestead_animal", { p_profile_id: profileId, p_unit_id: unitId, p_name: name });
  if (error) throw new Error(`Could not name that animal: ${error.message}`);
  return data === true;
}

/** Writes a pairing the caller has already checked and been paid for. False when either one is no longer free. */
export async function pairStackAcresAnimals(profileId: string, carrierId: string, partnerId: string, carryDays: number, year: number): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const herd = memoryHerds.get(profileId);
    const pair = [herd?.book.get(carrierId), herd?.book.get(partnerId)];
    const units = await Promise.all([getStackAcresUnit(profileId, carrierId), getStackAcresUnit(profileId, partnerId)]);
    if (!herd || carrierId === partnerId || units.includes(null)) return false;
    if (pair.some((animal) => !animal || animal.leftOn !== null || animal.expecting !== null || animal.bredYear === year)) return false;
    for (const animal of pair) animal!.bredYear = year;
    pair[0]!.expecting = { withId: partnerId, dueOn: herd.days + carryDays };
    return true;
  }
  const { data, error } = await supabase.rpc("pair_homestead_animals", {
    p_profile_id: profileId,
    p_carrier: carrierId,
    p_partner: partnerId,
    p_carry_days: carryDays,
    p_year: year,
  });
  if (error) throw new Error(`Could not pair them: ${error.message}`);
  return data === true;
}

interface NewYoung {
  unitId: string;
  stake: number;
  yieldQuantity: number;
  startedAt: Date;
  readyAt: Date;
  traits: Traits;
  coat: CoatPair;
}

/** Brings a young one onto the farm and into the book together. "not-due" and "no-room" wrote nothing. */
export async function welcomeStackAcresYoung(
  profileId: string,
  carrier: StoredStackAcresUnit,
  cap: number,
  young: NewYoung,
): Promise<{ unitId: string } | "not-due" | "no-room"> {
  const supabase = adminClient();
  if (!supabase) {
    const herd = memoryHerds.get(profileId);
    if (!herd) return "not-due";
    // SQL locks the parent and checks capacity on insert. Queue welcomes per farm so the next
    // one sees both the new unit and its parent's updated page, even for different parents.
    const run = (herd.welcomes ?? Promise.resolve()).then(async () => {
      const parent = herd.book.get(carrier.id);
      if (!parent?.expecting || parent.leftOn !== null || parent.expecting.dueOn > herd.days) return "not-due" as const;
      const units = await listStackAcresUnits(profileId);
      if (units.filter((unit) => unit.stock === carrier.stock).length >= cap) return "no-room" as const;
      const { withId } = parent.expecting;
      const other = herd.book.get(withId);
      const unit = await createStackAcresUnit(profileId, {
        id: young.unitId, stock: carrier.stock, stake: young.stake, yieldQuantity: young.yieldQuantity, startedAt: young.startedAt, readyAt: young.readyAt, lastFedAt: young.startedAt, lastWateredAt: null, permanent: true,
      });
      herd.book.set(unit.id, {
        unitId: unit.id, stock: unit.stock, name: null, bornOn: herd.days, traits: young.traits, coat: young.coat, parents: [carrier.id, withId],
        generation: Math.max(parent.generation, other?.generation ?? 1) + 1, expecting: null, bredYear: null, young: 0, batches: 0, leftOn: null,
      });
      parent.expecting = null;
      parent.young += 1;
      if (other) other.young += 1;
      return { unitId: unit.id };
    });
    herd.welcomes = run.then(() => undefined, () => undefined);
    return run;
  }
  const { data, error } = await supabase.rpc("welcome_homestead_young", {
    p_profile_id: profileId,
    p_carrier: carrier.id,
    p_unit_id: young.unitId,
    p_stake: young.stake,
    p_yield: young.yieldQuantity,
    p_started_at: young.startedAt.toISOString(),
    p_ready_at: young.readyAt.toISOString(),
    p_giving: young.traits.giving,
    p_hardy: young.traits.hardy,
    p_gentle: young.traits.gentle,
    p_coat: young.coat,
  });
  if (error) {
    if (error.code === "23514" && /cap reached/.test(error.message)) return "no-room";
    throw new Error(`Could not bring the young one home: ${error.message}`);
  }
  return data === true ? { unitId: young.unitId } : "not-due";
}

/** Writes a pairing with the visiting sire that the caller has checked and been paid for. False when it can't be. */
export async function pairStackAcresStud(profileId: string, carrierId: string, studId: string, carryDays: number, year: number): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    if ((await getStackAcresUnit(profileId, carrierId)) === null) return false;
    // Check and reserve the carrier without yielding to a competing visit.
    const herd = memoryHerds.get(profileId);
    const carrier = herd?.book.get(carrierId);
    if (!herd || !carrier || carrier.leftOn !== null || carrier.expecting !== null || carrier.bredYear === year) return false;
    if (herd.book.has(studId)) return false;
    carrier.bredYear = year;
    carrier.expecting = { withId: studId, dueOn: herd.days + carryDays };
    return true;
  }
  const { data, error } = await supabase.rpc("pair_homestead_stud", {
    p_profile_id: profileId,
    p_carrier: carrierId,
    p_stud: studId,
    p_carry_days: carryDays,
    p_year: year,
  });
  if (error) throw new Error(`Could not send for him: ${error.message}`);
  return data === true;
}

/** False when this kind has been entered this season, and nothing was written. */
export async function enterStackAcresFair(profileId: string, entry: Ribbon & { score: number }): Promise<boolean> {
  const supabase = adminClient();
  if (!supabase) {
    const herd = memoryHerds.get(profileId);
    if (!herd) return false;
    herd.ribbons ??= [];
    if (herd.ribbons.some((ribbon) => ribbon.season === entry.season && ribbon.stock === entry.stock)) return false;
    const { season, stock, unitId, name, place } = entry;
    herd.ribbons.push({ season, stock, unitId, name, place });
    return true;
  }
  const { data, error } = await supabase.rpc("enter_homestead_fair", {
    p_profile_id: profileId,
    p_season: entry.season,
    p_stock: entry.stock,
    p_unit_id: entry.unitId,
    p_name: entry.name,
    p_place: entry.place,
    p_score: entry.score,
  });
  if (error) throw new Error(`Could not enter the fair: ${error.message}`);
  return data === true;
}
