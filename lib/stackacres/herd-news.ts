/** What the herd book has that a player would be sorry to miss: a young one waiting, and a pairing season on. */
import { liveCareStreak, unitName } from "./barn";
import { FARM_YEAR, KIND_WORDS, LIVES, inSeason, isKeptAnimal, matchProblem, seasonName, type HerdBook, type HerdRecord, type KeptAnimal, type MatchWhen } from "./bloodlines";
import { calendar } from "./regional";
import { FAIR_ENTRY_FEE, PLACE_WORDS, fairPlace, fairProblem, fairScore } from "./stud-and-fair";
import type { StackAcresUnitSnapshot } from "./units";

export interface HerdNews {
  readonly kind: "young" | "pairing" | "fair";
  readonly line: string;
}

const SEASON_DAYS = FARM_YEAR / 4;
/** A season is told of as it opens and again as it runs out, not every day of it. */
const OPENING_DAYS = 3;
const CLOSING_DAYS = 3;

export function herdNews(book: HerdBook | null, units: readonly StackAcresUnitSnapshot[], growDay: number, today?: string): HerdNews[] {
  if (!book) return [];
  const here = new Map(units.map((unit) => [unit.id, unit]));
  const nameOf = (record: HerdRecord) => {
    const unit = here.get(record.unitId);
    return unit ? unitName(unit) : "";
  };
  const animals = book.animals.filter((record) => here.has(record.unitId));
  const news: HerdNews[] = [];

  const due = animals.find((record) => record.expecting && record.expecting.dueOn <= book.days && isKeptAnimal(record.stock));
  if (due) {
    const { young } = KIND_WORDS[due.stock as KeptAnimal];
    news.push({ kind: "young", line: `${nameOf(due)} has a ${young} waiting to be met. Open Animals and tap ${nameOf(due)}.` });
  }

  // 1 on the first day of a season, 14 on the last.
  const { date } = calendar(growDay);
  const left = SEASON_DAYS - date + 1;
  if (date > OPENING_DAYS && left > CLOSING_DAYS) return news;
  // A visit today is one tap away, so its absence is no reason to keep quiet.
  const when: MatchWhen = { days: book.days, growDay, nameOf, tended: () => true, rented: (id) => here.get(id)?.permanent !== true };
  for (const kind of Object.keys(LIVES) as KeptAnimal[]) {
    if (!inSeason(kind, growDay)) continue;
    const herd = animals.filter((record) => record.stock === kind);
    if (!herd.some((a, i) => herd.slice(i + 1).some((b) => matchProblem(a, b, when) === null))) continue;
    const { many, young } = KIND_WORDS[kind];
    const season = seasonName(kind).toLowerCase();
    news.push({
      kind: "pairing",
      line: date <= OPENING_DAYS
        ? `It's ${season}, when ${many.toLowerCase()} pair up. Open Animals if you'd like a ${young}.`
        : `${left === 1 ? "Last day" : `${left} days`} of ${season} left, and ${many.toLowerCase()} won't pair again for a year. Open Animals if you'd like a ${young}.`,
    });
    break;
  }

  // Only as the season runs out, and only for one worth the fee: a day's care may lift it before then.
  if (left > CLOSING_DAYS || today === undefined || !book.ribbons) return news;
  const ribbons = book.ribbons;
  const best = animals
    .filter((record) => fairProblem(record, ribbons, when) === null)
    .map((record) => {
      const { caredOn = null, careStreak = 0 } = here.get(record.unitId)!;
      return { record, score: fairScore(record, book.days, liveCareStreak({ caredOn, careStreak, careBonus: 0 }, today)) };
    })
    .sort((a, b) => b.score - a.score)[0];
  if (best && fairPlace(best.score) <= 2) {
    news.push({
      kind: "fair",
      line: `${nameOf(best.record)} would take ${PLACE_WORDS[fairPlace(best.score)].toLowerCase()} at the farm fair, which ends ${left === 1 ? "today" : `in ${left} days`}. Open Animals and tap ${nameOf(best.record)}. Entry is ${FAIR_ENTRY_FEE} Gold.`,
    });
  }
  return news;
}
