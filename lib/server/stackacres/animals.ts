import "server-only";
import { randomUUID } from "node:crypto";

/**
 * Caring for an animal, its care gifts, and the herd book: names, pairing and young.
 */

import {
  adjustStackAcresFeed,
  adjustStackAcresSecretLedger,
  careStackAcresUnit,
  getStackAcresUnit,
  listStackAcresUnits,
  readStackAcresSecretLedgerQty,
  type StoredStackAcresUnit,
} from "../stackacres-store";
import {
  type AnimalCare,
  applyCare,
  CARE_GIFT_LADDER,
  careGiftFor,
  hasCaredToday,
  isTendable,
  liveCareStreak,
  newAnimalId,
  unitName,
} from "@/lib/stackacres/barn";
import { ensureProfile } from "../profile-store";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import {
  keepStackAcresHerd,
  nameStackAcresAnimal,
  pairStackAcresAnimals,
  pairStackAcresStud,
  enterStackAcresFair,
  type StoredHerd,
  welcomeStackAcresYoung,
} from "../stackacres-herd-book-store";
import {
  animalNameFrom,
  type HerdRecord,
  isKeptAnimal,
  KIND_WORDS,
  LIVES,
  matchProblem,
  NAME_MAX,
  pairingPrice,
  yearOf,
  youngOf,
} from "@/lib/stackacres/bloodlines";
import { FAIR_ENTRY_FEE, fairPlace, fairProblem, fairScore, fairSeasonOf, studById, studPrice, studProblem, visitingStud } from "@/lib/stackacres/stud-and-fair";
import { arrivalOf, keepHerd, readHerd, recordsOf, withLives } from "../stackacres-herd-book-service";
import { STACKACRES_CATALOGUE } from "@/lib/stackacres/catalogue";
import { baseYieldQuantity } from "@/lib/stackacres/items";
import { secureRandom } from "@/lib/secure-random";
import {
  animalNameOf,
  capacityFor,
  farmGrowDay,
  parseUnitId,
  refusal,
  snapshots,
  StackAcresRequestError,
  view,
  viewAfresh,
} from "./core";
import { payForChange } from "./payments";
import { standBeside } from "./placement";
import type { StackAcresActionResult } from "./runner";

function careGiftKey(rungIndex: number): string {
  return `care_gift_rung_${rungIndex}`;
}

/** An atomic upsert returns the new count, so exactly one of two simultaneous claims sees 1. */
async function claimCareGiftRung(profileId: string, rungIndex: number): Promise<boolean> {
  const claimed = await adjustStackAcresSecretLedger(profileId, careGiftKey(rungIndex), 1);
  return claimed === 1;
}

async function claimedCareGiftRungs(profileId: string): Promise<number[]> {
  const held = await Promise.all(
    CARE_GIFT_LADDER.map((_rung, index) =>
      readStackAcresSecretLedgerQty(profileId, careGiftKey(index)),
    ),
  );
  return held.flatMap((quantity, index) => (quantity > 0 ? [index] : []));
}

/**
 * Tends one animal: free, and it moves no clock. `careStackAcresUnit`'s where clause is what enforces once per UTC
 * day; the check here only gives the second tap a sentence.
 */
export async function careForStackAcresAnimal(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);
  const today = stackacresExchangeDay(now);

  const unit = await getStackAcresUnit(profile.id, unitId);
  // Kept in step with `settleStackAcresHerd`, which tends every animal it settles by the same rules.
  if (!unit || !isTendable(unit)) {
    throw await refusal(profile.id, now, "There is nobody here to look after.", 404);
  }

  const stored: AnimalCare = {
    caredOn: unit.caredOn ?? null,
    careStreak: unit.careStreak ?? 0,
    careBonus: unit.careBonus ?? 0,
  };
  const name = await animalNameOf(profile.id, unit);
  if (hasCaredToday(stored, today)) {
    throw await refusal(profile.id, now, `${name} has already had your time today.`);
  }

  const next = applyCare(stored, today);
  const tended = await careStackAcresUnit(unit, next);
  if (!tended) {
    throw await refusal(profile.id, now, `${name} has already had your time today.`);
  }

  const gift = await handOverCareGift(profile.id, next.careStreak);

  return {
    ...(await view(profile, now)),
    cared: {
      unitId: unit.id,
      name,
      streak: next.careStreak,
      bonus: next.careBonus,
      gift,
    },
  };
}

