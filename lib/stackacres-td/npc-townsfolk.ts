/**
 * The rest of the Town Square's people: fifteen more who keep a loose day about the square. Each one
 * walks between the same few kinds of place (the stalls, the bakery, the quay), a few hours at a time,
 * and on most days a step can land at one of two or three places instead (`or`), picked by the day, so
 * nobody is on the same bench at the same hour every day.
 *
 * They stand only where the Town Square's own people already stand: every place below is a list of
 * spots taken from stations in npc-schedules.ts, which npc-schedules.suite.ts checks against the map.
 * A person's station at a place is a slice of that list, started at a different spot for each person
 * and each visit, so two people at the stalls are not on the same square.
 */

import type { Temperament } from "./npc-mind";
import type { Chore, Dir, Routine, Spot, Station } from "./npc-routine";

const spot = (x: number, y: number, facing: Dir, chore: Chore = "idle", ms = 9_000): Spot => ({ x, y, facing, chore, ms });

/** A kind of place and the spots people keep there. The key is also the tail of the station's name, which
 *  the talk code reads to say something about where they are (town-talk.ts PLACES). */
const PLACES: Record<string, Spot[]> = {
  stalls: [
    spot(272, 508, "down"), spot(300, 510, "up"), spot(340, 510, "down"), spot(380, 510, "up"), spot(420, 510, "down"), spot(450, 506, "up"), spot(512, 468, "up"), spot(570, 482, "up"), spot(596, 486, "left"),
    spot(360, 498, "up"), spot(392, 498, "down"), spot(408, 490, "up"), spot(432, 498, "down"), spot(440, 482, "up"),
  ],
  cross: [spot(330, 454, "down"), spot(358, 454, "left"), spot(344, 462, "down", "idle", 10_000), spot(322, 456, "right", "idle", 10_000), spot(372, 456, "left", "idle", 12_000)],
  board: [spot(120, 392, "up"), spot(132, 392, "up", "idle", 8_000), spot(112, 394, "up")],
  well: [spot(253, 436, "up"), spot(268, 436, "right")],
  bench: [spot(178, 386, "right", "idle", 12_000), spot(310, 440, "right", "idle", 10_000), spot(410, 442, "left", "idle", 10_000), spot(264, 386, "left", "idle", 10_000)],
  bakery: [spot(610, 402, "up"), spot(640, 408, "down"), spot(652, 404, "up", "idle", 12_000), spot(660, 408, "up")],
  table: [spot(610, 400, "up", "idle", 10_000)],
  inn: [spot(216, 362, "down"), spot(238, 366, "left"), spot(200, 384, "right", "idle", 12_000), spot(232, 376, "right", "idle", 12_000)],
  grocery: [spot(500, 394, "down"), spot(524, 394, "left"), spot(520, 396, "up"), spot(472, 392, "down")],
  hall: [spot(150, 540, "up"), spot(170, 540, "up"), spot(200, 540, "down")],
  road: [spot(640, 206, "down"), spot(600, 204, "left"), spot(260, 204, "right"), spot(316, 204, "left"), spot(451, 206, "down"), spot(420, 204, "right")],
  quay: [spot(700, 542, "right", "idle", 9_000), spot(692, 614, "right", "harvest", 4_000), spot(704, 502, "right", "idle", 12_000)],
  bridge: [spot(900, 452, "right", "idle", 12_000), spot(920, 456, "left", "idle", 10_000)],
  beds: [spot(400, 696, "up", "water", 5_200), spot(440, 696, "up", "harvest", 4_200), spot(480, 696, "up", "water", 5_200), spot(520, 696, "up", "harvest", 4_200), spot(360, 744, "up", "water", 5_200), spot(400, 744, "up", "harvest", 4_200)],
  allotments: [spot(500, 700, "up"), spot(440, 704, "up")],
  tailor: [spot(336, 368, "up"), spot(312, 384, "right"), spot(340, 370, "down", "idle", 10_000)],
  green: [spot(138, 622, "right", "idle", 12_000), spot(162, 628, "left", "idle", 12_000), spot(82, 668, "up", "idle", 12_000)],
  // The churchyard in front of the door, where a congregation stands.
  church: [spot(172, 800, "up", "idle", 10_000), spot(156, 816, "up", "idle", 10_000), spot(172, 816, "up", "idle", 10_000), spot(148, 824, "up", "idle", 10_000), spot(164, 824, "up", "idle", 10_000), spot(180, 808, "up", "idle", 10_000), spot(156, 832, "up", "idle", 10_000)],
  yard: [spot(272, 810, "left"), spot(240, 782, "up"), spot(284, 780, "left", "idle", 12_000), spot(248, 800, "right", "idle", 12_000)],
  mill: [spot(700, 818, "up"), spot(714, 816, "right"), spot(712, 816, "down", "idle", 12_000)],
};

