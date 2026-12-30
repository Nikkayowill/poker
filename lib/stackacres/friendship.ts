/**
 * NPC friendship: gifts earn points toward permanent keepsakes, one counted gift per NPC per UTC day. An
 * already-gifted attempt is refused before any item is spent.
 */

import { FISH_SPECIES } from "./fishing";
import { displayName } from "./display-names";
import { FRESH_SUPPLY_CROPS, isMachineItem, type MachineItemId } from "./machine-items";
import type { StoryProgress } from "./story-chapters";

export const FRIENDSHIP_NPCS = [
  "ivy",
  "ray",
  "pierre",
  "ada",
  "bruno",
  "dev",
  "elsie",
  "gemma",
  "jonah",
  "kiko",
  "rhea",
  "vince",
  "yusuf",
  "luis",
  "pablo",
  "quinn",
  "maya",
  "uma",
] as const;

export type NpcId = (typeof FRIENDSHIP_NPCS)[number];

export function isNpcId(value: string): value is NpcId {
  return (FRIENDSHIP_NPCS as readonly string[]).includes(value);
}

type GiftPreference = "loved" | "liked" | "neutral";

const POINTS_BY_PREFERENCE: Readonly<Record<GiftPreference, number>> = {
  loved: 3,
  liked: 2,
  neutral: 1,
};

interface NpcGiftDef {
  label: string;
  preferences: Partial<Record<MachineItemId, GiftPreference>>;
}

const L = "loved" as const;
const K = "liked" as const;

export const NPC_GIFT_CATALOGUE: Readonly<Record<NpcId, NpcGiftDef>> = {
  ivy: { label: displayName("ivy"), preferences: { cake: L, biscuits: L, salad: K, bread: K } },
  ray: { label: displayName("ray"), preferences: { stew: L, meat_pie: L, venison_stew: L, fish_chowder: L, milk: L, eggs: K, bread: K, biscuits: K } },
  pierre: { label: displayName("pierre"), preferences: { tomato: L, bell_pepper: L, prime_venison: L, trout: L, cheese: L, flour: K, bread: K, spinach: K, lettuce: K, stew: K } },
  ada: { label: displayName("ada"), preferences: { pot_pie: L, biscuits: L, cake: L, stew: L, wool_blanket: L, bread: K, salad: K } },
  bruno: { label: displayName("bruno"), preferences: { cake: L, biscuits: L, bread: L, fish_fry: L, fish_chowder: L, tomato: K, corn: K } },
  dev: { label: displayName("dev"), preferences: { pot_pie: L, stew: L, potato: L, corn: L, wool_blanket: L, carrot: K, cabbage: K, green_bean: K } },
  elsie: { label: displayName("elsie"), preferences: { cake: L, biscuits: L, bread: L, milk: K, eggs: K, flour: K } },
  gemma: { label: displayName("gemma"), preferences: { cloth: L, wool_blanket: L, cured_pelt: L, wool: L, biscuits: K } },
  jonah: { label: displayName("jonah"), preferences: { fish_fry: L, fish_chowder: L, meat_pie: L, venison_stew: L, biscuits: L, radish: K, corn: K, potato: K } },
  kiko: { label: displayName("kiko"), preferences: { prime_venison: L, venison_stew: L, trout: L, fish_fry: L, spinach: L, broccoli: L, bell_pepper: L, eggs: K, bread: K } },
  rhea: { label: displayName("rhea"), preferences: { biscuits: L, bread: L, cake: L, stew: L, cheese: K, salad: K } },
  vince: { label: displayName("vince"), preferences: { meat_pie: L, venison_stew: L, pot_pie: L, milk: L, wood: K, cured_pelt: K, potato: K, corn: K } },
  yusuf: { label: displayName("yusuf"), preferences: { fish_fry: L, fish_chowder: L, trout: L, pepper: L, bell_pepper: L, tomato: K, green_bean: K, bread: K } },
  luis: { label: displayName("luis"), preferences: { tomato: L, broccoli: L, green_bean: L, celery: L, eggplant: L, salad: L, bread: K, straw: K } },
  pablo: { label: displayName("pablo"), preferences: { meat_pie: L, biscuits: L, cheese: L, cloth: K, bread: K, potato: K } },
  quinn: { label: displayName("quinn"), preferences: { tomato: L, bell_pepper: L, broccoli: L, corn: L, eggs: L, cheese: L, flour: K, bread: K, trout: K } },
  maya: { label: displayName("maya"), preferences: { flour: L, eggs: L, milk: L, biscuits: K, cake: K } },
  uma: { label: displayName("uma"), preferences: { spinach: L, lettuce: L, radish: L, bread: L, tomato: K, stew: K, wool_blanket: K } },
};

export const GIFTABLE_ITEMS: readonly MachineItemId[] = [
  ...new Set<MachineItemId>([
    "wheat",
    "milk",
    "wool",
    "flour",
    "cheese",
    "cloth",
    "cake",
    ...FISH_SPECIES,
    "fish_fry",
    "fish_chowder",
    "catfish_stew",
    "meat",
    ...FRESH_SUPPLY_CROPS,
    ...Object.values(NPC_GIFT_CATALOGUE).flatMap((def) => Object.keys(def.preferences) as MachineItemId[]),
  ]),
];

export function isGiftableItem(item: MachineItemId): boolean {
  return GIFTABLE_ITEMS.includes(item);
}

export function giftPreference(npc: NpcId, item: MachineItemId): GiftPreference {
  return NPC_GIFT_CATALOGUE[npc].preferences[item] ?? "neutral";
}

export function giftPoints(npc: NpcId, item: MachineItemId): number {
  return POINTS_BY_PREFERENCE[giftPreference(npc, item)];
}

