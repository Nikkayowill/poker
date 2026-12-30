/**
 * The town's book, which Umar keeps and will read from. Each page is written from what this farmer's save shows:
 * nothing in it is remembered separately, so it can't say a thing that didn't happen.
 */

import type { InstitutionId } from "../institutions";
import { REVIVAL_MAX_STAGE } from "../revival";
import type { Business, TalkContext } from "./types";

const PLACES: Readonly<Record<InstitutionId, string>> = {
  shelter: "The shelter at the chapel",
  grocery: "The Market",
  gym: "The gym",
  safety: "The Fire and Police station",
};

const ROUNDS = ["had its first repairs", "had its second round of repairs", "was fully restored"] as const;

const BOUGHT: Readonly<Record<Business, string>> = {
  market: "The Market changed hands. Mr. Marlowe sold it, and the farmer bought it.",
  restaurant: "The restaurant has a new owner, who also grows what it cooks.",
  bakery: "The bakery belongs to the farmer now. The bread has not noticed, which is as it should be.",
};

/** Whole stories only: Umar does not write down a thing that is still being told. */
const WHOLE_STORY = 4;

function entered(daysAgo: number | null): string {
  if (daysAgo === null) return "";
  if (daysAgo === 0) return " I wrote that down today.";
  if (daysAgo === 1) return " I wrote that down yesterday.";
  return ` I wrote that down ${daysAgo} days ago.`;
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/**
 * What a page is about, whatever day it is read on. "I wrote that down 3 days ago" is tomorrow's "4 days ago",
 * and that alone must not make an old page new.
 */
export function pageKey(page: string): string {
  return page.replace(/ I wrote that down .*$/, "");
}

/** The pages, in the order he reads them. Never empty: a farmer with nothing behind them gets the blank page. */
export function bookPages(c: TalkContext): string[] {
  const pages: string[] = [];
  for (const id of ["shelter", "grocery", "gym", "safety"] as const) {
    const stage = Math.min(REVIVAL_MAX_STAGE, c.revival[id]);
    if (stage >= 1) pages.push(`${PLACES[id]} ${ROUNDS[stage - 1]}, paid for by the farmer from Ray's place.${entered(c.repaired[id])}`);
  }
  if (c.community.shelter > 0) pages.push(`Sent to the shelter through the Supply Board, from one farm: ${count(c.community.shelter, "delivery", "goods")}. I count them. Somebody should.`);
  if (c.community.grocery > 0) pages.push(`Sent to the Market's shelves from the same farm: ${count(c.community.grocery, "delivery", "goods")}.`);
  for (const business of ["market", "restaurant", "bakery"] as const) if (c.owns[business]) pages.push(BOUGHT[business]);
  if (c.homes > 0) pages.push(`${count(c.homes, "home in town now belongs", "homes in town now belong")} to the farmer, and the people in them have stayed in them.`);
  if (c.friends > 0) pages.push(`By my count the farmer has ${count(c.friends, "friend", "friends")} in this town. I count carefully.`);
  const told = Object.values(c.stories).filter((chapters) => (chapters ?? 0) >= WHOLE_STORY).length;
  if (told > 0) pages.push(`${count(told, "person has", "people have")} told the farmer their whole story. I do not write down what was said. Only that they chose to.`);
  const kept = c.farm.animals.hen + c.farm.animals.sheep + c.farm.animals.cow;
  if (kept > 0) {
    const names = c.farm.named.slice(0, 3).map((animal) => animal.name);
    const called = names.length === 0 ? "" : names.length === 1 ? ` One is called ${names[0]}.` : ` Among them: ${names.slice(0, -1).join(", ")} and ${names.at(-1)}.`;
    pages.push(`The farm keeps ${count(kept, "animal", "animals")}.${called}`);
  }
  if (c.farm.ribbons > 0) pages.push(`${count(c.farm.ribbons, "ribbon", "ribbons")} from the farm fair, the newest for ${c.farm.ribbonFor}.`);
  if (c.farm.longestFish) pages.push(`From our waters the farmer has landed ${count(c.farm.fishKinds, "kind", "kinds")} of fish. The longest was ${/^[aeiou]/.test(c.farm.longestFish.fish) ? "an" : "a"} ${c.farm.longestFish.fish} of ${c.farm.longestFish.cm} centimetres.`);
  if (pages.length === 0) return ["The newest page is blank. I am keeping it for you."];
  return [...pages, "That is where the book stops, for now. The next page is yours."];
}