/** Why there is nothing to collect from one that is not at work. */
export const IDLE_MESSAGES: Readonly<Record<"young" | "resting", (name: string) => string>> = {
  young: (name) => `${name} is still growing up.`,
  resting: (name) => `${name} has earned a rest.`,
};

const NO_HERD_BOOK = "The herd book isn't open yet.";

/** The farm's animals and its book, both brought up to this moment, for an action about them. */
async function openHerdBook(profileId: string, now: Date): Promise<{ rows: StoredStackAcresUnit[]; herd: StoredHerd; records: Map<string, HerdRecord>; growDay: number }> {
  const [rows, read, growDay] = await Promise.all([listStackAcresUnits(profileId), readHerd(profileId), farmGrowDay(profileId, now)]);
  const herd = await keepHerd(profileId, read, rows, growDay);
  if (!herd) throw new StackAcresRequestError(NO_HERD_BOOK, 503, { round: await snapshots(profileId, now) });
  return { rows, herd, records: new Map(recordsOf(herd, rows).map((record) => [record.unitId, record])), growDay };
}

/**
 * Names an animal. Costs nothing, and a blank puts back the name it came with.
 *
 * The text is the player's own, so it is cleaned and bounded here whatever the
 * browser sent (`animalNameFrom`). Nobody but its owner is ever shown it: an
 * animal is only drawn on the farm it lives on.
 */
export async function nameStackAcresAnimalFor(
  token: string,
  input: { unitId: string; name: string },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const unitId = parseUnitId(input.unitId);
  const profile = await ensureProfile(token);
  const name = animalNameFrom(input.name);
  if (name === null) {
    throw new StackAcresRequestError(`Use up to ${NAME_MAX} characters, with at least one letter or number.`, 400, { round: await snapshots(profile.id, now) });
  }
  const { rows, records, growDay } = await openHerdBook(profile.id, now);
  const row = rows.find((candidate) => candidate.id === unitId);
  if (!row || !isTendable(row)) {
    throw new StackAcresRequestError("There is nobody here to name.", 404, { round: await snapshots(profile.id, now) });
  }
  // A leased animal, a hog or a steer has no page until somebody names it.
  if (!records.has(unitId)) await keepStackAcresHerd(profile.id, growDay, [arrivalOf(row)]);
  if (!(await nameStackAcresAnimal(profile.id, unitId, name === "" ? null : name))) {
    throw new StackAcresRequestError("That moved on.", 409, { round: await snapshots(profile.id, now) });
  }
  return { ...(await view(profile, now)), named: { unitId, name: name === "" ? unitName({ ...row, life: undefined }) : name } };
}

/**
 * Pairs two animals to have young. A SINK: the Gold leaves first and comes back
 * if the write does not land, the order every purchase here keeps. The rules
 * (season, age, kin, today's visit) are `matchProblem`'s; the database holds the
 * one a race could break, a pairing each a farm year.
 */
