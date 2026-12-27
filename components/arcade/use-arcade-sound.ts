"use client";

import { useEffect } from "react";
import { playSound, primeTableSounds, type SoundEffect } from "@/lib/audio/sound-effects";

export function useArcadeSound({ gameSounds = false }: { gameSounds?: boolean } = {}): (effect: SoundEffect) => void {
  useEffect(() => {
    if (gameSounds) primeTableSounds();
  }, [gameSounds]);

  return playSound;
}
