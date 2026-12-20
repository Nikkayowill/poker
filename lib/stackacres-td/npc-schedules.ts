/**
 * Who does what on the farm, and when: the routines npc-routine.ts turns into walks and chores.
 *
 * Ray keeps the place going. He walks in from the east road in the morning, draws water at the well,
 * tends the greenhouse beds, minds his counter in the barn, feeds the hens at noon, picks berries in
 * the afternoon, sits on the porch at dusk and turns in by the east road again at night. Pierre and
 * Ivy work their corner but break at midday and wander for the evening. On day 6 of each week Ray
 * keeps a rest day (Routine.weekly) and Pierre and Ivy go over to the Town Square's market.
 *
 * Every spot is a map point on open ground (npc-schedules.test.ts checks each one against the
 * exported area.json, and that every walk between them can be made). When the Homestead is redrawn,
 * that test says which spots need moving.
 */

import { greenhousePoint, type GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import type { Temperament } from "./npc-mind";
import type { Routine, Spot, Station } from "./npc-routine";
import { TOWNSFOLK_ROUTINES, TOWNSFOLK_STATIONS, TOWNSFOLK_TEMPERAMENTS, withTownWeek } from "./npc-townsfolk";

const spot = (x: number, y: number, facing: Spot["facing"], chore: Spot["chore"], ms: number, seat?: Spot["seat"]): Spot => ({ x, y, facing, chore, ms, ...(seat ? { seat } : {}) });

const FOUNDING_STATIONS: Record<string, Station> = {
  // Ray's home used to be in Town Square, off the east road -- gone with that district (2026-09-28,
  // ../story/travelers.ts's own header). He still turns in for the night by the same road, at the
  // gate that leads to the Far Field now.
  "ray-home": { area: "homestead", spots: [spot(976, 536, "down", "idle", 60_000)] },
  // Sunday mornings he sings in the church choir (Kayo's personality board, 2026-12-19): the City chapel's pews.
  "ray-church": { area: "city", spots: [spot(84, 746, "up", "idle", 60_000)] },
  "ray-well": {
    area: "homestead",
    spots: [spot(246, 414, "up", "water", 7000), spot(272, 414, "left", "idle", 3000)],
  },
  // Behind his counter in the barn, stocking the shelves between customers. The counter walls that
  // corner off, so he steps round behind it the way a shopkeeper would.
  "ray-counter": {
    area: "barn",
    spots: [spot(312, 84, "down", "idle", 9000), spot(288, 68, "up", "harvest", 4000), spot(344, 68, "up", "harvest", 4000)],
  },
  "ray-hens": {
    area: "homestead",
    spots: [spot(318, 482, "down", "harvest", 4200), spot(494, 470, "left", "harvest", 4200), spot(326, 458, "down", "idle", 3600)],
  },
  // The two berry bushes at the yard's edge, picked from the yard side.
  "ray-berries": {
    area: "homestead",
    spots: [spot(884, 560, "right", "harvest", 6000), spot(916, 640, "right", "harvest", 6000)],
  },
  "ray-porch": {
    area: "homestead",
    spots: [spot(296, 372, "down", "idle", 14_000), spot(284, 396, "up", "idle", 5000)],
  },

  // A rest by the well, west of where Ray draws water. Pierre takes his evening break here.
  "well-bench": {
    area: "homestead",
    spots: [spot(304, 420, "up", "idle", 10_000), spot(312, 440, "left", "idle", 6000)],
  },

  // Two of the travelers who stay on the Homestead once they've arrived. They keep to their corner.
  "pierre-yard": {
    area: "homestead",
    spots: [spot(520, 404, "down", "idle", 7000), spot(486, 440, "down", "harvest", 4000), spot(540, 440, "left", "idle", 5000)],
  },
  "pierre-rest": { area: "homestead", spots: [spot(520, 404, "down", "idle", 60_000)] },
  // Where Ivy turns in for the night when there is no Greenhouse to turn in beside.
  "ivy-rest": { area: "homestead", spots: [spot(470, 440, "down", "idle", 60_000)] },

  // Market day, the weekly rest day: Pierre and Ivy walk over to the Town Square.
  "pierre-market": { area: "city", spots: [spot(625, 600, "up", "idle", 9000), spot(675, 600, "up", "idle", 9000)] },
  "pierre-bakery": { area: "city", spots: [spot(695, 449, "up", "idle", 12_000)] },
  "ivy-market": { area: "city", spots: [spot(430, 478, "up", "idle", 9000), spot(396, 548, "left", "idle", 7000)] },
  "ivy-allotments": { area: "city", spots: [spot(246, 916, "up", "idle", 9000), spot(214, 920, "up", "idle", 9000)] },

  // The Town Square's shopkeepers (lib/stackacres/town-buyers.ts, seed-seller.ts). Each keeps a stall or a
  // doorstep through the day (Iris and Gus break for an hour at midday), and goes in at their own door at
  // night, when the shop is shut. The spots are open ground in the City's own area.json.
  "cora-stall": { area: "city", spots: [spot(543, 594, "up", "harvest", 4200), spot(639, 594, "down", "idle", 8000)] },
  "cora-home": { area: "city", spots: [{ ...spot(682, 860, "up", "idle", 60_000), indoors: true }] },
  "hank-stall": { area: "city", spots: [spot(670, 522, "down", "idle", 9000), spot(654, 522, "right", "idle", 5000)] },
  "hank-inn": { area: "city", spots: [spot(253, 583, "right", "idle", 60_000)] },
  "hank-home": { area: "city", spots: [{ ...spot(1000, 357, "up", "idle", 60_000), indoors: true }] },
  "iris-store": { area: "city", spots: [spot(530, 429, "down", "idle", 9000), spot(712, 579, "right", "idle", 5000)] },
  "iris-lunch": { area: "city", spots: [spot(683, 441, "up", "idle", 60_000)] },
  "iris-home": { area: "city", spots: [{ ...spot(754, 866, "up", "idle", 60_000), indoors: true }] },
  "gus-quay": { area: "city", spots: [spot(718, 868, "right", "idle", 9000), spot(790, 866, "right", "harvest", 4000)] },
  "gus-lunch": { area: "city", spots: [spot(253, 583, "right", "idle", 60_000)] },
  "gus-home": { area: "city", spots: [{ ...spot(270, 304, "up", "idle", 60_000), indoors: true }] },

  // The rest of the Town Square. They shop, sit, tend the garden beds and watch the harbour through the
  // day, and go in at their own door at night. Each place is open ground in the City's own area.json.
  "mabel-stalls": { area: "city", spots: [spot(421, 606, "down", "idle", 9_000), spot(515, 600, "up", "idle", 9_000)] },
  "mabel-board": { area: "city", spots: [spot(362, 474, "up", "idle", 9_000)] },
  "mabel-well": { area: "city", spots: [spot(461, 505, "up", "idle", 9_000)] },
  "mabel-bench": { area: "city", spots: [spot(392, 600, "right", "sit", 9_000, { x: 24, y: 17 })] },
  "mabel-cross": { area: "city", spots: [spot(514, 524, "down", "idle", 9_000), spot(542, 524, "left", "idle", 9_000)] },
  "mabel-bakery": { area: "city", spots: [spot(703, 441, "up", "idle", 12_000)] },
  "mabel-home": { area: "city", spots: [{ ...spot(168, 312, "up", "idle", 60_000), indoors: true }] },
  "priya-stalls": { area: "city", spots: [spot(555, 600, "down", "idle", 9_000), spot(659, 600, "up", "idle", 9_000)] },
  "priya-grocery": { area: "city", spots: [spot(558, 431, "down", "idle", 9_000), spot(582, 431, "left", "idle", 9_000)] },
  "priya-cross": { area: "city", spots: [spot(506, 526, "right", "idle", 10_000)] },
  "priya-bench": { area: "city", spots: [spot(660, 634, "left", "sit", 10_000, { x: -8, y: -16 })] },
  "priya-stalls-2": { area: "city", spots: [spot(410, 472, "down", "idle", 9_000), spot(380, 538, "up", "idle", 9_000)] },
  "priya-inn": { area: "city", spots: [spot(408, 600, "right", "idle", 12_000)] },
  "priya-home": { area: "city", spots: [{ ...spot(837, 363, "up", "idle", 60_000), indoors: true }] },
  "lena-bakery": { area: "city", spots: [spot(661, 439, "up", "idle", 9_000), spot(691, 445, "down", "idle", 9_000)] },
  "lena-stalls": { area: "city", spots: [spot(410, 546, "down", "idle", 9_000), spot(380, 542, "up", "idle", 9_000)] },
  "lena-bench": { area: "city", spots: [spot(494, 510, "right", "idle", 10_000)] },
  "lena-hall": { area: "city", spots: [spot(439, 879, "up", "idle", 9_000), spot(469, 879, "down", "idle", 9_000)] },
  "lena-cross": { area: "city", spots: [spot(651, 546, "left", "idle", 12_000)] },
  "lena-home": { area: "city", spots: [{ ...spot(69, 992, "up", "idle", 60_000), indoors: true }] },
  "tomas-road": { area: "city", spots: [spot(266, 344, "down", "idle", 9_000), spot(246, 344, "left", "idle", 9_000)] },
  "tomas-board": { area: "city", spots: [spot(374, 474, "up", "idle", 8_000)] },
  "tomas-grocery": { area: "city", spots: [spot(578, 433, "up", "idle", 9_000)] },
  "tomas-quay": { area: "city", spots: [spot(678, 869, "right", "idle", 12_000)] },
  "tomas-stalls": { area: "city", spots: [spot(410, 474, "up", "idle", 9_000)] },
  "tomas-inn": { area: "city", spots: [spot(257, 587, "right", "idle", 12_000)] },
  "tomas-home": { area: "city", spots: [{ ...spot(92, 566, "up", "idle", 60_000), indoors: true }] },
  "sam-inn": { area: "city", spots: [spot(237, 569, "down", "idle", 9_000), spot(259, 573, "left", "idle", 9_000)] },
  "sam-well": { area: "city", spots: [spot(476, 505, "right", "idle", 9_000)] },
  "sam-hall": { area: "city", spots: [spot(419, 879, "up", "idle", 9_000)] },
  "sam-bench": { area: "city", spots: [spot(392, 600, "right", "sit", 12_000, { x: 24, y: 17 })] },
  "sam-inn-2": { area: "city", spots: [spot(241, 571, "down", "idle", 14_000)] },
  // Fishing from the harbour pier, facing the water (CITY_FISHING has the same pier spots).
  "sam-river": { area: "city", spots: [spot(812, 920, "right", "fish", 24_000)] },
  "sam-river-2": { area: "city", spots: [spot(812, 920, "right", "fish", 26_000)] },
  "sam-river-3": { area: "city", spots: [spot(812, 920, "right", "fish", 26_000)] },
  "sam-home": { area: "city", spots: [{ ...spot(233, 563, "up", "idle", 60_000), indoors: true }] },
  "felix-stalls": { area: "city", spots: [spot(660, 538, "down", "idle", 9_000), spot(690, 534, "up", "idle", 9_000)] },
  "felix-bridge": { area: "city", spots: [spot(1052, 396, "right", "idle", 12_000)] },
  "felix-bakery": { area: "city", spots: [spot(711, 445, "up", "idle", 9_000)] },
  "felix-beds": { area: "city", spots: [spot(172, 912, "up", "water", 5_200), spot(214, 912, "up", "harvest", 4_200)] },
  "felix-cross": { area: "city", spots: [spot(528, 532, "down", "idle", 10_000)] },
  "felix-home": { area: "city", spots: [{ ...spot(938, 856, "up", "idle", 60_000), indoors: true }] },
  "ned-tailor": { area: "city", spots: [spot(449, 411, "up", "idle", 9_000), spot(425, 427, "right", "idle", 9_000)] },
  "ned-road": { area: "city", spots: [spot(250, 324, "right", "idle", 9_000), spot(306, 324, "left", "idle", 9_000)] },
  "ned-bench": { area: "city", spots: [spot(472, 455, "left", "idle", 10_000)] },
  "ned-beds": { area: "city", spots: [spot(216, 920, "up", "water", 5_200), spot(266, 912, "up", "harvest", 4_200)] },
  "ned-tailor-2": { area: "city", spots: [spot(453, 413, "down", "idle", 10_000)] },
  "ned-home": { area: "city", spots: [{ ...spot(449, 413, "up", "idle", 60_000), indoors: true }] },
  "olive-bakery": { area: "city", spots: [spot(683, 443, "down", "idle", 9_000), spot(659, 441, "right", "idle", 9_000)] },
  "olive-table": { area: "city", spots: [spot(661, 437, "up", "idle", 10_000)] },
  "olive-road": { area: "city", spots: [spot(193, 349, "down", "idle", 9_000), spot(170, 347, "right", "idle", 9_000)] },
  "olive-bakery-2": { area: "city", spots: [spot(695, 443, "down", "idle", 12_000)] },
  "olive-home": { area: "city", spots: [{ ...spot(683, 429, "up", "idle", 60_000), indoors: true }] },
  "hugo-green": { area: "city", spots: [spot(248, 798, "right", "idle", 12_000)] },
  "hugo-bench": { area: "city", spots: [spot(192, 844, "up", "idle", 12_000)] },
  "hugo-board": { area: "city", spots: [spot(354, 476, "up", "idle", 9_000)] },
  "hugo-church": { area: "city", spots: [spot(92, 730, "up", "idle", 10_000)] },
  "hugo-green-2": { area: "city", spots: [spot(272, 804, "left", "idle", 12_000)] },
  "hugo-river": { area: "city", spots: [spot(812, 920, "right", "fish", 28_000)] },
  "hugo-home": { area: "city", spots: [{ ...spot(65, 301, "up", "idle", 60_000), indoors: true }] },
  "winnie-yard": { area: "city", spots: [spot(202, 759, "left", "idle", 9_000), spot(170, 731, "up", "idle", 9_000)] },
  "winnie-church": { area: "city", spots: [spot(92, 730, "down", "idle", 10_000)] },
  "winnie-yard-2": { area: "city", spots: [spot(214, 729, "left", "idle", 12_000)] },
  "winnie-beds": { area: "city", spots: [spot(164, 946, "up", "water", 5_200), spot(200, 936, "up", "harvest", 4_200)] },
  "winnie-yard-3": { area: "city", spots: [spot(178, 749, "right", "idle", 12_000)] },
  "winnie-home": { area: "city", spots: [{ ...spot(92, 732, "up", "idle", 60_000), indoors: true }] },
  "tilly-mill": { area: "city", spots: [spot(1030, 866, "up", "idle", 9_000), spot(1044, 864, "right", "idle", 9_000)] },
  "tilly-quay": { area: "city", spots: [spot(680, 869, "right", "idle", 10_000)] },
  "tilly-bridge": { area: "city", spots: [spot(1026, 394, "left", "idle", 10_000)] },
  "tilly-stalls": { area: "city", spots: [spot(410, 550, "up", "idle", 9_000), spot(436, 554, "left", "idle", 9_000)] },
  "tilly-mill-2": { area: "city", spots: [spot(1042, 864, "down", "idle", 12_000)] },
  "tilly-river": { area: "city", spots: [spot(788, 984, "left", "fish", 24_000)] },
  "tilly-river-2": { area: "city", spots: [spot(788, 984, "left", "fish", 24_000)] },
  "tilly-home": { area: "city", spots: [{ ...spot(1044, 866, "up", "idle", 60_000), indoors: true }] },
};

/**
 * The Greenhouse is something the player puts down (lib/stackacres/greenhouse-site.ts), so the two people who
 * tend it keep to wherever it stands. Their spots are offsets from the corner of its plan, all inside it, which
 * is open ground by the placement rules and blocks nothing. With none built, Ray and Ivy skip those steps.
 */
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
    // She turns in at the glasshouse rather than across the yard.
    "ivy-rest": { area: "homestead", spots: [at(18, 10, "down", "idle", 60_000)] },
  };
}

