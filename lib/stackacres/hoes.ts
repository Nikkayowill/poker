/**
 * Better hoes and watering cans, and the row of beds they work.
 *
 * A tool a player owns is a fact about the account, bought once and kept. Each
 * hoe breaks, and sows, a straight row of beds in one press instead of one at a
 * time: the Steel Hoe three, the Wide Hoe five. The cans match them: the Copper
 * Can waters three beds in a row and the Steel Can five, and each holds more
 * water than the one before (see ./water-can.ts). Gold leaves once, at the
 * Supply Store, and never again: working beds with them costs nothing more than
 * doing the same by hand.
 *
 * Kept in step with the CHECK on `homestead_equipment.kind`.
 *
 * Pure, so the server and the client share the row rule (hoes.test.ts).
 */

export const STACKACRES_EQUIPMENT = ["steel_hoe", "wide_hoe", "copper_can", "steel_can"] as const;

export type StackAcresEquipment = (typeof STACKACRES_EQUIPMENT)[number];

/** Everything here is sold; the two lists were different when a combine was allowed but not for sale. */
export const STACKACRES_BUYABLE_EQUIPMENT = STACKACRES_EQUIPMENT;

export type StackAcresBuyableEquipment = StackAcresEquipment;

export interface StackAcresEquipmentDef {
  label: string;
  /** One line saying what owning it does. */
  blurb: string;
  gold: number;
  /** Which tool this is a better one of. A hoe's row and a can's row are counted apart. */
  tool: "hoe" | "can";
  /** Beds worked in a row by one press, counting the one in front. */
  rowLength: number;
  /** Water the can holds. Only on a can. */
  capacity?: number;
  /** The hoe that has to be owned first, or null for the first rung. */
  needs: StackAcresEquipment | null;
}

export const STACKACRES_EQUIPMENT_DEFS: Readonly<Record<StackAcresEquipment, StackAcresEquipmentDef>> = {
  steel_hoe: {
    label: "Steel Hoe",
    blurb: "Breaks and sows three beds in a row with one press.",
    gold: 4_000,
    tool: "hoe",
    rowLength: 3,
    needs: null,
  },
  wide_hoe: {
    label: "Wide Hoe",
    blurb: "Breaks and sows five beds in a row with one press.",
    gold: 15_000,
    tool: "hoe",
    rowLength: 5,
    needs: "steel_hoe",
  },
  copper_can: {
    label: "Copper Watering Can",
    blurb: "Holds 70 water and waters three beds in a row with one press.",
    gold: 3_000,
    tool: "can",
    rowLength: 3,
    capacity: 70,
    needs: null,
  },
  steel_can: {
    label: "Steel Watering Can",
    blurb: "Holds 120 water and waters five beds in a row with one press.",
    gold: 12_000,
    tool: "can",
    rowLength: 5,
    capacity: 120,
    needs: "copper_can",
  },
};

/** The longest row any hoe or can works: what a `place-soil-tile` request may name. */
export const HOE_ROW_MAX = 5;
export const HOE_ROW_MIN = 2;

/** How many beds one press works with these hoes in the shed. One when there is none. */
export function hoeRowLength(owned: readonly StackAcresEquipment[]): number {
  return toolRowLength(owned, "hoe");
}

/** How many beds one pour waters with these cans in the shed. One when there is none. */
export function canRowLength(owned: readonly StackAcresEquipment[]): number {
  return toolRowLength(owned, "can");
}

function toolRowLength(owned: readonly StackAcresEquipment[], tool: "hoe" | "can"): number {
  return owned.reduce((best, kind) => {
    const def = STACKACRES_EQUIPMENT_DEFS[kind];
    return def.tool === tool ? Math.max(best, def.rowLength) : best;
  }, 1);
}

export const HOE_NEEDED = "You need a better hoe to work a whole row.";
export const HOE_ROW_TOO_LONG = "Your hoe doesn't reach that many beds.";
export const HOE_ROW_NOT_STRAIGHT = "A hoe works a row in one straight line.";

export type Facing = "up" | "down" | "left" | "right";

export interface RowTile {
  tx: number;
  ty: number;
}

const STEP: Readonly<Record<Facing, RowTile>> = {
  up: { tx: 0, ty: -1 },
  down: { tx: 0, ty: 1 },
  left: { tx: -1, ty: 0 },
  right: { tx: 1, ty: 0 },
};

export function isStackAcresEquipment(value: unknown): value is StackAcresEquipment {
  return typeof value === "string" && (STACKACRES_EQUIPMENT as readonly string[]).includes(value);
}

export function isStackAcresBuyableEquipment(value: unknown): value is StackAcresBuyableEquipment {
  return typeof value === "string" && (STACKACRES_BUYABLE_EQUIPMENT as readonly string[]).includes(value);
}

/** What a farm owns, in catalogue order, from the stored rows. Unknown or repeated names are dropped. */
export function ownedStackAcresEquipment(rows: readonly unknown[]): StackAcresEquipment[] {
  const have = new Set(rows.filter(isStackAcresEquipment));
  return STACKACRES_EQUIPMENT.filter((kind) => have.has(kind));
}

/** `length` beds in a line, starting with `from` and running the way he faces. */
export function tilesAhead(from: RowTile, facing: Facing, length: number): RowTile[] {
  const step = STEP[facing];
  return Array.from({ length: Math.max(0, length) }, (_, i) => ({ tx: from.tx + step.tx * i, ty: from.ty + step.ty * i }));
}

/** The beds from the front of `row` up to the first one that cannot be worked. */
export function workableRun(row: readonly RowTile[], canWork: (tile: RowTile) => boolean): RowTile[] {
  const run: RowTile[] = [];
  for (const tile of row) {
    if (!canWork(tile)) break;
    run.push(tile);
  }
  return run;
}

/**
 * Whether these beds are one straight, unbroken row: all on one line, none
 * named twice, no gaps. Order does not matter. What the server holds a
 * `tiles` request to, so a forged list cannot work beds scattered over the farm.
 */
export function isStraightRow(tiles: readonly RowTile[]): boolean {
  if (tiles.length < HOE_ROW_MIN || tiles.length > HOE_ROW_MAX) return false;
  const sameRow = tiles.every((tile) => tile.ty === tiles[0].ty);
  const sameColumn = tiles.every((tile) => tile.tx === tiles[0].tx);
  if (sameRow === sameColumn) return false;
  const along = tiles.map((tile) => (sameRow ? tile.tx : tile.ty));
  if (new Set(along).size !== along.length) return false;
  return Math.max(...along) - Math.min(...along) === along.length - 1;
}
