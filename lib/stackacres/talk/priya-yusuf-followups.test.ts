import { expect, it } from "vitest";
import { FRESH_REVIVAL, NEVER_REPAIRED } from "../revival";
import { UNKNOWN_FARM } from "./farm-known";
import { MATTER_STEPS } from "./matter";
import { PEOPLE } from "./people";
import type { TalkContext } from "./types";

it.each([
  ["priya", "big pot", "three recipes"],
  ["sam", "dent in Dad's ladle", "how brown"],
  ["tilly", "blue paper", "whole crew"],
  ["tomas", "mostly socks", "Two nods"],
  ["winnie", "a daisy", "whole plain stone"],
])("%s only mentions the outcome the farmer has heard", (name, first, second) => {
  function everyday(told: number, advice: 0 | 1) {
    const ctx: TalkContext = {
      hour: 12, day: 21, rainy: false, revival: FRESH_REVIVAL, repaired: NEVER_REPAIRED, farm: UNKNOWN_FARM,
      sold: null, homes: 0, friends: 0, visiting: false, landlord: false, fitness: 0, community: { shelter: 0, grocery: 0 },
      holding: {}, owns: { market: false, restaurant: false, bakery: false }, points: 0, giftedToday: false, wanted: 0,
      loved: null, firstGift: null, chapter: null, stories: {}, talks: 20, lastDay: 20, matter: { told, advice }, matters: {},
    };
    return PEOPLE[name].general.flatMap((line) => {
      if (typeof line === "string") return line;
      return (line.minTalks ?? 0) <= ctx.talks && (!line.when || line.when(ctx)) ? line.say : [];
    }).join(" ");
  }

  for (const choice of [0, 1] as const) {
    const before = everyday(MATTER_STEPS - 1, choice);
    expect(before).not.toContain(first);
    expect(before).not.toContain(second);
    const after = everyday(MATTER_STEPS, choice);
    expect(after).toContain(choice === 0 ? first : second);
    expect(after).not.toContain(choice === 0 ? second : first);
  }
});
