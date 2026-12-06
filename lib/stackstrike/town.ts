import { TOWN_BLOCKS, TOWN_HEIGHT, TOWN_LAMPS, TOWN_SPAWNS, TOWN_START, TOWN_WIDTH } from "./town-map";
import { PACK } from "./content";
import type { Arena, Block, GrenadeBuy, Lamp, PackMachine, PerkMachine, WallBuy } from "./types";

/**
 * The StackAcres Town Square, run down for the zombies. The picture, the props and the blocked ground come from
 * `town-map.ts`, which `art/stackdead/town_export.py` makes from the StackAcres city map.
 */

const walls: Block[] = TOWN_BLOCKS.map(([x, y, w, h]) => ({ x, y, w, h }));

const lamps: Lamp[] = TOWN_LAMPS.map(([x, y]) => ({ x, y, r: 150 }));

const ROOM = "town";

/** The guns hang on the shop fronts along the top of the square. */
const BUYS: WallBuy[] = [
  { id: "t-shotgun", weaponId: "shotgun", pos: { x: 400, y: 772 }, face: { x: 400, y: 710 }, cost: 1500, ammoCost: 750, room: ROOM },
  { id: "t-smg", weaponId: "smg", pos: { x: 670, y: 772 }, face: { x: 670, y: 710 }, cost: 1000, ammoCost: 500, room: ROOM },
  { id: "t-pistol", weaponId: "pistol", pos: { x: 1260, y: 772 }, face: { x: 1260, y: 710 }, cost: 500, ammoCost: 250, room: ROOM },
];

const GRENADE_BUYS: GrenadeBuy[] = [{ id: "t-frag", pos: { x: 1000, y: 772 }, face: { x: 1000, y: 710 }, room: ROOM }];

/** The perk machines stand on the fronts of the three houses south of the square. */
const PERK_MACHINES: PerkMachine[] = [
  { id: "t-health", perk: "health", pos: { x: 750, y: 1352 }, face: { x: 750, y: 1296 }, room: ROOM },
  { id: "t-reload", perk: "reload", pos: { x: 880, y: 1352 }, face: { x: 880, y: 1296 }, room: ROOM },
  { id: "t-tap", perk: "tap", pos: { x: 1010, y: 1352 }, face: { x: 1010, y: 1296 }, room: ROOM },
  { id: "t-mule", perk: "mule", pos: { x: 1140, y: 1352 }, face: { x: 1140, y: 1296 }, room: ROOM },
];

/** The upgrade machine is on the church wall. */
const PACKS: PackMachine[] = [{ id: "t-pap", pos: { x: 310, y: 1636 }, face: { x: 310, y: 1580 }, cost: PACK.cost, room: ROOM }];

export const TOWN_ARENA: Arena = {
  width: TOWN_WIDTH,
  height: TOWN_HEIGHT,
  walls,
  rooms: [],
  props: [],
  spawns: TOWN_SPAWNS.map(([x, y]) => ({ x, y })),
  lamps,
  buys: BUYS,
  grenadeBuys: GRENADE_BUYS,
  perks: PERK_MACHINES,
  packs: PACKS,
  chapter: 2,
  ground: { key: "town-ground", scale: 1 },
  playerSpawn: { x: TOWN_START[0], y: TOWN_START[1] },
};