/** Never Gold-valued, sold or traded. Ids are unique across NPCs, so a KeepsakeId alone says who gave it. */
export type KeepsakeId = "pressed_seed_packet" | "grafted_cutting" | "hand_drawn_seed_chart" | "hyperdense_bloom";

interface KeepsakeDef {
  label: string;
  blurb: string;
  icon: string;
}

export const KEEPSAKE_CATALOGUE: Readonly<Record<KeepsakeId, KeepsakeDef>> = {
  pressed_seed_packet: {
    label: "Pressed Seed Packet",
    blurb: "One of the tidy squares from her old greenhouse sim, kept flat between two pieces of glass.",
    icon: "🌱",
  },
  grafted_cutting: {
    label: "Grafted Cutting",
    blurb: "A cross she ran the lookup table on a dozen times before she trusted it to actual soil.",
    icon: "🌿",
  },
  hand_drawn_seed_chart: {
    label: "Hand-Drawn Seed Chart",
    blurb: "Every cross she has ever tried on this farm, charted by hand instead of by table.",
    icon: "🗺️",
  },
  hyperdense_bloom: {
    label: "Hyperdense Bloom",
    blurb: "A flower packed too many pixels tight to exist anywhere but here. She grew it for you.",
    icon: "🌸",
  },
};

interface FriendshipRung {
  points: number;
  keepsake: KeepsakeId;
  title: string;
}

export const FRIENDSHIP_LADDER: Readonly<Record<NpcId, readonly FriendshipRung[]>> = {
  ivy: [
    { points: 9, keepsake: "pressed_seed_packet", title: "Greenhouse Regular" },
    { points: 24, keepsake: "grafted_cutting", title: "Trusted Hand" },
    { points: 45, keepsake: "hand_drawn_seed_chart", title: "Fellow Botanist" },
    { points: 75, keepsake: "hyperdense_bloom", title: "Kindred Sprout" },
  ],
  ray: [],
  pierre: [],
  ada: [],
  bruno: [],
  dev: [],
  elsie: [],
  gemma: [],
  jonah: [],
  kiko: [],
  rhea: [],
  vince: [],
  yusuf: [],
  luis: [],
  pablo: [],
  quinn: [],
  maya: [],
  uma: [],
};

export function rungThresholdsFor(npc: NpcId): readonly number[] {
  return FRIENDSHIP_LADDER[npc].map((rung) => rung.points);
}

/**
 * `claimedRungs` holds indices into that NPC's own FRIENDSHIP_LADDER entry, never titles directly, so a rung's
 * title/reward can change later without disturbing what was already claimed.
 */
export interface StoredFriendship {
  points: number;
  lastGiftedDay: string | null;
  /** Left over from the removed "say hi" point. */
  lastGreetedDay: string | null;
  claimedRungs: readonly number[];
  /** The first gift ever, and the latest one they loved. Null when it was given before these were written down. */
  firstGift: StoredGift | null;
  lovedGift: StoredGift | null;
  /** Null when the database has no column for it yet. */
  storyChapter: number | null;
  storyDay: string | null;
}

export interface StoredGift {
  item: string;
  day: string;
}

export function freshFriendship(): StoredFriendship {
  return {
    points: 0,
    lastGiftedDay: null,
    lastGreetedDay: null,
    claimedRungs: [],
    firstGift: null,
    lovedGift: null,
    storyChapter: 0,
    storyDay: null,
  };
}

/** A gift they remember, and how many days ago it was. */
export interface RememberedGift {
  item: MachineItemId;
  daysAgo: number;
}

function remembered(gift: StoredGift | null, today: string): RememberedGift | null {
  if (!gift || !isMachineItem(gift.item)) return null;
  return { item: gift.item, daysAgo: Math.max(0, Math.round((Date.parse(today) - Date.parse(gift.day)) / 86_400_000)) };
}

export type GiftOutcome = "gifted" | "already-gifted-today";

export interface StackAcresFriendshipView extends StoryProgress {
  giftedToday: boolean;
  title: string | null;
  nextRungPoints: number | null;
  nextRungTitle: string | null;
  keepsakesHeld: readonly KeepsakeId[];
  hasLadder: boolean;
  firstGift: RememberedGift | null;
  lovedGift: RememberedGift | null;
}

/** A request started before UTC midnight can finish after a newer one. Only a later ISO day opens the gate. */
export function friendshipDayUsed(lastDay: string | null, today: string): boolean {
  return lastDay !== null && lastDay >= today;
}

export function friendshipView(npc: NpcId, stored: StoredFriendship, now: Date): StackAcresFriendshipView {
  const ladder = FRIENDSHIP_LADDER[npc];
  const today = now.toISOString().slice(0, 10);
  const nextRungIndex = ladder.findIndex((_, i) => !stored.claimedRungs.includes(i));
  const nextRung = nextRungIndex === -1 ? null : ladder[nextRungIndex];
  const lastClaimed = stored.claimedRungs.length > 0 ? ladder[Math.max(...stored.claimedRungs)] : null;
  return {
    points: stored.points,
    giftedToday: friendshipDayUsed(stored.lastGiftedDay, today),
    title: lastClaimed?.title ?? null,
    nextRungPoints: nextRung?.points ?? null,
    nextRungTitle: nextRung?.title ?? null,
    keepsakesHeld: stored.claimedRungs.flatMap((i) => (ladder[i] ? [ladder[i].keepsake] : [])),
    hasLadder: ladder.length > 0,
    firstGift: remembered(stored.firstGift, today),
    lovedGift: remembered(stored.lovedGift, today),
    storyChapter: stored.storyChapter,
    storyToday: friendshipDayUsed(stored.storyDay, today),
  };
}
