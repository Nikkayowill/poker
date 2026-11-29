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
  EasterEgg,
  Lamp,
  LoreLog,
  PackMachine,
  PerkDefinition,
  PerkId,
  PerkMachine,
  WallBuy,
  WeaponDefinition,
  WeaponLook,
} from "./types";

/**
 * All tuning lives here. The sim reads these tables and never names a weapon
 * or zombie, so a new one is a new row. The shape follows Call of Duty's round
 * based zombies (World at War, Black Ops): you start with a pistol and 500
 * points, zombies tear boards off the windows, you rebuild them, and points buy
 * guns off the wall and open new rooms.
 */

/** How an ordinary gun looks and sounds. */
export const PLAIN_LOOK: WeaponLook = { projectile: 0xffe066, flash: 0xfff1a8, shotRate: 1, shotVolume: 1, tint: null };

/** Chop Shop. */
export const PACK = {
  /** What the machine charges. */
  cost: 5000,
  /** What the player sees it called. */
  label: "Chop Shop",
};

/** The perks, at Call of Duty's prices. Health Boost doubles your health, Speed Reload halves every reload, Double Tap fires a third faster. */
export const PERKS: Record<PerkId, PerkDefinition> = {
  health: { id: "health", name: "Health Boost", cost: 2500, blurb: "Twice the health", color: 0xe84a5f, maxHealthMult: 2 },
  reload: { id: "reload", name: "Speed Reload", cost: 3000, blurb: "Reloads in half the time", color: 0x4ad6a7, reloadMult: 0.5 },
  tap: { id: "tap", name: "Double Tap", cost: 2000, blurb: "Fires a third faster", color: 0xf2b134, fireRateMult: 4 / 3 },
};

