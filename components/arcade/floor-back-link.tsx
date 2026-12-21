"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { navigateWithOrb } from "@/lib/loading/orb-transition";
import { tapSound } from "@/lib/audio/ui-sounds";
import { browserSessionStorage } from "@/lib/profile/session-continuity";
import { LeaveGameConfirmModal } from "@/components/leave-game-confirm-modal";

/**
 * Set by the home screen's game cards right before they open a game, and
 * consumed here. A marker stamped at the real navigation is how we tell "came
 * from home inside the app" from a deep link; document.referrer can't, because
 * it never changes on a client-side navigation.
 */
const FROM_HOME_NAV_KEY = "stackchips:embedded-floor-nav";

/** Called by the home game cards when they open a game. */
export function markEmbeddedFloorNav(): void {
  try {
    browserSessionStorage()?.setItem(FROM_HOME_NAV_KEY, "1");
  } catch {
    // No storage, no marker; back just goes to / instead.
  }
}

/** Leaves a game: back in history if we came from home, otherwise to `/`. */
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

/**
 * The back link every arcade/duel shell header uses to leave a game.
 *
 * `confirmLeave` puts a "leave now?" prompt in front of the navigation; callers
 * with Gold on the line pass it with a `confirmMessage`.
 */
export function FloorBackLink({
  confirmLeave = false,
  confirmMessage,
}: { confirmLeave?: boolean; confirmMessage?: string } = {}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const navigateBack = useFloorBack();

  return (
    <>
      <Link
        className="floor-back"
        href="/"
        // With a confirm, the click only opens the modal; its Leave button
        // starts the orb instead.
        data-orb={confirmLeave ? "off" : undefined}
        onClick={(event) => {
          tapSound();
          if (confirmLeave) {
            event.preventDefault();
            setConfirming(true);
            return;
          }
          const store = browserSessionStorage();
          if (!store?.getItem(FROM_HOME_NAV_KEY)) return;
          store.removeItem(FROM_HOME_NAV_KEY);
          event.preventDefault();
          navigateWithOrb(() => router.back());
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
