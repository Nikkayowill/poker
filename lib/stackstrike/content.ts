import type {
  Arena,
  Barricade,
  Door,
  EnemyDefinition,
  OperatorDefinition,
  PickupKind,
  Prop,
  PropArt,
  Rect,
  Room,
  SecretRoom,
  Wall,
  EasterEgg,
  Lamp,
  LoreLog,
  PackMachine,
  PerkDefinition,
  PerkId,
  PerkMachine,
  GrenadeBuy,
  WallBuy,
  WeaponDefinition,
  WeaponLook,
  WeaponUpgrade,
} from "./types";
import { poly } from "./geometry";
import { MAP_BLOCKS, MAP_DECOR, MAP_DOORS, MAP_DRESSING, MAP_FENCES, MAP_FLAT, MAP_HEIGHT, MAP_PLANTS, MAP_POLYS, MAP_ROOMS, MAP_STRUCTURES, MAP_WATER, MAP_WIDTH, MAP_WINDOWS } from "./arena-map";

/** All tuning lives here. The sim reads these tables and never names a weapon or zombie, so a new one is a new row. */

export const PLAIN_LOOK: WeaponLook = { projectile: 0xffe066, flash: 0xfff1a8, shotRate: 1, shotVolume: 1, tint: null };

export const PACK = {
  cost: 5000,
  label: "Chop Shop",
};

export const BOX = {
  cost: 950,
  spinSeconds: 2.6,
  offerSeconds: 10,
  guns: ["boomstick", "laserbeamer", "mrfreeze", "flamethrower", "m4"],
};

export const BURN = { perSecond: 30 };

export const PERKS: Record<PerkId, PerkDefinition> = {
  health: { id: "health", name: "Health Boost", cost: 2500, blurb: "Twice the health", color: 0xe84a5f, maxHealthMult: 2, earlyCost: 15000 },
  reload: { id: "reload", name: "Speed Reload", cost: 3000, blurb: "Reloads in half the time", color: 0x4ad6a7, reloadMult: 0.5 },
  tap: { id: "tap", name: "Double Tap", cost: 2000, blurb: "Fires a third faster", color: 0xf2b134, fireRateMult: 4 / 3 },
  mule: { id: "mule", name: "Mule Kick", cost: 4000, blurb: "Carry a third gun", color: 0xb583ff, extraGuns: 1 },
};

const TOP_GRADE: WeaponUpgrade = { name: "Top Grade", damageMult: 1, magazineMult: 1, reserveMult: 1, ammoCostMult: 1, look: PLAIN_LOOK };

