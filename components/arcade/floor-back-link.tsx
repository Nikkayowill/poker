"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { navigateWithOrb } from "@/lib/loading/orb-transition";
import { tapSound } from "@/lib/audio/ui-sounds";
import { browserSessionStorage } from "@/lib/profile/session-continuity";
import { LeaveGameConfirmModal } from "@/components/leave-game-confirm-modal";

const FROM_HOME_NAV_KEY = "stackchips:embedded-floor-nav";

export function markEmbeddedFloorNav(): void {
  try {
    browserSessionStorage()?.setItem(FROM_HOME_NAV_KEY, "1");
  } catch {
  }
}

export function useFloorBack(): () => void {
  const router = useRouter();
  return () => {
    const store = browserSessionStorage();
    if (!store?.getItem(FROM_HOME_NAV_KEY)) {
      navigateWithOrb(() => router.push("/"));
      return;
    }
    store.removeItem(FROM_HOME_NAV_KEY);
    navigateWithOrb(() => router.back());
  };
}

export function FloorBackLink({
  confirmLeave = false,
  confirmMessage,
}: { confirmLeave?: boolean; confirmMessage?: string } = {}) {
  const [confirming, setConfirming] = useState(false);
  const navigateBack = useFloorBack();

  return (
    <>
      <Link
        className="floor-back"
        href="/"
        data-orb={confirmLeave ? "off" : undefined}
        onClick={(event) => {
          tapSound();
          if (confirmLeave) {
            event.preventDefault();
            setConfirming(true);
            return;
          }
          // Without the flag the plain link does the job, prefetch included.
          if (!browserSessionStorage()?.getItem(FROM_HOME_NAV_KEY)) return;
          event.preventDefault();
          navigateBack();
        }}
      >
        ← Ante Up
      </Link>
      {confirming && (
        <LeaveGameConfirmModal
          body={confirmMessage ?? "You have Gold on the line right now. Leave anyway?"}
          onCancel={() => setConfirming(false)}
          onConfirm={() => { setConfirming(false); navigateBack(); }}
        />
      )}
    </>
  );
}