/** The doors people go in at for the night, taken from the Town Square's existing homes. */
const HOMES: Spot[] = [
  spot(216, 184, "up", "idle", 60_000),
  spot(280, 184, "up", "idle", 60_000),
  spot(392, 184, "up", "idle", 60_000),
  spot(472, 184, "up", "idle", 60_000),
  spot(536, 184, "up", "idle", 60_000),
  spot(648, 184, "up", "idle", 60_000),
  spot(408, 664, "up", "idle", 60_000),
  spot(440, 664, "up", "idle", 60_000),
  spot(552, 664, "up", "idle", 60_000),
  spot(336, 370, "up", "idle", 60_000),
  spot(632, 392, "up", "idle", 60_000),
  spot(76, 214, "up", "idle", 60_000),
  spot(172, 802, "up", "idle", 60_000),
  spot(714, 818, "up", "idle", 60_000),
  spot(212, 356, "up", "idle", 60_000),
];

/** One step of a day: the hour, the place, and other places the day might put them at it instead. */
type Plan = [hour: number, place: string, or?: string[]];

interface Person {
  speed: number;
  /** The last step is always "home": a day starts from where the one before it ended. */
  day: Plan[];
  temperament: Temperament;
}

const PEOPLE: Record<string, Person> = {
  ada: {
    speed: 40,
    day: [[6.5, "hall"], [9, "board", ["well", "cross"]], [11.5, "bench", ["well"]], [13, "stalls", ["bakery"]], [15.5, "hall", ["green"]], [18, "inn", ["bench"]], [21, "home"]],
    temperament: { react: [240, 440], attention: [4000, 7000], fidget: [3000, 6500], chatty: 0.7, tempo: 1 },
  },
  bruno: {
    speed: 40,
    day: [[5.5, "bakery"], [9.5, "grocery", ["road"]], [12, "table"], [14, "quay", ["bridge"]], [17, "inn", ["bench"]], [20, "home"]],
    temperament: { react: [300, 560], attention: [3000, 5500], fidget: [3500, 7500], chatty: 0.5, tempo: 0.95 },
  },
  dev: {
    speed: 46,
    day: [[7, "bridge"], [9, "stalls", ["cross"]], [11, "quay", ["green"]], [13.5, "bench", ["cross"]], [16, "allotments", ["beds"]], [19, "inn", ["cross"]], [21.5, "home"]],
    temperament: { react: [180, 340], attention: [2500, 4800], fidget: [2000, 4800], chatty: 0.65, tempo: 1.1 },
  },
  elsie: {
    speed: 34,
    day: [[7, "yard"], [9.5, "church"], [12, "bench", ["well"]], [14, "stalls", ["bakery"]], [16.5, "well", ["cross"]], [19, "home"]],
    temperament: { react: [360, 660], attention: [6000, 10_000], fidget: [4000, 8500], chatty: 0.75, tempo: 0.85 },
  },
  gemma: {
    speed: 44,
    day: [[7, "stalls"], [9.5, "grocery", ["bakery"]], [11, "cross"], [13, "tailor", ["board"]], [15.5, "stalls", ["well"]], [18, "inn"], [21, "home"]],
    temperament: { react: [200, 380], attention: [3500, 6500], fidget: [2500, 5500], chatty: 0.6, tempo: 1.06 },
  },
  jonah: {
    speed: 38,
    day: [[5.5, "quay"], [8, "bridge", ["quay"]], [11, "quay"], [13, "bench", ["table"]], [15, "quay", ["bridge"]], [18.5, "inn"], [21.5, "home"]],
    temperament: { react: [320, 600], attention: [3000, 5500], fidget: [4500, 9000], chatty: 0.35, tempo: 0.92 },
  },
  kiko: {
    speed: 46,
    day: [[6.5, "green"], [9, "stalls", ["cross"]], [11.5, "bridge"], [14, "bakery", ["green"]], [16.5, "cross", ["bench"]], [19.5, "home"]],
    temperament: { react: [180, 320], attention: [2500, 4500], fidget: [1800, 4200], chatty: 0.7, tempo: 1.12 },
  },
  luis: {
    speed: 40,
    day: [[6, "allotments"], [9, "beds", ["allotments"]], [12, "grocery"], [14, "beds", ["allotments"]], [17, "stalls"], [19.5, "inn"], [22, "home"]],
    temperament: { react: [280, 520], attention: [3500, 6500], fidget: [3500, 7500], chatty: 0.5, tempo: 0.98 },
  },
  maya: {
    speed: 42,
    day: [[6, "bakery"], [10, "table", ["stalls"]], [12.5, "bench"], [15, "bakery", ["grocery"]], [18, "cross"], [20, "home"]],
    temperament: { react: [220, 400], attention: [4500, 8000], fidget: [3000, 6500], chatty: 0.75, tempo: 1 },
  },
  pablo: {
    speed: 40,
    day: [[7, "road"], [10, "tailor", ["board"]], [12.5, "inn"], [14.5, "road", ["green"]], [17, "bench", ["cross"]], [19.5, "inn"], [22, "home"]],
    temperament: { react: [260, 480], attention: [3000, 5500], fidget: [3500, 7500], chatty: 0.5, tempo: 1 },
  },
  quinn: {
    speed: 42,
    day: [[7.5, "board"], [9.5, "hall", ["road"]], [12, "grocery", ["stalls"]], [14, "hall"], [16.5, "well", ["bench"]], [19, "home"]],
    temperament: { react: [240, 440], attention: [3000, 5500], fidget: [3000, 6500], chatty: 0.45, tempo: 1.02 },
  },
  rhea: {
    speed: 46,
    day: [[6.5, "bridge"], [8.5, "road", ["stalls"]], [10.5, "stalls"], [12.5, "quay", ["bench"]], [15, "green", ["cross"]], [17.5, "bakery"], [20, "home"]],
    temperament: { react: [180, 340], attention: [2500, 5000], fidget: [2200, 5000], chatty: 0.6, tempo: 1.1 },
  },
  uma: {
    speed: 38,
    day: [[7, "yard"], [9.5, "beds", ["allotments"]], [12, "church", ["bench"]], [14.5, "well", ["cross"]], [17, "yard"], [19.5, "home"]],
    temperament: { react: [320, 600], attention: [4500, 8000], fidget: [4000, 8000], chatty: 0.55, tempo: 0.9 },
  },
  vince: {
    speed: 38,
    day: [[6.5, "road", ["bench"]], [10, "inn", ["board"]], [12.5, "grocery"], [15, "bench", ["quay"]], [18, "inn"], [22.5, "home"]],
    temperament: { react: [340, 640], attention: [3000, 5500], fidget: [4500, 9000], chatty: 0.4, tempo: 0.88 },
  },
  yusuf: {
    speed: 42,
    day: [[7, "stalls"], [10.5, "bridge", ["quay"]], [12.5, "table", ["bakery"]], [15, "stalls", ["cross"]], [17.5, "bench", ["well"]], [20, "home"]],
    temperament: { react: [220, 400], attention: [4000, 7500], fidget: [2800, 6000], chatty: 0.7, tempo: 1.04 },
  },
};