/** The hold pose and the HUD bar read the same number as the reload time. */
const LASER_COOL = 2.5;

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
  boomstick: {
    id: "boomstick",
    special: true,
    name: "Boom Stick",
    damage: 260,
    fireRate: 1.1,
    range: 520,
    projectileSpeed: 420,
    magazineSize: 2,
    reserve: 14,
    reloadDuration: 2.6,
    spread: 0.04,
    automatic: false,
    pellets: 3,
    knockback: 40,
    stagger: 1.4,
    precision: 1.2,
    trait: { pierce: 99, fan: 0.62, shape: "wave" },
    look: { projectile: 0xfff0a0, flash: 0xffe9a0, shotRate: 0.55, shotVolume: 1.5, tint: null },
    upgrade: { ...TOP_GRADE, look: { projectile: 0xfff0a0, flash: 0xffe9a0, shotRate: 0.55, shotVolume: 1.5, tint: null } },
  },
  laserbeamer: {
    id: "laserbeamer",
    special: true,
    name: "Laserbeamer",
    damage: 30,
    fireRate: 30,
    range: 560,
    projectileSpeed: 2600,
    magazineSize: 150,
    reserve: 0,
    reloadDuration: LASER_COOL,
    spread: 0.01,
    automatic: true,
    pellets: 1,
    knockback: 0,
    stagger: 0.1,
    precision: 1.5,
    trait: { pierce: 99, shape: "beam", cooldown: { lock: LASER_COOL, regen: 30 }, stream: { gap: 0.1 } },
    look: { projectile: 0xff8a1e, flash: 0xffd9a0, shotRate: 1.6, shotVolume: 0.7, tint: null },
    upgrade: { ...TOP_GRADE, look: { projectile: 0xff8a1e, flash: 0xffd9a0, shotRate: 1.6, shotVolume: 0.7, tint: null } },
  },
  mrfreeze: {
    id: "mrfreeze",
    special: true,
    name: "Mr. Freeze",
    damage: 28,
    fireRate: 8,
    range: 320,
    projectileSpeed: 520,
    magazineSize: 40,
    reserve: 200,
    reloadDuration: 2.2,
    spread: 0.1,
    automatic: true,
    pellets: 1,
    knockback: 0,
    stagger: 0,
    precision: 1.5,
    trait: { freeze: 2.5, shape: "ice", stream: { gap: 0.1 }, tank: true },
    look: { projectile: 0x9fe8ff, flash: 0xd6f6ff, shotRate: 1.1, shotVolume: 0.9, tint: null },
    upgrade: { ...TOP_GRADE, look: { projectile: 0x9fe8ff, flash: 0xd6f6ff, shotRate: 1.1, shotVolume: 0.9, tint: null } },
  },
  flamethrower: {
    id: "flamethrower",
    special: true,
    name: "Flamethrower",
    damage: 14,
    fireRate: 28,
    range: 180,
    projectileSpeed: 330,
    magazineSize: 100,
    reserve: 500,
    reloadDuration: 2.2,
    spread: 0.34,
    automatic: true,
    pellets: 1,
    knockback: 0.3,
    stagger: 0,
    precision: 1,
    trait: { pierce: 99, burn: 4, shape: "flame", stream: { gap: 0.12 }, tank: true },
    look: { projectile: 0xff9a2a, flash: 0xffc060, shotRate: 1.4, shotVolume: 0.6, tint: null },
    upgrade: { ...TOP_GRADE, look: { projectile: 0xff9a2a, flash: 0xffc060, shotRate: 1.4, shotVolume: 0.6, tint: null } },
  },
  m4: {
    id: "m4",
    special: true,
    name: "M4 Top Grade",
    damage: 85,
    fireRate: 13,
    range: 640,
    projectileSpeed: 1400,
    magazineSize: 40,
    reserve: 320,
    reloadDuration: 1.8,
    spread: 0.02,
    automatic: true,
    pellets: 1,
    knockback: 4,
    stagger: 0.1,
    precision: 3,
    trait: { pierce: 1, lockOn: 0.2, shape: "bolt" },
    look: { projectile: 0xc9f4ff, flash: 0xe6fbff, shotRate: 1, shotVolume: 1, tint: null },
    upgrade: { ...TOP_GRADE, look: { projectile: 0xc9f4ff, flash: 0xe6fbff, shotRate: 1, shotVolume: 1, tint: null } },
  },
};

export const STORE_WEAPONS: WeaponDefinition[] = Object.values(WEAPONS).filter((gun) => !gun.special);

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

