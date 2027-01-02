/** The rest of the Town Square's people: fifteen more who keep a loose day about the square. */

import type { InstitutionId } from "@/lib/stackacres/institutions";
import { GATHERINGS } from "@/lib/stackacres/gatherings";
import { DRESSING } from "./gathering-dressing";
import type { Temperament } from "./npc-mind";
import type { Chore, Dir, Routine, Spot, Station } from "./npc-routine";

const spot = (x: number, y: number, facing: Dir, chore: Chore = "idle", ms = 9_000, seat?: Spot["seat"]): Spot => ({ x, y, facing, chore, ms, ...(seat ? { seat } : {}) });
const WEST_SEAT = { x: 24, y: 17 };
const EAST_SEAT = { x: -8, y: -16 };

const PLACES: Record<string, Spot[]> = {
  stalls: [
    spot(763, 734, "down"), spot(883, 728, "up"), spot(923, 728, "down"), spot(997, 728, "up"), spot(998, 650, "down"), spot(1028, 646, "up"), spot(752, 586, "up"), spot(752, 662, "up"), spot(778, 666, "left"),
    spot(977, 716, "up"), spot(1009, 716, "down"), spot(986, 630, "up"), spot(1010, 638, "down"), spot(1018, 632, "up"),
  ],
  cross: [spot(882, 636, "down"), spot(910, 636, "left"), spot(896, 644, "down", "idle", 10_000), spot(874, 638, "right", "idle", 10_000), spot(989, 658, "left", "idle", 12_000)],
  board: [spot(728, 594, "up"), spot(740, 594, "up", "idle", 8_000), spot(720, 596, "up")],
  well: [spot(803, 617, "up"), spot(818, 617, "right")],
  bench: [spot(734, 748, "right", "sit", 12_000, WEST_SEAT), spot(862, 622, "right", "idle", 10_000), spot(998, 782, "left", "sit", 10_000, EAST_SEAT), spot(814, 567, "left", "idle", 10_000)],
  bakery: [spot(1707, 679, "up"), spot(1737, 685, "down"), spot(1749, 681, "up", "idle", 12_000), spot(1757, 685, "up")],
  pitch: [spot(1785, 671, "down", "idle", 14_000)], // Elsie's own, beside the bakery door
  table: [spot(1707, 677, "up", "idle", 10_000)],
  inn: [spot(883, 381, "down"), spot(905, 385, "left"), spot(924, 404, "right", "idle", 12_000), spot(899, 395, "right", "idle", 12_000)],
  // Clear of the Market door: someone standing below it kept the farmer out.
  grocery: [spot(1618, 671, "down"), spot(1602, 671, "left"), spot(1636, 673, "up"), spot(1528, 669, "down")],
  hall: [spot(1099, 575, "up"), spot(1119, 575, "up"), spot(1149, 575, "down")],
  road: [spot(918, 424, "down"), spot(898, 424, "left"), spot(902, 404, "right"), spot(958, 404, "left"), spot(845, 429, "down"), spot(822, 427, "right")],
  quay: [spot(746, 828, "right", "idle", 9_000), spot(790, 834, "right", "harvest", 4_000), spot(718, 812, "right", "idle", 12_000)],
  bridge: [spot(572, 746, "right", "idle", 12_000), spot(546, 744, "left", "idle", 10_000)],
  beds: [spot(772, 1122, "up", "water", 5_200), spot(844, 1122, "up", "harvest", 4_200), spot(852, 1178, "up", "water", 5_200), spot(926, 1178, "up", "harvest", 4_200), spot(766, 1178, "up", "water", 5_200), spot(786, 1178, "up", "harvest", 4_200)],
  allotments: [spot(926, 1128, "up"), spot(852, 1128, "up")],
  tailor: [spot(1409, 651, "up"), spot(1385, 667, "right"), spot(1413, 653, "down", "idle", 10_000)],
  green: [spot(1226, 328, "right", "idle", 12_000), spot(1250, 334, "left", "idle", 12_000), spot(1170, 374, "up", "idle", 12_000)],
  church: [spot(1154, 266, "up", "idle", 10_000), spot(1138, 282, "up", "idle", 10_000), spot(1154, 282, "up", "idle", 10_000), spot(1130, 290, "up", "idle", 10_000), spot(1146, 290, "up", "idle", 10_000), spot(1162, 274, "up", "idle", 10_000), spot(1138, 298, "up", "idle", 10_000)],
  yard: [spot(1250, 295, "left"), spot(1218, 267, "up"), spot(1262, 265, "left", "idle", 12_000), spot(1226, 285, "right", "idle", 12_000)],
  mill: [spot(1446, 1292, "up"), spot(1460, 1290, "right"), spot(1458, 1290, "down", "idle", 12_000)],
  gym: [spot(1568, 1042, "up", "idle", 10_000), spot(1648, 1040, "left", "idle", 10_000)],
  firehall: [spot(1660, 1458, "up", "idle", 10_000), spot(1756, 1456, "up", "idle", 12_000), spot(1684, 1456, "right", "idle", 10_000)],
  southbank: [spot(1140, 1166, "up", "idle", 14_000), spot(1320, 1240, "left", "idle", 10_000)],
  shops: [spot(1700, 332, "up"), spot(1748, 352, "left")],
  sweets: [spot(1400, 1134, "up"), spot(1382, 1110, "up")],
  carts: [spot(240, 718, "up"), spot(292, 718, "up")],
  playground: [spot(1447, 1252, "up", "idle", 14_000), spot(1478, 1192, "right", "idle", 12_000)],
  precinct: [spot(1744, 1078, "up", "idle", 10_000)],
  shelter: [spot(1134, 284, "up", "idle", 10_000), spot(1194, 284, "left", "idle", 10_000), spot(1102, 264, "right", "idle", 12_000)],
};