/** A station at a kind of place: a short slice of the place's spots, started at a different one for each
 *  person and each visit, so two people at the stalls are not on the same square. */
function slice(place: string, first: number): Station {
  const spots = PLACES[place];
  if (!spots) throw new Error(`a place that isn't one: ${place}`);
  return { area: "city", spots: Array.from({ length: Math.min(spots.length, 2) }, (_, i) => spots[(first + i) % spots.length]) };
}

function build(): { stations: Record<string, Station>; routines: Record<string, Routine>; temperaments: Record<string, Temperament> } {
  const stations: Record<string, Station> = {};
  const routines: Record<string, Routine> = {};
  const temperaments: Record<string, Temperament> = {};
  Object.keys(PEOPLE).forEach((name, who) => {
    const { speed, day, temperament } = PEOPLE[name];
    // How many times they have been to each place so far: each visit starts at the next spot along.
    const visits = new Map<string, number>();
    // The same place twice in a day is two stations, "ada-hall" and "ada-hall-2", so each is its own kind of spot.
    const stationAt = (place: string): string => {
      if (place === "home") {
        stations[`${name}-home`] = { area: "city", spots: [{ ...HOMES[who % HOMES.length], indoors: true }] };
        return `${name}-home`;
      }
      const visit = visits.get(place) ?? 0;
      visits.set(place, visit + 1);
      const key = visit === 0 ? `${name}-${place}` : `${name}-${place}-${visit + 1}`;
      stations[key] = slice(place, (who * 3 + visit * 2) % PLACES[place].length);
      return key;
    };
    routines[name] = {
      speed,
      steps: day.map(([hour, place, or]) => {
        const station = stationAt(place);
        return or ? { hour, station, or: or.map(stationAt) } : { hour, station };
      }),
    };
    temperaments[name] = temperament;
  });
  return { stations, routines, temperaments };
}

