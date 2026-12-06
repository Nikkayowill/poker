import type { WORLD_ART } from "./world-art";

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
  /** What Chop Shop turns this gun into. A mystery box gun is already top grade: its upgrade changes nothing and Chop Shop will not take it. */
  upgrade: WeaponUpgrade;
  /** A mystery box gun: only the box gives it. */
  special?: boolean;
  /** The look of a gun with its own. Left out, it is the plain look. */
  look?: WeaponLook;
  /** What sets a mystery box gun apart from the rest. */
  trait?: WeaponTrait;
}

/** The ways a mystery box gun is not a plain gun. Anything left out is off. */
export interface WeaponTrait {
  /** How many zombies a shot passes through before it stops. */
  pierce?: number;
  /** The pellets fan out evenly across this many radians instead of scattering. */
  fan?: number;
  /** A hit freezes the zombie for this many seconds. A hit from any other gun while it is frozen shatters it. */
  freeze?: number;
  /** A hit sets the zombie alight for this many seconds. */
  burn?: number;
  /** The shot bends to the nearest zombie's head when one is within this many radians of the aim. */
  lockOn?: number;
  /** How the shot is drawn. */
  shape?: ShotShape;
  /**
   * No reload. Firing runs the magazine down. Empty, the gun locks for `lock` seconds and comes back full.
   * Idle, it fills `regen` rounds a second by itself.
   */
  cooldown?: { lock: number; regen: number };
  /** Fires in a stream, not as separate shots. Its sound plays once per `gap` seconds. */
  stream?: { gap: number };
  /** Refills from a tank, not a magazine. */
  tank?: boolean;
}

export type ShotShape = "bolt" | "wave" | "beam" | "flame" | "ice";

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
 * What Chop Shop does to a gun. Every multiplier is on the base gun's number, so retuning a base gun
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
  /** 0 is as bought, 1 is upgraded. */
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
  /** Seconds it rears back before a bite lands. Content's `BITE.windup` when left out. */
  biteWindup?: number;
  /** Points for the killing shot. Every other hit on it is worth `POINTS.hit`. */
  score: number;
  /** Chance a kill leaves a pickup behind, 0 to 1. */
  dropChance: number;
  /** Bursts when it dies: everything within `radius` takes `damage` (half at the edge), the player included. */
  burst?: { radius: number; damage: number };
  leap?: LeapTraits;
  stomp?: StompTraits;
  scream?: ScreamTraits;
  ooze?: OozeTraits;
  /** Its armor only counts for shots that meet it head on, within `arc` radians either side of where it faces. From the side or behind a shot does full damage. */
  shield?: { arc: number };
  /** Share of a bullet's damage that gets through: 1 is none stopped, 0.5 takes half. Blasts ignore it. */
  armor: number;
  /** Set on the one zombie that ends the story. It plays by different rules. */
  boss?: BossTraits;
  /** A zombie that spits: it stops short of biting range and lobs a slow glob you can step out of. */
  spit?: SpitTraits;
}

/** A zombie that rears back, then lunges in a straight line at where the player was. Sidestep the glow. */
export interface LeapTraits {
  /** It lunges from between `minRange` and `range` away, with a clear line. */
  minRange: number;
  range: number;
  /** Seconds it rears back, the warning, with the heading fixed from its start. */
  windup: number;
  speed: number;
  seconds: number;
  damage: number;
  /** Seconds between lunges. */
  every: number;
}

/** A zombie that stamps and hurts everyone inside a ring round it. */
export interface StompTraits {
  radius: number;
  damage: number;
  windup: number;
  every: number;
  /** Seconds it stands winded after the stamp: the player's opening. */
  winded: number;
}

/** A zombie that never bites. It keeps its distance and screams for help, and the crowd round it speeds up. */
export interface ScreamTraits {
  /** It screams from within `range` and a clear line, and stands its ground inside `hold`. */
  range: number;
  hold: number;
  windup: number;
  every: number;
  /** Walkers that come out of the ground round it. */
  adds: number;
  /** Seconds every zombie within `radius` of it walks faster. */
  hasteSeconds: number;
  radius: number;
}

/** What a zombie leaves where it dies: a pool that hurts whoever stands in it. */
export interface OozeTraits {
  radius: number;
  seconds: number;
  /** Per second, taken in half-second ticks. */
  damage: number;
}

