/** Who does what on the farm, and when: the routines npc-routine.ts turns into walks and chores. */

import { greenhousePoint, type GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import type { Temperament } from "./npc-mind";
import type { Routine, Spot, Station } from "./npc-routine";
import { LAST_CHAPTER, RAY_TOWN_STATIONS, TOWNSFOLK_ROUTINES, TOWNSFOLK_STATIONS, TOWNSFOLK_TEMPERAMENTS, withGatherings, withTownWeek } from "./npc-townsfolk";

const spot = (x: number, y: number, facing: Spot["facing"], chore: Spot["chore"], ms: number, seat?: Spot["seat"]): Spot => ({ x, y, facing, chore, ms, ...(seat ? { seat } : {}) });

const FOUNDING_STATIONS: Record<string, Station> = {
  "ray-home": { area: "homestead", spots: [spot(976, 536, "down", "idle", 60_000)] },
  "ray-church": { area: "city", spots: [spot(1146, 282, "up", "idle", 60_000)] },
  "ray-well": {
    area: "homestead",
    spots: [spot(246, 414, "up", "water", 7000), spot(272, 414, "left", "idle", 3000)],
  },
  "ray-hens": {
    area: "homestead",
    spots: [spot(318, 482, "down", "harvest", 4200), spot(494, 470, "left", "harvest", 4200), spot(326, 458, "down", "idle", 3600)],
  },
  "ray-berries": {
    area: "homestead",
    spots: [spot(884, 560, "right", "harvest", 6000), spot(916, 640, "right", "harvest", 6000)],
  },
  "ray-porch": {
    area: "homestead",
    spots: [spot(296, 372, "down", "idle", 14_000), spot(284, 396, "up", "idle", 5000)],
  },

  "well-bench": {
    area: "homestead",
    spots: [spot(304, 420, "up", "idle", 10_000), spot(312, 440, "left", "idle", 6000)],
  },

  "pierre-yard": {
    area: "homestead",
    spots: [spot(520, 404, "down", "idle", 7000), spot(486, 440, "down", "harvest", 4000), spot(540, 440, "left", "idle", 5000)],
  },
  "pierre-rest": { area: "homestead", spots: [spot(520, 404, "down", "idle", 60_000)] },
  "ivy-rest": { area: "homestead", spots: [spot(470, 440, "down", "idle", 60_000)] },

  "pierre-market": { area: "city", spots: [spot(963, 728, "up", "idle", 9000), spot(1013, 728, "up", "idle", 9000)] },
  "pierre-hall": { area: "city", spots: [spot(1099, 575, "up", "idle", 14_000), spot(1149, 575, "down", "idle", 9000)] },
  "pierre-bakery": { area: "city", spots: [spot(1741, 689, "up", "idle", 12_000)] },
  "ivy-market": { area: "city", spots: [spot(772, 590, "up", "idle", 9000), spot(738, 660, "left", "idle", 7000)] },
  "ivy-allotments": { area: "city", spots: [spot(926, 1128, "up", "idle", 9000), spot(852, 1128, "up", "idle", 9000)] },

  "cora-stall": { area: "city", spots: [spot(911, 722, "up", "harvest", 4200), spot(977, 722, "down", "idle", 8000)] },
  "cora-home": { area: "city", spots: [{ ...spot(1202, 1416, "up", "idle", 60_000), indoors: true }] },
  "hank-stall": { area: "city", spots: [spot(1008, 634, "down", "idle", 9000), spot(992, 634, "right", "idle", 5000)] },
  "hank-inn": { area: "city", spots: [spot(899, 395, "right", "idle", 60_000)] },
  "hank-home": { area: "city", spots: [{ ...spot(1176, 1160, "up", "idle", 60_000), indoors: true }] },
  "iris-store": { area: "city", spots: [spot(1538, 669, "down", "idle", 9000), spot(1050, 707, "right", "idle", 5000)] },
  "iris-lunch": { area: "city", spots: [spot(1729, 681, "up", "idle", 60_000)] },
  "iris-home": { area: "city", spots: [{ ...spot(176, 648, "up", "idle", 60_000), indoors: true }] },
  "gus-quay": { area: "city", spots: [spot(746, 828, "right", "idle", 9000), spot(790, 834, "right", "harvest", 4000)] },
  "gus-lunch": { area: "city", spots: [spot(899, 395, "right", "idle", 60_000)] },
  "gus-home": { area: "city", spots: [{ ...spot(464, 1128, "up", "idle", 60_000), indoors: true }] },

  "mabel-stalls": { area: "city", spots: [spot(763, 734, "down", "idle", 9_000), spot(883, 728, "up", "idle", 9_000)] },
  "mabel-board": { area: "city", spots: [spot(728, 594, "up", "idle", 9_000)] },
  "mabel-well": { area: "city", spots: [spot(803, 617, "up", "idle", 9_000)] },
  "mabel-bench": { area: "city", spots: [spot(734, 748, "right", "sit", 9_000, { x: 24, y: 17 })] },
  "mabel-cross": { area: "city", spots: [spot(882, 636, "down", "idle", 9_000), spot(910, 636, "left", "idle", 9_000)] },
  "mabel-bakery": { area: "city", spots: [spot(1749, 681, "up", "idle", 12_000)] },
  "mabel-home": { area: "city", spots: [{ ...spot(240, 1224, "up", "idle", 60_000), indoors: true }] },
  "priya-stalls": { area: "city", spots: [spot(923, 728, "down", "idle", 9_000), spot(997, 728, "up", "idle", 9_000)] },
  "priya-grocery": { area: "city", spots: [spot(1618, 671, "down", "idle", 9_000), spot(1602, 671, "left", "idle", 9_000)] },
  "priya-cross": { area: "city", spots: [spot(874, 638, "right", "idle", 10_000)] },
  "priya-bench": { area: "city", spots: [spot(998, 782, "left", "sit", 10_000, { x: -8, y: -16 })] },
  "priya-stalls-2": { area: "city", spots: [spot(752, 584, "down", "idle", 9_000), spot(722, 650, "up", "idle", 9_000)] },
  "priya-inn": { area: "city", spots: [spot(924, 404, "right", "idle", 12_000)] },
  "priya-home": { area: "city", spots: [{ ...spot(1312, 1160, "up", "idle", 60_000), indoors: true }] },
  "lena-bakery": { area: "city", spots: [spot(1707, 679, "up", "idle", 9_000), spot(1737, 685, "down", "idle", 9_000)] },
  "lena-stalls": { area: "city", spots: [spot(752, 658, "down", "idle", 9_000), spot(722, 654, "up", "idle", 9_000)] },
  "lena-bench": { area: "city", spots: [spot(862, 622, "right", "idle", 10_000)] },
  "lena-hall": { area: "city", spots: [spot(1119, 575, "up", "idle", 9_000), spot(1149, 575, "down", "idle", 9_000)] },
  "lena-cross": { area: "city", spots: [spot(989, 658, "left", "idle", 12_000)] },
  "lena-home": { area: "city", spots: [{ ...spot(1280, 1768, "up", "idle", 60_000), indoors: true }] },
  "tomas-road": { area: "city", spots: [spot(918, 424, "down", "idle", 9_000), spot(898, 424, "left", "idle", 9_000)] },
  "tomas-board": { area: "city", spots: [spot(740, 594, "up", "idle", 8_000)] },
  "tomas-grocery": { area: "city", spots: [spot(1636, 673, "up", "idle", 9_000)] },
  "tomas-quay": { area: "city", spots: [spot(718, 812, "right", "idle", 12_000)] },
  "tomas-stalls": { area: "city", spots: [spot(752, 586, "up", "idle", 9_000)] },
  "tomas-inn": { area: "city", spots: [spot(903, 399, "right", "idle", 12_000)] },
  "tomas-home": { area: "city", spots: [{ ...spot(1472, 328, "up", "idle", 60_000), indoors: true }] },
  "sam-inn": { area: "city", spots: [spot(883, 381, "down", "idle", 9_000), spot(905, 385, "left", "idle", 9_000)] },
  "sam-well": { area: "city", spots: [spot(818, 617, "right", "idle", 9_000)] },
  "sam-hall": { area: "city", spots: [spot(1099, 575, "up", "idle", 9_000)] },
  "sam-bench": { area: "city", spots: [spot(734, 748, "right", "sit", 12_000, { x: 24, y: 17 })] },
  "sam-inn-2": { area: "city", spots: [spot(887, 383, "down", "idle", 14_000)] },
  "sam-river": { area: "city", spots: [spot(812, 920, "right", "fish", 24_000)] },
  "sam-river-2": { area: "city", spots: [spot(812, 920, "right", "fish", 26_000)] },
  "sam-river-3": { area: "city", spots: [spot(812, 920, "right", "fish", 26_000)] },
  "sam-home": { area: "city", spots: [{ ...spot(256, 1560, "up", "idle", 60_000), indoors: true }] },
  "felix-stalls": { area: "city", spots: [spot(998, 650, "down", "idle", 9_000), spot(1028, 646, "up", "idle", 9_000)] },
  "felix-bridge": { area: "city", spots: [spot(572, 746, "right", "idle", 12_000)] },
  "felix-bakery": { area: "city", spots: [spot(1757, 685, "up", "idle", 9_000)] },
  "felix-beds": { area: "city", spots: [spot(772, 1122, "up", "water", 5_200), spot(844, 1122, "up", "harvest", 4_200)] },
  "felix-cross": { area: "city", spots: [spot(896, 644, "down", "idle", 10_000)] },
  "felix-home": { area: "city", spots: [{ ...spot(388, 616, "up", "idle", 60_000), indoors: true }] },
  "ned-tailor": { area: "city", spots: [spot(1409, 651, "up", "idle", 9_000), spot(1385, 667, "right", "idle", 9_000)] },
  "ned-road": { area: "city", spots: [spot(902, 404, "right", "idle", 9_000), spot(958, 404, "left", "idle", 9_000)] },
  "ned-bench": { area: "city", spots: [spot(814, 567, "left", "idle", 10_000)] },
  "ned-beds": { area: "city", spots: [spot(852, 1178, "up", "water", 5_200), spot(926, 1178, "up", "harvest", 4_200)] },
  "ned-tailor-2": { area: "city", spots: [spot(1413, 653, "down", "idle", 10_000)] },
  "ned-home": { area: "city", spots: [{ ...spot(1512, 1720, "up", "idle", 60_000), indoors: true }] },
  "olive-bakery": { area: "city", spots: [spot(1729, 683, "down", "idle", 9_000), spot(1705, 681, "right", "idle", 9_000)] },
  "olive-table": { area: "city", spots: [spot(1707, 677, "up", "idle", 10_000)] },
  "olive-road": { area: "city", spots: [spot(845, 429, "down", "idle", 9_000), spot(822, 427, "right", "idle", 9_000)] },
  "olive-bakery-2": { area: "city", spots: [spot(1741, 683, "down", "idle", 12_000)] },
  "olive-home": { area: "city", spots: [{ ...spot(560, 1768, "up", "idle", 60_000), indoors: true }] },
  "hugo-green": { area: "city", spots: [spot(1226, 328, "right", "idle", 12_000)] },
  "hugo-bench": { area: "city", spots: [spot(1170, 374, "up", "idle", 12_000)] },
  "hugo-board": { area: "city", spots: [spot(720, 596, "up", "idle", 9_000)] },
  "hugo-church": { area: "city", spots: [spot(1154, 266, "up", "idle", 10_000)] },
  "hugo-green-2": { area: "city", spots: [spot(1250, 334, "left", "idle", 12_000)] },
  "hugo-river": { area: "city", spots: [spot(812, 920, "right", "fish", 28_000)] },
  "hugo-home": { area: "city", spots: [{ ...spot(1012, 1736, "up", "idle", 60_000), indoors: true }] },
  "winnie-yard": { area: "city", spots: [spot(1250, 295, "left", "idle", 9_000), spot(1218, 267, "up", "idle", 9_000)] },
  "winnie-church": { area: "city", spots: [spot(1154, 266, "down", "idle", 10_000)] },
  "winnie-yard-2": { area: "city", spots: [spot(1262, 265, "left", "idle", 12_000)] },
  "winnie-beds": { area: "city", spots: [spot(766, 1178, "up", "water", 5_200), spot(786, 1178, "up", "harvest", 4_200)] },
  "winnie-yard-3": { area: "city", spots: [spot(1226, 285, "right", "idle", 12_000)] },
  "winnie-home": { area: "city", spots: [{ ...spot(360, 904, "up", "idle", 60_000), indoors: true }] },
  "tilly-mill": { area: "city", spots: [spot(1446, 1292, "up", "idle", 9_000), spot(1460, 1290, "right", "idle", 9_000)] },
  "tilly-quay": { area: "city", spots: [spot(734, 820, "right", "idle", 10_000)] },
  "tilly-bridge": { area: "city", spots: [spot(546, 744, "left", "idle", 10_000)] },
  "tilly-stalls": { area: "city", spots: [spot(752, 662, "up", "idle", 9_000), spot(778, 666, "left", "idle", 9_000)] },
  "tilly-mill-2": { area: "city", spots: [spot(1458, 1290, "down", "idle", 12_000)] },
  "tilly-river": { area: "city", spots: [spot(788, 984, "left", "fish", 24_000)] },
  "tilly-river-2": { area: "city", spots: [spot(788, 984, "left", "fish", 24_000)] },
  "tilly-home": { area: "city", spots: [{ ...spot(424, 1480, "up", "idle", 60_000), indoors: true }] },
};

const GREENHOUSE_STATIONS = ["ray-greenhouse", "ivy-greenhouse"] as const;

function greenhouseStations(site: GreenhouseSite): Record<string, Station> {
  const at = (dx: number, dy: number, facing: Spot["facing"], chore: Spot["chore"], ms: number): Spot => ({
    ...greenhousePoint(site, dx, dy),
    facing,
    chore,
    ms,
  });
  return {
    "ray-greenhouse": {
      area: "homestead",
      spots: [at(12, 18, "right", "water", 5200), at(44, 18, "down", "harvest", 4200), at(72, 34, "left", "water", 5200), at(28, 30, "up", "harvest", 4200)],
    },
    "ivy-greenhouse": {
      area: "homestead",
      spots: [at(18, 10, "down", "idle", 6000), at(68, 18, "left", "water", 5200), at(52, 42, "up", "harvest", 4200)],
    },
    "ivy-rest": { area: "homestead", spots: [at(18, 10, "down", "idle", 60_000)] },
  };
}

/** When Ray calls the animals in, once he has taught the farmer how. */
export const RAY_CALLS_FROM = 18;

const FOUNDING_ROUTINES: Record<string, Routine> = {
  ray: {
    speed: 34,
    // He brings the animals in with his father's call before he sits down.
    settled: { chapter: LAST_CHAPTER, from: RAY_CALLS_FROM, to: 20.5, steps: [{ hour: RAY_CALLS_FROM, station: "ray-hens" }, { hour: 19.5, station: "ray-porch" }] },
    steps: [
      { hour: 6, station: "ray-well" },
      { hour: 7, station: "ray-greenhouse" },
      { hour: 9.5, station: "ray-porch" },
      { hour: 12, station: "ray-hens" },
      { hour: 13.5, station: "ray-well" },
      { hour: 16, station: "ray-berries" },
      { hour: 18, station: "ray-porch" },
      { hour: 20.5, station: "ray-home" },
    ],
    weekly: {
      0: [
        { hour: 6, station: "ray-well" },
        { hour: 7, station: "ray-church" },
        { hour: 12.5, station: "ray-hens" },
        { hour: 14, station: "ray-porch" },
        { hour: 16, station: "ray-berries" },
        { hour: 18, station: "ray-porch" },
        { hour: 20.5, station: "ray-home" },
      ],
      6: [
        { hour: 7.5, station: "ray-porch" },
        { hour: 10, station: "ray-hens" },
        { hour: 12, station: "ray-porch" },
        { hour: 15, station: "ray-berries" },
        { hour: 17.5, station: "ray-porch" },
        { hour: 20.5, station: "ray-home" },
      ],
    },
    rainy: [
      { hour: 7, station: "ray-porch" },
      { hour: 12, station: "ray-hens" },
      { hour: 13, station: "ray-well" },
      { hour: 18, station: "ray-porch" },
      { hour: 20.5, station: "ray-home" },
    ],
  },
  pierre: {
    speed: 38,
    // He cooks the midday meal for the people who stay in town.
    settled: { chapter: LAST_CHAPTER, from: 10, to: 17, steps: [{ hour: 10, station: "pierre-hall" }, { hour: 14, station: "pierre-yard" }] },
    steps: [
      { hour: 7, station: "pierre-yard" },
      { hour: 12, station: "ray-porch" },
      { hour: 13, station: "pierre-yard" },
      { hour: 17, station: "well-bench" },
      { hour: 19, station: "pierre-yard" },
      { hour: 21, station: "pierre-rest" },
    ],
    weekly: {
      6: [
        { hour: 7, station: "pierre-yard" },
        { hour: 9, station: "pierre-market" },
        { hour: 11.5, station: "pierre-bakery" },
        { hour: 14, station: "pierre-yard" },
        { hour: 17, station: "well-bench" },
        { hour: 19, station: "pierre-yard" },
        { hour: 21, station: "pierre-rest" },
      ],
    },
    rainy: [
      { hour: 7, station: "pierre-yard" },
      { hour: 9, station: "ray-porch" },
      { hour: 17, station: "pierre-yard" },
      { hour: 21, station: "pierre-rest" },
    ],
  },
  ivy: {
    speed: 38,
    // Her channel at the allotments held. She still goes and looks at it.
    settled: { chapter: LAST_CHAPTER, from: 9.5, to: 12, steps: [{ hour: 9.5, station: "ivy-allotments" }] },
    steps: [
      { hour: 7, station: "ivy-greenhouse" },
      { hour: 12, station: "ray-berries" },
      { hour: 13.5, station: "ivy-greenhouse" },
      { hour: 17, station: "ray-hens" },
      { hour: 19, station: "ivy-greenhouse" },
      { hour: 21, station: "ivy-rest" },
    ],
    weekly: {
      6: [
        { hour: 7, station: "ivy-greenhouse" },
        { hour: 9.5, station: "ivy-market" },
        { hour: 12, station: "ivy-allotments" },
        { hour: 14.5, station: "ivy-greenhouse" },
        { hour: 17, station: "ray-hens" },
        { hour: 19, station: "ivy-greenhouse" },
        { hour: 21, station: "ivy-rest" },
      ],
    },
    rainy: [
      { hour: 7, station: "ivy-greenhouse" },
      { hour: 17, station: "ray-hens" },
      { hour: 18, station: "ivy-greenhouse" },
      { hour: 21, station: "ivy-rest" },
    ],
  },
  // Cora's seed stall and Hank's stock stall are open from before six until the night, with no break in the
  // middle, because a day is only 13 minutes long and a stall that is shut for a lunch or half the evening leaves
  // the player with nowhere to buy seed.
  cora: {
    speed: 42,
    steps: [
      { hour: 5.5, station: "cora-stall" },
      { hour: 22, station: "cora-home" },
    ],
  },
  hank: {
    speed: 40,
    steps: [
      { hour: 5.5, station: "hank-stall" },
      { hour: 21, station: "hank-inn" },
      { hour: 23, station: "hank-home" },
    ],
  },
  iris: {
    speed: 42,
    steps: [
      { hour: 6, station: "iris-store" },
      { hour: 12.5, station: "iris-lunch" },
      { hour: 13.5, station: "iris-store" },
      { hour: 19, station: "iris-home" },
    ],
  },
  gus: {
    speed: 38,
    steps: [
      { hour: 6, station: "gus-quay" },
      { hour: 12, station: "gus-lunch" },
      { hour: 13, station: "gus-quay" },
      { hour: 19, station: "gus-home" },
    ],
  },

  mabel: {
    speed: 38,
    steps: [
      { hour: 6.5, station: "mabel-stalls" },
      { hour: 9, station: "mabel-board", or: ["mabel-cross"] },
      { hour: 11, station: "mabel-well" },
      { hour: 12.5, station: "mabel-bench", or: ["priya-bench"] },
      { hour: 14.5, station: "mabel-cross" },
      { hour: 17, station: "mabel-bakery" },
      { hour: 20, station: "mabel-home" },
    ],
  },
  priya: {
    speed: 44,
    steps: [
      { hour: 7, station: "priya-stalls" },
      { hour: 10, station: "priya-grocery", or: ["tomas-grocery"] },
      { hour: 12, station: "priya-cross" },
      { hour: 13.5, station: "priya-bench", or: ["lena-bench"] },
      { hour: 16, station: "priya-stalls-2" },
      { hour: 18.5, station: "priya-inn" },
      { hour: 21, station: "priya-home" },
    ],
  },
  lena: {
    speed: 44,
    steps: [
      { hour: 7.5, station: "lena-bakery" },
      { hour: 10, station: "lena-stalls", or: ["tilly-stalls"] },
      { hour: 12.5, station: "lena-bench" },
      { hour: 15, station: "lena-hall", or: ["sam-hall"] },
      { hour: 18, station: "lena-cross" },
      { hour: 20.5, station: "lena-home" },
    ],
  },
  tomas: {
    speed: 40,
    steps: [
      { hour: 7, station: "tomas-road" },
      { hour: 9, station: "tomas-board", or: ["hugo-board"] },
      { hour: 11, station: "tomas-grocery" },
      { hour: 13, station: "tomas-quay" },
      { hour: 16, station: "tomas-stalls", or: ["felix-cross"] },
      { hour: 19, station: "tomas-inn" },
      { hour: 22, station: "tomas-home" },
    ],
  },
  sam: {
    speed: 42,
    steps: [
      { hour: 6, station: "sam-inn" },
      { hour: 8, station: "sam-river" },
      { hour: 10, station: "sam-well", or: ["ned-bench"] },
      { hour: 12, station: "sam-hall", or: ["sam-river-3"] },
      { hour: 15, station: "sam-bench", or: ["priya-bench"] },
      { hour: 16.5, station: "sam-river-2" },
      { hour: 18, station: "sam-inn-2" },
      { hour: 22, station: "sam-home" },
    ],
  },
  felix: {
    speed: 44,
    steps: [
      { hour: 7, station: "felix-stalls" },
      { hour: 9, station: "felix-bridge" },
      { hour: 12, station: "felix-bakery", or: ["olive-table"], carry: "crate" },
      { hour: 14, station: "felix-beds", carry: "bucket" },
      { hour: 17, station: "felix-cross", or: ["mabel-cross"] },
      { hour: 20, station: "felix-home" },
    ],
  },
  ned: {
    speed: 36,
    steps: [
      { hour: 7, station: "ned-tailor" },
      { hour: 10, station: "ned-road", or: ["olive-road"] },
      { hour: 12.5, station: "ned-bench", or: ["sam-bench"] },
      { hour: 15, station: "ned-beds" },
      { hour: 18, station: "ned-tailor-2" },
      { hour: 20, station: "ned-home" },
    ],
  },
  olive: {
    speed: 42,
    steps: [
      { hour: 5.5, station: "olive-bakery" },
      { hour: 11, station: "olive-table", or: ["lena-bench"] },
      { hour: 13, station: "olive-road" },
      { hour: 16, station: "olive-bakery-2" },
      { hour: 19.5, station: "olive-home" },
    ],
  },
  hugo: {
    speed: 36,
    steps: [
      { hour: 7, station: "hugo-green" },
      { hour: 8.5, station: "hugo-river" },
      { hour: 10, station: "hugo-bench", or: ["hugo-green"] },
      { hour: 12, station: "hugo-board", or: ["tomas-board"] },
      { hour: 14, station: "hugo-church" },
      { hour: 17, station: "hugo-green-2" },
      { hour: 20, station: "hugo-home" },
    ],
  },
  winnie: {
    speed: 34,
    steps: [
      { hour: 6, station: "winnie-yard" },
      { hour: 9, station: "winnie-church", carry: "flower-bucket" },
      { hour: 12, station: "winnie-yard-2", or: ["winnie-church"] },
      { hour: 14, station: "winnie-beds" },
      { hour: 17, station: "winnie-yard-3" },
      { hour: 19.5, station: "winnie-home" },
    ],
  },
  tilly: {
    speed: 46,
    steps: [
      { hour: 6.5, station: "tilly-mill" },
      { hour: 9, station: "tilly-quay" },
      { hour: 11.5, station: "tilly-river", or: ["tilly-bridge", "felix-bridge"] },
      { hour: 14, station: "tilly-stalls", or: ["lena-stalls", "tilly-river-2"] },
      { hour: 17, station: "tilly-mill-2" },
      { hour: 20, station: "tilly-home" },
    ],
  },
};

const FOUNDING_TEMPERAMENTS: Record<string, Temperament> = {
  ray: { react: [320, 620], attention: [6000, 10_000], fidget: [3500, 8000], chatty: 0.8, tempo: 0.88 },
  pierre: { react: [200, 380], attention: [3500, 6500], fidget: [2200, 5000], chatty: 0.7, tempo: 1.08 },
  ivy: { react: [220, 420], attention: [2000, 3800], fidget: [3000, 6500], chatty: 0.55, tempo: 1 },
  cora: { react: [220, 420], attention: [5000, 9000], fidget: [3000, 6500], chatty: 0.8, tempo: 1 },
  hank: { react: [260, 480], attention: [3500, 6500], fidget: [3500, 7500], chatty: 0.6, tempo: 1.02 },
  iris: { react: [200, 360], attention: [4000, 7500], fidget: [2800, 6000], chatty: 0.7, tempo: 1.05 },
  gus: { react: [340, 640], attention: [3000, 5500], fidget: [4500, 9000], chatty: 0.35, tempo: 0.9 },
  mabel: { react: [360, 660], attention: [6000, 10_000], fidget: [3500, 8000], chatty: 0.75, tempo: 0.86 },
  priya: { react: [220, 400], attention: [4000, 7000], fidget: [2800, 6000], chatty: 0.7, tempo: 1.04 },
  lena: { react: [240, 440], attention: [3500, 6500], fidget: [3000, 6500], chatty: 0.65, tempo: 1.02 },
  tomas: { react: [260, 480], attention: [3000, 5500], fidget: [3500, 7500], chatty: 0.5, tempo: 1 },
  sam: { react: [280, 520], attention: [4000, 7000], fidget: [3800, 8000], chatty: 0.6, tempo: 0.98 },
  felix: { react: [180, 340], attention: [2500, 5000], fidget: [2200, 5000], chatty: 0.55, tempo: 1.1 },
  ned: { react: [340, 620], attention: [5000, 9000], fidget: [4000, 8500], chatty: 0.5, tempo: 0.88 },
  olive: { react: [220, 400], attention: [4500, 8000], fidget: [3000, 6500], chatty: 0.7, tempo: 1 },
  hugo: { react: [360, 680], attention: [5000, 9000], fidget: [4500, 9000], chatty: 0.45, tempo: 0.86 },
  winnie: { react: [320, 600], attention: [4500, 8000], fidget: [4000, 8000], chatty: 0.4, tempo: 0.9 },
  tilly: { react: [180, 340], attention: [2500, 4800], fidget: [2000, 4800], chatty: 0.6, tempo: 1.12 },
};

function without(routine: Routine, stations: readonly string[]): Routine {
  const keep = (steps: Routine["steps"]) => steps.filter((step) => !stations.includes(step.station));
  const weekly = routine.weekly && Object.fromEntries(Object.entries(routine.weekly).map(([day, steps]) => [day, keep(steps ?? [])]));
  return { ...routine, steps: keep(routine.steps), ...(weekly ? { weekly } : {}), ...(routine.rainy ? { rainy: keep(routine.rainy) } : {}) };
}

export interface FarmSchedule {
  stations: Record<string, Station>;
  routines: Record<string, Routine>;
}

// After the second repair Umar takes his can to the garden and brings a crate
// to the shelter at midday. His evening return stays empty-handed.
const umar = TOWNSFOLK_ROUTINES.uma;
const UMAR_ROUTINE: Routine = {
  ...umar,
  revived: umar.revived?.map((variant) => ({
    ...variant,
    steps: variant.steps.map((step) => {
      if (step.station === "uma-beds") return { ...step, carry: "watering-can" };
      if (step.station === "uma-shelter") return { ...step, carry: "crate" };
      return step;
    }),
  })),
};

export type RayRole = "guide" | "farmer" | "retired";

// After the handoff, even the last friendship chapter only brings the call back on a visit.
const RETIRED_RAY: Routine = {
  speed: FOUNDING_ROUTINES.ray.speed,
  steps: [
    { hour: 7, station: "ray-bakery" },
    { hour: 8.5, station: "ray-bench" },
    { hour: 12, station: "ray-board" },
    { hour: 14, station: "ray-bench" },
    { hour: 19, station: "ray-inn" },
    { hour: 21, station: "ray-flat" },
  ],
  outings: {
    0: { from: 8, to: 12, dryOnly: false, steps: [{ hour: 8, station: "ray-church" }] },
    3: { from: 15.5, to: 19, dryOnly: true, steps: [{ hour: 15.5, station: "ray-hens" }] },
  },
};

const schedules = new Map<string, FarmSchedule>();

export function scheduleFor(site: GreenhouseSite | null, rayRetired = false): FarmSchedule {
  const key = (site ? `${site.tx},${site.ty}` : "none") + (rayRetired ? ":retired" : "");
  let kept = schedules.get(key);
  if (!kept) {
    const routines = site
      ? FOUNDING_ROUTINES
      : Object.fromEntries(Object.entries(FOUNDING_ROUTINES).map(([name, routine]) => [name, name === "ray" || name === "ivy" ? without(routine, GREENHOUSE_STATIONS) : routine]));
    const stations = site ? { ...FOUNDING_STATIONS, ...greenhouseStations(site) } : FOUNDING_STATIONS;
    const week = withTownWeek(
      { ...routines, ...TOWNSFOLK_ROUTINES, uma: UMAR_ROUTINE, ...(rayRetired && { ray: RETIRED_RAY }) },
      { ...stations, ...TOWNSFOLK_STATIONS, ...(rayRetired && RAY_TOWN_STATIONS) },
    );
    kept = withGatherings(week.routines, week.stations);
    schedules.set(key, kept);
  }
  return kept;
}

const DEFAULT = scheduleFor(null);
export const NPC_STATIONS: Record<string, Station> = DEFAULT.stations;
export const NPC_ROUTINES: Record<string, Routine> = DEFAULT.routines;
export const NPC_TEMPERAMENTS: Record<string, Temperament> = { ...FOUNDING_TEMPERAMENTS, ...TOWNSFOLK_TEMPERAMENTS };