/** `health` is for round 1; every later round multiplies it by `roundHealth`. */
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
    score: 40,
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
    biteWindup: 0.22,
    score: 45,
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
    biteWindup: 0.36,
    score: 60,
    dropChance: 0.05,
    armor: 1,
    burst: { radius: 110, damage: 30 },
  },
  spitter: {
    id: "spitter",
    name: "Spitter",
    health: 85,
    moveSpeed: 54,
    radius: 12,
    attackRange: 8,
    damage: 40,
    fireRate: 0.9,
    score: 50,
    dropChance: 0.06,
    armor: 1,
    spit: { range: 330, hold: 260, windup: 0.7, every: 3.2, speed: 240, damage: 20, radius: 7 },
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
    score: 80,
    dropChance: 0.1,
    armor: 0.5,
  },
  leaper: {
    id: "leaper",
    name: "Leaper",
    health: 70,
    moveSpeed: 70,
    radius: 11,
    attackRange: 8,
    damage: 35,
    fireRate: 1.2,
    biteWindup: 0.26,
    score: 60,
    dropChance: 0.04,
    armor: 1,
    leap: { minRange: 90, range: 240, windup: 0.55, speed: 330, seconds: 0.5, damage: 40, every: 4 },
  },
  brute: {
    id: "brute",
    name: "Brute",
    health: 400,
    moveSpeed: 46,
    radius: 20,
    attackRange: 11,
    damage: 60,
    fireRate: 0.7,
    biteWindup: 0.45,
    score: 150,
    dropChance: 0.15,
    armor: 0.85,
    stomp: { radius: 120, damage: 55, windup: 0.9, every: 5, winded: 1.2 },
  },
  shielder: {
    id: "shielder",
    name: "Shield Cop",
    health: 160,
    moveSpeed: 52,
    radius: 14,
    attackRange: 9,
    damage: 45,
    fireRate: 1,
    score: 90,
    dropChance: 0.1,
    armor: 0.35,
    shield: { arc: 1 },
  },
  screamer: {
    id: "screamer",
    name: "Screamer",
    health: 90,
    moveSpeed: 62,
    radius: 12,
    attackRange: 6,
    damage: 0,
    fireRate: 1,
    score: 100,
    dropChance: 0.12,
    armor: 1,
    scream: { range: 340, hold: 260, windup: 0.9, every: 9, adds: 3, hasteSeconds: 4, radius: 260 },
  },
  rotter: {
    id: "rotter",
    name: "Rotter",
    health: 150,
    moveSpeed: 50,
    radius: 16,
    attackRange: 9,
    damage: 40,
    fireRate: 0.9,
    biteWindup: 0.36,
    score: 70,
    dropChance: 0.05,
    armor: 1,
    ooze: { radius: 70, seconds: 6, damage: 14 },
  },
  // Its health is not scaled by rounds. Through its armor 16000 is about 250 Chatterbox hits (25 s of fire),
  // 120 Dead Eye or 24 Gravedigger blasts; each upgraded gun carries more than that in ammo.
  foreman: {
    id: "foreman",
    name: "The Foreman",
    health: 28000,
    moveSpeed: 64,
    radius: 24,
    attackRange: 14,
    damage: 60,
    fireRate: 0.8,
    biteWindup: 0.4,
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
      rage: { at: [0.66, 0.33], speed: 1.18, cooldown: 0.72, adds: 2 },
    },
  },
  // Moves in a fixed order so the fight can be learned, and does not end the run.
  mayor: {
    id: "mayor",
    name: "The Mayor",
    health: 45000,
    moveSpeed: 84,
    radius: 26,
    attackRange: 14,
    damage: 60,
    fireRate: 0.9,
    biteWindup: 0.4,
    score: 8000,
    dropChance: 0,
    armor: 0.7,
    boss: {
      title: "THE MAYOR",
      blastShare: 0.04,
      roarEvery: 1e9,
      roarSeconds: 1.4,
      adds: 4,
      chargeEvery: 1e9,
      windup: 0.75,
      chargeSpeed: 430,
      chargeSeconds: 0.55,
      chargeDamage: 45,
      winded: 1.1,
      rage: { at: [0.75, 0.5, 0.25], speed: 1.08, cooldown: 0.85, adds: 2 },
      callKinds: ["walker", "leaper", "shielder", "walker", "rotter", "armored"],
      slam: { every: 1e9, windup: 1.1, radius: 150, damage: 70, winded: 1 },
      pounce: { radius: 165, damage: 55 },
      quake: { outer: 270, echo: 0.6, damage: 50 },
      script: { moves: ["pounce", "quake", "call", "pounce", "pounce", "quake"], gap: 1.8 },
      keepsGoing: true,
    },
  },
  // Sized for plain guns, since the generator is still off.
  butcher: {
    id: "butcher",
    name: "The Butcher",
    health: 5000,
    moveSpeed: 60,
    radius: 26,
    attackRange: 14,
    damage: 60,
    fireRate: 0.8,
    biteWindup: 0.45,
    score: 1500,
    dropChance: 0,
    armor: 0.8,
    boss: {
      title: "THE BUTCHER",
      blastShare: 0.1,
      roarEvery: 15,
      roarSeconds: 1.3,
      adds: 4,
      chargeEvery: Infinity,
      windup: 0.9,
      chargeSpeed: 300,
      chargeSeconds: 0.8,
      chargeDamage: 55,
      winded: 1.6,
      rage: { at: [0.6, 0.3], speed: 1.25, cooldown: 0.7, adds: 3 },
      addKinds: ["walker", "bloater"],
      slam: { every: 5, windup: 0.8, radius: 170, damage: 80, winded: 1.1 },
    },
  },
  drover: {
    id: "drover",
    name: "The Drover",
    health: 4000,
    moveSpeed: 102,
    radius: 20,
    attackRange: 14,
    damage: 40,
    fireRate: 1,
    biteWindup: 0.3,
    score: 2000,
    dropChance: 0,
    armor: 0.9,
    boss: {
      title: "THE DROVER",
      blastShare: 0.1,
      roarEvery: 11,
      roarSeconds: 1,
      adds: 5,
      chargeEvery: 3.2,
      windup: 0.4,
      chargeSpeed: 470,
      chargeSeconds: 0.55,
      chargeDamage: 50,
      winded: 0.9,
      rage: { at: [0.6, 0.3], speed: 1.15, cooldown: 0.7, adds: 3 },
      addKinds: ["runner", "armored"],
      chain: 3,
    },
  },
};

