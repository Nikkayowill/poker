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
  damage: number;
  fireRate: number;
  range: number;
  projectileSpeed: number;
  magazineSize: number;
  reserve: number;
  reloadDuration: number;
  /** Full cone in radians once the trigger has been held. A single-pellet gun's first shot is dead accurate. */
  spread: number;
  automatic: boolean;
  pellets: number;
  knockback: number;
  stagger: number;
  precision: number;
  upgrade: WeaponUpgrade;
  special?: boolean;
  look?: WeaponLook;
  trait?: WeaponTrait;
}

export interface WeaponTrait {
  pierce?: number;
  fan?: number;
  freeze?: number;
  burn?: number;
  lockOn?: number;
  shape?: ShotShape;
  /** No reload: empty, it locks for `lock` seconds and comes back full; idle, it fills `regen` rounds a second. */
  cooldown?: { lock: number; regen: number };
  stream?: { gap: number };
  tank?: boolean;
}

export type ShotShape = "bolt" | "wave" | "beam" | "flame" | "ice";

export interface WeaponLook {
  projectile: number;
  flash: number;
  shotRate: number;
  shotVolume: number;
  tint: number | null;
}

/** Multipliers on the base gun, so retuning a base gun retunes its upgrade. */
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
  ammoCostMult: number;
  look: WeaponLook;
}

/** The base gun with its upgrade folded in. `id` is always the base gun's, for art and sound. */
export interface HeldWeapon extends WeaponDefinition {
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
  attackRange: number;
  damage: number;
  fireRate: number;
  biteWindup?: number;
  score: number;
  dropChance: number;
  burst?: { radius: number; damage: number };
  leap?: LeapTraits;
  stomp?: StompTraits;
  scream?: ScreamTraits;
  ooze?: OozeTraits;
  /** Armor only counts within `arc` radians either side of where it faces. */
  shield?: { arc: number };
  /** Share of a bullet's damage that gets through: 1 is no armor. Blasts ignore it. */
  armor: number;
  boss?: BossTraits;
  spit?: SpitTraits;
}

export interface LeapTraits {
  minRange: number;
  range: number;
  windup: number;
  speed: number;
  seconds: number;
  damage: number;
  every: number;
}

export interface StompTraits {
  radius: number;
  damage: number;
  windup: number;
  every: number;
  winded: number;
}

export interface ScreamTraits {
  range: number;
  hold: number;
  windup: number;
  every: number;
  adds: number;
  hasteSeconds: number;
  radius: number;
}

export interface OozeTraits {
  radius: number;
  seconds: number;
  damage: number;
}

export interface SpitTraits {
  range: number;
  hold: number;
  windup: number;
  every: number;
  speed: number;
  damage: number;
  radius: number;
}

export interface SpitState {
  id: number;
  pos: Vec;
  vel: Vec;
  left: number;
  damage: number;
  radius: number;
}

/** Fixed health no round scales; Insta-Kill does not end it and nothing staggers or shoves it. */
export interface BossTraits {
  title: string;
  /** The most one blast takes off it, as a share of its full health. */
  blastShare: number;
  /** One more phase for each health share in `at` it falls below; each phase applies the multipliers and drops a Max Ammo. */
  rage: { at: number[]; speed: number; cooldown: number; adds: number };
  roarEvery: number;
  roarSeconds: number;
  adds: number;
  chargeEvery: number;
  windup: number;
  chargeSpeed: number;
  chargeSeconds: number;
  chargeDamage: number;
  winded: number;
  addKinds?: [string, string];
  /** Set `chargeEvery` to Infinity for a boss that never charges. */
  slam?: { every: number; windup: number; radius: number; damage: number; winded: number };
  chain?: number;
  /** A fixed routine in place of the timers: after `gap` seconds of walking, the next of `moves`. */
  script?: { moves: BossMove[]; gap: number };
  /** The slam a pounce ends in. The run is the charge, but it stops where the player stood. */
  pounce?: { radius: number; damage: number };
  quake?: { outer: number; echo: number; damage: number };
  callKinds?: string[];
  keepsGoing?: boolean;
}

export type BossMove = "pounce" | "quake" | "call";

export interface Room {
  id: string;
  rect: Rect;
}

export type WallStyle = "wall" | "crate" | "desk" | "shelf" | "case" | "console" | "machine" | "plant" | "pillar" | "plinth";

export interface Block extends Rect {
  style?: WallStyle;
}

export interface Disc {
  x: number;
  y: number;
  r: number;
  style?: WallStyle;
}

export interface Poly {
  points: Vec[];
  style?: WallStyle;
}

export type Wall = Block | Disc | Poly;

export type PropArt = (typeof WORLD_ART)[number];

