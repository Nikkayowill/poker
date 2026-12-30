/**
 * Everything here is an assumption about how people play, not a game rule. Nothing was measured from real players.
 */
export const ASSUMPTIONS = {
  /** Active minutes to play one farm day. A farm day is 15 real minutes; sleeping from 6 PM skips some of it. */
  minutesPerFarmDay: 10,
  /** Seconds of attention per action, tap to result. */
  seconds: {
    sowBed: 1.5,
    waterBed: 1,
    harvestAll: 5,
    cast: 20,
    stalk: 30,
    paidOrder: 45,
    animalVisit: 6,
    townTrip: 60,
  },
  /** Supply Board orders filled on each visit. The game sets no limit. */
  supplyOrdersPerVisit: 1,
  /** Stone for sprinklers is gathered as it regrows while the player is there. Wood is not counted. */
  /** Fraction of the eight-by-eight ground a player plants, to stand in for paths, fences and walking. */
  layoutEfficiency: 0.75,
} as const;
