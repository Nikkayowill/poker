"use client";

import { useEffect } from "react";
import {
  playStackAcresMusic,
  resumeStackAcresMusic,
  stopStackAcresMusic,
  syncStackAcresMusicVisibility,
  farmTrack,
  timeOfDay,
} from "@/lib/audio/stackacres-music";
import { setAmbiencePlace } from "@/lib/audio/stackacres-ambience";
import { calendar } from "@/lib/stackacres/regional";
import type { Sky } from "@/lib/stackacres-td/sky";
import type { openingStep } from "@/lib/stackacres/intro";

const gestures = ["pointerdown", "touchend", "keydown"] as const;

interface FarmScore {
  step: ReturnType<typeof openingStep>;
  clockHour: number;
  growDay: number;
  sky: Sky;
  building: string | null;
}

export function useStackAcresMusic({ step, clockHour, growDay, sky, building }: FarmScore): void {
  const score = farmTrack(clockHour, calendar(growDay).season, sky, building);
  const track = step === "movie" ? null : step === "farm" ? score : "waiting";
  const tod = timeOfDay(clockHour);
  useEffect(() => {
    setAmbiencePlace(tod);
  }, [tod]);

  useEffect(() => {
    for (const event of gestures) window.addEventListener(event, resumeStackAcresMusic, { capture: true, passive: true });
    document.addEventListener("visibilitychange", syncStackAcresMusicVisibility);
    return () => {
      for (const event of gestures) window.removeEventListener(event, resumeStackAcresMusic, true);
      document.removeEventListener("visibilitychange", syncStackAcresMusicVisibility);
      stopStackAcresMusic();
    };
  }, []);

  useEffect(() => {
    playStackAcresMusic(track);
  }, [track]);
}