/** Only draws: what blocks is in `Arena.walls`. `x`,`y` is the middle of its base. */
export interface Prop {
  art: PropArt;
  x: number;
  y: number;
  scale: number;
  /** Goes when that door is opened. */
  door?: string;
  /** Only shows once that door is open. */
  opens?: string;
  flat?: boolean;
}

export interface Barricade {
  id: string;
  rect: Rect;
  /** Unit vector pointing out into the yard. */
  normal: Vec;
  /** Zombies only come to windows of rooms the player has opened. */
  room: string;
  spawn: Vec;
}

export interface Door {
  id: string;
  rect: Rect;
  cost: number;
  opens: string;
  label: string;
  needsPower?: boolean;
}

export type PerkId = "health" | "reload" | "tap" | "mule";

export interface PerkDefinition {
  id: PerkId;
  name: string;
  cost: number;
  blurb: string;
  color: number;
  /** Sold without power for this much; the rest wait for the generator. */
  earlyCost?: number;
  maxHealthMult?: number;
  reloadMult?: number;
  fireRateMult?: number;
  extraGuns?: number;
}

export interface PerkMachine {
  id: string;
  perk: PerkId;
  pos: Vec;
  face: Vec;
  room: string;
}

export interface Lamp {
  x: number;
  y: number;
  r: number;
  flicker?: boolean;
}

export interface LoreLog {
  id: string;
  title: string;
  text: string;
  pos: Vec;
  room: string;
}

export interface GuardianPlace {
  id: string;
  enemy: string;
  spawn: Vec;
  room: string;
  wake: number;
  fuse: string;
}

export interface FusePlace {
  id: string;
  pos: Vec;
  room: string;
}

export interface EasterEgg {
  fuses: FusePlace[];
  generator: { pos: Vec; face: Vec; room: string };
  /** Dormant until the player pays for the door that opens `room`. */
  boss?: { enemy: string; spawn: Vec; room: string };
  /** Each sleeps on a fuse that cannot be taken until it is dead. The rounds stop while one is awake. */
  guardians?: GuardianPlace[];
  exit?: { pos: Vec; face: Vec; room: string };
}

export interface PackMachine {
  id: string;
  pos: Vec;
  face: Vec;
  cost: number;
  room: string;
}

export interface WallBuy {
  id: string;
  weaponId: string;
  pos: Vec;
  face: Vec;
  cost: number;
  ammoCost: number;
  room: string;
}

export interface GrenadeBuy {
  id: string;
  pos: Vec;
  face: Vec;
  room: string;
}

export interface Arena {
  width: number;
  height: number;
  walls: Wall[];
  rooms: Room[];
  fences?: Rect[];
  props: Prop[];
  spawns: Vec[];
  barrels?: Vec[];
  barricades?: Barricade[];
  doors?: Door[];
  buys?: WallBuy[];
  grenadeBuys?: GrenadeBuy[];
  packs?: PackMachine[];
  perks?: PerkMachine[];
  logs?: LoreLog[];
  egg?: EasterEgg;
  secret?: SecretRoom;
  lamps?: Lamp[];
  startRoom?: string;
  ground?: { key: string; scale: number };
  water?: { x: number; y: number; w: number; h: number; flow: Vec }[];
  /** Only draws: the forest wall is what blocks. */
  fencePieces?: { x: number; y: number; angle: number }[];
  playerSpawn: Vec;
  /** 2 for the Town Square. Left out on the farm. */
  chapter?: number;
}

export interface SecretRoom {
  rect: Rect;
  portal: Vec;
  portalRoom: string;
  arrive: Vec;
  back: Vec;
  returnTo: Vec;
  box: { pos: Vec; face: Vec };
  boxCost: number;
  guns: string[];
}

export interface BoxState {
  owner: number;
  gun: string;
  rolling: number;
  offer: number;
}

export interface PlayerInput {
  move: Vec;
  aim: number;
  fire: boolean;
  reload: boolean;
  interact: boolean;
  selectWeapon: number | null;
  melee: boolean;
  grenade?: boolean;
}

export interface PlayerState {
  /** Its place in `SimState.players`, which never changes: shots, grenades and kills are credited by it. */
  id: number;
  /** Spendable. Points earned over the run are in `score`. */
  points: number;
  score: number;
  kills: number;
  baseHealth: number;
  bleedLeft: number;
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
  tiers: number[];
  perks: PerkId[];
  ammo: number[];
  reserve: number[];
  interactHeld: boolean;
  reloadLeft: number;
  cooldown: number;
  burst: number;
  sinceShot: number;
  grenades: number;
  grenadeCooldown: number;
  /** A gun put away while still cooling: slot, gun, and when it is ready. */
  coolStash?: { slot: number; id: string; until: number };
  hurt: number;
  sinceHurt: number;
  meleeCooldown: number;
  meleeSwing: number;
  moving: boolean;
}