export const WEAPONS: Record<string, WeaponDefinition> = {
  pistol: {
    id: "pistol",
    name: "Pistol",
    damage: 60,
    fireRate: 4.5,
    range: 700,
    projectileSpeed: 900,
    magazineSize: 10,
    reserve: 100,
    reloadDuration: 1.4,
    spread: 0.04,
    automatic: false,
    pellets: 1,
    knockback: 5,
    stagger: 0,
    precision: 2.5,
    upgrade: {
      name: "Dead Eye",
      damageMult: 3,
      magazineMult: 1.6,
      reserveMult: 1.6,
      ammoCostMult: 2,
      look: { projectile: 0x7be8ff, flash: 0x9ff0ff, shotRate: 0.8, shotVolume: 1.2, tint: 0x9fe8ff },
    },
  },
  smg: {
    id: "smg",
    name: "SMG",
    damage: 34,
    fireRate: 10,
    range: 460,
    projectileSpeed: 850,
    magazineSize: 40,
    reserve: 240,
    reloadDuration: 2,
    spread: 0.1,
    automatic: true,
    pellets: 1,
    knockback: 3,
    stagger: 0,
    precision: 2.5,
    upgrade: {
      name: "Chatterbox",
      damageMult: 2.5,
      magazineMult: 1.5,
      reserveMult: 1.5,
      ammoCostMult: 2,
      look: { projectile: 0xff7bd5, flash: 0xffa6e6, shotRate: 0.85, shotVolume: 1.2, tint: 0xffb3ec },
    },
  },
  shotgun: {
    id: "shotgun",
    name: "Shotgun",
    damage: 45,
    fireRate: 1.2,
    range: 340,
    projectileSpeed: 800,
    magazineSize: 6,
    reserve: 54,
    reloadDuration: 2.4,
    spread: 0.4,
    automatic: false,
    pellets: 8,
    knockback: 6,
    stagger: 0.35,
    precision: 1.5,
    upgrade: {
      name: "Gravedigger",
      damageMult: 2.5,
      magazineMult: 1.5,
      reserveMult: 1.5,
      fireRateMult: 1.15,
      knockbackMult: 1.5,
      staggerMult: 1.4,
      ammoCostMult: 2,
      look: { projectile: 0xb583ff, flash: 0xcdaaff, shotRate: 0.75, shotVolume: 1.15, tint: 0xd2b8ff },
    },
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
 * Zombies. `health` is what one has in round 1 (100 for a walker); every round
 * after that multiplies it by `roundHealth`. Walkers are the crowd and runners are
 * the ones that sprint. `damage` is one swipe: three of a walker's take a player
 * down from full health, so a zombie in reach is a reason to move.
 */
export const ENEMIES: Record<string, EnemyDefinition> = {
  walker: {
    id: "walker",
    name: "Walker",
    health: 100,
    moveSpeed: 58,
    radius: 13,
    attackRange: 8,
    damage: 45,
    fireRate: 1,
    score: 60,
    dropChance: 0.035,
    armor: 1,
  },
  runner: {
    id: "runner",
    name: "Runner",
    health: 75,
    moveSpeed: 100,
    radius: 11,
    attackRange: 8,
    damage: 35,
    fireRate: 1.4,
    score: 70,
    dropChance: 0.035,
    armor: 1,
  },
  bloater: {
    id: "bloater",
    name: "Bloater",
    health: 135,
    moveSpeed: 52,
    radius: 16,
    attackRange: 9,
    damage: 50,
    fireRate: 0.9,
    score: 90,
    dropChance: 0.05,
    armor: 1,
    burst: { radius: 110, damage: 30 },
  },
  armored: {
    id: "armored",
    name: "Riot Zombie",
    health: 215,
    moveSpeed: 50,
    radius: 15,
    attackRange: 9,
    damage: 50,
    fireRate: 1,
    score: 130,
    dropChance: 0.1,
    armor: 0.5,
  },
  // The one at the end. Its health is its own and no round scales it. Through its armor, and before any
  // precision bonus, 16000 is about 250 Chatterbox hits (25 s of fire), 120 Dead Eye or 24 Gravedigger
  // blasts. Each upgraded gun carries more than that in ammo. Everything else about it is in `boss`.
  foreman: {
    id: "foreman",
    name: "The Foreman",
    health: 28000,
    moveSpeed: 64,
    radius: 24,
    attackRange: 14,
    damage: 60,
    fireRate: 0.8,
    score: 5000,
    dropChance: 0,
    armor: 0.75,
    boss: {
      title: "THE FOREMAN",
      blastShare: 0.08,
      roarEvery: 16,
      roarSeconds: 1.3,
      adds: 4,
      chargeEvery: 9,
      windup: 1,
      chargeSpeed: 300,
      chargeSeconds: 0.85,
      chargeDamage: 70,
      winded: 1.4,
      // Below two thirds of its health, then a third: faster, roars and charges more often, calls more, riot zombies from the second.
      rage: { at: [0.66, 0.33], speed: 1.18, cooldown: 0.72, adds: 2 },
    },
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
  /** Added to a zombie's `score` for a precision kill (60 becomes 100) and for a knife kill (60 becomes 130). */
  precisionBonus: 40,
  meleeBonus: 70,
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
  delay: 3.5,
  perSecond: 35,
};

/**
 * A precision hit is worth the weapon's `precision` multiplier. The sim has no head, so it counts two ways:
 * a shot whose line runs through the middle of a zombie (inside `core` of its radius), and any shot that
 * lands from up close (it travelled less than `closeRange` before it hit).
 */
export const PRECISION = {
  core: 0.5,
  closeRange: 46,
};

/**
 * The knife. It reaches only a few pixels beyond a zombie's own bite, closer than a precision shot, so using it
 * means standing in the fight. `reach` is the gap between the two bodies, `cone` how wide in front it swings.
 * Armor does not stop it.
 */
export const MELEE = {
  reach: 18,
  /** Half-angle of the swing, radians. */
  cone: 1.05,
  damage: 150,
  cooldown: 0.55,
  swingSeconds: 0.18,
  knockback: 12,
  stagger: 0.4,
};

/** Off-screen arrows point at zombies this close, so nothing arrives from a direction the player was not warned about. */
export const SENSE = {
  range: 700,
  clearRange: 460,
  farStrength: 0.35,
};

/**
 * Spread builds while the trigger is held. A burst starts dead accurate, reaches the
 * weapon's full spread after `shots` rounds, and ends once the trigger has rested `reset` seconds,
 * which is shorter than the gap between two taps on the pistol.
 */
export const SPREAD_BLOOM = {
  shots: 4,
  reset: 0.18,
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
 * The map: an abandoned farm at night (3300 x 1450). A fenced lot in open country, split by two cross fences
 * into the farmyard, where you start, the back field behind the first gate, and the pasture behind the second.
 * Zombies come out of the country and crowd the boarded gaps in the fence; each half has a building or two in
 * the middle with wide lanes round them to run a crowd around.
 *
 *        W1                W4                 W7
 *   +----[==]-------+----[==]--------+----[==]--------+
 *   |  farmhouse    |      barn      |   press house  |
 *  W2 [            gate1            gate2            ] W5
 *   |  workshop bus |    tractor     |     shed       |
 *   +----[==]-------+----[==]--------+----[==]--------+
 *        W3                W6                 W8
 */
const LOT = { left: 300, right: 3000, top: 200, bottom: 1250, mid: 1138, mid2: 2000, mid3: 2560 };
const WORLD = { width: 3300, height: 1450 };

const ROOMS: Room[] = [
  { id: "farm", rect: { x: LOT.left + WALL, y: LOT.top + WALL, w: LOT.mid - LOT.left - WALL, h: LOT.bottom - LOT.top - 2 * WALL } },
  { id: "field", rect: { x: LOT.mid + WALL, y: LOT.top + WALL, w: LOT.mid2 - LOT.mid - WALL, h: LOT.bottom - LOT.top - 2 * WALL } },
  { id: "pasture", rect: { x: LOT.mid2 + WALL, y: LOT.top + WALL, w: LOT.mid3 - LOT.mid2 - WALL, h: LOT.bottom - LOT.top - 2 * WALL } },
  // The Foreman's yard: the far east end of the lot, shut off by a third gate.
  { id: "lair", rect: { x: LOT.mid3 + WALL, y: LOT.top + WALL, w: LOT.right - WALL - LOT.mid3 - WALL, h: LOT.bottom - LOT.top - 2 * WALL } },
];

const GAP = 140;

/** The gaps in the fence, boarded up. */
const BARRICADES: Barricade[] = [
  { id: "w1", rect: { x: 560, y: LOT.top, w: GAP, h: WALL }, normal: { x: 0, y: -1 }, room: "farm", spawn: { x: 630, y: 90 } },
  { id: "w2", rect: { x: LOT.left, y: 580, w: WALL, h: GAP }, normal: { x: -1, y: 0 }, room: "farm", spawn: { x: 150, y: 650 } },
  { id: "w3", rect: { x: 560, y: LOT.bottom - WALL, w: GAP, h: WALL }, normal: { x: 0, y: 1 }, room: "farm", spawn: { x: 630, y: 1360 } },
  { id: "w4", rect: { x: 1450, y: LOT.top, w: GAP, h: WALL }, normal: { x: 0, y: -1 }, room: "field", spawn: { x: 1520, y: 90 } },
  { id: "w5", rect: { x: LOT.right - WALL, y: 580, w: WALL, h: GAP }, normal: { x: 1, y: 0 }, room: "lair", spawn: { x: 3150, y: 650 } },
  { id: "w6", rect: { x: 1450, y: LOT.bottom - WALL, w: GAP, h: WALL }, normal: { x: 0, y: 1 }, room: "field", spawn: { x: 1520, y: 1360 } },
  { id: "w7", rect: { x: 2400, y: LOT.top, w: GAP, h: WALL }, normal: { x: 0, y: -1 }, room: "pasture", spawn: { x: 2470, y: 90 } },
  { id: "w8", rect: { x: 2400, y: LOT.bottom - WALL, w: GAP, h: WALL }, normal: { x: 0, y: 1 }, room: "pasture", spawn: { x: 2470, y: 1360 } },
  { id: "w9", rect: { x: 2150, y: LOT.top, w: GAP, h: WALL }, normal: { x: 0, y: -1 }, room: "pasture", spawn: { x: 2220, y: 90 } },
];

const DOORS: Door[] = [
  { id: "d1", rect: { x: LOT.mid, y: 580, w: WALL, h: GAP }, cost: 750, opens: "field", label: "Open the back field" },
  { id: "d2", rect: { x: LOT.mid2, y: 580, w: WALL, h: GAP }, cost: 1250, opens: "pasture", label: "Open the pasture" },
  // The dear one: nothing in the yard is worth the price until the Foreman is in it, and then it is the only way to him.
  { id: "d3", rect: { x: LOT.mid3, y: 580, w: WALL, h: GAP }, cost: 4000, opens: "lair", label: "Open the Foreman's yard" },
];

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

// The machines Dr. Marsh built, standing where the player buys from them: workbenches and grinders, and the
// stove that is the generator. Big enough to show above the price plate that hangs on each. Each stands 24 in front of the spot the player uses it from, so its footprint
// never blocks the button.
structure("machine-bench", 556, 1128, 1.7, 110, 18);
structure("machine-grinder", 850, 722, 1.8, 100, 18);
structure("machine-grinder", 1450, 718, 1.8, 100, 18);
structure("machine-bench", 1670, 718, 2.2, 150, 20);
structure("machine-stove", 1850, 312, 1.2, 36, 16);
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
// The pasture: the old press house and what the farm left out here. The lair beyond the third gate has the shed and the Foreman.
// Pulled back from the third gate, so the way through it stays wide enough for the Foreman.
structure("workshop", 2330, 700, 1.7, 260, 100);
structure("shed", 2800, 330, 2, 70, 28);
structure("tractor-left", 2230, 1010, 2.2, 120, 34);
structure("tractor-right", 2700, 1060, 2.2, 120, 34);
plant("well", 2280, 460, 2, 22);
plant("pine", 2070, 300, BUILDING_SCALE, 13);
plant("pine", 2930, 300, BUILDING_SCALE, 13);
plant("pine", 2070, 1170, BUILDING_SCALE, 13);
plant("pine", 2930, 1170, BUILDING_SCALE, 13);
plant("tree", 2480, 340, BUILDING_SCALE, 28);
plant("tree", 2650, 1000, BUILDING_SCALE, 28);
plant("bush-a", 2200, 780, 1.05, 25);
plant("bush-b", 2860, 820, 1.05, 25);
plant("bush-c", 2480, 1150, 1.05, 23);
// Stumps left about, in every part of the lot.
plant("stump", 640, 560, 1.4, 14);
plant("stump", 820, 1080, 1.4, 14);
plant("stump", 1320, 900, 1.4, 14);
plant("stump", 1760, 560, 1.4, 14);
plant("stump", 2380, 940, 1.4, 14);
plant("stump", 2780, 560, 1.4, 14);
// Trees along the edge of the world, behind where the zombies come in. They never get in anyone's way.
for (let x = 90; x < WORLD.width; x += 150) {
  PROPS.push({ art: "pine", x: x + ((x * 7) % 40), y: 46, scale: BUILDING_SCALE });
  PROPS.push({ art: "pine", x: x + ((x * 11) % 40), y: 1440, scale: BUILDING_SCALE });
}

/**
 * The machines have no power until the generator is run: Health Boost on the workshop and Speed Reload on the
 * farmhouse, Double Tap on the barn's west end, and the upgrade machine beside it. The generator wants all three
 * fuses, so the hunt comes first and the machines come after it.
 */
const PERK_MACHINES: PerkMachine[] = [
  { id: "perk-health", perk: "health", pos: { x: 556, y: 1152 }, face: { x: 556, y: 1096 }, room: "farm" },
  { id: "perk-reload", perk: "reload", pos: { x: 850, y: 746 }, face: { x: 850, y: 686 }, room: "farm" },
  { id: "perk-tap", perk: "tap", pos: { x: 1450, y: 742 }, face: { x: 1450, y: 686 }, room: "field" },
];

/** The upgrade machine hangs on the barn's east end, in the back field: it takes a gate, and the points that go with it, to get there. */
const PACKS: PackMachine[] = [{ id: "pap", pos: { x: 1670, y: 742 }, face: { x: 1670, y: 686 }, cost: PACK.cost, room: "field" }];

/**
 * The story, found in pieces. A feed co-op took a free additive from a company, the animals went wrong first, the
 * company's own doctor built the machines that harden steel with the same compound, and he hid the fuses that run
 * them so nobody could start the generator alone.
 */
const LOGS: LoreLog[] = [
  {
    id: "memo",
    title: "Co-op memo",
    text: "To all members. Calloway Biotech will supply the co-op with Compound 9 feed additive, free of charge, for one season. Early trials show forty percent more yield and no downside. Three farms have signed. Pick up your first drums at the loading dock on Monday.",
    pos: { x: 770, y: 772 },
    room: "farm",
  },
  {
    id: "vet",
    title: "Vet's note",
    text: "Called out to the Tanner place again. The herd stands in the corner and will not eat. One cow bit my hand when I reached for her and would not let go. Calloway says it is nerves. I think it is the feed. I am keeping the hand wrapped and my mouth shut.",
    pos: { x: 430, y: 440 },
    room: "farm",
  },
  {
    id: "journal",
    title: "Dr. Marsh's journal",
    text: "Day 31. The additive was never for animals. It tells tissue to keep working after it should stop. The grain, the water, the animals, and now the people who ate the bread. I cannot stop what is already in the ground, so I built three presses in the barn. The same compound makes steel remember what it was. Guns, tools, anything.",
    pos: { x: 2330, y: 790 },
    room: "pasture",
  },
  {
    id: "radio",
    title: "Radio log",
    text: "County dispatch, last transmission. Quarantine at dusk, roads closed both ways. The plant is shutting the grid down at midnight. Anyone left in the valley, the presses run off the co-op generator in the field, and it will not start without its fuses. Do not drink from the well. Do not wait for us.",
    pos: { x: 1560, y: 830 },
    room: "field",
  },
  {
    id: "page",
    title: "The last page",
    text: "I split the fuses up so no one could start the generator alone, and so no one who was already turned could. There are three: one on the tractor in the farmyard, one beside the bus, one on the tractor out in the pasture. Put them all in the box behind the barn and it will hold the line for a minute while the whole system runs hot. When it is over the presses will give you what they gave us. Good luck.",
    pos: { x: 1185, y: 420 },
    room: "field",
  },
];

/** The fuse hunt, and the generator it feeds. */
const EGG: EasterEgg = {
  fuses: [
    // Each one sits against a prop the page names: the farmyard tractor, the bus, the pasture tractor.
    { id: "fuse-1", pos: { x: 430, y: 332 }, room: "farm" },
    { id: "fuse-2", pos: { x: 1000, y: 1120 }, room: "farm" },
    { id: "fuse-3", pos: { x: 2230, y: 1065 }, room: "pasture" },
  ],
  // The sign hangs on the stove's cooktop, so the fire door below it stays in view.
  generator: { pos: { x: 1850, y: 336 }, face: { x: 1850, y: 232 }, room: "field" },
  // He waits in the yard at the far end of the lot, behind the third gate.
  boss: { enemy: "foreman", spawn: { x: 2800, y: 720 }, room: "lair" },
  // The bus in the farmyard, where the story started.
  exit: { pos: { x: 1000, y: 1032 }, face: { x: 1000, y: 1054 }, room: "farm" },
};

/** The generator's lockdown: for `seconds` the dead come in extra, one every `every` seconds, on top of the round. */
export const LOCKDOWN = {
  seconds: 60,
  every: 0.9,
  /** How many more than the usual limit may be alive at once while it lasts. */
  extraAlive: 8,
  /** Who comes: mostly walkers, a good share of runners, a few riot zombies. */
  crowd: ["walker", "walker", "walker", "runner", "runner", "armored"],
  /** What holding out earns: every carried gun upgraded and refilled, and these points. */
  reward: { points: 1000 },
};

/** The boss fight that follows the lockdown. */
export const BOSS = {
  /** Seconds between the lockdown ending and the Foreman showing in his yard: time to breathe and to read the screen. */
  riseDelay: 4,
  /** How far from the boss the walkers it roars up appear. */
  addsRing: 90,
  /** It will not start a charge from closer than this: a run needs room, and up close it bites. */
  chargeMinRange: 140,
  /** How far past touching a charge still counts as a hit. */
  chargeReach: 6,
  /** The Max Ammo it leaves where it falls, so the walk to the bus is not on an empty gun. */
  dropsMaxAmmo: true,
};

/** The few lights still on: porches, doorways, the sheds. Everything else is dark. */
const LAMPS: Lamp[] = [
  { x: 690, y: 760, r: 210 },
  { x: 480, y: 1150, r: 170, flicker: true },
  { x: 1560, y: 750, r: 230 },
  { x: 1250, y: 380, r: 120, flicker: true },
  { x: 2330, y: 750, r: 200, flicker: true },
  { x: 2800, y: 380, r: 130 },
  { x: LOT.mid + WALL / 2, y: 650, r: 95 },
  { x: LOT.mid2 + WALL / 2, y: 650, r: 95 },
  { x: LOT.mid3 + WALL / 2, y: 650, r: 95 },
  // The yard's one light, on the far side of the gate.
  { x: 2780, y: 940, r: 240, flicker: true },
];

const BUYS: WallBuy[] = [
  { id: "b-pistol", weaponId: "pistol", pos: { x: 690, y: 746 }, face: { x: 690, y: 684 }, cost: 500, ammoCost: 250, room: "farm" },
  { id: "b-smg", weaponId: "smg", pos: { x: 470, y: 1152 }, face: { x: 470, y: 1096 }, cost: 1000, ammoCost: 500, room: "farm" },
  { id: "b-shotgun", weaponId: "shotgun", pos: { x: 1560, y: 742 }, face: { x: 1560, y: 686 }, cost: 1500, ammoCost: 750, room: "field" },
];

/** The fence round the lot with a gap for each window, and the cross fence with the gate's gap in it. */
const FENCES: Rect[] = [
  ...wallLine("h", LOT.top, LOT.left, LOT.right, [[560, 560 + GAP], [1450, 1450 + GAP], [2150, 2150 + GAP], [2400, 2400 + GAP]]),
  ...wallLine("h", LOT.bottom - WALL, LOT.left, LOT.right, [[560, 560 + GAP], [1450, 1450 + GAP], [2400, 2400 + GAP]]),
  ...wallLine("v", LOT.left, LOT.top, LOT.bottom, [[580, 580 + GAP]]),
  ...wallLine("v", LOT.right - WALL, LOT.top, LOT.bottom, [[580, 580 + GAP]]),
  ...wallLine("v", LOT.mid, LOT.top + WALL, LOT.bottom - WALL, [[580, 580 + GAP]]),
  ...wallLine("v", LOT.mid2, LOT.top + WALL, LOT.bottom - WALL, [[580, 580 + GAP]]),
  ...wallLine("v", LOT.mid3, LOT.top + WALL, LOT.bottom - WALL, [[580, 580 + GAP]]),
];

const WALLS: Wall[] = [
  // The world's edge.
  { x: 0, y: 0, w: WORLD.width, h: SHELL },
  { x: 0, y: WORLD.height - SHELL, w: WORLD.width, h: SHELL },
  { x: 0, y: 0, w: SHELL, h: WORLD.height },
  { x: WORLD.width - SHELL, y: 0, w: SHELL, h: WORLD.height },
  ...FENCES,
  ...SOLIDS,
];

export const ARENA: Arena = {
  width: WORLD.width,
  height: WORLD.height,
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
  packs: PACKS,
  perks: PERK_MACHINES,
  logs: LOGS,
  egg: EGG,
  lamps: LAMPS,
  startRoom: "farm",
  playerSpawn: { x: 520, y: 800 },
};
