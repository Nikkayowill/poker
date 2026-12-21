/**
 * Checking and comparing looks. Pure: the server runs `normalizeLook` on every
 * save so a request can only ever name things the catalogue has, in colours
 * they come in, on a body they are drawn for, and paid items the player owns.
 */

import {
  OPTIONAL_SLOTS,
  OUTFIT_SLOTS,
  WARDROBE_SLOTS,
  type FarmerLook,
  type FarmerWardrobeState,
  type WardrobeBody,
  type WardrobeCatalogue,
  type WardrobeItem,
  type WardrobePick,
  type WardrobeSlot,
} from "./types";

/** How an owned paid item is recorded in player_cosmetics. */
export function wardrobeCosmeticId(itemId: string): string {
  return `farmer:${itemId}`;
}

export function wardrobeItem(catalogue: WardrobeCatalogue, id: string): WardrobeItem | null {
  return catalogue.items.find((item) => item.id === id) ?? null;
}

/** Items that go in a slot on a body, in catalogue order. */
export function itemsFor(catalogue: WardrobeCatalogue, slot: WardrobeSlot, body: WardrobeBody): WardrobeItem[] {
  return catalogue.items.filter((item) => item.slot === slot && item.bodies.includes(body));
}

/** Whether the player may wear it: free, bought, or earned through Town Revival (./earned.ts). An earned-only
 *  piece has no price and is wearable only once earned. */
export function isWearable(item: WardrobeItem, owned: ReadonlySet<string>): boolean {
  if (item.earned) return owned.has(wardrobeCosmeticId(item.id));
  return item.price === null || owned.has(wardrobeCosmeticId(item.id));
}

/** Whether an item can be worn in a colour: one of the colours it ships in. */
export function colourAllowed(item: WardrobeItem, colour: unknown): colour is string {
  return typeof colour === "string" && item.colours.includes(colour);
}

function isBody(value: unknown): value is WardrobeBody {
  return value === "male" || value === "female";
}

function pickOf(raw: unknown): { item: unknown; colour: unknown } | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  return { item: record.item, colour: record.colour };
}

/**
 * A look the catalogue can draw and this player may wear, or null. `owned`
 * holds player_cosmetics ids; pass `null` to skip the ownership check (a try-on
 * preview, never a save).
 */
export function normalizeLook(
  raw: unknown,
  catalogue: WardrobeCatalogue,
  owned: ReadonlySet<string> | null,
): FarmerLook | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (!isBody(record.body)) return null;
  const body = record.body;
  const picksRaw = record.picks;
  if (!picksRaw || typeof picksRaw !== "object") return null;
  const picks = {} as Record<WardrobeSlot, WardrobePick>;
  for (const slot of WARDROBE_SLOTS) {
    const given = (picksRaw as Record<string, unknown>)[slot];
    // A look saved before a slot existed has no pick for it: that is "none".
    const pick = given === undefined && OPTIONAL_SLOTS.includes(slot) ? { item: null, colour: null } : pickOf(given);
    if (!pick) return null;
    if (pick.item === null) {
      if (!OPTIONAL_SLOTS.includes(slot)) return null;
      picks[slot] = { item: null, colour: null };
      continue;
    }
    if (typeof pick.item !== "string") return null;
    const item = wardrobeItem(catalogue, pick.item);
    if (!item || item.slot !== slot || !item.bodies.includes(body)) return null;
    if (owned && !isWearable(item, owned)) return null;
    if (item.colours.length === 0) {
      if (pick.colour !== null && pick.colour !== undefined) return null;
      picks[slot] = { item: item.id, colour: null };
      continue;
    }
    if (!colourAllowed(item, pick.colour)) return null;
    picks[slot] = { item: item.id, colour: pick.colour };
  }
  return { body, picks };
}

/** A stable key for a look: equal looks, equal keys. Used to cache baked sheets. */
export function lookKey(look: FarmerLook): string {
  return [look.body, ...WARDROBE_SLOTS.map((slot) => `${slot}=${look.picks[slot].item ?? "-"}/${look.picks[slot].colour ?? "-"}`)].join(".");
}

export function sameLook(a: FarmerLook, b: FarmerLook): boolean {
  return lookKey(a) === lookKey(b);
}

