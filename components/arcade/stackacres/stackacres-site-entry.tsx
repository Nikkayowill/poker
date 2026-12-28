"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAppShell } from "@/components/shell/app-shell";
import { adoptSiblingSession } from "@/lib/auth/site-session";
import { StackAcresLoading } from "./stackacres-loading";

/**
 * The first visit to StackAcres' own address. Before the farm opens it asks www.stackchips.app whether this browser
 * already has a player, so an existing farm is never hidden behind a new guest's empty one.
 */
export function StackAcresSiteEntry({ known, children }: { known: boolean; children: ReactNode }) {
  const router = useRouter();
  const { loadProfile } = useAppShell();
  const [state, setState] = useState<"asking" | "ready" | "failed">(known ? "ready" : "asking");

  const ask = useCallback(async () => {
    const result = await adoptSiblingSession();
    if (result === "failed") return setState("failed");
    if (result === "adopted") {
      await loadProfile().catch(() => {});
      router.refresh();
    }
    setState("ready");
  }, [loadProfile, router]);

  useEffect(() => {
    if (state !== "asking") return;
    const timer = window.setTimeout(() => void ask(), 0);
    return () => window.clearTimeout(timer);
  }, [ask, state]);

  if (state === "ready") return children;
  if (state === "asking") return <StackAcresLoading fullscreen />;
  return (
    <StackAcresLoading fullscreen>
      <p>We couldn&apos;t check whether you already have a farm on StackChips.</p>
      <button type="button" className="sa-loading-action" onClick={() => setState("asking")}>Try again</button>
      <button type="button" className="sa-loading-action" onClick={() => setState("ready")}>Start without it</button>
    </StackAcresLoading>
  );
}
