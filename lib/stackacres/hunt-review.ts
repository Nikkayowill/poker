import {
  flightMsFor, frameFor, markFor, quarryAt, quarryBeats, resolveArrow, spriteOf, swayAt,
  type Arrow, type ShotParams,
} from "./hunt-shot";
import { huntScore } from "./hunt-words";
import type { ShotOutcome } from "./hunt-types";
import { QUARRY_SPECIES, type HuntingWeapon, type QuarrySpecies } from "./hunting";
import { clamp } from "./maths";

/** Keepsakes for one save on this device. Only a settled harvest can improve a record. */
export type HuntBook = Partial<Record<QuarrySpecies, { score: number; weapon: HuntingWeapon; prime: boolean }>>;

export function readHuntBook(raw: string | null): HuntBook {
  const book: HuntBook = {};
  if (!raw) return book;
  try {
    const value = JSON.parse(raw);
    for (const species of QUARRY_SPECIES) {
      const row = value?.[species];
      if (!Number.isInteger(row?.score) || row.score < 0 || row.score > 100) continue;
      if (row.weapon !== "bow" && row.weapon !== "rifle") continue;
      book[species] = { score: row.score, weapon: row.weapon, prime: row.prime === true };
    }
  } catch {
    // Damaged local notes never block a hunt.
  }
  return book;
}

export function recordHunt(book: HuntBook, shot: ShotOutcome, weapon: HuntingWeapon): HuntBook {
  if (!shot.harvest || shot.foul || shot.zone === "bad" || shot.zone === "miss") return book;
  const score = huntScore(shot.stalk, shot.shot);
  const before = book[shot.species];
  const prime = shot.zone === "prime";
  if (before && (before.score > score || (before.score === score && (before.prime || !prime)))) return book;
  return { ...book, [shot.species]: { score, weapon, prime } };
}

export interface HuntReview {
  params: ShotParams;
  arrows: readonly Arrow[];
}

/** Replay the actual animal and the two known points of the shot. Negative
 * time is before release. We never recorded the player's earlier hand motion. */
export function reviewArrow({ params, arrows }: HuntReview, index: number) {
  const arrow = arrows[index];
  const beats = quarryBeats(params);
  const flight = flightMsFor(params);
  const startled = index === 0 ? null : arrows[0].releaseMs + flight;
  const callMs = arrows[0].callMs;
  const impact = resolveArrow(params, beats, arrow, startled, callMs);
  const sway = swayAt(params, arrow.releaseMs, arrow.releaseMs - arrow.pressMs);
  const aim = { x: arrow.x + sway.x, y: arrow.y + sway.y };
  const kind = spriteOf(params);
  const at = (offset: number) => {
    const ms = arrow.releaseMs + offset;
    const animal = quarryAt(params, beats, ms, startled, callMs);
    const frame = animal.act === "startle" || (animal.act === "gone" && (startled !== null || callMs !== undefined))
      ? `flee${Math.floor(ms / 150) % 2}` : frameFor(animal, ms);
    return { ...animal, frame };
  };
  const from = at(0);
  const to = at(flight);
  const mark = markFor(params);
  const dx = to.x + mark.x * to.facing - impact.x;
  const dy = mark.y - impact.y;
  const missed = impact.zone === "miss" || impact.zone === "bad";
  let tip = "";
  if (impact.miss === "late" && index === 0 && callMs !== undefined) tip = "It bolted after the whistle. Line up before you call.";
  else if (impact.miss === "late") tip = "It was already leaving when the shot arrived.";
  else if (params.young) tip = "Let the young one pass. Look for an adult.";
  else if (missed) {
    const horizontal = Math.abs(dx / mark.rx) > Math.abs(dy / mark.ry);
    const shifted = to.x - from.x;
    if (from.facing !== to.facing) tip = "It turned during flight. Wait until it settles.";
    else if (horizontal && Math.abs(shifted) > mark.rx && shifted * dx > 0)
      tip = `It moved ${shifted > 0 ? "right" : "left"}. Lead it or wait for a stop.`;
    else if (horizontal && (impact.x - aim.x) * dx < 0 && Math.abs(impact.x - aim.x) > mark.rx / 2)
      tip = `Wind carried it ${dx < 0 ? "right" : "left"}. Wait for a lull.`;
    else if (!horizontal && dy > 0 && aim.y - impact.y > mark.ry)
      tip = "The shot dropped. Use a lower range mark.";
    else tip = `Hold a little ${horizontal ? (dx > 0 ? "further right" : "further left") : dy > 0 ? "higher" : "lower"} for the chest.`;
  }
  const whistle = arrow.callMs === undefined ? null : arrow.callMs - arrow.releaseMs;
  const start = -Math.min(Math.max(900, -(whistle ?? 0)), arrow.releaseMs - (startled ?? 0));
  return { whistle, aim, impact, kind, flight, mark, start, tip, from, to, at: (ms: number) => at(clamp(ms, start, flight)) };
}
