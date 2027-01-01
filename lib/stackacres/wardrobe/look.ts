/**
 * Checking and comparing looks. The server runs `normalizeLook` on every save, so a request can only name pieces
 * the catalogue has and the player owns.
 */

import { colourAllowed } from "./lpc/look";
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

export function wardrobeCosmeticId(itemId: string): string {
  return `farmer:${itemId}`;
}

export function wardrobeItem(catalogue: WardrobeCatalogue, id: string): WardrobeItem | null {
  return catalogue.items.find((item) => item.id === id) ?? null;
}

export function itemsFor(catalogue: WardrobeCatalogue, slot: WardrobeSlot, body: WardrobeBody): WardrobeItem[] {
  return catalogue.items.filter((item) => item.slot === slot && item.bodies.includes(body));
}

export function isWearable(item: WardrobeItem, owned: ReadonlySet<string>): boolean {
  if (item.earned) return owned.has(wardrobeCosmeticId(item.id));
  return item.price === null || owned.has(wardrobeCosmeticId(item.id));
}

export { colourAllowed };

function isBody(value: unknown): value is WardrobeBody {
  return value === "male" || value === "female";
}

function pickOf(raw: unknown): { item: unknown; colour: unknown } | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  return { item: record.item, colour: record.colour };
}

/** `owned` holds player_cosmetics ids; pass `null` to skip the ownership check (a try-on preview, never a save). */
export function normalizeLook(
  raw: unknown,
  catalogue: WardrobeCatalogue,
  owned: ReadonlySet<string> | null,
): FarmerLook | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (!isBody(record.body)) return null;
  const body = record.body;
  if (!record.picks || typeof record.picks !== "object") return null;
  const picksRaw = { ...record.picks } as Record<string, unknown>;
  // The first LPC preview also offered these under their generator IDs. Resolve them
  // before validating so an old selection keeps its colour and the same ownership rules.
  for (const slot of ["hair", "hat", "top"] as const) {
    const pick = pickOf(picksRaw[slot]);
    if (typeof pick?.item !== "string") continue;
    const id = catalogue.aliases?.[pick.item];
    if (typeof id !== "string") continue;
    const target = slot === "top" ? "outfit" : slot;
    if (wardrobeItem(catalogue, id)?.slot !== target) return null;
    if (slot === "top") delete picksRaw.top;
    picksRaw[target] = { ...pick, item: id };
  }
  const picks = {} as Record<WardrobeSlot, WardrobePick>;
  for (const slot of WARDROBE_SLOTS) {
    const given = picksRaw[slot];
    // A look saved before a slot existed has no pick for it: that is "none".
    const pick = given === undefined && OPTIONAL_SLOTS.includes(slot) ? { item: null, colour: null } : pickOf(given);
    if (!pick) return null;
    if (pick.item === null) {
      if (!OPTIONAL_SLOTS.includes(slot)) return null;
      if (slot === "hat") picks[slot] = { item: null, colour: null };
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

export function lookKey(look: FarmerLook): string {
  return [look.body, ...WARDROBE_SLOTS.map((slot) => `${slot}=${look.picks[slot]?.item ?? "-"}/${look.picks[slot]?.colour ?? "-"}`)].join(".");
}

export function sameLook(a: FarmerLook, b: FarmerLook): boolean {
  return lookKey(a) === lookKey(b);
}

export function withBody(look: FarmerLook, body: WardrobeBody, catalogue: WardrobeCatalogue): FarmerLook {
  const picks = { ...look.picks };
  for (const slot of WARDROBE_SLOTS) {
    const current = picks[slot]?.item;
    if (!current || wardrobeItem(catalogue, current)?.bodies.includes(body)) continue;
    const fallback = catalogue.defaultLook.picks[slot];
    picks[slot] = OPTIONAL_SLOTS.includes(slot) ? { item: null, colour: null } : fallback ?? { item: null, colour: null };
  }
  return { body, picks };
}

export function withItem(look: FarmerLook, slot: WardrobeSlot, item: WardrobeItem | null): FarmerLook {
  const colour = look.picks[slot]?.colour;
  const pick: WardrobePick = item
    ? { item: item.id, colour: item.colours.length === 0 ? null : colour && colourAllowed(item, colour) ? colour : item.colours[0] }
    : { item: null, colour: null };
  const picks = { ...look.picks, [slot]: pick };
  if (slot === "outfit") {
    delete picks.top;
    delete picks.bottom;
  }
  return { ...look, picks };
}

export function withColour(look: FarmerLook, slot: WardrobeSlot, colour: string): FarmerLook {
  return { ...look, picks: { ...look.picks, [slot]: { item: look.picks[slot]?.item ?? null, colour } } };
}

function startingWardrobe(catalogue: WardrobeCatalogue): FarmerWardrobeState {
  return { look: catalogue.defaultLook, outfits: Array.from({ length: OUTFIT_SLOTS }, () => null) };
}

function wearableLook(look: FarmerLook, catalogue: WardrobeCatalogue, owned: ReadonlySet<string>): FarmerLook {
  const picks = { ...look.picks };
  for (const slot of WARDROBE_SLOTS) {
    const id = picks[slot]?.item;
    const item = id ? wardrobeItem(catalogue, id) : null;
    if (!item || isWearable(item, owned)) continue;
    const start = catalogue.defaultLook.picks[slot];
    const startItem = start?.item ? wardrobeItem(catalogue, start.item) : null;
    if (start && startItem && startItem.bodies.includes(look.body) && isWearable(startItem, owned)) {
      picks[slot] = start;
      continue;
    }
    const free = itemsFor(catalogue, slot, look.body).find((candidate) => !candidate.earned && candidate.price === null);
    picks[slot] = OPTIONAL_SLOTS.includes(slot) || !free ? { item: null, colour: null } : { item: free.id, colour: free.colours[0] ?? null };
  }
  return { body: look.body, picks };
}

/**
 * Drops anything the catalogue no longer has. With `owned`, pieces not owned on this save are swapped out; pass
 * `null` to read it as stored for writing back, or a piece earned on another save is lost.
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
