/** The rest of the Town Square's people: fifteen more who keep a loose day about the square. */

import type { InstitutionId } from "@/lib/stackacres/institutions";
import type { Temperament } from "./npc-mind";
import type { Chore, Dir, Routine, Spot, Station } from "./npc-routine";

const spot = (x: number, y: number, facing: Dir, chore: Chore = "idle", ms = 9_000, seat?: Spot["seat"]): Spot => ({ x, y, facing, chore, ms, ...(seat ? { seat } : {}) });
const WEST_SEAT = { x: 24, y: 17 };
const EAST_SEAT = { x: -8, y: -16 };

const PLACES: Record<string, Spot[]> = {
  stalls: [
    spot(715, 718, "down"), spot(835, 712, "up"), spot(875, 712, "down"), spot(1011, 712, "up"), spot(1012, 634, "down"), spot(1042, 630, "up"), spot(704, 570, "up"), spot(704, 646, "up"), spot(730, 650, "left"),
    spot(991, 700, "up"), spot(1023, 700, "down"), spot(1000, 614, "up"), spot(1024, 622, "down"), spot(1032, 616, "up"),
  ],
  cross: [spot(834, 620, "down"), spot(862, 620, "left"), spot(848, 628, "down", "idle", 10_000), spot(826, 622, "right", "idle", 10_000), spot(1003, 642, "left", "idle", 12_000)],
  board: [spot(656, 570, "up"), spot(668, 570, "up", "idle", 8_000), spot(648, 572, "up")],
  well: [spot(755, 601, "up"), spot(770, 601, "right")],
  bench: [spot(686, 732, "right", "sit", 12_000, WEST_SEAT), spot(814, 606, "right", "idle", 10_000), spot(1012, 766, "left", "sit", 10_000, EAST_SEAT), spot(766, 551, "left", "idle", 10_000)],
  bakery: [spot(1683, 279, "up"), spot(1713, 285, "down"), spot(1725, 281, "up", "idle", 12_000), spot(1733, 285, "up")],
  table: [spot(1683, 277, "up", "idle", 10_000)],
  inn: [spot(771, 285, "down"), spot(793, 289, "left"), spot(812, 308, "right", "idle", 12_000), spot(787, 299, "right", "idle", 12_000)],
  grocery: [spot(1526, 287, "down"), spot(1550, 287, "left"), spot(1546, 289, "up"), spot(1498, 285, "down")],
  hall: [spot(291, 735, "up"), spot(311, 735, "up"), spot(341, 735, "down")],
  road: [spot(806, 328, "down"), spot(786, 328, "left"), spot(790, 308, "right"), spot(846, 308, "left"), spot(733, 333, "down"), spot(710, 331, "right")],
  quay: [spot(718, 868, "right", "idle", 9_000), spot(790, 866, "right", "harvest", 4_000), spot(678, 869, "right", "idle", 12_000)],
  bridge: [spot(1404, 962, "right", "idle", 12_000), spot(1378, 960, "left", "idle", 10_000)],
  beds: [spot(220, 958, "up", "water", 5_200), spot(292, 958, "up", "harvest", 4_200), spot(300, 1014, "up", "water", 5_200), spot(374, 1014, "up", "harvest", 4_200), spot(214, 1014, "up", "water", 5_200), spot(234, 1014, "up", "harvest", 4_200)],
  allotments: [spot(374, 964, "up"), spot(300, 964, "up")],
  tailor: [spot(1353, 267, "up"), spot(1329, 283, "right"), spot(1357, 269, "down", "idle", 10_000)],
  green: [spot(296, 318, "right", "idle", 12_000), spot(320, 324, "left", "idle", 12_000), spot(240, 364, "up", "idle", 12_000)],
  church: [spot(154, 250, "up", "idle", 10_000), spot(138, 266, "up", "idle", 10_000), spot(154, 266, "up", "idle", 10_000), spot(130, 274, "up", "idle", 10_000), spot(146, 274, "up", "idle", 10_000), spot(162, 258, "up", "idle", 10_000), spot(138, 282, "up", "idle", 10_000)],
  yard: [spot(250, 279, "left"), spot(218, 251, "up"), spot(262, 249, "left", "idle", 12_000), spot(226, 269, "right", "idle", 12_000)],
  mill: [spot(2302, 1324, "up"), spot(2316, 1322, "right"), spot(2314, 1322, "down", "idle", 12_000)],
  gym: [spot(1936, 690, "up", "idle", 10_000), spot(2016, 688, "left", "idle", 10_000)],
  firehall: [spot(2108, 722, "up", "idle", 10_000), spot(2204, 720, "up", "idle", 12_000), spot(2132, 720, "right", "idle", 10_000)],
  southbank: [spot(1360, 1296, "up", "idle", 14_000), spot(1540, 1370, "left", "idle", 10_000)],
  shops: [spot(2004, 268, "up"), spot(2052, 288, "left")],
  sweets: [spot(856, 1356, "up"), spot(1048, 1352, "up")],
  carts: [spot(392, 1360, "up"), spot(444, 1360, "up")],
  playground: [spot(2205, 1020, "up", "idle", 14_000), spot(2236, 960, "right", "idle", 12_000)],
  precinct: [spot(1432, 758, "up", "idle", 10_000)],
  shelter: [spot(134, 268, "up", "idle", 10_000), spot(194, 268, "left", "idle", 10_000), spot(102, 248, "right", "idle", 12_000)],
};

