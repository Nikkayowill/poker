import "server-only";
import { z } from "zod";
import { ArcadeRequestError } from "./arcade-request";
import { SAVE_GONE_REASON } from "@/lib/stackacres/save-visit";
import { AsyncLocalStorage } from "node:async_hooks";

export const STACKACRES_SAVE_SLOT_COUNT = 3;

/** One request's farm save: the generation selected by this tab, and the farm profile it resolved to once looked up. */
interface SaveSlotScope {
  slot: number;
  generation: string;
  farmProfileId?: Promise<string>;
}

const activeSlot = new AsyncLocalStorage<SaveSlotScope>();

export function currentStackAcresSaveSlot() {
  return activeSlot.getStore();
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

export type FarmTarget = { slot: number; generation: string };

export function farmTarget(request: Request): FarmTarget {
  const value = request.headers.get("X-StackAcres-Save");
  if (value === null) return { slot: 1, generation: "" };
  const match = /^([123]):([a-f0-9-]+)$/i.exec(value);
  if (!match || !z.uuid().safeParse(match[2]).success) {
    throw new ArcadeRequestError("Choose a farm again.", 409, { reason: SAVE_GONE_REASON });
  }
  return { slot: Number(match[1]), generation: match[2] };
}

export function withStackAcresSaveSlot<T>(target: FarmTarget, run: () => Promise<T>): Promise<T> {
  return activeSlot.run({ ...target }, run);
}
