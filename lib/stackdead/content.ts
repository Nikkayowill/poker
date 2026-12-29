import type {
  EnemyDefinition,
  PickupKind,
  PerkDefinition,
  PerkId,
  WeaponDefinition,
  WeaponLook,
  WeaponUpgrade,
} from "./types";

/**
 * All tuning lives here, and the sim reads these tables. A new zombie also needs a place in waves.ts and a look in
 * people.ts.
 */

export const PLAIN_LOOK: WeaponLook = { projectile: 0xffe066, shotRate: 1, shotVolume: 1, tint: null };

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
  health: { name: "Health Boost", cost: 2500, color: 0xe84a5f, maxHealthMult: 2, earlyCost: 15000 },
  reload: { name: "Speed Reload", cost: 3000, color: 0x4ad6a7, reloadMult: 0.5 },
  tap: { name: "Double Tap", cost: 2000, color: 0xf2b134, fireRateMult: 4 / 3 },
  mule: { name: "Mule Kick", cost: 4000, color: 0xb583ff, extraGuns: 1 },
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
      look: { projectile: 0x7be8ff, shotRate: 0.8, shotVolume: 1.2, tint: 0x9fe8ff },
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
      look: { projectile: 0xff7bd5, shotRate: 0.85, shotVolume: 1.2, tint: 0xffb3ec },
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
      look: { projectile: 0xb583ff, shotRate: 0.75, shotVolume: 1.15, tint: 0xd2b8ff },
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
    look: { projectile: 0xfff0a0, shotRate: 0.55, shotVolume: 1.5, tint: null },
    upgrade: TOP_GRADE,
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
    look: { projectile: 0xff8a1e, shotRate: 1.6, shotVolume: 0.7, tint: null },
    upgrade: TOP_GRADE,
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
    look: { projectile: 0x9fe8ff, shotRate: 1.1, shotVolume: 0.9, tint: null },
    upgrade: TOP_GRADE,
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
    look: { projectile: 0xff9a2a, shotRate: 1.4, shotVolume: 0.6, tint: null },
    upgrade: TOP_GRADE,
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
    look: { projectile: 0xc9f4ff, shotRate: 1, shotVolume: 1, tint: null },
    upgrade: TOP_GRADE,
  },
};

export const PLAYER = { maxHealth: 100, moveSpeed: 165, radius: 14, startingWeapons: ["pistol"] };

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
  // Its health is not scaled by rounds.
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
};
