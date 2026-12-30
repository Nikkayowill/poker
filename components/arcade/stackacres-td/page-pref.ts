"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * A choice a player makes about the controls, kept on this browser and marked on the page for the stylesheet to
 * act on: which side the stick is on, how big the keys are. The first of `values` is how the game starts, and is
 * neither saved nor marked, so the stylesheet's rules for it are simply the rules.
 */
export function pagePref<T extends string>({ storageKey, mark, values }: {
  /** Where it is kept in localStorage. */
  storageKey: string;
  /** Its name on `<html>`'s dataset: `saStick` is written `data-sa-stick`. */
  mark: string;
  values: readonly [T, ...T[]];
}) {
  const [fallback] = values;
  const changed = `${storageKey}-changed`;

  /** A choice the browser would not keep (storage is blocked or full). It holds until the page is closed. */
  let unsaved: T | null = null;

  const read = (): T => {
    if (unsaved !== null) return unsaved;
    try {
      const saved = localStorage.getItem(storageKey);
      return (values as readonly string[]).includes(saved ?? "") ? (saved as T) : fallback;
    } catch {
      return fallback;
    }
  };
  const apply = (value: T): void => {
    if (value === fallback) delete document.documentElement.dataset[mark];
    else document.documentElement.dataset[mark] = value;
  };
  const save = (value: T): void => {
    try {
      if (value === fallback) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, value);
      unsaved = null;
    } catch {
      unsaved = value;
    }
    apply(value);
    window.dispatchEvent(new Event(changed));
  };
  const subscribe = (listener: () => void): (() => void) => {
    window.addEventListener(changed, listener);
    // Another tab of the farm changed it.
    window.addEventListener("storage", listener);
    return () => {
      window.removeEventListener(changed, listener);
      window.removeEventListener("storage", listener);
    };
  };
  const onServer = (): T => fallback;

  return {
    read,
    save,
    /** The saved choice, kept up to date. */
    useValue: (): T => useSyncExternalStore(subscribe, read, onServer),
    /** Keeps the page marked with the saved choice while the farm is up. Mount once. */
    useOnPage: (): void => {
      useEffect(() => {
        const sync = () => apply(read());
        sync();
        const stop = subscribe(sync);
        return () => {
          stop();
          delete document.documentElement.dataset[mark];
        };
      }, []);
    },
  };
}

const hasTouch = () => navigator.maxTouchPoints > 0;
const never = () => false;
const nothingChanges = () => () => undefined;

/** Whether this device has a screen to touch at all. Settings for the thumb controls show only where it does. */
export function useTouchScreen(): boolean {
  return useSyncExternalStore(nothingChanges, hasTouch, never);
}
