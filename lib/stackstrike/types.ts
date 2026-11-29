export interface Vec {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WeaponDefinition {
  id: string;
  name: string;
  /** Damage per projectile. */
  damage: number;
  /** Shots per second. */
  fireRate: number;
  /** Projectiles die after travelling this far. */
  range: number;
  projectileSpeed: number;
  magazineSize: number;
  /** Spare rounds carried beyond the magazine. */
  reserve: number;
  reloadDuration: number;
  /**
   * Total cone width in radians once the trigger has been held a few shots. A single-pellet gun's
   * first shot goes exactly where it is aimed; a shotgun always throws its full cone.
   */
  spread: number;
  /** Fires on its own while the trigger is held. Otherwise one shot per tap. */
  automatic: boolean;
  /** Projectiles per shot. */
  pellets: number;
  /** How far each hit shoves a zombie back, in pixels (a heavy zombie shrugs most of it off). */
  knockback: number;
  /** Seconds a hit leaves a zombie reeling: it neither walks nor bites. */
  stagger: number;
  /** Damage multiplier on a precision hit: dead centre, or from up close. */
  precision: number;
  /** What Pack-a-Punch turns this gun into. Every gun has one. */
  upgrade: WeaponUpgrade;
}

/** How a gun looks and sounds when it fires. The plain guns share one; an upgraded gun has its own. */
export interface WeaponLook {
  /** Colour of the bullet's streak. */
  projectile: number;
  /** Colour of the muzzle flash. */
  flash: number;
  /** Pitch and loudness of the shot, as multiples of the gun's normal sound. */
  shotRate: number;
  shotVolume: number;
  /** Colour washed over the gun in the hands, or null to leave it alone. */
  tint: number | null;
}

/**
 * What Pack-a-Punch does to a gun. Every multiplier is on the base gun's number, so retuning a base gun
 * retunes its upgrade with it. A field left out stays as it was.
 */
export interface WeaponUpgrade {
  name: string;
  damageMult: number;
  magazineMult: number;
  reserveMult: number;
  fireRateMult?: number;
  reloadMult?: number;
  spreadMult?: number;
  knockbackMult?: number;
  staggerMult?: number;
  /** Wall ammo for the upgraded gun costs this many times the base price. */
  ammoCostMult: number;
  look: WeaponLook;
}

/** A gun as it is in the player's hands: the base gun with its upgrade (if any) folded in. `id` is always the base gun's, for art and sound. */
export interface HeldWeapon extends WeaponDefinition {
  /** 0 is as bought, 1 is Pack-a-Punched. */
  tier: number;
  look: WeaponLook;
}

export interface OperatorDefinition {
  id: string;
  name: string;
  maxHealth: number;
  moveSpeed: number;
  radius: number;
  startingWeapons: string[];
}

export interface EnemyDefinition {
  id: string;
  name: string;
  health: number;
  moveSpeed: number;
  radius: number;
  /** Zombies hit in melee: how close they must get, how hard, and how often per second. */
  attackRange: number;
  damage: number;
  fireRate: number;
  /** Points for the killing shot. Every other hit on it is worth `POINTS.hit`. */
  score: number;
  /** Chance a kill leaves a pickup behind, 0 to 1. */
  dropChance: number;
  /** Bursts when it dies: everything within `radius` takes `damage` (half at the edge), the player included. */
  burst?: { radius: number; damage: number };
  /** Share of a bullet's damage that gets through: 1 is none stopped, 0.5 takes half. Blasts ignore it. */
  armor: number;
}

export type DifficultyId = "easy" | "normal" | "hard";

export interface DifficultyDefinition {
  id: DifficultyId;
  label: string;
  blurb: string;
  /** Multiplier on how many zombies a wave has. */
  horde: number;
  /** Multiplier on how fast they walk. */
  speed: number;
  /** Multiplier on how hard they hit. */
  damage: number;
}

/** A walled room, for lighting it as the player enters. */
export interface Room {
  id: string;
  rect: Rect;
}

/** What a solid thing is, for drawing it. It changes nothing about how it blocks. */
export type WallStyle = "wall" | "crate" | "desk" | "shelf" | "case" | "console" | "machine" | "plant" | "pillar" | "plinth";

/** A straight-sided block, aligned to the map. */
export interface Block extends Rect {
  style?: WallStyle;
}

/** A round post, tank or plinth. */
export interface Disc {
  x: number;
  y: number;
  r: number;
  style?: WallStyle;
}

/** A convex shape with any angle to it: a piece of curved wall, a cut corner. Wound either way; `poly()` normalises it. */
export interface Poly {
  points: Vec[];
  style?: WallStyle;
}

/** Anything solid: blocks bullets, sight and light, and walkers go round it. */
export type Wall = Block | Disc | Poly;

/** The pictures the farmstead is dressed with. Each is a file in public/stackstrike/art/world. */
export type PropArt = "barn" | "farmhouse" | "workshop" | "pine" | "tree" | "bush-a" | "bush-b" | "bush-c" | "well" | "shed" | "bus" | "tractor-left" | "tractor-right" | "stump";

/** A picture standing on the map. It only draws: what blocks is in `Arena.walls`. `x`,`y` is the middle of its base, where it meets the ground. */
export interface Prop {
  art: PropArt;
  x: number;
  y: number;
  scale: number;
}

/** A window in the outer wall. Boards keep zombies out; they tear them off one by one, and the player puts them back. */
export interface Barricade {
  id: string;
  /** The gap in the wall that the boards fill. */
  rect: Rect;
  /** Unit vector pointing out into the yard. */
  normal: Vec;
  /** Which room it opens into. Zombies only come to windows of rooms the player has opened. */
  room: string;
  /** Where zombies come into the yard to head for it. */
  spawn: Vec;
}

/** Debris or a locked door: solid until the player pays, then gone for good. It opens up a room. */
export interface Door {
  id: string;
  rect: Rect;
  cost: number;
  /** The room it opens. */
  opens: string;
  label: string;
}

export type PerkId = "health" | "reload" | "tap";

/** A perk: bought once at its machine for the rest of the run, and lost with the run. Every number is a multiplier. */
export interface PerkDefinition {
  id: PerkId;
  name: string;
  cost: number;
  /** One line for the prompt and the HUD. */
  blurb: string;
  /** The colour of its machine and of its mark on the HUD. */
  color: number;
  maxHealthMult?: number;
  reloadMult?: number;
  fireRateMult?: number;
}

/** A machine that sells one perk. It only works while the power is on. */
export interface PerkMachine {
  id: string;
  perk: PerkId;
  pos: Vec;
  face: Vec;
  room: string;
}

/** The lever that turns the power on for good. Until it is thrown the perk machines and the upgrade machine are dead. */
export interface PowerSwitch {
  id: string;
  pos: Vec;
  face: Vec;
  room: string;
}

/** A lamp, window or bulb that still works: a pool of light in the dark. `r` is how far it reaches. */
export interface Lamp {
  x: number;
  y: number;
  r: number;
  /** Lamps on their last legs wink and dim. */
  flicker?: boolean;
}

/** A note, tape or page lying where it was left. Read it with the use control. */
export interface LoreLog {
  id: string;
  title: string;
  text: string;
  pos: Vec;
  room: string;
}

/** A fuse hidden somewhere in a room. */
export interface FusePlace {
  id: string;
  pos: Vec;
  room: string;
}

/**
 * The easter egg: find every fuse, put them in the generator, and hold out through the lockdown it sets off.
 * The generator only takes the fuses once they are all in hand.
 */
export interface EasterEgg {
  fuses: FusePlace[];
  generator: { pos: Vec; face: Vec; room: string };
}

/** The machine that upgrades the gun in your hands for `cost`. It works once per gun. */
export interface PackMachine {
  id: string;
  /** Where the player stands to use it. */
  pos: Vec;
  /** Where its panel hangs, for drawing. */
  face: Vec;
  cost: number;
  room: string;
}

/** A gun on the wall. Buy it for `cost`; if you already carry it, buy ammo for `ammoCost`. */
export interface WallBuy {
  id: string;
  weaponId: string;
  /** Where the player stands to use it. */
  pos: Vec;
  /** Where its panel hangs on the wall, for drawing. */
  face: Vec;
  cost: number;
  ammoCost: number;
  room: string;
}

export interface Arena {
  width: number;
  height: number;
  walls: Wall[];
  rooms: Room[];
  /** The wooden fence, drawn along these. They are also in `walls`: the fence blocks like any wall. */
  fences?: Rect[];
  /** Buildings, trees and vehicles, drawn in front of or behind whoever walks past by how far down the map their base is. */
  props: Prop[];
  /** Where zombies come in: breaches in the outer walls and the far corners of rooms. */
  spawns: Vec[];
  /** Where explosive barrels stand at the start of every wave. */
  barrels?: Vec[];
  /** The windows, if the map has them. Without any, zombies walk in from `spawns`. */
  barricades?: Barricade[];
  doors?: Door[];
  buys?: WallBuy[];
  packs?: PackMachine[];
  perks?: PerkMachine[];
  logs?: LoreLog[];
  egg?: EasterEgg;
  /** The lights that are still on, besides the ones on the machines. */
  lamps?: Lamp[];
  /** If the map has one, the machines are dead until it is thrown. A map without one has them running from the start. */
  power?: PowerSwitch;
  /** The room the player starts in; its windows are live from the first wave. */
  startRoom?: string;
  playerSpawn: Vec;
}

export interface PlayerInput {
  /** Movement intent, each axis -1..1. Longer than 1 is normalised. */
  move: Vec;
  /** Aim direction in radians. */
  aim: number;
  fire: boolean;
  /** True only on the step the reload key went down. */
  reload: boolean;
  /** Held while the player is rebuilding a window; the step it goes down also buys. */
  interact: boolean;
  /** Weapon slot to switch to, or null. */
  selectWeapon: number | null;
  /** True only on the step the knife button went down. */
  melee: boolean;
}

export interface PlayerState {
  pos: Vec;
  aim: number;
  health: number;
  maxHealth: number;
  radius: number;
  moveSpeed: number;
  weaponIndex: number;
  weaponIds: string[];
  /** Upgrade tier of each carried weapon: 0 as bought, 1 Pack-a-Punched. */
  tiers: number[];
  /** The perks bought this run. */
  perks: PerkId[];
  /** Rounds left in each carried weapon's magazine. */
  ammo: number[];
  /** Spare rounds for each carried weapon. */
  reserve: number[];
  /** The interact control was down on the last step, so a buy only happens once per press. */
  interactHeld: boolean;
  reloadLeft: number;
  cooldown: number;
  /** Shots fired in the current burst. The first is dead accurate and spread builds from there. */
  burst: number;
  /** Seconds since the last shot, so a burst ends when the trigger has rested. */
  sinceShot: number;
  /** Seconds of hit flash left, for rendering only. */
  hurt: number;
  /** Seconds since a zombie last hit the player, for health regeneration. */
  sinceHurt: number;
  /** Seconds until the knife can swing again. */
  meleeCooldown: number;
  /** Seconds left of the knife swing, for drawing it. */
  meleeSwing: number;
  /** Walking this step. */
  moving: boolean;
}

export interface EnemyState {
  id: number;
  defId: string;
  pos: Vec;
  /** The way it faces, which is the way it is heading. */
  facing: number;
  health: number;
  maxHealth: number;
  cooldown: number;
  /** Seconds of hit flash left, for rendering only. */
  hurt: number;
  /** Seconds left reeling from a heavy hit: it stands still and does not bite. */
  stagger: number;
  /** Set while it is tearing boards off a window. */
  breaching?: string;
  /** Seconds spent inside a small circle round `anchor` while still out of reach of the player. A zombie stuck this long is moved to a spawn. */
  stuck?: number;
  anchor?: Vec;
}

export type PickupKind = "instakill" | "nuke" | "double" | "maxammo" | "carpenter";

export interface BarrelState {
  id: number;
  /** Which of the arena's barrel spots it stands on, so it can be put back next wave. */
  home: number;
  pos: Vec;
  health: number;
}

export interface PickupState {
  id: number;
  kind: PickupKind;
  pos: Vec;
  /** Seconds before it is gone. */
  left: number;
}

/** How a zombie died: an ordinary hit, a precision hit (centre or up close), or the knife. */
export type KillHow = "body" | "precision" | "melee";

export type SimEvent =
  | { type: "shot"; from: "player"; pos: Vec }
  | { type: "hit"; pos: Vec; target: "player" | "enemy"; precision?: boolean }
  | { type: "melee"; pos: Vec; aim: number; hit: boolean }
  | { type: "wall"; pos: Vec }
  | { type: "kill"; pos: Vec; defId: string; points: number; how: KillHow }
  | { type: "board"; pos: Vec; kind: "tear" | "fix" | "gone" }
  | { type: "buy"; pos: Vec; what: "gun" | "ammo" | "door" }
  | { type: "pack"; pos: Vec; name: string }
  | { type: "perk"; pos: Vec; perk: PerkId; name: string }
  | { type: "power"; pos: Vec }
  | { type: "log"; id: string; title: string; text: string; first: boolean }
  | { type: "fuse"; pos: Vec; have: number; of: number }
  | { type: "lockdown"; seconds: number }
  | { type: "eggdone"; pos: Vec }
  | { type: "denied"; pos: Vec; reason?: "points" | "power" | "fuses" }
  | { type: "maxammo" }
  | { type: "carpenter" }
  | { type: "reload" }
  | { type: "dry" }
  | { type: "pickup"; pos: Vec; kind: PickupKind }
  | { type: "wave"; number: number }
  | { type: "nuke"; pos: Vec }
  | { type: "barrel"; pos: Vec }
  | { type: "burst"; pos: Vec; radius: number }
  | { type: "waveclear"; number: number }
  | { type: "dead" };

export interface ProjectileState {
  id: number;
  pos: Vec;
  /** Where the bullet's first step starts when that is behind `pos`: the body, so a wall or a zombie between it and the muzzle still counts. */
  from?: Vec;
  vel: Vec;
  damage: number;
  travelled: number;
  maxRange: number;
  /** Carried from the weapon that fired it. */
  precision: number;
  knockback: number;
  stagger: number;
  /** Colour of the streak it is drawn with. */
  tint: number;
}

/** Where the wave director is: zombies still to send in, and the pause between waves. */
export interface WaveState {
  number: number;
  /** Zombie kinds still to come in, in order. */
  queue: string[];
  /** Seconds until the next batch walks in. */
  spawnIn: number;
  /** Seconds of quiet left before the next wave starts. 0 while a wave is on. */
  breakLeft: number;
}

/** How many boards a window has left (0 to `BARRICADE.boards`), and how far the player is through putting the next one up. */
export interface BarricadeState {
  id: string;
  boards: number;
  fix: number;
}

/** Where the easter egg is: the fuses in hand, and the generator's lockdown. */
export interface EggState {
  fuses: string[];
  stage: "hunting" | "lockdown" | "done";
  /** Seconds of lockdown still to survive. */
  left: number;
  /** Seconds until the next extra zombie is let in during the lockdown. */
  spawnIn: number;
}

export interface SimState {
  arena: Arena;
  /** Every wall that blocks right now: the map's walls plus any door still shut. Rebuilt when a door opens. */
  walls: Wall[];
  time: number;
  status: "playing" | "dead";
  difficulty: DifficultyId;
  wave: WaveState;
  /** What the player can spend. Points earned for the run are in `score`. */
  points: number;
  barricades: BarricadeState[];
  /** Doors the player has paid for. */
  doorsOpen: string[];
  /** The power switch has been thrown. */
  power: boolean;
  /** Ids of the notes the player has read. */
  logs: string[];
  egg: EggState;
  /** Seconds left of Insta-Kill: every hit kills. */
  instaLeft: number;
  /** Seconds left of Double Points. */
  doubleLeft: number;
  /** Power-ups dropped so far this wave. */
  dropsThisWave: number;
  player: PlayerState;
  enemies: EnemyState[];
  projectiles: ProjectileState[];
  pickups: PickupState[];
  barrels: BarrelState[];
  /** What happened during the latest step. Cleared at the start of each step. */
  events: SimEvent[];
  /** Everything earned this run, spent or not. */
  score: number;
  kills: number;
  shotsFired: number;
  shotsHit: number;
  damageTaken: number;
  /** When the run ended, if it has. */
  endedAt: number | null;
  rng: number;
  nextId: number;
}