const FOUNDING_ROUTINES: Record<string, Routine> = {
  // Ray is old and in no hurry: he walks at about half the farmer's pace.
  ray: {
    speed: 34,
    steps: [
      { hour: 6, station: "ray-well" },
      { hour: 7, station: "ray-greenhouse" },
      { hour: 9.5, station: "ray-counter" },
      { hour: 12, station: "ray-hens" },
      { hour: 13.5, station: "ray-counter" },
      { hour: 16, station: "ray-berries" },
      { hour: 18, station: "ray-porch" },
      { hour: 20.5, station: "ray-home" },
    ],
    // Day 6 of the week the barn stays shut: he lies in, still feeds the hens, and spends the rest of
    // the day on the porch and at the berries.
    weekly: {
      // Church day (day 0): choir in the morning, back for the hens, then his usual afternoon.
      0: [
        { hour: 6, station: "ray-well" },
        { hour: 7, station: "ray-church" },
        { hour: 12.5, station: "ray-hens" },
        { hour: 14, station: "ray-counter" },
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
    // Rain: no well run, the day at his barn counter, out to the hens at noon, then the covered porch.
    rainy: [
      { hour: 7, station: "ray-counter" },
      { hour: 12, station: "ray-hens" },
      { hour: 13, station: "ray-counter" },
      { hour: 18, station: "ray-porch" },
      { hour: 20.5, station: "ray-home" },
    ],
  },
  pierre: {
    speed: 38,
    steps: [
      { hour: 7, station: "pierre-yard" },
      { hour: 12, station: "ray-porch" },
      { hour: 13, station: "pierre-yard" },
      { hour: 17, station: "well-bench" },
      { hour: 19, station: "pierre-yard" },
      { hour: 21, station: "pierre-rest" },
    ],
    // Market day (day 6, Ray's rest day): out to the stalls and the bakery, home by the
    // afternoon.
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
    // Rain: no market trip, most of the day under the porch roof.
    rainy: [
      { hour: 7, station: "pierre-yard" },
      { hour: 9, station: "ray-porch" },
      { hour: 17, station: "pierre-yard" },
      { hour: 21, station: "pierre-rest" },
    ],
  },
  ivy: {
    speed: 38,
    steps: [
      { hour: 7, station: "ivy-greenhouse" },
      { hour: 12, station: "ray-berries" },
      { hour: 13.5, station: "ivy-greenhouse" },
      { hour: 17, station: "ray-hens" },
      { hour: 19, station: "ivy-greenhouse" },
      { hour: 21, station: "ivy-rest" },
    ],
    // Market day: the stalls, then the town's garden beds, which a botanist would want to see.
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
    // Rain: under glass all day, out only to help with the hens.
    rainy: [
      { hour: 7, station: "ivy-greenhouse" },
      { hour: 17, station: "ray-hens" },
      { hour: 18, station: "ivy-greenhouse" },
      { hour: 21, station: "ivy-rest" },
    ],
  },
  // The Town Square. Cora's seed stall and Hank's stock stall are open from before six until the night, with
  // no break in the middle, because a day is only 13 minutes long and a stall that is shut for a lunch or
  // half the evening leaves the player with nowhere to buy seed. Iris and Gus keep their lunches.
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

  // The rest of the square's people keep a slower, looser day than the shopkeepers: an errand, a sit, a
  // look toward the harbour. Nobody is out after ten.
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
      { hour: 12, station: "felix-bakery", or: ["olive-table"] },
      { hour: 14, station: "felix-beds" },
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
      { hour: 9, station: "winnie-church" },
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

/**
 * How each person carries themselves (npc-mind.ts): how quick they are to react, how long they give the
 * farmer their attention, how often a quiet moment turns into a look around, and how keen they are to
 * stop for a word with someone. Nobody is instant: the fastest still takes a fifth of a second to notice.
 */
const FOUNDING_TEMPERAMENTS: Record<string, Temperament> = {
  // Old, warm and unhurried: slow to look up, but once he has he's glad of the company.
  ray: { react: [320, 620], attention: [6000, 10_000], fidget: [3500, 8000], chatty: 0.8, tempo: 0.88 },
  // Restless and curious: quick to notice, can't keep still.
  pierre: { react: [200, 380], attention: [3500, 6500], fidget: [2200, 5000], chatty: 0.7, tempo: 1.08 },
  // Shy: notices you quickly, looks away soon, then keeps sneaking glances.
  ivy: { react: [220, 420], attention: [2000, 3800], fidget: [3000, 6500], chatty: 0.55, tempo: 1 },
  // Warm and talkative: always has a word for whoever comes to the stall.
  cora: { react: [220, 420], attention: [5000, 9000], fidget: [3000, 6500], chatty: 0.8, tempo: 1 },
  // Brisk and a little gruff about business, but he likes a chat once the stall is quiet.
  hank: { react: [260, 480], attention: [3500, 6500], fidget: [3500, 7500], chatty: 0.6, tempo: 1.02 },
  // Quick to look up, easy with strangers.
  iris: { react: [200, 360], attention: [4000, 7500], fidget: [2800, 6000], chatty: 0.7, tempo: 1.05 },
  // Slow and weathered, says little: the harbour has taught him to wait.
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

// The Town Square's later arrivals (npc-townsfolk.ts) keep the same kind of day as everyone else here.
// and the square gets its week: church on day 0, market day on day 6.
/** A routine with the steps at the given stations left out: the chore is skipped, not moved. */
function without(routine: Routine, stations: readonly string[]): Routine {
  const keep = (steps: Routine["steps"]) => steps.filter((step) => !stations.includes(step.station));
  const weekly = routine.weekly && Object.fromEntries(Object.entries(routine.weekly).map(([day, steps]) => [day, keep(steps ?? [])]));
  return { ...routine, steps: keep(routine.steps), ...(weekly ? { weekly } : {}), ...(routine.rainy ? { rainy: keep(routine.rainy) } : {}) };
}

export interface FarmSchedule {
  stations: Record<string, Station>;
  routines: Record<string, Routine>;
}

const schedules = new Map<string, FarmSchedule>();

/**
 * Everyone's day on a farm whose Greenhouse stands at `site`, or with none built (null). Cached by site, since
 * a farm asks every frame.
 */
export function scheduleFor(site: GreenhouseSite | null): FarmSchedule {
  const key = site ? `${site.tx},${site.ty}` : "none";
  let kept = schedules.get(key);
  if (!kept) {
    const routines = site
      ? FOUNDING_ROUTINES
      : Object.fromEntries(Object.entries(FOUNDING_ROUTINES).map(([name, routine]) => [name, name === "ray" || name === "ivy" ? without(routine, GREENHOUSE_STATIONS) : routine]));
    const stations = site ? { ...FOUNDING_STATIONS, ...greenhouseStations(site) } : FOUNDING_STATIONS;
    // and the square gets its week: church on day 0, market day on day 6.
    kept = withTownWeek({ ...routines, ...TOWNSFOLK_ROUTINES }, { ...stations, ...TOWNSFOLK_STATIONS });
    schedules.set(key, kept);
  }
  return kept;
}

// The Town Square's later arrivals (npc-townsfolk.ts) keep the same kind of day as everyone else here.
// The default is a farm that has not built its Greenhouse yet.
const DEFAULT = scheduleFor(null);
export const NPC_STATIONS: Record<string, Station> = DEFAULT.stations;
export const NPC_ROUTINES: Record<string, Routine> = DEFAULT.routines;
export const NPC_TEMPERAMENTS: Record<string, Temperament> = { ...FOUNDING_TEMPERAMENTS, ...TOWNSFOLK_TEMPERAMENTS };
