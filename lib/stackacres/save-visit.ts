/** What a browser tab and the server agree on about the farm save the tab has open. */

/** The `reason` on a 409 when the tab's save was deleted or replaced. */
export const SAVE_GONE_REASON = "save-gone";

export const STACKACRES_OFFLINE_CACHE_PREFIX = "stackacres-view:";

/** Drops everything this browser keeps for a save that is gone: the offline view, and the fishing book and record,
 *  the hunting journal and the talk memory. All their keys end in the save. `save` is "slot:generation". */
export function dropCachedStackAcresView(save: string): void {
  try {
    // Listed before any is removed: removing one renumbers the rest.
    const keys = Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i));
    for (const key of keys) {
      if (key && /^(stackacres|sa-)/.test(key) && key.endsWith(`:${save}`)) window.localStorage.removeItem(key);
    }
  } catch {
  }
}
