"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  firstDaysMark,
  firstDaysStorageKey,
  firstDaysTaskFor,
  initialFirstDays,
  parseFirstDays,
  type FirstDaysState,
} from "@/lib/stackacres/first-days";

/** Tries to hand over Ray's seed pouch this many times before leaving it to the next visit. */
const CLAIM_ATTEMPTS = 3;
const CLAIM_RETRY_MS = 1500;

interface Input {
  profileId: string | null;
  /** The open save, "slot:generation". */
  save: () => string | null;
  /** The server's first answer to "has Ray's seed pouch been claimed", or null until it gives one (an offline copy never does). */
  starterClaimed: boolean | null;
  /** Asks for Ray's seed pouch. True when the server took it. */
  claimSeeds: () => Promise<boolean>;
  /** The pouch is handed over. */
  onClaimed: () => void;
  /** The specs keep a fresh farm empty-handed unless they ask for the first run. */
  claimOff: boolean;
}

function readSaved(profileId: string, save: string | null): FirstDaysState | null {
  try {
    const raw = window.localStorage.getItem(firstDaysStorageKey(profileId));
    // Slot 1 keeps its profile id after a delete. A list stamped with another save belongs to a farm that is gone.
    // Lists written before the stamp have none, and are kept.
    const from = raw ? (JSON.parse(raw) as { save?: string } | null)?.save : undefined;
    return from && from !== save ? null : parseFirstDays(raw);
  } catch {
    return null;
  }
}

/**
 * A new farm's first days (lib/stackacres/first-days.ts): hands over Ray's seed pouch the moment the farm
 * is known to be new, keeps the first-days list on the device, and ticks it off from actions the server
 * confirmed. Nothing here holds the player: the letter opens when they ask for it.
 */
export function useStackAcresFirstDays({ profileId, save, starterClaimed, claimSeeds, onClaimed, claimOff }: Input) {
  const [state, setState] = useState<FirstDaysState | null>(null);
  const [letterOpen, setLetterOpen] = useState(false);
  const claiming = useRef(false);
  const latest = useRef({ claimSeeds, onClaimed, save });
  useEffect(() => {
    latest.current = { claimSeeds, onClaimed, save };
  });

  // Wait for the server's first answer before trusting the device's list.
  useEffect(() => {
    if (state !== null || !profileId || starterClaimed === null) return;
    const timer = window.setTimeout(() => {
      const initial = initialFirstDays(starterClaimed, readSaved(profileId, latest.current.save()));
      setState((now) => now ?? initial);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [state, profileId, starterClaimed]);

  // Initialize the list first so a fast claim cannot change the server answer before the timer runs.
  const initialized = state !== null;
  useEffect(() => {
    if (!initialized || starterClaimed !== false || claimOff || claiming.current) return;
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
  }, [initialized, starterClaimed, claimOff]);

  useEffect(() => {
    if (!state || !profileId) return;
    try {
      window.localStorage.setItem(firstDaysStorageKey(profileId), JSON.stringify({ ...state, save: latest.current.save() }));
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