export const BARRELS = {
  radius: 14,
  health: 30,
  blastRadius: 170,
  zombieDamage: 320,
  playerDamage: 35,
  playerFloor: 6,
};
const BARREL_SPOTS = [
  { x: 330, y: 1050 },
  { x: 1000, y: 1330 },
  { x: 700, y: 760 },
  { x: 1550, y: 1850 },
  { x: 1950, y: 1300 },
  { x: 1750, y: 560 },
  { x: 3060, y: 1340 },
  { x: 3500, y: 1700 },
  { x: 2900, y: 760 },
];

export const GRENADES = {
  start: 2,
  carry: 10,
  cost: 250,
  fuse: 1.8,
  throwSpeed: 560,
  drag: 1.9,
  bounce: 0.45,
  radius: 6,
  cooldown: 0.9,
  blastRadius: 150,
  zombieDamage: 500,
  playerDamage: 45,
  playerFloor: 8,
};

export const HORDE = {
  startDelay: 5,
  breakSeconds: 8,
  maxAlive: 24,
  /** Starts at `start`, shrinks by `factor` a round, down to `min`, or `lateMin` after round `lateFrom`. */
  spawnDelay: { start: 1.8, factor: 0.95, min: 0.45, lateFrom: 30, lateMin: 0.35 },
  runnerShare: 0.35,
  houndEvery: 5,
};

/** A runner tops out near 135 to the player's 165. */
export const PACE = {
  rampStart: 3,
  rampPerRound: 0.03,
  rampCap: 0.35,
  jitter: 0.08,
};

export const POINTS = {
  start: 0,
  hit: 5,
  precisionBonus: 25,
  meleeBonus: 45,
  board: 10,
  flawless: 250,
  flawlessStep: 100,
  flawlessCap: 5,
};

export const BARRICADE = {
  boards: 6,
  tearSeconds: 2.4,
  fixSeconds: 0.35,
  reach: 56,
};

export const SHOP = {
  reach: 64,
  maxGuns: 2,
};

export const REVIVE = {
  bleedSeconds: 30,
  seconds: 4,
  reach: 64,
  health: 0.5,
};

export const PICKUPS = {
  life: 30,
  radius: 24,
  weights: { instakill: 0.22, nuke: 0.2, double: 0.22, maxammo: 0.22, carpenter: 0.14 } satisfies Record<PickupKind, number>,
  maxPerWave: 4,
  instaSeconds: 30,
  doubleSeconds: 30,
  nukeBonus: 400,
  carpenterBonus: 200,
};

export const REGEN = {
  delay: 3.5,
  perSecond: 35,
};

/**
 * The sim has no head, so a precision hit is a shot whose line runs through the middle of a zombie (inside
 * `core` of its radius) or one that travelled less than `closeRange`.
 */
