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

export type SimEvent =
  | { type: "shot"; from: "player"; pos: Vec }
  | { type: "hit"; pos: Vec; target: "player" | "enemy" }
  | { type: "wall"; pos: Vec }
  | { type: "kill"; pos: Vec; defId: string; points: number }
  | { type: "board"; pos: Vec; kind: "tear" | "fix" | "gone" }
  | { type: "buy"; pos: Vec; what: "gun" | "ammo" | "door" }
  | { type: "denied"; pos: Vec }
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
