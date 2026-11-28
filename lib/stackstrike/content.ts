import type {
  Arena,
  Barricade,
  DifficultyDefinition,
  DifficultyId,
  Door,
  EnemyDefinition,
  Light,
  OperatorDefinition,
  PickupKind,
  Rect,
  Room,
  WallBuy,
  WeaponDefinition,
} from "./types";

/**
 * All tuning lives here. The sim reads these tables and never names a weapon
 * or zombie, so a new one is a new row. The shape follows Call of Duty's round
 * based zombies (World at War, Black Ops): you start with a pistol and 500
 * points, zombies tear boards off the windows, you rebuild them, and points buy
 * guns off the wall and open new rooms.
 */

export const WEAPONS: Record<string, WeaponDefinition> = {
  pistol: {
    id: "pistol",
    name: "Pistol",
    damage: 50,
    fireRate: 4.5,
    range: 700,
    projectileSpeed: 900,
    magazineSize: 8,
    reserve: 80,
    reloadDuration: 1.4,
    spread: 0.04,
    pellets: 1,
  },
  smg: {
    id: "smg",
    name: "SMG",
    damage: 32,
    fireRate: 10,
    range: 460,
    projectileSpeed: 850,
    magazineSize: 30,
    reserve: 120,
    reloadDuration: 2,
    spread: 0.1,
    pellets: 1,
  },
  shotgun: {
    id: "shotgun",
    name: "Shotgun",
    damage: 40,
    fireRate: 1.2,
    range: 340,
    projectileSpeed: 800,
    magazineSize: 6,
    reserve: 54,
    reloadDuration: 2.4,
    spread: 0.4,
    pellets: 8,
  },
};

export const OPERATORS: Record<string, OperatorDefinition> = {
  vanguard: {
    id: "vanguard",
    name: "Vanguard",
    maxHealth: 100,
    moveSpeed: 135,
    radius: 14,
    startingWeapons: ["pistol"],
  },
};

/**
 * Zombies. `health` is what one has in round 1 (150, as in Call of Duty); every
 * round after that multiplies it by `roundHealth`. Walkers are the crowd and
 * runners are the ones that sprint.
 */
export const ENEMIES: Record<string, EnemyDefinition> = {
  walker: {
    id: "walker",
    name: "Walker",
    health: 150,
    moveSpeed: 58,
    radius: 13,
    attackRange: 8,
    damage: 12,
    fireRate: 1,
    score: 60,
    dropChance: 0.035,
    armor: 1,
  },
  runner: {
    id: "runner",
    name: "Runner",
    health: 110,
    moveSpeed: 112,
    radius: 11,
    attackRange: 8,
    damage: 10,
    fireRate: 1.4,
    score: 70,
    dropChance: 0.035,
    armor: 1,
  },
  bloater: {
    id: "bloater",
    name: "Bloater",
    health: 200,
    moveSpeed: 52,
    radius: 16,
    attackRange: 9,
    damage: 14,
    fireRate: 0.9,
    score: 90,
    dropChance: 0.05,
    armor: 1,
    burst: { radius: 110, damage: 30 },
  },
  armored: {
    id: "armored",
    name: "Riot Zombie",
    health: 320,
    moveSpeed: 50,
    radius: 15,
    attackRange: 9,
    damage: 18,
    fireRate: 1,
    score: 130,
    dropChance: 0.1,
    armor: 0.5,
  },
};

/** Explosive barrels: one stray shot sets one off, and the blast sets off any barrel next to it. */
export const BARRELS = {
  radius: 14,
  health: 30,
  blastRadius: 170,
  /** Damage to a zombie at the centre, falling to half at the edge. */
  zombieDamage: 320,
  /** Damage to the player at the centre, falling off to nothing at the edge. Never less than the floor inside the blast. */
  playerDamage: 35,
  playerFloor: 6,
};
const BARREL_SPOTS = [
  { x: 380, y: 670 },
  { x: 700, y: 330 },
  { x: 980, y: 470 },
  { x: 1230, y: 340 },
  { x: 1220, y: 660 },
  { x: 740, y: 680 },
];

export const DIFFICULTIES: Record<DifficultyId, DifficultyDefinition> = {
  easy: { id: "easy", label: "Easy", blurb: "Smaller crowds, slower and softer hitting.", horde: 0.8, speed: 0.92, damage: 0.8 },
  normal: { id: "normal", label: "Normal", blurb: "The full horde.", horde: 1, speed: 1, damage: 1 },
  hard: { id: "hard", label: "Hard", blurb: "A bigger crowd that is quicker and hits hard.", horde: 1.25, speed: 1.08, damage: 1.25 },
};

