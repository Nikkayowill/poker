"use client";

import { useCallback, useEffect, useState } from "react";
import {
  browserPreferenceStorage,
  readStoredPreference,
  writeStoredPreference,
} from "@/lib/profile/stored-preference";

/**
 * A localStorage preference that drives a module outside React. The stored value reaches the module synchronously
 * and React state a tick later, so hydration never sees different markup.
 */
export type PreferenceChangeCause = "restore" | "change";

export function useStoredPreference<T>(options: {
  key: string;
  fallback: T;
  parse: (raw: string | null) => T;
  serialize?: (value: T) => string;
  apply?: (value: T, cause: PreferenceChangeCause) => void;
}): [T, (update: T | ((current: T) => T)) => void] {
  const { key, fallback, parse, serialize, apply } = options;
  const [value, setValue] = useState<T>(fallback);

  useEffect(() => {
    const stored = readStoredPreference(browserPreferenceStorage(), { key, parse });
    apply?.(stored, "restore");
    const timer = window.setTimeout(() => setValue(stored), 0);
    return () => window.clearTimeout(timer);
    // Mount-only by design: this reads the persisted value once, and re-running
    // it would clobber a choice the player has since made in this session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = useCallback(
    (next: T | ((current: T) => T)) => {
      setValue((current) => {
        const resolved =
          typeof next === "function" ? (next as (current: T) => T)(current) : next;
        apply?.(resolved, "change");
        writeStoredPreference(
          browserPreferenceStorage(),
          key,
          serialize ? serialize(resolved) : String(resolved),
        );
        return resolved;
      });
    },
    // Same reasoning as above: these are configuration, not reactive inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );

  return [value, update];
}
