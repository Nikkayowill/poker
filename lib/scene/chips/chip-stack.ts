import { POT_CHIP_DENOMINATIONS_BB } from "@/lib/game/pot-chips";

export interface ChipUnit {
  denomination: number;
  denominationIndex: number;
}

export function chipBreakdown(amount: number, bigBlind: number, maxChips: number): ChipUnit[] {
  if (!Number.isFinite(amount) || !Number.isFinite(bigBlind)) return [];
  if (amount <= 0 || bigBlind <= 0) return [];
  const cap = Math.max(0, Math.floor(maxChips));
  if (cap === 0) return [];

  const units: ChipUnit[] = [];
  let remaining = amount / bigBlind;
  for (const denomination of POT_CHIP_DENOMINATIONS_BB) {
    const wanted = Math.floor(remaining / denomination);
    if (wanted <= 0) continue;
    const shown = Math.min(wanted, cap - units.length);
    for (let denominationIndex = 0; denominationIndex < shown; denominationIndex += 1) {
      units.push({ denomination, denominationIndex });
    }
    remaining -= wanted * denomination;
    if (units.length >= cap) break;
  }

  if (units.length === 0) {
    units.push({ denomination: POT_CHIP_DENOMINATIONS_BB[POT_CHIP_DENOMINATIONS_BB.length - 1], denominationIndex: 0 });
  }
  return units;
}

export function spraySequence(amount: number, bigBlind: number, maxChips: number): number[] {
  return chipBreakdown(amount, bigBlind, maxChips)
    .map((unit) => unit.denomination)
    .reverse();
}

export const COLUMN_CAP = 9;

const COLUMN_TARGET = 6;

export const MAX_POT_COLUMNS = 6;

export const MAX_POT_CHIPS = MAX_POT_COLUMNS * COLUMN_CAP;

export const MAX_BET_COLUMNS = 3;
export const MAX_BET_CHIPS = MAX_BET_COLUMNS * COLUMN_CAP;

const COLUMN_SPACING = 2.3;
const ROW_SPACING = 2.4;

const MOUND_SHAPES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[0, 0]],
  [[-0.5, 0], [0.5, 0]],
  [[-0.5, 0.5], [0.5, 0.5], [0, -0.5]],
  [[-1, 0.5], [0, 0.5], [1, 0.5], [0, -0.5]],
  [[-1, 0.5], [0, 0.5], [1, 0.5], [-0.5, -0.5], [0.5, -0.5]],
  [[-1, 0.7], [0, 0.7], [1, 0.7], [-0.5, 0], [0.5, 0], [0, -0.7]],
];

export interface StackSlot {
  offsetX: number;
  offsetZ: number;
  index: number;
  column: number;
}

export function columnCount(chipCount: number, maxColumns: number): number {
  if (chipCount <= 0) return 0;
  return Math.min(Math.max(1, Math.ceil(chipCount / COLUMN_TARGET)), maxColumns);
}

export function columnHeights(chipCount: number, columns: number): number[] {
  if (columns <= 0 || chipCount <= 0) return [];
  const base = Math.floor(chipCount / columns);
  let remainder = chipCount - base * columns;
  const heights = new Array<number>(columns).fill(base);
  const centre = (columns - 1) / 2;
  const order = heights
    .map((_, index) => index)
    .sort((a, b) => Math.abs(a - centre) - Math.abs(b - centre) || a - b);
  for (const index of order) {
    if (remainder <= 0) break;
    heights[index] += 1;
    remainder -= 1;
  }
  return heights;
}

export function pileSlots(chipCount: number, chipRadius: number, maxColumns: number): StackSlot[] {
  const count = Math.min(Math.max(0, Math.floor(chipCount)), maxColumns * COLUMN_CAP);
  if (count === 0) return [];
  const columns = columnCount(count, maxColumns);
  const heights = columnHeights(count, columns);
  const shape = MOUND_SHAPES[Math.min(columns, MOUND_SHAPES.length) - 1];

  const slots: StackSlot[] = [];
  for (let column = 0; column < columns; column += 1) {
    const [columnUnit, rowUnit] = shape[Math.min(column, shape.length - 1)];
    for (let index = 0; index < heights[column]; index += 1) {
      slots.push({
        offsetX: columnUnit * COLUMN_SPACING * chipRadius,
        offsetZ: rowUnit * ROW_SPACING * chipRadius,
        index,
        column,
      });
    }
  }
  return slots;
}

const SPREAD_ROW_CHIPS = 8;

export function spreadSlots(chipCount: number, chipRadius: number, maxChips: number): StackSlot[] {
  const count = Math.min(Math.max(0, Math.floor(chipCount)), maxChips);
  if (count === 0) return [];

  const slots: StackSlot[] = [];
  let remaining = count;
  let row = 0;
  while (remaining > 0) {
    const rowCount = Math.min(remaining, SPREAD_ROW_CHIPS);
    remaining -= rowCount;
    const span = (rowCount - 1) * COLUMN_SPACING * chipRadius;
    for (let column = 0; column < rowCount; column += 1) {
      slots.push({
        offsetX: -span / 2 + column * COLUMN_SPACING * chipRadius,
        offsetZ: -row * ROW_SPACING * chipRadius,
        index: 0,
        column,
      });
    }
    row += 1;
  }
  return slots;
}

export function betSlots(chipCount: number, chipRadius: number): StackSlot[] {
  const count = Math.min(Math.max(0, Math.floor(chipCount)), MAX_BET_CHIPS);
  if (count === 0) return [];
  const columns = Math.min(Math.ceil(count / COLUMN_TARGET), MAX_BET_COLUMNS);
  const heights = columnHeights(count, columns);
  const spread = (columns - 1) / 2;

  const slots: StackSlot[] = [];
  for (let column = 0; column < columns; column += 1) {
    for (let index = 0; index < heights[column]; index += 1) {
      slots.push({
        offsetX: (column - spread) * COLUMN_SPACING * chipRadius,
        offsetZ: 0,
        index,
        column,
      });
    }
  }
  return slots;
}
