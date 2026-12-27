"use client";

import { useEffect, useRef } from "react";
import {
  initStackAcresMusic,
  playStackAcresMusic,
  stopStackAcresMusic,
  timeOfDay,
} from "@/lib/audio/stackacres-music";

const CHECK_MS = 5_000;

export function useStackAcresMusic(shouldPlay: boolean, gameHour: () => number): void {
  const lastTimeOfDayRef = useRef<string>("");
  const hourRef = useRef(gameHour);
  useEffect(() => {
    hourRef.current = gameHour;
  }, [gameHour]);

  useEffect(() => {
    initStackAcresMusic();

    const current = timeOfDay(hourRef.current());
    lastTimeOfDayRef.current = current;
    if (shouldPlay) {
      void playStackAcresMusic(current);
    }

    const timer = setInterval(() => {
      const next = timeOfDay(hourRef.current());
      if (next !== lastTimeOfDayRef.current && shouldPlay) {
        lastTimeOfDayRef.current = next;
        void playStackAcresMusic(next);
      }
    }, CHECK_MS);

    return () => {
      clearInterval(timer);
      stopStackAcresMusic();
    };
  }, [shouldPlay]);
}