/**
 * Switching body keeps every pick the new body can wear and swaps the rest
 * for that slot's first item (or none, where none is allowed).
 */
export function withBody(look: FarmerLook, body: WardrobeBody, catalogue: WardrobeCatalogue): FarmerLook {
  const picks = { ...look.picks };
  for (const slot of WARDROBE_SLOTS) {
    const current = picks[slot].item ? wardrobeItem(catalogue, picks[slot].item!) : null;
    if (!current || current.bodies.includes(body)) continue;
    const first = itemsFor(catalogue, slot, body).find((item) => item.price === null);
    picks[slot] = OPTIONAL_SLOTS.includes(slot) || !first ? { item: null, colour: null } : { item: first.id, colour: first.colours[0] ?? null };
  }
  return { body, picks };
}

/** Wearing another item in a slot: keeps the colour if the new item comes in it. */
export function withItem(look: FarmerLook, slot: WardrobeSlot, item: WardrobeItem | null): FarmerLook {
  const colour = look.picks[slot].colour;
  const pick: WardrobePick = item
    ? { item: item.id, colour: item.colours.length === 0 ? null : colour && colourAllowed(item, colour) ? colour : item.colours[0] }
    : { item: null, colour: null };
  return { ...look, picks: { ...look.picks, [slot]: pick } };
}

export function withColour(look: FarmerLook, slot: WardrobeSlot, colour: string): FarmerLook {
  return { ...look, picks: { ...look.picks, [slot]: { ...look.picks[slot], colour } } };
}

/** A fresh wardrobe: today's farmer and empty outfit slots. */
export function startingWardrobe(catalogue: WardrobeCatalogue): FarmerWardrobeState {
  return { look: catalogue.defaultLook, outfits: Array.from({ length: OUTFIT_SLOTS }, () => null) };
}

/**
 * The look with each piece that can't be worn here swapped for what that slot
 * starts with, keeping everything else. A piece Town Revival earned on one farm
 * save is not worn on another until it is earned there too, but the farmer
 * keeps their body, hair and the rest of the outfit.
 */
export function wearableLook(look: FarmerLook, catalogue: WardrobeCatalogue, owned: ReadonlySet<string>): FarmerLook {
  const picks = { ...look.picks };
  for (const slot of WARDROBE_SLOTS) {
    const id = picks[slot].item;
    const item = id ? wardrobeItem(catalogue, id) : null;
    if (!item || isWearable(item, owned)) continue;
    const start = catalogue.defaultLook.picks[slot];
    const startItem = start.item ? wardrobeItem(catalogue, start.item) : null;
    if (startItem && startItem.bodies.includes(look.body) && isWearable(startItem, owned)) {
      picks[slot] = start;
      continue;
    }
    const free = itemsFor(catalogue, slot, look.body).find((candidate) => !candidate.earned && candidate.price === null);
    picks[slot] = OPTIONAL_SLOTS.includes(slot) || !free ? { item: null, colour: null } : { item: free.id, colour: free.colours[0] ?? null };
  }
  return { body: look.body, picks };
}

/**
 * A stored wardrobe read back, with anything the catalogue no longer has
 * dropped: a bad look becomes the default, a bad outfit an empty slot. A farm
 * always loads.
 *
 * With `owned`, what is returned is what can be worn here: a piece not owned in
 * this save is swapped out of the look and the outfits (`wearableLook`). Pass
 * `null` to read the wardrobe as stored, for writing back: a piece earned on
 * another save stays in it.
 */
export function readWardrobe(raw: unknown, catalogue: WardrobeCatalogue, owned: ReadonlySet<string> | null): FarmerWardrobeState {
  const start = startingWardrobe(catalogue);
  if (!raw || typeof raw !== "object") return start;
  const record = raw as Record<string, unknown>;
  const here = (value: unknown): FarmerLook | null => {
    const stored = normalizeLook(value, catalogue, null);
    return stored && owned ? wearableLook(stored, catalogue, owned) : stored;
  };
  const look = here(record.look) ?? start.look;
  const saved = Array.isArray(record.outfits) ? record.outfits : [];
  const outfits = start.outfits.map((_, index) => (saved[index] == null ? null : here(saved[index])));
  return { look, outfits };
}
