import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

export const STACKACRES_SAVE_SLOT_COUNT = 3;

/** One request's farm save: the slot its cookie named, and the farm profile it resolved to once looked up. */
interface SaveSlotScope {
  slot: number;
  farmProfileId?: Promise<string>;
}

const activeSlot = new AsyncLocalStorage<SaveSlotScope>();

export function currentStackAcresSaveSlot(): number | null {
  return activeSlot.getStore()?.slot ?? null;
}

/**
 * The farm profile for this request's slot, looked up at most once per request. One action calls ensureProfile
 * several times (the action, then the view it answers with), and each used to look the slot up again.
 */
export function farmProfileIdForRequest(resolve: () => Promise<string>): Promise<string> {
  const scope = activeSlot.getStore();
  if (!scope) return resolve();
  if (!scope.farmProfileId) {
    const pending = resolve();
    scope.farmProfileId = pending;
    // A failed lookup is not kept, so the next call in the same request tries again.
    pending.catch(() => {
      if (scope.farmProfileId === pending) scope.farmProfileId = undefined;
    });
  }
  return scope.farmProfileId;
}

export function parseStackAcresSaveSlot(value: string | undefined | null): number {
  const slot = Number(value);
  return Number.isInteger(slot) && slot >= 1 && slot <= STACKACRES_SAVE_SLOT_COUNT ? slot : 1;
}

export function withStackAcresSaveSlot<T>(slot: number, run: () => Promise<T>): Promise<T> {
  if (!Number.isInteger(slot) || slot < 1 || slot > STACKACRES_SAVE_SLOT_COUNT) {
    throw new RangeError("Invalid StackAcres save slot.");
  }
  return activeSlot.run({ slot }, run);
}
