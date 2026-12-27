"use client";

import { useCallback } from "react";
import { toggleSound } from "@/lib/audio/ui-sounds";
import { setStackAcresMusicMuted } from "@/lib/audio/stackacres-music";
import { setAmbienceMuted } from "@/lib/audio/stackacres-ambience";
import { useStoredPreference } from "@/components/use-stored-preference";

export function useFarmSound() {
  const [muted, setMuted] = useStoredPreference<boolean>({
    key: "stackacresMusicMuted",
    fallback: false,
    parse: (raw) => raw === "true",
    apply: (value) => {
      setStackAcresMusicMuted(value);
      setAmbienceMuted(value);
    },
  });

  const toggle = useCallback(() => {
    toggleSound();
    setMuted((current) => !current);
  }, [setMuted]);

  return { muted, toggle };
}