export const PRECISION = {
  core: 0.5,
  closeRange: 46,
};

export const FINALE = { round: 45, boss: "mayor" };

export const HASTE = { mult: 1.4 };

export const PUDDLES = { max: 10, tick: 0.5 };

export const DAMAGE_RAMP = { start: 9, perRound: 0.03, cap: 0.6 };

export const BITE = { windup: 0.32, grace: 6 };

/** `reach` is the gap between the two bodies, `cone` the half-angle of the swing. */
export const MELEE = {
  reach: 18,
  cone: 1.05,
  damage: 150,
  cooldown: 0.55,
  swingSeconds: 0.18,
  knockback: 12,
  stagger: 0.4,
};

export const SENSE = {
  range: 700,
  clearRange: 460,
  farStrength: 0.35,
};

/** `reset` has to stay shorter than the gap between two taps on the pistol. */
export const SPREAD_BLOOM = {
  shots: 4,
  reset: 0.18,
};

const SHELL = 32;

const SECRET_DROP = 440;
const SECRET_STRIP = SECRET_DROP + 360 + SHELL * 2 + 60;
const WORLD = { width: MAP_WIDTH, height: MAP_HEIGHT + SECRET_STRIP };

const toRect = ([x, y, w, h]: number[]): Rect => ({ x, y, w, h });

const ROOMS: Room[] = MAP_ROOMS.map(([id, x, y, w, h]) => ({ id, rect: { x, y, w, h } }));

const BARRICADES: Barricade[] = MAP_WINDOWS.map((window) => ({
  id: window.id,
  rect: toRect(window.rect),
  normal: { x: window.normal[0], y: window.normal[1] },
  room: window.room,
  spawn: { x: window.spawn[0], y: window.spawn[1] },
}));

const DOORS: Door[] = MAP_DOORS.map((door) => ({ id: door.id, rect: toRect(door.rect), cost: door.cost, opens: door.opens, label: door.label, ...(door.id === "d3" ? { needsPower: true } : {}) }));

const PROPS: Prop[] = [];
const SOLIDS: Wall[] = [];

const art = (name: string): PropArt => name as PropArt;

for (const [name, x, y, scale, footW, footH] of MAP_STRUCTURES) {
  PROPS.push({ art: art(name), x, y, scale });
  SOLIDS.push({ x: x - footW / 2, y: y - footH, w: footW, h: footH });
}
for (const [name, x, y, scale, radius] of MAP_PLANTS) {
  PROPS.push({ art: art(name), x, y, scale });
  SOLIDS.push({ x, y: y - radius, r: radius });
}
for (const [name, x, y, scale] of MAP_DECOR) PROPS.push({ art: art(name), x, y, scale });
for (const [name, x, y, scale, door] of MAP_DRESSING) PROPS.push({ art: art(name), x, y, scale, door });
for (const [name, x, y, scale, door, opens] of MAP_FLAT) PROPS.push({ art: art(name), x, y, scale, flat: true, ...(door ? { door } : {}), ...(opens ? { opens } : {}) });

const PERK_MACHINES: PerkMachine[] = [
  { id: "perk-health", perk: "health", pos: { x: 700, y: 2109 }, face: { x: 700, y: 2053 }, room: "farm" },
  { id: "perk-reload", perk: "reload", pos: { x: 760, y: 1674 }, face: { x: 760, y: 1614 }, room: "farm" },
  { id: "perk-tap", perk: "tap", pos: { x: 1835, y: 1854 }, face: { x: 1835, y: 1794 }, room: "field" },
  { id: "perk-mule", perk: "mule", pos: { x: 2850, y: 894 }, face: { x: 2850, y: 838 }, room: "pasture" },
];

const PACKS: PackMachine[] = [{ id: "pap", pos: { x: 2150, y: 1854 }, face: { x: 2150, y: 1798 }, cost: PACK.cost, room: "field" }];