/** Just inside the farm's west gate, and to one side of it so the way in stays clear. */
export const FARM_GATE: Spot = spot(88, 640, "right", "idle", 14_000);

/** Beside where Ray sees to the hens: for someone from town who has come to lend a hand with the animals. */
const FARM_YARD: Spot[] = [spot(350, 500, "up", "idle", 12_000), spot(460, 496, "left", "idle", 12_000)];

const HOMES: Spot[] = [
  spot(240, 1224, "up", "idle", 60_000),
  spot(464, 1128, "up", "idle", 60_000),
  spot(1312, 1160, "up", "idle", 60_000),
  spot(1176, 1160, "up", "idle", 60_000),
  spot(1280, 1768, "up", "idle", 60_000),
  spot(1472, 328, "up", "idle", 60_000),
  spot(1202, 1416, "up", "idle", 60_000),
  spot(1360, 348, "up", "idle", 60_000),
  spot(1370, 1304, "up", "idle", 60_000),
  spot(1409, 653, "up", "idle", 60_000),
  spot(1729, 669, "up", "idle", 60_000),
  spot(846, 1368, "up", "idle", 60_000), // Rhea
  spot(1154, 268, "up", "idle", 60_000),
  spot(144, 904, "up", "idle", 60_000), // Vince
  spot(879, 375, "up", "idle", 60_000),
];

export const RAY_TOWN_STATIONS: Record<string, Station> = {
  "ray-flat": { area: "city", spots: [{ ...HOMES[14], indoors: true }] },
  "ray-bakery": { area: "city", spots: [PLACES.bakery[1]] },
  "ray-bench": { area: "city", spots: [PLACES.bench[0]] },
  "ray-board": { area: "city", spots: [PLACES.board[1]] },
  "ray-inn": { area: "city", spots: [PLACES.inn[0]] },
};

/** The chapter that ends everyone's story. */
export const LAST_CHAPTER = 4;

type Plan = [hour: number, place: string, or?: string[], carry?: string];

interface Person {
  speed: number;
  day: Plan[];
  temperament: Temperament;
  revived?: readonly { institution: InstitutionId; atLeast: number; day: Plan[] }[];
  /** What their own story changes, from its last chapter on: these hours, or the whole day if none are given. */
  settled?: { from?: number; to?: number; day: Plan[] };
}