export const DEFAULT_DIFFICULTY: DifficultyId = "normal";

/** How the rounds come. */
export const HORDE = {
  /** Quiet before the first round, and between rounds. */
  startDelay: 5,
  breakSeconds: 8,
  /** Never more than this many zombies alive at once. */
  maxAlive: 24,
  /** Seconds between zombies coming into the yard: it starts at `start` and shrinks by `factor` every round, down to `min`. */
  spawnDelay: { start: 1.8, factor: 0.95, min: 0.45 },
  /** Every this many rounds is a hound round: a pack that sprints, and the last one down drops Max Ammo. */
  houndEvery: 5,
};

/** Points, as in Call of Duty: a hit that does not kill is worth 10, and the killing shot pays the zombie's `score`. */
export const POINTS = {
  start: 500,
  hit: 10,
  /** For every board put back on a window. */
  board: 10,
};

/** Windows. */
export const BARRICADE = {
  boards: 6,
  /** A zombie takes a board off this often while it is tearing at the window. */
  tearSeconds: 2.2,
  /** Holding the button this long puts one board back. */
  fixSeconds: 0.8,
  /** How close the player has to be to the window to rebuild it, from the edge of the window. */
  reach: 34,
};

/** Spending. */
export const SHOP = {
  /** How close the player stands to a wall gun or a door. */
  reach: 64,
  /** Guns carried at once. Buying a third swaps the one in hand. */
  maxGuns: 2,
};

/** Power-ups a zombie can drop. They sit for `life` seconds (and blink at the end), so you have to go and get them. */
export const PICKUPS = {
  life: 30,
  radius: 24,
  /** What a drop turns out to be. */
  weights: { instakill: 0.22, nuke: 0.2, double: 0.22, maxammo: 0.22, carpenter: 0.14 } satisfies Record<PickupKind, number>,
  /** No more than this many drop in one round. */
  maxPerWave: 4,
  instaSeconds: 30,
  doubleSeconds: 30,
  /** Flat points: a nuke is worth this, and so is a carpenter. */
  nukeBonus: 400,
  carpenterBonus: 200,
};

/** Health: out of reach of a zombie for this long, it comes back, fast. */
export const REGEN = {
  delay: 4.5,
  perSecond: 24,
};

/**
 * How far away the player can make out a zombie, through walls. Inside
 * `clearRange` they are drawn in full; out to `range` they fade to `farStrength`.
 */
export const SENSE = {
  range: 700,
  clearRange: 460,
  farStrength: 0.35,
};

/** The soft pool of light the player carries, so the ground right around them stays readable. */
export const PLAYER_GLOW = {
  radius: 230,
};

/**
 * Aim assist for a thumb on a glass screen. A zombie that is nearly in the
 * sights pulls the aim the rest of the way, more the closer to dead on.
 */
export const AIM_ASSIST = {
  /** Never wider than this either side of the zombie, in radians. */
  maxCone: 0.2,
  /** Added to the zombie's radius when working out how wide it looks. */
  slack: 6,
  /** Share of the gap to the zombie that is closed when dead on. */
  pull: 0.65,
};

const WALL = 24;
const SHELL = 32;

/** One straight wall from `from` to `to`, with doorways left open. A gap is [start, end] along the wall. */
function wallLine(axis: "h" | "v", fixed: number, from: number, to: number, gaps: [number, number][]): Rect[] {
  const walls: Rect[] = [];
  let cursor = from;
  for (const [start, end] of [...gaps].sort((a, b) => a[0] - b[0])) {
    if (start > cursor) walls.push(axis === "h" ? { x: cursor, y: fixed, w: start - cursor, h: WALL } : { x: fixed, y: cursor, w: WALL, h: start - cursor });
    cursor = end;
  }
  if (to > cursor) walls.push(axis === "h" ? { x: cursor, y: fixed, w: to - cursor, h: WALL } : { x: fixed, y: cursor, w: WALL, h: to - cursor });
  return walls;
}

/**
 * The map, a floor plan (x across, y down, 1600 x 1000). One building in a
 * yard. Zombies come into the yard and crowd the boarded windows; the west room
 * is where you start, and the door in the middle opens the east room.
 *
 *        W1                    W4
 *   +----[==]-------------+--[==]-----+
 *   |                     |           |
 *  W2 [                door           ] W5
 *   |   west room      (750)  east    |
 *   |                     |   room    |
 *   +----[==]-------------+--[==]-----+
 *        W3                    W6
 */
const ROOMS: Room[] = [
  { id: "west", rect: { x: 284, y: 244, w: 516, h: 512 } },
  { id: "east", rect: { x: 824, y: 244, w: 492, h: 512 } },
];