export interface SpitTraits {
  /** The farthest it will spit from, and how close it walks before it stands its ground. */
  range: number;
  hold: number;
  /** Seconds it rears back before the glob leaves: the warning. */
  windup: number;
  /** Seconds between spits. */
  every: number;
  /** Glob speed, damage and size. */
  speed: number;
  damage: number;
  radius: number;
}

/** A glob of acid in the air. It is aimed where the player stood when it left, and flies at its own pace. */
export interface SpitState {
  id: number;
  pos: Vec;
  vel: Vec;
  /** Distance it can still travel. */
  left: number;
  damage: number;
  radius: number;
}

/**
 * What makes the boss a boss. It has a fixed health that no round scales, Insta-Kill does not end it, a
 * blast takes only `blastShare` of its full health, and nothing staggers or shoves it. On top of the bite it
 * roars, which calls walkers out of the ground, and charges, which is a straight run that is easy to sidestep
 * once you have seen the lane it draws on the ground.
 */
export interface BossTraits {
  /** The name over its health bar. */
  title: string;
  /** The most one blast (a nuke, a barrel is not counted) takes off it, as a share of its full health. */
  blastShare: number;
  /**
   * It gets angrier as it is hurt. Each health share in `at` it falls below is one more phase, and every phase
   * multiplies its walking speed by `speed`, its roar and charge gaps by `cooldown`, and adds `adds` walkers to a
   * roar (the second phase on, a share of them are riot zombies). Each phase also drops a Max Ammo.
   */
  rage: { at: number[]; speed: number; cooldown: number; adds: number };
  /** Seconds between roars, how long it stands roaring, and how many walkers answer. */
  roarEvery: number;
  roarSeconds: number;
  adds: number;
  /** Seconds between charges, how long it winds up (the lane shows), how fast and how long it runs, and what it does on contact. */
  chargeEvery: number;
  windup: number;
  chargeSpeed: number;
  chargeSeconds: number;
  chargeDamage: number;
  /** Seconds it stands winded after a charge: the opening. */
  winded: number;
  /** Who its roar calls up: the usual kind, then the kind that joins from the second phase. Walkers and riot zombies when left out. */
  addKinds?: [string, string];
  /**
   * A ground slam: when the player is within reach it winds up for `windup` seconds with a ring on the ground, then
   * hits everything inside `radius` (a fifth wider each phase) for `damage` and stands winded for `winded`.
   * Set `chargeEvery` to Infinity for a boss that never charges.
   */
  slam?: { every: number; windup: number; radius: number; damage: number; winded: number };
  /** How many charges run back to back before it is winded, and one more in its last phase. A single charge when left out. */
  chain?: number;
  /**
   * A fixed routine in place of the timers. Walking at the player for `gap` seconds (shorter each phase), it does the next move in
   * `moves`, round and round, so the fight can be learned: a `pounce` (a fast run that ends in a slam), a `quake` (the slam below
   * with a second ring after it) or a `call` (a roar that brings the crowd). Needs `slam`, and `pounce` and `quake` for those moves.
   */
  script?: { moves: BossMove[]; gap: number };
  /** The slam a pounce ends in: its landing ring and what it hits for. The run is the charge, but it stops where the player stood. */
  pounce?: { radius: number; damage: number };
  /** A second ring after the slam's: it hits what stands between the slam's radius and `outer` once `echo` seconds have passed. */
  quake?: { outer: number; echo: number; damage: number };
  /** Who a call brings, one after another, in place of the usual and late kinds. */
  callKinds?: string[];
  /** Its death does not end the story or open the way out: the rounds go on. */
  keepsGoing?: boolean;
}

export type BossMove = "pounce" | "quake" | "call";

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

/** The pictures the map is dressed with. Each is a file in public/stackstrike/art/world. */
export type PropArt = (typeof WORLD_ART)[number];

/** A picture standing on the map. It only draws: what blocks is in `Arena.walls`. `x`,`y` is the middle of its base, where it meets the ground. */
export interface Prop {
  art: PropArt;
  x: number;
  y: number;
  scale: number;
  /** The gate this dressing belongs to: the picture goes when that door is opened. */
  door?: string;
  /** The gate that brings this picture: it only shows once that door is open. */
  opens?: string;
  /** Lies on the ground and is walked over, like the bridge: drawn under the player, with no shadow, and never see-through. */
  flat?: boolean;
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
  /** Stays shut, whatever you offer, until the generator is running. */
  needsPower?: boolean;
}

