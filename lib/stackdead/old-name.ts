/**
 * StackDead was first called StackStrike. The rename took that name out of the code, the folders and the address.
 * This file is the one place it stays, so that no player loses anything to it: scores and the sound setting saved
 * under the old name move to the new one the first time the game opens, and old links and bookmarks still land
 * on the game. Once old saves and links no longer matter, delete this file and the three lines that use it.
 */
const OLD_NAME = "stackstrike";

/** Old links, bookmarks and shared pictures: the page and every file that was served under it. */
export const OLD_ADDRESS_REDIRECT = {
  source: `/${OLD_NAME}/:path*`,
  destination: "/stackdead/:path*",
  permanent: true,
} as const;

export const PROGRESS_KEY = "stackdead:progress";
export const MUTE_KEY = "stackdead:muted";

type SaveStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Moves what was saved under the old name. A save under the new name wins. Never throws: storage can be blocked. */
export function moveOldSaves(storage: SaveStore | null): void {
  if (!storage) return;
  for (const key of [PROGRESS_KEY, MUTE_KEY]) {
    try {
      const oldKey = key.replace("stackdead", OLD_NAME);
      const old = storage.getItem(oldKey);
      if (old === null) continue;
      if (storage.getItem(key) === null) storage.setItem(key, old);
      storage.removeItem(oldKey);
    } catch {
    }
  }
}
