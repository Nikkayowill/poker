import type {
  Arena,
  Barricade,
  DifficultyDefinition,
  DifficultyId,
  Door,
  EnemyDefinition,
  OperatorDefinition,
  PickupKind,
  Prop,
  PropArt,
  Rect,
  Room,
  Wall,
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
    moveSpeed: 165,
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
    moveSpeed: 100,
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
  { x: 470, y: 480 },
  { x: 1040, y: 890 },
  { x: 760, y: 960 },
  { x: 1330, y: 820 },
  { x: 1840, y: 880 },
  { x: 1460, y: 440 },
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
  tearSeconds: 2.4,
  /** Holding the button this long puts one board back: quick, so a window can be held while the crowd is at it. */
  fixSeconds: 0.35,
  /** How close the player has to be to the window to rebuild it, from the edge of the window. */
  reach: 56,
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

/** Off-screen arrows point at zombies this close, so nothing arrives from a direction the player was not warned about. */
export const SENSE = {
  range: 700,
  clearRange: 460,
  farStrength: 0.35,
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
 * The map: an abandoned farm at dusk (2300 x 1450). A fenced lot in open country, split by a cross fence into
 * the farmyard, where you start, and the back field behind a gate. Zombies come out of the country and crowd the
 * boarded gaps in the fence; the farmhouse and the barn each stand in the middle of their half, with wide lanes
 * round them to run a crowd around.
 *
 *        W1                        W4
 *   +----[==]---------+----------[==]----+
 *   |   farmhouse     |        barn       |
 *  W2 [               gate               ] W5
 *   |   workshop  bus |    tractor        |
 *   +----[==]---------+----------[==]----+
 *        W3                        W6
 */
const LOT = { left: 300, right: 2000, top: 200, bottom: 1250, mid: 1138 };

const ROOMS: Room[] = [
  { id: "farm", rect: { x: LOT.left + WALL, y: LOT.top + WALL, w: LOT.mid - LOT.left - WALL, h: LOT.bottom - LOT.top - 2 * WALL } },
  { id: "field", rect: { x: LOT.mid + WALL, y: LOT.top + WALL, w: LOT.right - WALL - LOT.mid - WALL, h: LOT.bottom - LOT.top - 2 * WALL } },
];

const GAP = 140;

/** The gaps in the fence, boarded up. */
const BARRICADES: Barricade[] = [
  { id: "w1", rect: { x: 560, y: LOT.top, w: GAP, h: WALL }, normal: { x: 0, y: -1 }, room: "farm", spawn: { x: 630, y: 90 } },
  { id: "w2", rect: { x: LOT.left, y: 580, w: WALL, h: GAP }, normal: { x: -1, y: 0 }, room: "farm", spawn: { x: 150, y: 650 } },
  { id: "w3", rect: { x: 560, y: LOT.bottom - WALL, w: GAP, h: WALL }, normal: { x: 0, y: 1 }, room: "farm", spawn: { x: 630, y: 1360 } },
  { id: "w4", rect: { x: 1450, y: LOT.top, w: GAP, h: WALL }, normal: { x: 0, y: -1 }, room: "field", spawn: { x: 1520, y: 90 } },
  { id: "w5", rect: { x: LOT.right - WALL, y: 580, w: WALL, h: GAP }, normal: { x: 1, y: 0 }, room: "field", spawn: { x: 2150, y: 650 } },
  { id: "w6", rect: { x: 1450, y: LOT.bottom - WALL, w: GAP, h: WALL }, normal: { x: 0, y: 1 }, room: "field", spawn: { x: 1520, y: 1360 } },
];

const DOORS: Door[] = [{ id: "d1", rect: { x: LOT.mid, y: 580, w: WALL, h: GAP }, cost: 750, opens: "field", label: "Open the back field" }];

/** How big each picture is drawn: StackAcres art is made for a 31 px farmer, and the people here are about 75. */
const BUILDING_SCALE = 1.7;

const PROPS: Prop[] = [];
const SOLIDS: Wall[] = [];

/** A building or vehicle: the picture, and a footprint along the bottom of it that blocks. */
function structure(art: PropArt, x: number, y: number, scale: number, footW: number, footH: number): void {
  PROPS.push({ art, x, y, scale });
  SOLIDS.push({ x: x - footW / 2, y: y - footH, w: footW, h: footH });
}

/** A tree or bush: the picture, and a round trunk or clump that blocks. */
function plant(art: PropArt, x: number, y: number, scale: number, radius: number): void {
  PROPS.push({ art, x, y, scale });
  SOLIDS.push({ x, y: y - radius, r: radius });
}

// The farmyard.
structure("farmhouse", 760, 700, BUILDING_SCALE, 290, 110);
structure("workshop", 470, 1110, 1.5, 230, 90);
structure("bus", 1000, 1000, 2.2, 190, 38);
structure("tractor-left", 430, 390, 2.2, 120, 34);
plant("well", 430, 700, 2, 22);
plant("pine", 370, 300, BUILDING_SCALE, 13);
plant("pine", 1085, 300, BUILDING_SCALE, 13);
plant("pine", 1090, 1170, BUILDING_SCALE, 13);
plant("tree", 930, 340, BUILDING_SCALE, 28);
plant("bush-a", 680, 920, 1.05, 25);
plant("bush-b", 580, 850, 1.05, 25);
plant("bush-c", 900, 1120, 1.05, 23);
// The back field.
structure("barn", 1560, 700, BUILDING_SCALE, 320, 100);
structure("tractor-right", 1800, 1040, 2.2, 120, 34);
structure("shed", 1250, 330, 2, 70, 28);
plant("pine", 1225, 1170, BUILDING_SCALE, 13);
plant("pine", 1925, 300, BUILDING_SCALE, 13);
plant("pine", 1900, 1170, BUILDING_SCALE, 13);
plant("tree", 1730, 340, BUILDING_SCALE, 28);
plant("bush-a", 1450, 960, 1.05, 25);
plant("bush-b", 1650, 1010, 1.05, 25);
plant("bush-c", 1370, 560, 1.05, 23);
// Trees along the edge of the world, behind where the zombies come in. They never get in anyone's way.
for (let x = 90; x < 2300; x += 150) {
  PROPS.push({ art: "pine", x: x + ((x * 7) % 40), y: 46, scale: BUILDING_SCALE });
  PROPS.push({ art: "pine", x: x + ((x * 11) % 40), y: 1440, scale: BUILDING_SCALE });
}

const BUYS: WallBuy[] = [
  { id: "b-pistol", weaponId: "pistol", pos: { x: 690, y: 746 }, face: { x: 690, y: 684 }, cost: 500, ammoCost: 250, room: "farm" },
  { id: "b-smg", weaponId: "smg", pos: { x: 470, y: 1152 }, face: { x: 470, y: 1096 }, cost: 1000, ammoCost: 500, room: "farm" },
  { id: "b-shotgun", weaponId: "shotgun", pos: { x: 1560, y: 742 }, face: { x: 1560, y: 686 }, cost: 1500, ammoCost: 750, room: "field" },
];

/** The fence round the lot with a gap for each window, and the cross fence with the gate's gap in it. */
const FENCES: Rect[] = [
  ...wallLine("h", LOT.top, LOT.left, LOT.right, [[560, 560 + GAP], [1450, 1450 + GAP]]),
  ...wallLine("h", LOT.bottom - WALL, LOT.left, LOT.right, [[560, 560 + GAP], [1450, 1450 + GAP]]),
  ...wallLine("v", LOT.left, LOT.top, LOT.bottom, [[580, 580 + GAP]]),
  ...wallLine("v", LOT.right - WALL, LOT.top, LOT.bottom, [[580, 580 + GAP]]),
  ...wallLine("v", LOT.mid, LOT.top + WALL, LOT.bottom - WALL, [[580, 580 + GAP]]),
];

const WALLS: Wall[] = [
  // The world's edge.
  { x: 0, y: 0, w: 2300, h: SHELL },
  { x: 0, y: 1450 - SHELL, w: 2300, h: SHELL },
  { x: 0, y: 0, w: SHELL, h: 1450 },
  { x: 2300 - SHELL, y: 0, w: SHELL, h: 1450 },
  ...FENCES,
  ...SOLIDS,
];

export const ARENA: Arena = {
  width: 2300,
  height: 1450,
  walls: WALLS,
  fences: FENCES,
  rooms: ROOMS,
  props: PROPS,
  // Where zombies come in, one point out in the country beyond every gap.
  spawns: BARRICADES.map((barricade) => barricade.spawn),
  barrels: BARREL_SPOTS,
  barricades: BARRICADES,
  doors: DOORS,
  buys: BUYS,
  startRoom: "farm",
  playerSpawn: { x: 520, y: 800 },
};
