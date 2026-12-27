/** What a browser tab and the server agree on about the farm save the tab has open. */

/** The `reason` on a 409 when the tab's save was deleted or replaced. */
export const SAVE_GONE_REASON = "save-gone";

export const STACKACRES_OFFLINE_CACHE_PREFIX = "stackacres-view:";

/** A player's first slot is their own profile, so it exists before they have ever set foot on it. */
export function neverPlayed(save: { exists: boolean; name: string | null; lastPlayedAt: string | null; farmRevision: number }): boolean {
  return !save.exists || (save.lastPlayedAt === null && save.farmRevision === 0 && save.name === null);
}

/** `save` is "slot:generation". */
export function dropCachedStackAcresView(save: string): void {
  try {
    window.localStorage.removeItem(`${STACKACRES_OFFLINE_CACHE_PREFIX}${save}`);
  } catch {
  }
}