export interface EnemyState {
  id: number;
  defId: string;
  pos: Vec;
  facing: number;
  health: number;
  maxHealth: number;
  cooldown: number;
  hurt: number;
  stagger: number;
  frozen?: number;
  burning?: number;
  /** The player who set it alight, who is paid when the fire kills it. */
  burnBy?: number;
  strike: number;
  pace?: number;
  spitWind?: number;
  spitCooldown?: number;
  move?: { mode: "wind" | "go"; left: number; heading: number; struck: boolean };
  skillIn?: number;
  haste?: number;
  act?: BossAct;
  guard?: string;
  breaching?: string;
  stuck?: number;
  anchor?: Vec;
}

export interface BossAct {
  mode: "dormant" | "walk" | "roar" | "windup" | "charge" | "slam";
  left: number;
  nextRoar: number;
  nextCharge: number;
  heading: number;
  struck: boolean;
  phase: number;
  /** Has woken before, so a second wake makes no banner. */
  woke?: boolean;
  /** A guardian put back to sleep stays asleep until the player has left its wake radius. */
  rearm?: boolean;
  nextSlam?: number;
  /** How far the slam it is winding up reaches, fixed when the wind-up starts. */
  slamRadius?: number;
  chain?: number;
  pounce?: boolean;
  landIn?: number;
  step?: number;
  beat?: number;
  echoIn?: number;
  echoOuter?: number;
}

export interface PuddleState {
  id: number;
  pos: Vec;
  radius: number;
  left: number;
  damage: number;
  tick: number;
}

export type PickupKind = "instakill" | "nuke" | "double" | "maxammo" | "carpenter";

export interface BarrelState {
  id: number;
  home: number;
  pos: Vec;
  health: number;
}

export interface PickupState {
  id: number;
  kind: PickupKind;
  pos: Vec;
  left: number;
}

export type KillHow = "body" | "precision" | "melee";

export type SimEvent =
  | { type: "shot"; from: "player"; player: number; pos: Vec }
  | { type: "hit"; pos: Vec; target: "player" | "enemy";  player?: number;  id?: number; precision?: boolean;  angle?: number }
  | { type: "melee"; player: number; pos: Vec; aim: number; hit: boolean }
  /** A zombie has started rearing back to bite. `angle` is toward its target and `seconds` how long until it lands. */
  | { type: "bitewind"; id: number; defId: string; pos: Vec; angle: number; seconds: number }
  /** The bite has come down: it hurt the player, or missed because they had stepped clear. */
  | { type: "bite"; id: number; pos: Vec; angle: number; hit: boolean }
  | { type: "wall"; pos: Vec }
  | { type: "kill"; id: number;  by: number | null; pos: Vec; defId: string; points: number; how: KillHow;  angle?: number }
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
  | { type: "bossdown"; pos: Vec; title: string; last: boolean;  goesOn?: boolean }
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
  | { type: "wave"; number: number;  finale?: boolean }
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
  owner: number;
  pos: Vec;
  from?: Vec;
  vel: Vec;
  damage: number;
  travelled: number;
  maxRange: number;
  precision: number;
  knockback: number;
  stagger: number;
  tint: number;
  pierce?: number;
  hitIds?: number[];
  freeze?: number;
  burn?: number;
  precise?: boolean;
  shape?: ShotShape;
}

export interface WaveState {
  number: number;
  queue: string[];
  spawnIn: number;
  breakLeft: number;
}

export interface BarricadeState {
  id: string;
  boards: number;
  fix: number;
}

export interface EggState {
  fuses: string[];
  stage: "hunting" | "lockdown" | "boss" | "done";
  left: number;
  spawnIn: number;
  bossRisen: boolean;
}

export interface GrenadeState {
  id: number;
  owner: number;
  pos: Vec;
  vel: Vec;
  fuse: number;
  spin: number;
}

export interface RunStats {
  meleeKills: number;
  precisionKills: number;
  blastKills: number;
  spitterKills: number;
  flawlessStreak: number;
  bestFlawless: number;
  damageAtRoundStart: number;
  packed: boolean;
}

export interface SimState {
  arena: Arena;
  walls: Wall[];
  time: number;
  status: "playing" | "dead" | "won";
  wave: WaveState;
  barricades: BarricadeState[];
  doorsOpen: string[];
  secret: boolean;
  box: BoxState | null;
  power: boolean;
  logs: string[];
  egg: EggState;
  instaLeft: number;
  doubleLeft: number;
  dropsThisWave: number;
  players: PlayerState[];
  loadout: string[];
  enemies: EnemyState[];
  projectiles: ProjectileState[];
  grenades: GrenadeState[];
  spits: SpitState[];
  puddles: PuddleState[];
  pickups: PickupState[];
  barrels: BarrelState[];
  events: SimEvent[];
  score: number;
  kills: number;
  stats: RunStats;
  shotsFired: number;
  shotsHit: number;
  damageTaken: number;
  endedAt: number | null;
  rng: number;
  nextId: number;
}