export async function pairStackAcresAnimalsFor(
  token: string,
  input: { unitId: string; withId: string },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const [unitId, withId] = [parseUnitId(input.unitId), parseUnitId(input.withId)];
  const profile = await ensureProfile(token);
  const today = stackacresExchangeDay(now);
  const { rows, herd, records, growDay } = await openHerdBook(profile.id, now);
  const [a, b] = [records.get(unitId), records.get(withId)];
  if (!a || !b || !isKeptAnimal(a.stock)) {
    throw new StackAcresRequestError("Pick two of your own animals.", 404, { round: await snapshots(profile.id, now) });
  }
  const rowOf = new Map(rows.map((row) => [row.id, row]));
  const nameOf = (record: HerdRecord) => record.name ?? unitName({ id: record.unitId, stock: rowOf.get(record.unitId)!.stock });
  const problem = matchProblem(a, b, {
    days: herd.days,
    growDay,
    tended: (id) => rowOf.get(id)?.caredOn === today,
    rented: (id) => !rowOf.get(id)?.permanent,
    nameOf,
  });
  if (problem) throw new StackAcresRequestError(problem, 409, { round: await snapshots(profile.id, now) });

  const price = pairingPrice(a.stock);
  const { carryDays } = LIVES[a.stock];
  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_pairing",
    short: `Pairing them costs ${price.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await pairStackAcresAnimals(profile.id, unitId, withId, carryDays, yearOf(growDay)))) {
        throw new StackAcresRequestError("That moved on.", 409);
      }
    },
    landed: async () =>
      (await readHerd(profile.id))?.animals.find((animal) => animal.unitId === unitId)?.expecting?.withId === withId,
  });
  return { ...(await viewAfresh(token, now)), paired: { unitId, withId, names: [nameOf(a), nameOf(b)], days: carryDays } };
}

/**
 * Brings home the young one a parent is due. Free: the pairing paid for it. It
 * takes a place in the pen like any other, so a full one keeps the parent
 * waiting, and nothing is lost by waiting.
 *
 * What it is made of is rolled here, once, and written with it.
 */
export async function welcomeStackAcresYoungFor(token: string, input: { unitId: string }, now = new Date()): Promise<StackAcresActionResult> {
  const unitId = parseUnitId(input.unitId);
  const profile = await ensureProfile(token);
  const today = stackacresExchangeDay(now);
  const { rows, herd, records } = await openHerdBook(profile.id, now);
  const parent = records.get(unitId);
  const row = rows.find((candidate) => candidate.id === unitId);
  if (!parent?.expecting || !row || !isKeptAnimal(row.stock)) {
    throw new StackAcresRequestError("There is no young one due.", 404, { round: await snapshots(profile.id, now) });
  }
  if (parent.expecting.dueOn > herd.days) {
    throw new StackAcresRequestError("Not yet. Give it a few more days.", 409, { round: await snapshots(profile.id, now) });
  }
  const sire = studById(parent.expecting.withId);
  const other = sire ?? [...herd.animals, ...herd.gone].find((animal) => animal.unitId === parent.expecting!.withId) ?? parent;
  // A visiting sire was never here to be looked after, so it is the parent's own care that counts.
  const wellCared = (sire ? [unitId] : [unitId, other.unitId]).every((id) => {
    const cared = rows.find((candidate) => candidate.id === id);
    return cared ? liveCareStreak({ caredOn: cared.caredOn ?? null, careStreak: cared.careStreak ?? 0, careBonus: 0 }, today) >= 7 : false;
  });
  const def = STACKACRES_CATALOGUE[row.stock];
  const words = KIND_WORDS[row.stock];
  const born = await welcomeStackAcresYoung(profile.id, row, await capacityFor(profile.id, row.stock), {
    unitId: newAnimalId(row.stock, withLives(rows, herd), randomUUID),
    stake: def.seedCost,
    yieldQuantity: baseYieldQuantity(row.stock),
    startedAt: now,
    readyAt: new Date(now.getTime() + def.durationMs),
    ...youngOf(parent, other, wellCared, secureRandom),
  });
  if (born === "no-room") {
    throw new StackAcresRequestError(`There's no room for a ${words.young} yet. Make a space and it will be here.`, 409, { round: await snapshots(profile.id, now) });
  }
  if (born === "not-due") {
    throw new StackAcresRequestError("That moved on.", 409, { round: await snapshots(profile.id, now) });
  }
  await standBeside(profile.id, born.unitId, row);
  return { ...(await view(profile, now)), born: { unitId: born.unitId, parentId: unitId } };
}

/**
 * Ray's gift for a care streak, if this one earns a rung nobody has claimed. It comes AFTER the tend is
 * written, never before: a gift handed out for a tend that then lost its race would be feed from nowhere.
 */
export async function handOverCareGift(profileId: string, streak: number): Promise<{ servings: number; line: string } | null> {
  const earned = careGiftFor(streak, await claimedCareGiftRungs(profileId));
  if (!earned || !(await claimCareGiftRung(profileId, earned.index))) return null;
  try {
    await adjustStackAcresFeed(profileId, earned.rung.servings);
    return { servings: earned.rung.servings, line: earned.rung.line };
  } catch (error) {
    // The rung stays claimed. Ray is not going to hand the same sack over
    // twice because the barn's own write hiccuped, and a tend that quietly
    // succeeded is a better outcome than one that throws over a gift.
    console.error("stackacres.care_gift_failed", { profileId, error });
    return null;
  }
}