const PEOPLE: Record<string, Person> = {
  ada: {
    speed: 40,
    day: [[6.5, "hall"], [9, "board", ["well", "cross"]], [11.5, "bench", ["well"]], [13, "stalls", ["bakery"]], [15.5, "hall", ["green"]], [18, "inn", ["bench"]], [21, "home"]],
    revived: [
      { institution: "shelter", atLeast: 1, day: [[6.5, "shelter"], [9, "board", ["well", "cross"]], [11.5, "bench", ["well"]], [13, "stalls", ["bakery"]], [15.5, "shelter", ["green"]], [18, "inn", ["bench"]], [21, "home"]] },
      { institution: "gym", atLeast: 2, day: [[6.5, "shelter"], [9, "board", ["well", "cross"]], [11.5, "gym"], [13, "stalls", ["bakery"]], [15.5, "shelter", ["green"]], [18, "inn", ["bench"]], [21, "home"]] },
    ],
    // She helps with Kito's class now, and stands near the ones who won't join in.
    settled: { from: 15.5, to: 18, day: [[15.5, "playground"]] },
    temperament: { react: [240, 440], attention: [4000, 7000], fidget: [3000, 6500], chatty: 0.7, tempo: 1 },
  },
  bruno: {
    speed: 40,
    day: [[5.5, "bakery"], [9.5, "grocery", ["road"]], [12, "sweets"], [14, "carts", ["bridge"]], [17, "inn", ["bench"]], [20, "home"]],
    // Quinn's delivery sheets, then the docks end of his loop.
    settled: { from: 12, to: 17, day: [[12, "hall"], [14.5, "quay"]] },
    temperament: { react: [300, 560], attention: [3000, 5500], fidget: [3500, 7500], chatty: 0.5, tempo: 0.95 },
  },
  dev: {
    speed: 46,
    day: [[7, "bridge"], [9, "shops", ["cross"]], [11, "southbank", ["green"]], [12, "well", ["bench"]], [13.5, "playground", ["cross"]], [16, "allotments", ["beds"]], [19, "inn", ["cross"]], [21.5, "home"]],
    // Telling Luis everything he knows, for the book.
    settled: { from: 9, to: 12, day: [[9, "allotments"]] },
    temperament: { react: [180, 340], attention: [2500, 4800], fidget: [2000, 4800], chatty: 0.65, tempo: 1.1 },
  },
  elsie: {
    speed: 34,
    day: [[7, "yard"], [9.5, "church"], [12, "bench", ["well"]], [14, "stalls", ["bakery"]], [16.5, "well", ["cross"]], [19, "home"]],
    settled: { day: [[6, "pitch"], [13, "bench", ["well"]], [15, "pitch"], [17.5, "yard"], [19, "home"]] },
    temperament: { react: [360, 660], attention: [6000, 10_000], fidget: [4000, 8500], chatty: 0.75, tempo: 0.85 },
  },
  gemma: {
    speed: 44,
    day: [[7, "stalls"], [9.5, "grocery", ["bakery"]], [11, "cross"], [13, "tailor", ["board"]], [15.5, "stalls", ["well"]], [18, "inn"], [21, "home"]],
    // Coats for the hall, carried over herself.
    settled: { from: 9.5, to: 11, day: [[9.5, "hall", undefined, "crate"]] },
    temperament: { react: [200, 380], attention: [3500, 6500], fidget: [2500, 5500], chatty: 0.6, tempo: 1.06 },
  },
  jonah: {
    speed: 38,
    day: [[5.5, "quay"], [8, "bridge", ["quay"]], [11, "quay"], [13, "bench", ["table"]], [15, "quay", ["bridge"]], [18.5, "inn", undefined, "bucket"], [21.5, "home"]],
    // Once his story is told he is up at Ray's with the animals of a morning, and back on the quay by noon.
    settled: { day: [[5.5, "quay"], [7.5, "farm"], [11.5, "quay"], [13, "bench", ["table"]], [15, "quay", ["bridge"]], [18.5, "inn", undefined, "bucket"], [21.5, "home"]] },
    temperament: { react: [320, 600], attention: [3000, 5500], fidget: [4500, 9000], chatty: 0.35, tempo: 0.92 },
  },
  kiko: {
    speed: 46,
    day: [[6.5, "green"], [9, "stalls", ["cross"]], [11.5, "playground"], [14, "bakery", ["green"]], [16.5, "cross", ["bench"]], [19.5, "home"]],
    revived: [{ institution: "gym", atLeast: 1, day: [[6.5, "gym"], [9, "stalls", ["cross"]], [11.5, "gym"], [14, "bakery", ["green"]], [16.5, "gym"], [19.5, "home"]] }],
    // The small ones get a class of their own.
    settled: { from: 14, to: 16.5, day: [[14, "green"], [15.25, "playground"]] },
    temperament: { react: [180, 320], attention: [2500, 4500], fidget: [1800, 4200], chatty: 0.7, tempo: 1.12 },
  },
  luis: {
    speed: 40,
    day: [[6, "allotments"], [9, "beds", ["allotments"]], [12, "grocery", undefined, "crate"], [14, "beds", ["allotments"]], [17, "stalls"], [19.5, "inn"], [22, "home"]],
    // Twenty years of moving on. Now he stops work early and sits down.
    settled: { from: 15.5, to: 19.5, day: [[15.5, "bench"], [17.5, "stalls"]] },
    temperament: { react: [280, 520], attention: [3500, 6500], fidget: [3500, 7500], chatty: 0.5, tempo: 0.98 },
  },
  maya: {
    speed: 42,
    day: [[6, "bakery"], [10, "table", ["stalls"], "crate"], [12.5, "bench"], [15, "bakery", ["grocery"]], [18, "cross"], [20, "home"]],
    // He has given up the first bake, so he is in later, and out in the square at noon with his eyes open.
    settled: { day: [[7.5, "bakery"], [10, "table", ["stalls"], "crate"], [12, "cross", ["well"]], [13, "bench"], [15, "bakery", ["grocery"]], [18, "cross"], [20, "home"]] },
    temperament: { react: [220, 400], attention: [4500, 8000], fidget: [3000, 6500], chatty: 0.75, tempo: 1 },
  },
  pablo: {
    speed: 40,
    day: [[7, "road"], [10, "tailor", ["board"], "crate"], [12.5, "inn"], [14.5, "southbank", ["green"]], [17, "bench", ["cross"]], [19.5, "inn"], [22, "home"]],
    // Gemma's deliveries, run to a schedule: a crate on every leg of the round.
    settled: { day: [[7, "road"], [9.5, "tailor", undefined, "crate"], [11, "stalls", undefined, "crate"], [12.5, "inn"], [14, "tailor", undefined, "crate"], [15.5, "grocery", undefined, "crate"], [17, "bench", ["cross"]], [19.5, "inn"], [22, "home"]] },
    temperament: { react: [260, 480], attention: [3000, 5500], fidget: [3500, 7500], chatty: 0.5, tempo: 1 },
  },
  quinn: {
    speed: 42,
    day: [[7.5, "board"], [9.5, "hall", ["road"]], [12, "grocery", ["stalls"]], [14, "hall"], [16.5, "well", ["bench"]], [19, "home"]],
    // There is somebody else to stack shelves, so she takes a break and is seen taking it.
    settled: { from: 14, to: 16.5, day: [[14, "hall"], [15, "table"]] },
    temperament: { react: [240, 440], attention: [3000, 5500], fidget: [3000, 6500], chatty: 0.45, tempo: 1.02 },
  },
  rhea: {
    speed: 46,
    day: [[6.5, "bridge"], [8.5, "road", ["stalls"]], [10.5, "stalls"], [12.5, "quay", ["bench"]], [15, "green", ["cross"]], [17.5, "bakery"], [20, "home"]],
    revived: [{ institution: "safety", atLeast: 1, day: [[6.5, "bridge"], [8.5, "precinct"], [10.5, "stalls"], [12.5, "quay", ["bench"]], [15, "precinct", ["cross"]], [17.5, "bakery"], [20, "home"]] }],
    // She looks in on the lad who stacks shelves.
    settled: { from: 12.5, to: 15, day: [[12.5, "grocery"]] },
    temperament: { react: [180, 340], attention: [2500, 5000], fidget: [2200, 5000], chatty: 0.6, tempo: 1.1 },
  },
  uma: {
    speed: 38,
    day: [[7, "yard"], [9.5, "beds", ["allotments"], "watering-can"], [12, "church", ["bench"]], [14.5, "well", ["cross"]], [17, "yard"], [19.5, "home"]],
    revived: [{ institution: "shelter", atLeast: 2, day: [[7, "yard"], [9.5, "beds", ["allotments"]], [11.5, "shelter"], [14.5, "well", ["cross"]], [17, "shelter"], [19.5, "home"]] }],
    // The notebook has a blank page, so he sits where people pass.
    settled: { from: 14.5, to: 17, day: [[14.5, "bench"]] },
    temperament: { react: [320, 600], attention: [4500, 8000], fidget: [4000, 8000], chatty: 0.55, tempo: 0.9 },
  },
  vince: {
    speed: 38,
    day: [[6.5, "road", ["bench"]], [10, "inn", ["board"]], [12.5, "grocery"], [15, "bench", ["quay"]], [18, "inn"], [22.5, "home"]],
    revived: [{ institution: "safety", atLeast: 1, day: [[6.5, "firehall"], [10, "inn", ["board"]], [12.5, "grocery"], [15, "firehall", ["quay"]], [18, "inn"], [22.5, "home"]] }],
    // Forty alarms, checked on foot.
    settled: { from: 10, to: 15, day: [[10, "shops"], [12, "tailor"], [13.5, "grocery"]] },
    temperament: { react: [340, 640], attention: [3000, 5500], fidget: [4500, 9000], chatty: 0.4, tempo: 0.88 },
  },
  yusuf: {
    speed: 42,
    day: [[7, "stalls"], [10.5, "bridge", ["quay"]], [12.5, "table", ["bakery"]], [15, "stalls", ["cross"]], [17.5, "bench", ["well"]], [20, "home"]],
    revived: [{ institution: "safety", atLeast: 2, day: [[7, "firehall"], [10.5, "bridge", ["quay"]], [12.5, "table", ["bakery"]], [15, "stalls", ["cross"]], [17.5, "firehall", ["bench"]], [20, "home"]] }],
    // Every bench and every boat, once a day.
    settled: { from: 15, to: 17.5, day: [[15, "quay"], [16.25, "bench"]] },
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
      if (place === "farm") {
        stations[`${name}-farm`] = { area: "homestead", spots: FARM_YARD };
        return `${name}-farm`;
      }
      const visit = visits.get(place) ?? 0;
      visits.set(place, visit + 1);
      const key = visit === 0 ? `${name}-${place}` : `${name}-${place}-${visit + 1}`;
      stations[key] = slice(place, (who * 3 + visit * 2) % PLACES[place].length);
      return key;
    };
    const stepsOf = (plans: Plan[]) =>
      plans.map(([hour, place, or, carry]) => {
        const station = stationAt(place);
        return { hour, station, ...(or ? { or: or.map(stationAt) } : {}), ...(carry ? { carry } : {}) };
      });
    routines[name] = { speed, steps: stepsOf(day) };
    const revived = PEOPLE[name].revived;
    if (revived) {
      routines[name].revived = revived.map((variant) => {
        visits.clear();
        return { institution: variant.institution, atLeast: variant.atLeast, steps: stepsOf(variant.day) };
      });
    }
    stations[`${name}-visit`] = { area: "homestead", spots: [FARM_GATE] };
    routines[name].visit = `${name}-visit`;
    const settled = PEOPLE[name].settled;
    if (settled) {
      visits.clear();
      routines[name].settled = { chapter: LAST_CHAPTER, from: settled.from ?? 0, to: settled.to ?? 24, steps: stepsOf(settled.day) };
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
      const last = Math.max(...routine.steps.map((step) => step.hour));
      if (week.to > last) throw new Error(`${name}'s day ends before the week's does`);
      const stationAt = (place: string): string => {
        const key = `${name}-${place}-${90 + week.day}`;
        outStations[key] ??= slice(place, (who * 3 + week.day) % PLACES[place].length);
        return key;
      };
      const added = week.steps.map(([hour, place, or]) => {
        const station = stationAt(place);
        return or ? { hour, station, or: or.map(stationAt) } : { hour, station };
      });
      // The market's crowd stays away in the wet. Church is under a roof.
      outRoutines[name] = { ...outRoutines[name], outings: { ...outRoutines[name].outings, [week.day]: { from: week.from, to: week.to, steps: added, dryOnly: week.day === MARKET_DAY } } };
    });
  }
  return { routines: outRoutines, stations: outStations };
}