const LOGS: LoreLog[] = [
  {
    id: "memo",
    title: "Co-op memo",
    text: "To all members. Calloway Biotech will supply the co-op with Compound 9 feed additive, free of charge, for one season. Early trials show forty percent more yield and no downside. Three farms have signed. Pick up your first drums at the loading dock on Monday.",
    pos: { x: 440, y: 1600 },
    room: "farm",
  },
  {
    id: "vet",
    title: "Vet's note",
    text: "Called out to the Tanner place again. The herd stands in the corner and will not eat. One cow bit my hand when I reached for her and would not let go. Calloway says it is nerves. I think it is the feed. I am keeping the hand wrapped and my mouth shut.",
    pos: { x: 760, y: 780 },
    room: "farm",
  },
  {
    id: "journal",
    title: "Dr. Marsh's journal",
    text: "Day 31. The additive was never for animals. It tells tissue to keep working after it should stop. The grain, the water, the animals, and now the people who ate the bread. I cannot stop what is already in the ground, so I built three presses in the barn. The same compound makes steel remember what it was. Guns, tools, anything.",
    pos: { x: 3050, y: 1175 },
    room: "pasture",
  },
  {
    id: "radio",
    title: "Radio log",
    text: "County dispatch, last transmission. Quarantine at dusk, roads closed both ways. The plant is shutting the grid down at midnight. Anyone left in the valley, the presses run off the co-op generator in the field, and it will not start without its fuses. Do not drink from the well. Do not wait for us.",
    pos: { x: 2330, y: 1130 },
    room: "field",
  },
  {
    id: "page",
    title: "The last page",
    text: "I split the fuses up so no one could start the generator alone, and so no one who was already turned could. There are three, one in each yard, down by the fence where nobody walks: low in the farmyard, along the south side of the back field, and up on the north side of the pasture. I set a guard on the last two. They sleep until you come close, so be ready. Put them all in the generator box by the old shed in the back field and it will hold the line for a minute while the whole system runs hot. When it is over the presses will give you what they gave us. Good luck.",
    pos: { x: 1750, y: 500 },
    room: "field",
  },
];

const EGG: EasterEgg = {
  fuses: [
    { id: "fuse-1", pos: { x: 480, y: 2085 }, room: "farm" },
    { id: "fuse-2", pos: { x: 1900, y: 2120 }, room: "field" },
    { id: "fuse-3", pos: { x: 3000, y: 440 }, room: "pasture" },
  ],
  generator: { pos: { x: 2350, y: 424 }, face: { x: 2350, y: 320 }, room: "field" },
  guardians: [
    { id: "guard-field", enemy: "butcher", spawn: { x: 1900, y: 1990 }, room: "field", wake: 380, fuse: "fuse-2" },
    { id: "guard-pasture", enemy: "drover", spawn: { x: 3000, y: 530 }, room: "pasture", wake: 380, fuse: "fuse-3" },
  ],
  boss: { enemy: "foreman", spawn: { x: 3660, y: 700 }, room: "lair" },
  exit: { pos: { x: 950, y: 2062 }, face: { x: 950, y: 2084 }, room: "farm" },
};

export const LOCKDOWN = {
  seconds: 60,
  every: 0.9,
  extraAlive: 8,
  crowd: ["walker", "walker", "walker", "runner", "runner", "armored"],
  reward: { points: 1000 },
};

export const BOSS = {
  riseDelay: 4,
  addsRing: 90,
  chargeMinRange: 140,
  chargeReach: 6,
  dropsMaxAmmo: true,
};

const LAMPS: Lamp[] = [
  { x: 600, y: 1560, r: 210 },
  { x: 440, y: 1960, r: 170, flicker: true },
  { x: 1985, y: 1800, r: 230 },
  { x: 2250, y: 520, r: 120, flicker: true },
  { x: 3050, y: 1110, r: 200, flicker: true },
  { x: 2960, y: 650, r: 130 },
  { x: 2400, y: 1600, r: 120 },
  { x: 1284, y: 1185, r: 95 },
  { x: 2640, y: 1290, r: 95 },
  { x: 3570, y: 875, r: 95 },
  { x: 3660, y: 680, r: 240, flicker: true },
];

