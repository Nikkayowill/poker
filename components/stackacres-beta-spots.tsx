"use client";

import { useEffect, useState } from "react";
import { BETA_SPOTS } from "@/lib/stackacres/beta";

export function BetaSpots({ compact = false }: { compact?: boolean }) {
  const [filled, setFilled] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/stackacres-beta-spots", { signal: controller.signal });
        const data = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) setFilled(Number.isInteger(data?.filled) ? data.filled : null);
      } catch {
        if (!controller.signal.aborted) setFilled(null);
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  if (filled === null) return null;
  const count = `${filled}/${BETA_SPOTS}`;
  if (compact) return <span aria-label={`${count} beta spots filled`}>· {count}</span>;
  return (
    <span className="sa-beta-spots">
      {filled >= BETA_SPOTS ? "Beta full" : "Beta spots filled"}
      <strong>{count}</strong>
    </span>
  );
}
