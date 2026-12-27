"use client";

import { useEffect, useRef, useState } from "react";
import type { ProgressionPayload } from "@/lib/progression/types";

export function useProgression(): ProgressionPayload | null {
  const [data, setData] = useState<ProgressionPayload | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/progression", { cache: "no-store" });
        if (!response.ok || !mounted.current) return;
        setData((await response.json()) as ProgressionPayload);
      } catch {
      }
    }, 0);
    return () => {
      mounted.current = false;
      window.clearTimeout(timer);
    };
  }, []);

  return data;
}
