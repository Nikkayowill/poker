"use client";

import { useEffect, useRef } from "react";
import { releaseOrb } from "@/lib/loading/orb-transition";

export function useEntryOrb(entryComplete: boolean, signInPending: boolean) {
  const previous = useRef({ entryComplete, signInPending });
  useEffect(() => {
    const before = previous.current;
    previous.current = { entryComplete, signInPending };
    if ((entryComplete && !before.entryComplete) || (!signInPending && before.signInPending)) releaseOrb();
  }, [entryComplete, signInPending]);
  // A table link swaps the sign-in screen for the table in the same update, so the effect above never sees it finish.
  // Without this the loader covers the table until its own timeout, on the player's clock.
  useEffect(() => releaseOrb, []);
}
