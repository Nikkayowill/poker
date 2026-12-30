"use client";

/** What happens once the float is out: asking the server what bit, the fight on the gauge, and landing or losing the fish. Lifted out of the farm screen as it was. */

import { type Dispatch, type SetStateAction, useCallback, useRef } from "react";
import { type CastOut, type StackAcresWorldApi, type TapPoint } from "./world-contract";
import { type Bite, castTier, isFishingNight, rollBite } from "@/lib/stackacres/fishing";
import { recordDaily, utcFishingDay } from "@/lib/stackacres/daily-fishing";
import { HEIRLOOM_UNLOCK, LEGEND_UNLOCK, LEGENDS, onFeedingSpot, recordOuting, recordTag, waterCount } from "@/lib/stackacres/fishing-trips";
import { kindsCaught } from "@/lib/stackacres/fish-log";
import { levelForXp } from "@/lib/stackacres/skills";
import { FISHING_CAST_ENERGY, type StackAcresEnergyAnchor, TOO_TIRED_TO_FISH } from "@/lib/stackacres/energy";
import { serverNow } from "@/lib/stackacres/server-clock";
import { hasEnergyFor } from "@/lib/stackacres/fitness";
import { panelSound, refusedSound } from "@/lib/audio/stackacres-sfx";
import { scoreCatch, startFishingRun } from "@/lib/stackacres/fishing-score";
import { depthTip } from "@/lib/stackacres/fishing-feedback";
import { BITE_PATIENCE_MS, type Replay } from "./farm-screen-shared";
import { type LandedFish } from "./stackacres-catch-card";
import type { FarmActionResult } from "./farm-action-result";
import { type Action } from "@/lib/stackacres/farm-actions";
import type { FishLogEntry } from "@/lib/stackacres/fish-log";
import type { FishingBook } from "@/lib/stackacres/fishing-trips";
import type { FishingRun } from "@/lib/stackacres/fishing-score";
import type { RefObject } from "react";

export interface CatchCardState {
  fish: LandedFish;
  tip: string | null;
  settlementDay: number;
}

interface UseFishingCatchInput {
  tapAnchorRef: RefObject<TapPoint | null>;
  fishLog: Readonly<Partial<Record<"bluegill" | "perch" | "trout" | "bass" | "carp" | "walleye" | "catfish" | "pike" | "eel" | "koi" | "sturgeon" | "herring" | "mackerel" | "flounder" | "striped_bass" | "snapper" | "pufferfish" | "squid" | "tuna" | "marlin", FishLogEntry>>>;
  worldRef: RefObject<StackAcresWorldApi | null>;
  setFighting: Dispatch<SetStateAction<boolean>>;
  skills: Readonly<Record<"farming" | "forestry" | "fishing" | "husbandry" | "hunting" | "fitness", number>>;
  updateBook: (change: (before: FishingBook) => FishingBook) => void;
  energy: StackAcresEnergyAnchor;
  mountedRef: RefObject<boolean>;
  rainy: boolean;
  landedFishRef: RefObject<LandedFish | null>;
  act: (body: Action, options?: { after?: Promise<unknown>; replay?: Replay; }) => Promise<FarmActionResult>;
  setFishingRun: Dispatch<SetStateAction<FishingRun>>;
  fishingRun: FishingRun;
  setCatchCard: Dispatch<SetStateAction<CatchCardState | null>>;
  anglerSaveRef: RefObject<string>;
  baitOnHookRef: RefObject<boolean>;
  farmFetch: (path: string, init?: RequestInit) => Promise<Response>;
  refresh: () => Promise<void>;
}