/** Every standing spot about the middle of the square. */
const SQUARE_SPOTS = [...PLACES.stalls, ...PLACES.cross, ...PLACES.board, ...PLACES.well, ...PLACES.bench];

/**
 * The town's gatherings. Each is everyone's market day with those hours spent in the square, then the rest of
 * their day, ending at home at their usual hour or when the gathering does, whichever is later. Ray, Beara and
 * Pierre walk in from the farm, so they set out early.
 */
export function withGatherings(routines: Record<string, Routine>, stations: Record<string, Station>): { routines: Record<string, Routine>; stations: Record<string, Station> } {
  const outStations = { ...stations };
  const outRoutines = { ...routines };
  Object.keys(routines).forEach((name, who) => {
    const routine = routines[name];
    const last = [...routine.steps].sort((a, b) => a.hour - b.hour).at(-1)!;
    const joins: NonNullable<Routine["gatherings"]> = {};
    GATHERINGS.forEach((gathering, nth) => {
      const key = `${name}-gathering-${gathering.id}`;
      if (stations[key]) throw new Error(`${key} is already somebody's station`);
      // The places about the tables, blankets or fires come first, then the rest of the square. Each person gets a
      // different pair each time, so nobody has a fixed place at every gathering.
      const places = [...DRESSING[gathering.id].stand.map(({ x, y, facing }) => spot(x, y, facing, "idle", 11_000)), ...SQUARE_SPOTS];
      const at = (who * 5 + nth * 7) % places.length;
      outStations[key] = { area: "city", on: gathering.id, spots: [places[at], places[(at + 11) % places.length]].map((place) => ({ ...place, chore: "idle" as const, seat: undefined })) };
      const from = stations[last.station].area === "city" ? gathering.from : gathering.from - 1.5;
      joins[gathering.id] = { from, to: gathering.to, station: key };
    });
    outRoutines[name] = { ...routine, gatherings: joins };
  });
  return { routines: outRoutines, stations: outStations };
}