const HOMES: Spot[] = [
  spot(216, 1848, "up", "idle", 60_000),
  spot(392, 1880, "up", "idle", 60_000),
  spot(768, 1400, "up", "idle", 60_000),
  spot(632, 1400, "up", "idle", 60_000),
  spot(1896, 1848, "up", "idle", 60_000),
  spot(1720, 1880, "up", "idle", 60_000),
  spot(1922, 1336, "up", "idle", 60_000),
  spot(2056, 1336, "up", "idle", 60_000),
  spot(2226, 1336, "up", "idle", 60_000),
  spot(1353, 269, "up", "idle", 60_000),
  spot(1705, 269, "up", "idle", 60_000),
  spot(892, 1848, "up", "idle", 60_000), // Rhea
  spot(154, 252, "up", "idle", 60_000),
  spot(192, 1416, "up", "idle", 60_000), // Vince
  spot(767, 279, "up", "idle", 60_000),
];

type Plan = [hour: number, place: string, or?: string[]];

interface Person {
  speed: number;
  day: Plan[];
  temperament: Temperament;
  revived?: readonly { institution: InstitutionId; atLeast: number; day: Plan[] }[];
}

const PEOPLE: Record<string, Person> = {
  ada: {
    speed: 40,
    day: [[6.5, "hall"], [9, "board", ["well", "cross"]], [11.5, "bench", ["well"]], [13, "stalls", ["bakery"]], [15.5, "hall", ["green"]], [18, "inn", ["bench"]], [21, "home"]],
    revived: [
      { institution: "shelter", atLeast: 1, day: [[6.5, "shelter"], [9, "board", ["well", "cross"]], [11.5, "bench", ["well"]], [13, "stalls", ["bakery"]], [15.5, "shelter", ["green"]], [18, "inn", ["bench"]], [21, "home"]] },
      { institution: "gym", atLeast: 2, day: [[6.5, "shelter"], [9, "board", ["well", "cross"]], [11.5, "gym"], [13, "stalls", ["bakery"]], [15.5, "shelter", ["green"]], [18, "inn", ["bench"]], [21, "home"]] },
    ],
    temperament: { react: [240, 440], attention: [4000, 7000], fidget: [3000, 6500], chatty: 0.7, tempo: 1 },
  },
  bruno: {
    speed: 40,
    day: [[5.5, "bakery"], [9.5, "grocery", ["road"]], [12, "sweets"], [14, "carts", ["bridge"]], [17, "inn", ["bench"]], [20, "home"]],
    temperament: { react: [300, 560], attention: [3000, 5500], fidget: [3500, 7500], chatty: 0.5, tempo: 0.95 },
  },
  dev: {
    speed: 46,
    day: [[7, "bridge"], [9, "shops", ["cross"]], [11, "southbank", ["green"]], [13.5, "playground", ["cross"]], [16, "allotments", ["beds"]], [19, "inn", ["cross"]], [21.5, "home"]],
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
    day: [[6.5, "green"], [9, "stalls", ["cross"]], [11.5, "playground"], [14, "bakery", ["green"]], [16.5, "cross", ["bench"]], [19.5, "home"]],
    revived: [{ institution: "gym", atLeast: 1, day: [[6.5, "gym"], [9, "stalls", ["cross"]], [11.5, "gym"], [14, "bakery", ["green"]], [16.5, "gym"], [19.5, "home"]] }],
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
    day: [[7, "road"], [10, "tailor", ["board"]], [12.5, "inn"], [14.5, "southbank", ["green"]], [17, "bench", ["cross"]], [19.5, "inn"], [22, "home"]],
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
    revived: [{ institution: "safety", atLeast: 1, day: [[6.5, "bridge"], [8.5, "precinct"], [10.5, "stalls"], [12.5, "quay", ["bench"]], [15, "precinct", ["cross"]], [17.5, "bakery"], [20, "home"]] }],
    temperament: { react: [180, 340], attention: [2500, 5000], fidget: [2200, 5000], chatty: 0.6, tempo: 1.1 },
  },
  uma: {
    speed: 38,
    day: [[7, "yard"], [9.5, "beds", ["allotments"]], [12, "church", ["bench"]], [14.5, "well", ["cross"]], [17, "yard"], [19.5, "home"]],
    revived: [{ institution: "shelter", atLeast: 2, day: [[7, "yard"], [9.5, "beds", ["allotments"]], [11.5, "shelter"], [14.5, "well", ["cross"]], [17, "shelter"], [19.5, "home"]] }],
    temperament: { react: [320, 600], attention: [4500, 8000], fidget: [4000, 8000], chatty: 0.55, tempo: 0.9 },
  },
  vince: {
    speed: 38,
    day: [[6.5, "road", ["bench"]], [10, "inn", ["board"]], [12.5, "grocery"], [15, "bench", ["quay"]], [18, "inn"], [22.5, "home"]],
    revived: [{ institution: "safety", atLeast: 1, day: [[6.5, "firehall"], [10, "inn", ["board"]], [12.5, "grocery"], [15, "firehall", ["quay"]], [18, "inn"], [22.5, "home"]] }],
    temperament: { react: [340, 640], attention: [3000, 5500], fidget: [4500, 9000], chatty: 0.4, tempo: 0.88 },
  },
  yusuf: {
    speed: 42,
    day: [[7, "stalls"], [10.5, "bridge", ["quay"]], [12.5, "table", ["bakery"]], [15, "stalls", ["cross"]], [17.5, "bench", ["well"]], [20, "home"]],
    revived: [{ institution: "safety", atLeast: 2, day: [[7, "firehall"], [10.5, "bridge", ["quay"]], [12.5, "table", ["bakery"]], [15, "stalls", ["cross"]], [17.5, "firehall", ["bench"]], [20, "home"]] }],
    temperament: { react: [220, 400], attention: [4000, 7500], fidget: [2800, 6000], chatty: 0.7, tempo: 1.04 },
  },
};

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
    const visits = new Map<string, number>();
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
    const stepsOf = (plans: Plan[]) =>
      plans.map(([hour, place, or]) => {
        const station = stationAt(place);
        return or ? { hour, station, or: or.map(stationAt) } : { hour, station };
      });
    routines[name] = { speed, steps: stepsOf(day) };
    const revived = PEOPLE[name].revived;
    if (revived) {
      routines[name].revived = revived.map((variant) => {
        visits.clear();
        return { institution: variant.institution, atLeast: variant.atLeast, steps: stepsOf(variant.day) };
      });
    }
    temperaments[name] = temperament;
  });
  return { stations, routines, temperaments };
}

const built = build();

export const TOWNSFOLK_STATIONS: Record<string, Station> = built.stations;
export const TOWNSFOLK_ROUTINES: Record<string, Routine> = built.routines;
export const TOWNSFOLK_TEMPERAMENTS: Record<string, Temperament> = built.temperaments;

const CHURCH_DAY = 0;
const MARKET_DAY = 6;

interface WeekDay {
  day: number;
  keep: readonly string[];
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
      if (week.day === MARKET_DAY && !routine.rainy) outRoutines[name] = { ...outRoutines[name], rainy: routine.steps };
    });
  }
  return { routines: outRoutines, stations: outStations };
}