export function useFishingCatch({
  tapAnchorRef,
  fishLog,
  worldRef,
  setFighting,
  skills,
  updateBook,
  energy,
  mountedRef,
  rainy,
  landedFishRef,
  act,
  setFishingRun,
  fishingRun,
  setCatchCard,
  anglerSaveRef,
  baitOnHookRef,
  farmFetch,
  refresh,
}: UseFishingCatchInput) {
  /** Whether the cast in the water went in baited, whatever the toggle says since. */
  const baitOnCastRef = useRef(false);
  /** What is under the float, on its way from the server (`onWorldCastOut`). */
  const biteAskedRef = useRef<Promise<{ bite: Bite; hookedAt: number } | null> | null>(null);
  /** The cast in the water. The server takes its energy once under this, at the bite or at the landing. */
  const castIdRef = useRef<string | null>(null);
  const onWorldFishHooked = useCallback(
    (at: TapPoint, cast: CastOut) => {
      tapAnchorRef.current = at;
      const conditions = { water: cast.water, depth: cast.depth, bait: baitOnCastRef.current };
      const asked = biteAskedRef.current;
      biteAskedRef.current = null;
      const castId = castIdRef.current ?? undefined;
      castIdRef.current = null;
      const precision = onFeedingSpot(cast.spot, cast.depth, cast.power);
      const heirloom = kindsCaught(fishLog) >= HEIRLOOM_UNLOCK;
      // A conservation challenge. No bite, settlement, inventory or run score.
      if (cast.legend) {
        const legend = LEGENDS[cast.water];
        if (!precision || waterCount(fishLog, cast.water) < LEGEND_UNLOCK) {
          worldRef.current?.endFishingCast("escaped");
          worldRef.current?.floatAt(at, "Missed the fin · Release in gold", "hint");
          return;
        }
        let tagged = false;
        setFighting(true);
        worldRef.current?.startFishingGauge({
          species: legend.species, gear: cast.gear, water: cast.water, hour: cast.hour,
          legend: true, known: true, heirloom, raining: cast.rain, fishingLevel: levelForXp(skills.fishing),
          onLanded: (accuracy) => {
            tagged = true;
            worldRef.current?.endFishingCast("landed");
            updateBook((b) => recordTag(b, cast.water, cast.day, cast.gear, accuracy));
          },
          onClosed: () => {
            setFighting(false);
            if (!tagged) worldRef.current?.endFishingCast("escaped");
            else {
              worldRef.current?.revealCatch(null);
              worldRef.current?.floatAt(at, `${legend.name} · Released`, "gain");
            }
          },
        });
        return;
      }
      // Checked before the fight, so a tired player never lands a fish the server would refuse.
      if (!hasEnergyFor(energy, FISHING_CAST_ENERGY, skills.fitness, serverNow())) {
        worldRef.current?.endFishingCast("escaped");
        refusedSound();
        worldRef.current?.floatAt(at, TOO_TIRED_TO_FISH, "deny");
        return;
      }
      panelSound();
      let landing: Promise<{ caught: LandedFish | null; day: number }> | null = null;
      let accuracy = 0;
      const fight = (known: { bite: Bite; hookedAt?: number }) => {
        if (!mountedRef.current) return;
        setFighting(true);
        worldRef.current?.startFishingGauge({
          species: known.bite.species,
          precision, heirloom,
          gear: cast.gear,
          water: cast.water,
          hour: cast.hour,
          known: known.hookedAt !== undefined && fishLog[known.bite.species] !== undefined,
          firstFish: Object.keys(fishLog).length === 0,
          raining: rainy,
          fishingLevel: levelForXp(skills.fishing),
          onLanded: (result) => {
            accuracy = result;
            worldRef.current?.endFishingCast("landed");
            landedFishRef.current = null;
            landing = act({ action: "catch-fish", ...conditions, cast: cast.power, castId }).then(({ ok }) => {
              // The flight and reveal can cross midnight after the server settles this cast.
              const caught = ok ? landedFishRef.current : null;
              landedFishRef.current = null;
              const day = utcFishingDay(serverNow());
              if (caught && mountedRef.current) {
                updateBook((b) => ({
                  ...recordOuting(b, {
                    fish: caught, accuracy,
                    moment: {
                      bank: cast.bank, day: cast.day, rain: cast.rain, hour: cast.hour, gear: cast.gear,
                      depth: cast.depth, length: caught.length, bait: conditions.bait, precision,
                    },
                  }),
                  daily: recordDaily(b.daily, day, caught),
                }));
              }
              return { caught, day };
            });
          },
          onEscaped: () => {
            worldRef.current?.endFishingCast("escaped");
            setFishingRun((run) => startFishingRun(run.best));
            updateBook((b) => recordOuting(b, null));
            // The cast's energy went at the bite. Nothing else will show it until the next action.
            void refresh();
          },
          // After a landed fight, the reveal. Otherwise a no-op after the
          // escape above, and the thing that saves the player from a farmer
          // stuck mid-fight when there was no gauge to fight on:
          // `startFishingGauge` answers a missing map with `onClosed` alone,
          // and the cast is still holding input at that point.
          onClosed: () => {
            setFighting(false);
            if (!landing) {
              worldRef.current?.endFishingCast("escaped");
              return;
            }
            // `act` never rejects. A refusal or a lost connection leaves no
            // fish, and the line comes in empty.
            void landing.then(({ caught, day }) => {
              if (!mountedRef.current) return;
              worldRef.current?.revealCatch(
                caught && {
                  species: caught.species,
                  onShown: () => {
                    const run = scoreCatch(fishingRun, caught.species, cast.power, accuracy, precision);
                    setFishingRun(run);
                    setCatchCard({ fish: caught, settlementDay: day, tip: depthTip(cast.spot, cast.depth, cast.power) });
                    if (run.best > fishingRun.best) {
                      try {
                        localStorage.setItem(`sa-fishing-best:${anglerSaveRef.current}`, String(run.best));
                      } catch {
                        // The record still holds for this visit.
                      }
                    }
                  },
                  onDone: () => setCatchCard(null),
                },
              );
            });
          },
        });
      };
      const guess = () => fight({ bite: rollBite(Math.random, { ...conditions, night: isFishingNight(cast.hour), cast: castTier(cast.power) }) });
      if (!asked) {
        guess();
        return;
      }
      // Nearly always in long before the bite. A slow line gets a little longer, then the fight goes ahead without it.
      void Promise.race([asked, new Promise<null>((resolve) => window.setTimeout(() => resolve(null), BITE_PATIENCE_MS))])
        .then((answer) => (answer ? fight(answer) : guess()));
    },
    [act, anglerSaveRef, energy, fishLog, fishingRun, landedFishRef, mountedRef, rainy, refresh, setCatchCard, setFighting, setFishingRun, skills.fishing, skills.fitness, tapAnchorRef, updateBook, worldRef],
  );

  /** The float is down: ask what is under it. The hook is baited, or not, from here on. */
  const onWorldCastOut = useCallback(
    (cast: CastOut) => {
      if (cast.legend) {
        biteAskedRef.current = null;
        castIdRef.current = null;
        baitOnCastRef.current = false;
        return;
      }
      baitOnCastRef.current = baitOnHookRef.current;
      const castId = crypto.randomUUID();
      castIdRef.current = castId;
      biteAskedRef.current = farmFetch("/api/stackacres/bite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ castId, water: cast.water, depth: cast.depth, bait: baitOnCastRef.current, cast: cast.power }),
      })
        .then(async (response) => (response.ok ? ((await response.json()) as { bite: Bite; hookedAt: number }) : null))
        .catch(() => null);
    },
    [baitOnCastRef, baitOnHookRef, biteAskedRef, farmFetch],
  );

  return { onWorldFishHooked, onWorldCastOut };
}