const NOT_OPEN = "That isn't open on this farm yet. Try again later.";

/**
 * Sends for this farm year's visiting sire. A SINK: the Gold leaves first and comes back if the pairing did not land.
 */
export async function visitStackAcresStudFor(token: string, input: { unitId: string }, now = new Date()): Promise<StackAcresActionResult> {
  const unitId = parseUnitId(input.unitId);
  const profile = await ensureProfile(token);
  const today = stackacresExchangeDay(now);
  const { rows, herd, records, growDay } = await openHerdBook(profile.id, now);
  const a = records.get(unitId);
  const row = rows.find((candidate) => candidate.id === unitId);
  if (!a || !row || !isKeptAnimal(a.stock)) {
    throw new StackAcresRequestError("Pick one of your own animals.", 404, { round: await snapshots(profile.id, now) });
  }
  if (!herd.ribbons) throw new StackAcresRequestError(NOT_OPEN, 503, { round: await snapshots(profile.id, now) });
  const name = a.name ?? unitName({ id: unitId, stock: row.stock });
  const problem = studProblem(a, { days: herd.days, growDay, tended: () => row.caredOn === today, rented: () => !row.permanent, nameOf: () => name });
  if (problem) throw new StackAcresRequestError(problem, 409, { round: await snapshots(profile.id, now) });

  const stud = visitingStud(a.stock, growDay);
  const price = studPrice(a.stock);
  const { carryDays } = LIVES[a.stock];
  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_stud",
    short: `A visit from ${stud.name} costs ${price.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await pairStackAcresStud(profile.id, unitId, stud.unitId, carryDays, yearOf(growDay)))) {
        throw new StackAcresRequestError("That moved on.", 409);
      }
    },
    landed: async () =>
      (await readHerd(profile.id))?.animals.find((animal) => animal.unitId === unitId)?.expecting?.withId === stud.unitId,
  });
  return { ...(await viewAfresh(token, now)), paired: { unitId, withId: stud.unitId, names: [name, stud.name], days: carryDays } };
}

/**
 * Enters one animal in this season's farm fair and judges it there and then, on what the farm holds. A SINK: the
 * entry fee is the only Gold, and the prize is a ribbon.
 */
export async function enterStackAcresFairFor(token: string, input: { unitId: string }, now = new Date()): Promise<StackAcresActionResult> {
  const unitId = parseUnitId(input.unitId);
  const profile = await ensureProfile(token);
  const today = stackacresExchangeDay(now);
  const { rows, herd, records, growDay } = await openHerdBook(profile.id, now);
  const a = records.get(unitId);
  const row = rows.find((candidate) => candidate.id === unitId);
  if (!a || !row || !isKeptAnimal(a.stock)) {
    throw new StackAcresRequestError("Pick one of your own animals.", 404, { round: await snapshots(profile.id, now) });
  }
  if (!herd.ribbons) throw new StackAcresRequestError(NOT_OPEN, 503, { round: await snapshots(profile.id, now) });
  const name = a.name ?? unitName({ id: unitId, stock: row.stock });
  const problem = fairProblem(a, herd.ribbons, { days: herd.days, growDay, rented: () => !row.permanent, nameOf: () => name });
  if (problem) throw new StackAcresRequestError(problem, 409, { round: await snapshots(profile.id, now) });

  const score = fairScore(a, herd.days, liveCareStreak({ caredOn: row.caredOn ?? null, careStreak: row.careStreak ?? 0, careBonus: 0 }, today));
  const ribbon = { season: fairSeasonOf(growDay), stock: a.stock, unitId, name, place: fairPlace(score) };
  await payForChange(profile.id, now, {
    gold: FAIR_ENTRY_FEE,
    reason: "stackacres_fair",
    short: `Entering costs ${FAIR_ENTRY_FEE} Gold.`,
    change: async () => {
      if (!(await enterStackAcresFair(profile.id, { ...ribbon, score }))) throw new StackAcresRequestError("That moved on.", 409);
    },
    landed: async () =>
      (await readHerd(profile.id))?.ribbons?.some((r) => r.season === ribbon.season && r.stock === ribbon.stock && r.unitId === unitId) === true,
  });
  return { ...(await viewAfresh(token, now)), shown: ribbon };
}