const COVER: Rect[] = [
  // West room: a crate, a pillar between the start and the door, and a bench.
  { x: 340, y: 330, w: 70, h: 60 },
  { x: 650, y: 420, w: 26, h: 110 },
  { x: 560, y: 600, w: 100, h: 26 },
  // East room.
  { x: 900, y: 330, w: 100, h: 26 },
  { x: 1140, y: 430, w: 26, h: 120 },
  { x: 900, y: 610, w: 90, h: 50 },
];

const WINDOW_GAP = 100;

/** The windows: a gap in the outer wall of each room, boarded up. */
const BARRICADES: Barricade[] = [
  { id: "w1", rect: { x: 420, y: 220, w: WINDOW_GAP, h: WALL }, normal: { x: 0, y: -1 }, room: "west", spawn: { x: 470, y: 110 } },
  { id: "w2", rect: { x: 260, y: 450, w: WALL, h: WINDOW_GAP }, normal: { x: -1, y: 0 }, room: "west", spawn: { x: 140, y: 500 } },
  { id: "w3", rect: { x: 420, y: 756, w: WINDOW_GAP, h: WALL }, normal: { x: 0, y: 1 }, room: "west", spawn: { x: 470, y: 890 } },
  { id: "w4", rect: { x: 1000, y: 220, w: WINDOW_GAP, h: WALL }, normal: { x: 0, y: -1 }, room: "east", spawn: { x: 1050, y: 110 } },
  { id: "w5", rect: { x: 1316, y: 450, w: WALL, h: WINDOW_GAP }, normal: { x: 1, y: 0 }, room: "east", spawn: { x: 1460, y: 500 } },
  { id: "w6", rect: { x: 1000, y: 756, w: WINDOW_GAP, h: WALL }, normal: { x: 0, y: 1 }, room: "east", spawn: { x: 1050, y: 890 } },
];

const DOORS: Door[] = [{ id: "d1", rect: { x: 800, y: 450, w: WALL, h: WINDOW_GAP }, cost: 750, opens: "east", label: "Open the east room" }];

const BUYS: WallBuy[] = [
  { id: "b-pistol", weaponId: "pistol", pos: { x: 650, y: 282 }, face: { x: 650, y: 252 }, cost: 500, ammoCost: 250, room: "west" },
  { id: "b-smg", weaponId: "smg", pos: { x: 318, y: 650 }, face: { x: 288, y: 650 }, cost: 1000, ammoCost: 500, room: "west" },
  { id: "b-shotgun", weaponId: "shotgun", pos: { x: 1282, y: 660 }, face: { x: 1312, y: 660 }, cost: 1500, ammoCost: 750, room: "east" },
];

const WALLS: Rect[] = [
  // The world's edge.
  { x: 0, y: 0, w: 1600, h: SHELL },
  { x: 0, y: 1000 - SHELL, w: 1600, h: SHELL },
  { x: 0, y: 0, w: SHELL, h: 1000 },
  { x: 1600 - SHELL, y: 0, w: SHELL, h: 1000 },
  // The building's outer wall, with a gap for each window.
  ...wallLine("h", 220, 260, 1340, [[420, 520], [1000, 1100]]),
  ...wallLine("h", 756, 260, 1340, [[420, 520], [1000, 1100]]),
  ...wallLine("v", 260, 220, 780, [[450, 550]]),
  ...wallLine("v", 1316, 220, 780, [[450, 550]]),
  // The wall between the two rooms, with the door's gap in it.
  ...wallLine("v", 800, 244, 756, [[450, 550]]),
  ...COVER,
];

/** One lamp or two per room, set so each pool leaves the corners dark. */
const LIGHTS: Light[] = [
  { pos: { x: 440, y: 400 }, radius: 230, tone: "warm" },
  { pos: { x: 660, y: 650 }, radius: 200, tone: "warm" },
  { pos: { x: 1060, y: 420 }, radius: 230, tone: "cool" },
  { pos: { x: 1210, y: 640 }, radius: 200, tone: "blue" },
];

export const ARENA: Arena = {
  width: 1600,
  height: 1000,
  walls: WALLS,
  rooms: ROOMS,
  lights: LIGHTS,
  ambient: 0.1,
  // Where zombies come into the yard, one point outside every window.
  spawns: BARRICADES.map((barricade) => barricade.spawn),
  barrels: BARREL_SPOTS,
  barricades: BARRICADES,
  doors: DOORS,
  buys: BUYS,
  startRoom: "west",
  playerSpawn: { x: 520, y: 500 },
};
