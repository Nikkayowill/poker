import type {
  Arena,
  Barricade,
  Door,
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
  PerkMachine,
  GrenadeBuy,
  WallBuy,
} from "./types";
import { poly } from "./geometry";
import {
  MAP_BLOCKS,
  MAP_DECOR,
  MAP_DOORS,
  MAP_DRESSING,
  MAP_FENCES,
  MAP_FLAT,
  MAP_HEIGHT,
  MAP_PLANTS,
  MAP_POLYS,
  MAP_ROOMS,
  MAP_STRUCTURES,
  MAP_WATER,
  MAP_WIDTH,
  MAP_WINDOWS,
} from "./arena-map";
import { PACK, BOX } from "./content";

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

/** The farm: where every run starts. Its ground outlines are generated (arena-map.ts); the rest is placed by hand here. */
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
