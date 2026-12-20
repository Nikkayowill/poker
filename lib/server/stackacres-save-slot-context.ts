import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

export const STACKACRES_SAVE_SLOT_COUNT = 3;

const activeSlot = new AsyncLocalStorage<number>();

export function currentStackAcresSaveSlot(): number | null {
  return activeSlot.getStore() ?? null;
}

export function parseStackAcresSaveSlot(value: string | undefined | null): number {
  const slot = Number(value);
  return Number.isInteger(slot) && slot >= 1 && slot <= STACKACRES_SAVE_SLOT_COUNT ? slot : 1;
}

export function withStackAcresSaveSlot<T>(slot: number, run: () => Promise<T>): Promise<T> {
  if (!Number.isInteger(slot) || slot < 1 || slot > STACKACRES_SAVE_SLOT_COUNT) {
    throw new RangeError("Invalid StackAcres save slot.");
  }
  return activeSlot.run(slot, run);
}
