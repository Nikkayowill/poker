"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { TopdownArea } from "@/lib/stackacres-td/field";
import type { Point } from "@/lib/stackacres-td/movement";
import {
  TUTORIAL_START,
  TUTORIAL_STEPS,
  parseTutorial,
  serializeTutorial,
  tutorialArrived,
  tutorialFinished,
  tutorialLeadPoint,
  tutorialNext,
  tutorialNote,
  tutorialScreen,
  tutorialSignalFor,
  tutorialStep,
  tutorialStorageKey,
  type TutorialScreen,
  type TutorialState,
} from "@/lib/stackacres/tutorial";
import type { StackAcresWorldApi } from "./world-contract";

/** How often to check whether the player has caught up with Ray while he waits. */
const NEAR_POLL_MS = 250;
/** The maps Ray can be led across; a room is off the route and leaves him to his day. */
const ROUTE_AREAS: readonly TopdownArea[] = ["homestead", "empire", "city", "thicket"];

/** `?tutorial=1` plays Ray's walk-through for anyone, from the start. Read when asked, never at render time on the server. */
function replayRequested(): boolean {
  return new URLSearchParams(window.location.search).get("tutorial") === "1";
}

function readSaved(profileId: string): TutorialState | null {
  try {
    return parseTutorial(window.localStorage.getItem(tutorialStorageKey(profileId)));
  } catch {
    return null;
  }
}

function save(profileId: string, state: TutorialState): void {
  try {
    window.localStorage.setItem(tutorialStorageKey(profileId), serializeTutorial(state));
  } catch {
    // A browser that will not keep it only loses the place on a reload.
  }
}

interface Input {
  /** The farm is up and nothing else (the opening, "make your farmer") is asking for the player. */
  ready: boolean;
  profileId: string | null;
  /** The server's answer to "has this farm seen the opening" the first time it gave one, or null until then. */
  openingSeen: boolean | null;
  /** The specs turn it off for every fresh farm. */
  off: boolean;
  /** Something else has the screen (a hunt is still playing out): Ray holds his words until it is gone. */
  paused: boolean;
  /** The farm's Hunting XP. A farm that has already taken an animal is not asked to again. */
  huntingXp: number;
  world: RefObject<StackAcresWorldApi | null>;
  /** Counts every time a map comes up, so Ray is stood again on a rebuilt one. */
  worldEpoch: number;
}

/**
 * The shell's side of Ray's walk-through (lib/stackacres/tutorial.ts): decides on load whether this farm is
 * owed it, keeps where the player got to, tells the map where to stand Ray, and moves on when the player
 * does what he asked.
 *
 * A farm that has already seen the opening is not owed it, and neither is one that finished or skipped it.
 * A saved place picks up where it left off, `?tutorial=1` and `replay` start it again.
 */
export function useStackAcresTutorial(input: Input) {
  const { ready, profileId, openingSeen, off, paused, huntingXp, world, worldEpoch } = input;
  const [state, setState] = useState<TutorialState | null>(null);
  // True once the farm has been asked whether it is owed the walk-through, whichever way that came out.
  const [settled, setSettled] = useState(false);
  // Decided once per visit, from the first answer the server gave about the opening.
  const decided = useRef(false);
  const wasNewFarm = useRef<boolean | null>(null);

  useEffect(() => {
    if (wasNewFarm.current === null && openingSeen !== null) wasNewFarm.current = openingSeen === false;
  }, [openingSeen]);

  useEffect(() => {
    if (!ready || !profileId || decided.current || wasNewFarm.current === null) return;
    decided.current = true;
    const saved = readSaved(profileId);
    const next = replayRequested() ? TUTORIAL_START : saved ?? (wasNewFarm.current && !off ? TUTORIAL_START : null);
    if (next && !tutorialFinished(next)) setState(next);
    setSettled(true);
  }, [ready, profileId, off, openingSeen]);

  useEffect(() => {
    if (state && profileId) save(profileId, state);
  }, [state, profileId]);

  const running = state !== null && !tutorialFinished(state);
  const step = state && running ? tutorialStep(state) : null;
  const stepId = step?.id ?? null;

  // Where Ray stands, on each map the player might be on, for the step in hand.
  useEffect(() => {
    const api = world.current;
    if (!api) return;
    if (!step) {
      api.setRayLead(null);
      return;
    }
    const leads: Partial<Record<TopdownArea, Point>> = {};
    for (const area of ROUTE_AREAS) {
      const point = tutorialLeadPoint(step, area);
      if (point) leads[area] = point;
    }
    api.setRayLead(leads);
    // The step is the dependency, not the state, so a page turn does not walk him anywhere.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepId, worldEpoch, world]);

  // Waiting at a spot: the player has caught up when they are near him.
  const arriving = running && !paused && state?.phase === "arrive";
  useEffect(() => {
    if (!arriving) return;
    const check = () => {
      if (world.current?.farmerNearRay()) setState((now) => (now ? tutorialArrived(now) : now));
    };
    // Checked straight away as well: a stop at the spot Ray is already standing at, with the player beside him,
    // would otherwise show "Follow Ray back to the field" for a moment before he speaks.
    const first = window.setTimeout(check, 0);
    const timer = window.setInterval(check, NEAR_POLL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [arriving, world]);

  // Ray goes back to his day the moment the walk-through is over.
  useEffect(() => {
    if (state && tutorialFinished(state)) world.current?.setRayLead(null);
  }, [state, world]);

  // A farm that has already taken an animal is not asked to take one again: reading Ray's words is enough, and he moves on.
  const next = useCallback(
    () =>
      setState((now) => {
        if (!now) return now;
        const moved = tutorialNext(now);
        return huntingXp > 0 ? tutorialNote(moved, "hunted") : moved;
      }),
    [huntingXp],
  );

  /** A farm action the server confirmed. Moves on only if it is the thing Ray asked for. */
  const noteAction = useCallback((action: string, result?: { cleanShot?: boolean }) => {
    const signal = tutorialSignalFor(action, result);
    if (signal) setState((now) => (now ? tutorialNote(now, signal) : now));
  }, []);

  const skip = useCallback(() => setState({ step: TUTORIAL_STEPS.length, phase: "arrive", page: 0 }), []);
  const replay = useCallback(() => setState(TUTORIAL_START), []);

  const screen: TutorialScreen = state && running ? tutorialScreen(state) : null;
  return { screen, running, settled, next, skip, replay, noteAction };
}
