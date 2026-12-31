import "server-only";

import {
  LIVES,
  boughtBlood,
  coatOf,
  grownShare,
  ageOf,
  isKeptAnimal,
  lineBonus,
  stageOf,
  FARM_YEAR,
  type HerdBook,
  type HerdRecord,
} from "@/lib/stackacres/bloodlines";
import type { UnitLife } from "@/lib/stackacres/units";
import { countStackAcresBatches, keepStackAcresHerd, readStackAcresHerd, type NewHerdAnimal, type StoredHerd, type StoredHerdAnimal } from "./stackacres-herd-book-store";
import type { StoredStackAcresUnit } from "./stackacres-store";

/**
 * The herd book beside the farm's animals (lib/stackacres/bloodlines.ts): keeps
 * it up to date, and lays what it says over the rows everything else reads, so
 * feeding, collecting and drawing all agree on who is grown and who is resting.
 *
 * A book that can't be read never stops the farm. The animals simply go on as
 * they did before there was one.
 */

/** Bought outright and standing here: the ones that live a life. A leased or a market animal goes with its batch. */
function livesHere(row: StoredStackAcresUnit): boolean {
  return row.permanent && row.status === "working" && isKeptAnimal(row.stock);
}

/** How the book writes in an animal it has not met: a young adult, whoever it is. */
export function arrivalOf(row: Pick<StoredStackAcresUnit, "id" | "stock">): NewHerdAnimal {
  return { unitId: row.id, age: isKeptAnimal(row.stock) ? LIVES[row.stock].growDays : 0, ...boughtBlood(row.id) };
}

export async function readHerd(profileId: string): Promise<StoredHerd | null> {
  return readStackAcresHerd(profileId).catch((error: unknown) => {
    console.error("stackacres.herd_book_read_failed", { profileId, error });
    return null;
  });
}

/**
 * The book brought up to `day`. Only ever on the back of something the player
 * did: a day they were not there for is not one their animals grew older by.
 */
export async function keepHerd(profileId: string, herd: StoredHerd | null, rows: readonly StoredStackAcresUnit[], day: number): Promise<StoredHerd | null> {
  if (!herd) return null;
  const known = new Set(herd.animals.map((animal) => animal.unitId));
  const here = new Set(rows.map((row) => row.id));
  const arrivals = rows.filter((row) => livesHere(row) && !known.has(row.id)).map(arrivalOf);
  const settled = herd.lastDay !== null && herd.lastDay >= day && arrivals.length === 0 && herd.animals.every((animal) => here.has(animal.unitId));
  // A farm with no animals and no book has nothing to keep.
  if (settled || (herd.lastDay === null && arrivals.length === 0)) return herd;
  return keepStackAcresHerd(profileId, day, arrivals).catch((error: unknown) => {
    console.error("stackacres.herd_book_keep_failed", { profileId, error });
    return herd;
  });
}

/**
 * Ages everyone whose batch was just collected. The batch is already the player's, so a failure here is logged and
 * the animal simply works one batch longer.
 */
export async function ageByBatch(profileId: string, collected: readonly StoredStackAcresUnit[]): Promise<void> {
  const unitIds = collected.filter(livesHere).map((row) => row.id);
  if (unitIds.length === 0) return;
  await countStackAcresBatches(profileId, unitIds).catch((error: unknown) =>
    console.error("stackacres.herd_batch_count_failed", { profileId, unitIds, error }),
  );
}

function toRecord(animal: StoredHerdAnimal): HerdRecord {
  const { unitId, stock, name, bornOn, traits, coat, parents, generation, expecting, bredYear, young, batches } = animal;
  return { unitId, stock, name, bornOn, traits, coat, parents, generation, expecting, bredYear, young, batches };
}

/** Everyone in the book, and anyone it has not been told of yet as they will be written in. */
export function recordsOf(herd: StoredHerd, rows: readonly StoredStackAcresUnit[]): HerdRecord[] {
  const known = new Set(herd.animals.map((animal) => animal.unitId));
  const here = new Set(rows.map((row) => row.id));
  return [
    ...herd.animals.filter((animal) => here.has(animal.unitId)).map(toRecord),
    ...rows
      .filter((row) => livesHere(row) && !known.has(row.id))
      .map((row) => {
        const { unitId, age, traits, coat } = arrivalOf(row);
        return { unitId, stock: row.stock, name: null, bornOn: herd.days - age, traits, coat, parents: null, generation: 1, expecting: null, bredYear: null, young: 0, batches: 0 };
      }),
  ];
}

function lifeOf(record: HerdRecord, days: number, rented: boolean): UnitLife {
  // A rented one can be named, and that is all the book does for it: it goes back with its batch, so it does not
  // grow old here, and an old one could never be said goodbye to.
  if (rented) return { name: record.name, idle: null, grown: 1, bonus: 0, coat: "plain" };
  const stage = stageOf(record, days);
  return {
    name: record.name,
    idle: stage === "young" || stage === "resting" ? stage : null,
    grown: grownShare(record, days),
    bonus: lineBonus(record, days),
    coat: coatOf(record.coat),
    ...(stage === "young" && record.parents ? { mother: record.parents[0] } : {}),
  };
}

/** The rows with what the book says of each laid over them. */
export function withLives(rows: readonly StoredStackAcresUnit[], herd: StoredHerd | null): StoredStackAcresUnit[] {
  if (!herd) return [...rows];
  const records = new Map(recordsOf(herd, rows).map((record) => [record.unitId, record]));
  return rows.map((row) => {
    const record = records.get(row.id);
    return record ? { ...row, life: lifeOf(record, herd.days, !row.permanent) } : row;
  });
}

export function herdBookView(herd: StoredHerd | null, rows: readonly StoredStackAcresUnit[]): HerdBook | null {
  if (!herd) return null;
  return {
    days: herd.days,
    animals: recordsOf(herd, rows),
    remembered: herd.gone.map((animal) => ({
      unitId: animal.unitId,
      stock: animal.stock,
      name: animal.name,
      years: Math.floor(ageOf(animal, animal.leftOn ?? herd.days) / FARM_YEAR),
      young: animal.young,
      generation: animal.generation,
      parents: animal.parents,
    })),
    ribbons: herd.ribbons,
    coats: herd.coats,
  };
}
