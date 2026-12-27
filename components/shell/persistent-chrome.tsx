"use client";

import { usePathname, useRouter } from "next/navigation";
import { navigateWithOrb } from "@/lib/loading/orb-transition";
import { usePhoneViewport } from "@/components/use-media-query";
import { browserSessionStorage } from "@/lib/profile/session-continuity";
import { useAppShell } from "./app-shell";
import { LOBBY_PANE_STORAGE_KEY, TabBar } from "./tab-bar";
import { DesktopHeader } from "./desktop-header";
import { useFarmSite } from "./use-farm-site";

export function PersistentChrome() {
  const pathname = usePathname();
  const router = useRouter();
  const phone = usePhoneViewport();
  const { profile, immersive } = useAppShell();
  const farmSite = useFarmSite();

  // `/` renders its own chrome and must never show a second copy. The farm's own address has no lobby to go to.
  if (farmSite || pathname === "/" || immersive || !profile) return null;

  if (phone) {
    const activeIndex = pathname === "/leaderboard" ? 2 : null;

    const select = (index: number) => {
      if (index === 2) { navigateWithOrb(() => router.push("/leaderboard")); return; }
      try {
        browserSessionStorage()?.setItem(LOBBY_PANE_STORAGE_KEY, String(index));
      } catch {
      }
      navigateWithOrb(() => router.push("/"));
    };

    return <TabBar activeIndex={activeIndex} onSelect={select} profile={profile} />;
  }

  return <DesktopHeader profile={profile} />;
}
