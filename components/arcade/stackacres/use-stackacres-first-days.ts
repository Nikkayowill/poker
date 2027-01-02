"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RayLesson } from "@/lib/stackacres/ray-story";
import type { Action } from "@/lib/stackacres/farm-actions";
import { isStackAcresCrop } from "@/lib/stackacres/catalogue";
import {
  firstDaysMark,
  firstDaysStorageKey,
  firstDaysTaskFor,
  initialFirstDays,
  nextRayStarterHint,
  parseFirstDays,
  type FirstDaysState,
} from "@/lib/stackacres/first-days";

const CLAIM_ATTEMPTS = 3;
const CLAIM_RETRY_MS = 1500;

interface Input {
  profileId: string | null;
  save: () => string | null;
  starterClaimed: boolean | null;
  claimSeeds: () => Promise<boolean>;
  onClaimed: () => void;
  claimOff: boolean;
}

function readSaved(profileId: string, save: string | null): FirstDaysState | null {
  try {
    const raw = window.localStorage.getItem(firstDaysStorageKey(profileId, save))
      ?? window.localStorage.getItem(firstDaysStorageKey(profileId));
    const from = raw ? (JSON.parse(raw) as { save?: string } | null)?.save : undefined;
    return from === save ? parseFirstDays(raw) : null;
  } catch {
    return null;
  }
}

export function useStackAcresFirstDays({ profileId, save, starterClaimed, claimSeeds, onClaimed, claimOff }: Input) {
  const [state, setState] = useState<FirstDaysState | null>(null);
  const [letterOpen, setLetterOpen] = useState(false);
  const claiming = useRef(false);
  const spoken = useRef<NonNullable<FirstDaysState["spokenHints"]>>([]);
  const latest = useRef({ claimSeeds, onClaimed, save });
  useEffect(() => {
    latest.current = { claimSeeds, onClaimed, save };
  });

  // Wait for the server's first answer before trusting the device's list.
  useEffect(() => {
    if (state !== null || !profileId || starterClaimed === null) return;
    const timer = window.setTimeout(() => {
      const initial = initialFirstDays(starterClaimed, readSaved(profileId, latest.current.save()));
      spoken.current = initial.spokenHints ?? [];
      setState(initial);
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
      claiming.current = false;
    })();
  }, [initialized, starterClaimed, claimOff]);

  useEffect(() => {
    if (!state || !profileId) return;
    try {
      const save = latest.current.save();
      window.localStorage.setItem(firstDaysStorageKey(profileId, save), JSON.stringify({ ...state, save }));
    } catch {
      // A browser that will not keep it only forgets the ticks on a reload.
    }
  }, [state, profileId]);

  const learn = useCallback((lesson: RayLesson) => {
    setState(now => !now || now.rayLessons?.includes(lesson) ? now : { ...now, rayLessons: [...(now.rayLessons ?? []), lesson] });
  }, []);
  const sawNote = useCallback((id: string) => {
    setState(now => !now || now.raySeen?.includes(id) ? now : { ...now, raySeen: [...(now.raySeen ?? []), id] });
  }, []);
  const rest = useCallback((rayRest: boolean) => setState(now => now && { ...now, rayRest }), []);

  const noteAction = useCallback((action: Action, harvest: readonly { item: string; quantity: number }[], felled?: boolean) => {
    if (felled) learn("timber");
    const task = firstDaysTaskFor(action, harvest);
    if (!task) return;
    setState((now) => {
      if (!now) return now;
      const next = firstDaysMark(now, task);
      return action.action === "sell" && action.buyer === "market-booth" && isStackAcresCrop(action.item)
        ? { ...next, soldVegetable: true }
        : next;
    });
  }, [learn]);

  const takeRayHint = useCallback(() => {
    const hint = state && nextRayStarterHint(state, spoken.current);
    if (!hint) return null;
    const spokenHints = [...spoken.current, hint.id];
    spoken.current = spokenHints;
    setState((now) => now && { ...now, spokenHints });
    return hint;
  }, [state]);

  const rememberNews = useCallback((id: string, day: number) => {
    setState((now) => {
      if (!now || now.rayNews?.heard.includes(id)) return now;
      return { ...now, rayNews: { day, heard: [...(now.rayNews?.heard ?? []), id] } };
    });
  }, []);

  const openLetter = useCallback(() => {
    setLetterOpen(true);
    setState((now) => (now ? firstDaysMark(now, "letter") : now));
  }, []);
  const closeLetter = useCallback(() => setLetterOpen(false), []);
  const hide = useCallback(() => setState((now) => (now ? { ...now, hidden: true } : now)), []);
  const show = useCallback(() => setState((now) => (now ? { ...now, hidden: false } : now)), []);

  const praise = useCallback((dish: "loafPraised" | "stewPraised") => setState((now) => (now ? { ...now, [dish]: true } : now)), []);

  return {
    state,
    letterOpen,
    letterOnStep: state !== null && !state.done.includes("letter"),
    openLetter,
    closeLetter,
    noteAction,
    takeRayHint,
    learn, sawNote, rest,
    rememberNews,
    hide,
    show,
    praise,
  };
}
