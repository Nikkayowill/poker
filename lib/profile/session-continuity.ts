/** Per-tab state that survives PokerApp unmounting when the player visits another route. */

import type { PlayerProfile } from "@/lib/profile/types";
import type { PreferenceStorage } from "@/lib/profile/stored-preference";

export const SESSION_PROFILE_KEY = "stackchips:session-profile";

export const SESSION_GREETED_KEY = "stackchips:session-greeted";

export const SESSION_ENTRY_OPENED_KEY = "stackchips:entry-opened";

export const PENDING_FRIEND_INVITE_KEY = "stackchips:pending-friend-invite";

/** `window.sessionStorage`, or null wherever it is unavailable or blocked. */
export function browserSessionStorage(): PreferenceStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function isCachedProfile(value: unknown): value is PlayerProfile {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<PlayerProfile>;
  return typeof candidate.id === "string"
    && typeof candidate.displayName === "string"
    && typeof candidate.goldBalance === "number"
    && Number.isFinite(candidate.goldBalance)
    && typeof candidate.isRegistered === "boolean"
    && typeof candidate.equipped === "object"
    && candidate.equipped !== null;
}

export function readCachedProfile(storage: PreferenceStorage | null): PlayerProfile | null {
  if (!storage) return null;
  let raw: string | null;
  try {
    raw = storage.getItem(SESSION_PROFILE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isCachedProfile(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeCachedProfile(
  storage: PreferenceStorage | null,
  profile: PlayerProfile | null,
): void {
  if (!storage) return;
  try {
    if (profile === null) storage.removeItem(SESSION_PROFILE_KEY);
    else storage.setItem(SESSION_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Private-mode Safari and a full quota both throw.
  } finally {
    emitSessionCacheChange();
  }
}

const sessionCacheListeners = new Set<() => void>();

let memoizedRaw: string | null = null;
let memoizedProfile: PlayerProfile | null = null;

function emitSessionCacheChange(): void {
  for (const listener of sessionCacheListeners) listener();
}

/** Subscribes to writes made through this module. Same-tab only, which is the scope of the hint. */
export function subscribeSessionCache(listener: () => void): () => void {
  sessionCacheListeners.add(listener);
  return () => void sessionCacheListeners.delete(listener);
}

export function sessionProfileSnapshot(storage: PreferenceStorage | null): PlayerProfile | null {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(SESSION_PROFILE_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (raw === memoizedRaw) return memoizedProfile;
  memoizedRaw = raw;
  memoizedProfile = readCachedProfile(storage);
  return memoizedProfile;
}

export function serverProfileSnapshot(): PlayerProfile | null {
  return null;
}

/**
 * Read through useSyncExternalStore: a useState initializer would read sessionStorage during hydration and
 * disagree with the server.
 */
export function entryOpenedSnapshot(storage: PreferenceStorage | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(SESSION_ENTRY_OPENED_KEY) === "1";
  } catch {
    return false;
  }
}

export function serverEntryOpenedSnapshot(): boolean {
  return false;
}

export function markEntryOpened(storage: PreferenceStorage | null): void {
  if (!storage) return;
  try {
    storage.setItem(SESSION_ENTRY_OPENED_KEY, "1");
  } catch {
    // Private-mode Safari and a full quota both throw.
  } finally {
    emitSessionCacheChange();
  }
}

/** Shows the sign-in card on the next visit to "/". The guest's own profile and Gold stay as they are. */
export function reopenEntry(storage: PreferenceStorage | null): void {
  if (!storage) return;
  try {
    storage.removeItem(SESSION_ENTRY_OPENED_KEY);
  } catch {
    // Private-mode Safari throws.
  } finally {
    emitSessionCacheChange();
  }
}

export function shouldAnnounceAccountLink(
  storage: PreferenceStorage | null,
  accountId: string,
): boolean {
  if (!storage) return true;
  try {
    return storage.getItem(SESSION_GREETED_KEY) !== accountId;
  } catch {
    return true;
  }
}

export function markAccountLinkAnnounced(
  storage: PreferenceStorage | null,
  accountId: string,
): void {
  if (!storage) return;
  try {
    storage.setItem(SESSION_GREETED_KEY, accountId);
  } catch {
  }
}

/** The pending invite code, or null. Never validated here; redeeming it is the server's job. */
export function readPendingFriendInvite(storage: PreferenceStorage | null): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(PENDING_FRIEND_INVITE_KEY);
  } catch {
    return null;
  }
}

export function writePendingFriendInvite(storage: PreferenceStorage | null, code: string): void {
  if (!storage) return;
  try {
    storage.setItem(PENDING_FRIEND_INVITE_KEY, code);
  } catch {
  }
}

export function clearPendingFriendInvite(storage: PreferenceStorage | null): void {
  if (!storage) return;
  try {
    storage.removeItem(PENDING_FRIEND_INVITE_KEY);
  } catch {
  }
}

/**
 * All keys together: a leftover would show the departing player's name, balance or invite code to whoever signs in
 * next.
 */
export function clearSessionContinuity(storage: PreferenceStorage | null): void {
  if (!storage) return;
  try {
    storage.removeItem(SESSION_PROFILE_KEY);
    storage.removeItem(SESSION_GREETED_KEY);
    storage.removeItem(PENDING_FRIEND_INVITE_KEY);
    storage.removeItem(SESSION_ENTRY_OPENED_KEY);
  } catch {
  } finally {
    emitSessionCacheChange();
  }
}