const BUYS: WallBuy[] = [
  { id: "b-pistol", weaponId: "pistol", pos: { x: 600, y: 1586 }, face: { x: 600, y: 1524 }, cost: 500, ammoCost: 250, room: "farm" },
  { id: "b-smg", weaponId: "smg", pos: { x: 440, y: 1996 }, face: { x: 440, y: 1934 }, cost: 1000, ammoCost: 500, room: "farm" },
  { id: "b-shotgun", weaponId: "shotgun", pos: { x: 1985, y: 1852 }, face: { x: 1985, y: 1794 }, cost: 1500, ammoCost: 750, room: "field" },
];

const GRENADE_BUYS: GrenadeBuy[] = [
  { id: "g-farm", pos: { x: 680, y: 1586 }, face: { x: 680, y: 1524 }, room: "farm" },
  { id: "g-field", pos: { x: 2065, y: 1852 }, face: { x: 2065, y: 1794 }, room: "field" },
];

/** Sealed off below the forest: the portal is the only way in, and the world holds still while the party is inside. */
const SECRET: SecretRoom = {
  rect: { x: 1800, y: MAP_HEIGHT + SECRET_DROP, w: 800, h: 360 },
  portal: { x: 3660, y: 700 },
  portalRoom: "lair",
  arrive: { x: 1990, y: MAP_HEIGHT + SECRET_DROP + 180 },
  back: { x: 1900, y: MAP_HEIGHT + SECRET_DROP + 180 },
  returnTo: { x: 3660, y: 790 },
  box: { pos: { x: 2400, y: MAP_HEIGHT + SECRET_DROP + 210 }, face: { x: 2400, y: MAP_HEIGHT + SECRET_DROP + 154 } },
  boxCost: BOX.cost,
  guns: BOX.guns,
};

const SECRET_WALLS: Wall[] = [
  { x: SECRET.rect.x - SHELL, y: SECRET.rect.y - SHELL, w: SECRET.rect.w + SHELL * 2, h: SHELL },
  { x: SECRET.rect.x - SHELL, y: SECRET.rect.y + SECRET.rect.h, w: SECRET.rect.w + SHELL * 2, h: SHELL },
  { x: SECRET.rect.x - SHELL, y: SECRET.rect.y, w: SHELL, h: SECRET.rect.h },
  { x: SECRET.rect.x + SECRET.rect.w, y: SECRET.rect.y, w: SHELL, h: SECRET.rect.h },
  { x: SECRET.box.pos.x - 34, y: SECRET.box.pos.y - 22, w: 68, h: 22 },
];

const WALLS: Wall[] = [
  { x: 0, y: 0, w: WORLD.width, h: SHELL },
  { x: 0, y: WORLD.height - SHELL, w: WORLD.width, h: SHELL },
  { x: 0, y: MAP_HEIGHT - SHELL, w: WORLD.width, h: SHELL * 2 },
  { x: 0, y: 0, w: SHELL, h: WORLD.height },
  { x: WORLD.width - SHELL, y: 0, w: SHELL, h: WORLD.height },
  ...MAP_POLYS.map((corners) => poly(corners.map(([x, y]) => ({ x, y })))),
  ...MAP_BLOCKS.map(toRect),
  ...SOLIDS,
  ...SECRET_WALLS,
];

export const ARENA: Arena = {
  width: WORLD.width,
  height: WORLD.height,
  walls: WALLS,
  fencePieces: MAP_FENCES.map(([x, y, angle]) => ({ x, y, angle })),
  ground: { key: "world-ground", scale: 2 },
  water: MAP_WATER.map(([x, y, w, h, fx, fy]) => ({ x, y, w, h, flow: { x: fx, y: fy } })),
  rooms: ROOMS,
  props: PROPS,
  spawns: BARRICADES.map((barricade) => barricade.spawn),
  barrels: BARREL_SPOTS,
  barricades: BARRICADES,
  doors: DOORS,
  buys: BUYS,
  grenadeBuys: GRENADE_BUYS,
  packs: PACKS,
  perks: PERK_MACHINES,
  logs: LOGS,
  egg: EGG,
  secret: SECRET,
  lamps: LAMPS,
  startRoom: "farm",
  playerSpawn: { x: 620, y: 1790 },
};
