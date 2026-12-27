export interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function parseEnabledFlag(raw: string | null): boolean {
  return raw !== "false";
}

export function readStoredPreference<T>(
  storage: PreferenceStorage | null,
  options: { key: string; parse: (raw: string | null) => T },
): T {
  if (!storage) return options.parse(null);
  return options.parse(storage.getItem(options.key));
}

export function writeStoredPreference(
  storage: PreferenceStorage | null,
  key: string,
  value: string,
): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // Private-mode Safari and a full quota both throw.
  }
}

/** `window.localStorage`, or null wherever it is unavailable or blocked. */
export function browserPreferenceStorage(): PreferenceStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
