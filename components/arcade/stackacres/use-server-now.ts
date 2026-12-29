"use client";

import { useEffect, useState } from "react";
import { serverNow } from "@/lib/stackacres/server-clock";

/** The server's time, refreshed every second while `ticking`. For countdowns inside a sheet. */
export function useServerNow(ticking = true): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    if (!ticking) return;
    const id = window.setInterval(() => setNow(serverNow()), 1000);
    return () => window.clearInterval(id);
  }, [ticking]);
  return now;
}
