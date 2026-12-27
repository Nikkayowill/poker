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
}
