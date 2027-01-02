/**
 * Who in town buys what. Stone is not sold: buildings and town repairs need it.
 */

import type { MachineItemId } from "./machine-items";

export const MARKET_BOOTH_LOCATION = "at the Farmers’ Market in Town Square";

export const TOWN_BUYER_IDS = ["grain-elevator", "general-store", "market-booth", "sale-barn"] as const;
export type TownBuyerId = (typeof TOWN_BUYER_IDS)[number];

interface TownBuyerDef {
  readonly npc: string;
  readonly name: string;
  readonly place: string;
  readonly title: string;
  readonly greeting: string;
  readonly buys: string;
}

export const TOWN_BUYERS: Readonly<Record<TownBuyerId, TownBuyerDef>> = {
  "grain-elevator": {
    npc: "gus",
    name: "Gus",
    place: "the grain elevator",
    title: "Grain Elevator",
    greeting: "Grain is bought by the load at the counter: wheat, corn, flour and feed.",
    buys: "grain",
  },
  "general-store": {
    npc: "iris",
    name: "Iris",
    place: "the general store",
    title: "General Store",
    greeting: "Farm supplies, tools and hunting gear.",
    buys: "",
  },
  "market-booth": {
    npc: "iris",
    name: "Market shoppers",
    place: "your market booth",
    title: "Market Booth",
    greeting: "Sell produce, fish, animal goods and crafted goods to shoppers.",
    buys: "eggs, milk and garden goods",
  },
  "sale-barn": {
    npc: "hank",
    name: "Hank",
    place: "the sale barn",
    title: "Sale Barn",
    greeting: "Buy one young, raise it fat, and sell it back here by weight.",
    buys: "hogs and steers",
  },
};

const GRAIN: TownBuyerId = "grain-elevator";
const STORE: TownBuyerId = "market-booth";

const ITEM_BUYER: Readonly<Record<MachineItemId, TownBuyerId | null>> = {
  wheat: GRAIN,
  straw: null,
  corn: GRAIN,
  flour: GRAIN,
  cattle_feed: GRAIN,
  eggs: STORE,
  milk: STORE,
  wool: STORE,
  lettuce: STORE,
  spinach: STORE,
  radish: STORE,
  onion: STORE,
  carrot: STORE,
  potato: STORE,
  cabbage: STORE,
  broccoli: STORE,
  pepper: STORE,
  bell_pepper: STORE,
  celery: STORE,
  green_bean: STORE,
  tomato: STORE,
  eggplant: STORE,
  cheese: STORE,
  cloth: STORE,
  cake: STORE,
  bread: STORE,
  stew: STORE,
  salad: STORE,
  biscuits: STORE,
  pot_pie: STORE,
  coleslaw: STORE,
  wool_blanket: STORE,
  meat_pie: STORE,
  venison_stew: STORE,
  cured_pelt: STORE,
  fish_fry: STORE,
  fish_chowder: STORE,
  catfish_stew: STORE,
  bluegill: STORE,
  perch: STORE,
  trout: STORE,
  bass: STORE,
  carp: STORE,
  walleye: STORE,
  catfish: STORE,
  pike: STORE,
  eel: STORE,
  koi: STORE,
  sturgeon: STORE,
  herring: STORE,
  mackerel: STORE,
  flounder: STORE,
  striped_bass: STORE,
  snapper: STORE,
  pufferfish: STORE,
  squid: STORE,
  tuna: STORE,
  marlin: STORE,
  meat: STORE,
  prime_venison: STORE,
  pelt: STORE,
  hunting_tag: null,
  wood: STORE,
  stone: null,
};

export function isTownBuyer(value: string): value is TownBuyerId {
  return (TOWN_BUYER_IDS as readonly string[]).includes(value);
}

export function townBuyerFor(item: MachineItemId): TownBuyerId | null {
  return ITEM_BUYER[item];
}

export function buyerTakes(buyer: TownBuyerId, item: MachineItemId): boolean {
  return ITEM_BUYER[item] === buyer;
}

export function itemsBoughtBy(buyer: TownBuyerId): MachineItemId[] {
  return (Object.keys(ITEM_BUYER) as MachineItemId[]).filter((item) => ITEM_BUYER[item] === buyer);
}

const cap = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export function whoBuysLine(item: MachineItemId): string {
  const buyer = townBuyerFor(item);
  if (buyer === null) {
    if (item === "hunting_tag") return "A licence. Nobody in town buys it.";
    return `Nobody in town buys this. Keep it for ${item === "straw" ? "bedding" : "building"}.`;
  }
  if (buyer === "market-booth") return "Sell this from your market booth in Town Square.";
  return `${cap(TOWN_BUYERS[buyer].place)} in town buys this.`;
}
