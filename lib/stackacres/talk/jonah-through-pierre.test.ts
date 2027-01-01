import { expect, it } from "vitest";
import { FRESH_REVIVAL, NEVER_REPAIRED } from "../revival";
import { VISIT_FROM, VISIT_TO } from "../visitors";
import { UNKNOWN_FARM } from "./farm-known";
import { MATTER_STEPS, NOTHING_YET } from "./matter";
import { PEOPLE } from "./people";
import type { Line, TalkContext } from "./types";

const base: TalkContext = {
  hour: 14, day: 5, rainy: false, revival: FRESH_REVIVAL, repaired: NEVER_REPAIRED, landlord: false,
  farm: UNKNOWN_FARM, sold: null, homes: 0, friends: 0, visiting: false, fitness: 0,
  community: { shelter: 0, grocery: 0 }, holding: {}, owns: { market: false, restaurant: false, bakery: false },
  points: 0, giftedToday: false, wanted: 0, loved: null, firstGift: null, chapter: null, stories: {},
  talks: 12, lastDay: 4, matter: NOTHING_YET, matters: {},
};

function available(lines: readonly Line[], over: Partial<TalkContext>) {
  const context = { ...base, ...over };
  return lines.flatMap((line) => {
    if (typeof line === "string") return [line];
    return !line.when || line.when(context) ? [line.say] : [];
  });
}

it.each(["jonah", "kiko", "lena", "luis", "mabel", "maya", "ned", "olive", "pablo", "pierre"])(
  "%s has night greetings for both a regular and a repeat call",
  (name) => {
    const { regular, again } = PEOPLE[name].hello;
    for (const lines of [regular, again]) {
      const daytime = available(lines, { hour: 14 });
      const night = available(lines, { hour: 23 }).filter((line) => !daytime.includes(line));
      expect(night.length).toBeGreaterThan(0);
      expect(available(lines, { hour: 2 })).toEqual(expect.arrayContaining(night));
      expect(available(lines, { hour: 20 })).not.toEqual(expect.arrayContaining(night));
    }
  },
);

it.each(["jonah", "kiko", "luis", "maya", "pablo"])("%s has something new to say before leaving the farm", (name) => {
  const lines = PEOPLE[name].visit!.hello;
  const arrival = available(lines, { visiting: true, hour: VISIT_FROM });
  const leaving = available(lines, { visiting: true, hour: VISIT_TO - 0.5 });
  expect(leaving.some((line) => !arrival.includes(line))).toBe(true);
});

it.each(["lena", "mabel", "ned", "olive"])("%s only mentions the outcome of the advice taken", (name) => {
  const lines = PEOPLE[name].general;
  const after = (advice: 0 | 1, told = MATTER_STEPS) => available(lines, { matter: { advice, told } });
  for (const advice of [0, 1] as const) {
    const earlier = after(advice, MATTER_STEPS - 1);
    const followUps = after(advice).filter((line) => !earlier.includes(line));
    expect(followUps.length).toBeGreaterThan(0);
    for (const line of followUps) expect(after(advice === 0 ? 1 : 0)).not.toContain(line);
  }
});