const built = build();

export const TOWNSFOLK_STATIONS: Record<string, Station> = built.stations;
export const TOWNSFOLK_ROUTINES: Record<string, Routine> = built.routines;
export const TOWNSFOLK_TEMPERAMENTS: Record<string, Temperament> = built.temperaments;

/** Church is the first day of the week, market day the last: the day Pierre and Ivy come over the bridge. */
const CHURCH_DAY = 0;
const MARKET_DAY = 6;

interface WeekDay {
  day: number;
  /** Who keeps it. */
  keep: readonly string[];
  /** Everything of their usual day from `from` up to `to` is set aside for it. */
  from: number;
  to: number;
  steps: Plan[];
}

const WEEK: readonly WeekDay[] = [
  {
    day: CHURCH_DAY,
    keep: ["elsie", "winnie", "hugo", "uma", "mabel", "ada", "quinn", "ned"],
    from: 8.5,
    to: 12.5,
    steps: [[9, "church"], [11.5, "yard", ["bench", "cross"]]],
  },
  {
    day: MARKET_DAY,
    keep: ["gemma", "kiko", "yusuf", "dev", "rhea", "maya", "luis", "priya", "lena", "felix", "tomas", "sam", "pablo", "tilly", "bruno"],
    from: 9.5,
    to: 16.5,
    steps: [[10, "stalls", ["bakery"]], [12, "bakery", ["cross"]], [14, "stalls", ["bench"]], [16, "cross", ["well"]]],
  },
];

/**
 * Gives the square its week. On church day the churchgoers spend the middle of the morning at the church and
 * the yard beside it; on market day a crowd of the square's regulars spend the day at the stalls and the
 * bakery. Everything else about their day is theirs as before, and the last step (home) is untouched, which
 * a day's variant has to keep. The same people on the same days, so the square fills and empties on a rhythm
 * a player can learn.
 */
export function withTownWeek(routines: Record<string, Routine>, stations: Record<string, Station>): { routines: Record<string, Routine>; stations: Record<string, Station> } {
  const outStations = { ...stations };
  const outRoutines = { ...routines };
  for (const week of WEEK) {
    week.keep.forEach((name, who) => {
      const routine = routines[name];
      if (!routine) throw new Error(`${name} is on the week's list and keeps no routine`);
      if (routine.weekly?.[week.day]) return;
      const base = routine.steps;
      const last = Math.max(...base.map((step) => step.hour));
      if (week.to > last) throw new Error(`${name}'s day ends before the week's does`);
      // Stations named for the day, so they are their own: the trailing number is the kind of place's, not a visit's.
      const stationAt = (place: string): string => {
        const key = `${name}-${place}-${90 + week.day}`;
        outStations[key] ??= slice(place, (who * 3 + week.day) % PLACES[place].length);
        return key;
      };
      const kept = base.filter((step) => step.hour < week.from || step.hour >= week.to);
      const added = week.steps.map(([hour, place, or]) => {
        const station = stationAt(place);
        return or ? { hour, station, or: or.map(stationAt) } : { hour, station };
      });
      outRoutines[name] = { ...outRoutines[name], weekly: { ...routine.weekly, [week.day]: [...kept, ...added].sort((a, b) => a.hour - b.hour) } };
    });
  }
  return { routines: outRoutines, stations: outStations };
}
