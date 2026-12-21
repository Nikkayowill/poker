"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  firstDaysMark,
  firstDaysStart,
  firstDaysStorageKey,
  firstDaysTaskFor,
  parseFirstDays,
  type FirstDaysState,
} from "@/lib/stackacres/first-days";

/** Tries to hand over Ray's seed pouch this many times before leaving it to the next visit. */
const CLAIM_ATTEMPTS = 3;
const CLAIM_RETRY_MS = 1500;

interface Input {
  profileId: string | null;
  /** The server's first answer to "has Ray's seed pouch been claimed", or null until it gives one (an offline copy never does). */
  starterClaimed: boolean | null;
  /** Asks for Ray's seed pouch. True when the server took it. */
  claimSeeds: () => Promise<boolean>;
  /** The pouch is handed over. */
  onClaimed: () => void;
  /** The specs keep a fresh farm empty-handed unless they ask for the first run. */
  claimOff: boolean;
}

function readSaved(profileId: string): FirstDaysState | null {
  try {
    return parseFirstDays(window.localStorage.getItem(firstDaysStorageKey(profileId)));
  } catch {
    return null;
  }
}

/**
 * A new farm's first days (lib/stackacres/first-days.ts): hands over Ray's seed pouch the moment the farm
 * is known to be new, keeps the first-days list on the device, and ticks it off from actions the server
 * confirmed. Nothing here holds the player: the letter opens when they ask for it.
 */
export function useStackAcresFirstDays({ profileId, starterClaimed, claimSeeds, onClaimed, claimOff }: Input) {
  const [state, setState] = useState<FirstDaysState | null>(null);
  const [letterOpen, setLetterOpen] = useState(false);
  const claiming = useRef(false);
  const latest = useRef({ claimSeeds, onClaimed });
  useEffect(() => {
    latest.current = { claimSeeds, onClaimed };
  });

  // Decided once, from what this device saved or else the server's first answer about the pouch.
  useEffect(() => {
    if (state !== null || !profileId || starterClaimed === null) return;
    const newFarm = starterClaimed === false;
    const timer = window.setTimeout(() => setState((now) => now ?? readSaved(profileId) ?? firstDaysStart(newFarm)), 0);
    return () => window.clearTimeout(timer);
  }, [state, profileId, starterClaimed]);

  // The pouch the opening used to hand over: a new farm gets it straight away, so the seed is in the belt
  // before the player has looked round.
  useEffect(() => {
    if (starterClaimed !== false || claimOff || claiming.current) return;
    claiming.current = true;
    void (async () => {
      for (let attempt = 0; attempt < CLAIM_ATTEMPTS; attempt++) {
        if (await latest.current.claimSeeds()) {
          latest.current.onClaimed();
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, CLAIM_RETRY_MS * (attempt + 1)));
      }
      // Not taken this visit: the next load asks again.
      claiming.current = false;
    })();
  }, [starterClaimed, claimOff]);

  useEffect(() => {
    if (!state || !profileId) return;
    try {
      window.localStorage.setItem(firstDaysStorageKey(profileId), JSON.stringify(state));
    } catch {
      // A browser that will not keep it only forgets the ticks on a reload.
    }
  }, [state, profileId]);

  /** A farm action the server confirmed. */
  const noteAction = useCallback((action: string) => {
    const task = firstDaysTaskFor(action);
    if (task) setState((now) => (now ? firstDaysMark(now, task) : now));
  }, []);

  const openLetter = useCallback(() => {
    setLetterOpen(true);
    setState((now) => (now ? firstDaysMark(now, "letter") : now));
  }, []);
  const closeLetter = useCallback(() => setLetterOpen(false), []);
  const hide = useCallback(() => setState((now) => (now ? { ...now, hidden: true } : now)), []);
  const show = useCallback(() => setState((now) => (now ? { ...now, hidden: false } : now)), []);

  return {
    state,
    letterOpen,
    /** The letter lies on the doorstep until it has been read. */
    letterOnStep: state !== null && !state.done.includes("letter"),
    openLetter,
    closeLetter,
    noteAction,
    hide,
    show,
  };
}
