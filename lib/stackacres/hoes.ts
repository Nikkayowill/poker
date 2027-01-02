/**
 * Equipment bought at the General Store. Kinds are kept in step with the CHECK on
 * `homestead_equipment.kind`.
 */

export const STACKACRES_EQUIPMENT = ["steel_hoe", "wide_hoe", "copper_can", "steel_can", "lunch_bag", "binoculars"] as const;

export type StackAcresEquipment = (typeof STACKACRES_EQUIPMENT)[number];

export const STACKACRES_BUYABLE_EQUIPMENT = STACKACRES_EQUIPMENT;

export type StackAcresBuyableEquipment = StackAcresEquipment;

interface StackAcresEquipmentDef {
  label: string;
  blurb: string;
  gold: number;
  tool: "hoe" | "can" | "bag" | "binoculars";
  rowLength: number;
  capacity?: number;
  needs: StackAcresEquipment | null;
}

export const STACKACRES_EQUIPMENT_DEFS: Readonly<Record<StackAcresEquipment, StackAcresEquipmentDef>> = {
  binoculars: {
    label: "Binoculars",
    blurb: "Spot and mark animals in the Deep Woods. Yours to keep.",
    gold: 150,
    tool: "binoculars",
    rowLength: 1,
    needs: null,
  },
  lunch_bag: {
    label: "Lunch Bag",
    blurb: "Carry three meals. Open Lunch in the Farm menu to pack or eat anywhere.",
    gold: 2_000,
    tool: "bag",
    rowLength: 1,
    needs: null,
  },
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

export const HOE_ROW_MAX = 5;
export const HOE_ROW_MIN = 2;

export function hoeRowLength(owned: readonly StackAcresEquipment[]): number {
  return toolRowLength(owned, "hoe");
}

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

interface RowTile {
  tx: number;
  ty: number;
}

const STEP: Readonly<Record<Facing, RowTile>> = {
  up: { tx: 0, ty: -1 },
  down: { tx: 0, ty: 1 },
  left: { tx: -1, ty: 0 },
  right: { tx: 1, ty: 0 },
};

function isStackAcresEquipment(value: unknown): value is StackAcresEquipment {
  return typeof value === "string" && (STACKACRES_EQUIPMENT as readonly string[]).includes(value);
}

export function isStackAcresBuyableEquipment(value: unknown): value is StackAcresBuyableEquipment {
  return typeof value === "string" && (STACKACRES_BUYABLE_EQUIPMENT as readonly string[]).includes(value);
}

export function ownedStackAcresEquipment(rows: readonly unknown[]): StackAcresEquipment[] {
  const have = new Set(rows.filter(isStackAcresEquipment));
  return STACKACRES_EQUIPMENT.filter((kind) => have.has(kind));
}

export function tilesAhead(from: RowTile, facing: Facing, length: number): RowTile[] {
  const step = STEP[facing];
  return Array.from({ length: Math.max(0, length) }, (_, i) => ({ tx: from.tx + step.tx * i, ty: from.ty + step.ty * i }));
}

export function workableRun(row: readonly RowTile[], canWork: (tile: RowTile) => boolean): RowTile[] {
  const run: RowTile[] = [];
  for (const tile of row) {
    if (!canWork(tile)) break;
    run.push(tile);
  }
  return run;
}

export function isStraightRow(tiles: readonly RowTile[]): boolean {
  if (tiles.length < HOE_ROW_MIN || tiles.length > HOE_ROW_MAX) return false;
  const sameRow = tiles.every((tile) => tile.ty === tiles[0].ty);
  const sameColumn = tiles.every((tile) => tile.tx === tiles[0].tx);
  if (sameRow === sameColumn) return false;
  const along = tiles.map((tile) => (sameRow ? tile.tx : tile.ty));
  if (new Set(along).size !== along.length) return false;
  return Math.max(...along) - Math.min(...along) === along.length - 1;
}