export type PerkId = "health" | "reload" | "tap" | "mule";

/** A perk: bought once at its machine for the rest of the run, and lost with the run. Every number is a multiplier. */
export interface PerkDefinition {
  id: PerkId;
  name: string;
  cost: number;
  /** One line for the prompt and the HUD. */
  blurb: string;
  /** The colour of its machine and of its mark on the HUD. */
  color: number;
  /** What it costs with the generator still off, when set: the perk is then sold without power, for this much. Once the generator is on it is the plain `cost`. The rest wait for power. */
  earlyCost?: number;
  maxHealthMult?: number;
  reloadMult?: number;
  fireRateMult?: number;
  /** Guns carried on top of the usual number. */
  extraGuns?: number;
}

/** A machine that sells one perk. It only works once the generator has been run. */
export interface PerkMachine {
  id: string;
  perk: PerkId;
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

/** A guardian: the zombie it is, where it sleeps, how close the player has to come to wake it, and the fuse it sits on. */
export interface GuardianPlace {
  id: string;
  enemy: string;
  spawn: Vec;
  room: string;
  wake: number;
  fuse: string;
}

/** A fuse hidden somewhere in a room. */
export interface FusePlace {
  id: string;
  pos: Vec;
  room: string;
}

/**
 * The easter egg: find every fuse, put them in the generator, and hold out through the lockdown it sets off.
 * The generator only takes the fuses once they are all in hand. A map with a `boss` sends it up once the
 * lockdown is over, and one with an `exit` lets the player leave for good once the story is finished.
 */
export interface EasterEgg {
  fuses: FusePlace[];
  generator: { pos: Vec; face: Vec; room: string };
  /**
   * The boss: which zombie it is, where it waits, and the room it is shut in. It stays dormant, and the rounds go
   * on as usual, until the player pays for the door that opens `room`; then it wakes and comes for them.
   */
  boss?: { enemy: string; spawn: Vec; room: string };
  /**
   * Smaller bosses that each sit on a fuse. One sleeps at `spawn` until the player comes within `wake`, and its fuse
   * cannot be taken until it is dead. The rounds stop while one is awake, and none of them ends the story.
   */
  guardians?: GuardianPlace[];
  /** The way out: stand at `pos` and use. `face` is where its label hangs. */
  exit?: { pos: Vec; face: Vec; room: string };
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

/** A crate of frags on the wall. Buy one at a time for `GRENADES.cost` until the pack is full. */
export interface GrenadeBuy {
  id: string;
  /** Where the player stands to use it. */
  pos: Vec;
  /** Where its panel hangs on the wall, for drawing. */
  face: Vec;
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
  grenadeBuys?: GrenadeBuy[];
  packs?: PackMachine[];
  perks?: PerkMachine[];
  logs?: LoreLog[];
  egg?: EasterEgg;
  /** The secret room behind the portal. */
  secret?: SecretRoom;
  /** The lights that are still on, besides the ones on the machines. */
  lamps?: Lamp[];
  /** The room the player starts in; its windows are live from the first wave. */
  startRoom?: string;
  /** A painted picture of the ground (the texture key and how much to scale it), in place of the tiled grass. */
  ground?: { key: string; scale: number };
  /** Water that moves, drawn under the painted ground (which has holes where the water is): its box, and how far it slides each second. */
  water?: { x: number; y: number; w: number; h: number; flow: Vec }[];
  /** Fence pieces along the edge of the clearing. They only draw: the wall of forest is what blocks. */
  fencePieces?: { x: number; y: number; angle: number }[];
  playerSpawn: Vec;
  /** 2 for the Town Square, which the bus takes you to. Left out on the farm. */
  chapter?: number;
}

/**
 * The room the portal leads to: a sealed room off the edge of the map with a mystery box in it. The portal opens in
 * the lair once the Foreman is dead, and the world holds still while the player is inside.
 */
export interface SecretRoom {
  /** The floor of the room, walls round it. */
  rect: Rect;
  /** The portal in the lair, in the middle of the ring. */
  portal: Vec;
  /** The room the portal is in. */
  portalRoom: string;
  /** Where the player lands inside, and where the portal back stands. */
  arrive: Vec;
  back: Vec;
  /** Where the player lands in the lair when they come back. */
  returnTo: Vec;
  box: { pos: Vec; face: Vec };
  /** Points for one spin of the box. */
  boxCost: number;
  /** The ids of the guns it can give. */
  guns: string[];
}

/** What the mystery box is doing: spinning through guns, then holding the one it landed on until the player takes it or it is gone. */
export interface BoxState {
  /** The player who paid for the spin: the gun is theirs to take. */
  owner: number;
  gun: string;
  /** Seconds of spinning left. */
  rolling: number;
  /** Seconds the gun is on offer once the spin is over. */
  offer: number;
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
  /** True only on the step the grenade button went down. */
  grenade?: boolean;
}

export interface PlayerState {
  /** Its place in `SimState.players`, which never changes: shots, grenades and kills are credited by it. */
  id: number;
  /** What this player can spend. Points earned for the run are in `score`. */
  points: number;
  /** Everything this player has earned this run, spent or not. */
  score: number;
  /** Zombies this player has killed. */
  kills: number;
  /** The health the player started with, before any perk. A respawn goes back to it. */
  baseHealth: number;
  /** Seconds of bleeding left while down; at 0 the player is out until the next round. */
  bleedLeft: number;
  /** Seconds a teammate has spent reviving this player so far. Starts over when they let go. */
  revive: number;
  /** Bled out: sitting out until the next round starts. */
  out: boolean;
  pos: Vec;
  aim: number;
  health: number;
  maxHealth: number;
  radius: number;
  moveSpeed: number;
  weaponIndex: number;
  weaponIds: string[];
  /** Upgrade tier of each carried weapon: 0 as bought, 1 upgraded. */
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
  /** Frag grenades in the pack. */
  grenades: number;
  /** Seconds until another can be thrown. */
  grenadeCooldown: number;
  /** A gun that cools down, put away while it was still cooling: which slot, which gun, and when it is ready. */
  coolStash?: { slot: number; id: string; until: number };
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
  /** Seconds left frozen solid: it cannot move or bite, and breaks if the player swaps guns. */
  frozen?: number;
  /** Seconds left on fire: it takes damage every second. */
  burning?: number;
  /** The player who set it alight, who is paid when the fire kills it. */
  burnBy?: number;
  /** Seconds left of the bite it is winding up: it stands planted and the bite lands when this runs out. 0 when it is not biting. */
  strike: number;
  /** How much faster or slower than its kind it walks. Left out, it is 1. */
  pace?: number;
  /** Seconds left of a spitter rearing back to spit. 0 when it is not. */
  spitWind?: number;
  /** Seconds until a spitter can spit again. */
  spitCooldown?: number;
  /** What a leaper or a brute is in the middle of: rearing back, then going. */
  move?: { mode: "wind" | "go"; left: number; heading: number; struck: boolean };
  /** Seconds until a leaper, brute or screamer can use its trick again. */
  skillIn?: number;
  /** Seconds left walking faster after a scream. */
  haste?: number;
  /** What the boss is in the middle of. Only a boss or a guardian has one. */
  act?: BossAct;
  /** The guardian place this one came from. Only a guardian has one. */
  guard?: string;
  /** Set while it is tearing boards off a window. */
  breaching?: string;
  /** Seconds spent inside a small circle round `anchor` while still out of reach of the player. A zombie stuck this long is moved to a spawn. */
  stuck?: number;
  anchor?: Vec;
}

/** Where the boss is in its routine: walking at the player, roaring, winding up a charge or a slam, or running a charge. */
export interface BossAct {
  mode: "dormant" | "walk" | "roar" | "windup" | "charge" | "slam";
  /** Seconds left in the current mode (not used while walking). */
  left: number;
  nextRoar: number;
  nextCharge: number;
  /** The way a charge runs, fixed when the wind-up starts so a sidestep works. */
  heading: number;
  /** The charge has already hit the player. */
  struck: boolean;
  /** How many of its rage thresholds it has fallen through. */
  phase: number;
  /** It has woken before, so a second wake makes no banner. */
  woke?: boolean;
  /** A guardian put back to sleep stays asleep until the player has left its wake radius. */
  rearm?: boolean;
  /** Seconds until its next slam, for a boss that slams. */
  nextSlam?: number;
  /** How far the slam it is winding up reaches, fixed when the wind-up starts. */
  slamRadius?: number;
  /** Charges still to run in the chain it is on. */
  chain?: number;
  /** The run it is on is a pounce: it ends in a slam where it lands, which `landIn` seconds from the start of the run. */
  pounce?: boolean;
  landIn?: number;
  /** Where it is in its script, and the seconds of walking left before the next move. */
  step?: number;
  beat?: number;
  /** Seconds until the second ring of a quake lands, and how far it reaches. */
  echoIn?: number;
  echoOuter?: number;
}

/** A pool left by a rotter. */
export interface PuddleState {
  id: number;
  pos: Vec;
  radius: number;
  /** Seconds before it dries up. */
  left: number;
  /** Taken from anyone standing in it every half second. */
  damage: number;
  /** Seconds until the next half-second tick. */
  tick: number;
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
  | { type: "shot"; from: "player"; player: number; pos: Vec }
  | { type: "hit"; pos: Vec; target: "player" | "enemy"; /** Which player was hit, when one was. */ player?: number; /** Which zombie was hit, so it answers in its own voice. */ id?: number; precision?: boolean; /** The way the blow was travelling, in radians, when something pushed the zombie. */ angle?: number }
  | { type: "melee"; player: number; pos: Vec; aim: number; hit: boolean }
  /** A zombie has started rearing back to bite. `angle` is toward its target and `seconds` how long until it lands. */
  | { type: "bitewind"; id: number; defId: string; pos: Vec; angle: number; seconds: number }
  /** The bite has come down: it hurt the player, or missed because they had stepped clear. */
  | { type: "bite"; id: number; pos: Vec; angle: number; hit: boolean }
  | { type: "wall"; pos: Vec }
  | { type: "kill"; id: number; /** The player credited with it, or null for a nuke or fire with no owner. */ by: number | null; pos: Vec; defId: string; points: number; how: KillHow; /** The way the killing blow was travelling, in radians. Left out for a blast. */ angle?: number }
  | { type: "board"; pos: Vec; kind: "tear" | "fix" | "gone" }
  | { type: "buy"; player: number; pos: Vec; what: "gun" | "ammo" | "door" | "grenade" }
  | { type: "pack"; player: number; pos: Vec; name: string }
  /** The player stepped into a portal and arrived at `to`. */
  | { type: "portal"; player: number; from: Vec; to: Vec; inside: boolean }
  /** The box has been paid: it spins through guns. */
  | { type: "boxspin"; pos: Vec; seconds: number }
  /** The box stopped on a gun, and it is on offer. */
  | { type: "boxland"; pos: Vec; gun: string; name: string }
  /** The player took the gun, or let it go. */
  | { type: "boxtake"; player: number; pos: Vec; gun: string; name: string; taken: boolean }
  /** A frozen zombie broke when the player swapped guns. */
  | { type: "shatter"; pos: Vec; id: number }
  | { type: "perk"; player: number; pos: Vec; perk: PerkId; name: string }
  | { type: "power"; pos: Vec }
  | { type: "log"; id: string; title: string; text: string; first: boolean }
  | { type: "fuse"; pos: Vec; have: number; of: number }
  | { type: "lockdown"; seconds: number }
  | { type: "eggdone"; pos: Vec }
  | { type: "bossrise"; pos: Vec; title: string }
  | { type: "bosswake"; pos: Vec; title: string }
  | { type: "rage"; pos: Vec; phase: number }
  | { type: "roar"; pos: Vec }
  | { type: "charge"; pos: Vec; heading: number }
  | { type: "leapwind"; id: number; pos: Vec; heading: number }
  | { type: "scream"; pos: Vec; radius: number }
  | { type: "puddle"; pos: Vec; radius: number }
  | { type: "slamwind"; pos: Vec; radius: number }
  | { type: "slam"; pos: Vec; radius: number }
  | { type: "bossdown"; pos: Vec; title: string; last: boolean; /** The rounds go on after it: no fuse to take, no bus. */ goesOn?: boolean }
  | { type: "won" }
  /** The bus has taken the players to the Town Square. */
  | { type: "town" }
  | { type: "denied"; player: number; pos: Vec; reason?: "points" | "power" | "fuses" | "owner" }
  | { type: "maxammo" }
  | { type: "carpenter" }
  | { type: "reload"; player: number }
  /** A gun with no reload ran its charge out and is cooling down. */
  | { type: "overheat" }
  | { type: "dry"; player: number }
  | { type: "pickup"; pos: Vec; kind: PickupKind }
  | { type: "wave"; number: number; /** The round is a boss alone, not a pack of sprinters, even when it falls on a hound round. */ finale?: boolean }
  | { type: "nuke"; pos: Vec }
  | { type: "barrel"; pos: Vec }
  | { type: "throw"; player: number; pos: Vec; aim: number }
  /** A spitter has started rearing back; the glob leaves in `seconds`. */
  | { type: "spitwind"; id: number; pos: Vec; angle: number; seconds: number }
  | { type: "spit"; id: number; pos: Vec; angle: number }
  /** A glob landed: on the player, or on a wall or the ground. */
  | { type: "spitburst"; pos: Vec; hit: boolean }
  /** A grenade went off. */
  | { type: "blast"; pos: Vec; radius: number }
  | { type: "burst"; pos: Vec; radius: number }
  /** `flawless` is the bonus paid when nobody was hurt all round. */
  | { type: "waveclear"; number: number; flawless?: number }
  /** A player is down. `dead` follows when the last one goes. */
  | { type: "down"; player: number }
  /** `player` got `target` back on their feet. */
  | { type: "revive"; player: number; target: number; pos: Vec }
  /** Nobody got to `player` in time: they sit out until the next round. */
  | { type: "bleedout"; player: number; pos: Vec }
  /** `player` is back for a new round, beside the party. */
  | { type: "respawn"; player: number; pos: Vec }
  | { type: "dead" };

export interface ProjectileState {
  id: number;
  /** The player who fired it, who is paid for what it hits. */
  owner: number;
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
  /** How many more zombies it can pass through. */
  pierce?: number;
  /** The zombies it has already hit, so a shot that passes through does not hit the same one twice. */
  hitIds?: number[];
  freeze?: number;
  burn?: number;
  /** Always counts as a precision hit. */
  precise?: boolean;
  shape?: ShotShape;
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
  stage: "hunting" | "lockdown" | "boss" | "done";
  /** Seconds of lockdown still to survive. */
  left: number;
  /** Seconds until the next extra zombie is let in during the lockdown, or until the boss rises once it is over. */
  spawnIn: number;
  /** The boss has risen. It is dead when this is set and no boss is alive. */
  bossRisen: boolean;
}

/** A frag in the air or rolling: it goes off when its fuse runs out, wherever it has got to. */
export interface GrenadeState {
  id: number;
  /** The player who threw it. */
  owner: number;
  pos: Vec;
  vel: Vec;
  /** Seconds until it blows. */
  fuse: number;
  /** For drawing: how far it has spun. */
  spin: number;
}

/** What the run has done so far, for the medals. */
export interface RunStats {
  meleeKills: number;
  precisionKills: number;
  /** Kills made by a grenade or a barrel. */
  blastKills: number;
  spitterKills: number;
  /** Rounds in a row finished without a scratch, now and the best this run. */
  flawlessStreak: number;
  bestFlawless: number;
  /** Health lost at the start of the round, so the end of it can say whether any was. */
  damageAtRoundStart: number;
  /** A gun has been upgraded at the Chop Shop at some point. */
  packed: boolean;
}

export interface SimState {
  arena: Arena;
  /** Every wall that blocks right now: the map's walls plus any door still shut. Rebuilt when a door opens. */
  walls: Wall[];
  time: number;
  status: "playing" | "dead" | "won";
  wave: WaveState;
  barricades: BarricadeState[];
  /** Doors the player has paid for. */
  doorsOpen: string[];
  /** The player is in the secret room. Nothing outside moves while they are. */
  secret: boolean;
  /** The mystery box, while it is spinning or holding a gun out. */
  box: BoxState | null;
  /** The generator has been run. A map without one has its machines on from the start. */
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
  /** Everyone in the run, in a fixed order. A solo run has one. */
  players: PlayerState[];
  /** The guns everyone started with, which a player who bleeds out comes back to. */
  loadout: string[];
  enemies: EnemyState[];
  projectiles: ProjectileState[];
  grenades: GrenadeState[];
  spits: SpitState[];
  puddles: PuddleState[];
  pickups: PickupState[];
  barrels: BarrelState[];
  /** What happened during the latest step. Cleared at the start of each step. */
  events: SimEvent[];
  /** Everything the team earned this run, spent or not. */
  score: number;
  kills: number;
  stats: RunStats;
  shotsFired: number;
  shotsHit: number;
  damageTaken: number;
  /** When the run ended, if it has. */
  endedAt: number | null;
  rng: number;
  nextId: number;
}
